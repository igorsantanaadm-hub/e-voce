// 📖 Robô E Você? — HISTÓRIAS DESENHADAS (05/12/2026)
// 2º vídeo do dia (config.yml → historias, publica 12h): uma história INVENTADA num dos 3 templates, em rodízio:
//   quem_esta_errado (briga de família/vizinho com virada e voto) · e_se_fosse_voce (dilema em 2ª pessoa, boneco sem rosto)
//   na_minha_cidade (criança narra uma regra absurda + 1 fato real checado + "isso é justo?")
// Caminho: a IA escreve (Gemini; reserva Groq) → o CÓDIGO confere (catálogo, tamanho, palavras proibidas) → o editor (IA) lê →
// fato real checado na web (na dúvida, sai) → pauta "aprovada" → producao.yml desenha (historias/render.py) → editor assiste → agenda 12h.
// O debate de notícia das 19h não muda. Custo zero: Gemini/Groq/Tavily nas cotas grátis; voz do Edge e desenho próprio (sem chave).
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const c = require('./comum');
const r = require('./regras');
const ag = require('./agenda');
const P = require('./prompts');

const CAT = require('../historias/catalogo.json');
const ARQ_HIST = path.join(c.RAIZ || path.join(__dirname, '..'), 'dados', 'historias.jsonl');
const TEMPLATES = Object.keys(CAT.templates);
const PERSONAGENS = Object.keys(CAT.personagens);
const CENARIOS = Object.keys(CAT.cenarios);
const TIPOS = ['fala', 'narracao', 'cartela'];
const PLANOS = ['aberto', 'dupla', 'close'];
const PALAVRAS_POR_SEG = 2.6;   // voz do Edge um pouco acelerada

// ------------------------------------------------------------------ config (com padrões)
function cfgHist(cfg) {
  const h = Object.assign({ ativo: false, publica: '12:00', validade_horas: 6, templates: TEMPLATES, duracao_min_seg: 35,
    duracao_max_seg: 95, youtube_categoria: '24', memoria: 30 }, (cfg && cfg.historias) || {});
  h.templates = (h.templates || []).filter(t => TEMPLATES.includes(t));
  if (!h.templates.length) h.templates = TEMPLATES;
  return h;
}

// ------------------------------------------------------------------ rodízio dos templates (puro, testável)
// O template que está há mais tempo sem sair (nunca usado vem primeiro, na ordem do config).
function escolherTemplate(cfg, registros = []) {
  const h = cfgHist(cfg);
  const ultimo = t => { let i = -1; registros.forEach((x, j) => { if (x.template === t) i = j; }); return i; };
  return h.templates.slice().sort((a, b) => ultimo(a) - ultimo(b))[0];
}

// Horário de hoje (ou de amanhã, se o de hoje já passou ou está a menos de 2 h): publicar_em em ISO
function edicaoDaHistoria(cfg, agora = new Date()) {
  const [hh, mm] = String(cfgHist(cfg).publica).split(':').map(Number);
  // quandoHora devolve hoje (ou amanhã, se já passou); perto demais (menos de 1 h para produzir), fica para amanhã
  let iso = ag.quandoHora(hh, agora, mm || 0);
  if (Date.parse(iso) < agora.getTime() + 3600000) iso = ag.quandoHora(hh, new Date(Date.parse(iso) + 60000), mm || 0);
  return { nome: 'história', texto: cfgHist(cfg).publica, publicar_em: iso };
}

// ------------------------------------------------------------------ formato que a IA devolve
const SCHEMA = { type: 'OBJECT', properties: {
  titulo: { type: 'STRING' }, capa: { type: 'STRING' }, capa_caixa: { type: 'STRING' }, descricao: { type: 'STRING' },
  elenco: { type: 'ARRAY', items: { type: 'OBJECT', properties: { personagem: { type: 'STRING' }, nome: { type: 'STRING' } }, required: ['personagem', 'nome'] } },
  cenas: { type: 'ARRAY', items: { type: 'OBJECT', properties: {
    tipo: { type: 'STRING' }, quem: { type: 'STRING' }, texto: { type: 'STRING' }, cenario: { type: 'STRING' },
    presentes: { type: 'ARRAY', items: { type: 'STRING' } },
    expressoes: { type: 'ARRAY', items: { type: 'OBJECT', properties: { personagem: { type: 'STRING' }, expressao: { type: 'STRING' } }, required: ['personagem', 'expressao'] } },
    plano: { type: 'STRING' }, destaque: { type: 'STRING' }, clima: { type: 'STRING' } }, required: ['tipo', 'texto'] } },
  fato_real: { type: 'OBJECT', properties: { texto: { type: 'STRING' }, tela: { type: 'STRING' }, busca: { type: 'STRING' } } },
  pergunta: { type: 'OBJECT', properties: { fala: { type: 'STRING' }, opcoes: { type: 'ARRAY', items: { type: 'STRING' } } }, required: ['fala', 'opcoes'] },
  hashtags: { type: 'ARRAY', items: { type: 'STRING' } },
}, required: ['titulo', 'capa', 'elenco', 'cenas', 'pergunta', 'descricao', 'hashtags'] };

// O que a IA recebe: o template da vez, o catálogo e os assuntos que já saíram
function pedidoDaHistoria(template, usados = []) {
  const t = CAT.templates[template];
  return ['TEMPLATE: ' + t.nome + ' (id ' + template + ')', 'COMO É: ' + t.como, '',
    'CATÁLOGO', 'Personagens (id: como é):', ...PERSONAGENS.map(p => '- ' + p + ': ' + CAT.personagens[p].descricao),
    'Cenários (id: o que é):', ...CENARIOS.map(x => '- ' + x + ': ' + CAT.cenarios[x]),
    'Expressões: ' + CAT.expressoes.join(', '), '',
    template === 'quem_esta_errado' ? 'Elenco: 2 ou 3 personagens. Pelo menos 5 falas, 1 ou 2 cartelas (uma delas a virada). Sem narração no meio.'
      : template === 'e_se_fosse_voce' ? 'Elenco: 0 a 2 personagens (as pessoas ao redor). Quase tudo "narracao" em 2ª pessoa; personagens podem ter 1 fala curta cada. Use "destaque" em 3 ou mais cenas.'
        : 'Elenco: o 1º é a CRIANÇA que narra (biel ou rafa) e mais 1 ou 2 da família/cidade. Tudo é "narracao" da criança (pode ter 1 ou 2 "fala" de outro personagem). Obrigatório o "fato_real" com "texto" (a frase falada, começando por "Aqui no mundo de verdade..."), "tela" (até 9 palavras) e "busca" (o que pesquisar na web para confirmar).',
    '', 'ASSUNTOS JÁ USADOS (não repita):', ...(usados.length ? usados.map(u => '- ' + u) : ['- (nenhum)'])].join('\n');
}

// ------------------------------------------------------------------ conferência pelo CÓDIGO (pura, testável)
// Conserta o que dá (tira espaços, corta o que passou do limite, completa o elenco nos presentes) e lista o que não dá.
function palavrasDe(k) {
  return [].concat((k.cenas || []).filter(x => x.tipo !== 'cartela').map(x => x.texto), [(k.fato_real || {}).texto, (k.pergunta || {}).fala])
    .filter(Boolean).join(' ').split(/\s+/).filter(Boolean).length;
}
function estimarDuracao(k) {
  const cartelas = (k.cenas || []).filter(x => x.tipo === 'cartela').reduce((s, x) => s + Math.max(2, 0.42 * String(x.texto).split(/\s+/).length + 0.8), 0);
  return palavrasDe(k) / PALAVRAS_POR_SEG + cartelas + (k.cenas || []).length * 0.15;
}
function validarHistoria(k, template, cfg) {
  const problemas = [];
  const h = cfgHist(cfg);
  k.template = template;
  const limpa = x => String(x || '').replace(/\s+/g, ' ').trim();
  k.titulo = limpa(k.titulo).slice(0, 90); k.capa = limpa(k.capa).slice(0, 30); k.capa_caixa = limpa(k.capa_caixa).slice(0, 22);
  k.elenco = (k.elenco || []).filter((e, i, l) => PERSONAGENS.includes(e.personagem) && l.findIndex(x => x.personagem === e.personagem) === i)
    .map(e => ({ personagem: e.personagem, nome: limpa(e.nome).slice(0, 18) || e.personagem }));
  const ids = k.elenco.map(e => e.personagem);
  const n = k.elenco.length;
  if (template === 'quem_esta_errado' && (n < 2 || n > 3)) problemas.push('o "Quem está errado?" precisa de 2 ou 3 personagens (veio ' + n + ')');
  if (template === 'e_se_fosse_voce' && n > 2) { k.elenco = k.elenco.slice(0, 2); }
  if (template === 'na_minha_cidade' && (!n || CAT.personagens[ids[0]].faixa !== 'crianca')) problemas.push('o "Na minha cidade" precisa de uma criança (biel ou rafa) como 1º do elenco');
  let ultimo = null;
  k.cenas = (k.cenas || []).map(x => {
    const cena = { tipo: TIPOS.includes(x.tipo) ? x.tipo : 'narracao', texto: limpa(x.texto) };
    if (cena.tipo === 'fala') {
      if (!ids.includes(x.quem)) { problemas.push('fala de quem não está no elenco: "' + cena.texto.slice(0, 40) + '"'); }
      cena.quem = x.quem;
    }
    cena.cenario = CENARIOS.includes(x.cenario) ? x.cenario : ultimo || CENARIOS[0];
    if (x.cenario && !CENARIOS.includes(x.cenario)) problemas.push('cenário fora do catálogo: ' + x.cenario);
    ultimo = cena.cenario;
    cena.presentes = [...new Set((x.presentes || []).filter(p => ids.includes(p)).concat(cena.quem ? [cena.quem] : []))].slice(0, 3);
    cena.expressoes = (x.expressoes || []).filter(e => cena.presentes.includes(e.personagem)).map(e => ({ personagem: e.personagem,
      expressao: CAT.expressoes.includes(e.expressao) ? e.expressao : 'neutro' }));
    cena.plano = PLANOS.includes(x.plano) ? x.plano : 'aberto';
    if (limpa(x.destaque)) cena.destaque = limpa(x.destaque).split(' ').slice(0, 4).join(' ');
    if (x.clima === 'chuva') cena.clima = 'chuva';
    if (cena.tipo === 'cartela' && cena.texto.split(' ').length > 10) problemas.push('cartela longa demais: "' + cena.texto.slice(0, 40) + '"');
    return cena;
  }).filter(x => x.texto);
  if (k.cenas.length < 5 || k.cenas.length > 14) problemas.push('a história precisa de 5 a 14 cenas (veio ' + k.cenas.length + ')');
  if (template === 'quem_esta_errado') {
    if (k.cenas.filter(x => x.tipo === 'fala').length < 4) problemas.push('o "Quem está errado?" precisa de pelo menos 4 falas');
    k.pergunta = { fala: limpa((k.pergunta || {}).fala) || 'Quem está errado? Comenta, e não vale mentir.', opcoes: k.elenco.map(e => e.nome) };
  } else {
    const op = ((k.pergunta || {}).opcoes || []).map(limpa).filter(Boolean).slice(0, 2);
    if (op.length < 2) problemas.push('a pergunta final precisa de 2 opções');
    k.pergunta = { fala: limpa((k.pergunta || {}).fala), opcoes: op.map(o => o.slice(0, 16)) };
  }
  if (!/\?/.test(k.pergunta.fala)) problemas.push('a pergunta final não tem pergunta');
  if (k.fato_real && limpa(k.fato_real.texto)) k.fato_real = { texto: limpa(k.fato_real.texto), tela: limpa(k.fato_real.tela).slice(0, 70), busca: limpa(k.fato_real.busca) || limpa(k.fato_real.texto) };
  else delete k.fato_real;
  if (template === 'na_minha_cidade' && !k.fato_real) problemas.push('o "Na minha cidade" precisa do fato_real');
  const dur = estimarDuracao(k);
  if (dur < h.duracao_min_seg) problemas.push('curta demais: uns ' + Math.round(dur) + ' s (mínimo ' + h.duracao_min_seg + ')');
  if (dur > h.duracao_max_seg - 5) problemas.push('longa demais: uns ' + Math.round(dur) + ' s (máximo ' + (h.duracao_max_seg - 5) + ')');
  const tudo = r.norm([k.titulo, k.capa, k.capa_caixa, k.descricao, ...k.cenas.map(x => x.texto + ' ' + (x.destaque || '')), (k.fato_real || {}).texto, k.pergunta.fala].join(' '));
  for (const p of (cfg && cfg.palavras_proibidas) || []) if (new RegExp('\\b' + r.norm(p) + '\\b').test(tudo)) problemas.push('palavra proibida: ' + p);
  k.hashtags = (k.hashtags || []).map(x => String(x).replace(/[#\s]/g, '')).filter(Boolean).slice(0, 5);
  k.descricao = limpa(k.descricao).slice(0, 300);
  // campos que o resto do robô espera de um roteiro (registro, Telegram, revisor)
  k.gancho_fala = (k.cenas.find(x => x.tipo !== 'cartela') || {}).texto || '';
  k.duracao_estimada = Math.round(dur);
  return { k, problemas };
}

// ------------------------------------------------------------------ IA: escrever, revisar e checar o fato (internet)
async function escreverHistoria(cfg, template, usados, correcao) {
  const s = require('./servicos');
  const pedido = pedidoDaHistoria(template, usados) + (correcao ? '\n\nA VERSÃO ANTERIOR FOI BARRADA. Corrija isto:\n' + correcao.map(x => '- ' + x).join('\n') : '');
  return s.gemini(cfg, P.HISTORIA, pedido, SCHEMA, 1, 'História (' + template + ')');
}
async function revisarHistoria(cfg, k) {
  const s = require('./servicos');
  const v = await s.gemini(cfg, P.REVISOR_HISTORIA, 'TEMPLATE: ' + CAT.templates[k.template].nome + '\n\nROTEIRO:\n' + JSON.stringify(k, null, 1),
    { type: 'OBJECT', properties: { problemas: { type: 'ARRAY', items: { type: 'STRING' } } }, required: ['problemas'] }, 0, 'Revisor da história');
  return (v.problemas || []).map(String).filter(Boolean);
}
// Fato real: só fica se uma fonte oficial ou um veículo reconhecido confirmar. Na dúvida, sai do vídeo.
async function checarFato(cfg, fato) {
  const s = require('./servicos');
  const achados = (await s.pesquisar(fato.busca, Object.assign({}, cfg, { topico_busca: 'general' })))
    .filter(x => r.ehOficial(x.dominio) || r.ehReconhecido(x.dominio, cfg.veiculos_extras || []));
  if (!achados.length) return null;
  const pedido = 'FRASE: ' + fato.texto + '\n\nMATÉRIAS:\n' + achados.map((x, i) => '[' + (i + 1) + '] ' + x.dominio + ' — ' + x.titulo + '\n' + (x.completo || x.trecho).slice(0, 2500)).join('\n\n');
  const v = await s.gemini(cfg, P.CONFERE_FATO, pedido, { type: 'OBJECT', properties: { confirmado: { type: 'BOOLEAN' }, fonte: { type: 'INTEGER' },
    frase_corrigida: { type: 'STRING' } }, required: ['confirmado', 'fonte', 'frase_corrigida'] }, 0, 'Checagem do fato real');
  const f = achados[(v.fonte || 0) - 1];
  if (!v.confirmado || !f) return null;
  return { texto: String(v.frase_corrigida || fato.texto).trim(), tela: fato.tela, fonte: r.nomeVeiculo(f.dominio), url: f.url };
}

// Escreve, confere e revisa (até 3 tentativas). Devolve { k, avisos } ou lança erro com os motivos.
async function criarHistoria(cfg, template, usados) {
  let correcao = null, ultimo = [];
  for (let tentativa = 1; tentativa <= 3; tentativa++) {
    const bruta = await escreverHistoria(cfg, template, usados, correcao);
    const { k, problemas } = validarHistoria(bruta, template, cfg);
    let todos = problemas;
    if (!todos.length) todos = (await revisarHistoria(cfg, k)).map(p => 'editor: ' + p);
    if (!todos.length) {
      const avisos = [];
      if (k.fato_real) {
        const ok = await checarFato(cfg, k.fato_real).catch(e => { avisos.push('checagem do fato real falhou: ' + e.message.slice(0, 100)); return null; });
        if (ok) k.fato_real = ok;
        else { avisos.push('fato real não confirmado ("' + k.fato_real.texto.slice(0, 80) + '"): saiu do vídeo'); delete k.fato_real; }
      }
      return { k, avisos, tentativas: tentativa };
    }
    c.log('história barrada (tentativa ' + tentativa + '): ' + todos.join(' | ').slice(0, 300));
    correcao = todos; ultimo = todos;
  }
  throw new Error('a IA não acertou a história em 3 tentativas: ' + ultimo.join(' · ').slice(0, 400));
}

// ------------------------------------------------------------------ pauta (pura, testável)
function montarPauta(k, id, edicao, cfg, agora = new Date()) {
  const h = cfgHist(cfg);
  const sozinho = (cfg.revisor || 'sozinho') === 'sozinho';
  const iso = agora.toISOString();
  return { id, tipo: 'historia', categoria: 'historia', tema: k.titulo, template: k.template, criada_em: iso,
    status: sozinho ? 'aprovada' : 'aguardando', ...(sozinho ? { aprovada_em: iso, producao_pedida: iso } : {}),
    edicao, vence_em: new Date(Date.parse(edicao.publicar_em) + h.validade_horas * 3600000).toISOString(),
    roteiro: k, noticias: [], alertas: [], historico: [{ ts: iso, acao: 'história escrita pela IA (' + k.template + ')' + (sozinho ? ' e aprovada pelo editor' : '') }] };
}

// Texto da história para o Telegram
function textoDaHistoria(p) {
  const k = p.roteiro;
  const nome = id => ((k.elenco || []).find(e => e.personagem === id) || {}).nome || id;
  return ['📖 E VOCÊ? — história de ' + ag.diaHoraBR(p.edicao.publicar_em) + ' · ' + p.id,
    '🎭 ' + CAT.templates[k.template].nome + ' · uns ' + k.duracao_estimada + ' s', '📌 ' + k.titulo, '',
    ...k.cenas.map(x => x.tipo === 'cartela' ? '🟨 ' + x.texto : x.tipo === 'fala' ? nome(x.quem) + ': ' + x.texto : '🎙️ ' + x.texto),
    ...(k.fato_real ? ['', '✅ Fato real: ' + k.fato_real.texto + ' (' + k.fato_real.fonte + ')'] : []),
    '', '❓ ' + k.pergunta.fala + ' [' + k.pergunta.opcoes.join(' / ') + ']'].join('\n');
}

// Legenda das redes (regras.legendaRede chama esta quando a pauta é história)
const AVISO_FICCAO = '📖 História fictícia, criada para o debate: personagens e situações são inventados. Desenho próprio; narração por IA.';
function legendaHistoria(pauta, rede) {
  const k = pauta.roteiro || {};
  const l = [];
  if (rede !== 'youtube') l.push(k.titulo || '', '');
  l.push(k.descricao || '', '', '🗣️ ' + ((k.pergunta || {}).fala || ''), '');
  if (k.fato_real && k.fato_real.fonte) l.push('Dado real: ' + k.fato_real.fonte + (rede === 'youtube' && k.fato_real.url ? ' — ' + k.fato_real.url : ''), '');
  l.push(AVISO_FICCAO, '', r.hashtagsFinais(k.hashtags).join(' '));
  let texto = l.join('\n');
  if (rede === 'youtube') texto = texto.replace(/[<>]/g, '');
  return texto.slice(0, rede === 'youtube' ? 5000 : 2200);
}

// ------------------------------------------------------------------ produção (chamada pelo producao.js)
async function produzirHistoria(pauta, pasta, cfg = c.lerConfig()) {
  const roteiro = path.join(pasta, 'roteiro.json');
  fs.writeFileSync(roteiro, JSON.stringify(pauta.roteiro));
  const destino = path.join(pasta, pauta.id + '.mp4');
  c.log('desenhando a história (historias/render.py)');
  const saida = execFileSync(process.env.PYTHON || 'python3', [path.join(__dirname, '..', 'historias', 'render.py'), roteiro, destino],
    { encoding: 'utf8', env: Object.assign({}, process.env, { HISTORIAS_CACHE: path.join(pasta, 'cache') }), maxBuffer: 20 * 1024 * 1024, timeout: 30 * 60000 });
  c.log(saida.trim().split('\n').slice(-2).join(' | '));
  const h = cfgHist(cfg);
  const checagem = require('./video').conferir(destino, Object.assign({}, cfg, { duracao_min_seg: h.duracao_min_seg, duracao_max_seg: h.duracao_max_seg }));
  return { mp4: destino, segs: [], frases: [], prompts: [], imagens: [], semFoto: 0, voz: 'Edge (grátis)', trilha: null,
    animado: true, falhaAnimacao: '', checagem };
}

// O editor ASSISTE o vídeo (Gemini). Sem conseguir, segue com um aviso (como no debate).
async function assistirHistoria(cfg, pauta, mp4) {
  const s = require('./servicos');
  let arquivo = null;
  try {
    arquivo = await s.enviarArquivo(mp4, 'video/mp4', pauta.id + '.mp4');
    const v = await s.gemini(cfg, P.REVISOR_VIDEO_HISTORIA, 'ROTEIRO:\n' + JSON.stringify(pauta.roteiro, null, 1),
      { type: 'OBJECT', properties: { problemas: { type: 'ARRAY', items: { type: 'STRING' } } }, required: ['problemas'] }, 0, 'Revisor do vídeo (história)', [arquivo]);
    return { problemas: (v.problemas || []).map(p => 'no vídeo: ' + String(p).slice(0, 200)), avisos: [], trocas: [] };
  } catch (e) {
    return { problemas: [], trocas: [], avisos: ['o revisor não conseguiu assistir o vídeo (' + e.message.slice(0, 120) + ')'] };
  } finally { if (arquivo) await s.apagarArquivo(arquivo); }
}

// Decisão sobre o vídeo da história (pura, testável). Refazer não adianta (o desenho sai igual): na dúvida, fica de fora,
// isto é, o vídeo vai para o Telegram com os botões e só sai se o Igor aprovar.
function decidirVideoHistoria(pauta, res, cfg, agora = new Date(), visao = null) {
  if (pauta.vence_em && agora.getTime() > Date.parse(pauta.vence_em)) return { acao: 'descartar', motivos: ['a história passou do horário'] };
  const motivos = ((res.checagem && res.checagem.problemas) || []).concat((visao && visao.problemas) || []);
  if (!motivos.length) return { acao: 'aprovar', motivos: [], avisos: (visao && visao.avisos) || [] };
  if ((cfg.revisor || 'sozinho') !== 'sozinho') return { acao: 'chamar', motivos };
  return { acao: 'descartar', motivos };
}

// ------------------------------------------------------------------ principal
function lerRegistros() { return c.lerJsonl(ARQ_HIST); }
function pautasDoDia(publicarEm) {
  if (!fs.existsSync(c.ARQ.pautas)) return [];
  return fs.readdirSync(c.ARQ.pautas).filter(a => a.endsWith('.json')).map(a => c.lerJson(path.join(c.ARQ.pautas, a), null))
    .filter(p => p && p.tipo === 'historia' && p.edicao && p.edicao.publicar_em === publicarEm && p.status !== 'descartada');
}
const ARQ_ULTIMA = path.join(require('os').tmpdir(), 'evoce-historia-id.txt');

async function principal() {
  const cfg = c.lerConfig();
  const h = cfgHist(cfg);
  try {
    if (process.argv.includes('--produzir')) {
      // passo 2 do workflow (depois de salvar no GitHub): chama a produção do vídeo
      const id = fs.existsSync(ARQ_ULTIMA) ? fs.readFileSync(ARQ_ULTIMA, 'utf8').trim() : '';
      const p = id && c.lerJson(path.join(c.ARQ.pautas, id + '.json'), null);
      if (p && p.status === 'aprovada') { c.log('chamando a produção de ' + id); await c.dispararWorkflow('producao.yml', {}); }
      return;
    }
    if (!h.ativo && process.env.FORCAR !== 'true') { c.log('histórias desligadas (config.yml → historias: ativo: false)'); return; }
    const agora = new Date();
    const edicao = edicaoDaHistoria(cfg, agora);
    if (pautasDoDia(edicao.publicar_em).length) { c.log('já existe história para ' + edicao.publicar_em); return; }
    const registros = lerRegistros();
    const template = process.env.TEMPLATE && TEMPLATES.includes(process.env.TEMPLATE) ? process.env.TEMPLATE : escolherTemplate(cfg, registros);
    const usados = registros.slice(-h.memoria).map(x => x.titulo + (x.resumo ? ' — ' + x.resumo : ''));
    c.log('história de ' + edicao.publicar_em + ': template ' + template);
    const { k, avisos, tentativas } = await criarHistoria(cfg, template, usados);
    const id = c.novoId(require('./pautas').proximoNumero(agora), agora);
    const pauta = montarPauta(k, id, edicao, cfg, agora);
    if (avisos.length) pauta.alertas = avisos;
    c.salvarJson(path.join(c.ARQ.pautas, id + '.json'), pauta);
    c.acrescentarJsonl(ARQ_HIST, { data: agora.toISOString(), id, template, titulo: k.titulo, resumo: k.descricao.slice(0, 120), tentativas });
    fs.writeFileSync(ARQ_ULTIMA, id);
    if (pauta.status === 'aprovada') {
      await c.telegram('🤖 Editor aprovou a história do dia. O vídeo vem a seguir; sai às ' + h.publica + '.\n\n' + textoDaHistoria(pauta) +
        (avisos.length ? '\n\nℹ️ ' + avisos.join(' · ') : ''));
    } else {
      const { BOTOES } = require('./cliques');
      await c.telegram(textoDaHistoria(pauta) + '\n\n(editor automático desligado: aprove ou descarte)', BOTOES ? BOTOES(id) : undefined);
    }
  } catch (e) {
    await c.avisarErro('história do dia', e);
    process.exit(1);
  }
}

if (require.main === module) principal();
module.exports = { CAT, TEMPLATES, cfgHist, escolherTemplate, edicaoDaHistoria, pedidoDaHistoria, validarHistoria, estimarDuracao,
  montarPauta, textoDaHistoria, legendaHistoria, AVISO_FICCAO, produzirHistoria, assistirHistoria, decidirVideoHistoria, SCHEMA };
