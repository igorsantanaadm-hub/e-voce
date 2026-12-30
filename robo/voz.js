// 🎙️ Narração do vídeo. Duas vozes, sem custo:
//   1. Gemini (Google AI Studio, mesma chave GEMINI_API_KEY): a mais natural. UM pedido por vídeo (a cota grátis é pequena).
//   2. Kokoro-82M (roda no próprio servidor, sem internet): reserva, usada se o Gemini falhar ou acabar a cota.
// A narração é gravada por BLOCO (gancho, cada cena, fechamento) — não frase por frase — para a fala sair corrida.
const fs = require('fs');
const path = require('path');
const { execFileSync, spawnSync } = require('child_process');
const c = require('./comum');
const cotas = require('./cotas');   // anota o gasto da cota grátis em dados/cotas.json (a Central lê)

// Arquivos do Kokoro (baixados do GitHub oficial do kokoro-onnx; ficam em cache no servidor).
// Modelo completo (fp32, ~310 MB): soa melhor que o compactado (int8) que usávamos antes.
const PASTA_MODELO = process.env.KOKORO_DIR || path.join(c.RAIZ, '.kokoro');
const ARQUIVOS = {
  modelo: { nome: 'kokoro-v1.0.onnx', url: 'https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/kokoro-v1.0.onnx' },
  vozes: { nome: 'voices-v1.0.bin', url: 'https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/voices-v1.0.bin' },
};

function caminhos() {
  return { modelo: path.join(PASTA_MODELO, ARQUIVOS.modelo.nome), vozes: path.join(PASTA_MODELO, ARQUIVOS.vozes.nome) };
}
async function baixarModelo() {
  fs.mkdirSync(PASTA_MODELO, { recursive: true });
  for (const { nome, url } of Object.values(ARQUIVOS)) {
    const destino = path.join(PASTA_MODELO, nome);
    if (fs.existsSync(destino) && fs.statSync(destino).size > 1e6) continue;
    c.log('baixando ' + nome + ' (só na primeira vez)');
    const r = await c.buscar(url, {}, 600000);
    if (!r.ok) throw new Error('não consegui baixar ' + nome + ': HTTP ' + r.status);
    fs.writeFileSync(destino, Buffer.from(await r.arrayBuffer()));
  }
}

// ------------------------------------------------------------------ divisão do texto
// A LEGENDA é dividida em pedaços curtos, fáceis de ler, e a duração de cada pedaço
// é proporcional ao tamanho dele dentro do trecho de áudio.
const PALAVRAS_MAX = 7;
// Palavras que não podem ficar sozinhas no fim de uma linha de legenda
const FRACAS = new Set(('de da do das dos em no na nos nas por pelo pela para pra com sem sob sobre entre ate ' +
  'que quem qual e ou mas nem se a o as os um uma uns umas ao aos à às seu sua seus suas').split(' '));
const semAcento = w => w.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

function frases(texto) {
  return String(texto || '').trim().split(/(?<=[.!?…])\s+/).map(f => f.trim()).filter(Boolean);
}

// Divide UMA frase em pedaços de legenda, cortando em lugar natural (depois de vírgula,
// e nunca deixando preposição ou artigo sozinho no fim da linha).
function dividirLegenda(frase) {
  const palavras = String(frase || '').trim().split(/\s+/).filter(Boolean);
  if (palavras.length <= PALAVRAS_MAX) return [frase.trim()];
  const partes = Math.ceil(palavras.length / PALAVRAS_MAX);
  const alvo = Math.ceil(palavras.length / partes);
  const saida = [];
  let i = 0;
  while (i < palavras.length) {
    let fim = Math.min(i + alvo, palavras.length);
    if (fim < palavras.length) {
      // prefere cortar logo depois de uma vírgula perto do alvo
      const virgula = palavras.slice(i, fim + 2).findIndex((w, j) => j >= alvo - 3 && /[,;:]$/.test(w));
      if (virgula >= 0) fim = i + virgula + 1;
      // nunca termina em palavra fraca
      while (fim > i + 2 && FRACAS.has(semAcento(palavras[fim - 1].replace(/[^\wÀ-ÿ]/g, '')))) fim--;
    }
    saida.push(palavras.slice(i, fim).join(' '));
    i = fim;
  }
  return saida;
}

// Reparte uma duração entre pedaços de texto, pelo tamanho de cada um (a soma bate exatamente)
function repartirDuracao(pedacos, duracao) {
  const pesos = pedacos.map(p => Math.max(4, String(p).length));
  const total = pesos.reduce((a, b) => a + b, 0);
  const durs = pesos.map(p => (p / total) * duracao);
  const somaMenosUm = durs.slice(0, -1).reduce((a, b) => a + b, 0);
  durs[durs.length - 1] = duracao - somaMenosUm;
  return durs;
}

// ------------------------------------------------------------------ cortes do áudio do Gemini
// O Gemini devolve o vídeo inteiro num áudio só. Para sincronizar as legendas, cortamos nos silêncios
// entre os blocos. 29/12/2026 (E261229-1): pegar só o silêncio mais PERTO do esperado cortou depois do "Não," da fala
// seguinte (pausinha de 0,2 s) e não na pausa de 2 s entre as falas; o "Não" foi parar na cena errada. Agora a pausa
// comprida vale mais, a longe do esperado vale menos, e as divisas são escolhidas em conjunto, em ordem.
// silencios = [{ inicio, fim }] (segundos) · pesos = tamanho do texto de cada bloco → devolve os pontos de corte
function escolherCortes(silencios, total, pesos) {
  const soma = pesos.reduce((a, b) => a + b, 0) || 1;
  const folga = Math.max(1.5, total * 0.12);
  let acumulado = 0;
  const esperados = pesos.slice(0, -1).map(p => { acumulado += p; return total * acumulado / soma; });
  const meio = s => (s.inicio + s.fim) / 2;
  const sil = silencios.filter(s => meio(s) > 0.3 && s.fim < total - 0.05);   // o silêncio das pontas não separa fala
  // a mais de 3 s do esperado, só se não houver nada mais perto: sem pausa na divisa certa, a regra saltava 7 s (G261229-3)
  const perto = Math.min(3, folga);
  const nota = (s, esp) => { const longe = Math.abs(meio(s) - esp); return longe > folga ? 0 : Math.min(1.5, s.fim - s.inicio) / (1 + longe / perto) * (longe > 3 ? 0.1 : 1); };
  // melhor[j] = a melhor escolha para as divisas já vistas usando só os silêncios antes do j
  let melhor = Array.from({ length: sil.length + 1 }, () => ({ pontos: 0, usa: [] }));
  for (const esp of esperados) {
    const novo = [];
    for (let j = 0; j <= sil.length; j++) {
      let op = { pontos: melhor[j].pontos, usa: melhor[j].usa.concat(null) };   // esta divisa fica sem silêncio
      if (j > 0) {
        const n = nota(sil[j - 1], esp);
        if (novo[j - 1].pontos > op.pontos) op = novo[j - 1];
        if (n > 0 && melhor[j - 1].pontos + n > op.pontos) op = { pontos: melhor[j - 1].pontos + n, usa: melhor[j - 1].usa.concat(sil[j - 1]) };
      }
      novo.push(op);
    }
    melhor = novo;
  }
  const usa = melhor[sil.length].usa;
  let anterior = 0;
  return esperados.map((esp, i) => {
    anterior = usa[i] ? Math.max(meio(usa[i]), anterior) : Math.max(esp, anterior + 0.3);
    return Number(anterior.toFixed(3));
  });
}
// Lê a saída do filtro "silencedetect" do FFmpeg
function lerSilencios(texto) {
  const lista = [];
  let inicio = null;
  for (const l of String(texto || '').split('\n')) {
    const a = l.match(/silence_start:\s*(-?[\d.]+)/); if (a) inicio = Math.max(0, Number(a[1]));
    const b = l.match(/silence_end:\s*([\d.]+)/); if (b && inicio != null) { lista.push({ inicio, fim: Number(b[1]) }); inicio = null; }
  }
  return lista;
}

// ------------------------------------------------------------------ voz 1: Gemini
const ESTILO_PADRAO = 'Narre em português do Brasil, como apresentador de telejornal, voz firme e neutra, ritmo ágil de boletim de notícias, ' +
  'sem dramatizar. Faça uma pausa curta entre as notícias.';
// O texto que vai para o Gemini. 09/12/2026: na história, o Flash-Lite LEU a instrução de estilo em voz alta ("voz calma,
// confiante..."). Com voz_gemini_roteiro, a direção e o texto vão separados por títulos, no formato do guia de voz do
// Google: só o que está debaixo de TRANSCRIPT é falado. O debate continua no formato antigo (nunca deu esse problema).
function pedidoGemini(blocos, cfg) {
  const estilo = cfg.voz_gemini_estilo || ESTILO_PADRAO;
  const fala = blocos.map(b => b.texto).join('\n\n');
  if (!cfg.voz_gemini_roteiro) return estilo + ' Leia exatamente o texto abaixo, sem acrescentar nem tirar palavras:\n\n' + fala;
  return '### DIRECTOR\'S NOTES (instruções de como falar; NÃO leia esta parte em voz alta)\n' + estilo +
    '\nLeia SOMENTE o texto da TRANSCRIPT, palavra por palavra, sem acrescentar nada.\n\n#### TRANSCRIPT\n' + fala;
}
// 26/12/2026: do Gemini 3.8 em diante, TUDO que está no texto é falado ("strictly as a verbatim transcript", guia do Google).
// O jeito de falar vai num campo à parte (speech_metadata.style), curto, e a pausa entre os trechos é uma marca. Antes, o
// robô mandava a direção junto do texto: o personagem lia a instrução em voz alta e a história trocava de voz.
const separaEstilo = modelo => { const v = String(modelo).match(/^gemini-(\d+)\.(\d+)/); return !!v && (Number(v[1]) > 3 || (Number(v[1]) === 3 && Number(v[2]) >= 8)); };
function partesGemini(blocos, cfg, modelo) {
  if (!separaEstilo(modelo)) return [{ text: pedidoGemini(blocos, cfg) }];
  return [{ text: blocos.map(b => b.texto).join('\n\n<short pause>\n\n'), speech_metadata: { style: cfg.voz_gemini_estilo_curto || cfg.voz_gemini_estilo || ESTILO_PADRAO } }];
}
// Silêncio comprido no áudio do Gemini (12/12/2026): no E261210-2 "quem critica" ocupou 27 s para 24 palavras, e refazer
// o mesmo texto deu de 64 a 75 s. O filtro tira o silêncio do começo (deixa 0,1 s) e encurta toda pausa de mais de 0,4 s
// (no meio e no fim) para uns 0,6 s. Pausa curta (vírgula, troca de frase) fica como está.
const FILTRO_APARAR = 'silenceremove=start_periods=1:start_threshold=-40dB:start_silence=0.1:' +
  'stop_periods=-1:stop_duration=0.4:stop_threshold=-40dB:stop_silence=0.2';
function apararSilencios(arquivo) {
  const aparado = arquivo.replace(/\.wav$/, '-aparado.wav');
  execFileSync('ffmpeg', ['-y', '-v', 'error', '-i', arquivo, '-af', FILTRO_APARAR, aparado]);
  return aparado;
}

// opcoes.aparar: encurta os silêncios compridos (formato balança; a história usa as pausas para dar o ritmo)
async function gerarGemini(blocos, cfg, pasta, voz, opcoes = {}) {
  const modelo = cfg.voz_gemini_modelo || 'gemini-3.1-flash-tts-preview';
  const corpo = {
    contents: [{ parts: partesGemini(blocos, cfg, modelo) }],
    generationConfig: { responseModalities: ['AUDIO'],
      speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: voz || cfg.voz_gemini || 'Kore' } } } },
  };
  let j, ultimo = '';
  for (let t = 1; t <= 2 && !j; t++) {
    const r = await c.buscar('https://generativelanguage.googleapis.com/v1beta/models/' + modelo + ':generateContent', {
      method: 'POST', headers: { 'content-type': 'application/json', 'x-goog-api-key': c.segredo('GEMINI_API_KEY') },
      body: JSON.stringify(corpo),
    }, 240000);
    if (r.ok) { cotas.contar('voz', 1, cotas.apelido('gemini', process.env.GEMINI_API_KEY)); j = await r.json();
      // às vezes o Gemini responde "ok" sem áudio nenhum (E Você?, 25/12: caiu na voz de reserva à toa): pede mais 1 vez
      if (((((j.candidates || [])[0] || {}).content || {}).parts || []).some(p => p.inlineData && p.inlineData.data)) break;
      j = null; ultimo = 'resposta sem áudio'; if (t < 2) { c.log('Gemini (voz): resposta sem áudio; pedindo de novo'); await c.dormir(5000); }
      continue;
    }
    ultimo = 'HTTP ' + r.status + ' ' + (await r.text()).slice(0, 200);
    // só a cota do DIA conta como esgotada (o limite por minuto passa sozinho)
    if (r.status === 429 && cotas.ehCotaDiariaGoogle(ultimo)) cotas.esgotou('voz', cotas.apelido('gemini', process.env.GEMINI_API_KEY));
    if (r.status === 429) throw new Error('acabou a cota grátis de voz do Gemini de hoje (' + ultimo + ')');
    if (r.status === 404) throw new Error('o modelo de voz "' + modelo + '" do config.yml não existe mais (' + ultimo + ')');
    if (t < 2 && r.status >= 500) await c.dormir(20000); else if (r.status < 500) break;
  }
  if (!j) throw new Error('Gemini (voz): ' + ultimo);
  const parte = ((((j.candidates || [])[0] || {}).content || {}).parts || []).find(p => p.inlineData && p.inlineData.data);
  if (!parte) throw new Error('Gemini (voz): resposta sem áudio');
  // PCM puro, 24 kHz, mono, 16 bits → WAV
  const taxa = Number((String(parte.inlineData.mimeType || '').match(/rate=(\d+)/) || [])[1]) || 24000;
  const pcm = path.join(pasta, 'gemini.pcm'), inteiro = path.join(pasta, 'gemini.wav');
  const som = Buffer.from(parte.inlineData.data, 'base64'), ehWav = som.slice(0, 4).toString() === 'RIFF';   // os modelos novos podem mandar o WAV pronto
  fs.writeFileSync(pcm, som);
  execFileSync('ffmpeg', ['-y', '-v', 'error', ...(ehWav ? [] : ['-f', 's16le', '-ar', String(taxa), '-ac', '1']), '-i', pcm, '-ar', '24000', '-ac', '1', inteiro]);
  return cortarBlocos(opcoes.aparar ? apararSilencios(inteiro) : inteiro, blocos, pasta);
}

// Corta o áudio inteiro em um arquivo por bloco, nos silêncios entre eles
function cortarBlocos(inteiro, blocos, pasta) {
  const total = Number(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', inteiro], { encoding: 'utf8' }).trim());
  const det = spawnSync('ffmpeg', ['-v', 'info', '-i', inteiro, '-af', 'silencedetect=noise=-35dB:d=0.15', '-f', 'null', '-'], { encoding: 'utf8' });
  const cortes = escolherCortes(lerSilencios(det.stderr), total, blocos.map(b => b.texto.length));
  const limites = [0].concat(cortes, [total]);
  return blocos.map((b, i) => {
    const destino = path.join(pasta, 'voz' + String(i).padStart(2, '0') + '.wav');
    execFileSync('ffmpeg', ['-y', '-v', 'error', '-i', inteiro, '-ss', limites[i].toFixed(3), '-to', limites[i + 1].toFixed(3),
      '-c:a', 'pcm_s16le', '-ar', '24000', '-ac', '1', destino]);
    return { destino, duracao: limites[i + 1] - limites[i] };
  });
}

// ------------------------------------------------------------------ duração máxima (12/12/2026)
// Se a narração inteira passar do máximo, a voz é acelerada de leve (o atempo do FFmpeg não afina a voz).
// Puro, testável: devolve o fator (1 = não mexe), no máximo "teto" (1,2 = 20% mais rápido, ainda natural).
// "folga" = os segundos que o vídeo tem além da voz (o respiro do fim).
function fatorAceleracao(totalVoz, maxSeg, teto = 1.2, folga = 0) {
  const cabe = maxSeg - folga;
  if (!(totalVoz > cabe) || !(cabe > 0)) return 1;
  return Math.min(teto, Math.ceil(totalVoz / cabe * 1000) / 1000);
}
// Acelera cada áudio [{ destino, duracao }] pelo fator; devolve a lista nova (mesma ordem)
function acelerar(audios, fator) {
  if (fator <= 1) return audios;
  return audios.map(a => {
    const destino = a.destino.replace(/\.wav$/, '-rapido.wav');
    execFileSync('ffmpeg', ['-y', '-v', 'error', '-i', a.destino, '-af', 'atempo=' + fator, '-c:a', 'pcm_s16le', destino]);
    return Object.assign({}, a, { destino, duracao: a.duracao / fator });
  });
}

// ------------------------------------------------------------------ voz 2: Kokoro (reserva)
async function gerarKokoro(blocos, cfg, pasta, voz) {
  await baixarModelo();
  const trechos = blocos.map((b, i) => ({ texto: b.texto, destino: path.join(pasta, 'voz' + String(i).padStart(2, '0') + '.wav') }));
  const pedido = path.join(pasta, 'pedido-voz.json');
  c.salvarJson(pedido, Object.assign(caminhos(), { voz: voz || cfg.voz || 'pf_dora', velocidade: cfg.velocidade_voz || 1.0, trechos }));
  const saida = execFileSync('python3', [path.join(c.RAIZ, 'ferramentas', 'voz.py'), pedido],
    { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'], maxBuffer: 10 * 1024 * 1024 });
  return JSON.parse(saida.trim().split('\n').pop());
}

// ------------------------------------------------------------------ escolha da voz
// blocos = [{ texto }] → { audios: [{ destino, duracao }], motor: 'texto para mostrar no Telegram' }
// Se o Gemini falhar, usa o Kokoro e conta o motivo (o vídeo nunca deixa de sair por causa da voz).
async function gerar(blocos, cfg, pasta) {
  // formato balança (08/12/2026): blocos com "voz" ('a' = quem defende, 'b' = quem critica) saem com outra voz
  if (blocos.some(b => b.voz)) return gerarPorVoz(blocos, cfg, pasta);
  if ((cfg.voz_motor || 'gemini') === 'gemini') {
    try {
      const audios = await gerarGemini(blocos, cfg, pasta);
      return { audios, motor: 'Gemini (' + (cfg.voz_gemini || 'Kore') + ')' };
    } catch (e) {
      c.log('voz do Gemini falhou, usando o Kokoro: ' + e.message);
      const audios = await gerarKokoro(blocos, cfg, pasta);
      return { audios, motor: 'Kokoro (reserva: ' + e.message.slice(0, 120) + ')' };
    }
  }
  return { audios: await gerarKokoro(blocos, cfg, pasta), motor: 'Kokoro (' + (cfg.voz || 'pf_dora') + ')' };
}

// Uma gravação por voz (a narradora junta abertura, fato e fim num pedido só; cada lado é um pedido): 3 pedidos por vídeo.
// Os áudios voltam na ordem dos blocos. Se o Gemini falhar em qualquer voz, o vídeo inteiro sai com o Kokoro (2 vozes).
function gruposDeVoz(blocos) {
  const grupos = new Map();
  blocos.forEach((b, i) => { const k = b.voz || 'narradora'; if (!grupos.has(k)) grupos.set(k, []); grupos.get(k).push(i); });
  return grupos;   // Map: voz → índices dos blocos (puro, testável)
}
async function gerarPorVoz(blocos, cfg, pasta) {
  const grupos = gruposDeVoz(blocos);
  const gravarTudo = async (motor, nomeDe) => {
    const audios = new Array(blocos.length);
    for (const [chave, idx] of grupos) {
      const sub = path.join(pasta, 'voz-' + chave);
      fs.mkdirSync(sub, { recursive: true });
      const feitos = await motor(idx.map(i => blocos[i]), cfg, sub, nomeDe(chave));
      idx.forEach((i, j) => { audios[i] = feitos[j]; });
    }
    return audios;
  };
  const lados = cfg.vozes_lados || {}, ladosK = cfg.vozes_lados_kokoro || {};
  const nomes = [cfg.voz_gemini || 'Kore', lados.a || 'Charon', lados.b || 'Aoede'].join(', ');
  if ((cfg.voz_motor || 'gemini') === 'gemini') {
    try {
      const gemini = (b, cf, p, vz) => gerarGemini(b, cf, p, vz, { aparar: true });
      return { audios: await gravarTudo(gemini, k => k === 'narradora' ? undefined : lados[k]), motor: 'Gemini (' + nomes + ')' };
    } catch (e) {
      c.log('voz do Gemini falhou, usando o Kokoro: ' + e.message);
      return { audios: await gravarTudo(gerarKokoro, k => k === 'narradora' ? undefined : ladosK[k]), motor: 'Kokoro (reserva: ' + e.message.slice(0, 120) + ')' };
    }
  }
  return { audios: await gravarTudo(gerarKokoro, k => k === 'narradora' ? undefined : ladosK[k]), motor: 'Kokoro (vozes por lado)' };
}

module.exports = { gerar, gruposDeVoz, gerarGemini, apararSilencios, FILTRO_APARAR, acelerar, fatorAceleracao, pedidoGemini, partesGemini, gerarKokoro, cortarBlocos, escolherCortes, lerSilencios, frases, dividirLegenda,
  repartirDuracao, baixarModelo, caminhos, PASTA_MODELO, PALAVRAS_MAX };
