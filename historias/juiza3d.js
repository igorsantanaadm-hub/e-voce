// ⚖️ "Teste da regra" (31/12/2026, aprovado pelo Igor): o desenho 3D do formato da BALANÇA-JUÍZA.
// Dois bonecos discutem na rua, a balança cai do céu com a lei, cada regra vira um TESTE com objeto e ação, e tudo volta ao começo.
// Roda dentro do Chrome. Quem chama é o robo/juiza.js, que já decidiu textos e tempos. Tudo é conta do instante t.
// Objeto novo = uma função em OBJ e o nome em robo/juiza.js → OBJETOS. Ação nova = um caso em ACOES e o nome em ACOES de lá.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const L = 1080, A = 1920, LAB = 40, PASSO = 9;   // o lugar dos testes fica longe da rua; um teste a cada 9 passos
const lim = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x)), suave = x => { x = lim(x); return x * x * (3 - 2 * x); }, mix = (a, b, k) => a + (b - a) * k;
const ent = (t, t0, d = .4) => suave((t - t0) / d);
const mola = (t, t0, d = .55) => { const x = (t - t0) / d; return x <= 0 ? 0 : x >= 1 ? 1 : 1 - Math.pow(2, -9 * x) * Math.cos(x * 9); };   // entra com um pulinho
const quica = x => Math.abs(Math.sin(x * 9)) * Math.exp(-x * 5);
const COR = { coral: '#FF6B4A', amar: '#FFD166', roxo: '#33195A', creme: '#fff6e4' }, VER = { pode: '#2f9e6b', nao_pode: '#d63d35', depende: '#e07b16' };
let R, cena, cam, sol, P, F, cenas = [];

// ------------------------------------------------------------------ peças
const guardadas = {};
const M = (c, o) => o ? new THREE.MeshLambertMaterial(Object.assign({ color: c }, o)) : guardadas[c] || (guardadas[c] = new THREE.MeshLambertMaterial({ color: c }));
const mt = c => typeof c === 'string' ? M(c) : c;
const add = (g, geo, c, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(geo, mt(c)); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; g.add(o); return o; };
const bloco = (g, w, h, d, c, x, y, z, r = .05) => add(g, new RoundedBoxGeometry(w, h, d, 3, Math.min(r, w / 2.01, h / 2.01, d / 2.01)), c, x, y, z);
const bola = (g, r, c, x, y, z) => add(g, new THREE.SphereGeometry(r, 22, 16), c, x, y, z);
const cano = (g, r, h, c, x, y, z, r2) => add(g, new THREE.CylinderGeometry(r2 ?? r, r, h, 22), c, x, y, z);
const caps = (g, r, h, c, x, y, z) => add(g, new THREE.CapsuleGeometry(r, h, 6, 16), c, x, y, z);
const deitado = o => { o.rotation.x = Math.PI / 2; return o; };
const G = (pai, x = 0, y = 0, z = 0) => { const g = new THREE.Group(); g.position.set(x, y, z); pai.add(g); return g; };
const tubo = (g, pts, r, c) => add(g, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p))), 22, r, 8), c);
const poe = (g, m) => { m.castShadow = m.receiveShadow = true; g.add(m); return m; };
function peca(pts, d, cor, chanfro = .1) { const s = new THREE.Shape(); s.moveTo(...pts[0]); s.splineThru(pts.slice(1).concat([pts[0]]).map(p => new THREE.Vector2(...p))); const geo = new THREE.ExtrudeGeometry(s, { depth: d - 2 * chanfro, bevelEnabled: true, bevelThickness: chanfro, bevelSize: chanfro * .7, bevelSegments: 4, curveSegments: 24 }); geo.translate(0, 0, -d / 2 + chanfro); return new THREE.Mesh(geo, mt(cor)); }
function letreiro(g, w, h, linhas, fundo, cor, x, y, z) {   // texto que nunca corta: a letra diminui até caber
  const c = document.createElement('canvas'), k = 200; c.width = w * k; c.height = h * k; const q = c.getContext('2d'); if (fundo) { q.fillStyle = fundo; q.fillRect(0, 0, c.width, c.height); } q.fillStyle = cor; q.textAlign = 'center'; q.textBaseline = 'middle';
  let tam = c.height / linhas.length * .82; const fonte = () => { q.font = `900 ${tam}px Archivo`; }; fonte(); while (tam > 8 && Math.max(...linhas.map(l => q.measureText(l).width)) > c.width * .92) { tam *= .95; fonte(); }
  const passo = Math.min(c.height / linhas.length, tam * 1.18); linhas.forEach((l, i) => q.fillText(l, c.width / 2, c.height / 2 + (i - (linhas.length - 1) / 2) * passo + tam * .06));
  const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = 4; const p = add(g, new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tx, transparent: !fundo }), x, y, z); p.castShadow = p.receiveShadow = false; return p;
}
const cartaz = (g, w, h, linhas, fundo, cor, x, y, z, borda) => { bloco(g, w + .16, h + .16, .12, borda, x, y, z, .05); return letreiro(g, w, h, linhas, fundo, cor, x, y, z + .068); };
// texto em 1 ou 2 linhas, partido no lugar mais equilibrado
function linhasDe(txt, max = 13) { const s = String(txt).toUpperCase(), p = s.split(' '); if (s.length <= max || p.length < 2) return [s]; let m = null; for (let i = 1; i < p.length; i++) { const a = p.slice(0, i).join(' '), b = p.slice(i).join(' '), d = Math.max(a.length, b.length) + (/\$$/.test(a) ? 50 : 0) - (/:$/.test(a) ? 6 : 0); if (!m || d < m.d) m = { d, l: [a, b] }; } return m.l; }
function selo(pai, txt, cor, x, y, z, w = 3.6, h = 1, max) { const g = G(pai, x, y, z), l = Array.isArray(txt) ? txt : linhasDe(txt, max); cartaz(g, w, l.length > 1 ? h * 1.3 : h, l, cor, '#fff', 0, 0, 0, '#fff'); g.visible = false; return g; }
const mostra = (g, t, t0, t1 = 1e9, rot = 0) => { g.visible = t >= t0 && t < t1; if (g.visible) { g.scale.setScalar(Math.max(.001, mola(t, t0) * (1 - ent(t, t1 - .15, .15)))); g.rotation.z = rot; } };

// ------------------------------------------------------------------ objetos dos testes (de pé em y = 0, uns 2 de altura)
function chinelo(g, dx = 0, cima = '#ffffff') { const s = G(g, dx, 0, 0), f = (y, c) => poe(s, peca([[-.55, y - .05], [-.55, y + .05], [.4, y + .05], [1.46, y + .05], [1.46, y - .05], [.4, y - .05]], .95, c, .05)); f(-.02, cima); f(-.12, '#2aa7a0'); [-1, 1].forEach(k => tubo(s, [[1.02, .02, 0], [.95, .26, k * .12], [.6, .36, k * .36], [.25, .03, k * .45]], .06, '#2aa7a0')); return s; }
function carro(g, cor = '#3f8fd6', prancha) {   // genérico, sem marca
  bloco(g, 4.3, .85, 1.9, cor, 0, .85, 0, .3); bloco(g, 2.4, .85, 1.65, cor, -.15, 1.55, 0, .3); [-.72, .42].forEach(x => bloco(g, 1.02, .55, 1.7, '#22314a', x, 1.58, 0, .12));
  [-1.35, 1.35].forEach(k => [-1, 1].forEach(s => { deitado(cano(g, .46, .3, '#1f2128', k, .46, s * .85)); deitado(cano(g, .22, .32, '#d5dae2', k, .46, s * .86)); })); bola(g, .17, '#fff3c4', 2.08, .95, .6); bloco(g, .3, .08, .06, '#dfe6ee', -.1, 1.05, .96, .03);
  if (prancha) { const p = add(g, new THREE.SphereGeometry(1, 28, 14), COR.amar, -.1, 2.12, .1); p.scale.set(2.1, .09, .42); }
}
const nota = (g, x, y, z, r = 0) => { const n = G(g, x, y, z); n.rotation.z = r; bloco(n, 1.9, .95, .05, '#7cc48a', 0, 0, 0, .03); bola(n, .28, '#e9f7ec', 0, 0, .03).scale.z = .1; letreiro(n, .5, .5, ['$'], null, '#3d8a50', 0, 0, .07); return n; };
const papel = (g, w, h, y, titulo, linhas, z = 0) => { bloco(g, w, h, .07, '#fffdf6', 0, y, z, .03); letreiro(g, w * .86, .34, [titulo], null, COR.roxo, 0, y + h / 2 - .32, z + .045); for (let i = 0; i < linhas; i++) bloco(g, w * (.72 - (i % 2) * .18), .07, .02, '#b9b4c6', -w * .07, y + h / 2 - .72 - i * .27, z + .04, .01); };
const OBJ = {
  carro(g) { g = G(g); g.scale.setScalar(.92); carro(g, '#e2574c'); },
  bicicleta(g) { [-.85, .85].forEach(x => { add(g, new THREE.TorusGeometry(.6, .08, 10, 32), '#22252e', x, .65, 0); cano(g, .1, .2, '#c3cbd6', x, .65, 0).rotation.x = Math.PI / 2; }); const c = '#e2574c'; [[[-.85, .65], [-.3, 1.45]], [[-.3, 1.45], [.55, 1.45]], [[.55, 1.45], [0, .6]], [[0, .6], [-.85, .65]], [[-.3, 1.45], [0, .6]], [[.55, 1.75], [.85, .65]]].forEach(([a, b]) => tubo(g, [[...a, 0], [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 0], [...b, 0]], .055, c)); bloco(g, .5, .12, .28, '#22252e', -.35, 1.6, 0, .05); tubo(g, [[.55, 1.75, -.4], [.6, 1.85, 0], [.55, 1.75, .4]], .05, '#22252e'); },
  celular(g) { bloco(g, 1.25, 2.4, .18, '#20232c', 0, 1.2, 0, .1); bloco(g, 1.08, 2.15, .02, '#e8f0f6', 0, 1.2, .1, .01); bloco(g, 1.08, .32, .02, '#3b74c6', 0, 2.1, .115, .01); [[-.12, 1.65, .7, '#ffffff'], [.12, 1.25, .75, '#8fd3a0'], [-.1, .85, .72, '#ffffff'], [.14, .45, .7, '#8fd3a0']].forEach(([x, y, w, c]) => bloco(g, w, .26, .03, c, x, y, .12, .08)); },
  dinheiro(g) { for (let i = 0; i < 4; i++) nota(g, -.15 + i * .1, .5 + i * .38, -.12 * i + .2, .12 - i * .08); },
  cartao(g) { const c = G(g, 0, 1.1, 0); c.rotation.z = .12; bloco(c, 2.3, 1.45, .08, '#4a78c8', 0, 0, 0, .1); bloco(c, .42, .32, .04, COR.amar, -.7, .15, .05, .04); bloco(c, 2.3, .2, .02, '#22314a', 0, .48, .045, .01); [0, 1, 2, 3].forEach(i => bloco(c, .36, .1, .03, '#dfe8f8', -.72 + i * .47, -.3, .05, .02)); },
  conta(g) { papel(g, 1.75, 2.5, 1.25, 'CONTA', 5); letreiro(g, 1.3, .4, ['TOTAL  $$'], null, '#d63d35', 0, .3, .05); },
  contrato(g) { papel(g, 1.9, 2.5, 1.25, 'CONTRATO', 5); tubo(g, [[.1, .35, .06], [.3, .5, .06], [.45, .28, .06], [.7, .42, .06]], .025, '#3b74c6'); },
  sacola(g) { bloco(g, 1.6, 1.7, .8, COR.coral, 0, .85, 0, .06); [-.41, .41].forEach(z => tubo(g, [[-.4, 1.65, z], [-.32, 2.2, z], [.32, 2.2, z], [.4, 1.65, z]], .045, COR.roxo)); bola(g, .3, COR.amar, 0, .9, .4).scale.z = .1; },
  carrinho(g) { const c = '#8b95a7'; for (let i = 0; i < 5; i++) { bloco(g, 1.7, .05, .04, c, .1, .85 + i * .22, .5, .02); bloco(g, 1.7, .05, .04, c, .1, .85 + i * .22, -.5, .02); } for (let i = 0; i < 6; i++) [-.5, .5].forEach(z => bloco(g, .05, .95, .04, c, -.72 + i * .33, 1.28, z, .02)); bloco(g, 1.7, .05, 1, c, .1, .82, 0, .02); tubo(g, [[-.75, .3, 0], [-.8, 1, 0], [-1.1, 1.95, 0]], .05, c); caps(g, .07, 1, '#d63d35', -1.12, 1.98, 0).rotation.x = Math.PI / 2; [-.6, .75].forEach(x => [-.4, .4].forEach(z => deitado(cano(g, .16, .1, '#22252e', x, .16, z)))); bloco(g, 1.5, .1, .8, c, .05, .35, 0, .03); bloco(g, .5, .8, .4, '#f2b134', -.3, 1.3, 0); bloco(g, .45, 1, .4, '#4f9d5f', .35, 1.4, 0); },
  caixa_som(g) { bloco(g, 1.4, 2.3, 1, '#2b2f3a', 0, 1.15, 0, .1); [[.75, .48], [1.72, .3]].forEach(([y, r]) => { deitado(cano(g, r, .1, '#596274', 0, y, .5)); deitado(cano(g, r * .45, .14, COR.amar, 0, y, .52)); }); },
  cachorro(g) { const c = '#c98a4b', e = '#8a5a2f'; caps(g, .42, .9, c, -.1, .95, 0).rotation.z = Math.PI / 2; [-.55, .4].forEach(x => [-.22, .22].forEach(z => caps(g, .11, .4, c, x, .32, z))); bola(g, .5, c, .85, 1.65, 0); caps(g, .2, .22, '#f0d2a8', 1.25, 1.52, 0).rotation.z = Math.PI / 2; bola(g, .1, '#1c1512', 1.52, 1.6, 0); [-.36, .36].forEach(z => { const o = caps(g, .13, .35, e, .7, 1.75, z * 1.25); o.rotation.x = z; }); [-.2, .2].forEach(z => bola(g, .07, '#1c1512', 1.2, 1.85, z)); tubo(g, [[-.9, 1.15, 0], [-1.2, 1.5, 0], [-1.15, 1.85, 0]], .08, c); deitado(add(g, new THREE.TorusGeometry(.36, .06, 8, 24), '#d63d35', .62, 1.3, 0)).rotation.y = .9; },
  relogio(g) { deitado(cano(g, 1.05, .22, COR.roxo, 0, 1.2, 0)); deitado(cano(g, .9, .24, '#ffffff', 0, 1.2, .01)); for (let i = 0; i < 12; i++) bola(g, .05, COR.roxo, Math.sin(i * .5236) * .74, 1.2 + Math.cos(i * .5236) * .74, .14); const h = G(g, 0, 1.2, .17), m = G(g, 0, 1.2, .19); bloco(h, .1, .48, .04, '#22252e', 0, .22, 0, .03); bloco(m, .07, .7, .04, COR.coral, 0, .33, 0, .03); g.userData.anda = t => { m.rotation.z = -t * 2.2; h.rotation.z = -1 - t * .18; }; [-.6, .6].forEach(x => cano(g, .08, .35, COR.roxo, x, .16, 0)); },
  porta(g) { bloco(g, 1.7, 2.9, .2, '#5b3d2a', 0, 1.45, -.05); bloco(g, 1.4, 2.7, .16, '#c9763c', 0, 1.4, .06); [.75, 1.95].forEach(y => bloco(g, 1, .85, .06, '#b0622d', 0, y, .14, .04)); bola(g, .1, COR.amar, .52, 1.35, .22); },
  cadeira(g) { const c = '#b9793f'; bloco(g, 1.3, .16, 1.2, c, 0, 1, 0); [-.52, .52].forEach(x => [-.48, .48].forEach(z => bloco(g, .14, 1, .14, c, x, .5, z, .03))); [-.52, .52].forEach(x => bloco(g, .14, 1.4, .14, c, x, 1.7, -.52, .03)); [1.5, 1.85, 2.2].forEach(y => bloco(g, 1.1, .2, .1, COR.coral, 0, y, -.52, .04)); },
  lixeira(g) { cano(g, .62, 1.6, '#4f9d5f', 0, .85, 0, .78); cano(g, .86, .14, '#3f8350', 0, 1.72, 0); caps(g, .07, .3, '#3f8350', 0, 1.88, 0).rotation.z = Math.PI / 2; [-.4, 0, .4].forEach(x => bloco(g, .06, 1.2, .04, '#3f8350', x, .9, .7 - Math.abs(x) * .3, .02)); },
  copo(g) { cano(g, .5, 1.7, M('#cfeaf5', { transparent: true, opacity: .55 }), 0, .9, 0, .65); cano(g, .47, 1.1, '#f2a33a', 0, .65, 0, .57); tubo(g, [[.1, .3, 0], [.25, 1.5, 0], [.55, 2.3, 0]], .05, COR.coral); [[-.15, 1.1], [.2, .95]].forEach(([x, y]) => bloco(g, .3, .3, .3, '#e6f6fb', x, y, .15, .05)); },
  prato(g) { cano(g, .7, .12, '#ffffff', 0, .12, 0, 1.15); bola(g, .5, '#fdf8ea', -.35, .35, 0).scale.y = .55; bola(g, .45, '#6b3a22', .4, .32, .1).scale.y = .5; bola(g, .3, '#4f9d5f', .15, .35, -.45); bloco(g, .85, .16, .45, '#b5652f', 0, .36, .55, .07); for (let i = 0; i < 3; i++) { const v = tubo(g, [[-.3 + i * .3, .8, 0], [-.2 + i * .3, 1.1, 0], [-.35 + i * .3, 1.4, 0], [-.25 + i * .3, 1.7, 0]], .035, '#ffffff'); v.castShadow = false; } },
  presente(g) { bloco(g, 1.7, 1.4, 1.5, '#d1453b', 0, .7, 0, .06); bloco(g, 1.85, .35, 1.65, '#e2574c', 0, 1.5, 0, .06); bloco(g, .3, 1.72, 1.7, COR.amar, 0, .86, 0, .02); [-1, 1].forEach(s => { const l = add(g, new THREE.TorusGeometry(.28, .1, 10, 22), COR.amar, s * .3, 1.95, 0); l.rotation.z = s * .5; }); },
  caixa(g) { bloco(g, 1.9, 1.5, 1.5, '#c99a62', 0, .75, 0, .05); bloco(g, .35, 1.52, 1.52, '#e6cfa0', 0, .75, 0, .02); bloco(g, .6, .4, .03, '#ffffff', .55, .55, .76, .02); },
  roupa(g) { bloco(g, 1.3, 1.6, .3, '#4a86c8', 0, .95, 0, .1); [-1, 1].forEach(s => { const m = bloco(g, .5, .85, .28, '#4a86c8', s * .8, 1.45, 0, .1); m.rotation.z = s * .55; }); bola(g, .28, '#2f5f98', 0, 1.75, .05).scale.set(1, .5, .7); bloco(g, .3, .42, .04, '#ffffff', .72, .75, .2, .02); },
  mala(g) { bloco(g, 1.6, 2, .75, '#7a5fb0', 0, 1.15, 0, .15); [.65, 1.15, 1.65].forEach(y => bloco(g, 1.62, .07, .78, '#5f4892', 0, y, 0, .02)); tubo(g, [[-.35, 2.1, 0], [-.35, 2.65, 0], [.35, 2.65, 0], [.35, 2.1, 0]], .05, '#2b2f3a'); [-.55, .55].forEach(x => deitado(cano(g, .13, .5, '#22252e', x, .13, 0))); },
  chave(g) { add(g, new THREE.TorusGeometry(.5, .16, 12, 28), COR.amar, 0, 1.75, 0); bloco(g, .24, 1.35, .18, COR.amar, 0, .72, 0, .04); [.2, .5].forEach(y => bloco(g, .4, .18, .18, COR.amar, .25, y, 0, .03)); },
  buzina(g) { const c = G(g, 0, 1.2, 0); c.rotation.z = .15; const b = cano(c, .75, 1.3, COR.amar, .55, 0, 0, .2); b.rotation.z = Math.PI / 2; bola(c, .48, '#22252e', -.55, 0, 0); cano(c, .77, .1, '#e0a52a', 1.2, 0, 0).rotation.z = Math.PI / 2; cano(g, .1, .9, '#8b95a7', -.1, .45, 0); },
  braco(g) { bloco(g, 2.6, 1.1, .3, '#3f8fd6', 0, .55, 0, .08); bloco(g, .5, .1, .08, '#dfe6ee', -.8, .85, .18, .03); [-1.2, 1.2].forEach(x => bloco(g, .18, 1.5, .28, '#3f8fd6', x, 1.8, 0, .05)); bloco(g, 2.6, .2, .3, '#3f8fd6', 0, 2.55, 0, .06); bloco(g, 2.2, 1.4, .04, '#cfeaf5', 0, 1.8, -.15, .02); // motorista na janela, manga, antebraço deitado na porta e mão aberta
    const p = '#f2b98f'; bola(g, .44, p, -.62, 1.98, .05); bola(g, .46, '#3a2418', -.66, 2.12, -.02).scale.set(1, .8, 1); [-.12, .14].forEach(d => bola(g, .05, '#1c1512', -.5 + d, 2, .46)); caps(g, .25, .35, COR.coral, -.45, 1.28, .4).rotation.z = 1.57; caps(g, .15, .75, p, .3, 1.24, .45).rotation.z = 1.57;
    bloco(g, .36, .42, .16, p, .98, 1.26, .47, .08); [0, 1, 2, 3].forEach(i => { caps(g, .05, .24, p, 1.28, 1.42 - i * .11, .47).rotation.z = 1.57 + (1.5 - i) * .12; }); caps(g, .055, .18, p, .96, 1.56, .47).rotation.z = -.35; },
};
const PES = { chinelo: 1, salto: 1, pe_descalco: 1, sandalia: 1 };
OBJ.chinelo = g => chinelo(G(g, 0, .2, 0), -.45);
OBJ.sandalia = g => { const s = G(g, -.45, .75, 0); sandalia(s); };
OBJ.salto = g => { const s = G(g, -.5, 1.4, 0); salto(s); };
const NA_MAO = { chinelo: .5, sandalia: .45, celular: .42, dinheiro: .42, cartao: .42, conta: .42, contrato: .42, sacola: .45, copo: .4, presente: .42, chave: .42, buzina: .42, roupa: .45, prato: .45, caixa: .42 };

// ------------------------------------------------------------------ pé gigante e pedal (ação "pisa")
function sandalia(s) { poe(s, peca([[-.52, -.66], [-.5, -.58], [.4, -.58], [1.4, -.58], [1.42, -.7], [.4, -.72], [-.4, -.74]], .92, '#8a4f2c', .05)); [[.72, -.33, .44], [.42, -.2, .46]].forEach(([x, y, r]) => { const b = add(s, new THREE.TorusGeometry(r, .075, 10, 30), '#b86b38', x, y - .08, 0); b.rotation.y = Math.PI / 2; b.scale.y = .8; }); tubo(s, [[.3, .02, .42], [-.2, 0, .42], [-.52, -.12, .15], [-.52, -.12, -.15], [-.2, 0, -.42], [.3, .02, -.42]], .075, COR.amar); }
function salto(g) { poe(g, peca([[-.5, -.5], [-.52, -.05], [-.38, .06], [-.1, -.28], [.4, -.36], [.75, -.28], [1.2, -.36], [1.5, -.55], [1.2, -.66], [.6, -.62], [.1, -.55]], .86, '#d6336c', .14)); cano(g, .06, .95, '#d6336c', -.4, -.95, 0, .17).rotation.z = .3; }
function peGigante(pai, pele, tipo) {   // tornozelo em (0,0); sola em y = -.62; dedos para +x
  const g = G(pai); poe(g, peca([[-.42, -.5], [-.44, -.2], [-.28, .2], [.22, .22], [.5, -.12], [1.05, -.34], [1.2, -.5], [.9, -.56], [.3, -.52], [-.1, -.57]], .74, pele, .16));
  [[-.27, .15], [-.08, .115], [.07, .105], [.2, .095], [.31, .085]].forEach(([z, r], i) => bola(g, r, pele, 1.24 - i * .055, -.47, -z).scale.set(1.25, .95, 1));
  cano(g, .3, 5, pele, -.42, 2.6, 0, .46).rotation.z = .16; cano(g, .72, 1.6, tipo === 'salto' ? '#7a3f98' : '#2f7fd0', -.72, 4, 0, .85).rotation.z = .16; let solto = null;
  if (tipo === 'chinelo') { solto = G(g, 1.3, -.62, 0); chinelo(solto, -1.3); } if (tipo === 'sandalia') sandalia(G(g)); if (tipo === 'salto') salto(g); return { g, solto };
}
function pedal(pai) { bloco(pai, .7, 3.4, 2, '#4a5568', 3.35, 1.7, 0, .1); const p = G(pai, 2.95, 3, 0); bola(p, .2, '#9aa5b8', 0, 0, 0); tubo(p, [[0, 0, 0], [-.35, -.7, 0], [-.5, -1.4, 0], [-.85, -1.75, 0]], .1, '#9aa5b8'); const s = G(p, -1, -1.78, 0); s.rotation.z = -.85; bloco(s, 1.25, .2, 1.25, '#2b303b', 0, 0, 0, .07); for (let i = 0; i < 4; i++) bloco(s, .1, .08, 1.05, '#7b879c', -.42 + i * .28, .12, 0, .03); return p; }

// ------------------------------------------------------------------ gente (aparência do historias/desenho.py)
function boneco(pai, p, x) {
  const k = p.crianca ? .84 : 1, g = G(pai, x, 0, .6), corpo = G(g), pernas = []; g.scale.setScalar(k); const nariz = '#' + new THREE.Color(p.pele).multiplyScalar(.82).getHexString(), vestido = p.mulher && p.estilo === 'coque', calca = '#33405f';
  [-1, 1].forEach(s => { const q = G(corpo, s * .2, .62, 0); caps(q, .13, .3, vestido || p.descalco ? p.pele : calca, 0, -.3, 0); const pe = bola(q, .17, p.descalco ? p.pele : '#4a3a5e', 0, -.55, .08); pe.scale.set(1, .55, 1.5); if (!vestido) caps(q, .185, .12, calca, 0, -.06, 0); pernas.push(q); });
  const tr = G(corpo, 0, .62, 0);
  if (vestido) { cano(tr, .5, .95, p.roupa, 0, .3, 0, .27); for (let i = 0; i < 12; i++) { const a = i * 2.4, y = -.05 + (i % 4) * .21, r = mix(.49, .3, (y + .17) / .95); bola(tr, .045, i % 2 ? COR.amar : '#ffffff', Math.sin(a) * r, y, Math.cos(a) * r); } } else caps(tr, .33, .3, p.roupa, 0, .36, 0);
  if (p.gravata) { bloco(tr, .12, .42, .05, '#d63d35', 0, .42, .33, .03); bloco(tr, .16, .12, .07, '#d63d35', 0, .66, .29, .03); }
  const br = [-1, 1].map(s => { const b = G(tr, s * .33, .66, 0); caps(b, .1, .42, p.pele, 0, -.28, 0); caps(b, .125, .1, p.roupa, 0, -.08, 0); bola(b, .13, p.pele, 0, -.58, 0); return b; });
  const c = G(tr, 0, .82, 0), cab = p.cabelo, calota = (a, r = .7) => { const o = add(c, new THREE.SphereGeometry(r, 28, 18, 0, 7, 0, a), cab, 0, .55, -.05); o.rotation.x = -.35; }; bola(c, .66, p.pele, 0, .5, 0).scale.set(1, .93, .95); [-1, 1].forEach(s => bola(c, .13, p.pele, s * .65, .46, 0)); bola(c, .1, nariz, 0, .42, .64);
  if (p.estilo === 'coque') { calota(1.35); bola(c, .3, cab, 0, 1.28, -.18); } else if (p.estilo === 'longo') { calota(1.4, .72); bloco(c, 1.4, 1.35, .5, cab, 0, .15, -.4, .24); [-1, 1].forEach(s => caps(c, .15, .65, cab, s * .64, .15, -.05)); }
  else if (p.estilo === 'black') { for (let n = 0; n < 22; n++) { const a = n * 2.4, q = n / 22; bola(c, .3, cab, Math.cos(a) * .6 * Math.sqrt(1 - q * q * .8), .62 + q * .62, -.2 + Math.sin(a) * .4 * (1 - q * .4)); } } else if (p.estilo !== 'careca') { calota(1.15); for (let i = 0; i < 6; i++) bola(c, .17, cab, -.35 + i * .14, 1.08 + Math.sin(i * 2) * .04, .22); }
  if (p.barba) for (let n = 0; n < 9; n++) { const a = -1.15 + n * .29; bola(c, .15, cab, Math.sin(a) * .54, .08 + Math.abs(a) * .17, Math.cos(a) * .5); }
  if (p.oculos) [-1, 1].forEach(s => { add(c, new THREE.TorusGeometry(.17, .025, 8, 26), '#5b2a6e', s * .23, .56, .63).castShadow = false; });
  const fz = p.barba ? .66 : .585, olho = [-1, 1].map(s => { const e = bola(c, .075, '#1c1512', s * .23, .55, .59); e.scale.set(1, 1.35, .5); return e; }), sob = [-1, 1].map(s => bloco(c, .24, .055, .06, p.estilo === 'careca' ? '#2a1d16' : p.cabeloClaro ? '#9a98a3' : cab, s * .24, .78, .6, .025)), boca = bola(c, .1, '#6b1a22', 0, .2, fz), riso = tubo(c, [[-.17, .24, fz - .01], [0, .13, fz + .02], [.17, .24, fz - .01]], .028, '#6b1a22');
  return { g, br, pernas, move(t, h) {
    const pisca = (t + x + 9) % 3.3 < .1; olho.forEach(e => { e.scale.y = pisca ? .15 : 1.35; }); sob.forEach((e, i) => { e.rotation.z = (i ? 1 : -1) * (h.bravo || 0) * .45; e.position.y = .78 - (h.bravo || 0) * .04; }); riso.visible = !(h.fala > .12) && (h.bravo || 0) <= 0; boca.visible = !riso.visible; boca.scale.set(1.3 - (h.fala || 0) * .3, .28 + (h.fala || 0) * 1.1, .4);
    corpo.position.y = Math.abs(h.pulo || 0); tr.scale.y = 1 + Math.sin(t * 3 + x) * .012; c.rotation.set(0, h.olha || 0, Math.sin(t * 2 + x) * .03 + (h.fala ? Math.sin(t * 9) * .05 : 0)); br[0].rotation.z = -.25 - (h.bE || 0); br[1].rotation.z = .25 + (h.bD || 0); pernas.forEach((q, i) => { q.rotation.x = (h.anda || 0) * Math.sin(t * 11 + i * Math.PI) * .6; });
  } };
}
// ------------------------------------------------------------------ a balança-juíza
function balanca(pai) {
  const g = G(pai), c = G(g); [-1, 1].forEach(s => { bola(c, .17, COR.roxo, s * .24, .1, .06).scale.set(1, .6, 1.4); caps(c, .07, .16, COR.roxo, s * .22, .26, 0); }); const tr = G(c, 0, .35, 0); add(tr, new RoundedBoxGeometry(1.05, 1.15, .7, 6, .33), COR.coral, 0, .6, 0); bloco(tr, .5, .13, .1, COR.amar, 0, .16, .33, .05); cano(tr, .09, .5, COR.roxo, 0, 1.35, 0); bola(tr, .16, COR.amar, 0, 1.62, 0);
  const olho = [-1, 1].map(s => { bola(tr, .17, '#ffffff', s * .22, .75, .29).scale.z = .5; const p = bola(tr, .08, '#1c1512', s * .22, .75, .385); p.scale.z = .4; return p; }), sob = [-1, 1].map(s => bloco(tr, .28, .07, .07, COR.roxo, s * .23, .98, .36, .03)), boca = bola(tr, .1, '#6b1a22', 0, .44, .34); boca.scale.set(1.5, .4, .4);
  const viga = G(tr, 0, 1.62, 0); cano(viga, .055, 2.3, COR.roxo, 0, 0, 0).rotation.z = Math.PI / 2; const pratos = [-1, 1].map(s => { const p = G(viga, s * 1.1, 0, 0); [-.3, .3].forEach(x => { cano(p, .014, .62, COR.roxo, x / 2, -.29, 0).rotation.z = Math.atan2(x, .6); }); cano(p, .2, .1, COR.amar, 0, -.62, 0, .38); return p; });
  return { g, pratos, move(t, h) { viga.rotation.z = h.inc || 0; pratos.forEach(p => { p.rotation.z = -(h.inc || 0); }); tr.rotation.z = Math.sin(t * 2.4) * .025; c.rotation.y = h.gira || 0; olho.forEach((e, i) => { e.position.x = (i ? 1 : -1) * .22 + (h.ox || 0) * .06; e.position.y = .75 + (h.oy || 0) * .05; e.scale.y = t % 2.9 < .1 ? .1 : 1; }); sob.forEach((e, i) => { e.rotation.z = (i ? 1 : -1) * (h.bravo ?? .2) * .5; }); boca.scale.y = .35 + (h.fala || 0); } };
}
// ------------------------------------------------------------------ lugares
const nuvem = (x, y) => { const g = G(cena, x, y, -14); [[0, 0, 1.1], [1.1, -.1, .8], [-1.1, -.15, .8]].forEach(([a, b, r]) => { bola(g, r, M('#ffffff', { emissive: '#ffffff', emissiveIntensity: .35 }), a, b, 0).castShadow = false; }); };
const arvore = (x, z, k = 1) => { cano(cena, .16 * k, 1.9 * k, '#8a5a35', x, .95 * k, z); [[0, 2.5, .95], [.6, 2.1, .65], [-.6, 2.15, .65]].forEach(([a, b, r]) => bola(cena, r * k, '#58a85a', x + a * k, b * k, z)); };
const FACHADA = { casa: ['#ffc98a', '#c9563c', null], predio: ['#c7cfe8', '#5f6fa8', 'EDIFÍCIO'], mercado: ['#f7e3b0', '#3f9d6a', 'MERCADO'], loja: ['#f6cbd6', '#7a5fb0', 'LOJA'], restaurante: ['#f3c7a6', '#b5433a', 'RESTAURANTE'], escritorio: ['#cfe0e6', '#2f7f8c', 'ESCRITÓRIO'] };
function rua(lugar) {
  const [par, det, nome] = FACHADA[lugar] || FACHADA.casa; add(cena, new THREE.BoxGeometry(60, .2, 40), '#8fca72', 0, -.12, 0); add(cena, new THREE.BoxGeometry(9.6, .2, 22), '#d9d2c5', .5, -.08, 6); add(cena, new THREE.BoxGeometry(60, .2, 6), '#6b7280', 0, -.07, 11);
  bloco(cena, 9.5, 4.6, 2, par, 0, 2.3, -5.4, .08); bloco(cena, 10.3, .5, 3, det, 0, 4.8, -5.2, .1);
  if (!nome) { bloco(cena, 8.8, .4, 2.4, '#b54a32', 0, 5.2, -5.4, .1); bloco(cena, 4.4, 3.1, .15, '#f6efe0', 2, 1.55, -4.38, .04); for (let i = 0; i < 5; i++) bloco(cena, 4.1, .06, .08, '#cfc5b0', 2, .5 + i * .58, -4.28, .02); bloco(cena, 1.3, 2.6, .15, '#2a8a84', -2.9, 1.3, -4.38, .05); }
  else { [-3, 3].forEach(x => { bloco(cena, 2.7, 2.2, .15, '#fbf6ea', x, 1.75, -4.38, .04); bloco(cena, 2.45, 1.95, .1, '#bfe6f5', x, 1.75, -4.3, .03); }); bloco(cena, 1.7, 2.9, .15, '#4a5568', 0, 1.45, -4.38, .04); bloco(cena, 1.4, 2.7, .1, '#d8eef5', 0, 1.4, -4.3, .03); cartaz(cena, 5, .85, [nome], det, '#fff', 0, 3.95, -4.2, '#fff'); for (let i = 0; i < 8; i++) bloco(cena, 1.19, .3, 1, i % 2 ? '#ffffff' : det, -4.17 + i * 1.19, 3.2, -3.95, .05); }
  arvore(-6.3, -4.5, 1.3); arvore(6.6, -5, 1.4); [-7, -5.6, 5.8, 7].forEach(x => bola(cena, .7, '#4f9d55', x, .3, -3.6)); nuvem(-5, 10); nuvem(5, 12);
}
function lugarDosTestes(n) {
  const meio = LAB + (n - 1) * PASSO / 2, larg = n * PASSO + 30; add(cena, new THREE.BoxGeometry(larg, .2, 40), '#cfe7dc', meio, -.1, 0); bloco(cena, larg, 1.1, .4, '#ffd9a0', meio, .55, -5, .05); bloco(cena, larg, .18, .5, COR.coral, meio, 1.15, -5, .05);
  const jan = []; for (let i = 0; i * 3.6 < n * PASSO + 8; i++) { const h = 4 + (i * 37 % 5) * 1.1, x = LAB - 7 + i * 3.6; bloco(cena, 2.9, h, 1.5, ['#f3c7a6', '#bcd9cf', '#f0dca6', '#c7cfe8'][i % 4], x, h / 2, -10, .06); for (let a = 0; a < 3; a++) for (let b = 1; b < h - .6; b++) jan.push([x - .8 + a * .8, b + .3]); }
  const im = new THREE.InstancedMesh(new THREE.PlaneGeometry(.42, .5), M('#eaf6fb'), jan.length), m = new THREE.Matrix4(); jan.forEach(([x, y], i) => im.setMatrixAt(i, m.makeTranslation(x, y, -9.22))); im.frustumCulled = false; cena.add(im); for (let i = 0; i < n * 2 + 1; i++) arvore(LAB - 5 + i * 4.5 + (i % 2), -6.3, .95); for (let i = 0; i < n; i += 2) nuvem(LAB + i * PASSO, 11.5);
}

// ------------------------------------------------------------------ as ações dos testes. t0 = chega, tv = veredito; cada uma mexe no objeto
const ACOES = {
  entra(o, t, t0) { const k = ent(t, t0, 1); o.position.x = mix(7, .9, k); o.position.y += Math.abs(Math.sin(k * Math.PI * 4)) * .15 * (1 - k); },
  sai(o, t, t0, tv, tf) { const k = ent(t, t0, .8), s = ent(t, tv + .5, 1.2); o.position.x = mix(7, .9, k) + s * 7; },
  devolve(o, t, t0, tv) { const k = ent(t, t0, .8), s = ent(t, (t0 + tv) / 2 + .3, .5), v = ent(t, tv - .2, .5); o.position.x = mix(7, .9, k) + s * 2.2 - v * 2.2; o.rotation.y = s * Math.PI - v * Math.PI; },
  cai(o, t, t0) { const x = t - t0 - .45, k = lim((t - t0) / .45); o.position.y += 8 * (1 - k * k) + (x > 0 ? quica(x) * .7 : 0); o.rotation.z = x > 0 ? Math.sin(x * 10) * .12 * Math.exp(-x * 3) : .2; },
  pula(o, t, t0) { ACOES.entra(o, t, t0); if (t > t0 + 1) o.position.y += Math.abs(Math.sin((t - t0 - 1) * 5)) * .45; },
  treme(o, t, t0, tv, tf, e) { ACOES.entra(o, t, t0); const on = t > t0 + 1; if (on) { o.rotation.z = Math.sin(t * 38) * .03; o.scale.multiplyScalar(1 + Math.abs(Math.sin(t * 9)) * .05); } e.ondas.forEach((w, i) => { const u = ((t - t0) * .9 + i / 3) % 1; w.visible = on && t < tv + 1; w.position.set(.9, 1.4, .8); w.scale.setScalar(.8 + u * 2.4); w.material.opacity = (1 - u) * .8; }); },
  cresce(o, t, t0, tv) { ACOES.entra(o, t, t0); o.scale.multiplyScalar(.7 + .55 * suave((t - t0 - 1) / Math.max(.6, tv - t0 - 1.2))); },
  multiplica(o, t, t0, tv, tf, e) { ACOES.entra(o, t, t0); o.scale.multiplyScalar(.72); e.copias.forEach((c, i) => { const q = mola(t, t0 + 1.1 + i * .35); c.visible = q > 0; c.position.set(.9 + [-1.15, 1.15][i], .12, -.7); c.scale.setScalar(Math.max(.001, .62 * q)); }); },
  barrado(o, t, t0, tv, tf, e) { const k = ent(t, t0, 1), b = ent(t, tv - .25, .25); o.position.x = mix(7, 1.7, k) + Math.sin(lim((t - tv) / .5) * Math.PI) * .5; e.cancela.visible = true; e.cancela.children[0].rotation.z = (1 - b) * 1.35 + (b >= 1 ? Math.sin((t - tv) * 20) * .04 * Math.exp(-(t - tv) * 5) : 0); },
};
const bate = (t, a, b, n) => t < a ? 0 : t > b ? 1 : .5 - .5 * Math.cos((t - a) / (b - a) * Math.PI * (2 * n - 1));
function pisar(e, k, preso = 0) { const p = ent(k, .55, .45); e.ped.rotation.z = p * .16 * (1 - preso); e.pe.g.position.set(mix(-.35, .72, k) + p * .12, mix(2.7, 1.98, k), 0); e.pe.g.rotation.z = mix(.18, -.1, k); }
function animaPe(e, t, f, tv) {
  const a = f.ini + .7, sobe = mix(f.ini, tv, .5);
  if (e.obj === 'chinelo' && f.veredito === 'nao_pode') {   // solta do calcanhar, cai e trava o pedal
    const emb = mix(f.ini, tv, .75), c = e.pe.solto; pisar(e, lim(bate(t, a, a + .8, 1) - ent(t, sobe - .15, .4) + (t > tv - .9 ? .8 * bate(t, tv - .9, tv, 2) : 0)), t > emb ? .85 : 0);
    if (t < emb) { if (c.parent !== e.pe.g) e.pe.g.add(c); c.position.set(1.3, -.62, 0); c.rotation.z = ent(t, sobe - .05, .25) * (.4 + Math.abs(Math.sin((t - sobe) * 9)) * .22); } else { if (c.parent !== e.g) e.g.add(c); const q = lim((t - emb) / .6); c.position.set(mix(.95, 2.35, q), mix(2.3, .42, q * q) + Math.sin(q * Math.PI) * .35, 0); c.rotation.z = mix(.5, .32 - Math.PI * 2, suave(q)); }
  } else if (f.veredito === 'pode') pisar(e, lim(bate(t, a, a + .9, 1) - .8 * Math.sin(lim((t - tv - .2) / 1.1) * Math.PI)));
  else { const k = lim(bate(t, a, a + .9, 1)), tr = t > sobe ? Math.sin((t - sobe) * 26) * Math.exp(-(t - sobe) * .9) : 0; pisar(e, k, t > sobe ? .6 : .2); e.pe.g.position.y += e.obj === 'salto' ? .16 : 0; e.pe.g.rotation.z += tr * .07 - (e.obj === 'salto' ? .12 : 0); e.pe.g.position.x += tr * .05 - .08; e.ped.rotation.z += tr * .03; }
}

// ------------------------------------------------------------------ montagem
let est = [], a, b, juiz, S = {}, TETO = 2.2, naMao = null, chin = [], palcoObj = null, volta, perg, lei;
const tPalavra = (f, re, de = 0) => { const n = f.palavras.length, i = f.palavras.findIndex((p, j) => j >= n * de && re.test(p[0].toLowerCase())); return i < 0 ? null : f.palavras[i][1]; };
const tMeio = f => f.meio, tFim = f => f.ultima;   // começo da 2ª e da última frase (robo/juiza.js → marcar)
window.MONTA = async p => {
  P = p; F = p.frases; cenas = F.filter(f => f.tipo === 'cena'); lei = F.find(f => f.tipo === 'lei'); volta = F.find(f => f.tipo === 'volta'); perg = F.find(f => f.tipo === 'pergunta'); const testes = F.filter(f => f.tipo === 'teste');
  await document.fonts.load('900 40px Archivo'); R = new THREE.WebGLRenderer({ canvas: document.getElementById('c'), antialias: true, preserveDrawingBuffer: true }); R.setSize(P.larg || 720, (P.larg || 720) * 16 / 9, false); R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFShadowMap;
  cena = new THREE.Scene(); cena.background = new THREE.Color(P.ceu || '#a8def5'); cam = new THREE.PerspectiveCamera(30, L / A, .1, 200); cena.add(new THREE.HemisphereLight('#ffffff', '#c9b79a', 2.1)); sol = new THREE.DirectionalLight('#fff0d6', 2.1); sol.castShadow = true; sol.shadow.mapSize.set(1024, 1024); sol.shadow.bias = -.0008; sol.shadow.normalBias = .05; Object.assign(sol.shadow.camera, { left: -9, right: 9, top: 11, bottom: -5, near: 1, far: 50 }); cena.add(sol, sol.target);
  rua(P.lugar); lugarDosTestes(testes.length);
  const g0 = G(cena, 1.1, 0, -2.3); if (P.lugar === 'casa' || P.lugar === 'predio') carro(g0, '#3f8fd6', true); else { bloco(g0, 3.4, 1.9, 1.3, COR.roxo, -1.1, .95, 0, .12); bloco(g0, 3.8, .25, 1.6, COR.amar, -1.1, 2.02, 0, .08); }   // a balança sobe no carro ou num palanque
  const prim = testes[0].objeto, dePe = !!PES[prim]; a = boneco(cena, Object.assign({}, P.gente[0], { descalco: dePe }), -1.15); b = boneco(cena, P.gente[1], 1.35);
  if (prim === 'chinelo') chin = a.pernas.map(q => { const s = G(q, 0, -.6, .08); s.rotation.y = -Math.PI / 2; s.scale.setScalar(.36); chinelo(s, -.42, COR.amar); return s; });
  const segura = (quem, nome) => { const s = G(quem.br[1], .05, -.72, .12); s.scale.setScalar(NA_MAO[nome]); s.rotation.z = -1.57; const i = G(s, 0, nome === 'chinelo' ? 0 : -.6, 0); OBJ[nome](i); return s; };
  if (!dePe && prim !== 'carro') { if (NA_MAO[prim]) palcoObj = segura(a, prim); else { palcoObj = G(cena, .1, 0, 1.2); palcoObj.scale.setScalar(.42); OBJ[prim](palcoObj); } }
  if (volta.objeto && NA_MAO[volta.objeto]) naMao = segura(volta.quem === 1 ? b : a, volta.objeto);
  juiz = balanca(cena);
  S.gancho = (cenas[0].placas || []).map((q, i, l) => selo(cena, q.texto, VER[q.veredito], l.length > 1 ? [-1.15, 1.2][i] : 0, 4.25, .3, l.length > 1 ? 2.1 : 3.4, .95, 9));
  S.briga = (P.briga || []).map(q => selo(cena, q.placa, q.quem ? '#8e4fb0' : '#e07b16', q.quem ? 1.25 : -1.15, 4.25, .4, 2.12, .95, 9));
  S.lei = selo(cena, [lei.codigo.toUpperCase(), lei.artigo.toUpperCase()], COR.roxo, 0, 7.75, -1, 4.6, 1); S.regras = lei.regras.map((x, i, l) => selo(cena, [(l.length > 1 ? (i + 1) + '. ' : '') + x.toUpperCase()], VER.pode, 0, l.length > 1 ? 6.6 - i * .92 : 6.4, -1, 4.6, .7)); S.pena = selo(cena, lei.pena, /multa|infra|crime|pena|deten|pris|pontos/i.test(lei.pena) ? VER.nao_pode : VER.pode, 0, 6.1, -.9, 4.6, 1.3, 10); S.fonte = lei.fonte ? selo(cena, ['FONTE: ' + lei.fonte.toUpperCase()], COR.roxo, 0, 4.98, -.9, 3, .36) : null;
  S.op = perg.opcoes.map((o, i) => { const w = 1.95; const g = selo(cena, o, ['#3b74c6', '#e07b16'][i], [-1.42, 1.42][i], 5.75, -1.2, w, .72, 10); return g; });
  est = testes.map((f, i) => { const g = G(cena, LAB + i * PASSO), pisa = PES[f.objeto] && f.acao === 'pisa', e = { g, f, obj: f.objeto, tv: tFim(f) }; [-1.4, 1.4].forEach(x => cano(g, .09, 6.8, '#5b3d2a', x + (pisa ? 2.1 : .9), 3.4, -3)); cartaz(g, pisa ? 3.2 : 4, .85, [(i + 1) + '  ' + f.nome.toUpperCase()], COR.roxo, '#fff', pisa ? 1.75 : .9, pisa ? 6.1 : 6.75, pisa ? 1.3 : -2.8, COR.amar); bloco(g, 6.2, .12, 3.4, ['#ffe0a6', '#ffd0dc', '#c9efcf', '#cfe0fb'][i % 4], .7, .06, 0, .05);
    if (pisa) { e.ped = pedal(g); e.pe = peGigante(g, P.gente[0].pele, f.objeto); } else {
      e.o = G(g, .9, .12, 0); OBJ[f.objeto](e.o); if (!['carro', 'bicicleta', 'carrinho', 'mala', 'porta'].includes(f.objeto)) e.base = 1.12; else e.base = 1;
      if (f.acao === 'treme') e.ondas = [0, 1, 2].map(() => { const w = add(g, new THREE.TorusGeometry(.7, .05, 6, 30), new THREE.MeshBasicMaterial({ color: COR.coral, transparent: true })); w.castShadow = false; return w; }); if (f.acao === 'multiplica') e.copias = [0, 1].map(() => { const c = G(g); OBJ[f.objeto](c); return c; });
      if (f.acao === 'barrado') { e.cancela = G(g, -.75, 0, 1.3); const h = G(e.cancela, 0, 1.15, 0); for (let k = 0; k < 6; k++) bloco(h, .62, .2, .12, k % 2 ? '#ffffff' : '#d63d35', .31 + k * .62, 0, 0, .02); bloco(e.cancela, .4, 1.4, .4, COR.roxo, 0, .7, 0, .06); } }
    e.selo = selo(g, f.placa, VER[f.veredito], 1.15, 4.4, 1.3, 3.7, .85, 14); if (f.medida) e.med = selo(g, [f.medida.toUpperCase()], COR.roxo, pisa ? 2.6 : 2.55, pisa ? 5.6 : 3.05, 1.2, 1.5, .5); return e; });
  return true;
};

// ------------------------------------------------------------------ câmera: um enquadramento por trecho, sempre andando um pouquinho
function quadroDe(f, k) {   // [x, y do assunto, largura vista, altura da câmera]
  if (f.tipo === 'teste') { const x = LAB + F.filter(q => q.tipo === 'teste').indexOf(f) * PASSO + .6; return [x, 2.9 - .1 * k, 6.95 - .35 * k, 1.2]; }
  if (f.tipo === 'lei') return [0, 4.35, 6.75 - .1 * k, .9]; if (f.tipo === 'pergunta') return [.05, 3.25, 6 - .25 * k, .9]; if (f.tipo === 'volta') return [mix(-.05, volta.quem === 1 ? .4 : -.1, k), 2.3, 5.6 - .6 * k, .75];
  const i = cenas.indexOf(f); return i === 0 ? [.1, 2.6, 5.6 - .25 * k, .9] : i === 1 ? [mix(.5, .15, k), 2.25, 5.2, .7] : [.1, 2.35, 5.4 - .3 * k, .7];
}
function camera(t) {
  let i = F.length - 1; while (i > 0 && t < F[i].ini - .08) i--; const f = F[i], fimT = F[i + 1] ? F[i + 1].ini : P.total; let v = quadroDe(f, suave((t - f.ini) / Math.max(1, fimT - f.ini)));
  if (i && (F[i - 1].tipo === 'teste') === (f.tipo === 'teste')) { const k = ent(t, f.ini - .08, .85), q = quadroDe(F[i - 1], 1); v = v.map((x, j) => mix(q[j], x, k)); }
  const [x, y, larg, alt] = v, d = larg / (L / A) / (2 * Math.tan(15 * Math.PI / 180)), alvo = y - .135 * larg / (L / A); cam.position.set(x + Math.sin(t * .5) * .25, alvo + alt + .5, d); cam.lookAt(x, alvo, 0); sol.position.set(x + 5, 12, 10); sol.target.position.set(x, 0, 0); return f;
}
const caiDoCeu = (t, t0) => { const k = lim((t - t0) / .42), x = t - t0 - .42; return 7 * (1 - k * k) + (x > 0 ? quica(x) * .3 : 0); };
window.CENA = t => {
  const f = camera(t), boca = P.boca[Math.min(P.boca.length - 1, Math.round(t * 30))] || 0, noTeste = f.tipo === 'teste', iF = F.indexOf(f), ehVolta = iF >= F.indexOf(volta), cb = cenas[2], meio = tMeio(cb), depois = cenas[1].ini;
  // --- rua
  S.gancho.forEach((g, i) => mostra(g, t, i ? tMeio(cenas[0]) - .08 : -.6, depois - .1, i ? -.03 : .03)); const ordem = (P.briga || []).map((q, i) => i ? meio - .1 : cb.ini + .1); S.briga.forEach((g, i) => mostra(g, t, ordem[i], lei.ini - .1, i ? .04 : -.04));
  const falando = f === cb && t >= f.ini && t <= f.fim ? (t < meio ? P.briga[0].quem : P.briga[1].quem) : -1, chega = ent(t, depois + .35, .7), agita = ehVolta && t > tFim(volta) - .1 && t < perg.ini + .5, dono = volta.quem === 1 ? 1 : 0;
  mostra(S.lei, t, lei.ini + .5, lei.fim + .3); const tr = lei.regras.map((_, i) => mix(lei.ini + 1.2, lei.fim, i * .2)), tp = Math.max(tr[tr.length - 1] + 1.2, tPalavra(lei, /multa|infra|crime|pena\b|deten|reais|devolv|gr[aá]tis|dobro/, .4) ?? mix(lei.ini, lei.fim, .62)); S.regras.forEach((g, i) => mostra(g, t, tr[i], tp)); mostra(S.pena, t, tp, lei.fim + .3); if (S.fonte) mostra(S.fonte, t, tp + .3, lei.fim + .3); if (f.tipo !== 'lei') [S.lei, S.pena, S.fonte, ...S.regras].forEach(g => { if (g) g.visible = false; });
  chin.forEach(c => { c.visible = !(ehVolta && volta.objeto === 'chinelo'); }); if (palcoObj) palcoObj.visible = !ehVolta; if (naMao) naMao.visible = ehVolta && t > volta.ini + .8;
  b.g.position.x = iF === 0 ? 5.2 : ehVolta ? 1.35 : mix(4.4, 1.35, chega); a.g.rotation.y = .3; b.g.rotation.y = -.35; const seg = n => palcoObj && palcoObj.parent === [a, b][n].br[1] && !ehVolta ? 1.25 : naMao && naMao.visible && n === dono ? (volta.objeto === 'chinelo' ? 1.7 : 1.2) : 0;
  [a, b].forEach((q, n) => { const fala = falando === n, ag = agita && n === dono, s = n ? -1 : 1; q.move(t, { fala: fala ? boca : 0, bravo: fala ? .8 : ehVolta ? (ag && volta.objeto === 'chinelo' ? .7 : -.5) : iF >= 1 && n ? .7 : iF === 0 ? -.5 : -.1, olha: iF === 0 ? 0 : s * .33, bE: n && fala ? 1.3 + Math.sin(t * 9) * .35 : n && iF >= 1 && !ehVolta ? .5 : .1, bD: seg(n) ? seg(n) + (ag ? .5 + Math.sin(t * 14) * .3 : fala ? Math.sin(t * 8) * .2 : 0) : fala ? 1.4 + Math.sin(t * 8) * .3 : n && iF >= 1 && !ehVolta ? .5 : agita ? 1.7 : iF === 0 && t > 1.6 ? 1.7 + Math.sin(t * 9) * .2 : .1, pulo: fala || ag ? Math.abs(Math.sin(t * 8)) * .07 : agita ? Math.abs(Math.sin(t * 12)) * .12 : 0, anda: n && chega > 0 && chega < 1 ? 1 : 0 }); });
  // --- balança: cai na lei, acompanha os testes, volta na pergunta
  let bx = 0, by = 0, bz = -2.2, esc = 1, vis = true; const h = { inc: 0, bravo: .2, fala: 0 };
  if (f.tipo === 'lei') { const t0 = lei.ini - .08; by = TETO + caiDoCeu(t, t0); h.fala = boca; h.inc = Math.sin(t * 5) * .22 * Math.exp(-(t - t0) * .6); h.bravo = .5; }
  else if (noTeste) { const i = est.findIndex(e => e.f === f), e = est[i], x0 = LAB + i * PASSO - 1.95, k = i ? ent(t, f.ini - .08, .75) : 1, q = ent(t, e.tv, .3), ds = t - e.tv; bx = i ? mix(x0 - PASSO, x0, k) : x0; by = (i ? Math.sin(k * Math.PI * 3) ** 2 * .5 : 0) + (ds > 0 ? Math.abs(Math.sin(Math.min(Math.PI, ds * 8))) * .35 : 0); bz = 1.3; h.ox = 1; h.oy = .3; h.gira = .35; h.inc = q * { nao_pode: -.38, depende: -.16, pode: .34 }[f.veredito] * (1 + Math.sin(ds * 14) * .35 * Math.exp(-ds * 3)); h.bravo = q ? { nao_pode: 1, depende: .4, pode: -.5 }[f.veredito] : .2; }
  else if (f === perg) { const t0 = perg.ini - .05; by = TETO + caiDoCeu(t, t0); esc = 1.2; h.fala = t < perg.fim ? boca : 0; h.bravo = -.3; const t1 = mix(perg.ini, perg.fim, .35), t2 = mix(perg.ini, perg.fim, .62); h.inc = .32 * ent(t, t1, .25) - .64 * ent(t, t2, .3) + .32 * ent(t, perg.fim - .1, .5); } else vis = false;
  S.op.forEach((g, i) => { mostra(g, t, perg.ini + .5 + i * .35); if (g.visible) g.position.y = 5.75 + (i ? 1 : -1) * h.inc * 1.4; }); juiz.g.visible = vis; juiz.g.position.set(bx, Math.max(0, by), bz); juiz.g.scale.setScalar(esc); juiz.move(t, h);
  // --- testes
  est.forEach(e => { const perto = noTeste && Math.abs(F.indexOf(e.f) - iF) <= 1; e.g.visible = perto; if (!perto) return; if (e.pe) animaPe(e, t, e.f, e.tv); else { const o = e.o; o.position.set(.9, .12, 0); o.rotation.set(0, Math.sin(t * .9) * .12, 0); o.scale.setScalar(e.base); if (o.userData.anda) o.userData.anda(t); (ACOES[e.f.acao] || ACOES.entra)(o, t, e.f.ini + .25, e.tv, e.f.fim, e); if (e.f.veredito === 'nao_pode' && t > e.tv) o.rotation.z += Math.sin((t - e.tv) * 24) * .07 * Math.exp(-(t - e.tv) * 4); }
    mostra(e.selo, t, e.tv - .05, 1e9, { nao_pode: .05, depende: -.04, pode: .03 }[e.f.veredito]); if (e.med) mostra(e.med, t, e.f.ini + 1.1); });
  R.render(cena, cam);
};

// ------------------------------------------------------------------ legenda e etiqueta por cima
window.FOTO = t => {
  window.CENA(t); const o = document.getElementById('o'), q = o.getContext('2d', { willReadFrequently: true }); q.imageSmoothingQuality = 'medium';   // willReadFrequently: sem placa de vídeo, a foto sai várias vezes mais rápido
  q.drawImage(R.domElement, 0, 0, L, A); q.textBaseline = 'middle';
  const g = P.legendas.find(g => t >= g.t - .04 && t < g.fim - .04);
  if (g) { const tx = g.p.map(p => p[0].toUpperCase()); let tam = 92; const sp = () => tam * .26, fo = () => { q.font = `900 ${tam}px Archivo`; }, larg = () => tx.reduce((s, w) => s + q.measureText(w).width, 0) + sp() * (tx.length - 1); fo(); while (larg() > 820) { tam -= 3; fo(); }
    const w = larg(), k = .92 + .08 * lim((t - g.t + .04) / .09); q.save(); q.translate(L / 2, 1235); q.scale(k, k); q.fillStyle = 'rgba(30,16,53,.88)'; q.beginPath(); q.roundRect(-w / 2 - 34, -72, w + 68, 144, 30); q.fill(); q.textAlign = 'left'; let x = -w / 2; tx.forEach((p, i) => { q.fillStyle = t >= g.p[i][1] - .04 ? COR.amar : '#fff'; q.fillText(p, x, 7); x += q.measureText(p).width + sp(); }); q.restore(); }
  q.font = '700 30px Archivo'; q.textAlign = 'center'; const s = 'SITUAÇÃO FICTÍCIA · LEI REAL', w = q.measureText(s).width; q.fillStyle = 'rgba(20,12,32,.72)'; q.beginPath(); q.roundRect(L / 2 - w / 2 - 18, 1356, w + 36, 48, 12); q.fill(); q.fillStyle = '#fff'; q.fillText(s, L / 2, 1382);
  return o.toDataURL('image/jpeg', .92);
};
window.OBJETOS = Object.keys(OBJ).concat('pe_descalco'); window.ACOES = Object.keys(ACOES).concat('pisa'); window.LUGARES = Object.keys(FACHADA); window.PRONTO = 1;
