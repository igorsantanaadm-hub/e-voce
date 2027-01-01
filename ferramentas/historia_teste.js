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

// 26/12/2026: confere a VOZ sem desenhar nada. A IA escuta e escreve tudo o que foi falado: se aparecer "português do Brasil,
// senhora de uns 70 anos..." é porque a voz leu a instrução.
//   voz            = grava as falas da história de exemplo nos modelos 3.8 e transcreve
//   ouvir:<id>     = transcreve um vídeo já pronto (ex.: ouvir:E261225-2)
async function transcrever(cfg, arquivo, mime) {
  const s = require('../robo/servicos'), a = await s.enviarArquivo(arquivo, mime, path.basename(arquivo));
  try {
    const v = await s.gemini(cfg, 'Você transcreve áudio em português. Escreva EXATAMENTE tudo o que é falado, do primeiro ao último segundo, sem corrigir, sem resumir e sem pular instruções, repetições ou palavras fora de lugar.',
      'Transcreva o áudio inteiro.', { type: 'OBJECT', properties: { fala: { type: 'STRING' } }, required: ['fala'] }, 0, 'Transcrição', [a]);
    return v.fala;
  } finally { await s.apagarArquivo(a); }
}
async function testarVoz(cfg, roteiro) {
  const vz = require('../robo/voz'), pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'voz-')), arq = path.join(pasta, 'r.json'), saida = path.join(pasta, 'f.json');
  fs.writeFileSync(arq, JSON.stringify(roteiro));
  require('child_process').execFileSync(process.env.PYTHON || 'python3', [path.join(__dirname, '..', 'historias', 'render.py'), '--falas', arq, saida]);
  const grupos = hs.agruparFalas(JSON.parse(fs.readFileSync(saida, 'utf8')));
  for (const [modelo, quais] of [['gemini-3.8-flash-tts', grupos], ['gemini-3.8-flash-lite-tts', grupos.filter(g => g.chave === 'cida')]]) {
    for (const g of quais) {
      const sub = path.join(pasta, modelo + g.chave), textos = g.itens.map(x => x.texto); fs.mkdirSync(sub);
      try {
        const a = await vz.gerarGemini(textos.map(texto => ({ texto })), Object.assign({}, cfg, { voz_gemini_modelo: modelo, voz_gemini_estilo: hs.estiloGemini(g.chave), voz_gemini_estilo_curto: hs.estiloCurto(g.chave), voz_gemini_roteiro: true }), sub, hs.vozDaChave(g.chave).gemini);
        const total = a.reduce((s, x) => s + x.duracao, 0);
        c.log('VOZ ' + modelo + ' ' + g.chave + ': ' + total.toFixed(1) + ' s para ' + textos.join(' ').split(/\s+/).length + ' palavras (trechos: ' + a.map(x => x.duracao.toFixed(1)).join(' ') + ')' + (hs.audioDemais(textos, total) ? ' ⚠️ LONGO DEMAIS' : ''));
        c.log('FALOU: ' + await transcrever(cfg, path.join(sub, 'gemini.wav'), 'audio/wav'));
      } catch (e) { c.log('VOZ ' + modelo + ' ' + g.chave + ' FALHOU: ' + e.message.slice(0, 400)); }
    }
  }
}
async function ouvir(cfg, id) {
  const pauta = c.lerJson(path.join(c.ARQ.pautas, id + '.json'), null), mp4 = path.join(os.tmpdir(), id + '.mp4');
  await require('../robo/guardado').buscarVideo(pauta, mp4);
  const wav = mp4.replace('.mp4', '.wav');
  require('child_process').execFileSync('ffmpeg', ['-y', '-v', 'error', '-i', mp4, '-vn', '-ac', '1', '-ar', '16000', wav]);
  c.log('OUVIR ' + id + ': ' + await transcrever(cfg, wav, 'audio/wav'));
}

// 26/12/2026: curta = a IA escreve uma história CURTA (30 a 40 s) de cada template e o texto sai no log. Sem vídeo, sem Telegram.
// curta:quem_esta_errado = só esse. No máximo 3 pedidos por template (a cota do modelo que escreve é pequena), todos ao mesmo tempo.
// A lei NÃO é conferida aqui (só no caminho de verdade): serve para ver se a versão curta cabe e passa no editor.
async function testarCurtas(cfg, so) {
  await Promise.all(hs.TEMPLATES.filter(t => !so || t === so).map(async t => {
    const ideia = hs.ideiaDoBanco(hs.lerBanco(), t, c.lerJsonl(path.join(c.RAIZ, 'dados', 'historias.jsonl')));
    const escrever = (cf, ...resto) => { if (!hs.cfgHist(cf).curta) throw new Error('não passou nas tentativas curtas'); return hs.escreverHistoria(cf, ...resto); };
    try {
      const { k, tentativas } = await hs.criarHistoria(cfg, t, [], ideia ? [ideia] : [], { escrever, conferirLei: async (_, l) => ({ ok: l }) }, true);
      c.log('CURTA ' + t + ': passou na tentativa ' + tentativas + ', uns ' + k.duracao_estimada + ' s\n' +
        k.cenas.map(x => '  [' + (x.quem || x.tipo) + '] ' + x.texto).concat(k.lei ? '  [lei, não conferida] ' + k.lei.texto : [], k.fato_real ? '  [fato] ' + k.fato_real.texto : [], '  [pergunta] ' + k.pergunta.fala).join('\n'));
    } catch (e) { c.log('CURTA ' + t + ' FALHOU: ' + e.message.slice(0, 300)); }
  }));
}

// 31/12/2026: balanca = desenha o exemplo do "Teste da regra" (balança-juíza 3D) com a voz de verdade e manda no Telegram. Não publica.
// Serve também para ver no log quanto tempo a filmagem leva no servidor.
async function testarBalanca(cfg) {
  const bruto = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'historias', 'exemplos', 'arrependimento.json'), 'utf8'));
  const { k, problemas } = hs.validarHistoria(bruto, 'teste_da_regra', cfg);
  if (problemas.length) throw new Error('o exemplo não passou na conferência: ' + problemas.join(' | '));
  const pauta = { id: 'TESTE-balanca', tipo: 'historia', roteiro: k }, t0 = Date.now();
  const res = await hs.produzirHistoria(pauta, fs.mkdtempSync(path.join(os.tmpdir(), 'balanca-')), cfg);
  const legenda = '🧪 TESTE da balança-juíza — não publica\nDesenho: ' + (pauta.estilo_historia === 'balanca' ? 'balança 3D' : '⚠️ 2D (a filmagem 3D falhou, veja o log)') + '\nVoz: ' + res.voz +
    '\nDuração: ' + res.checagem.duracao.toFixed(1) + ' s · pronto em ' + Math.round((Date.now() - t0) / 60000) + ' min' + (res.checagem.problemas.length ? '\nProblemas: ' + res.checagem.problemas.join('; ') : '');
  c.log(legenda.replace(/\n/g, ' | '));
  await c.telegramArquivo('sendVideo', { caption: legenda.slice(0, 1000), supports_streaming: true, width: 1080, height: 1920, duration: Math.round(res.checagem.duracao) }, { video: res.mp4 });
}

async function main() {
  const roteiro = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'historias', 'exemplos', 'envelope.json'), 'utf8'));
  const motores = (process.env.MOTORES || 'gemini,kokoro').split(',').map(x => x.trim()).filter(Boolean);
  for (const motor of motores) {
    const cfg = c.lerConfig();
    if (motor === 'voz') { await testarVoz(cfg, roteiro); continue; }
    if (/^ouvir:E\d{6}-\d+$/.test(motor)) { await ouvir(cfg, motor.slice(6)); continue; }
    if (/^curta(:\w+)?$/.test(motor)) { await testarCurtas(cfg, motor.split(':')[1]); continue; }
    if (motor === 'pergunta') { await testarPergunta(cfg); continue; }
    if (motor === 'balanca') { await testarBalanca(cfg); continue; }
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
