// 🕗 Agenda de publicação (Instagram e Facebook) — regras puras, sem internet (dá para testar).
// Baseado no Robô Jararaca. Fuso de Brasília: UTC−3 o ano todo (o Brasil não tem mais horário de verão).
const c = require('./comum');

const MAX_DIAS = 60;
const DIAS_CURTOS = { dom: 0, seg: 1, ter: 2, qua: 3, qui: 4, sex: 5, sab: 6 };

// data em Brasília (ano, mês, dia) + hora:minuto → ISO em UTC
const emBR = (ano, mes, dia, hora, min) => new Date(Date.UTC(ano, mes - 1, dia, hora + 3, min, 0));

// "07:30" e "18:30": hoje, ou amanhã se já passou
function quandoHora(hora, agora = new Date(), minuto = 0) {
  const p = c.partesBR(agora);
  let d = emBR(p.ano, p.mes, p.dia, hora, minuto);
  if (d.getTime() <= agora.getTime() + 60000) d = new Date(d.getTime() + 86400000);
  return d.toISOString();
}

// As edições do config.yml: [{ nome: 'manhã', hora: 7, minuto: 30, texto: '07:30' }, ...], em ordem de horário
function edicoes(cfg) {
  const lista = (cfg.edicoes || [{ nome: 'manhã', publica: '07:30' }, { nome: 'noite', publica: '18:30' }]).map(e => {
    const [h, m] = String(e.publica || '07:30').split(':').map(Number);
    return { nome: String(e.nome || ''), hora: h, minuto: m || 0, texto: String(e.publica) };
  });
  return lista.sort((a, b) => a.hora * 60 + a.minuto - (b.hora * 60 + b.minuto));
}

// ------------------------------------------------------------------ teste dos horários (30/12/2026, pedido do Igor)
// Entre teste_horarios.de e .ate (dia em que o vídeo sai), em metade dos dias a história e o debate TROCAM de horário
// (debate às 12h, história às 19h), para saber se o que rende mais é o horário ou o formato.
// Por que não "dia sim, dia não": a pergunta do dia a dia já reveza com a notícia de 2 em 2 dias, e os 4 templates da história
// de 4 em 4. Trocando dia sim, dia não, a pergunta cairia sempre no mesmo horário. Esta sequência de 8 dias divide tudo por igual.
const SEQUENCIA = [0, 1, 1, 0, 1, 0, 0, 1];   // 1 = dia trocado; começa normal
const DIA_MS = 86400000;
const diaBR = d => new Date(new Date(d).getTime() - 3 * 3600000).toISOString().slice(0, 10);   // "2027-01-11" em Brasília
// número do dia dentro do teste (0, 1, 2…), ou -1 se está fora dele. Só vale com 1 debate por dia e as histórias ligadas.
function diaDoTeste(cfg, quando) {
  const t = cfg && cfg.teste_horarios, h = (cfg && cfg.historias) || {}, data = x => /^\d{4}-\d{2}-\d{2}$/.test(String(x));
  if (!t || !data(t.de) || !data(t.ate) || !h.ativo || (cfg.edicoes || []).length !== 1) return -1;
  const dia = diaBR(quando);
  return dia < t.de || dia > t.ate ? -1 : Math.round((Date.parse(dia) - Date.parse(t.de)) / DIA_MS);
}
const diaTrocado = (cfg, quando) => { const n = diaDoTeste(cfg, quando); return n >= 0 && SEQUENCIA[n % SEQUENCIA.length] === 1; };
// O teste mexe com hoje ou com amanhã? Então o robô deixa o vídeo de amanhã pronto na véspera (o das 12h não dá tempo no dia).
const preparaVespera = (cfg, agora = new Date()) => [0, 1].some(d => diaDoTeste(cfg, new Date(agora).getTime() + d * DIA_MS) >= 0);
// As edições (debate) e o horário da história NAQUELE dia, já com a troca
const horaDaHistoria = (cfg, quando) => diaTrocado(cfg, quando) ? edicoes(cfg)[0].texto : String(((cfg && cfg.historias) || {}).publica || '12:00');
function edicoesDoDia(cfg, quando) {
  if (!diaTrocado(cfg, quando)) return edicoes(cfg);
  return edicoes({ edicoes: [Object.assign({}, cfg.edicoes[0], { publica: String(cfg.historias.publica || '12:00') })] });
}

// A qual edição pertence uma rodada de pautas feita agora? A próxima cujo horário ainda está a mais de 20 min.
// Devolve { nome, texto, publicar_em (ISO) }. Ex.: pautas às 5h37 → manhã (7h30); às 15h37 → noite (18h30).
function edicaoDaRodada(cfg, agora = new Date()) {
  const p = c.partesBR(agora);
  for (let dia = 0; dia <= 1; dia++) {
    for (const e of edicoesDoDia(cfg, agora.getTime() + dia * DIA_MS)) {
      const d = new Date(emBR(p.ano, p.mes, p.dia, e.hora, e.minuto).getTime() + dia * 86400000);
      if (d.getTime() > agora.getTime() + 20 * 60000) return { nome: e.nome, texto: e.texto, publicar_em: d.toISOString() };
    }
  }
  return null;
}

// Próximo horário de edição que ainda não tem outro vídeo agendado
function proximoLivre(cfg, ocupados = [], agora = new Date()) {
  const usados = new Set(ocupados.map(iso => new Date(iso).toISOString()));
  const p = c.partesBR(agora);
  for (let i = 0; i <= MAX_DIAS; i++) {
    for (const e of edicoesDoDia(cfg, agora.getTime() + i * DIA_MS)) {
      const d = new Date(emBR(p.ano, p.mes, p.dia, e.hora, e.minuto).getTime() + i * 86400000);
      if (d.getTime() > agora.getTime() + 10 * 60000 && !usados.has(d.toISOString())) return d.toISOString();
    }
  }
  return null;
}

// Horário escrito: "19h", "19:30", "hoje 21h", "amanhã 8h", "sex 18h30", "22/11 9h", "22/11/2026 09:00".
// Sem dia: hoje, ou amanhã se a hora já passou. Dia da semana: a próxima vez que ele cair.
// Devolve { iso } ou { erro } (o erro vai direto para o Telegram, então é escrito para gente).
function interpretarHorario(texto, agora = new Date()) {
  let t = String(texto || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ').trim();
  const p = c.partesBR(agora);
  let ano = p.ano, mes = p.mes, dia = p.dia, regra = 'livre';
  const dm = t.match(/\b(\d{1,2})\/(\d{1,2})(?:\/(\d{2}|\d{4}))?\b/);
  if (dm) {
    dia = Number(dm[1]); mes = Number(dm[2]);
    if (dm[3]) ano = Number(dm[3].length === 2 ? '20' + dm[3] : dm[3]);
    regra = 'data'; t = t.replace(dm[0], ' ');
  } else if (/\bhoje\b/.test(t)) regra = 'hoje';
  else if (/\bamanha\b/.test(t)) regra = 'amanha';
  else {
    const ds = t.match(/\b(dom|seg|ter|qua|qui|sex|sab)[a-z-]*/);
    if (ds) { regra = 'semana:' + DIAS_CURTOS[ds[1]]; t = t.replace(ds[0], ' '); }
  }
  const hm = t.match(/\b(\d{1,2})\s*(?:h|:)\s*(\d{2})?\b/);
  if (!hm) return { erro: 'não achei a hora. Escreva com "h" ou ":", por exemplo "19h", "18h30" ou "sex 9:15".' };
  const hora = Number(hm[1]), min = Number(hm[2] || 0);
  if (hora > 23 || min > 59) return { erro: 'hora inválida: ' + hm[0].trim() };
  let d = emBR(ano, mes, dia, hora, min);
  if (regra === 'data') {
    const chk = new Date(Date.UTC(ano, mes - 1, dia));
    if (chk.getUTCMonth() !== mes - 1 || chk.getUTCDate() !== dia) return { erro: 'data inválida: ' + dm[0] };
  }
  if (regra === 'amanha') d = new Date(d.getTime() + 86400000);
  if (regra === 'livre' && d <= agora) d = new Date(d.getTime() + 86400000);
  if (regra.startsWith('semana:')) {
    const alvo = Number(regra.split(':')[1]);
    let mais = (alvo - p.semana + 7) % 7;
    if (mais === 0 && d <= agora) mais = 7;
    d = new Date(d.getTime() + mais * 86400000);
  }
  if (d.getTime() <= agora.getTime() + 60000) return { erro: 'esse horário já passou (' + diaHoraBR(d.toISOString()) + ').' };
  if (d.getTime() > agora.getTime() + MAX_DIAS * 86400000) return { erro: 'só dá para agendar até ' + MAX_DIAS + ' dias à frente.' };
  return { iso: d.toISOString() };
}

// "qui., 26/11, 19:00"
const diaHoraBR = iso => new Intl.DateTimeFormat('pt-BR', { timeZone: c.FUSO, weekday: 'short', day: '2-digit', month: '2-digit',
  hour: '2-digit', minute: '2-digit' }).format(new Date(iso));

module.exports = { diaDoTeste, diaTrocado, preparaVespera, horaDaHistoria, edicoesDoDia, quandoHora, edicoes, edicaoDaRodada, proximoLivre, interpretarHorario, diaHoraBR, MAX_DIAS };
