// 🕖 TESTE "HISTÓRIA ÀS 19H" (30/12/2026, pedido do Igor): por 14 dias, o vídeo das 19h é uma história, no lugar do debate
// e da pergunta do dia a dia. A história das 12h continua igual. Liga, desliga e muda as datas em config.yml → historias.teste_19h.
// Por quê: no YouTube a mediana das histórias é 1.080 visualizações e a dos debates, 80 (no Instagram, 184 contra 10), mas o
// horário também é diferente. Com as duas no mesmo formato, dá para separar o que é do horário e o que é do formato.
// Quem chama é o pautas.js, na largada das 16h37 e nas repescagens: por isso debate e história nunca saem juntos às 19h.
//   deu certo → produção · a história falhou → reserva do estoque · sem reserva que sirva → debate de notícia.
// O que decide é o DIA EM QUE O VÍDEO SAI, não o dia em que o robô roda (o GitHub costuma fazer a pauta na véspera).
const c = require('./comum');
const r = require('./regras');
const ag = require('./agenda');

const NOME = 'história 19h', HORA = 3600000;
const PARADA_MIN = 90;   // aprovada há mais que isso e sem vídeo: a produção não vai entregar
const SOBRA_MIN = 120;   // com menos que isso até as 19h, não dá para esperar outra produção

// ------------------------------------------------------------------ datas (puro, testável)
const cfgTeste = cfg => Object.assign({ ativo: false, de: '', ate: '' }, ((cfg && cfg.historias) || {}).teste_19h || {});
const diaBR = iso => new Date(Date.parse(iso) - 3 * HORA).toISOString().slice(0, 10);   // Brasília = UTC−3
const noPeriodo = (cfg, dia) => { const t = cfgTeste(cfg); return !!t.ativo && !!t.de && !!t.ate && dia >= String(t.de) && dia <= String(t.ate); };
// o vídeo que sai neste horário é a história do teste?
const ehDia = (cfg, publicarEm) => !!publicarEm && !!((cfg.historias || {}).ativo) && noPeriodo(cfg, diaBR(publicarEm)) &&
  ag.edicoes(cfg).some(e => { const p = c.partesBR(new Date(publicarEm)); return e.hora === p.hora && e.minuto === p.minuto; });

// ------------------------------------------------------------------ as duas histórias do dia não se repetem (puro, testável)
const horario = p => (p.edicao && p.edicao.publicar_em) || p.usada_no_lugar || null;
// as outras histórias que saem no mesmo dia, em outro horário
const outrasDoDia = (pautas, publicarEm, id) => (pautas || []).filter(p => p && p.id !== id && p.tipo === 'historia' && !p.reserva && p.status !== 'descartada' &&
  horario(p) && horario(p) !== publicarEm && diaBR(horario(p)) === diaBR(publicarEm));
const assunto = p => [(p.roteiro || {}).titulo || p.tema || '', (p.roteiro || {}).descricao || ''].join(' ');
const mesmoTema = (p, outras) => outras.some(o => r.mesmoAssunto((p.roteiro || {}).titulo || p.tema || '', (o.roteiro || {}).titulo || o.tema || '') || r.norm(assunto(p)) === r.norm(assunto(o)));
const repete = (p, outras) => outras.some(o => o.template === p.template) || mesmoTema(p, outras);
// a reserva pode sair neste horário? Fora do teste, qualquer uma serve (como sempre foi)
const reservaServe = (cfg, p, pautas, slot) => !noPeriodo(cfg, diaBR(slot)) || !repete(p, outrasDoDia(pautas, slot, p.id));

// ------------------------------------------------------------------ plano B: a reserva entra no horário das 19h (puro, testável)
function reservar(p, slot, cfg, agora = new Date()) {
  const iso = new Date(agora).toISOString();
  delete p.reserva;
  p.usada_no_lugar = slot; p.teste_19h = true;
  p.edicao = { nome: NOME, texto: 'reserva', publicar_em: slot };
  p.vence_em = new Date(Date.parse(slot) + require('./historias').cfgHist(cfg).validade_horas * HORA).toISOString();
  p.revisor_agendar = iso;   // os cliques agendam nas 4 redes, como fazem com todo vídeo aprovado
  (p.historico = p.historico || []).push({ ts: iso, acao: 'reserva usada no teste das 19h (' + slot + ')' });
  return p;
}

const guardar = p => c.salvarJson(require('path').join(c.ARQ.pautas, p.id + '.json'), p);
// Ordem do plano B: reserva que não repete o tema nem o template do dia → debate. Devolve 'pronto' ou 'debate'.
// m = peças trocáveis no teste; no robô, as de verdade.
async function substituir(cfg, pautas, slot, motivo, agora = new Date(), m = {}) {
  const salvar = m.salvar || guardar, avisar = m.avisar || (x => c.telegram(x).catch(e => c.log('Telegram: ' + e.message))), disparar = m.disparar || c.dispararWorkflow;
  const p = require('./reserva').prontas(pautas, agora).find(x => reservaServe(cfg, x, pautas, slot));
  if (!p) { await avisar('📖 A história das 19h falhou (' + motivo.slice(0, 200) + ') e não há reserva que sirva. Vai um debate no lugar.'); return 'debate'; }
  reservar(p, slot, cfg, agora); salvar(p);
  await avisar('🧯 A história das 19h falhou (' + motivo.slice(0, 200) + '). No lugar dela entra a reserva ' + p.id + ': ' + ((p.roteiro || {}).titulo || p.tema) + '.');
  if (!(await disparar('cliques.yml', {}))) c.log('não consegui chamar os cliques: a reserva é agendada na próxima rodada deles');
  return 'pronto';
}

// ------------------------------------------------------------------ a rodada das 19h (chamada pelo pautas.js)
// Devolve 'pronto' (nada mais a fazer) ou 'debate' (segue o caminho da notícia)
async function rodada(cfg, pautas, edicao, agora = new Date(), m = {}) {
  const slot = edicao.publicar_em, salvar = m.salvar || guardar;
  const doHorario = pautas.filter(p => horario(p) === slot);
  const viva = doHorario.find(p => p.status !== 'descartada');
  if (viva) {
    const parada = viva.teste_19h && viva.status === 'aprovada' && !viva.video && viva.aprovada_em && agora.getTime() - Date.parse(viva.aprovada_em) > PARADA_MIN * 60000;
    if (!parada) { c.log('teste das 19h: já existe ' + viva.id + ' para ' + slot); return 'pronto'; }
    // 1ª vez: a produção pode só ter perdido a vez na fila do GitHub. Com tempo de sobra, pede de novo antes de desistir
    if (!viva.producao_repedida && Date.parse(slot) - agora.getTime() > SOBRA_MIN * 60000) {
      viva.producao_repedida = agora.toISOString(); viva.aprovada_em = viva.producao_repedida; salvar(viva);
      if (await (m.disparar || c.dispararWorkflow)('producao.yml', {})) return 'pronto';
    }
    descartar(viva, 'o vídeo não ficou pronto', agora); salvar(viva);
    return substituir(cfg, pautas, slot, 'o vídeo de ' + viva.id + ' não ficou pronto', agora, m);
  }
  // já se tentou neste horário: história reprovada → plano B; debate reprovado pelo editor → outro debate
  if (doHorario.some(p => p.tipo !== 'historia')) return 'debate';
  if (doHorario.length) return substituir(cfg, pautas, slot, 'o vídeo não passou no editor', agora, m);
  try { await (m.fazer || require('./historias').fazerHistoria19)(cfg, pautas, edicao, agora); return 'pronto'; }
  catch (e) { c.log('teste das 19h: a história falhou: ' + e.message.slice(0, 300)); return substituir(cfg, pautas, slot, e.message, agora, m); }
}
function descartar(p, motivo, agora = new Date()) {
  p.status = 'descartada';
  (p.historico = p.historico || []).push({ ts: new Date(agora).toISOString(), acao: 'descartada no teste das 19h: ' + motivo.slice(0, 150) });
}
// O editor reprovou o VÍDEO da história das 19h (chamado pelo producao.js): entra a reserva ou, sem ela, um debate
async function videoReprovado(cfg, pautas, pauta, motivos, agora = new Date(), m = {}) {
  descartar(pauta, motivos.join(' · '), agora); (m.salvar || guardar)(pauta);
  const res = await substituir(cfg, pautas.map(p => p.id === pauta.id ? pauta : p), horario(pauta), 'o vídeo não passou no editor', agora, m);
  if (res === 'debate') await (m.disparar || c.dispararWorkflow)('pautas.yml', { tipo: 'noticia' });
  return res;
}

// ------------------------------------------------------------------ comparação do fim do teste (pura, testável)
const mediana = l => { if (!l.length) return null; const s = l.slice().sort((a, b) => a - b), i = s.length >> 1; return s.length % 2 ? s[i] : (s[i - 1] + s[i]) / 2; };
const REDES = { youtube: 'YouTube', instagram: 'Instagram', facebook: 'Facebook', tiktok: 'TikTok' };
// Cada vídeo entra com a leitura mais perto de 48 h no ar. O robô lê 1 vez por dia, então vale de 36 a 60 h; fora disso, fica de fora.
function leituras48h(linhas) {
  const melhor = new Map();
  for (const l of linhas || []) {
    if (!l || l.erro || !l.numeros || !(l.horas_no_ar >= 36 && l.horas_no_ar <= 60) || l.numeros.visualizacoes == null) continue;
    const k = l.id + '|' + l.rede, a = melhor.get(k);
    if (!a || Math.abs(l.horas_no_ar - 48) < Math.abs(a.horas_no_ar - 48)) melhor.set(k, l);
  }
  return [...melhor.values()];
}
function grupos(cfg, pautas) {
  const t = cfgTeste(cfg), antes = new Date(Date.parse(t.de + 'T12:00:00Z') - 14 * 24 * HORA).toISOString().slice(0, 10);
  const g = { '📖 Histórias das 12h': [], '📖 12h, só as de tamanho normal': [], '🕖 Histórias das 19h (teste)': [], '⚖️ Debates das 19h, 14 dias antes': [], '❓ Perguntas do dia a dia, 14 dias antes': [] };
  const [doze, normais, dezenove, debates, perguntas] = Object.values(g);
  for (const p of pautas || []) {
    const h = p && horario(p); if (!h || p.status === 'descartada') continue;
    const dia = diaBR(h), noTeste = dia >= String(t.de) && dia <= String(t.ate);
    if (p.tipo === 'historia') {
      if (!noTeste) continue;
      if (p.teste_19h) dezenove.push(p.id); else { doze.push(p.id); if (!(p.roteiro || {}).curta) normais.push(p.id); }
    } else if (dia >= antes && dia < String(t.de)) (p.tipo === 'dia_a_dia' ? perguntas : debates).push(p.id);
  }
  return g;
}
function comparacao(linhas, pautas, cfg) {
  const t = cfgTeste(cfg), lidas = leituras48h(linhas), fmt = n => n == null ? '—' : Math.round(n).toLocaleString('pt-BR');
  const l = ['🕖 Teste das histórias às 19h (' + [t.de, t.ate].map(x => String(x).split('-').reverse().slice(0, 2).join('/')).join(' a ') + ')',
    'Mediana de visualizações com cerca de 48 h no ar (leitura entre 36 e 60 h) e quanto do vídeo as pessoas assistem.'];
  for (const [nome, ids] of Object.entries(grupos(cfg, pautas))) {
    l.push('', nome + ': ' + ids.length + ' vídeo(s)');
    for (const [rede, rotulo] of Object.entries(REDES)) {
      const x = lidas.filter(y => y.rede === rede && ids.includes(y.id));
      const pct = x.filter(y => y.numeros.visualizacoes > 0 && y.numeros.tempo_medio_s != null && y.duracao).map(y => y.numeros.tempo_medio_s / y.duracao * 100);
      l.push('• ' + rotulo + ': ' + (x.length ? fmt(mediana(x.map(y => y.numeros.visualizacoes))) + ' views · assistem ' + (pct.length ? fmt(mediana(pct)) + '%' : 'sem dado') + ' (' + x.length + ' medido(s))' : 'sem leitura'));
    }
  }
  l.push('', 'ℹ️ O YouTube não informa ao robô quanto do vídeo foi assistido: veja no YouTube Studio. Com 14 vídeos por grupo, diferença pequena pode ser sorte.');
  return l.join('\n');
}
// A última história precisa completar as 48 h e ser lida: 60 h depois do último horário. Manda uma vez só (dados/teste_19h.json).
function horaDeComparar(cfg, enviado, agora = new Date()) {
  const t = cfgTeste(cfg); if (!t.ativo || !t.de || !t.ate) return false;
  const e = ag.edicoes(cfg).slice(-1)[0], fim = Date.parse(t.ate + 'T' + String(e.hora).padStart(2, '0') + ':' + String(e.minuto).padStart(2, '0') + ':00-03:00');
  return agora.getTime() >= fim + 60 * HORA && !(enviado && enviado.de === String(t.de) && enviado.ate === String(t.ate));
}

module.exports = { NOME, cfgTeste, diaBR, noPeriodo, ehDia, outrasDoDia, mesmoTema, repete, reservaServe, reservar, substituir, rodada, videoReprovado, leituras48h, grupos, comparacao, horaDeComparar, mediana };
