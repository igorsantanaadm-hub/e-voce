// 👋 Teste do Telegram: manda uma mensagem de "olá".
// Serve para conferir se os segredos TELEGRAM_TOKEN e TELEGRAM_CHAT_ID estão certos.
const c = require('./comum');
const ag = require('./agenda');

async function principal() {
  const cfg = c.lerConfig();
  const texto = [
    '👋 Olá, sou o Robô E Você?',
    '',
    'Se esta mensagem chegou, o Telegram está configurado certo.',
    '📅 Hoje: ' + c.dataBR(),
    '🗞️ Edições: ' + ag.edicoes(cfg).map(e => e.nome + ' às ' + e.texto).join(' · '),
    '🗂️ Editorias: ' + (cfg.editorias || []).join(', '),
  ].join('\n');
  await c.telegram(texto);
  c.log('mensagem enviada');
}

principal().catch(async e => { await c.avisarErro('teste do Telegram', e); process.exit(1); });
