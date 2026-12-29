// 💬 PERGUNTA DO DIA A DIA (26/12/2026, pedido do Igor): dia sim, dia não, o vídeo das 19h troca a notícia por uma
// pergunta do cotidiano, com os dois lados na tela o vídeo inteiro ("Comeu menos, racha a conta igual?").
// Por quê: até 25/12, 21 debates de notícia somaram 1 comentário e 14 histórias do cotidiano somaram 20.
// O visual é o da balança (robo/balanca.js), sem o cartão "O fato" e sem fonte: aqui não há notícia, só opinião comum.
// Por isso o código barra número, lei, pesquisa e "estudo" no texto. O canal continua sem tomar lado.
// Pauta com tipo "dia_a_dia". Falhou 3 vezes? Volta para a notícia (o vídeo das 19h não deixa de sair).
const fs = require('fs');
const path = require('path');
const c = require('./comum');
const r = require('./regras');
const P = require('./prompts');
const voto = require('./voto');   // 28/12/2026: em vez de SIM e NÃO, a palavra que a pessoa comenta (RACHO ou SÓ O MEU)

const ARQ = path.join(__dirname, '..', 'perguntas_dia.yml');
const TIPO = 'dia_a_dia', TENTATIVAS = 3;
const ehDia = p => !!p && p.tipo === TIPO;
const AVISO = 'Pergunta do dia a dia: os argumentos são opiniões comuns, não dados. O canal não toma lado: o debate é seu.';

// ------------------------------------------------------------------ de quem é a vez (puro, testável)
// Olha o último vídeo das 19h ANTES desta edição: foi pergunta → hoje é notícia; foi notícia → hoje é pergunta.
// Se o editor já descartou uma pergunta nesta mesma edição, vai de notícia.
function eDiaDePergunta(cfg, pautas, edicao) {
  const d = (cfg && cfg.dia_a_dia) || {};
  if (!d.ativo || (cfg.revisor || 'sozinho') !== 'sozinho') return false;
  const daNoite = (pautas || []).filter(p => p && p.tipo !== 'historia' && p.edicao && p.edicao.publicar_em);
  if (daNoite.some(p => ehDia(p) && p.edicao.publicar_em === edicao.publicar_em && p.status === 'descartada')) return false;
  const antes = daNoite.filter(p => p.status !== 'descartada' && Date.parse(p.edicao.publicar_em) < Date.parse(edicao.publicar_em))
    .sort((a, b) => Date.parse(b.edicao.publicar_em) - Date.parse(a.edicao.publicar_em));
  return !ehDia(antes[0]);
}
const lerPerguntas = () => (require('js-yaml').load(fs.readFileSync(ARQ, 'utf8')).perguntas || []).map(x => String(x).trim()).filter(Boolean);
// A que está há mais tempo sem sair; nunca usada vem primeiro, na ordem do arquivo
function escolherPergunta(perguntas, pautas) {
  const quando = q => Math.max(0, ...(pautas || []).filter(p => ehDia(p) && p.pergunta_banco === q).map(p => Date.parse(p.criada_em) || 1));
  return perguntas.map((q, i) => ({ q, i, t: quando(q) })).sort((a, b) => a.t - b.t || a.i - b.i).map(x => x.q)[0];
}

// ------------------------------------------------------------------ roteiro
const SCHEMA = { type: 'OBJECT', properties: Object.fromEntries(['gancho_fala', 'gancho_tela', 'pergunta_curta', 'sim_fala', 'sim_tela', 'nao_fala', 'nao_tela',
  'palavra_sim', 'palavra_nao', 'convite', 'titulo', 'descricao'].map(x => [x, { type: 'STRING' }]).concat([['hashtags', { type: 'ARRAY', items: { type: 'STRING' } }]])),
required: ['gancho_fala', 'gancho_tela', 'pergunta_curta', 'sim_fala', 'sim_tela', 'nao_fala', 'nao_tela', 'palavra_sim', 'palavra_nao', 'convite', 'titulo', 'descricao', 'hashtags'] };

// O que a IA devolveu → roteiro no formato que a produção já entende (o fim é sempre do código)
function arrumar(k) {
  const t = (x, max) => String(x || '').trim().replace(/\s+/g, ' ').slice(0, max);
  const cena = (papel, fala, tela) => ({ noticia: 0, editoria: 'dia a dia', imagens: [], imagem_prompt: '', imagem_ia: '', papel, fala: t(fala, 300), tela: t(tela, 90),
    destaque: '', rotulo_valor: '', quando_valor: '', fonte_tela: '' });
  const opcoes = [k.palavra_sim, k.palavra_nao].map(voto.palavra);   // 1ª = lado do sim; 2ª = lado do não
  return r.nomeDoCanal({ formato: 'balanca', dia_a_dia: true, sobre: 'E você?', opcoes, fixa_rotulo: voto.lista(opcoes).toLocaleUpperCase('pt-BR') + '?',
    gancho_fala: t(k.gancho_fala, 200), gancho_tela: t(k.gancho_tela, 80), pergunta_curta: t(k.pergunta_curta, 60),
    cenas: [cena('a', k.sim_fala, k.sim_tela), cena('b', k.nao_fala, k.nao_tela)],
    fechamento_fala: 'Agora é com você. ' + voto.pedidoFalado(opcoes), fechamento_tela: t(k.pergunta_curta, 60),
    serie: 'E você?', convite: voto.convite(k.convite), titulo: t(k.titulo, 100), descricao: t(k.descricao, 400), pergunta: t(k.gancho_tela, 80).replace(/\*/g, '') + ' ' + voto.pedidoEscrito(opcoes) + ' 👇',
    hashtags: (k.hashtags || []).slice(0, 4) });
}

// Fato, número, lei ou pesquisa não entram: este vídeo não passa pela checagem de fontes
const COM_FATO = /\d|%|por cento|\b(lei|leis|pesquisas?|estudos?|dados|especialistas?|cientistas?|m[ée]dicos?|segundo (o|a|os|as)|crime|multa|proibid[oa]|governo|pol[ií]tic[oa]s?|maioria d[oae]s?)(?![\wà-ú])/i;
function validar(k, cfg = {}) {
  const p = [], [a, b] = k.cenas, n = r.palavras;
  const textos = [k.gancho_fala, k.gancho_tela, k.pergunta_curta, a.fala, a.tela, b.fala, b.tela, k.titulo, k.descricao, k.convite, ...k.opcoes];
  if (textos.some(x => !String(x || '').trim())) p.push('faltou preencher algum campo');
  p.push(...voto.problemas(k.opcoes));
  if (!/\?/.test(k.gancho_tela)) p.push('gancho_tela tem de ser a pergunta, com interrogação');
  if (n(k.gancho_fala) > 18) p.push('gancho_fala com ' + n(k.gancho_fala) + ' palavras (até 18)');
  if (k.pergunta_curta.length > 30) p.push('pergunta_curta com ' + k.pergunta_curta.length + ' letras (até 30)');
  for (const [nome, l] of [['sim', a], ['nao', b]]) {
    if (n(l.fala) < 14 || n(l.fala) > 26) p.push(nome + '_fala com ' + n(l.fala) + ' palavras (de 14 a 26)');
    if (l.tela.replace(/\*/g, '').length > 60) p.push(nome + '_tela com mais de 60 letras');
  }
  if (Math.max(n(a.fala), n(b.fala)) > Math.min(n(a.fala), n(b.fala)) * 1.25) p.push('lados desequilibrados: sim_fala tem ' + n(a.fala) + ' palavras e nao_fala ' + n(b.fala) + ' (diferença de até 25%)');
  const fato = textos.map(x => String(x).match(COM_FATO)).find(Boolean);
  if (fato) p.push('não use número, lei, pesquisa nem fato ("' + fato[0] + '"): só opinião comum');
  const junto = ' ' + r.norm(textos.join(' ')) + ' ';
  for (const w of cfg.palavras_proibidas || []) if (junto.includes(' ' + r.norm(w) + ' ')) p.push('palavra proibida: ' + w);
  return p;
}

// Redator final. O "Comenta X ou Y" é do código e tem de ser igual ao da tela: sai antes da leitura e volta depois (robo/voto.js)
async function redatorDaPergunta(cfg, k, ia) {
  const fim = ' ' + voto.pedidoFalado(k.opcoes), escrito = ' ' + voto.pedidoEscrito(k.opcoes) + ' 👇';
  k.fechamento_fala = k.fechamento_fala.replace(fim, ''); k.pergunta = k.pergunta.replace(escrito, '');
  const x = await require('./redator').passar(k, { cfg, log: c.log, ia, travas: r2 => validar(r2, cfg) });
  k.fechamento_fala += fim; k.pergunta += escrito;
  return x.graves;
}

// Escreve, confere pelo código e passa pelo editor (IA). ia = o serviço de IA (trocado no teste).
async function escrever(cfg, pergunta, extra = '', iaDoTeste = null) {
  const ia = iaDoTeste || ((...a) => require('./servicos').gemini(...a));
  let correcao = [], ultimo = null;
  for (let i = 1; i <= TENTATIVAS; i++) {
    const bruto = await ia(cfg, P.DIA_A_DIA, 'PERGUNTA: ' + pergunta + (extra ? '\n\nPEDIDO: ' + extra : '') +
      (correcao.length ? '\n\nA VERSÃO ANTERIOR FOI BARRADA. Conserte:\n- ' + correcao.join('\n- ') + '\nVERSÃO ANTERIOR: ' + JSON.stringify(ultimo) : ''), SCHEMA, null, 'Pergunta do dia a dia');
    const k = arrumar(bruto);
    let problemas = validar(k, cfg);
    if (!problemas.length) {
      const v = await ia(cfg, P.REVISOR_DIA, JSON.stringify(bruto, null, 1),
        { type: 'OBJECT', properties: { problemas: { type: 'ARRAY', items: { type: 'STRING' } } }, required: ['problemas'] }, 0, 'Revisor da pergunta');
      problemas = (v.problemas || []).map(x => 'editor: ' + x);
    }
    // redator final (29/12/2026, robo/redator.js): última leitura, só com a IA de verdade
    if (!problemas.length && !iaDoTeste) problemas = await redatorDaPergunta(cfg, k, (a, b, e) => ia(cfg, a, b, e, 0, 'Redator final'));
    if (!problemas.length) return k;
    c.log('pergunta barrada (tentativa ' + i + '): ' + problemas.join(' | ').slice(0, 300));
    correcao = problemas; ultimo = bruto;
  }
  throw new Error('a IA não acertou a pergunta em ' + TENTATIVAS + ' tentativas: ' + correcao.join(' · ').slice(0, 300));
}

function montarPauta(k, pergunta, id, edicao, cfg, agora = new Date()) {
  const iso = agora.toISOString();
  return { id, tipo: TIPO, categoria: TIPO, tema: pergunta, pergunta_banco: pergunta, criada_em: iso, status: 'aprovada', aprovada_em: iso, producao_pedida: iso, edicao,
    vence_em: new Date(Math.max(agora.getTime() + (cfg.validade_horas || 9) * 3600000, Date.parse(edicao.publicar_em) + 3600000)).toISOString(),
    noticias: [], noticias_fora: [], roteiro: k, duracao_estimada: r.estimarDuracao(k), alertas: [],
    historico: [{ ts: iso, acao: 'pergunta do dia a dia escrita pela IA e aprovada pelo editor' }] };
}
const ladosDe = k => k.opcoes || ['SIM', 'NÃO'];   // roteiro de antes de 28/12 não tem as palavras
function texto(p) {
  const k = p.roteiro, l = x => x.fala + '  |  tela: ' + x.tela;
  return ['💬 E VOCÊ? — pergunta do dia a dia (' + require('./agenda').diaHoraBR(p.edicao.publicar_em) + ') · ' + p.id, '', '🎬 Roteiro (~' + p.duracao_estimada + ' s):',
    'ABERTURA: ' + k.gancho_fala, ladosDe(k)[0] + ': ' + l(k.cenas[0]), ladosDe(k)[1] + ': ' + l(k.cenas[1]), 'FIM: ' + k.fechamento_fala, '', '📝 Título: ' + k.titulo].join('\n');
}

// Chamado pelo pautas.js. Devolve true se a pergunta do dia ficou pronta; false = segue com a notícia.
async function rodada(cfg, pautas, edicao, agora = new Date()) {
  const forcado = process.env.TIPO_DEBATE || '';
  if (forcado === 'noticia' || (forcado !== TIPO && !eDiaDePergunta(cfg, pautas, edicao))) return false;
  const pergunta = escolherPergunta(lerPerguntas(), pautas);
  let pauta;
  try {
    const k = await escrever(cfg, pergunta);
    pauta = montarPauta(k, pergunta, c.novoId(require('./pautas').proximoNumero(agora), agora), edicao, cfg, agora);
  } catch (e) { c.log('pergunta do dia a dia falhou, hoje vai notícia: ' + e.message.slice(0, 250)); return false; }
  c.salvarJson(path.join(c.ARQ.pautas, pauta.id + '.json'), pauta);
  await c.telegram(texto(pauta) + '\n\n🤖 Editor aprovou. O vídeo vem a seguir.').catch(e => c.log('Telegram: ' + e.message));
  if (!(await c.dispararWorkflow('producao.yml', {}))) await c.avisarErro('pergunta do dia — chamar a produção', 'a pauta ' + pauta.id +
    ' foi aprovada, mas não consegui começar a produção. Abra a aba Actions, escolha "Produzir vídeo" e clique em "Run workflow".');
  return true;
}

// Ajuste pedido pelo Igor ou pela produção (ex.: ficou longo): reescreve a mesma pergunta
async function refazer(cfg, pauta, instrucao, ia) {
  pauta.roteiro = await escrever(cfg, pauta.pergunta_banco, 'ROTEIRO ATUAL: ' + JSON.stringify(pauta.roteiro) + '\nAJUSTE: ' + instrucao, ia);
  pauta.versao = (pauta.versao || 1) + 1; pauta.duracao_estimada = r.estimarDuracao(pauta.roteiro); pauta.alertas = [];
  (pauta.historico = pauta.historico || []).push({ ts: new Date().toISOString(), acao: 'ajuste: ' + instrucao.slice(0, 120) });
  return pauta;
}

function legenda(pauta, rede) {
  const k = pauta.roteiro, sem = s => String(s || '').replace(/\*/g, ''), l = [];
  if (rede !== 'youtube') l.push(k.titulo, '');
  l.push(k.descricao, '', '🔵 ' + ladosDe(k)[0] + ': ' + sem(k.cenas[0].tela), '🟠 ' + ladosDe(k)[1] + ': ' + sem(k.cenas[1].tela), '', k.pergunta, '', ...(k.convite ? [k.convite, ''] : []),
    (['instagram', 'facebook'].includes(rede) ? r.AVISO_IA_META + ' ' : '') + AVISO, '', r.hashtagsFinais(k.hashtags).join(' '));
  const t = l.join('\n');
  return rede === 'youtube' ? t.replace(/[<>]/g, '').slice(0, 5000) : t.slice(0, 2200);
}

module.exports = { redatorDaPergunta, TIPO, ehDia, eDiaDePergunta, lerPerguntas, escolherPergunta, arrumar, validar, escrever, montarPauta, texto, rodada, refazer, legenda, AVISO };
