// 📰 Robô E Você? — PAUTA DA EDIÇÃO
// Duas vezes por dia (5h37 para a edição da manhã, 15h37 para a da noite):
// jornais (RSS) → triagem pela IA → checagem de cada notícia em 2 veículos → roteiro do giro de 60 s → revisão → Telegram.
// Nada é publicado: o giro só chega para você aprovar.
const fs = require('fs');
const path = require('path');
const c = require('./comum');
const r = require('./regras');
const s = require('./servicos');
const P = require('./prompts');
const ag = require('./agenda');

const ICONE = { 'CONFIRMADO': '✅', 'FONTE ÚNICA': '🟡', 'DIVERGENTE': '⚠️', 'NÃO ENCONTRADO': '❔' };
const NUM = ['0️⃣', '1️⃣', '2️⃣', '3️⃣', '4️⃣', '5️⃣', '6️⃣', '7️⃣', '8️⃣', '9️⃣'];

// ------------------------------------------------------------------ memória: assuntos que já foram ao ar
// Vêm do temas.jsonl (notícias que entraram num giro nas últimas X horas).
function assuntosUsados(cfg, agora = Date.now()) {
  const limite = agora - (cfg.memoria_horas || 30) * 3600000;
  return c.lerJsonl(c.ARQ.temas).filter(t => t.status === 'no_giro' && Date.parse(t.data) >= limite).map(t => t.assunto + ' ' + (t.manchete || ''));
}

// Já existe giro desta edição? (se o robô rodar de novo, não repete)
function lerPautas() {
  if (!fs.existsSync(c.ARQ.pautas)) return [];
  return fs.readdirSync(c.ARQ.pautas).filter(a => a.endsWith('.json')).map(a => c.lerJson(path.join(c.ARQ.pautas, a), null)).filter(Boolean);
}
const jaTemGiro = (pautas, edicao) => pautas.some(p => p.edicao && p.edicao.publicar_em === edicao.publicar_em && p.status !== 'descartada');

// Primeira edição (de hoje em diante) que ainda não tem giro. A pauta sob encomenda (encomenda.js) entra nela:
// o canal segue com 1 debate por edição, e a rodada normal daquela edição vê que já tem giro e não faz outro.
// desdeAmanha (pauta sob encomenda, decisão do Igor 03/12/2026): o pedido SOMA, não troca o debate de hoje,
// então pula as edições do dia do pedido e vai para a primeira livre a partir de amanhã.
function edicaoLivre(cfg, pautas, agora = new Date(), desdeAmanha = false) {
  const diaDoPedido = c.novoId(0, agora);
  const ocupada = e => jaTemGiro(pautas, e) || (desdeAmanha && c.novoId(0, new Date(e.publicar_em)) === diaDoPedido);
  let e = ag.edicaoDaRodada(cfg, agora);
  for (let i = 0; e && i < 60 && ocupada(e); i++) e = ag.edicaoDaRodada(cfg, new Date(Date.parse(e.publicar_em) - 20 * 60000));
  return e;
}

// A edição desta rodada. No teste dos horários (agenda.js), se a de hoje já tem giro, adianta a de amanhã:
// nos dias trocados o debate sai às 12h, e as rodadas das 16h37 em diante só dariam tempo para o dia seguinte.
// As duas prontas? Devolve a de sempre, e a rodada termina na hora.
function edicaoDestaRodada(cfg, pautas, agora = new Date()) {
  const e = ag.edicaoDaRodada(cfg, agora);
  if (!e || !ag.preparaVespera(cfg, agora) || !jaTemGiro(pautas, e)) return e;
  const livre = edicaoLivre(cfg, pautas, agora);
  return livre && Date.parse(livre.publicar_em) < agora.getTime() + 27 * 3600000 ? livre : e;
}

// Próximo número de pauta do dia
function proximoNumero(agora = new Date()) {
  const prefixo = c.novoId(0, agora).replace(/-0$/, '-');
  let maior = 0;
  if (fs.existsSync(c.ARQ.pautas)) for (const a of fs.readdirSync(c.ARQ.pautas)) {
    if (a.startsWith(prefixo)) maior = Math.max(maior, parseInt(a.slice(prefixo.length), 10) || 0);
  }
  return maior + 1;
}

// ------------------------------------------------------------------ 1. coleta
async function coletar(cfg, usados, agora = Date.now()) {
  const limite = agora - (cfg.janela_horas || 14) * 3600000;
  const falhas = [];
  // um feed a cada 1,5 s (todos ao mesmo tempo, o Google News recusa com 429)
  const porFonte = await Promise.all((cfg.fontes || []).map(async (f, i) => {
    await c.dormir(i * 1500);
    try { return (await s.lerFeed(f)).sort((a, b) => b.data - a.data); } catch (e) { falhas.push(f.nome + ' (' + e.message + ')'); return []; }
  }));
  // rodízio entre os feeds: um feed com 100 notícias regionais não pode tomar todas as vagas da triagem
  const todas = r.intercalar(porFonte);
  const kUsados = usados.map(u => r.chaves(u));
  const vistos = new Set(), candidatos = [];
  let repetidas = 0, foraDoTempo = 0, naoNoticia = 0;
  for (const n of todas) {
    const chave = r.norm(n.titulo).slice(0, 70);
    if (vistos.has(chave)) continue;
    vistos.add(chave);
    if (n.data < limite) { foraDoTempo++; continue; }
    if (r.naoENoticia(n.titulo)) { naoNoticia++; continue; }
    if (kUsados.some(u => r.mesmoAssunto(r.chaves(n.titulo), u))) { repetidas++; continue; }
    candidatos.push(n);
    if (candidatos.length >= (cfg.max_candidatos || 120)) break;
  }
  candidatos.forEach((x, i) => { x.id = i + 1; });
  c.log('manchetes lidas: ' + todas.length + ' | candidatas: ' + candidatos.length + ' | já usadas: ' + repetidas +
    ' | velhas: ' + foraDoTempo + ' | não-notícia: ' + naoNoticia + ' | feeds com falha: ' + (falhas.join(', ') || 'nenhum'));
  return { candidatos, falhas, lidas: todas.length };
}

// ------------------------------------------------------------------ 2. triagem
async function triagem(cfg, candidatos, usados) {
  const schema = { type: 'OBJECT', properties: { itens: { type: 'ARRAY', items: { type: 'OBJECT', properties: {
    id: { type: 'INTEGER' }, nota: { type: 'INTEGER' }, assunto: { type: 'STRING' }, editoria: { type: 'STRING', enum: cfg.editorias },
    violencia: { type: 'BOOLEAN' },
  }, required: ['id', 'nota', 'assunto', 'editoria', 'violencia'] } } }, required: ['itens'] };
  const rendeu = require('fabrica/robos/aprender').licoesDoRobo(c, 'tema', { ativo: cfg.aprender !== false });   // o que o público mais viu: só desempata
  const notas = new Map();
  const LOTE = 60;
  let lotes = 0, falhas = 0;
  for (let i = 0; i < candidatos.length; i += LOTE) {
    const parte = candidatos.slice(i, i + LOTE); lotes++;
    const pedido = 'EDITORIAS: ' + cfg.editorias.join(', ') +
      (usados.length ? '\n\nASSUNTOS JÁ USADOS NOS ÚLTIMOS GIROS:\n' + usados.slice(-40).map(u => '- ' + u.slice(0, 140)).join('\n') : '') +
      rendeu +
      '\n\nMANCHETES:\n' + parte.map(x => '[' + x.id + '] (' + x.veiculo + ') ' + x.titulo).join('\n');
    try {
      const resp = await s.gemini(cfg, P.TRIAGEM, pedido, schema, 0.2, 'Triagem ' + lotes);
      for (const x of resp.itens || []) if (parte.some(p => p.id === Number(x.id))) notas.set(Number(x.id), x);
    } catch (e) { falhas++; c.log('triagem do lote ' + lotes + ' falhou: ' + e.message); }
  }
  if (lotes && falhas === lotes) throw new Error('a triagem falhou em todos os lotes (a IA não respondeu). Não é falta de notícia: rode de novo mais tarde.');
  // ordena por nota (empate: a mais recente) e fica com 1 manchete por assunto
  const ordenadas = candidatos.filter(x => notas.has(x.id)).map(x => Object.assign(x, {
    nota: Number(notas.get(x.id).nota) || 0, assunto: notas.get(x.id).assunto || x.titulo, editoria: notas.get(x.id).editoria || '', violencia: !!notas.get(x.id).violencia,
  })).filter(x => x.nota >= 5).sort((a, b) => b.nota - a.nota || b.data - a.data);
  const escolhidas = [];
  for (const x of ordenadas) {
    if (escolhidas.some(e => r.mesmoAssunto(e.assunto + ' ' + e.titulo, x.assunto + ' ' + x.titulo))) continue;
    escolhidas.push(x);
  }
  c.log('triagem: ' + notas.size + ' com nota, ' + ordenadas.length + ' com nota ≥ 5, ' + escolhidas.length + ' assuntos diferentes');
  return escolhidas;
}

// Ordem de checagem: primeiro as que equilibram as editorias (até 2 de cada), depois o resto
function ordemDeChecagem(escolhidas, limite) {
  // e só 1 de violência na frente (o giro só usa 1; checar outras gasta crédito à toa)
  const conta = {}, primeiro = [], depois = [];
  let violentas = 0;
  for (const x of escolhidas) {
    const ed = r.norm(x.editoria) || 'outras';
    if ((conta[ed] || 0) < 2 && !(x.violencia && violentas >= 1)) { conta[ed] = (conta[ed] || 0) + 1; if (x.violencia) violentas++; primeiro.push(x); }
    else depois.push(x);
  }
  return primeiro.concat(depois).slice(0, limite);
}

// ------------------------------------------------------------------ 3. pesquisa e checagem de cada notícia
async function pesquisarNoticia(cfg, x) {
  let lista = r.relevantes(await s.pesquisar(x.assunto || x.titulo, cfg), x.titulo + ' ' + x.assunto);
  if (new Set(lista.map(f => r.grupoSite(f.dominio))).size < 2) {
    c.log('  busca fraca (' + lista.length + ' relevantes), tentando com a manchete');
    const urls = new Set(lista.map(f => f.url));
    lista = lista.concat(r.relevantes(await s.pesquisar(x.titulo, cfg).catch(() => []), x.titulo).filter(f => !urls.has(f.url)));
  }
  // menos de 2 veículos reconhecidos? manchetes do mesmo fato no Google News (grátis): 1 por grupo de veículo,
  // reconhecidos primeiro, sem repetir grupo que já está na lista. Elas vêm DEPOIS das matérias com texto.
  const reconhecidos = l => new Set(l.filter(f => r.ehReconhecido(f.dominio, cfg.veiculos_extras)).map(f => r.grupoSite(f.dominio))).size;
  lista = lista.slice(0, 5);
  if (reconhecidos(lista) < 2) {
    const brutos = await s.buscarManchetes(x.titulo);
    const grupos = new Set(lista.map(f => r.grupoSite(f.dominio)));
    const extra = r.relevantes(brutos, x.titulo + ' ' + x.assunto)
      .sort((a, b) => r.ehReconhecido(b.dominio, cfg.veiculos_extras) - r.ehReconhecido(a.dominio, cfg.veiculos_extras))
      .filter(f => { const g = r.grupoSite(f.dominio); if (grupos.has(g)) return false; grupos.add(g); return true; }).slice(0, 4);
    c.log('  Google News: ' + brutos.length + ' manchete(s), ' + extra.length + ' de outros veículos (' + extra.map(f => r.nomeVeiculo(f.dominio)).join(', ') + ')');
    lista = lista.concat(extra);
  }
  // as primeiras com texto completo, as outras só com o trecho (economiza IA)
  return lista.slice(0, 9).map((f, i) => Object.assign(f, { n: i + 1, completo: i < (cfg.materias_texto_completo || 3) ? f.completo : '' }));
}

// Formato balança (08/12/2026): o debate só sai com OS DOIS lados. Se a checagem achou um lado só, o robô procura o
// outro de propósito (1 busca a mais na Tavily: 1 a 2 créditos) e checa de novo. Não achou? O tema fica de fora
// ("só um lado") e a rodada segue para o próximo tema, como sempre (decisão do Igor: trocar de tema).
// As matérias novas entram na MESMA lista de fontes (quem chamou fica com elas: aparecem nas fontes do vídeo).
async function checar(cfg, x, fontes) {
  let k = await checarUmaVez(cfg, x, fontes);
  if (cfg.formato !== 'balanca' || k.veredito !== 'PASSA') return k;
  const falta = r.ladoQueFalta(k);
  if (!falta) return k;
  c.log('  só um lado registrado (falta quem ' + (falta === 'a' ? 'defende' : 'critica') + '): procurando o outro lado');
  const novas = await buscarOutroLado(cfg, x, fontes, falta);
  if (novas) k = await checarUmaVez(cfg, x, fontes);
  if (k.veredito === 'PASSA' && r.ladoQueFalta(k)) {
    k.veredito = 'NÃO PUBLICAR';
    k.motivo = 'só um lado do debate registrado nas matérias (falta quem ' + (r.ladoQueFalta(k) === 'a' ? 'defende' : 'critica') +
      ', mesmo procurando de propósito); no formato balança o tema troca. ' + (k.motivo || '');
  }
  return k;
}

// Uma busca a mais, mirando o lado que falta. Devolve quantas matérias novas entraram na lista.
async function buscarOutroLado(cfg, x, fontes, falta) {
  const termo = (x.assunto || x.titulo) + (falta === 'b' ? ' críticas contra' : ' defensores a favor');
  const urls = new Set(fontes.map(f => f.url));
  const novas = r.relevantes(await s.pesquisar(termo, cfg).catch(() => []), x.titulo + ' ' + x.assunto)
    .filter(f => !urls.has(f.url)).slice(0, 3);
  for (const [i, f] of novas.entries()) fontes.push(Object.assign(f, { n: fontes.length + 1, completo: i < 2 ? f.completo : '' }));
  c.log('  busca do outro lado: ' + novas.length + ' matéria(s) nova(s)');
  return novas.length;
}

async function checarUmaVez(cfg, x, fontes) {
  const texto = fontes.map(f => '[' + f.n + '] ' + (r.ehOficial(f.dominio) ? 'OFICIAL ' : '') + (f.manchete ? 'SÓ MANCHETE ' : '') + f.dominio +
    (f.data ? ' (' + f.data + ')' : '') + ' — ' + f.titulo + (f.manchete ? '' : '\n' + (f.completo || f.trecho))).join('\n\n');
  const schema = { type: 'OBJECT', properties: {
    afirmacoes: { type: 'ARRAY', items: { type: 'OBJECT', properties: {
      texto: { type: 'STRING' }, status: { type: 'STRING', enum: r.STATUS }, fontes: { type: 'ARRAY', items: { type: 'INTEGER' } },
    }, required: ['texto', 'status', 'fontes'] } },
    fato_central: { type: 'STRING' }, ressalvas: { type: 'STRING' }, lados: { type: 'STRING' }, data_do_fato: { type: 'STRING' },
    lado_a: LADO, lado_b: LADO,
    veredito: { type: 'STRING', enum: ['PASSA', 'NÃO PUBLICAR'] }, motivo: { type: 'STRING' },
  }, required: ['afirmacoes', 'fato_central', 'ressalvas', 'lados', 'lado_a', 'lado_b', 'data_do_fato', 'veredito', 'motivo'] };
  const pedido = 'HOJE: ' + c.dataBR() + '\nMANCHETE: ' + x.titulo + ' (' + x.veiculo + ')\nAssunto: ' + x.assunto + '\n\nMATÉRIAS ENCONTRADAS:\n' + texto;
  return r.aplicarRegras(await s.gemini(cfg, P.CHECAGEM, pedido, schema, 0.1, 'Checagem'), fontes, cfg.veiculos_extras || [],
    cfg.veiculos_reconhecidos_minimo != null ? cfg.veiculos_reconhecidos_minimo : 1, cfg.fontes_unicas_confiaveis || []);
}

// cada lado do debate, como a checagem devolve (formato balança)
const LADO = { type: 'OBJECT', properties: { quem: { type: 'STRING' }, argumento: { type: 'STRING' }, dado: { type: 'STRING' },
  fontes: { type: 'ARRAY', items: { type: 'INTEGER' } } }, required: ['quem', 'argumento', 'dado', 'fontes'] };

// ------------------------------------------------------------------ 4. roteiro do giro
function blocoNoticias(noticias) {
  return noticias.map(n => {
    const k = n.checagem;
    return 'NOTÍCIA ' + n.n + ' [' + n.editoria + ']: ' + k.fato_central +
      '\nConfirmado:\n' + k.afirmacoes.filter(a => a.status === 'CONFIRMADO').map(a => '- ' + a.texto).join('\n') +
      (k.ressalvas ? '\nRessalvas (não afirme o contrário): ' + k.ressalvas : '') +
      (k.lados ? '\nLados registrados: ' + k.lados : '') +
      [['A (quem defende)', k.lado_a], ['B (quem critica)', k.lado_b]].filter(([, l]) => l && l.argumento)
        .map(([nome, l]) => '\nLado ' + nome + ': ' + (l.quem ? l.quem + ': ' : '') + l.argumento + (l.dado ? ' | dado: ' + l.dado : '')).join('') +
      (k.data_do_fato ? '\nQuando: ' + k.data_do_fato : '');
  }).join('\n\n');
}

async function escrever(cfg, noticias, edicao, extra) {
  if (cfg.formato === 'balanca') return escreverBalanca(cfg, noticias, edicao, extra);
  const schema = { type: 'OBJECT', properties: {
    gancho_fala: { type: 'STRING' }, gancho_tela: { type: 'STRING' },
    cenas: { type: 'ARRAY', items: { type: 'OBJECT', properties: {
      noticia: { type: 'INTEGER' }, fala: { type: 'STRING' }, tela: { type: 'STRING' }, editoria: { type: 'STRING' },
      destaque: { type: 'STRING' }, imagens: { type: 'ARRAY', items: { type: 'STRING' } }, imagem_ia: { type: 'STRING' },
      imagem_mostra: { type: 'STRING' }, imagem_evita: { type: 'STRING' },
    }, required: ['noticia', 'fala', 'tela', 'editoria', 'destaque', 'imagens', 'imagem_ia', 'imagem_mostra', 'imagem_evita'] } },
    titulo: { type: 'STRING' }, descricao: { type: 'STRING' }, pergunta: { type: 'STRING' }, hashtags: { type: 'ARRAY', items: { type: 'STRING' } },
  }, required: ['gancho_fala', 'gancho_tela', 'cenas', 'titulo', 'descricao', 'pergunta', 'hashtags'] };
  const serie = r.serieDaEdicao(edicao && edicao.nome);
  const pedido = 'SÉRIE: ' + serie.nome + ' de ' + c.dataBR(edicao ? new Date(edicao.publicar_em) : new Date()) +
    '\nFECHAMENTO FIXO (já incluído pelo sistema, conte no tempo): "' + serie.fala + '"\n\n' + blocoNoticias(noticias) + require('fabrica/robos/aprender').licoesDoRobo(c, 'abertura', { ativo: cfg.aprender !== false }) + (extra ? '\n\n' + extra : '');
  const nmax = Math.min(noticias.length, cfg.noticias_por_giro || 5);
  const sistema = P.ROTEIRO.replace('{MIN}', cfg.duracao_min_seg || 30).replace('{MAX}', cfg.duracao_max_seg || 75)
    .replace('{NMIN}', Math.min(cfg.noticias_minimo || 3, nmax)).replace('{NMAX}', nmax);
  return arrumarRoteiro(await s.gemini(cfg, sistema, pedido, schema, 0.6, 'Roteiro'), noticias, serie, cfg.cenas_por_noticia || 1);
}

// Formato balança (08/12/2026): pergunta → fato → quem defende → quem critica → voto. A IA escreve; o código arruma
// tudo no MESMO formato de roteiro do resto do robô (gancho, cenas, fechamento), para voz, revisor e publicação seguirem iguais.
async function escreverBalanca(cfg, noticias, edicao, extra) {
  const S = { type: 'STRING' };
  const lado = { type: 'OBJECT', properties: { fala: S, argumento: S, valor: S, rotulo_valor: S, quando_valor: S, fonte: S },
    required: ['fala', 'argumento', 'valor', 'rotulo_valor', 'quando_valor', 'fonte'] };
  const schema = { type: 'OBJECT', properties: {
    noticia: { type: 'INTEGER' }, gancho_fala: S, gancho_tela: S, pergunta_curta: S,
    fato: { type: 'OBJECT', properties: { fala: S, fonte: S, marcos: { type: 'ARRAY', items: { type: 'OBJECT',
      properties: { data: S, texto: S, quando: S }, required: ['data', 'texto', 'quando'] } } }, required: ['fala', 'fonte', 'marcos'] },
    lado_a: lado, lado_b: lado, voto_fala: S,
    titulo: S, descricao: S, pergunta: S, hashtags: { type: 'ARRAY', items: S },
  }, required: ['noticia', 'gancho_fala', 'gancho_tela', 'pergunta_curta', 'fato', 'lado_a', 'lado_b', 'voto_fala', 'titulo', 'descricao', 'pergunta', 'hashtags'] };
  const pedido = 'DEBATE DO DIA de ' + c.dataBR(edicao ? new Date(edicao.publicar_em) : new Date()) + '\n\n' + blocoNoticias(noticias) + require('fabrica/robos/aprender').licoesDoRobo(c, 'abertura', { ativo: cfg.aprender !== false }) + (extra ? '\n\n' + extra : '');
  const max = cfg.duracao_max_seg || 50;
  const sistema = P.ROTEIRO_BALANCA.replace('{MIN}', cfg.duracao_min_seg || 30).replace('{MAX}', max)
    .replace('{PALAVRAS}', r.palavrasQueCabem(max, r.PALAVRAS_POR_SEG_BALANCA));
  return arrumarRoteiroBalanca(await s.gemini(cfg, sistema, pedido, schema, 0.6, 'Roteiro'), noticias);
}

// Puro, testável: a resposta da IA vira o roteiro de sempre, com o "papel" de cada parte e os dados de cada cartão.
function arrumarRoteiroBalanca(k, noticias) {
  const tema = noticias.find(n => n.n === Number(k.noticia)) || noticias[0] || {};
  const limpa = (x, max) => String(x || '').trim().slice(0, max);
  const base = { noticia: tema.n, editoria: tema.editoria || '', imagens: [], imagem_prompt: '', imagem_ia: '' };
  const f = k.fato || {};
  const cartao = (l, papel) => Object.assign({}, base, { papel, fala: limpa(l && l.fala, 400), tela: limpa(l && l.argumento, 60),
    destaque: limpa(l && l.valor, 12), rotulo_valor: limpa(l && l.rotulo_valor, 70), quando_valor: limpa(l && l.quando_valor, 20),
    fonte_tela: limpa(l && l.fonte, 50) });
  const cenas = [
    Object.assign({}, base, { papel: 'fato', fala: limpa(f.fala, 400), tela: 'O fato', destaque: '', fonte_tela: limpa(f.fonte, 50),
      marcos: (f.marcos || []).slice(0, 3).map(m => ({ data: limpa(m.data, 10), texto: limpa(m.texto, 40), quando: limpa(m.quando, 20) })) }),
    cartao(k.lado_a, 'a'), cartao(k.lado_b, 'b'),
  ];
  let voto = limpa(k.voto_fala, 160);
  if (!/comenta sim ou n[aã]o/i.test(voto)) voto = (voto ? voto + ' ' : '') + 'Comenta sim ou não.';
  const roteiro = { formato: 'balanca', gancho_fala: limpa(k.gancho_fala, 200), gancho_tela: limpa(k.gancho_tela, 80),
    pergunta_curta: limpa(k.pergunta_curta, 40), cenas, fechamento_fala: voto, fechamento_tela: limpa(k.pergunta_curta, 40),
    serie: 'Debate do dia', titulo: limpa(k.titulo, 100), descricao: limpa(k.descricao, 400), pergunta: limpa(k.pergunta, 120),
    hashtags: (k.hashtags || []).slice(0, 4) };
  return r.nomeDoCanal(roteiro);
}

// O código confere o que a IA devolveu (puro, testável): só notícias que existem, sem repetir, na ordem de impacto
// que a IA escolheu; termos de foto em lista (1 a 3); fechamento da série; nome do canal.
// porNoticia (config.yml → cenas_por_noticia): quantas cenas a MESMA notícia pode ter. 1 = um giro (cada cena
// é uma notícia); mais de 1 = um tema contado em partes (o fato, os dados de cada lado, a pergunta).
function arrumarRoteiro(k, noticias, serie, porNoticia = 1) {
  const vistas = new Map();
  k.cenas = (k.cenas || []).filter(x => {
    const n = Number(x.noticia);
    if (!noticias.some(y => y.n === n) || (vistas.get(n) || 0) >= porNoticia) return false;
    vistas.set(n, (vistas.get(n) || 0) + 1); x.noticia = n; return true;
  });
  for (const x of k.cenas) {
    x.imagens = (Array.isArray(x.imagens) ? x.imagens : [x.imagem_prompt]).map(s2 => String(s2 || '').trim()).filter(Boolean).slice(0, 3);
    x.imagem_prompt = x.imagens[0] || '';   // compatível com o resto do robô ("cena 2: ..." troca esta)
    x.destaque = String(x.destaque || '').trim().slice(0, 30);
    x.imagem_ia = String(x.imagem_ia || '').trim().slice(0, 600) || x.imagem_prompt;   // descrição para a imagem gerada por IA
    x.imagem_mostra = String(x.imagem_mostra || '').trim().slice(0, 160);   // o que a cena precisa mostrar e o que não pode (28/12/2026)
    x.imagem_evita = String(x.imagem_evita || '').trim().slice(0, 200);
  }
  k.fechamento_fala = serie.fala;
  k.fechamento_tela = serie.tela;
  k.serie = serie.nome;
  return r.nomeDoCanal(k);
}

// Notícias que entraram no roteiro (na ordem dele) e as que a IA deixou de fora (ficam guardadas para um ajuste)
function separarNoticias(todas, roteiro) {
  // sem repetir: no E Você? o mesmo tema tem várias partes (cenas_por_noticia), mas entra uma vez só no giro
  const usadas = [...new Set((roteiro.cenas || []).map(x => todas.find(n => n.n === x.noticia)).filter(Boolean))];
  return { usadas, fora: todas.filter(n => !usadas.includes(n)) };
}

// ------------------------------------------------------------------ 5. revisão do roteiro
async function revisar(cfg, roteiro, noticias) {
  const schema = { type: 'OBJECT', properties: {
    detalhes_sem_fonte: { type: 'ARRAY', items: { type: 'STRING' } }, opiniao: { type: 'ARRAY', items: { type: 'STRING' } },
    troca_de_noticia: { type: 'ARRAY', items: { type: 'STRING' } }, impacto_sem_fonte: { type: 'ARRAY', items: { type: 'STRING' } },
  }, required: ['detalhes_sem_fonte', 'opiniao', 'troca_de_noticia', 'impacto_sem_fonte'] };
  const texto = ['ABERTURA: "' + roteiro.gancho_fala + '" | tela "' + roteiro.gancho_tela + '"']
    .concat((roteiro.cenas || []).map((x, i) => 'CENA ' + (i + 1) + ' (notícia ' + x.noticia + '): "' + x.fala + '" | tela "' + x.tela + '"'))
    .concat(['TÍTULO: ' + roteiro.titulo, 'PERGUNTA: ' + roteiro.pergunta]).join('\n');
  try {
    const v = await s.gemini(cfg, P.REVISAO, 'FATOS CHECADOS:\n' + blocoNoticias(noticias) + '\n\nROTEIRO:\n' + texto, schema, 0, 'Revisão');
    return (v.detalhes_sem_fonte || []).map(d => 'detalhe sem fonte: ' + d)
      .concat((v.opiniao || []).map(d => 'opinião/adjetivo: ' + d))
      .concat((v.troca_de_noticia || []).map(d => 'notícias misturadas: ' + d))
      .concat((v.impacto_sem_fonte || []).map(d => 'impacto sem fonte: ' + d));
  } catch (e) {
    return ['revisão automática não rodou (' + e.message.slice(0, 80) + '): confira o roteiro com atenção'];
  }
}

// Ajuste pedido pelo Telegram (novo gancho, mais curto, instrução livre): reescreve e reconfere.
// Os fatos e as fontes nunca mudam: só o texto.
async function refazerRoteiro(cfg, pauta, instrucao) {
  if (pauta.tipo === 'dia_a_dia') return require('./diaadia').refazer(cfg, pauta, instrucao);
  const todas = (pauta.noticias || []).concat(pauta.noticias_fora || []);   // pode trazer de volta uma que ficou de fora
  const novo = await escrever(cfg, todas, pauta.edicao,
    'ROTEIRO ATUAL (JSON):\n' + JSON.stringify(pauta.roteiro) + '\n\nPEDIDO DE AJUSTE DO DONO DO CANAL: ' + instrucao +
    '\nMantenha todas as regras (só os fatos checados, números por extenso na fala, sem tomar lado).');
  const sep = separarNoticias(todas, novo);
  pauta.noticias = sep.usadas;
  pauta.noticias_fora = sep.fora;
  pauta.roteiro = novo;
  pauta.versao = (pauta.versao || 1) + 1;
  pauta.duracao_estimada = r.estimarDuracao(novo);
  pauta.alertas = r.travas(novo, pauta.noticias, cfg).concat(await revisar(cfg, novo, pauta.noticias));
  (pauta.historico = pauta.historico || []).push({ ts: new Date().toISOString(), acao: 'ajuste: ' + instrucao.slice(0, 120) });
  return pauta;
}

// ------------------------------------------------------------------ peças do giro (usadas pela rodada e pela pauta sob encomenda)
// Notícia que passou na checagem, no formato que o giro guarda
function noticiaAprovada(x, checagem, fontes) {
  return { manchete: x.titulo, veiculo: x.veiculo, link: x.link, assunto: x.assunto, editoria: x.editoria, nota: x.nota, violencia: !!x.violencia, checagem,
    fontes: fontes.map(({ n, titulo, url, dominio, data, trecho, completo, manchete }) => ({ n, titulo, url, dominio, data, trecho, completo, manchete: !!manchete })) };
}

// Roteiro + travas + revisão: o giro pronto (ainda "aguardando"; quem decide é o agente revisor ou o Igor)
async function montarGiro(cfg, candidatas, edicao, id, agora = new Date()) {
  const hoje = agora.toISOString();
  const roteiro = await escrever(cfg, candidatas, edicao);
  // a IA escolhe as notícias e a ordem de impacto: o giro guarda as usadas (na ordem dela) e as que ficaram de fora
  const { usadas: noticias, fora: noticiasFora } = separarNoticias(candidatas, roteiro);
  return {
    id, criada_em: hoje, status: 'aguardando', categoria: 'giro', edicao,
    // vale X horas depois de criado, e nunca menos que 1 h depois do horário da edição (giro feito à mão de manhã para a noite)
    vence_em: new Date(Math.max(agora.getTime() + (cfg.validade_horas || 9) * 3600000, Date.parse(edicao.publicar_em) + 3600000)).toISOString(),
    tema: noticias.map(n => n.assunto).join(' · '),
    noticias, noticias_fora: noticiasFora, roteiro, duracao_estimada: r.estimarDuracao(roteiro),
    alertas: r.travas(roteiro, noticias, cfg).concat(await revisar(cfg, roteiro, noticias)),
    historico: [{ ts: hoje, acao: 'criada' }],
  };
}

// Registros para dados/: { arquivo, dados }. Quem grava é gravarRegistros (ou, na encomenda, o cliques.js depois)
const registrosDoGiro = (pauta, quando) => pauta.noticias.map(n => ({ arquivo: 'temas', dados: { data: quando, id: pauta.id, manchete: n.manchete,
  veiculo: n.veiculo, link: n.link, assunto: n.assunto, editoria: n.editoria, nota: n.nota, status: 'no_giro' } }));
const gravarRegistros = regs => { for (const reg of regs || []) c.acrescentarJsonl(c.ARQ[reg.arquivo], reg.dados); };

// Agente revisor (config.yml → revisor): revisa, corrige, corta e decide. Devolve { modo, decisao, registros }.
// Em "desligado", decisao = null (o Igor decide pelos botões).
async function passarNoRevisor(cfg, pauta) {
  const rv = require('./revisor');
  const modo = rv.modo(cfg);
  if (modo === 'desligado') return { modo, decisao: null, registros: [] };
  // quantos giros desta edição o editor já descartou (no 3º, o giro sai com o que tem)
  pauta.descartes_edicao = lerPautas().filter(p => p.edicao && p.edicao.publicar_em === pauta.edicao.publicar_em && p.status === 'descartada').length;
  // se o revisor quebrar (IA fora do ar), decide pelas travas do código: o giro não fica esperando ninguém
  let decisao;
  try { decisao = await rv.revisarPauta(cfg, pauta); }
  catch (e) { c.log('revisor quebrou: ' + e.message); decisao = rv.decidirSemRevisor(pauta, cfg); }
  const registros = (pauta.cortadas || []).map(n => ({ arquivo: 'temas', dados: { data: new Date().toISOString(), id: pauta.id, manchete: n.manchete,
    veiculo: n.veiculo, link: n.link, assunto: n.assunto, editoria: n.editoria, status: 'barrada', motivo: 'cortada pelo editor: ' + (n.motivos || []).join(' · ').slice(0, 200) } }));
  return { modo, decisao, registros };
}

// Aprovado pelo revisor: o mesmo caminho do ✅ Aprovar. Devolve os registros para dados/.
function aprovarPeloRevisor(pauta) {
  const res = require('./cliques').aplicarAcao(pauta, 'ap', c.horaBR(), new Date().toISOString());
  if (!res.salvar) throw new Error('o revisor aprovou, mas a pauta não aceitou: ' + res.aviso);
  pauta.historico.push({ ts: new Date().toISOString(), acao: 'aprovada pelo agente revisor' });
  return res.registros || [];
}
function descartarPeloEditor(pauta) {
  pauta.status = 'descartada';
  pauta.historico.push({ ts: new Date().toISOString(), acao: 'descartada pelo editor' });
}

// ------------------------------------------------------------------ mensagem do Telegram
function formatarPauta(p) {
  if (p.tipo === 'dia_a_dia') return require('./diaadia').texto(p);
  const k = p.roteiro;
  const l = [];
  l.push('📰 E VOCê? — ' + (k.serie || 'edição da ' + p.edicao.nome) + ' (' + ag.diaHoraBR(p.edicao.publicar_em) + ') · ' + p.id);
  l.push('⏳ Vale até ' + ag.diaHoraBR(p.vence_em) + ' (depois disso vira notícia velha e o robô não publica)');
  for (const n of p.noticias) {
    l.push('');
    l.push((NUM[n.n] || n.n + '.') + ' [' + n.editoria + '] ' + n.checagem.fato_central);
    for (const a of n.checagem.afirmacoes) l.push('   ' + ICONE[a.status] + ' ' + a.texto + (a.veiculos && a.veiculos.length ? ' (' + a.veiculos.join(', ') + ')' : ''));
    if (n.checagem.ressalvas) l.push('   ⚖️ ' + n.checagem.ressalvas);
    if (n.checagem.lados) l.push('   ↔️ ' + n.checagem.lados);
    l.push('   📚 ' + r.fontesUsadas(n.checagem, n.fontes).map(f => r.nomeVeiculo(f.dominio) + ' ' + f.url).join(' · '));
  }
  l.push('');
  l.push('🎬 Roteiro (~' + p.duracao_estimada + ' s):');
  l.push('ABERTURA: ' + k.gancho_fala + '  |  tela: ' + k.gancho_tela);
  for (const x of k.cenas || []) l.push((NUM[x.noticia] || x.noticia) + ' ' + x.fala + '  |  tela: ' + x.tela +
    (x.destaque ? '  |  destaque: ' + x.destaque : '') + '  |  fotos: ' + (x.imagens || [x.imagem_prompt]).join(' / '));
  l.push('FIM: ' + k.fechamento_fala);
  if ((p.noticias_fora || []).length) l.push('🗂️ Checadas, mas fora do roteiro: ' + p.noticias_fora.map(n => n.assunto).join(' · ') +
    ' (para incluir, responda pedindo)');
  l.push('');
  l.push('📝 Título: ' + k.titulo);
  if (p.alertas.length) { l.push(''); l.push('⚠️ Alertas:'); for (const a of p.alertas) l.push('• ' + a); }
  return l.join('\n');
}

// ------------------------------------------------------------------ principal
async function principal() {
  const cfg = c.lerConfig();
  const agora = new Date();
  const hoje = agora.toISOString();
  const edicao = edicaoDestaRodada(cfg, lerPautas(), agora);
  // As rodadas de repescagem só trabalham se a principal não entregou o giro desta edição.
  // Rodando pelo botão (Run workflow), FORCAR=true e sempre gera.
  if (process.env.FORCAR !== 'true' && jaTemGiro(lerPautas(), edicao)) { c.log('já tem giro da edição ' + edicao.nome + '; nada a fazer'); return; }
  // 26/12/2026: dia sim, dia não, uma pergunta do dia a dia no lugar da notícia (robo/diaadia.js); se falhar, vai notícia
  if (await require('./diaadia').rodada(cfg, lerPautas(), edicao, agora)) return;
  let passo = 'coleta';
  try {
    // 1 e 2. coleta e triagem
    const usados = assuntosUsados(cfg);
    const { candidatos, falhas, lidas } = await coletar(cfg, usados);
    if (!candidatos.length) throw new Error('nenhuma manchete nova (' + lidas + ' lidas; feeds com falha: ' + (falhas.join(', ') || 'nenhum') + ')');
    passo = 'triagem';
    const escolhidas = await triagem(cfg, candidatos, usados);

    // 3. checagem, uma notícia por vez, até completar o giro
    const aprovadas = [];
    let falhasIA = 0;   // checagens seguidas que falharam por causa da IA (Google sobrecarregado)
    const meta = cfg.noticias_por_giro || 5;
    const minimo = cfg.noticias_minimo || 3;
    const checadas = new Set();   // manchetes já checadas nesta rodada (as rodadas extras não repetem)
    const checarLista = async lista => { for (const x of lista) {
      if (aprovadas.length >= meta) break;
      const chave = r.norm(x.titulo).slice(0, 70);
      if (checadas.has(chave)) continue;
      checadas.add(chave);
      const registro = { data: hoje, manchete: x.titulo, veiculo: x.veiculo, link: x.link, assunto: x.assunto, editoria: x.editoria, nota: x.nota };
      c.log('→ [' + x.nota + '] ' + x.titulo);
      passo = 'pesquisa';
      const fontes = await pesquisarNoticia(cfg, x);
      if (!fontes.length) { c.acrescentarJsonl(c.ARQ.temas, Object.assign(registro, { status: 'barrada', motivo: 'sem matéria encontrada' })); continue; }
      passo = 'checagem';
      let checagem;
      try { checagem = await checar(cfg, x, fontes); falhasIA = 0; }
      catch (e) {
        // 26/11/2026: um 503 do Google numa única checagem derrubava a rodada inteira (e jogava fora os créditos gastos)
        if (++falhasIA >= 3) throw e;
        c.log('  checagem falhou (' + e.message.slice(0, 100) + '): pulando esta notícia');
        c.acrescentarJsonl(c.ARQ.temas, Object.assign(registro, { status: 'barrada', motivo: 'IA indisponível na checagem' }));
        continue;
      }
      if (checagem.veredito !== 'PASSA') {
        c.log('  barrada: ' + checagem.motivo);
        c.acrescentarJsonl(c.ARQ.temas, Object.assign(registro, { status: 'barrada', motivo: 'checagem: ' + String(checagem.motivo).slice(0, 200) }));
        continue;
      }
      aprovadas.push(noticiaAprovada(x, checagem, fontes));
    } };
    const ordem = ordemDeChecagem(escolhidas, escolhidas.length);
    const limite = cfg.candidatas_checadas || 8, extras = cfg.candidatas_extras || 8;
    await checarLista(ordem.slice(0, limite));
    // O giro tem que sair (decisão do Igor, 01/12/2026): faltando notícia, volta a procurar. A checagem NUNCA afrouxa.
    // Rodada extra 1: mais candidatas da mesma triagem.
    if (aprovadas.length < minimo && ordem.length > limite) {
      passo = 'rodada extra 1';
      c.log('só ' + aprovadas.length + ' aprovada(s): rodada extra 1, checando mais ' + extras + ' candidatas');
      await checarLista(ordem.slice(limite, limite + extras));
    }
    // Rodada extra 2: janela de tempo maior (manchetes mais antigas, ainda do dia) e nova triagem.
    if (aprovadas.length < minimo) {
      passo = 'rodada extra 2';
      const horas = cfg.janela_horas_extra || 24;
      c.log('só ' + aprovadas.length + ' aprovada(s): rodada extra 2, manchetes das últimas ' + horas + ' h');
      const ja = new Set(candidatos.map(x => r.norm(x.titulo).slice(0, 70)));
      const mais = (await coletar(Object.assign({}, cfg, { janela_horas: horas }), usados)).candidatos
        .filter(x => !ja.has(r.norm(x.titulo).slice(0, 70)));
      if (mais.length) await checarLista(ordemDeChecagem(await triagem(cfg, mais, usados), extras));
    }
    if (aprovadas.length < minimo) {
      await c.telegram('📰 E Você? — edição da ' + edicao.nome + ' (' + c.dataBR() + ')\nSó ' + aprovadas.length + ' notícia(s) passaram na checagem ' +
        'mesmo com as rodadas extras (o mínimo é ' + minimo + '). 🔁 O robô procura de novo na próxima repescagem. Os motivos ficaram em dados/temas.jsonl.');
      return;
    }

    // 4 e 5. roteiro e revisão
    passo = 'roteiro';
    const pauta = await montarGiro(cfg, r.escolherNoticias(aprovadas, meta), edicao, c.novoId(proximoNumero(agora), agora), agora);
    const id = pauta.id, noticias = pauta.noticias;
    c.salvarJson(path.join(c.ARQ.pautas, id + '.json'), pauta);
    gravarRegistros(registrosDoGiro(pauta, hoje));

    // 6. agente revisor (config.yml → revisor): revisa, corrige e decide no lugar do Igor
    passo = 'revisor';
    const rv = require('./revisor');
    const { modo: modoRev, decisao, registros: cortadas } = await passarNoRevisor(cfg, pauta);
    gravarRegistros(cortadas);
    c.salvarJson(path.join(c.ARQ.pautas, id + '.json'), pauta);
    const aprovaSozinho = modoRev === 'sozinho' && decisao && decisao.acao === 'aprovar';

    // 6b. descartado pelo editor (na dúvida, fica de fora): o giro não sai assim, e o robô já busca outro
    if (modoRev === 'sozinho' && decisao && decisao.acao === 'descartar') {
      passo = 'descarte pelo editor';
      descartarPeloEditor(pauta);
      c.salvarJson(path.join(c.ARQ.pautas, id + '.json'), pauta);
      const buscou = await c.dispararWorkflow('pautas.yml', {});
      await c.telegram('🗑 ' + id + ' — ' + rv.textoDecisao(decisao, modoRev) + '\n' +
        (buscou ? '🔁 Buscando outro giro para a edição da ' + edicao.nome + ' agora.' : '🔁 O robô busca outro giro na próxima repescagem.'));
      return;
    }

    // 7. Telegram
    passo = 'Telegram';
    const k = require('./cliques');
    const ids = await c.telegram(formatarPauta(pauta) + (decisao ? '\n\n' + rv.textoDecisao(decisao, modoRev) : ''),
      aprovaSozinho ? undefined : k.BOTOES(id));   // aprovada pelo revisor: sem botões (não há o que decidir)
    pauta.telegram_msg = ids[ids.length - 1];
    pauta.mensagens = ids;
    c.salvarJson(path.join(c.ARQ.pautas, id + '.json'), pauta);

    // 8. aprovada pelo revisor: o mesmo caminho do ✅ Aprovar, e já chama a produção do vídeo
    if (aprovaSozinho) {
      passo = 'aprovação pelo revisor';
      const registros = aprovarPeloRevisor(pauta);
      c.salvarJson(path.join(c.ARQ.pautas, id + '.json'), pauta);
      gravarRegistros(registros);
      // a produção espera esta rodada salvar no repositório (mesmo grupo "giro-dados") e então começa
      if (!(await c.dispararWorkflow('producao.yml', {})))
        await c.avisarErro('revisor — chamar a produção', 'a pauta ' + id + ' foi aprovada, mas não consegui começar a produção. ' +
          'Abra a aba Actions, escolha "Produzir vídeo" e clique em "Run workflow".');
      else await c.telegram('🎬 ' + id + ': produção do vídeo pedida pelo revisor. Ele mesmo confere o vídeo e agenda para ' +
        ag.diaHoraBR(edicao.publicar_em) + '.');
    }
    await c.telegram('📊 Uso desta rodada: ' + s.USO.gemini + ' chamadas à IA' + (s.USO.reserva ? ' (' + s.USO.reserva + ' no modelo reserva)' : '') +
      ' · ' + s.USO.tavily + ' créditos da Tavily (1.000 por mês, somando os robôs que usam a mesma chave)' +
      (falhas.length ? '\n⚠️ Feeds que falharam: ' + falhas.join(', ') : ''));
    c.log('fim: giro ' + id + ' com ' + noticias.length + ' notícias');
  } catch (e) {
    await c.avisarErro('pautas — ' + passo, new Error(e.message + '\n🔁 Repescagem automática daqui a 40 minutos (se ainda não tiver giro desta edição).'));
    process.exitCode = 1;
  }
}

if (require.main === module) principal();
module.exports = { arrumarRoteiro, arrumarRoteiroBalanca, separarNoticias, principal, coletar, formatarPauta, escrever, revisar, refazerRoteiro, assuntosUsados, proximoNumero, ordemDeChecagem, jaTemGiro, blocoNoticias,
  // usados pela pauta sob encomenda (encomenda.js)
  lerPautas, edicaoLivre, edicaoDestaRodada, triagem, pesquisarNoticia, checar, noticiaAprovada, montarGiro, registrosDoGiro, gravarRegistros, passarNoRevisor, aprovarPeloRevisor, descartarPeloEditor };
