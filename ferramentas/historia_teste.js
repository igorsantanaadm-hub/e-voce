// 🧪 Teste das vozes da história (09/12/2026). Roda no GitHub (workflow "Teste de voz da história").
// Desenha a história de exemplo (historias/exemplos/envelope.json) uma vez com cada voz e manda os vídeos no Telegram
// marcados como TESTE. Não mexe em pauta, não grava nada no repositório e não publica em rede nenhuma.
// Gasta da cota de voz do Gemini 1 pedido por voz da história (o envelope tem 3: narrador, Dona Cida e Rafa).
const fs = require('fs');
const os = require('os');
const path = require('path');
const c = require('../robo/comum');
const hs = require('../robo/historias');

// 26/12/2026: "pergunta" = a pergunta do dia a dia (robo/diaadia.js), com texto da IA, revisor e voz de verdade. Não grava pauta.
// PERGUNTA escolhe outra pergunta; vazio = a primeira do perguntas_dia.yml.
async function testarPergunta(cfg) {
  const d = require('../robo/diaadia');
  const q = (process.env.PERGUNTA || '').trim() || d.lerPerguntas()[0], agora = new Date();
  const k = await d.escrever(cfg, q);
  const pauta = d.montarPauta(k, q, 'TESTE-pergunta', { nome: 'dia', publicar_em: new Date(agora.getTime() + 3 * 3600000).toISOString() }, cfg, agora);
  c.log(d.texto(pauta));
  const res = await require('../robo/producao').produzir(pauta, fs.mkdtempSync(path.join(os.tmpdir(), 'perg-')));
  const visao = await require('../robo/revisor').assistirVideo(cfg, pauta, res.mp4, res.segs);
  c.log('o revisor achou: ' + (visao.problemas.concat(visao.avisos).join(' | ') || 'nada'));
  await c.telegramArquivo('sendVideo', { caption: ('🧪 TESTE da pergunta do dia a dia — não publica\n' + q + '\nVoz: ' + res.voz + '\nDuração: ' + res.checagem.duracao.toFixed(1) + ' s' +
    (res.checagem.problemas.length ? '\nProblemas: ' + res.checagem.problemas.join('; ') : '') + (visao.problemas.length ? '\nRevisor: ' + visao.problemas.join('; ') : '')).slice(0, 1000),
  supports_streaming: true, width: 1080, height: 1920, duration: Math.round(res.checagem.duracao) }, { video: res.mp4 });
}

async function main() {
  const roteiro = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'historias', 'exemplos', 'envelope.json'), 'utf8'));
  const motores = (process.env.MOTORES || 'gemini,kokoro').split(',').map(x => x.trim()).filter(Boolean);
  for (const motor of motores) {
    const cfg = c.lerConfig();
    if (motor === 'pergunta') { await testarPergunta(cfg); continue; }
    // gemini = a ordem normal (Flash, Flash-Lite, Kokoro); gemini-lite = só o Flash-Lite (e o Kokoro se falhar); kokoro; edge
    const extra = motor === 'gemini-lite' ? { voz_motor: 'gemini', voz_gemini_modelo: '', voz_gemini_modelos: ['gemini-3.8-flash-lite-tts'] } : { voz_motor: motor };
    cfg.historias = Object.assign({}, cfg.historias, extra);
    const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'hist-' + motor + '-'));
    const pauta = { id: 'TESTE-' + motor, tipo: 'historia', roteiro: JSON.parse(JSON.stringify(roteiro)) };
    if (hs.ESTILOS_HISTORIA.includes((process.env.ESTILO_HISTORIA || '').trim())) pauta.estilo_historia = process.env.ESTILO_HISTORIA.trim();
    c.log('=== teste com a voz: ' + motor);
    const res = await hs.produzirHistoria(pauta, pasta, cfg);
    const legenda = '🧪 TESTE de voz da história — não publica\nPedido: ' + motor + '\nSaiu com: ' + res.voz + '\nDesenho: ' + pauta.estilo_historia +
      '\nDuração: ' + res.checagem.duracao.toFixed(1) + ' s' + (res.checagem.problemas.length ? '\nProblemas: ' + res.checagem.problemas.join('; ') : '');
    c.log(legenda.replace(/\n/g, ' | '));
    await c.telegramArquivo('sendVideo', { caption: legenda.slice(0, 1000), supports_streaming: true, width: 1080, height: 1920,
      duration: Math.round(res.checagem.duracao) }, { video: res.mp4 });
  }
}
main().catch(e => { console.error(e); process.exit(1); });
