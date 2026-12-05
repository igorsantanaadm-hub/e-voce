// 🗓️ Robô E Você? — RESUMO DIÁRIO (21h37)
// Conta como foram os giros do dia, lembra do que ficou parado e confere o token da Meta.
const fs = require('fs');
const path = require('path');
const c = require('./comum');
const ag = require('./agenda');

const ESTADOS = [
  ['aguardando', '🕐', 'esperando sua decisão'],
  ['aprovada', '⏳', 'em produção de vídeo'],
  ['com_video', '🎬', 'vídeo esperando sua aprovação'],
  ['video_aprovado', '✅', 'aprovado, esperando publicar ou agendar'],
];

const publicado = p => !!(p.redes && (p.redes.instagram || p.redes.facebook));

function resumo(pautas, cfg, agora = new Date()) {
  const hoje = c.dataBR(agora);
  const doDia = pautas.filter(p => c.dataBR(new Date(p.criada_em)) === hoje);
  const l = ['🌙 Resumo do E Você? — ' + hoje];
  l.push('📰 Giros de hoje: ' + doDia.length + ' de ' + ag.edicoes(cfg).length + ' · no ar: ' + doDia.filter(publicado).length +
    ' · descartados: ' + doDia.filter(p => p.status === 'descartada').length);
  for (const p of doDia) {
    const estado = publicado(p) ? '🚀 no ar' : p.agendado ? '🕗 agendado para ' + ag.diaHoraBR(p.agendado) : p.status === 'descartada' ? '🗑 descartado'
      : (p.vence_em && Date.parse(p.vence_em) < agora.getTime()) ? '⌛ venceu sem publicar' : '… ' + p.status;
    l.push('• ' + p.id + ' (' + (p.tipo === 'historia' ? '📖 história' : (p.edicao && p.edicao.nome) || '?') + '): ' + estado);
  }
  // ainda valendo e parados em algum passo
  const abertos = pautas.filter(p => !publicado(p) && p.status !== 'descartada' && !(p.vence_em && Date.parse(p.vence_em) < agora.getTime()));
  const linhas = ESTADOS.map(([e, icone, texto]) => [abertos.filter(p => p.status === e).length, icone, texto]).filter(x => x[0]);
  if (linhas.length) { l.push(''); for (const [n, icone, texto] of linhas) l.push(icone + ' ' + n + ' ' + texto); }
  // aprovado há mais de 1 hora sem vídeo = a produção travou ou foi cancelada pelo GitHub
  const travadas = abertos.filter(p => p.status === 'aprovada' && !p.video && p.aprovada_em && agora - Date.parse(p.aprovada_em) > 3600000).map(p => p.id);
  if (travadas.length) l.push('⚠️ Aprovados há mais de 1 h e ainda sem vídeo: ' + travadas.join(', ') +
    '. Abra a aba Actions → "Produzir vídeo" → "Run workflow" (deixe o campo vazio).');
  const proxima = ag.edicaoDaRodada(cfg, agora);
  if (proxima) l.push('', '🗞️ Próxima edição: ' + proxima.nome + ' de ' + ag.diaHoraBR(proxima.publicar_em) + ' (o giro chega umas 2 h antes).');
  return l.join('\n');
}

async function principal() {
  try {
    const pautas = fs.existsSync(c.ARQ.pautas)
      ? fs.readdirSync(c.ARQ.pautas).filter(a => a.endsWith('.json')).map(a => c.lerJson(path.join(c.ARQ.pautas, a), null)).filter(Boolean)
      : [];
    let texto = resumo(pautas, c.lerConfig());
    // confere todo dia se o token da Meta ainda vale (lição do Sabia: venceu sem ninguém perceber até a publicação falhar)
    if (process.env.META_TOKEN) {
      const meta = require('./meta');
      const v = await meta.validadeToken();
      if (!v.valido || !v.nunca) texto += '\n\n' + meta.textoValidade(v);
    }
    await c.telegram(texto);
  } catch (e) {
    await c.avisarErro('resumo diário', e);
    process.exit(1);
  }
}

if (require.main === module) principal();
module.exports = { resumo };
