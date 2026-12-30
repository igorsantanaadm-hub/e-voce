// 📺 Robô E Você? — DEBATES DA SEMANA (vídeo longo do YouTube, 16/12/2026; veio do resumo da semana do VARzeiro)
// Todo domingo: junta os DEBATES que foram ao ar nos últimos 7 dias (fatos e lados já checados em 2 veículos ou fonte
// oficial; as HISTÓRIAS inventadas não entram), a IA escreve uma fala mais longa para cada parte de cada debate, o código e o
// revisor conferem, a produção de sempre faz as partes em pé no formato balança (robo/producao.js) e robo/horizontal.js
// monta o vídeo DEITADO (16:9), com painel de capítulos (um por debate), e a capa.
// Cada debate = 1 capítulo com as partes de sempre: o fato, quem defende, quem critica e a pergunta ("E você?").
// Publicação: direto na API do YouTube (robo/youtube_envio.js), porque o Buffer só publica Shorts. Sem os segredos
// do YouTube, ou se o revisor achou problema, o vídeo vai para o Telegram e fica na aba Actions para você subir à mão.
// Nada de pesquisa nova: nenhum fato entra sem ter passado pela checagem do debate do dia.
// Liga/desliga e limites: config.yml → semana. Registro de cada vídeo: semana/S<AAMMDD>.json.
const fs = require('fs');
const os = require('os');
const path = require('path');
const c = require('./comum');
const r = require('./regras');
const P = require('./prompts');

const PASTA = path.join(c.RAIZ, 'semana');
const PADRAO = {
  ligado: true,
  dias: 7,                 // janela: debates dos últimos X dias
  debates_max: 7,          // capítulos, no máximo
  debates_min: 3,          // com menos debates do que isso na semana, não sai vídeo (avisa no Telegram)
  duracao_min_seg: 240,
  duracao_max_seg: 540,
  montagem: 'animada',     // animada = vídeo em pé + painel · palco = tela deitada inteira, com cenas desenhadas pela IA (robo/longo)
  publicar: 'youtube',     // youtube = sobe sozinho (com os segredos do YouTube) · telegram = só manda para você subir
  blocos_por_voz: 0,       // 0 = uma gravação por voz (3 pedidos de voz); N = grava de N em N partes (até 3 pedidos por grupo)
  canal: 'e voce',         // o nome do canal autorizado no YouTube tem que conter isto (trava contra o canal errado)
};
const cfgSemana = cfg => Object.assign({}, PADRAO, (cfg && cfg.semana) || {});

const PUBLICADOS = ['video_aprovado', 'publicado'];   // debate que foi ao ar (o vídeo foi aprovado e agendado)
const EXTENSO = ['zero', 'um', 'dois', 'três', 'quatro', 'cinco', 'seis', 'sete', 'oito', 'nove', 'dez', 'onze', 'doze'];
const doisDig = n => String(n).padStart(2, '0');
const minuscula = s => s ? s.charAt(0).toLowerCase() + s.slice(1) : s;
const semEmoji = s => String(s || '').replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}\u{200D}]/gu, '').replace(/\s+/g, ' ').trim();
const copia = x => JSON.parse(JSON.stringify(x));

// ================================================================== regras puras (testáveis sem internet)

// "S261220" (domingo de 20/12/2026). As pautas do dia são E<AAMMDD>-<n>: não tem como confundir.
function idSemana(agora = new Date()) {
  const p = c.partesBR(agora);
  return 'S' + String(p.ano).slice(2) + doisDig(p.mes) + doisDig(p.dia);
}
// "14 a 20/12" (ou "28/11 a 04/12" quando vira o mês)
function rotuloSemana(agora = new Date(), dias = 7) {
  const fim = c.partesBR(agora), ini = c.partesBR(new Date(agora.getTime() - (dias - 1) * 86400000));
  return ini.mes === fim.mes ? doisDig(ini.dia) + ' a ' + doisDig(fim.dia) + '/' + doisDig(fim.mes)
    : doisDig(ini.dia) + '/' + doisDig(ini.mes) + ' a ' + doisDig(fim.dia) + '/' + doisDig(fim.mes);
}
const dentro = (p, agora, dias) => {
  const t = Date.parse(p.criada_em || '');
  return Number.isFinite(t) && t <= agora.getTime() && t >= agora.getTime() - dias * 86400000;
};
// já foi ao ar: horário de publicação no passado (pauta sem horário conta pelo status)
const jaSaiu = (p, agora) => !(p.edicao && p.edicao.publicar_em) || Date.parse(p.edicao.publicar_em) <= agora.getTime();
const ehHistoria = p => p.tipo === 'historia' || p.categoria === 'historia';
// só o formato balança (desde 08/12/2026): as partes fato, quem defende e quem critica, e o tema checado
const ehBalanca = p => p.roteiro && p.roteiro.formato === 'balanca' &&
  (p.roteiro.cenas || []).map(x => x.papel).join(',') === 'fato,a,b';

// Debates da semana que foram ao ar, do mais antigo ao mais novo, sem repetir tema (quando o mesmo tema voltou em outro dia,
// fica a versão mais NOVA). Cada um vira uma "notícia" renumerada de 1 a N, com as partes originais (as telas do dia).
function debatesDaSemana(pautas, agora = new Date(), dias = 7) {
  const lista = (pautas || []).filter(p => p && !ehHistoria(p) && PUBLICADOS.includes(p.status) && dentro(p, agora, dias) &&
    jaSaiu(p, agora) && ehBalanca(p))
    .map(p => ({ p, n: (p.noticias || []).find(x => x.n === p.roteiro.cenas[0].noticia) }))
    .filter(x => x.n && x.n.checagem)
    .sort((a, b) => String(a.p.criada_em).localeCompare(String(b.p.criada_em)));
  const ficam = [];
  const assunto = x => x.n.assunto || x.p.tema || x.n.manchete || '';
  for (const x of lista.slice().reverse()) {
    if (ficam.some(f => r.mesmoAssunto(assunto(x), assunto(f)))) continue;
    ficam.push(x);
  }
  return ficam.reverse().map((x, i) => Object.assign(copia(x.n), { n: i + 1, _cenas: copia(x.p.roteiro.cenas),
    _pergunta_curta: x.p.roteiro.pergunta_curta || '', _pauta: x.p.id, _dia: (x.p.edicao && x.p.edicao.publicar_em) || x.p.criada_em }));
}

// O que a IA recebe de cada debate: os fatos checados, os dois lados registrados, o dia e como saiu no vídeo do dia
function blocoParaIA(debates) {
  const dias = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
  return (debates || []).map(n => {
    const k = n.checagem;
    const p = c.partesBR(new Date(n._dia));
    const parte = papel => ((n._cenas || []).find(x => x.papel === papel) || {}).fala || '';
    return 'DEBATE ' + n.n + ' [' + n.editoria + '] · foi ao ar na ' + dias[p.semana] + ', ' + doisDig(p.dia) + '/' + doisDig(p.mes) + ': ' + k.fato_central +
      '\nConfirmado:\n' + (k.afirmacoes || []).filter(a => a.status === 'CONFIRMADO').map(a => '- ' + a.texto).join('\n') +
      (k.ressalvas ? '\nRessalvas (não afirme o contrário): ' + k.ressalvas : '') +
      (k.lados ? '\nLados registrados: ' + k.lados : '') +
      [['A (quem defende)', k.lado_a], ['B (quem critica)', k.lado_b]].filter(([, l]) => l && l.argumento)
        .map(([nome, l]) => '\nLado ' + nome + ': ' + (l.quem ? l.quem + ': ' : '') + l.argumento + (l.dado ? ' | dado: ' + l.dado : '')).join('') +
      (k.data_do_fato ? '\nQuando: ' + k.data_do_fato : '') +
      '\nComo saiu no vídeo do dia: fato "' + parte('fato') + '" | quem defende "' + parte('a') + '" | quem critica "' + parte('b') + '"' +
      (n._pergunta_curta ? '\nPergunta do dia: ' + n._pergunta_curta : '');
  }).join('\n\n');
}

const SEM_DIGITO = /\d/;
const FIM_TELA = 'Siga o *E Você?*';
const falaFim = pergunta => {
  const p = semEmoji(pergunta);
  return 'Esses foram os debates da semana. Agora é com você: ' + (p && !SEM_DIGITO.test(p) ? minuscula(p) + ' ' : '') +
    'Comenta o número do debate e o seu lado, sim ou não. E segue o E Você? para o debate de cada dia.';
};

// Numera os capítulos na ordem do roteiro (de novo depois de um corte): o rótulo do topo ("DEBATE 2"), a fala da pergunta
// ("E você? ... Comenta: debate dois, sim ou não.") e a linha da tela ("Comenta 2 + SIM ou NÃO"). Puro, testável.
function numerarCapitulos(roteiro) {
  const ordem = [];
  for (const cn of roteiro.cenas || []) if (!ordem.includes(cn.noticia)) ordem.push(cn.noticia);
  for (const cn of roteiro.cenas || []) {
    const pos = ordem.indexOf(cn.noticia) + 1;
    cn.fixa_rotulo = 'DEBATE ' + pos;
    if (cn.papel === 'pergunta') {
      cn.fala = 'E você? ' + cn.pergunta_debate + ' Comenta: debate ' + (EXTENSO[pos] || 'número ' + pos) + ', sim ou não.';
      cn.comenta = 'Comenta *' + pos + '* + SIM ou NÃO';
    }
  }
  return roteiro;
}

// O código confere o que a IA devolveu: só debates que existem, sem repetir, no máximo debates_max. As TELAS de cada
// parte são as do vídeo do dia (marcos, cartões, fontes, já conferidos); da IA vêm só as falas, o capítulo e a pergunta.
function arrumarSemana(k, debates, sc = PADRAO, semana = '') {
  const vistos = new Set();
  const cenas = [];
  const limpa = (x, max) => String(x || '').replace(/\s+/g, ' ').trim().slice(0, max);
  for (const x of (k && k.capitulos) || []) {
    const n = (debates || []).find(y => y.n === Number(x.debate));
    if (!n || vistos.has(n.n) || vistos.size >= sc.debates_max) continue;
    vistos.add(n.n);
    const capitulo = limpa(String(x.capitulo || n._pergunta_curta || n.assunto || '').replace(/\*/g, ''), 40);
    const falas = { fato: x.fala_fato, a: x.fala_a, b: x.fala_b };
    for (const base of n._cenas || []) {
      cenas.push(Object.assign(copia(base), { noticia: n.n, fala: limpa(falas[base.papel], 700), capitulo, pergunta_curta: n._pergunta_curta }));
    }
    let pergunta = limpa(semEmoji(x.pergunta), 120);
    if (!pergunta || SEM_DIGITO.test(pergunta)) pergunta = 'Qual lado você escolhe?';   // nada de algarismo na fala
    if (!/[?]$/.test(pergunta)) pergunta += '?';
    cenas.push({ noticia: n.n, editoria: n.editoria || '', papel: 'pergunta', imagens: [], imagem_prompt: '', imagem_ia: '',
      tela: 'E você?', destaque: '', fonte_tela: '', capitulo, pergunta_curta: n._pergunta_curta, pergunta_debate: pergunta, fala: '' });
  }
  let titulo = String((k && k.titulo) || '').replace(/\s*\|\s*E Voc[eê]\??\s*$/i, '').trim() || 'Debates da semana';
  titulo = titulo.slice(0, 100 - ' | E Você?'.length) + ' | E Você?';
  const roteiro = {
    formato: 'balanca', semana: true,
    gancho_fala: limpa(k && k.gancho_fala, 240), gancho_tela: 'Os debates da *semana*',
    // a abertura e o fim (sem debate próprio) mostram isto no topo; a abertura não tem SIM e NÃO
    pergunta_curta: 'Debates da semana', fixa_rotulo: 'OS DOIS LADOS, COM DADOS',
    sobre: semana ? 'Semana de ' + semana : 'Debates da semana', sem_botoes: true, comenta: 'Comenta o *número* + SIM ou NÃO',
    cenas, fechamento_fala: falaFim(k && k.pergunta), fechamento_tela: FIM_TELA, serie: 'Debates da semana',
    titulo, capa_texto: limpa(String((k && k.capa_texto) || '').replace(/\*/g, ''), 40) || (cenas[0] ? cenas[0].capitulo : 'Debates da semana'),
    descricao: limpa(k && k.descricao, 600), pergunta: limpa(k && k.pergunta, 120),
    hashtags: Array.isArray(k && k.hashtags) ? k.hashtags.slice(0, 4) : ['debate', 'brasil'],
  };
  return numerarCapitulos(r.nomeDoCanal(roteiro));
}

// Equilíbrio entre os lados, debate por debate (o canal não toma lado): até 25% de diferença de palavras.
// As travas do formato balança do dia só olham o 1º debate; aqui vale para todos. "notícia N:" deixa cortar o capítulo.
function ladosDaSemana(roteiro) {
  const alertas = [];
  const debates = [...new Set((roteiro.cenas || []).map(x => x.noticia))];
  for (const d of debates) {
    const parte = papel => (roteiro.cenas || []).find(x => x.noticia === d && x.papel === papel);
    const a = parte('a'), b = parte('b');
    if (!a || !b) { alertas.push('notícia ' + d + ': opinião: falta um dos lados do debate'); continue; }
    const pa = r.palavras(a.fala), pb = r.palavras(b.fala);
    if (!pa || !pb || Math.max(pa, pb) > Math.min(pa, pb) * 1.25 + 2)
      alertas.push('notícia ' + d + ': lados desequilibrados (quem defende tem ' + pa + ' palavras e quem critica ' + pb + ')');
  }
  return alertas;
}

// Alertas que impedem o envio automático: fato sem fonte, opinião, debates misturados, impacto sem fonte, algarismo na fala,
// palavra proibida, lados desequilibrados. Só aviso: duração e abertura (aqui maiores de propósito) e as travas do formato
// balança pensadas para UM debate por vídeo (as partes "fato,a,b", a pergunta fixa, o "comenta sim ou não" no fim).
const GRAVE = /detalhe sem fonte|opini[aã]o|not[ií]cias misturadas|impacto sem fonte|algarismo|palavra proibida|desequilibr/i;
const SO_AVISO_SEMANA = /abertura longa|abertura em forma de lista|formato balança: as partes|lados desequilibrados: quem defende|pergunta fixa|o fim não pede/i;
function separarAlertas(alertas) {
  const lista = (alertas || []).filter(a => !SO_AVISO_SEMANA.test(a));
  return { graves: lista.filter(a => GRAVE.test(a)), avisos: lista.filter(a => !GRAVE.test(a)) };
}

// Na dúvida, fica de fora: tira os debates apontados nos alertas graves ("notícia 3: ...", "debate 3: ..." ou "cena 7: ...",
// que é a POSIÇÃO da parte no roteiro; o revisor usa os três), com TODAS as partes deles, desde que sobrem pelo menos
// "minimo" debates. Devolve { roteiro, cortadas (números dos debates), resto (graves que não dá para resolver cortando) }.
function cortarCapitulos(roteiro, graves, minimo = 3) {
  const ruins = new Set(), resto = [];
  for (const g of graves || []) {
    const m = String(g).match(/(?:not[ií]cia|debate) (\d+)/i), cn = String(g).match(/\bcena (\d+)/i);
    const pelaCena = cn && ((roteiro.cenas || [])[Number(cn[1]) - 1] || {}).noticia;
    if (m) ruins.add(Number(m[1])); else if (pelaCena) ruins.add(pelaCena); else resto.push(g);
  }
  const sobram = new Set((roteiro.cenas || []).filter(cn => !ruins.has(cn.noticia)).map(cn => cn.noticia)).size;
  if (!ruins.size || sobram < minimo) return { roteiro, cortadas: [], resto: graves || [] };
  roteiro.cenas = roteiro.cenas.filter(cn => !ruins.has(cn.noticia));
  return { roteiro: numerarCapitulos(roteiro), cortadas: [...ruins], resto };
}

// Abertura, capa e título só prometem o que está no vídeo. No teste de 25/12 a notícia do Neymar caiu na reescrita e a capa
// continuou com o nome dele. Nome próprio que só aparece em notícia que ficou de fora → o código troca o texto. (puro, testável)
function semPromessaVazia(roteiro, noticias) {
  const palavras = t => String(t || '').split(/[^\p{L}\p{N}]+/u).filter(p => p.length >= 4), cenas = roteiro.cenas || [];
  const noVideo = new Set(cenas.flatMap(cn => [cn.fala, cn.tela, cn.capitulo].flatMap(palavras)).map(r.norm));
  const usadas = new Set(cenas.map(cn => cn.noticia));
  const fora = new Set((noticias || []).filter(n => !usadas.has(n.n)).flatMap(n => palavras((n.checagem || {}).fato_central + '. ' + (n.manchete || '')))
    .filter(p => /^\p{Lu}/u.test(p)).map(r.norm).filter(p => !noVideo.has(p)));
  const falta = t => palavras(t).find(p => fora.has(r.norm(p))), trocas = [], cap = cenas[0] && cenas[0].capitulo;
  const trocar = (campo, texto) => { const p = falta(roteiro[campo]); if (p) { trocas.push(campo + ' (' + p + ')'); roteiro[campo] = texto; } };
  trocar('gancho_fala', 'Vem ver os temas que dividiram o Brasil nesta semana.'); trocar('gancho_tela', 'Os debates da *semana*');
  trocar('capa_texto', cap || 'Debates da semana'); trocar('titulo', (cap ? cap + ' e mais: ' : '') + 'debates da semana | E Você?');
  if (falta(roteiro.descricao)) { trocas.push('descricao'); roteiro.descricao = String(roteiro.descricao).split(/(?<=[.!?])\s+/).filter(f => !falta(f)).join(' '); }
  return trocas;
}

const debatesNoRoteiro = roteiro => [...new Set((roteiro.cenas || []).map(x => x.noticia))];

// Descrição do YouTube: o texto da IA, os capítulos, as fontes (com link: no YouTube o link abre) e os avisos
function descricaoYoutube(roteiro, capitulosTexto, fontes) {
  const partes = [roteiro.descricao || 'Os debates da semana no E Você?: os dois lados de cada tema, com dados e fontes.'];
  if (capitulosTexto) partes.push('Capítulos:\n' + capitulosTexto);
  if ((fontes || []).length) partes.push('Fontes (os dados de cada lado foram checados em 2 veículos ou fonte oficial):\n' +
    fontes.slice(0, 25).map(f => '• ' + r.nomeVeiculo(f.dominio) + ': ' + f.url).join('\n'));
  partes.push('O canal não toma lado: o debate é seu. Vídeo narrado por IA.');
  if (roteiro.pergunta) partes.push(roteiro.pergunta);
  partes.push(r.hashtagsFinais(roteiro.hashtags).join(' '));
  return partes.join('\n\n').replace(/[<>]/g, '').slice(0, 5000);
}

// Duração estimada só dos capítulos (sem abertura e fim) abaixo do que a IA deveria entregar? Devolve os segundos ou 0.
const alvoCapitulos = sc => Math.max(120, sc.duracao_min_seg - 40);
function curtoDemais(roteiro, sc = PADRAO) {
  const s = r.estimarDuracao({ cenas: roteiro.cenas || [] });
  return s < alvoCapitulos(sc) ? s : 0;
}

// ================================================================== IA (internet)

async function escrever(cfg, sc, debates, extra) {
  const s = require('./servicos');
  const S = { type: 'STRING' };
  const schema = { type: 'OBJECT', properties: {
    gancho_fala: S,
    capitulos: { type: 'ARRAY', items: { type: 'OBJECT', properties: {
      debate: { type: 'INTEGER' }, capitulo: S, fala_fato: S, fala_a: S, fala_b: S, pergunta: S,
    }, required: ['debate', 'capitulo', 'fala_fato', 'fala_a', 'fala_b', 'pergunta'] } },
    titulo: S, capa_texto: S, descricao: S, pergunta: S, hashtags: { type: 'ARRAY', items: S },
  }, required: ['gancho_fala', 'capitulos', 'titulo', 'capa_texto', 'descricao', 'pergunta', 'hashtags'] };
  const nmax = Math.min(debates.length, sc.debates_max);
  const nmin = Math.min(nmax, Math.max(sc.debates_min, nmax - 1));   // quase todos: o vídeo é a semana inteira
  // a abertura e o fim entram pelo código: a IA conta só o tempo dos capítulos
  const sistema = P.SEMANA.replace('{NMIN}', nmin).replace('{NMAX}', nmax)
    .replace('{MIN}', alvoCapitulos(sc)).replace('{MAX}', Math.max(180, sc.duracao_max_seg - 60));
  const pedido = 'SEMANA: ' + rotuloSemana(new Date(), sc.dias) + '\n\n' + blocoParaIA(debates) + (extra ? '\n\n' + extra : '');
  return s.gemini(cfg, sistema, pedido, schema, 0.6, 'Debates da semana');
}

// Confere o roteiro: travas do código + equilíbrio dos lados + revisão da IA (a mesma do debate do dia), com os limites da semana
async function conferir(cfg, sc, roteiro, debates) {
  const pa = require('./pautas');
  const cfgT = Object.assign({}, cfg, { duracao_min_seg: sc.duracao_min_seg, duracao_max_seg: sc.duracao_max_seg, noticias_minimo: sc.debates_min });
  const usados = debates.filter(n => (roteiro.cenas || []).some(cn => cn.noticia === n.n));
  return r.travas(roteiro, usados, cfgT).concat(ladosDaSemana(roteiro), await pa.revisar(cfg, roteiro, usados));
}

// ================================================================== principal

function lerPautas() {
  if (!fs.existsSync(c.ARQ.pautas)) return [];
  return fs.readdirSync(c.ARQ.pautas).filter(a => a.endsWith('.json')).sort()
    .map(a => c.lerJson(path.join(c.ARQ.pautas, a), null)).filter(Boolean);
}

async function principal() {
  const cfg = c.lerConfig();
  const sc = cfgSemana(cfg);
  const teste = process.env.SO_TESTE === 'true';
  const forcar = process.env.FORCAR === 'true';
  const agora = new Date();
  const id = idSemana(agora) + (teste ? '-teste' : '');
  const arquivo = path.join(PASTA, id + '.json');
  const semana = rotuloSemana(agora, sc.dias);
  let reg = null;
  // no teste nada é gravado no repositório (só o Telegram recebe)
  const guardar = () => { if (!teste) c.salvarJson(arquivo, reg); };
  try {
    if (sc.ligado === false && !forcar && !teste) { c.log('debates da semana desligados (config.yml → semana.ligado)'); return; }
    const anterior = c.lerJson(arquivo, null);
    if (anterior && anterior.status === 'publicado' && !forcar) { c.log(id + ' já foi publicado: ' + (anterior.youtube || {}).url); return; }

    // 1. o material da semana (só debates que já foram ao ar; histórias não entram)
    const debates = debatesDaSemana(lerPautas(), agora, sc.dias);
    c.log('1/5 semana ' + semana + ': ' + debates.length + ' debates que foram ao ar');
    if (debates.length < sc.debates_min) {
      // teste das 19h (30/12/2026): nesses dias não há debate, então faltar debate é o esperado: pula sem aviso de problema
      const t19 = require('./teste19');
      if (Array.from({ length: sc.dias + 1 }, (_, i) => t19.diaBR(new Date(agora.getTime() - i * 86400000).toISOString())).some(d => t19.noPeriodo(cfg, d))) {
        c.log('teste das histórias às 19h: ' + debates.length + ' debate(s) na semana, o vídeo longo fica para depois do teste'); return; }
      await c.telegram('📺 Debates da semana: só ' + debates.length + ' debate(s) foram ao ar nos últimos ' + sc.dias +
        ' dias (mínimo ' + sc.debates_min + '). Esta semana fica sem vídeo longo.');
      return;
    }

    // 2. roteiro (IA) + conferência (código e revisor); problema grave → reescreve 1 vez; sobrou → corta o debate
    c.log('2/5 roteiro');
    let roteiro = arrumarSemana(await escrever(cfg, sc, debates), debates, sc, semana);
    // curto demais (lição do VARzeiro, 16/12): pede de novo, com mais debates e todos os fatos confirmados
    const curto = curtoDemais(roteiro, sc);
    if (curto) {
      c.log('roteiro curto (~' + curto + ' s de capítulos); pedindo de novo');
      roteiro = arrumarSemana(await escrever(cfg, sc, debates, 'ROTEIRO ANTERIOR (JSON):\n' + JSON.stringify(roteiro) +
        '\n\nFICOU CURTO: ~' + curto + ' s de capítulos. Use MAIS debates da lista (pelo menos ' + Math.min(debates.length, sc.debates_max) +
        ' se houver) e TODOS os fatos confirmados, ressalvas e lados de cada um. Sem inventar nada para encher.'), debates, sc, semana);
    }
    let { graves, avisos } = separarAlertas(await conferir(cfg, sc, roteiro, debates));
    if (graves.length) {
      c.log('revisor: ' + graves.length + ' problema(s); reescrevendo — ' + graves.join(' | ').slice(0, 300));
      roteiro = arrumarSemana(await escrever(cfg, sc, debates, 'ROTEIRO ANTERIOR (JSON):\n' + JSON.stringify(roteiro) +
        '\n\nPROBLEMAS QUE O REVISOR ACHOU (corrija todos, sem criar outros; mantenha os outros capítulos e o tamanho de cada fala):\n' + graves.map(g => '- ' + g).join('\n')), debates, sc, semana);
      ({ graves, avisos } = separarAlertas(await conferir(cfg, sc, roteiro, debates)));
    }
    // redator final (29/12/2026, robo/redator.js): conserta trechos; o que contradiz os fatos entra na regra de cortar o capítulo
    const rd = await require('./redator').passar(roteiro, { cfg, log: c.log, fatos: blocoParaIA(debates), ia: (a, b, e) => require('./servicos').gemini(cfg, a, b, e, 0, 'Redator final') });
    graves = graves.concat(rd.graves); avisos.push(...rd.avisos);
    const corte = cortarCapitulos(roteiro, graves, sc.debates_min);
    roteiro = corte.roteiro;
    graves = corte.resto;
    if (corte.cortadas.length) avisos.push('Na dúvida, fica de fora: debate(s) ' + corte.cortadas.join(', ') + ' cortado(s) pelo revisor');
    const trocas = semPromessaVazia(roteiro, debates);
    if (trocas.length) avisos.push('Abertura, capa ou título citavam assunto que ficou de fora; o código trocou: ' + trocas.join(', '));
    const usados = debates.filter(n => debatesNoRoteiro(roteiro).includes(n.n)).map(n => {
      const x = Object.assign({}, n); delete x._cenas; return x; });

    reg = {
      id, formato: 'semana', criada_em: agora.toISOString(), status: 'produzindo', semana, tema: 'Debates da semana ' + semana,
      edicao: { nome: 'debates da semana', tipo: 'semana', publicar_em: agora.toISOString() },
      limites: { duracao_min_seg: sc.duracao_min_seg - 30, duracao_max_seg: sc.duracao_max_seg + 90 },
      noticias: usados, roteiro, duracao_estimada: r.estimarDuracao(roteiro), alertas: graves.concat(avisos),
      debates: usados.map(n => n._pauta),
      historico: [{ ts: agora.toISOString(), acao: 'roteiro escrito' + (teste ? ' (teste)' : '') }],
    };
    guardar();
    c.log('roteiro: ' + usados.length + ' debates, ' + roteiro.cenas.length + ' partes, ~' + reg.duracao_estimada + ' s' + (graves.length ? ' · ⚠️ ' + graves.join(' | ') : ''));

    // 3 e 4. vídeo: partes em pé (produção de sempre, formato balança) → deitado com painel de capítulos + capa
    const pr = require('./producao');
    const hz = require('./horizontal');
    const video = require('./video');
    const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'semana-'));
    const inicio = Date.now();
    c.log('3/5 partes em pé (produção de sempre, formato balança)');
    // 25/12/2026: palco = tela deitada inteira, com cenas desenhadas pela IA (robo/longo). Se falhar, sai o de sempre, com a mesma voz.
    const montagem = (teste && process.env.MONTAGEM) || sc.montagem;
    let res = null, narracao = null;
    if (montagem === 'palco') {
      try {
        const cfgVoz = c.lerConfig(), blocos = pr.montarBlocos(roteiro), porVez = Number(sc.blocos_por_voz) || 0;
        narracao = porVez ? await pr.narrarEmPartes(blocos, cfgVoz, pasta, porVez) : await require('./voz').gerar(blocos, cfgVoz, pasta);
        res = await require('./longo/longo').produzir(reg, blocos, narracao, pasta, Object.assign({}, cfgVoz, { palco_modelo: sc.palco_modelo }));
      } catch (e) { c.log('⚠️ a tela cheia falhou: ' + e.message + '; fazendo o vídeo de sempre'); avisos.push('Tela cheia falhou (' + e.message.slice(0, 120) + '); saiu o formato com painel'); }
    }
    if (!res) res = await pr.produzir(reg, pasta, Object.assign({ blocosPorVoz: Number(sc.blocos_por_voz) || 0 }, narracao ? { narracao } : {}));
    c.log('4/5 vídeo deitado e capa');
    const caps = hz.capitulos(res.segs, roteiro);
    const mp4 = res.montagem === 'palco' ? res.mp4 : await hz.montar({ vertical: res.mp4, caps, semana: reg.semana, pasta, destino: path.join(pasta, id + '-16x9.mp4') });
    const duracao = video.sonda(mp4);
    const capa = await hz.capa({ texto: roteiro.capa_texto, semana: 'Semana de ' + reg.semana, destino: path.join(pasta, id + '-capa.jpg') });
    const minutos = ((Date.now() - inicio) / 60000).toFixed(1);
    // checagem técnica: as regras do vertical do dia (1080×1920, 30 a 50 s, 45 MB) não valem aqui
    const problemas = res.checagem.problemas.filter(p => !/arquivo grande|^tamanho|curto demais|longo demais/.test(p));
    if (duracao < reg.limites.duracao_min_seg) problemas.push('curto demais: ' + duracao.toFixed(0) + ' s');
    if (duracao > reg.limites.duracao_max_seg) problemas.push('longo demais: ' + duracao.toFixed(0) + ' s');
    const descricao = descricaoYoutube(roteiro, hz.textoCapitulos(caps.youtube), r.fontesDoGiro({ noticias: usados }));
    reg.video = { produzido_em: new Date().toISOString(), duracao: Number(duracao.toFixed(1)), minutos_producao: Number(minutos), voz: res.voz,
      trilha: res.trilha || null, capitulos: caps.youtube, montagem: res.montagem || 'animada', palco: res.palco, problemas, animado: res.animado };
    reg.descricao_youtube = descricao;
    if (process.env.GITHUB_ENV) fs.appendFileSync(process.env.GITHUB_ENV, 'VIDEO_ID=' + id + '\nVIDEO_MP4=' + mp4 + '\nVIDEO_CAPA=' + capa + '\n');

    // 5. publicação: sozinho no YouTube só com tudo limpo; senão, para você subir
    const yt = require('./youtube_envio');
    const motivoManual = teste ? 'teste (não publica)' : sc.publicar !== 'youtube' ? 'config.yml → semana.publicar: ' + sc.publicar
      : !yt.configurado() ? 'faltam os segredos do YouTube (docs/youtube-automatico.md)' : graves.length ? 'o revisor achou problema: ' + graves.join(' · ')
      : problemas.length ? 'problema técnico: ' + problemas.join(' · ') : '';
    let publicado = null, erroEnvio = '';
    if (!motivoManual) {
      c.log('5/5 enviando ao YouTube');
      try {
        publicado = await yt.publicar({ arquivo: mp4, titulo: roteiro.titulo, descricao, capa, categoria: cfg.youtube_categoria || '25',
          canalEsperado: sc.canal, tags: (roteiro.hashtags || []).concat(['debate', 'E Você', 'debates da semana']) });
      } catch (e) { erroEnvio = e.message; c.log('⚠️ envio ao YouTube falhou: ' + e.message); }
    } else c.log('5/5 sem envio automático: ' + motivoManual);
    reg.status = publicado ? 'publicado' : 'para_subir';
    if (publicado) reg.youtube = Object.assign({ publicado_em: new Date().toISOString() }, publicado);
    reg.historico.push({ ts: new Date().toISOString(), acao: publicado ? 'publicado no YouTube: ' + publicado.url : 'para subir à mão (' + (erroEnvio || motivoManual) + ')' });

    // Telegram: prévia leve (o bot só manda até 50 MB) + o pacote (título e descrição prontos para copiar)
    const prev = hz.previa(mp4, duracao, path.join(pasta, id + '-previa.mp4'));
    const linhas = [(teste ? '🧪 TESTE — ' : '') + '📺 Debates da semana (' + reg.semana + ') · ' + hz.tempo(duracao) + ' · feito em ' + minutos + ' min',
      '📌 ' + roteiro.titulo,
      publicado ? (publicado.repetido ? '✅ Já estava no YouTube: ' : '✅ Publicado no YouTube: ') + publicado.url + (publicado.capa_erro ? '\n🖼️ Capa não entrou (o canal precisa estar verificado por telefone)' : '')
        : '📦 Para subir à mão: ' + (erroEnvio ? 'o envio falhou (' + erroEnvio.slice(0, 200) + ')' : motivoManual) +
          '\nVídeo em alta: aba Actions → "Debates da semana" → Artifacts (fica 7 dias). Esta prévia é leve, só para conferir.',
      '🎙️ ' + res.voz + (res.trilha ? ' · 🎵 ' + res.trilha.titulo : ''),
      avisos.length ? 'ℹ️ ' + avisos.join(' · ').slice(0, 300) : ''].filter(Boolean).join('\n');
    try {
      await c.telegramArquivo('sendVideo', { caption: linhas.slice(0, 1000), supports_streaming: true, width: 960, height: 540,
        duration: Math.round(duracao) }, { video: prev });
    } catch (e) { await c.telegram(linhas + '\n(a prévia não foi: ' + e.message.slice(0, 120) + ')'); }
    try { await c.telegramArquivo('sendPhoto', { caption: '🖼️ Capa dos debates da semana' }, { photo: capa }); } catch (e) { c.log('capa no Telegram: ' + e.message); }
    if (!publicado) await c.telegram('TÍTULO:\n' + roteiro.titulo + '\n\nDESCRIÇÃO:\n' + descricao);
    guardar();
    c.log('pronto: ' + hz.tempo(duracao) + ' · ' + reg.status);
  } catch (e) {
    if (reg) { reg.status = 'falhou'; reg.erro = e.message; guardar(); }
    await c.avisarErro('debates da semana', e);
    process.exit(1);
  }
}

module.exports = { PADRAO, cfgSemana, idSemana, rotuloSemana, debatesDaSemana, blocoParaIA, arrumarSemana, numerarCapitulos, ladosDaSemana,
  separarAlertas, cortarCapitulos, semPromessaVazia, curtoDemais, descricaoYoutube, falaFim, escrever, conferir, lerPautas, principal };

if (require.main === module) principal();
