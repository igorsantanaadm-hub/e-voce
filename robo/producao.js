// 🎬 Robô E Você? — PRODUÇÃO DO VÍDEO
// Giro aprovado → narração (Gemini; reserva Kokoro) + fotos ilustrativas (Pexels/Pixabay) + telas (HTML) + montagem (FFmpeg) → Telegram.
// Nada é publicado daqui. Com o agente revisor (config revisor: sozinho), ele confere o vídeo e, limpo, aprova e chama o agendamento.
const fs = require('fs');
const os = require('os');
const path = require('path');
const c = require('./comum');
const r = require('./regras');
const ag = require('./agenda');
const fotosBanco = require('./fotos');
const imagensIA = require('./imagens');
const v = require('./visual');
const voz = require('./voz');
const video = require('./video');

const BOTOES_VIDEO = id => ({ inline_keyboard: [
  [{ text: '✅ Aprovar vídeo', callback_data: 'va|' + id }],
  [{ text: '🔁 Refazer', callback_data: 'vr|' + id }, { text: '🗑 Descartar', callback_data: 'vd|' + id }],
] });

// ------------------------------------------------------------------ roteiro → frases e segmentos
// FRASE = um pedaço de narração (áudio). SEGMENTO = uma legenda na tela.
// Uma frase longa vira 2 ou 3 segmentos, repartindo a duração do áudio dela.
function montarFrases(roteiro) {
  const lista = [];
  // voz: no formato balança, as partes de cada lado ('a' e 'b') saem com outra voz (robo/voz.js → gerarPorVoz)
  const add = (tipo, cena, tela, texto, vz) => voz.frases(texto).forEach(f => lista.push(Object.assign({ tipo, cena, tela, texto: f }, vz ? { voz: vz } : {})));
  add('gancho', -1, roteiro.gancho_tela, roteiro.gancho_fala);
  (roteiro.cenas || []).forEach((cena, i) => add('cena', i, cena.tela, cena.fala, roteiro.formato === 'balanca' && ['a', 'b'].includes(cena.papel) ? cena.papel : ''));
  add('fechamento', -2, roteiro.fechamento_tela || 'Siga o *E Você?*', roteiro.fechamento_fala);
  return lista;
}

// BLOCO = um trecho de narração gravado de uma vez (gancho, cada cena, fechamento): a fala sai corrida.
// Cada bloco guarda as frases dele, que depois ganham a duração repartida pelo tamanho.
function montarBlocos(roteiro) {
  const blocos = [];
  for (const f of montarFrases(roteiro)) {
    const ultimo = blocos[blocos.length - 1];
    if (ultimo && ultimo.tipo === f.tipo && ultimo.cena === f.cena) { ultimo.frases.push(f); ultimo.texto += ' ' + f.texto; }
    else blocos.push(Object.assign({ tipo: f.tipo, cena: f.cena, texto: f.texto, frases: [f] }, f.voz ? { voz: f.voz } : {}));
  }
  return blocos;
}

// Depois que as frases ganham duração, viram os segmentos (legendas) do vídeo
function montarSegmentos(frases) {
  const segs = [];
  for (const f of frases) {
    const pedacos = voz.dividirLegenda(f.texto);
    const durs = voz.repartirDuracao(pedacos, f.duracao);
    pedacos.forEach((legenda, i) => segs.push({ tipo: f.tipo, cena: f.cena, tela: f.tela, legenda, duracao: durs[i] }));
  }
  return segs;
}

// Quantas fotos cada notícia ganha: uma a cada ~5 s de fala, de 1 a 3 (puro, testável).
// Devolve, para cada segmento (legenda), o número da foto dentro da cena (0, 1, 2) e o grupo de zoom.
const SEGUNDOS_POR_FOTO = 5;
// maxFotos: 3 no debate do dia; o vídeo longo da semana pode passar mais (16/12/2026; no formato balança não há foto)
function planoDeFotos(segs, maxFotos = 3) {
  const durCena = new Map();
  for (const s of segs) if (s.tipo === 'cena') durCena.set(s.cena, (durCena.get(s.cena) || 0) + s.duracao);
  const nFotos = new Map([...durCena].map(([cena, d]) => [cena, Math.max(1, Math.min(maxFotos, Math.round(d / SEGUNDOS_POR_FOTO)))]));
  const andado = new Map();
  for (const s of segs) {
    if (s.tipo !== 'cena') { s.foto = 0; s.zoomGrupo = String(s.cena); continue; }
    const antes = andado.get(s.cena) || 0;
    andado.set(s.cena, antes + s.duracao);
    // a foto é a do momento em que a legenda começa (a legenda nunca é cortada no meio)
    s.foto = Math.min(nFotos.get(s.cena) - 1, Math.floor(antes / durCena.get(s.cena) * nFotos.get(s.cena) + 1e-9));
    s.zoomGrupo = s.cena + '-' + s.foto;
  }
  return nFotos;
}

// Zoom contínuo dentro de cada foto (e alternando o sentido, para variar)
function calcularZoom(segs) {
  const grupo = s => s.zoomGrupo != null ? s.zoomGrupo : String(s.cena);
  const porCena = new Map();
  for (const s of segs) porCena.set(grupo(s), (porCena.get(grupo(s)) || 0) + s.duracao);
  const andado = new Map();
  let ordem = 0; const sentido = new Map();
  segs.forEach(s => {
    const g = grupo(s);
    if (!sentido.has(g)) sentido.set(g, ordem++ % 2 === 1);   // grupos alternados afastam / aproximam
    const total = porCena.get(g) || s.duracao;
    const antes = andado.get(g) || 0;
    andado.set(g, antes + s.duracao);
    const paraFora = sentido.get(g);
    const a = antes / total, b = (antes + s.duracao) / total;
    s.zoomInicio = paraFora ? 1 - a : a;
    s.zoomFim = paraFora ? 1 - b : b;
  });
  return segs;
}

// ------------------------------------------------------------------ imagens (28/12/2026, [motor]: igual ao Giro 60)
// Ordem em que o robô procura cada imagem (config.yml → ordem_imagens; padrão abaixo). A 1ª que passar na
// conferência da IA (comparada com a NOTÍCIA) fica. "video" só vale na 1ª parte de cada notícia (fundo_video);
// "ia" sai da lista com "imagens: banco". Puro, testável.
const ORDEM_PADRAO = ['video', 'ia', 'pixabay'];   // sem os bancos que exigem crédito (CC BY): a legenda deste canal não tem a linha de créditos
function ordemImagens(cfg, n) {
  let ordem = Array.isArray(cfg.ordem_imagens) && cfg.ordem_imagens.length ? cfg.ordem_imagens.map(x => String(x).trim()) : ORDEM_PADRAO.slice();
  if (cfg.imagens === 'banco') ordem = ordem.filter(x => x !== 'ia');
  if (n > 0 || cfg.fundo_video === false) ordem = ordem.filter(x => x !== 'video');
  return ordem;
}

// A notícia de uma cena, para a conferência e para a foto da matéria (puro, testável)
const noticiaDaCena = (pauta, cena) => (pauta.noticias || []).find(x => x.n === cena.noticia) || {};
function contextoDaCena(pauta, cena) {
  const n = noticiaDaCena(pauta, cena);
  return {
    fontes: [...new Set([n.link].concat((n.fontes || []).map(f => f.url)).filter(Boolean))],
    noticia: { manchete: String(cena.tela || n.manchete || '').replace(/\*/g, ''), fato: (n.checagem && n.checagem.fato_central) || n.assunto || '',
      editoria: cena.editoria || n.editoria || '', mostra: cena.imagem_mostra || '', evita: cena.imagem_evita || '' },
  };
}

// Imagem n de uma cena: percorre a ordem_imagens (bancos com conferência; IA conferida) e devolve
// { arquivo, credito, id, banco, video?, ia?, conferida } ou null. A de IA vem marcada (ia: true); a tela diz só "Imagem ilustrativa".
async function imagemDaCena(pauta, cena, n, termo, destino, usadas, cfg = c.lerConfig()) {
  const ctx = contextoDaCena(pauta, cena);
  const conta = { feitas: 0 };
  const conferir = (arquivo, cand) => imagensIA.conferirCandidata(arquivo,
    { tipo: cand.tipo, descricao: termo, noticia: ctx.noticia, credito: cand.credito }, { cfg });
  // Foto de banco que ninguém conferiu não entra (22/12/2026). Com as duas IAs sem cota, a busca "classic leather soccer ball" trouxe
  // uma personagem 3D de decote para um vídeo sobre futebol feminino. Na dúvida fica de fora: a cena vira cartão ou segue com a foto anterior.
  const exigir = cfg.conferir_imagens !== false;
  for (const fonte of ordemImagens(cfg, n)) {
    if (fonte !== 'ia') {
      if (exigir && imagensIA.CONFERENCIA.desligada) continue;   // conferência fora do ar: nem baixa
      const f = await fotosBanco.buscarImagem({ termo, destino, evitar: usadas, banco: fonte, contexto: ctx, conferir, conta,
        maxConferencias: Number(cfg.conferencias_por_imagem) || 6 });
      if (f && exigir && !f.conferida) { c.log('2/4   ' + fonte + ': ninguém conferiu a imagem (' + f.id + '); fica de fora'); continue; }
      if (f) { c.log('2/4   ' + fonte + (f.conferida ? ' (conferida)' : '') + ': ' + (f.credito || f.id)); return f; }
      continue;
    }
    if (!imagensIA.temContaImagens() || (exigir && imagensIA.CONFERENCIA.desligada)) continue;   // ninguém para conferir: nem gera
    const pausa = imagensIA.cotaPausada(Date.now(), cfg);
    if (pausa) { imagensIA.USO.cota_esgotada = true; c.log('2/4   IA em pausa (cota da Cloudflare acabou) até ' + c.horaBR(pausa)); continue; }
    const arq = destino.replace(/\.\w+$/, '-ia.jpg');
    try {
      const feita = await imagensIA.gerarConferida(imagensIA.promptDaImagem(cena, n), arq, { cfg, contexto: { noticia: ctx.noticia } });
      imagensIA.liberarCota();   // gerou: a cota voltou (fim da pausa)
      if (feita.aprovada && exigir && !feita.conferida) { c.log('2/4   imagem de IA sem conferência: fica de fora'); continue; }
      if (feita.aprovada) return { arquivo: arq, credito: '', ia: true, id: 'ia:' + path.basename(arq), banco: 'ia', conferida: feita.conferida };
      c.log('2/4   imagem de IA reprovada ' + feita.tentativas + 'x: ' + feita.problemas.join(', ').slice(0, 160));
    } catch (e) {
      imagensIA.USO.falhas++;
      if (imagensIA.ehFaltaDeCota(e)) imagensIA.marcarCota();
      c.log('2/4   imagem de IA falhou (' + e.message.slice(0, 120) + ')');
    }
  }
  return null;
}

// Grupos de blocos para a narração em partes (puro, testável): [[0,1,2],[3,4,5],[6]] para 7 blocos de 3 em 3
function gruposDeBlocos(total, porVez) {
  const grupos = [];
  for (let i = 0; i < total; i += porVez) grupos.push(Array.from({ length: Math.min(porVez, total - i) }, (_, j) => i + j));
  return grupos;
}

// Narração de vídeo longo (debates da semana, 16/12/2026): grava de "porVez" em "porVez" blocos, cada grupo numa subpasta
// (os arquivos têm o mesmo nome). Cuidado: no formato balança cada grupo gasta até 3 pedidos de voz (narradora e os 2 lados).
async function narrarEmPartes(blocos, cfg, pasta, porVez) {
  const audios = [], motores = new Set();
  for (const [g, idx] of gruposDeBlocos(blocos.length, porVez).entries()) {
    const sub = path.join(pasta, 'voz-parte' + g);
    fs.mkdirSync(sub, { recursive: true });
    const n = await voz.gerar(idx.map(i => blocos[i]), cfg, sub);
    audios.push(...n.audios);
    motores.add(n.motor);
  }
  return { audios, motor: [...motores].join(' + ') };
}

// ------------------------------------------------------------------ vídeo longo demais (12/12/2026)
// Quanto encurtar a fala (puro, testável): a parte que passou do máximo, mais 10% de margem, entre 10% e 40%
function cortePercentual(duracao, maxSeg) {
  if (!(duracao > maxSeg)) return 0;
  return Math.min(40, Math.max(10, Math.ceil((1 - maxSeg / duracao) * 100) + 10));
}
// O texto volta para a IA encurtar (os fatos e as fontes não mudam). Quem guarda é o código: se o texto novo trouxer
// problema de conteúdo que o antigo não tinha, fica o antigo (o vídeo sai acelerado do mesmo jeito).
async function encurtarRoteiro(cfg, pauta, duracao) {
  const pct = cortePercentual(duracao, cfg.duracao_max_seg);
  const antes = { roteiro: pauta.roteiro, noticias: pauta.noticias, noticias_fora: pauta.noticias_fora, versao: pauta.versao,
    duracao_estimada: pauta.duracao_estimada, alertas: pauta.alertas };
  const graves = l => (l || []).filter(m => require('./revisor').GRAVE.test(m));
  try {
    await require('./pautas').refazerRoteiro(cfg, pauta, 'O vídeo saiu com ' + duracao.toFixed(0) + ' s e o máximo é ' + cfg.duracao_max_seg +
      ' s. Deixe as falas ' + pct + '% mais curtas (abertura, fato, os dois lados e o fim), sem tirar o dado e a fonte de cada lado ' +
      'e com os dois lados do mesmo tamanho. O resto fica igual.');
    const novos = graves(pauta.alertas).filter(m => !graves(antes.alertas).includes(m));
    if (novos.length) { Object.assign(pauta, antes); return '✂️ O texto mais curto trouxe problema (' + novos[0].slice(0, 80) + '): ficou o antigo.'; }
    return '✂️ Texto ' + pct + '% mais curto (estimado em ' + pauta.duracao_estimada + ' s).';
  } catch (e) {
    Object.assign(pauta, antes);
    return '✂️ Não deu para encurtar o texto (' + e.message.slice(0, 80) + ').';
  }
}

// ------------------------------------------------------------------ formato do debate (17/12/2026, auditoria item 8)
// Última barreira: debate que chega à produção fora do formato do config.yml (ex.: E261209-1, feito antes de a balança
// entrar no robô) é reescrito no formato certo antes de gravar. Não conseguiu: para com erro (avisa no Telegram) em vez
// de sair no formato antigo. Histórias não passam por aqui (tipo "historia"); o debate da semana já nasce na balança.
// m = peças trocáveis no teste (reescrever, salvar, avisar); no robô, as de verdade.
async function garantirFormato(cfg, pauta, m = {}) {
  const refazer = m.refazer || ((...a) => require('./pautas').refazerRoteiro(...a));
  const salvar = m.salvar || (p => c.salvarJson(path.join(c.ARQ.pautas, p.id + '.json'), p));
  const avisar = m.avisar || (t => c.telegram(t));
  if (pauta.tipo === 'historia' || !r.foraDoFormato(pauta.roteiro, cfg)) return false;
  c.log('roteiro de ' + pauta.id + ' fora do formato ' + cfg.formato + ': reescrevendo antes de gravar');
  await refazer(cfg, pauta, 'Reescreva o roteiro inteiro no formato ' + cfg.formato + ', com os mesmos fatos e fontes.');
  if (r.foraDoFormato(pauta.roteiro, cfg)) throw new Error('o roteiro de ' + pauta.id + ' continua fora do formato ' + cfg.formato + ' depois de reescrito: não vai sair no formato antigo');
  salvar(pauta);
  await avisar('🤖 ' + pauta.id + ': o roteiro estava no formato antigo e foi reescrito no formato ' + cfg.formato + ' antes de gravar.');
  return true;
}

// ------------------------------------------------------------------ principal
async function produzir(pauta, pasta, opcoes = {}) {
  // redator final (29/12/2026): limpeza pelo código logo antes da voz; pega também texto ajustado à mão, placar e história
  const rd = require('./redator');
  if (rd.ligado(c.lerConfig())) { const f = rd.limpar(pauta.roteiro); if (f.length) c.log('redator final (código): ' + f.map(x => '"' + x.antes.slice(0, 60) + '" → "' + x.depois.slice(0, 60) + '"').join(' | ')); }
  // história desenhada (05/12/2026): o vídeo sai do historias/render.py (desenho próprio + voz do Edge)
  if (pauta.tipo === 'historia') return require('./historias').produzirHistoria(pauta, pasta);
  const k = pauta.roteiro;
  const blocos = montarBlocos(k);

  // 1. narração: uma gravação por bloco (define a duração de tudo)
  c.log('1/4 narração: ' + blocos.length + ' blocos');
  // opcoes.blocosPorVoz (debates da semana): grava em partes; sem ele, como sempre (uma gravação por voz)
  const narr = opcoes.narracao ? opcoes.narracao : opcoes.blocosPorVoz ? await narrarEmPartes(blocos, c.lerConfig(), pasta, opcoes.blocosPorVoz) : await voz.gerar(blocos, c.lerConfig(), pasta);
  // duração máxima (12/12/2026): a narração passou do máximo do config.yml? acelera de leve (até 20%) para caber.
  // Não vale para o debate da semana (vídeo longo de propósito, com limites próprios em robo/semana.js).
  const maxSeg = (k.semana || opcoes.blocosPorVoz) ? 0 : c.lerConfig().duracao_max_seg;
  const totalVoz = narr.audios.reduce((s, a) => s + a.duracao, 0);
  const fator = maxSeg ? voz.fatorAceleracao(totalVoz, maxSeg, 1.2, 0.3) : 1;
  if (fator > 1) {
    c.log('1/4 narração de ' + totalVoz.toFixed(1) + ' s passa de ' + maxSeg + ' s: voz ' + Math.round((fator - 1) * 100) + '% mais rápida');
    narr.audios = voz.acelerar(narr.audios, fator);
    narr.motor += ' · ' + Math.round((fator - 1) * 100) + '% mais rápida para caber em ' + maxSeg + ' s';
  }
  const frases = [];
  blocos.forEach((b, i) => {
    const durs = voz.repartirDuracao(b.frases.map(f => f.texto), narr.audios[i].duracao);
    b.frases.forEach((f, j) => { f.duracao = durs[j]; frases.push(f); });
  });
  // 29/12/2026: cada legenda entra, e cada palavra acende, na hora em que é dita (robo/palavras.js)
  const horas = require('./palavras').medir(blocos.map(b => b.texto), narr.audios.map(a => a.destino), pasta);
  const segs = blocos.flatMap((b, i) => require('./palavras').acertar(montarSegmentos(b.frases), horas[i], narr.audios[i].duracao));
  const nFotos = planoDeFotos(segs, opcoes.maxFotos || 3);
  calcularZoom(segs);

  // 2. fotos ilustrativas: de 1 a 3 por notícia, conforme a duração (a abertura usa a 1ª da primeira notícia).
  // Os termos da cena são usados em rodízio; o mesmo termo repetido traz outra foto (nunca repete foto no vídeo).
  const prompts = [];
  const fotos = [];   // fotos[cena][n]
  const usadas = new Set(pauta.imagens_recusadas || []);   // o editor já recusou: não volta
  const balanca = k.formato === 'balanca';   // formato balança: sem foto nenhuma (o debate é o visual)
  for (const [i, cena] of (k.cenas || []).entries()) {
    if (balanca) { fotos[i] = []; continue; }
    const termos = (cena.imagens && cena.imagens.length ? cena.imagens : [cena.imagem_prompt]).filter(Boolean);
    fotos[i] = [];
    // o editor tirou a imagem desta cena (não combinava): fica a tela de texto, com a luz atravessando o fundo. Antes entrava uma
    // foto genérica da editoria que ninguém conferia (28/12/2026).
    if (cena.sem_imagem) { c.log('2/4 notícia ' + (i + 1) + ': editor tirou a imagem; tela só de texto'); fotos[i].push(null); continue; }
    for (let n = 0; n < (nFotos.get(i) || 1); n++) {
      const termo = termos[n % termos.length];
      prompts.push(termo);
      const destino = path.join(pasta, 'foto' + i + '-' + n + '.jpg');
      const pronta = n === 0 && (opcoes.imagensProntas || {})[i];
      if (pronta && fs.existsSync(pronta)) { fs.copyFileSync(pronta, destino); fotos[i].push({ arquivo: destino, credito: '' }); continue; }
      c.log('2/4 foto da notícia ' + (i + 1) + ' (' + (n + 1) + '/' + nFotos.get(i) + '): ' + termo);
      // se a 2ª ou 3ª não vier, a cena continua com a anterior; a 1ª, se nada passou na conferência: tela só de texto
      fotos[i].push((await imagemDaCena(pauta, cena, n, termo, destino, usadas)) || fotos[i][n - 1] || null);
    }
  }
  // estilo visual (24/12/2026, robo/estilos.js): redesenha as fotos num estilo diferente a cada vídeo; falhou, ficam as naturais
  const est = require('./estilos');
  fotos.forEach((l, i) => l.forEach(f => { if (f) Object.assign(f, { fala: k.cenas[i].fala, tela: k.cenas[i].tela }); }));   // os estilos que criam a cena partem da fala
  pauta.estilo = await est.estilizarFotos([].concat(...fotos), est.decidir(c.lerConfig(), pauta, c.ARQ.pautas, { rapido: !!opcoes.blocosPorVoz }), pasta,
    { id: pauta.id, texto: est.textoDaPauta(pauta), abrirNavegador: v.abrirNavegador, log: c.log, cfg: c.lerConfig(),
      ia: (sistema, pedido, esquema) => require('./servicos').gemini(c.lerConfig(), sistema, pedido, esquema, null, 'diretor de cena') });
  const fotoDoSegmento = s => s.tipo === 'fechamento' ? null : ((fotos[s.tipo === 'gancho' ? 0 : s.cena] || [])[s.tipo === 'gancho' ? 0 : s.foto] || null);
  // fonte na tela: os 2 veículos principais de cada notícia (o diferencial do canal: checagem aparecendo)
  const fonteDaCena = cena => {
    const n = (pauta.noticias || []).find(x => x.n === cena.noticia);
    if (!n || !n.checagem) return '';
    const nomes = [...new Set(r.fontesParaMostrar(n.checagem, n.fontes, c.lerConfig().veiculos_extras || []).map(f => r.nomeVeiculo(f.dominio)))];
    return nomes.slice(0, 2).join(' · ');
  };

  // 3. telas (uma por legenda)
  const total = (k.cenas || []).length;
  const ed = pauta.edicao || {};
  const rotulo = new Intl.DateTimeFormat('pt-BR', { timeZone: c.FUSO, weekday: 'short', day: '2-digit', month: '2-digit' })
    .format(ed.publicar_em ? new Date(ed.publicar_em) : new Date()) + (ed.nome ? ' · ' + ed.nome : '');
  const rotuloFechamento = ag.edicoes(c.lerConfig()).map(e => 'às ' + e.texto.replace(':', 'h')).join(' e ');
  const principal = (k.cenas || [])[0] || {};
  // dados de cada tela (os mesmos nos dois caminhos: animado e parado)
  const dadosDe = s => {
    const cena = s.tipo === 'cena' ? k.cenas[s.cena] : null;
    return { tela: s.tela, editoria: cena ? cena.editoria : '', indice: s.cena + 1, total,
      rotulo: s.tipo === 'fechamento' ? rotuloFechamento : rotulo, serie: k.serie || '',
      destaque: cena ? cena.destaque : (s.tipo === 'gancho' ? principal.destaque : ''), fonte: cena ? fonteDaCena(cena) : '',
      ...(balanca ? dadosBalanca(cena) : {}) };
  };
  // formato balança: o que cada parte mostra (papel, marcos, cartão de cada lado, a pergunta fixa e o tempo do vídeo inteiro)
  const duracaoVideo = segs.reduce((s, x) => s + x.duracao, 0);
  // Debates da semana (robo/semana.js, 16/12/2026): vários debates no mesmo vídeo, então cada parte leva a pergunta do SEU
  // debate (cena.pergunta_curta) e o rótulo do topo ("DEBATE 2"); "sobre", "comenta" e "sem_botoes" mudam a abertura e o fim.
  // tema visual do debate (24/12/2026): o que está há mais tempo sem aparecer; refazer mantém o mesmo
  if (balanca) pauta.tema_visual = (c.lerConfig().estilos || {}).ativo === false ? 'classico'
    : pauta.tema_visual || est.rodizio(Object.keys(require('./balanca').TEMAS), est.usadosNasPautas(c.ARQ.pautas, pauta.id, 'tema_visual'), pauta.id);
  const dadosBalanca = cena => ({ formato: 'balanca', tema: pauta.tema_visual, pergunta_curta: (cena && cena.pergunta_curta) || k.pergunta_curta || '', duracaoVideo,
    sim_nao_fixo: !!k.dia_a_dia, opcoes: k.opcoes, fixa_rotulo: (cena && cena.fixa_rotulo) || k.fixa_rotulo || '', sobre: k.sobre || '', sem_botoes: !cena && !!k.sem_botoes,
    comenta: (cena && cena.comenta) || (!cena ? k.comenta || '' : ''),
    papel: cena ? cena.papel : '', marcos: cena ? cena.marcos || [] : [], rotulo_valor: cena ? cena.rotulo_valor || '' : '',
    quando_valor: cena ? cena.quando_valor || '' : '',
    // o fato mostra os veículos que confirmaram; cada lado mostra quem disse o dado do cartão
    fonte: !cena ? '' : cena.papel === 'fato' ? fonteDaCena(cena) : (cena.fonte_tela || '') });
  const trilha = opcoes.semTrilha ? null : video.acharTrilha();
  const audios = narr.audios.map(a => a.destino);
  const destino = path.join(pasta, pauta.id + '.mp4');
  const cfg = c.lerConfig();
  let mp4 = null, animado = false, falhaAnimacao = '';

  // 3 e 4 (padrão, 28/11/2026): vídeo ANIMADO — legenda palavra por palavra, manchete entrando, número contando, fotos trocando.
  if (cfg.animacao !== false && !opcoes.semAnimacao) {
    try {
      const anim = require('./animacao');
      const cenas = anim.linhaDoTempo(segs, fotoDoSegmento, dadosDe);
      c.log('3/4 filmagem animada: ' + cenas.length + ' cenas');
      const semSom = await anim.filmar(cenas, path.join(pasta, 'sem-som-animado.mp4'), cfg.video_fps || 24);
      c.log('4/4 áudio');
      mp4 = video.misturarAudio(semSom, audios, pasta, destino, trilha);
      animado = true;
    } catch (e) {
      // nunca deixa de sair vídeo: volta para as telas paradas e avisa na legenda do Telegram
      falhaAnimacao = e.message.slice(0, 160);
      c.log('⚠️ animação falhou (' + falhaAnimacao + '): montando com as telas paradas');
    }
  }
  if (!mp4) {
    c.log('3/4 telas paradas: ' + segs.length);
    await v.renderizar(segs.map((s, i) => {
      const foto = fotoDoSegmento(s);
      const img = foto && !foto.video ? foto : null;
      // formato balança: a tela parada é o último quadro da página animada daquela parte
      if (balanca) return { html: require('./balanca').htmlBalanca({ tipo: s.tipo, duracao: 1, inicioGlobal: 0, dados: dadosDe(s),
        legendas: [{ inicio: 0, fim: 2, palavras: s.legenda.split(/s+/).map(p => ({ p, inicio: 0, fim: 2 })) }] }, true),
        destino: (s.tela_png = path.join(pasta, 'tela' + String(i).padStart(2, '0') + '.png')) };
      return { html: v.htmlTela(s.tipo, Object.assign(dadosDe(s), { legenda: s.legenda, imagem: img && img.arquivo, credito: img && img.credito })),
        destino: (s.tela_png = path.join(pasta, 'tela' + String(i).padStart(2, '0') + '.png')) };
    }));
    segs.forEach(s => { s.tela = s.tela_png; });
    c.log('4/4 montagem');
    mp4 = video.montar(segs, audios, pasta, destino, trilha);
  }
  const todas = [].concat(...fotos);
  return { mp4, segs, frases, prompts, imagens: [...new Set(todas.filter(Boolean).map(f => f.arquivo))], semFoto: fotos.filter(l => !l[0]).length,
    imagensPorCena: fotos.map(l => [...new Set(l.filter(f => f && f.id && !f.ia).map(f => f.id))]),
    voz: narr.motor, trilha: trilha && trilha.info, animado, falhaAnimacao, // pergunta do dia a dia: texto curto de propósito; com a voz reserva (mais rápida) dá uns 20 s
    checagem: video.conferir(mp4, pauta.tipo === 'dia_a_dia' ? Object.assign({}, cfg, { duracao_min_seg: Math.min(18, cfg.duracao_min_seg || 18) }) : cfg) };
}

// ------------------------------------------------------------------ fila de produção
// Uma pauta precisa de vídeo quando foi aprovada e ainda não tem vídeo, ou quando você pediu para
// refazer (🔁 ou "cena 2: ...") depois do último vídeo. O pedido fica gravado na pauta (producao_pedida),
// então nenhum clique se perde mesmo que o GitHub cancele uma execução.
// Giro que já venceu (notícia velha) não entra na fila: não adianta gastar minutos com ele.
function precisaVideo(p, agora = Date.now()) {
  if (!p || !['aprovada', 'com_video'].includes(p.status)) return false;
  if (p.vence_em && new Date(agora).getTime() > Date.parse(p.vence_em)) return false;
  if (p.status === 'aprovada' && !p.video) return true;
  return !!p.producao_pedida && (!p.video || String(p.video.produzido_em || '') < String(p.producao_pedida));
}
function filaDeProducao(pautas, agora = Date.now()) {
  // reserva sempre por último: nunca passa na frente do vídeo do dia
  return pautas.filter(p => precisaVideo(p, agora)).sort((a, b) => (a.reserva ? 1 : 0) - (b.reserva ? 1 : 0) || String(a.producao_pedida || a.aprovada_em || a.id)
    .localeCompare(String(b.producao_pedida || b.aprovada_em || b.id)));
}
// Refazer um vídeo que JÁ estava aprovado (26/12/2026): o antigo e o horário dele só saem de cena com o novo aprovado.
// Novo reprovado → continua valendo o antigo (o horário nunca fica vazio por causa de um "refazer").
const mantemAntigo = (pauta, decisao) => !!(pauta.video && pauta.status === 'video_aprovado' && decisao && decisao.acao !== 'aprovar');
// Novo aprovado → solta o horário antigo, para os cliques agendarem de novo (e trocarem o post do Buffer) com o vídeo novo
function soltarAgendamento(pauta, agora = Date.now()) {
  if (!pauta.agendado || Date.parse(pauta.agendado) <= new Date(agora).getTime()) return false;
  delete pauta.agendado;
  for (const x of Object.values(pauta.buffer_auto || {})) if (x && x.quando) x.trocar = true;
  return true;
}
function lerPautas() {
  if (!fs.existsSync(c.ARQ.pautas)) return [];
  return fs.readdirSync(c.ARQ.pautas).filter(a => a.endsWith('.json')).sort()
    .map(a => c.lerJson(path.join(c.ARQ.pautas, a), null)).filter(Boolean);
}
function escolherPauta() {
  const pedida = (process.env.PAUTA || '').trim();
  const todas = lerPautas();
  if (pedida) { const p = todas.find(x => x.id === pedida); if (!p) throw new Error('pauta ' + pedida + ' não existe'); return p; }
  const fila = filaDeProducao(todas);
  if (!fila.length) throw new Error('nenhuma pauta aprovada esperando vídeo');
  return fila[0];
}

async function principal() {
  // Modo "só olhar a fila": o workflow usa para não instalar FFmpeg/Python à toa quando não há nada a fazer.
  if (process.argv.includes('--tem-fila')) {
    const tem = (process.env.PAUTA || '').trim() || filaDeProducao(lerPautas()).length ? 'sim' : 'nao';
    c.log('fila de produção: ' + tem);
    if (process.env.GITHUB_OUTPUT) fs.appendFileSync(process.env.GITHUB_OUTPUT, 'tem=' + tem + '\n');
    return;
  }
  let pauta;
  try {
    pauta = escolherPauta();
    const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'video-'));
    c.log('produzindo ' + pauta.id + ' — ' + pauta.tema);
    const inicio = Date.now();
    await garantirFormato(c.lerConfig(), pauta);
    const res = await produzir(pauta, pasta);
    require('./cotas').producao(true);   // vídeo montado: zera as falhas seguidas em dados/cotas.json (a Central lê)
    const minutos = ((Date.now() - inicio) / 60000).toFixed(1);

    const legenda = ['🎬 ' + pauta.id + (pauta.tipo === 'historia' ? ' · história desenhada' : ' · giro da ' + ((pauta.edicao && pauta.edicao.nome) || '?')),
      '📌 ' + pauta.roteiro.titulo,
      '⏱️ ' + res.checagem.duracao.toFixed(1) + ' s · ' + res.checagem.tamanho_mb + ' MB · feito em ' + minutos + ' min',
      '🎙️ Voz: ' + res.voz + (res.trilha ? ' · 🎵 ' + res.trilha.titulo : ' · sem trilha'),
      res.animado ? '🎞️ Animado (legenda palavra por palavra)' : (res.falhaAnimacao ? '⚠️ Animação falhou, saiu com telas paradas: ' + res.falhaAnimacao : ''),
      res.semFoto ? '🖼️ ' + res.semFoto + ' cena(s) sem foto (fundo da cor da editoria)' : '',
      res.checagem.problemas.length ? '⚠️ ' + res.checagem.problemas.join(' · ') : '✅ Checagem técnica: tudo certo',
      (res.checagem.avisos || []).length ? '🏭 Só aviso: ' + res.checagem.avisos.join(' · ') : '',
      (pauta.alertas || []).length ? '⚠️ Da pauta: ' + pauta.alertas.join(' · ') : '',
      pauta.vence_em ? '⏳ Publique até ' + ag.diaHoraBR(pauta.vence_em) : '',
      pauta.tipo === 'historia' ? '' : '\nPara trocar uma foto, responda esta mensagem com termos em inglês: "cena 2: hospital corridor"'].filter(Boolean).join('\n');
    if (process.env.SO_TESTE === 'true') {
      // modo teste (workflow "Produzir vídeo" com "teste" marcado): manda o vídeo e NÃO muda a pauta nem os registros
      await c.telegramArquivo('sendVideo', { caption: ('🧪 TESTE — não muda a pauta, sem botões\n' + legenda).slice(0, 1000), supports_streaming: true,
        width: v.LARGURA, height: v.ALTURA, duration: Math.round(res.checagem.duracao) }, { video: res.mp4 });
      c.log('teste enviado: ' + res.checagem.duracao.toFixed(1) + ' s, ' + res.checagem.tamanho_mb + ' MB');
      return;
    }
    // agente revisor (config.yml → revisor): confere o vídeo no lugar do Igor
    const cfg = c.lerConfig();
    const rv = require('./revisor');
    const modoRev = rv.modo(cfg);
    // história desenhada: decisão e "assistir" próprios (não tem notícia nem foto para trocar)
    const hi = pauta.tipo === 'historia' ? require('./historias') : null;
    const decidir = hi ? hi.decidirVideoHistoria : rv.decidirVideo;
    let decisao = modoRev === 'desligado' ? null : decidir(pauta, res, cfg);   // 1º a checagem técnica (código)
    if (decisao && decisao.acao === 'aprovar') {
      // tecnicamente limpo: o revisor ASSISTE o vídeo (imagem e som) antes de decidir
      c.log('revisor: assistindo o vídeo');
      const visao = hi ? await hi.assistirHistoria(cfg, pauta, res.mp4) : await rv.assistirVideo(cfg, pauta, res.mp4, res.segs);
      decisao = decidir(pauta, res, cfg, new Date(), visao);
      c.log('revisor do vídeo: ' + decisao.acao + (decisao.motivos.length ? ' — ' + decisao.motivos.join(' | ').slice(0, 300) : ''));
    }
    if (decisao && decisao.acao === 'refazer') {
      // problema: 1ª vez troca as imagens ruins; 2ª vez, imagem ainda ruim fica de fora (o vídeo com defeito nem é mandado)
      const trocadas = (decisao.trocas || []).map(x => require('./cliques').trocarImagem(pauta, 'cena ' + x.cena + ': ' + x.termos));
      for (const i of decisao.semImagem || []) if (pauta.roteiro.cenas[i - 1]) pauta.roteiro.cenas[i - 1].sem_imagem = true;
      // longo demais (12/12/2026): gravar o MESMO texto de novo não resolve; o texto volta para a IA encurtar
      const longo = !hi && decisao.motivos.find(m => /longo demais/i.test(m));
      if (longo) trocadas.push(await encurtarRoteiro(cfg, pauta, res.checagem.duracao));
      if ((decisao.semImagem || []).length) trocadas.push('Na dúvida, fica de fora: notícia(s) ' + decisao.semImagem.join(', ') + ' sem imagem (tela só de texto).');
      pauta.revisor_video = { refeitos: ((pauta.revisor_video && pauta.revisor_video.refeitos) || 0) + 1, motivos: decisao.motivos,
        trocas: decisao.trocas || [], sem_imagem: decisao.semImagem || [] };
      // imagem recusada não volta quando o vídeo é refeito (28/12/2026)
      const ruins = (decisao.trocas || []).map(x => x.cena).concat(decisao.semImagem || []);
      pauta.imagens_recusadas = [...new Set((pauta.imagens_recusadas || []).concat(...ruins.map(i => (res.imagensPorCena || [])[i - 1] || [])))];
      pauta.producao_pedida = new Date().toISOString();
      (pauta.historico = pauta.historico || []).push({ ts: pauta.producao_pedida, acao: 'revisor: refazer vídeo (' + decisao.motivos.join(' · ').slice(0, 150) + ')' });
      c.salvarJson(path.join(c.ARQ.pautas, pauta.id + '.json'), pauta);
      await c.telegram('🤖 Editor: o vídeo de ' + pauta.id + ' saiu com problema. Refazendo (' + pauta.revisor_video.refeitos + 'ª vez).\n' +
        decisao.motivos.map(m => '• ' + m).join('\n') + (trocadas.length ? '\n🖼️ ' + trocadas.join(' ') : ''));
      await c.dispararWorkflow('producao.yml', {});
      return;
    }
    if (mantemAntigo(pauta, decisao)) {
      c.log('vídeo novo reprovado: o antigo continua valendo');
      await c.telegram('🤖 Editor: o vídeo novo de ' + pauta.id + ' não passou. Continua valendo o que já estava aprovado' +
        (pauta.agendado ? ' (sai ' + ag.diaHoraBR(pauta.agendado) + ')' : '') + '.\n' + decisao.motivos.map(m => '• ' + m).join('\n').slice(0, 800));
      return;
    }
    // teste das 19h: vídeo reprovado não fica esperando ninguém; entra a reserva ou, sem ela, um debate (robo/teste19.js)
    if (pauta.teste_19h && modoRev === 'sozinho' && decisao.acao === 'descartar') {
      await require('./teste19').videoReprovado(cfg, lerPautas(), pauta, decisao.motivos);
      return;
    }
    const aprovaSozinho = modoRev === 'sozinho' && decisao.acao === 'aprovar';
    const notaRevisor = decisao ? '\n' + (decisao.acao === 'aprovar' && modoRev === 'sozinho'
      ? (pauta.reserva ? '🧯 Editor aprovou a reserva: fica guardada e só sai se um horário ficar vazio.' : '🤖 Editor aprovou o vídeo: agenda no horário da edição.') + ((decisao.avisos || []).length
        ? '\nℹ️ ' + decisao.avisos.join(' · ').slice(0, 300) : '') : rv.textoDecisao(decisao, modoRev)) : '';
    const msg = await c.videoNoTelegram({ caption: (notaRevisor.trim() + '\n' + legenda).trim().slice(0, 1000), supports_streaming: true,
      width: v.LARGURA, height: v.ALTURA, duration: Math.round(res.checagem.duracao),
      reply_markup: aprovaSozinho ? undefined : BOTOES_VIDEO(pauta.id) }, res.mp4, aprovaSozinho);

    pauta.status = 'com_video';
    pauta.video = {
      produzido_em: new Date().toISOString(), duracao: res.checagem.duracao, tamanho_mb: res.checagem.tamanho_mb,
      file_id: msg.video && msg.video.file_id, telegram_msg: msg.message_id, prompts: res.prompts,
      minutos_producao: Number(minutos), voz: res.voz, trilha: res.trilha || null, problemas: res.checagem.problemas, avisos_fabrica: res.checagem.avisos || [], consertos_fabrica: res.checagem.consertos || [], versao: (pauta.video ? pauta.video.versao : 0) + 1,
    };
    if (msg.message_id) (pauta.mensagens = pauta.mensagens || []).push(msg.message_id);
    (pauta.historico = pauta.historico || []).push({ ts: new Date().toISOString(), acao: 'vídeo produzido' });
    c.salvarJson(path.join(c.ARQ.pautas, pauta.id + '.json'), pauta);
    c.acrescentarJsonl(c.ARQ.videos, {
      video_id: pauta.id, data: new Date().toISOString(), status: 'aguardando_aprovacao', categoria: pauta.categoria,
      duracao: res.checagem.duracao, gancho: pauta.roteiro.gancho_fala, titulo: pauta.roteiro.titulo,
      cenas: (pauta.roteiro.cenas || []).length, imagens: res.imagens.length, minutos_producao: Number(minutos),
      trilha: res.trilha ? res.trilha.arquivo : null,
    });
    // conta ao workflow onde está o arquivo, para ele guardar como artefato
    if (process.env.GITHUB_ENV) fs.appendFileSync(process.env.GITHUB_ENV, 'VIDEO_ID=' + pauta.id + '\nVIDEO_MP4=' + res.mp4 + '\n');
    // aprovado pelo revisor: o mesmo caminho do ✅ Aprovar vídeo; o agendamento fica com os cliques (lá estão as chaves da Meta e do Buffer)
    if (aprovaSozinho) {
      const k = require('./cliques');
      const ap = k.aplicarAcao(pauta, 'va', c.horaBR(), new Date().toISOString());
      if (ap.salvar) {
        soltarAgendamento(pauta);
        pauta.revisor_agendar = new Date().toISOString();
        pauta.historico.push({ ts: pauta.revisor_agendar, acao: 'vídeo aprovado pelo agente revisor' });
        c.salvarJson(path.join(c.ARQ.pautas, pauta.id + '.json'), pauta);
        for (const reg of ap.registros || []) c.acrescentarJsonl(c.ARQ[reg.arquivo], reg.dados);
        // os cliques começam quando esta produção terminar de salvar (mesmo grupo "giro-dados")
        if (!(await c.dispararWorkflow('cliques.yml', {})))
          await c.telegram('⚠️ ' + pauta.id + ': vídeo aprovado pelo revisor, mas não consegui chamar o agendamento. ' +
            'Ele sai na próxima rodada de segurança dos cliques (até 3 h) — ou rode "Cliques do Telegram" na aba Actions.');
      } else await c.telegram('⚠️ ' + pauta.id + ': o revisor aprovou o vídeo, mas a pauta não aceitou (' + ap.aviso + '). Aprove você.', BOTOES_VIDEO(pauta.id));
    }
    c.log('pronto: ' + res.checagem.duracao.toFixed(1) + ' s, ' + res.checagem.tamanho_mb + ' MB, ' + fotosBanco.USO.fotos + ' fotos');
    // Ainda tem pauta esperando vídeo? Pede a próxima produção (ela começa quando esta terminar de salvar).
    // Um vídeo por execução: assim cada vídeo fica guardado como artefato com o próprio nome.
    const resto = filaDeProducao(lerPautas());
    if (resto.length) {
      c.log('ainda há ' + resto.length + ' na fila de produção: chamando a próxima');
      await c.dispararWorkflow('producao.yml', {});
    }
  } catch (e) {
    require('./cotas').producao(false, e);   // vigia de riscos (10/12): a Central conta as produções seguidas que falharam
    await c.avisarErro('produção do vídeo' + (pauta ? ' (' + pauta.id + ')' : ''), e);
    process.exit(1);
  }
}

if (require.main === module) principal();
module.exports = { ordemImagens, contextoDaCena, imagemDaCena, mantemAntigo, soltarAgendamento, garantirFormato, cortePercentual, encurtarRoteiro, planoDeFotos, SEGUNDOS_POR_FOTO, gruposDeBlocos, narrarEmPartes, montarFrases, montarBlocos, montarSegmentos, calcularZoom, produzir, precisaVideo, filaDeProducao, BOTOES_VIDEO };
