// 🎼 Compositor de trilhas PRÓPRIAS (27/12/2026, [motor], item 7 da auditoria de 12/12).
// Antes só existiam 2 trilhas, iguais nos 3 robôs. Aqui a música é feita por código, nota por nota, sem amostra de
// ninguém: licença "própria", sem risco de reclamação de direitos (Content ID). Nada de serviço, conta ou biblioteca nova:
// o som é calculado aqui mesmo e o FFmpeg (que a produção já usa) só converte para MP3.
//
// Como funciona: cada trilha nasce de uma RECEITA (andamento, tom, acordes, timbre, batida e uma "semente").
// A mesma receita sempre gera a mesma música. As receitas saem da PALETA do canal (config.yml → trilhas.paleta),
// misturada com o nome do canal: o Giro 60, o VARzeiro e o E Você? ganham músicas diferentes entre si.
//
// Uso (uma vez, ou quando quiser mais músicas):  node robo/compor.js
// Gera o que falta em assets/trilhas/ e atualiza o catalogo.json. Amostra de 15 s:  node robo/compor.js amostra 3
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const SR = 44100;   // amostras por segundo

// ------------------------------------------------------------------ sorteio com semente (sempre o mesmo resultado)
function semente(texto) {
  let h = 1779033703 ^ String(texto).length;
  for (const ch of String(texto)) { h = Math.imul(h ^ ch.charCodeAt(0), 3432918353); h = (h << 13) | (h >>> 19); }
  return h >>> 0;
}
function sorteador(s) {   // mulberry32: números entre 0 e 1, sempre na mesma ordem para a mesma semente
  let a = s >>> 0;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const escolhe = (rnd, lista) => lista[Math.floor(rnd() * lista.length)];

// ------------------------------------------------------------------ paletas (o "jeito" de cada canal)
// bpm: andamento · modos: escalas · timbres: instrumento principal · batidas: bateria · tons: nota base (MIDI)
const PALETAS = {
  noticia: { bpm: [84, 112], modos: ['menor', 'menor', 'maior'], timbres: ['piano', 'pluck', 'pad', 'piano'], batidas: ['leve', 'leve', 'reta', 'nenhuma'], tons: [45, 47, 48, 50, 52] },
  esporte: { bpm: [116, 128], modos: ['maior', 'menor'], timbres: ['eletrico', 'pluck', 'eletrico'], batidas: ['reta', 'quebrada', 'reta'], tons: [45, 47, 48, 50] },
  leve:    { bpm: [90, 106], modos: ['maior', 'maior', 'menor'], timbres: ['pluck', 'piano', 'pluck'], batidas: ['leve', 'nenhuma', 'leve'], tons: [48, 50, 52, 53] },
};
const ESCALAS = { maior: [0, 2, 4, 5, 7, 9, 11], menor: [0, 2, 3, 5, 7, 8, 10] };
// sequências de acordes (graus da escala, a partir de 0), as mais comuns da música pop
const PROGRESSOES = { maior: [[0, 4, 5, 3], [0, 5, 3, 4], [3, 0, 4, 5], [0, 3, 5, 4]], menor: [[0, 5, 2, 6], [0, 3, 5, 4], [0, 6, 5, 6], [5, 6, 0, 0]] };

// A receita da trilha n de um canal (pura, testável)
function receita(canal, paletaNome, n) {
  const p = PALETAS[paletaNome] || PALETAS.noticia;
  const rnd = sorteador(semente(canal + '|' + paletaNome + '|' + n));
  const modo = escolhe(rnd, p.modos);
  return {
    id: 'propria-' + String(canal).toLowerCase().replace(/[^a-z0-9]+/g, '') + '-' + String(n).padStart(2, '0'),
    canal, paleta: paletaNome, n,
    bpm: Math.round(p.bpm[0] + rnd() * (p.bpm[1] - p.bpm[0])),
    tom: escolhe(rnd, p.tons), modo, acordes: escolhe(rnd, PROGRESSOES[modo]),
    timbre: escolhe(rnd, p.timbres), batida: escolhe(rnd, p.batidas), semente: Math.floor(rnd() * 1e9),
  };
}

// ------------------------------------------------------------------ instrumentos (cada um soma som nos canais L e R)
const freq = midi => 440 * Math.pow(2, (midi - 69) / 12);
function soma(buf, i0, amostras, pan = 0) {   // pan: -1 esquerda … +1 direita
  const gl = Math.cos((pan + 1) * Math.PI / 4), gr = Math.sin((pan + 1) * Math.PI / 4);
  for (let k = 0; k < amostras.length; k++) { const i = i0 + k; if (i >= buf.L.length) break; buf.L[i] += amostras[k] * gl; buf.R[i] += amostras[k] * gr; }
}
// piano macio: harmônicos que somem rápido, com ataque curto
function piano(midi, dur, vel) {
  const f = freq(midi), n = Math.floor((dur + 1.2) * SR), out = new Float32Array(n);
  for (let k = 0; k < n; k++) {
    const t = k / SR, env = Math.min(1, t / 0.004) * Math.exp(-t * (1.6 + f / 900)) * (t > dur ? Math.exp(-(t - dur) * 8) : 1);
    let s = 0; for (let h = 1; h <= 5; h++) s += Math.sin(2 * Math.PI * f * h * 1.0007 * t) / Math.pow(h, 1.7);
    out[k] = s * env * vel * 0.32;
  }
  return out;
}
// corda beliscada (Karplus-Strong): ruído que vira nota ao passar por um laço curto
function pluck(midi, dur, vel, rnd) {
  const per = Math.max(2, Math.round(SR / freq(midi))), n = Math.floor((dur + 0.6) * SR), out = new Float32Array(n), laco = new Float32Array(per);
  for (let k = 0; k < per; k++) laco[k] = rnd() * 2 - 1;
  let j = 0;
  for (let k = 0; k < n; k++) {
    const a = laco[j], b = laco[(j + 1) % per]; laco[j] = (a + b) * 0.4985; j = (j + 1) % per;
    out[k] = a * vel * 0.35 * (k / SR > dur ? Math.exp(-(k / SR - dur) * 10) : 1);
  }
  return out;
}
// teclado elétrico: onda quadrada suavizada (filtro), para o canal de esporte
function eletrico(midi, dur, vel) {
  const f = freq(midi), n = Math.floor((dur + 0.3) * SR), out = new Float32Array(n);
  let y = 0; const a = 0.12;
  for (let k = 0; k < n; k++) {
    const t = k / SR, env = Math.min(1, t / 0.01) * Math.exp(-t * 3) * (t > dur ? Math.exp(-(t - dur) * 14) : 1);
    const x = (Math.sin(2 * Math.PI * f * t) > 0 ? 1 : -1) + 0.5 * Math.sin(2 * Math.PI * f * 2.003 * t);
    y += a * (x - y); out[k] = y * env * vel * 0.16;
  }
  return out;
}
// "tapete" de fundo: 3 ondas triangulares levemente desafinadas, entrada e saída lentas
function pad(notas, dur) {
  const n = Math.floor((dur + 0.6) * SR), out = new Float32Array(n);
  const tri = x => 2 * Math.abs(2 * (x - Math.floor(x + 0.5))) - 1;
  for (const m of notas) for (const d of [-0.12, 0, 0.11]) {
    const f = freq(m + d);
    for (let k = 0; k < n; k++) { const t = k / SR; out[k] += tri(f * t) * 0.045 * Math.min(1, t / 0.5) * (t > dur ? Math.max(0, 1 - (t - dur) / 0.6) : 1); }
  }
  return out;
}
function baixo(midi, dur, vel) {
  const f = freq(midi), n = Math.floor((dur + 0.08) * SR), out = new Float32Array(n);
  for (let k = 0; k < n; k++) { const t = k / SR, env = Math.min(1, t / 0.008) * (t > dur ? Math.max(0, 1 - (t - dur) / 0.08) : 1) * Math.exp(-t * 1.2);
    out[k] = (Math.sin(2 * Math.PI * f * t) + 0.25 * Math.sin(4 * Math.PI * f * t)) * env * vel * 0.38; }
  return out;
}
function bumbo(vel) {
  const n = Math.floor(0.4 * SR), out = new Float32Array(n); let fase = 0;
  for (let k = 0; k < n; k++) { const t = k / SR, f = 45 + 80 * Math.exp(-t * 28); fase += 2 * Math.PI * f / SR; out[k] = Math.sin(fase) * Math.exp(-t * 9) * vel * 0.8; }
  return out;
}
function caixa(vel, rnd) {
  const n = Math.floor(0.22 * SR), out = new Float32Array(n); let ant = 0;
  for (let k = 0; k < n; k++) { const t = k / SR, r = rnd() * 2 - 1, hp = r - ant; ant = r;
    out[k] = (hp * 0.55 * Math.exp(-t * 22) + Math.sin(2 * Math.PI * 185 * t) * 0.3 * Math.exp(-t * 30)) * vel * 0.5; }
  return out;
}
function chimbal(vel, rnd) {
  const n = Math.floor(0.06 * SR), out = new Float32Array(n); let ant = 0;
  for (let k = 0; k < n; k++) { const r = rnd() * 2 - 1, hp = r - ant; ant = r; out[k] = hp * Math.exp(-k / SR * 70) * vel * 0.16; }
  return out;
}

// ------------------------------------------------------------------ a música
// Duração ~64 s em compassos inteiros (para o loop da trilha no vídeo não "tropeçar").
function compassos(bpm) { const c = 4 * 60 / bpm; return Math.max(8, Math.round(64 / c / 4) * 4); }

// Desenha a trilha inteira. segundos: corta antes (os testes usam um pedaço). Devolve { L, R } em Float32Array.
function renderizar(r, segundos) {
  const rnd = sorteador(r.semente), batida = 60 / r.bpm, compasso = 4 * batida;
  const total = compassos(r.bpm), dur = total * compasso, cauda = 3;
  const tam = Math.floor((segundos ? Math.min(segundos, dur) : dur) * SR) + cauda * SR;
  const buf = { L: new Float32Array(tam), R: new Float32Array(tam) };
  const esc = ESCALAS[r.modo];
  const nota = grau => r.tom + 12 * Math.floor(grau / 7) + esc[((grau % 7) + 7) % 7];   // grau da escala → nota MIDI
  const i0 = t => Math.floor(t * SR);
  const limite = segundos || dur;
  for (let c = 0; c < total; c++) {
    const t0 = c * compasso; if (t0 >= limite) break;
    const g = r.acordes[c % r.acordes.length], acorde = [nota(g), nota(g + 2), nota(g + 4)];
    const intro = c < 4, parte = Math.floor(c / 8) % 2;   // a cada 8 compassos, o desenho da melodia muda um pouco
    // tapete (sempre) e baixo
    soma(buf, i0(t0), pad(acorde.map(m => m + 12), compasso), 0);
    if (!intro || r.batida === 'nenhuma') for (let b = 0; b < 4; b += (r.batida === 'reta' ? 1 : 2)) soma(buf, i0(t0 + b * batida), baixo(acorde[0] - 12, batida * (r.batida === 'reta' ? 0.9 : 1.8), 0.9), 0);
    // instrumento principal: acorde quebrado em colcheias (arpejo), mais aberto na 2ª parte
    if (r.timbre !== 'pad') {
      const ordem = parte ? [0, 1, 2, 1, 0, 2, 1, 2] : [0, 2, 1, 2, 0, 2, 1, 2];
      for (let k = 0; k < 8; k++) {
        if (intro && k % 2) continue;
        const m = acorde[ordem[k]] + 12 + (parte && k === 6 ? 12 : 0), t = t0 + k * batida / 2, vel = 0.55 + 0.3 * (k % 2 ? 0 : 1) * rnd();
        const s = r.timbre === 'piano' ? piano(m, batida * 0.45, vel) : r.timbre === 'pluck' ? pluck(m, batida * 0.45, vel, rnd) : eletrico(m, batida * 0.4, vel);
        soma(buf, i0(t), s, k % 2 ? 0.35 : -0.35);
      }
    } else soma(buf, i0(t0), pad([acorde[0] + 24, acorde[2] + 24], compasso), 0.2);   // só tapete: um 2º tapete mais agudo
    // bateria
    if (intro || r.batida === 'nenhuma') continue;
    for (let s = 0; s < 16; s++) {   // semicolcheias
      const t = t0 + s * batida / 4;
      const b = r.batida, chimbalAqui = b === 'quebrada' ? true : s % 2 === 0;
      const bumboAqui = b === 'reta' ? s % 4 === 0 : b === 'quebrada' ? [0, 6, 10].includes(s) : s === 0 || (s === 10 && parte);
      const caixaAqui = b === 'leve' ? s === 8 : s === 4 || s === 12;
      if (bumboAqui) soma(buf, i0(t), bumbo(b === 'leve' ? 0.6 : 0.85), 0);
      if (caixaAqui) soma(buf, i0(t), caixa(b === 'leve' ? 0.45 : 0.7, rnd), 0.05);
      if (chimbalAqui) soma(buf, i0(t), chimbal((b === 'reta' && s % 4 === 2 ? 1 : 0.55) * (b === 'leve' ? 0.6 : 1), rnd), 0.3);
    }
  }
  reverb(buf);
  // a cauda do fim volta para o começo: a trilha emenda sem corte quando o vídeo a repete
  // (só na trilha inteira, que termina no fim de um compasso; um pedaço cortado não emenda)
  const n = segundos ? Math.floor(Math.min(segundos, dur) * SR) : tam - cauda * SR;
  if (!segundos) for (const ch of [buf.L, buf.R]) for (let k = 0; k < cauda * SR; k++) ch[k] += ch[n + k];
  return { L: buf.L.subarray(0, n), R: buf.R.subarray(0, n) };
}

// eco de sala simples (4 pentes + 2 passa-tudo, receita clássica de Schroeder), um pouco diferente em cada lado
function reverb(buf) {
  const molhado = 0.18;
  for (const [ch, desloca] of [[buf.L, 0], [buf.R, 23]]) {
    const seco = Float32Array.from(ch), sai = new Float32Array(ch.length);
    for (const d of [1116, 1188, 1277, 1356]) { const L = d + desloca, mem = new Float32Array(L); let j = 0, f = 0;
      for (let k = 0; k < seco.length; k++) { const y = mem[j]; f = y * 0.8 + f * 0.2; mem[j] = seco[k] + f * 0.82; j = (j + 1) % L; sai[k] += y * 0.25; } }
    for (const d of [556, 441]) { const L = d + desloca, mem = new Float32Array(L); let j = 0;
      for (let k = 0; k < sai.length; k++) { const b = mem[j], y = -sai[k] + b; mem[j] = sai[k] + b * 0.5; j = (j + 1) % L; sai[k] = y; } }
    for (let k = 0; k < ch.length; k++) ch[k] = seco[k] + sai[k] * molhado;
  }
}

// volume parelho entre as trilhas: média ~-20 dB (como as 2 antigas) e pico abaixo de -2 dB
function nivelar(som, alvoDb = -20, picoDb = -2) {
  let soma2 = 0, pico = 0;
  for (const ch of [som.L, som.R]) for (const x of ch) { soma2 += x * x; pico = Math.max(pico, Math.abs(x)); }
  const rms = Math.sqrt(soma2 / (som.L.length * 2)) || 1e-9;
  const g = Math.min(Math.pow(10, alvoDb / 20) / rms, Math.pow(10, picoDb / 20) / (pico || 1e-9));
  for (const ch of [som.L, som.R]) for (let k = 0; k < ch.length; k++) ch[k] *= g;
  return som;
}

// WAV 16 bits estéreo (puro: os testes comparam estes bytes)
function wav(som) {
  const n = som.L.length, b = Buffer.alloc(44 + n * 4);
  b.write('RIFF', 0); b.writeUInt32LE(36 + n * 4, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(2, 22);
  b.writeUInt32LE(SR, 24); b.writeUInt32LE(SR * 4, 28); b.writeUInt16LE(4, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 4, 40);
  for (let k = 0; k < n; k++) { b.writeInt16LE(Math.round(Math.max(-1, Math.min(1, som.L[k])) * 32767), 44 + k * 4); b.writeInt16LE(Math.round(Math.max(-1, Math.min(1, som.R[k])) * 32767), 46 + k * 4); }
  return b;
}

// Grava uma trilha em MP3 (o FFmpeg só converte). Devolve o caminho.
function gravar(r, destino, segundos) {
  const tmp = destino.replace(/\.mp3$/, '') + '.wav';
  fs.writeFileSync(tmp, wav(nivelar(renderizar(r, segundos))));
  try { execFileSync('ffmpeg', ['-y', '-v', 'error', '-i', tmp, '-c:a', 'libmp3lame', '-b:a', '128k', destino]); }
  finally { fs.rmSync(tmp, { force: true }); }
  return destino;
}

// Completa a biblioteca do canal até "quantas" trilhas e atualiza o catálogo (as antigas continuam)
function gerarBiblioteca(cfg) {
  const c = require('./comum'), t = require('./trilhas');
  const conf = Object.assign({ paleta: 'noticia', quantas: 10 }, cfg.trilhas || {});
  const canal = conf.canal || 'E Você?';
  const catalogo = t.lerCatalogo();
  for (let n = 1; n <= conf.quantas; n++) {
    const r = receita(canal, conf.paleta, n), arquivo = r.id + '.mp3';
    if (catalogo.some(x => x.arquivo === arquivo) && fs.existsSync(path.join(t.PASTA, arquivo))) continue;
    const ini = Date.now();
    gravar(r, path.join(t.PASTA, arquivo));
    c.log('trilha ' + arquivo + ' (' + r.bpm + ' bpm, ' + r.modo + ', ' + r.timbre + ', batida ' + r.batida + ') em ' + Math.round((Date.now() - ini) / 1000) + ' s');
    catalogo.push({ arquivo, id: r.id, titulo: `${r.timbre} · ${r.modo} · batida ${r.batida} (${r.bpm} bpm)`, autor: 'robo/compor.js (código próprio)',
      licenca: 'própria', fonte: 'composta por código, sem amostras de terceiros', receita: r, adicionada_em: new Date().toISOString() });
  }
  fs.writeFileSync(t.CATALOGO, JSON.stringify(catalogo, null, 2) + '\n');
  return catalogo;
}

module.exports = { PALETAS, receita, renderizar, nivelar, wav, gravar, gerarBiblioteca, compassos, semente };

if (require.main === module) {
  const c = require('./comum'), cfg = c.lerConfig();
  if (process.argv[2] === 'amostra') {   // node robo/compor.js amostra 3  → 15 s da trilha 3 em /tmp
    const conf = Object.assign({ paleta: 'noticia' }, cfg.trilhas || {}), n = Number(process.argv[3] || 1);
    const r = receita(conf.canal || 'E Você?', process.argv[4] || conf.paleta, n);
    console.log(gravar(r, path.join(require('os').tmpdir(), r.id + '-amostra.mp3'), 15), r);
  } else gerarBiblioteca(cfg);
}
