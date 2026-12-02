// 🏁 Largada (02/12/2026): a recepção na Cloudflare dá a largada da "Pautas da edição" no minuto certo.
// Por quê: o horário automático do GitHub atrasa (chegou a 2h20 no Giro 60) e às vezes nem roda.
// Os horários vêm de config.yml → largadas (hora de Brasília) e entram no Worker na instalação.
// O Brasil não tem horário de verão desde 2019: Brasília = UTC−3 o ano todo.
const FUSO_MS = 3 * 3600000;
const DIA_MS = 86400000;

// "05:37,15:37" → ["05:37", "15:37"] (ignora o que não for HH:MM)
export function horarios(texto) {
  return String(texto || '').split(',').map(s => s.trim()).filter(s => /^([01]\d|2[0-3]):[0-5]\d$/.test(s));
}

// todas as largadas de ontem, hoje e amanhã, em milissegundos (relógio UTC), em ordem
function candidatas(texto, agora) {
  const brasilia = new Date(agora - FUSO_MS);
  const meiaNoite = Date.UTC(brasilia.getUTCFullYear(), brasilia.getUTCMonth(), brasilia.getUTCDate()) + FUSO_MS;
  const lista = [];
  for (const d of [-1, 0, 1]) for (const h of horarios(texto)) {
    const [hh, mm] = h.split(':').map(Number);
    lista.push(meiaNoite + d * DIA_MS + (hh * 60 + mm) * 60000);
  }
  return lista.sort((a, b) => a - b);
}

// a próxima largada depois de agora (null se não houver horário)
export function proximaLargada(texto, agora) {
  return candidatas(texto, agora).find(t => t > agora) ?? null;
}

// a largada que já venceu há pouco (até 30 min) e ainda não foi dada (null se nenhuma).
// "ultima" = a última largada dada, guardada pela recepção (não dá a mesma duas vezes).
export function largadaVencida(texto, agora, ultima = 0) {
  const vencidas = candidatas(texto, agora).filter(t => t <= agora + 5000 && t > agora - 30 * 60000 && t > ultima);
  return vencidas.length ? vencidas[vencidas.length - 1] : null;
}
