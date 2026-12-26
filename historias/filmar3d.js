// 🎥 Filma as cenas 3D das histórias no Chrome do servidor, quadro a quadro.
// Uso: node historias/filmar3d.js pedido.json pasta
// pedido.json (escrito pelo historias/render.py): { cenas: [{ id, estilo, cenario, plano, gente, dur, fps, boca: [0 a 1, por quadro] }] }
// Deixa na pasta <id>-0000.jpg, <id>-0001.jpg… Qualquer erro = sai com código 1, e o render.py desenha em 2D como sempre.
const fs = require('fs');
const path = require('path');
const url = a => 'file://' + a.split(path.sep).map(encodeURIComponent).join('/');

async function filmar(pedido, pasta) {
  const three = path.dirname(path.dirname(require.resolve('three'))), html = path.join(pasta, 'cena3d.html');
  fs.mkdirSync(pasta, { recursive: true });
  fs.writeFileSync(html, '<!doctype html><meta charset="utf-8"><body style="margin:0"><canvas id="c" width="720" height="1280"></canvas>' +
    '<script type="importmap">{"imports":{"three":"' + url(three + '/build/three.module.js') + '","three/addons/":"' + url(three + '/examples/jsm') + '/"}}</script>' +
    '<script src="' + url(path.join(__dirname, '..', 'robo', 'encena', 'bonecos.js')) + '"></script><script type="module" src="' + url(path.join(__dirname, 'cena3d.js')) + '"></script>');
  const nav = await require('../robo/visual').abrirNavegador(['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']);
  const fila = pedido.cenas.slice(); let total = 0;
  // duas cenas por vez: o servidor tem mais de um processador
  async function trabalhar() {
    for (let c; (c = fila.shift());) {
      const pag = await nav.newPage(), erros = []; pag.on('pageerror', e => erros.push(e.message));   // página nova por cena: a memória do 3D é devolvida
      await pag.goto(url(html));
      for (let v = 0; !(await pag.evaluate(() => !!window.PRONTO)); v++) { if (erros.length || v > 120) throw new Error('a cena 3D não abriu: ' + (erros[0] || 'demorou demais')); await new Promise(r => setTimeout(r, 250)); }
      await pag.evaluate(x => { window.MONTA(x); }, c);
      for (const [i, boca] of c.boca.entries()) {
        const dados = await pag.evaluate(([t, b]) => window.FOTO(t, b), [i / c.fps, boca]);
        fs.writeFileSync(path.join(pasta, c.id + '-' + String(i).padStart(4, '0') + '.jpg'), Buffer.from(dados.split(',')[1], 'base64')); total++;
      }
      if (erros.length) throw new Error('erro na cena ' + c.id + ': ' + erros[0]);
      await pag.close().catch(() => {});
    }
  }
  try { await Promise.all([trabalhar(), trabalhar()]); } finally { await nav.close().catch(() => {}); fs.rmSync(html, { force: true }); }
  return total;
}

module.exports = { filmar };
if (require.main === module) {
  const t0 = Date.now();
  filmar(JSON.parse(fs.readFileSync(process.argv[2], 'utf8')), path.resolve(process.argv[3]))
    .then(n => console.log('cenas 3D: ' + n + ' quadros em ' + Math.round((Date.now() - t0) / 1000) + ' s'))
    .catch(e => { console.error(e.message); process.exit(1); });
}
