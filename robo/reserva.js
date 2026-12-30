// 🧯 Robô E Você? — ESTOQUE DE RESERVA (21/12/2026)
// Histórias inventadas não envelhecem: o robô mantém algumas prontas e aprovadas pelo editor. Minutos depois de cada horário
// de publicação (12h e 19h) ele confere: não saiu nem está agendado nada para aquele horário? Sai a reserva mais antiga.
// Regras puras (sem internet, dá para testar). Quem publica são os cliques; quem escreve a reserva é o historias.js.
const c = require('./comum');
const ag = require('./agenda');

const MIN = 60000, DIA = 86400000;
function cfgReserva(cfg) {
  return Object.assign({ ativo: false, minimo: 3, espera_min: 10, janela_horas: 3, validade_dias: 45 }, (cfg && cfg.reserva) || {});
}
const noAr = p => !!(p.redes && (p.redes.instagram || p.redes.facebook));
const viva = (p, agora) => !(p.vence_em && Date.parse(p.vence_em) < new Date(agora).getTime());
// prontas para sair, da mais antiga para a mais nova
const prontas = (pautas, agora = new Date()) => pautas.filter(p => p.reserva && p.status === 'video_aprovado' && p.video && !p.agendado && !noAr(p) && viva(p, agora))
  .sort((a, b) => String(a.criada_em).localeCompare(String(b.criada_em)));
// quantas existem, contando as que ainda estão virando vídeo (para não encomendar demais)
const noEstoque = (pautas, agora = new Date()) => pautas.filter(p => p.reserva && p.status !== 'descartada' && !noAr(p) && viva(p, agora)).length;
const faltaReserva = (cfg, pautas, agora = new Date()) => { const r = cfgReserva(cfg); return !!r.ativo && noEstoque(pautas, agora) < r.minimo; };

// os horários de publicação de um dia (Brasília): o da história e os das edições, em ISO
function horarios(cfg, agora = new Date()) {
  const p = c.partesBR(new Date(agora)), h = cfg.historias || {};
  const textos = (h.ativo ? [String(h.publica || '12:00')] : []).concat(ag.edicoes(cfg).map(e => e.texto));
  return [...new Set(textos)].map(t => { const [hh, mm] = t.split(':').map(Number); return new Date(Date.UTC(p.ano, p.mes - 1, p.dia, hh + 3, mm || 0)).toISOString(); }).sort();
}
// Horário coberto = algo já foi ao ar perto dele, está agendado perto dele, ou a pauta dele está no ar/agendada.
// Só estar pronto NÃO cobre: vídeo parado esperando aprovação é justamente um dos casos em que nada saía.
function coberto(slotIso, pautas, cfg) {
  const s = Date.parse(slotIso), de = s - 90 * MIN, ate = s + cfgReserva(cfg).janela_horas * 60 * MIN;
  const perto = iso => { const t = Date.parse(iso || ''); return t >= de && t <= ate; };
  // reserva que já foi usada neste horário também conta: se a rede recusou a publicação, não adianta gastar as outras
  return pautas.some(p => p.status !== 'descartada' && (p.usada_no_lugar === slotIso || perto(p.agendado) || (p.edicao && p.edicao.publicar_em === slotIso && (noAr(p) || !!p.agendado)) ||
    Object.values(p.redes || {}).some(x => x && perto(x.quando))));
}
// O que fazer agora: [{ slot, pauta }] — pauta null = horário vazio e estoque vazio
function plano(cfg, pautas, agora = new Date()) {
  const r = cfgReserva(cfg), t = new Date(agora).getTime();
  if (!r.ativo) return [];
  const fila = prontas(pautas, agora);
  return horarios(cfg, agora).filter(s => t >= Date.parse(s) + (r.espera_min - 1) * MIN && t <= Date.parse(s) + r.janela_horas * 60 * MIN && !coberto(s, pautas, cfg))
    // teste das 19h: a reserva não pode repetir o tema nem o template da outra história do dia
    .map(slot => { const i = fila.findIndex(p => require('./teste19').reservaServe(cfg, p, pautas, slot)); return { slot, pauta: i < 0 ? null : fila.splice(i, 1)[0] }; });
}
// transforma a reserva na publicação daquele horário (sai já; se a rede falhar, valem as novas tentativas de sempre)
function usar(p, slot, agora = new Date(), cfg = null) {
  const iso = new Date(agora).toISOString();
  delete p.reserva; delete p.revisor_agendar;
  p.usada_no_lugar = slot;
  if (cfg && require('./teste19').ehDia(cfg, slot)) p.teste_19h = true;   // conta no teste das 19h
  p.edicao = { nome: 'reserva', texto: 'reserva', publicar_em: slot };
  p.agendado = iso;
  (p.historico = p.historico || []).push({ ts: iso, acao: 'reserva usada no horário de ' + slot });
  return p;
}
// A história do dia ficou pronta depois que a reserva já saiu no lugar dela: vira reserva (não saem duas no mesmo horário)
function viraReserva(p, pautas, cfg, agora = new Date()) {
  if (p.tipo !== 'historia' || p.reserva || p.agendado || noAr(p) || !p.edicao || !p.edicao.publicar_em) return false;
  const slot = p.edicao.publicar_em;
  // teste das 19h: se um debate (pedido à mão, por exemplo) já ocupa o horário, a história espera no estoque: os dois não saem juntos
  const ocupado = o => p.teste_19h && o.status !== 'descartada' && (o.agendado === slot || (noAr(o) && o.edicao && o.edicao.publicar_em === slot));
  if (!pautas.some(o => o.id !== p.id && (o.usada_no_lugar === slot || ocupado(o)))) return false;
  delete p.teste_19h;
  p.reserva = true; delete p.revisor_agendar;
  p.edicao = { nome: 'reserva', texto: 'reserva', publicar_em: null };
  p.vence_em = new Date(new Date(agora).getTime() + cfgReserva(cfg).validade_dias * DIA).toISOString();
  (p.historico = p.historico || []).push({ ts: new Date(agora).toISOString(), acao: 'chegou depois do horário: virou reserva' });
  return true;
}
// Despertadores: o Worker da Cloudflare só aceita "E" + data + número, então o alarme usa um número que pauta nenhuma alcança
// (9012 = conferência das 12h). Ele só chama os cliques; quem decide é o plano() acima.
function despertadores(cfg, agora = new Date()) {
  const r = cfgReserva(cfg), t = new Date(agora).getTime();
  if (!r.ativo) return [];
  return [0, 1].flatMap(d => horarios(cfg, new Date(t + d * DIA))).map(s => ({ s, quando: Date.parse(s) + r.espera_min * MIN }))
    .filter(x => x.quando > t + MIN && x.quando <= t + DIA)
    .map(x => { const p = c.partesBR(new Date(x.s)), z = n => String(n).padStart(2, '0');
      return { id: 'E' + z(p.ano % 100) + z(p.mes) + z(p.dia) + '-90' + z(p.hora), quando: new Date(x.quando).toISOString() }; });
}
module.exports = { cfgReserva, prontas, noEstoque, faltaReserva, horarios, coberto, plano, usar, viraReserva, despertadores };
