// 🖥️ VÍDEO DEITADO (16:9) dos DEBATES DA SEMANA (16/12/2026; veio do resumo da semana do VARzeiro)
// O robô já sabe fazer as partes em pé do formato balança (1080×1920, robo/balanca.js). Para o vídeo longo do YouTube, em vez
// de redesenhar todas as telas, a parte em pé entra do lado ESQUERDO da tela deitada (1920×1080) e o lado DIREITO vira um
// PAINEL: a marca, "Debates da semana", o debate da vez em letra grande e a lista dos debates (o que já passou fica apagado,
// o atual em amarelo). Cada debate tem várias partes (o fato, quem defende, quem critica, a pergunta), mas é UM capítulo:
// o painel troca a cada debate. Tudo feito aqui: HTML → PNG (Chrome) → FFmpeg.
// Também gera a CAPA (1280×720) e uma PRÉVIA leve para o Telegram (o bot só manda vídeo até 50 MB).
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');
const v = require('./visual');

const L = 1920, A = 1080;                       // tela deitada (Full HD)
const VIDEO_L = 608, VIDEO_X = 96;              // a cena em pé, reduzida para 608×1080, encostada à esquerda
// as cores do E Você? (robo/visual.js e robo/balanca.js): roxo da noite, amarelo da marca, azul e laranja dos dois lados
const COR = { noite: '#1E1035', noite2: '#33195A', amarelo: '#FFD166', branco: '#FFFFFF', cinza: '#CDBFE6', ladoA: '#3A86FF', ladoB: '#F77F00' };

const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, x => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[x]));
const semAsterisco = s => String(s || '').replace(/\*/g, '');

// ================================================================== regras puras (testáveis sem internet)

// 75.4 → "1:15" · 3725 → "1:02:05" (o formato que o YouTube entende como capítulo na descrição)
function tempo(seg) {
  const s = Math.max(0, Math.floor(seg)), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60;
  const dd = n => String(n).padStart(2, '0');
  return h ? h + ':' + dd(m) + ':' + dd(r) : m + ':' + dd(r);
}

// O capítulo de uma parte: o debate dela (cena.noticia; cada debate da semana é uma "notícia" do roteiro)
const chaveDoCapitulo = cena => (cena || {}).noticia;

// Capítulos a partir dos segmentos (legendas, com duração) e do roteiro (puro, testável).
// titulos: um por debate, na ordem em que aparecem (o título vem do campo "capitulo" da 1ª parte do debate).
// painel: um trecho por bloco (abertura, cada DEBATE com todas as suas partes, fechamento), com o início e o fim em segundos
//   e "cap" (o número do debate na lista de títulos, começando em 0).
// youtube: a lista da descrição. O YouTube só aceita capítulos com 10 s ou mais e o 1º em 0:00, então a abertura
// entra no 1º capítulo e o fechamento no último.
function capitulos(segs, roteiro) {
  const cenas = (roteiro && roteiro.cenas) || [];
  const chaves = [], titulos = [];
  const capDe = i => {
    const k = chaveDoCapitulo(cenas[i]);
    let j = chaves.indexOf(k);
    if (j < 0) {
      j = chaves.push(k) - 1;
      const cn = cenas[i] || {};
      titulos.push(semAsterisco(cn.capitulo || cn.pergunta_curta || cn.tela || 'Debate ' + (j + 1)).trim());
    }
    return j;
  };
  const painel = [];
  let t = 0;
  for (const s of segs || []) {
    const cap = s.tipo === 'cena' ? capDe(s.cena) : null;
    const ultimo = painel[painel.length - 1];
    if (ultimo && ultimo.tipo === s.tipo && ultimo.cap === cap) ultimo.fim += s.duracao;
    else painel.push({ tipo: s.tipo, cap, inicio: t, fim: t + s.duracao });
    t += s.duracao;
  }
  const youtube = [];
  for (const p of painel) {
    if (p.tipo !== 'cena') continue;
    const item = { inicio: youtube.length ? p.inicio : 0, titulo: titulos[p.cap] };
    const anterior = youtube[youtube.length - 1];
    // capítulo curto demais (menos de 10 s) se junta ao anterior
    if (anterior && p.inicio - anterior.inicio < 10) anterior.titulo += ' e ' + item.titulo;
    else youtube.push(item);
  }
  return { painel, youtube, titulos, total: t };
}

// Texto dos capítulos para a descrição do YouTube ("0:00 Palmeiras campeão") (puro, testável)
const textoCapitulos = lista => (lista || []).map(c => tempo(c.inicio) + ' ' + c.titulo).join('\n');

// Bitrate da prévia do Telegram para caber em ~44 MB (puro, testável): kbit/s de vídeo, entre 250 e 1500
function bitratePrevia(duracao) {
  const total = Math.floor(44 * 8192 / Math.max(1, duracao));   // kbit/s que cabem em 44 MB
  return Math.max(250, Math.min(1500, total - 110));             // menos o áudio (96k) e uma folga
}

// ================================================================== telas (HTML)

function cabeca(largura, altura) {
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><style>
@import url('https://fonts.googleapis.com/css2?family=Archivo:wght@500;700;800;900&display=block');
*{margin:0;padding:0;box-sizing:border-box}
html,body{width:${largura}px;height:${altura}px;overflow:hidden}
body{font-family:Archivo,'Liberation Sans',Arial,sans-serif;color:${COR.branco};position:relative;
  background:radial-gradient(circle at 78% 18%, rgba(255,209,102,.16) 0%, rgba(0,0,0,0) 55%), linear-gradient(160deg, ${COR.noite2} 0%, ${COR.noite} 55%, #071428 100%)}
.logo{position:absolute;display:flex;font-weight:900;line-height:1}
.logo b{background:${COR.amarelo};color:${COR.noite};padding:.18em .32em}
.logo span{color:#fff;padding:.18em .28em;border:.07em solid ${COR.amarelo};border-left:0}
.tag{position:absolute;font-weight:900;text-transform:uppercase;letter-spacing:2px;background:${COR.amarelo};color:${COR.noite};border-radius:10px}
.raios{position:absolute;width:2600px;height:2600px;opacity:.035;background:repeating-conic-gradient(#fff 0deg 6deg, transparent 6deg 18deg)}
.am{color:${COR.amarelo}}
</style></head><body>`;
}
// a marca do canal, igual à das partes em pé (robo/balanca.js): "E" no quadrado amarelo + "VOCÊ?" contornado
const logo = (x, y, tam) => `<div class="logo" style="left:${x}px;top:${y}px;font-size:${tam}px"><b>E</b><span>VOCÊ?</span></div>`;
// diminui a fonte até caber na caixa, depois de a fonte carregar (mesma ideia do robo/visual.js)
const AJUSTE = `<script>
const caber = () => document.querySelectorAll('[data-caber]').forEach(caixa => {
  const t = caixa.firstElementChild; let tam = parseFloat(getComputedStyle(t).fontSize);
  while ((t.scrollWidth > caixa.clientWidth || t.scrollHeight > caixa.clientHeight) && tam > 20) { tam -= 2; t.style.fontSize = tam + 'px'; }
});
const pronto = () => { caber(); document.body.dataset.pronto = '1'; };
window.addEventListener('load', () => {
  const espera = Promise.all(['900 80px Archivo', '800 40px Archivo', '600 30px Archivo'].map(f => document.fonts.load(f).catch(() => null)));
  Promise.race([espera.then(() => document.fonts.ready), new Promise(r => setTimeout(r, 8000))]).then(pronto, pronto);
});
</script></body></html>`;

// Painel de um trecho. dados: { semana: "14 a 20/12", titulos: [...], atual: índice do debate (-1 abertura, -2 fim) }
function htmlPainel(dados) {
  const titulos = dados.titulos || [];
  const atual = dados.atual;
  const X = VIDEO_X + VIDEO_L + 96;           // começo do painel (800 px)
  let h = cabeca(L, A);
  // moldura atrás da cena em pé (a cena entra por cima, no FFmpeg)
  h += `<div class="raios" style="left:${X + 500 - 1300}px;top:${A / 2 - 1300}px"></div>`;
  // moldura nas cores dos dois lados (azul = quem defende, laranja = quem critica): nenhum é o "certo"
  h += `<div style="position:absolute;left:${VIDEO_X - 10}px;top:0;width:${VIDEO_L + 20}px;height:${A}px;background:rgba(0,0,0,.35);border-left:6px solid ${COR.ladoA};border-right:6px solid ${COR.ladoB}"></div>`;
  h += logo(X, 64, 46);
  h += `<div class="tag" style="left:${X + 300}px;top:70px;font-size:30px;padding:8px 18px">Debates da semana</div>`;
  h += `<div style="position:absolute;left:${X}px;top:146px;font-size:30px;font-weight:600;color:${COR.cinza}">${esc(dados.semana || '')}</div>`;
  let rotulo, grande;
  if (atual === -1) { rotulo = titulos.length + ' temas que dividiram o Brasil'; grande = 'Os dois lados de cada *debate*'; }
  else if (atual === -2) { rotulo = 'Agora é com você'; grande = 'Qual debate mexeu com *você*?'; }
  else { rotulo = 'Debate ' + (atual + 1) + ' de ' + titulos.length; grande = titulos[atual] || ''; }
  h += `<div style="position:absolute;left:${X}px;top:232px;font-size:30px;font-weight:800;text-transform:uppercase;letter-spacing:2px;color:${COR.amarelo}">${esc(rotulo)}</div>`;
  const grandeHtml = esc(grande).replace(/\*([^*]+)\*/g, '<span class="am">$1</span>');
  h += `<div data-caber style="position:absolute;left:${X}px;right:80px;top:282px;height:220px;display:flex;align-items:center">` +
    `<div style="font-size:76px;font-weight:900;line-height:1.04;letter-spacing:-1px">${grandeHtml}</div></div>`;
  // lista de capítulos (até 12 linhas; com mais, mostra os vizinhos do atual)
  const max = 12;
  let ini = 0;
  if (titulos.length > max && atual >= 0) ini = Math.max(0, Math.min(titulos.length - max, atual - Math.floor(max / 2)));
  const linhas = titulos.slice(ini, ini + max);
  const altLinha = Math.min(46, Math.floor(450 / Math.max(1, linhas.length)) - 6);
  h += `<div style="position:absolute;left:${X}px;right:80px;top:520px;height:460px;display:flex;flex-direction:column;gap:6px;overflow:hidden">`;
  linhas.forEach((t, j) => {
    const i = ini + j;
    const estado = atual === -2 || (atual >= 0 && i < atual) ? 'feito' : i === atual ? 'agora' : '';
    const cor = estado === 'agora' ? COR.noite : estado === 'feito' ? 'rgba(255,255,255,.38)' : COR.cinza;
    const fundo = estado === 'agora' ? `background:${COR.amarelo};` : 'background:rgba(255,255,255,.06);';
    h += `<div style="${fundo}border-radius:10px;height:${altLinha}px;display:flex;align-items:center;gap:16px;padding:0 18px;` +
      `font-size:${Math.round(altLinha * 0.56)}px;font-weight:800;color:${cor};white-space:nowrap;overflow:hidden;text-overflow:ellipsis">` +
      `<span style="min-width:40px">${i + 1}</span>${esc(t)}</div>`;
  });
  h += '</div>';
  h += `<div style="position:absolute;left:${X}px;right:80px;bottom:30px;font-size:22px;font-weight:600;color:rgba(255,255,255,.55);white-space:nowrap;overflow:hidden">` +
    'Dados checados em 2 fontes · o canal não toma lado · narração por IA</div>';
  return h + AJUSTE;
}

// Capa do YouTube (1280×720): sem foto (o formato balança não usa imagem): a marca, "DEBATES DA SEMANA", o texto da capa
// em letra grande, SIM e NÃO nas cores dos dois lados e o período
function htmlCapa(dados) {
  const W = 1280, H = 720;
  let h = cabeca(W, H);
  h += `<div class="raios" style="left:${W - 330 - 1300}px;top:${H / 2 - 1300}px;opacity:.06"></div>`;
  h += logo(60, 48, 54);
  h += `<div class="tag" style="left:60px;top:150px;font-size:40px;padding:10px 22px">Debates da semana</div>`;
  const texto = esc(semAsterisco(dados.texto || '')).replace(/\b(\d+(?:\s?x\s?\d+)?)\b/g, '<span class="am">$1</span>');
  h += `<div data-caber style="position:absolute;left:60px;width:780px;top:240px;height:330px;display:flex;align-items:center">` +
    `<div style="font-size:100px;font-weight:900;line-height:1;letter-spacing:-2px;text-transform:uppercase;text-shadow:0 8px 30px rgba(0,0,0,.6)">${texto}</div></div>`;
  const botao = (rot, cor, top) => `<div style="position:absolute;right:70px;top:${top}px;width:300px;padding:22px 0;border-radius:80px;text-align:center;` +
    `font-size:76px;font-weight:900;background:${cor};box-shadow:0 18px 40px rgba(0,0,0,.45), inset 0 -8px 0 rgba(0,0,0,.18)">${rot}</div>`;
  h += botao('SIM', COR.ladoA, 200) + botao('NÃO', COR.ladoB, 380);
  h += `<div style="position:absolute;left:60px;bottom:52px;font-size:38px;font-weight:800;color:${COR.cinza}">${esc(dados.semana || '')}</div>`;
  return h + AJUSTE;
}

// ================================================================== render (Chrome) e montagem (FFmpeg)

async function fotografar(telas, largura, altura) {
  const nav = await v.abrirNavegador();
  try {
    const pag = await nav.newPage({ viewport: { width: largura, height: altura } });
    const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'semana-html-'));
    for (const [i, t] of telas.entries()) {
      const html = path.join(pasta, 'tela' + i + '.html');
      fs.writeFileSync(html, t.html);
      await pag.goto('file://' + html);
      await pag.waitForFunction(() => document.body.dataset.pronto === '1', null, { timeout: 20000 });
      await pag.screenshot({ path: t.destino, type: t.destino.endsWith('.jpg') ? 'jpeg' : 'png', quality: t.destino.endsWith('.jpg') ? 90 : undefined });
    }
  } finally { await nav.close(); }
  return telas.map(t => t.destino);
}

const ff = (args, rotulo) => {
  try { return execFileSync('ffmpeg', ['-y', '-v', 'error'].concat(args), { encoding: 'utf8', maxBuffer: 1e8 }); }
  catch (e) { throw new Error('FFmpeg (' + rotulo + '): ' + String(e.stderr || e.message).slice(0, 400)); }
};

// vertical: MP4 em pé, já com som (saída de producao.produzir) · caps: capitulos() (traz os títulos dos debates)
// Devolve o caminho do MP4 deitado (1920×1080).
async function montar({ vertical, caps, semana, pasta, destino }) {
  const titulos = caps.titulos;
  const paineis = caps.painel.map((p, i) => ({ p, destino: path.join(pasta, 'painel' + String(i).padStart(2, '0') + '.png'),
    html: htmlPainel({ semana, titulos, atual: p.tipo === 'gancho' ? -1 : p.tipo === 'fechamento' ? -2 : p.cap }) }));
  await fotografar(paineis, L, A);
  // lista do FFmpeg: cada painel fica na tela pelo tempo do trecho dele (o último ganha folga; o vídeo manda no fim)
  const linhas = [];
  paineis.forEach((x, i) => {
    const dur = (x.p.fim - x.p.inicio) + (i === paineis.length - 1 ? 2 : 0);
    linhas.push("file '" + x.destino.replace(/'/g, "'\\''") + "'", 'duration ' + dur.toFixed(3));
  });
  linhas.push("file '" + paineis[paineis.length - 1].destino.replace(/'/g, "'\\''") + "'");
  const lista = path.join(pasta, 'paineis.txt');
  fs.writeFileSync(lista, linhas.join('\n') + '\n');
  ff(['-f', 'concat', '-safe', '0', '-i', lista, '-i', vertical, '-filter_complex',
    // 21/12/2026: o fps vem DEPOIS do scale. Antes, cada painel parado virava milhares de imagens separadas na memória
    // (mais de 11 GB) e a máquina do GitHub caía no meio; assim são repetições da mesma imagem (0,7 GB no teste).
    '[0:v]scale=' + L + ':' + A + ',format=yuv420p,setsar=1,fps=30[fundo];' +
    '[1:v]scale=' + VIDEO_L + ':' + A + ':flags=lanczos,setsar=1[cena];' +
    '[fundo][cena]overlay=' + VIDEO_X + ':0:shortest=1[saida]',
    '-map', '[saida]', '-map', '1:a', '-c:v', 'libx264', '-preset', 'medium', '-crf', '22', '-pix_fmt', 'yuv420p',
    '-profile:v', 'high', '-r', '30', '-c:a', 'copy', '-movflags', '+faststart', destino], 'vídeo deitado');
  return destino;
}

// Prévia leve para o Telegram (960×540, cabe em ~44 MB)
function previa(arquivo, duracao, destino) {
  const kbps = bitratePrevia(duracao);
  ff(['-i', arquivo, '-vf', 'scale=960:540', '-c:v', 'libx264', '-preset', 'veryfast', '-b:v', kbps + 'k', '-maxrate', Math.round(kbps * 1.3) + 'k',
    '-bufsize', (kbps * 2) + 'k', '-c:a', 'aac', '-b:a', '96k', '-movflags', '+faststart', destino], 'prévia');
  return destino;
}

async function capa({ texto, semana, destino }) {
  await fotografar([{ html: htmlCapa({ texto, semana }), destino }], 1280, 720);
  return destino;
}

module.exports = { L, A, VIDEO_L, VIDEO_X, COR, tempo, chaveDoCapitulo, capitulos, textoCapitulos, bitratePrevia, htmlPainel, htmlCapa, montar, previa, capa };
