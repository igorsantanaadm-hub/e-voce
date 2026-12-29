// 🎞️ Vídeo animado do E Você? (28/11/2026): legenda palavra por palavra + telas com movimento.
// Cada cena (abertura, cada notícia, fechamento) vira UMA página HTML com uma função setT(t) que desenha o quadro
// do instante t. O Chrome tira um retrato por quadro (24 por segundo) e o FFmpeg junta tudo num MP4 sem som;
// o áudio (voz + trilha) é misturado depois, igual ao caminho antigo (robo/video.js → misturarAudio).
// Sem biblioteca nova: as animações (entrada, contagem do número, troca de foto, zoom) são feitas aqui mesmo.
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');
const c = require('./comum');
const v = require('./visual');

// ================================================================== regras puras (testáveis sem internet)

// Reparte a duração de um trecho de fala entre as palavras, pelo tamanho de cada uma
// (palavra com pontuação no fim ganha um respiro). Devolve [{ p, inicio, fim }] em segundos.
function palavrasComTempo(texto, inicio, duracao) {
  const ps = String(texto || '').split(/\s+/).filter(Boolean);
  if (!ps.length) return [];
  const peso = p => p.replace(/[^\p{L}\p{N}]/gu, '').length + 2 + (/[.,;:!?…]$/.test(p) ? 2 : 0);
  const total = ps.reduce((s, p) => s + peso(p), 0);
  let t = inicio;
  return ps.map((p, i) => {
    const d = duracao * peso(p) / total;
    const w = { p, inicio: Math.round(t * 1000) / 1000, fim: i === ps.length - 1 ? Math.round((inicio + duracao) * 1000) / 1000 : Math.round((t + d) * 1000) / 1000 };
    t += d;
    return w;
  });
}

// Junta os segmentos (legendas) em cenas, com tempos LOCAIS (0 = começo da cena).
// fotoDe(seg) → { arquivo, credito } | null · dadosDe(seg) → dados da tela (tela, editoria, destaque, fonte…)
function linhaDoTempo(segs, fotoDe, dadosDe) {
  const cenas = [];
  let t = 0;
  for (const s of segs) {
    let cena = cenas[cenas.length - 1];
    if (!cena || cena.tipo !== s.tipo || cena.cena !== s.cena) {
      cena = { tipo: s.tipo, cena: s.cena, inicioGlobal: t, duracao: 0, legendas: [], fotos: [], dados: dadosDe(s) };
      cenas.push(cena);
    }
    const local = t - cena.inicioGlobal;
    cena.legendas.push({ texto: s.legenda, inicio: r3(local), fim: r3(local + s.duracao), palavras: s.palavras
      ? s.palavras.map(w => ({ p: w.p, inicio: r3(local + w.inicio), fim: r3(local + w.fim) })) : palavrasComTempo(s.legenda, local, s.duracao) });
    const foto = fotoDe(s);
    const ultima = cena.fotos[cena.fotos.length - 1];
    if (foto && foto.arquivo) {
      if (ultima && ultima.arquivo === foto.arquivo) ultima.fim = r3(local + s.duracao);
      else cena.fotos.push({ arquivo: foto.arquivo, credito: foto.credito || '', ia: !!foto.ia, video: !!foto.video, ...(foto.quadros ? { quadros: foto.quadros, laco: foto.laco, quadros_fps: foto.quadros_fps, inteira: foto.inteira } : {}), inicio: r3(local), fim: r3(local + s.duracao) });
    }
    cena.duracao = r3(cena.duracao + s.duracao);
    t += s.duracao;
  }
  return cenas;
}
const r3 = x => Math.round(x * 1000) / 1000;

// Contagem do número do destaque: "17 mil" em p = 0,5 → "9 mil"; "4,64%" → "2,32%"; "R$ 56 bi" → "R$ 28 bi".
// Sem número, devolve o texto como está. p vai de 0 a 1 (o começo é mais rápido: parece um placar).
// Só conta quando o destaque É uma quantidade: número no começo (pode ter "R$", "US$", "+" ou "−" antes) e não colado
// em "x", "ª", "º" ou "/" (senão "Fim da 6x1" virava "Fim da 4x1" e "3ª alta" contava de 1ª a 3ª).
function contagem(destaque, p) {
  const texto = String(destaque || '');
  if (!/^(?:R\$|US\$|€|\+|−|-)?\s?\d/.test(texto)) return texto;
  const m = texto.match(/(\d{1,3}(?:\.\d{3})+|\d+)(?:,(\d+))?(?![\dxXªº°\/])/);
  if (!m) return texto;
  const valor = Number(m[1].replace(/\./g, '') + (m[2] ? '.' + m[2] : ''));
  if (/^\d{4}$/.test(m[0]) && valor >= 1900 && valor <= 2100) return texto;   // ano não é placar
  const casas = m[2] ? m[2].length : 0;
  const q = Math.min(1, Math.max(0, p));
  const atual = valor * (1 - Math.pow(1 - q, 3));
  let [int, dec] = atual.toFixed(casas).split('.');
  if (m[1].includes('.')) int = int.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return texto.replace(m[0], int + (dec ? ',' + dec : ''));
}

// Quantos quadros cada cena ocupa (acumulando, para o vídeo não escorregar do áudio)
function quadrosDasCenas(cenas, fps) {
  return cenas.map(cn => {
    const a = Math.round(cn.inicioGlobal * fps), b = Math.round((cn.inicioGlobal + cn.duracao) * fps);
    return { primeiro: a, quantos: Math.max(1, b - a) };
  });
}

// ================================================================== filmagem (Chrome + FFmpeg)

// Filma todas as cenas num MP4 sem som. Devolve o caminho do arquivo.
// Se algo der errado no meio (Chrome, página que não fica pronta, FFmpeg), devolve o erro VERDADEIRO para quem chamou,
// que volta às telas paradas (robo/producao.js). 04/12/2026: antes, a queixa do FFmpeg ("Output file does not contain
// any stream", porque não recebeu nenhum quadro) estourava solta e derrubava o robô inteiro, sem deixar o plano B rodar.
async function filmar(cenas, destino, fps = 24, abrirNavegador = v.abrirNavegador) {
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'giro-anim-'));
  const ff = spawn('ffmpeg', ['-y', '-v', 'error', '-f', 'image2pipe', '-framerate', String(fps), '-c:v', 'mjpeg', '-i', '-',
    '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '21', '-pix_fmt', 'yuv420p', '-r', String(fps), destino]);
  let erroFF = '', fechou = false;
  // 20/12/2026: guarda o número do FFmpeg na hora em que ele abre. Se ele nem chegou a abrir (FFmpeg não instalado),
  // ff.kill() do Node podia virar "matar o grupo todo" (kill 0) e derrubava a própria máquina do GitHub: a rodada
  // parecia congelada em "Testar as regras" e nem o cancelamento era aceito. Agora só mata se ele estiver vivo.
  const pidFF = ff.pid;
  const pararFF = () => {
    if (fechou || !(pidFF > 0) || ff.exitCode !== null || ff.signalCode !== null) return;
    try { process.kill(pidFF, 'SIGKILL'); } catch (e) { /* já tinha saído */ }
  };
  ff.stderr.on('data', d => { erroFF += d; });
  ff.stdin.on('error', () => {});   // FFmpeg saiu antes da hora: o motivo aparece no "terminou", não aqui
  const terminou = new Promise((ok, falha) => {
    ff.on('error', e => { fechou = true; falha(new Error('FFmpeg (filmagem) não abriu: ' + e.message)); });
    ff.on('close', cod => { fechou = true; cod === 0 ? ok() : falha(new Error('FFmpeg (filmagem): ' + erroFF.slice(0, 300))); });
  });
  terminou.catch(() => {});         // ninguém fica com erro solto: quem decide o que fazer é o código abaixo
  const escrever = buf => new Promise((ok, falha) => {
    if (fechou) return falha(new Error('FFmpeg (filmagem) parou no meio: ' + erroFF.slice(0, 300)));
    if (ff.stdin.write(buf)) ok(); else ff.stdin.once('drain', ok);
  });
  const inicio = Date.now();
  let total = 0, nav = null;
  try {
    nav = await abrirNavegador();
    const pag = await nav.newPage({ viewport: { width: v.LARGURA, height: v.ALTURA } });
    const quadros = quadrosDasCenas(cenas, fps);
    for (const [i, cn] of cenas.entries()) {
      const html = path.join(pasta, 'cena' + i + '.html');
      fs.writeFileSync(html, v.htmlAnimado(cn));
      await pag.goto('file://' + html);
      try {
        await pag.waitForFunction(() => document.body.dataset.pronto === '1', null, { timeout: 20000 });
      } catch (e) {
        throw new Error('a cena ' + (i + 1) + ' (' + cn.tipo + ') não ficou pronta no Chrome em 20 s');
      }
      for (let q = 0; q < quadros[i].quantos; q++) {
        await pag.evaluate(t => window.setT(t), q / fps);
        await escrever(await pag.screenshot({ type: 'jpeg', quality: 88 }));
        total++;
      }
    }
  } catch (e) {
    pararFF();                      // sem quadro bom, não adianta esperar o FFmpeg
    throw e;
  } finally {
    ff.stdin.end();
    if (nav) await nav.close().catch(() => {});
  }
  await terminou;
  c.log('filmagem: ' + total + ' quadros em ' + Math.round((Date.now() - inicio) / 1000) + ' s');
  return destino;
}

module.exports = { palavrasComTempo, linhaDoTempo, contagem, quadrosDasCenas, filmar };
