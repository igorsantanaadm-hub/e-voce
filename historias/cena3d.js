// 🧸 As cenas 3D das HISTÓRIAS (26/12/2026, escolha do Igor): três jeitos de desenhar a mesma história.
//   plastico = bonequinhos de brinquedo, brilhantes · massinha = massa de modelar, em quadros "travadinhos" · cenario3d = desenho recortado num lugar 3D
// Roda dentro do Chrome. Quem chama é historias/filmar3d.js, com o que o historias/render.py decidiu (quem aparece, plano,
// expressão, quem fala). Voz, legenda, título e votação continuam no render.py: aqui sai só o fundo com as pessoas.
// Regra: tudo é conta do instante t. Mesma cena = mesmo desenho.
import * as THREE from 'three';
window.THREE = THREE;   // o robo/encena/bonecos.js usa por este nome
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const L = 720, A = 1280, FOV = 32;
let R, cena, cam, EST, plast, massa, dese, S, mexe, dedo, VR = 0, LADO = 1;
// Variação (pedido do Igor, 26/12): cada história sorteia as cores, alguns móveis e o lado das coisas. V('a', 'b', 'c') escolhe uma.
const V = (...o) => o[VR % o.length], V2 = (...o) => o[(VR >> 2) % o.length];
let sem = 5; const ac = () => { sem = (sem * 16807) % 2147483647; return sem / 2147483647; };   // "acaso" que se repete sempre igual
const lim = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x)), suave = x => { x = lim(x); return x * x * (3 - 2 * x); };

// ------------------------------------------------------------------ peças
const tela = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
const M = (cor, o = {}) => plast ? new THREE.MeshPhysicalMaterial(Object.assign({ color: cor, roughness: .35, clearcoat: .35 }, o))
  : new THREE.MeshStandardMaterial(Object.assign({ color: cor, roughness: massa ? .62 : .95 }, massa ? { bumpMap: dedo, bumpScale: 2.4 } : {}, o));
const luz = (cor, k = 1) => new THREE.MeshStandardMaterial({ color: cor, emissive: cor, emissiveIntensity: k, roughness: .6 });   // coisa acesa
const add = (g, geo, m, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(geo, m); o.position.set(g === S ? x * LADO : x, y, z); o.castShadow = o.receiveShadow = true; g.add(o); return o; };
const mat = c => typeof c === 'string' ? M(c) : c;
// caixa de cantos redondos: a massinha é a mais gordinha
const bloco = (g, w, h, d, cor, x, y, z, r) => add(g, new RoundedBoxGeometry(w, h, d, 4, Math.min(r ?? (massa ? .14 : .05), w / 2.01, h / 2.01, d / 2.01)), mat(cor), x, y, z);
const bola = (g, r, cor, x, y, z) => add(g, new THREE.SphereGeometry(r, 22, 16), mat(cor), x, y, z);
const cano = (g, r, h, cor, x, y, z, r2) => add(g, new THREE.CylinderGeometry(r2 ?? r, r, h, 22), mat(cor), x, y, z);
const placa = (g, w, h, tex, x, y, z) => { const o = add(g, new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: tex, roughness: .8, transparent: true }), x, y, z); o.castShadow = false; return o; };
const letras = (g, txt, x, y, tam, cor, al = 'center') => { g.font = `900 ${tam}px "Noto Sans","DejaVu Sans",sans-serif`; g.fillStyle = cor; g.textAlign = al; g.textBaseline = 'middle'; g.fillText(txt, x, y); };

// ------------------------------------------------------------------ lugares (um para cada cenário do catalogo.json)
// Z = -4 é a parede do fundo; as pessoas ficam em z = 0, então os móveis vão de -3,6 a -1,3.
function chao(cor, jeito = 'liso') {
  const tex = jeito === 'liso' ? null : tela(1024, 1024, (g, w) => { g.fillStyle = cor; g.fillRect(0, 0, w, w); g.lineWidth = 6; g.strokeStyle = 'rgba(40,20,10,.22)';
    if (jeito === 'tabua') for (let i = 0; i < 8; i++) { g.fillStyle = `rgba(${i % 2 ? '255,255,255' : '60,30,10'},.07)`; g.fillRect(i * 128, 0, 128, w); g.strokeRect(i * 128, -9, 128, w + 18); const y = (i * 370) % 1024; g.beginPath(); g.moveTo(i * 128, y); g.lineTo(i * 128 + 128, y); g.stroke(); }
    else for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { if (jeito === 'xadrez' && (i + j) % 2) { g.fillStyle = 'rgba(255,255,255,.45)'; g.fillRect(i * 256, j * 256, 256, 256); } g.strokeRect(i * 256, j * 256, 256, 256); } });
  if (tex) { tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(5, 7); }
  const c = add(S, new THREE.BoxGeometry(26, .2, 36), M(tex ? '#ffffff' : cor, tex ? { map: tex } : {}), 0, -.1, 10); if (massa) c.material.bumpScale = 4; c.castShadow = false;
  if (plast) {   // piso de brinquedo, com pinos
    const im = new THREE.InstancedMesh(new THREE.CylinderGeometry(.14, .14, .08, 14), M(cor), 28 * 36), m4 = new THREE.Matrix4(); let n = 0;
    for (let i = 0; i < 28; i++) for (let j = 0; j < 36; j++) im.setMatrixAt(n++, m4.makeTranslation(-6.75 + i * .5, .03, -3.6 + j * .5)); im.receiveShadow = true; S.add(im);
  }
}
function parede(cor, jeito) {   // jeito: 'listra' (papel de parede) ou 'azulejo'; na massinha e no plástico é lisa
  let tex = null;
  if (dese || jeito === 'azulejo') { tex = tela(512, 512, g => { g.fillStyle = cor; g.fillRect(0, 0, 512, 512); if (jeito === 'listra') { g.fillStyle = 'rgba(255,255,255,.22)'; g.fillRect(0, 0, 256, 512); } if (jeito === 'azulejo') { g.strokeStyle = 'rgba(255,255,255,.75)'; g.lineWidth = 9; for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) g.strokeRect(i * 128, j * 128, 128, 128); } }); tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(10, 8); }
  add(S, new THREE.BoxGeometry(22, 14, .3), M(tex ? '#ffffff' : cor, tex ? { map: tex } : {}), 0, 7, -4.15); bloco(S, 22, .32, .12, '#fbf6ea', 0, .16, -3.96, .03);
}
const planta = (x, z) => { cano(S, .26, .5, '#a85c38', x, .25, z, .34); for (let i = 0; i < 7; i++) { const f = bola(S, .3, '#4f9a4a', x + Math.cos(i * 1.7) * .26, .8 + i * .15, z + Math.sin(i * 1.7) * .22); f.scale.y = 1.3; } };
const janela = (x, y, w, h, noite) => { bloco(S, w + .3, h + .3, .14, '#fbf6ea', x, y, -3.95); bloco(S, w, h, .08, luz(noite ? '#24346b' : '#a9dcf5', .45), x, y, -3.86, .02); bloco(S, .1, h, .1, '#fbf6ea', x, y, -3.82, .02); bloco(S, w, .1, .1, '#fbf6ea', x, y, -3.82, .02); };
const luminaria = (x, y, z) => { cano(S, .02, 10 - y, '#333', x, y + (10 - y) / 2 + .3, z); cano(S, .55, .4, '#f0a93b', x, y + .15, z, .16); bola(S, .2, luz('#fff2c4', 1.2), x, y - .06, z); };
function carro(cor, x, y, z, frente = 1) {
  const g = new THREE.Group(); g.position.set(x, y, z); S.add(g); bloco(g, 1.7, .62, 3.4, cor, 0, .62, 0, .22); bloco(g, 1.45, .6, 1.8, cor, 0, 1.15, frente * -.2, .24); bloco(g, 1.5, .4, 1.55, '#22314a', 0, 1.16, frente * -.2, .16);
  [-1, 1].forEach(s => { [-1, 1].forEach(k => { const r = cano(g, .36, .26, '#1c1c22', s * .82, .36, k * 1.05); r.rotation.z = Math.PI / 2; }); bola(g, .15, luz('#fff3c4', 1.3), s * .55, .66, frente * 1.7); bola(g, .13, luz('#ff3b30', 1), s * .6, .66, frente * -1.7); }); return g;
}
function casa(x, w, h, cor, telha) {
  bloco(S, w, h, 2, cor, x, h / 2, -4.4); const t = add(S, new THREE.CylinderGeometry(.02, w * .78, 1.3, 4), M(telha), x, h + .62, -4.4); t.rotation.y = Math.PI / 4; t.scale.z = .8;
  bloco(S, .75, 1.55, .12, '#7a4a2c', x - w * .2, .78, -3.36); bola(S, .05, '#f2c14b', x - w * .2 + .26, .8, -3.26); bloco(S, .95, .85, .12, '#fbf6ea', x + w * .24, 1.5, -3.36); bloco(S, .75, .65, .1, luz('#a9dcf5', .35), x + w * .24, 1.5, -3.3, .02);
  if (h > 3.2) [-.24, .24].forEach(k => { bloco(S, .85, .85, .12, '#fbf6ea', x + w * k, 3, -3.36); bloco(S, .65, .65, .1, luz('#a9dcf5', .35), x + w * k, 3, -3.3, .02); });
}
const nuvem = (x, y) => { const g = new THREE.Group(); g.position.set(x, y, -9); S.add(g); [[0, 0, .8], [.8, -.1, .6], [-.8, -.1, .6], [.3, .4, .6]].forEach(([a, b, r]) => { const o = bola(g, r, new THREE.MeshStandardMaterial({ color: '#fff', emissive: '#fff', emissiveIntensity: .35 }), a, b, 0); o.castShadow = false; }); mexe.push(t => { g.position.x = x + t * .12; }); };
const arvore = (x, z) => { cano(S, .16, 1.7, '#7a4a2c', x, .85, z); [[0, 2.3, .8], [.5, 2, .55], [-.5, 2.05, .55], [.1, 2.9, .55]].forEach(([a, b, r]) => bola(S, r, '#4f9a4a', x + a, b, z)); };

const ceu = () => S.userData.tarde ? '#ffc58f' : '#9fd8f7';
const LUGARES = {
  praca() {   // praça com banco, árvores e parquinho
    cena.background = new THREE.Color(ceu()); chao('#8cc46a'); bloco(S, 24, .06, 4.6, '#dcc6a0', 0, .03, 1, .02); nuvem(-3, 9); nuvem(3, 10.6); for (let i = -4; i <= 4; i++) bola(S, 1.7, '#7ab35c', i * 2.7, .2, -7.5).scale.y = 1.1; [-4.3, -2.3, 2.6, 4.8].forEach((x, i) => arvore(x, -3.4 - (i % 2)));
    [.75, 1.3, 1.6].forEach((y, i) => bloco(S, 2.6, i ? .2 : .14, i ? .12 : .8, V('#a9683f', '#c8553d', '#4a86c8'), -1.7, y, i ? -2.65 : -2.3)); [-1, 1].forEach(k => bloco(S, .14, .75, .7, '#4a5160', -1.7 + k, .37, -2.3));
    if (V2(0, 1)) { [-.9, .9].forEach(k => cano(S, .08, 3.2, '#e2574c', 1.6 + k, 1.6, -3)); const b = cano(S, .08, 2, '#e2574c', 1.6, 3.2, -3); b.rotation.z = Math.PI / 2; const g = new THREE.Group(); g.position.set(1.6 * LADO, 3.2, -3); S.add(g); [-.35, .35].forEach(k => cano(g, .025, 2.1, '#555', k, -1.05, 0)); bloco(g, .95, .1, .45, '#f2b134', 0, -2.1, 0); mexe.push(t => { g.rotation.x = Math.sin(t * 1.8) * .3; }); }
    else { cano(S, 1.35, .6, '#cfd3da', 1.6, .3, -3.2); cano(S, 1.2, .1, luz('#7cc8ea', .3), 1.6, .62, -3.2); cano(S, .2, 1.5, '#cfd3da', 1.6, 1.1, -3.2); cano(S, .35, .16, '#cfd3da', 1.6, 1.9, -3.2, .7); const a = bola(S, .35, luz('#bfe8fa', .4), 1.6, 2.1, -3.2); mexe.push(t => a.scale.set(1, 1 + Math.sin(t * 9) * .2, 1)); }
    cano(S, .07, 4.2, '#4a5160', .1, 2.1, -3); bola(S, .28, luz('#fff2c4', .5), .1, 4.3, -3);
  },
  quintal() {   // quintal com churrasqueira e varal
    cena.background = new THREE.Color(ceu()); chao(V2('#8cc46a', '#c9b79a'), V2('liso', 'ladrilho')); const m = V('#e8a26a', '#cfd8c0', '#e8c46a', '#c9a0b8'); bloco(S, 22, 3.6, .4, m, 0, 1.8, -4); bloco(S, 22, .2, .6, '#fbf6ea', 0, 3.65, -4); nuvem(-2, 8.6); nuvem(3.4, 9.8); arvore(5, -5.4); [-5.6, .4].forEach(x => { bola(S, 1.1, '#4f9a4a', x, 4.3, -5.6); bola(S, .8, '#5aa854', x + 1, 4.1, -5.6); });
    bloco(S, 1.9, 1.3, 1.2, '#b5533c', 2.6, .65, -3); bloco(S, 2.1, .14, 1.35, '#8d929c', 2.6, 1.36, -3); [-.75, .75].forEach(k => bloco(S, .35, 1.4, 1.1, '#b5533c', 2.6 + k, 2.1, -3)); bloco(S, 1.9, .5, 1.2, '#b5533c', 2.6, 3, -3); bloco(S, .7, 1.5, .7, '#a3482f', 2.6, 4, -3); bloco(S, 1.1, .1, .8, luz('#ff7a2e', 1.2), 2.6, 1.5, -2.95);
    [0, 1, 2].forEach(i => { const f = bola(S, .22, new THREE.MeshStandardMaterial({ color: '#d5d8de', transparent: true, opacity: .55 }), 2.6, 5, -3); f.castShadow = false; mexe.push(t => { const u = (t * .35 + i / 3) % 1; f.position.y = 4.9 + u * 2.2; f.scale.setScalar(.6 + u * 1.6); f.material.opacity = .5 * (1 - u); }); });
    [-4.6, .3].forEach(x => cano(S, .07, 3.6, '#7a4a2c', x, 1.8, -2.7)); const v = cano(S, .025, 4.9, '#eee', -2.15, 3.4, -2.7); v.rotation.z = Math.PI / 2; V(['#e2574c', '#fff', '#4a86c8', '#f2b134'], ['#5fae6a', '#f2b134', '#fff', '#b873c0'], ['#4a86c8', '#e58fa8', '#fff', '#5fae6a']).forEach((c, i) => { const r = new THREE.Group(); r.position.set((-3.9 + i * 1.15) * LADO, 3.38, -2.7); S.add(r); bloco(r, .8, .95, .06, c, 0, -.48, 0, .03); if (i % 2 === 0) [-1, 1].forEach(k => bloco(r, .28, .4, .06, c, k * .48, -.24, 0, .03)); mexe.push(t => { r.rotation.x = Math.sin(t * 2 + i) * .12; }); });
  },
  portaria() {   // entrada do prédio: elevador, balcão do porteiro e caixas de correio
    parede(V('#e6dccb', '#cddbe2', '#dfe3cf'), 'liso'); chao(V2('#d8cfc0', '#a9b2bf'), 'xadrez'); bloco(S, 2.7, 4, .2, '#8d96a5', -1.5, 2, -3.95); [-.58, .58].forEach(k => bloco(S, 1.12, 3.6, .12, '#c3cad4', -1.5 + k, 1.85, -3.82, .02)); bloco(S, .9, .42, .1, '#22252e', -1.5, 4.4, -3.85); placa(S, .7, .36, tela(160, 80, g => letras(g, '▲ 3', 80, 44, 60, '#ff8a5c')), -1.5, 4.4, -3.78); bloco(S, .22, .5, .08, '#f4f6f9', .1, 1.9, -3.9); bola(S, .06, luz('#ff8a5c', 1), .1, 1.98, -3.84);
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) { bloco(S, .75, .5, .2, V('#b9793f', '#5f7fa8', '#6f9a6f'), 1.45 + i * .8, 3.5 + j * .56, -3.88, .03); bloco(S, .4, .06, .04, '#22252e', 1.45 + i * .8, 3.6 + j * .56, -3.76, .01); }
    bloco(S, 2.7, 1.6, .9, V2('#8a5a35', '#4d6a86'), 2.5, .8, -2.9); bloco(S, 2.9, .14, 1.1, '#f4f1ea', 2.5, 1.66, -2.85); bloco(S, .8, .55, .1, '#22252e', 2.8, 2.05, -3); cano(S, .1, .2, '#e2574c', 1.7, 1.82, -2.6); planta(-3.7, -3); planta(.35, -3.3);
  },
  loja() {   // loja de roupas
    parede(V('#f4d9de', '#dbe6ef', '#efe6cf'), 'listra'); chao(V2('#d8b48a', '#d5d8de'), V2('tabua', 'ladrilho')); bloco(S, 3.2, .8, .14, V('#d1453b', '#3b74c6', '#7a5fb0'), 0, 5.7, -3.9); placa(S, 3, .74, tela(600, 148, g => letras(g, 'PROMOÇÃO', 300, 78, 92, '#fff')), 0, 5.7, -3.81);
    const cs = ['#e2574c', '#f2b134', '#4f9d5f', '#4a86c8', '#b873c0', '#f4f4f8']; [-2.4, 2.4].forEach((x, q) => { [-1.4, 1.4].forEach(k => cano(S, .06, 3.3, '#5d6a7e', x + k, 1.65, -3)); const b = cano(S, .05, 2.8, '#5d6a7e', x, 3.25, -3); b.rotation.z = Math.PI / 2; for (let i = 0; i < 6; i++) { const X = x - 1.12 + i * .45, c = cs[(i + q * 2 + VR) % 6]; bloco(S, .36, 1.35, .7, c, X, 2.4, -3, .08); cano(S, .02, .2, '#555', X, 3.17, -3); } });
    bloco(S, 1.5, 4, .16, '#b9793f', 0, 2.3, -3.95); bloco(S, 1.2, 3.7, .1, luz('#cfe6f2', .35), 0, 2.3, -3.84, .03); [-3.6, 3.6].forEach((x, i) => { bloco(S, 1, .7, .8, '#fff', x, .35, -1.9); [0, 1, 2].forEach(k => bloco(S, .75, .13, .55, cs[(k + i * 3) % 6], x, .78 + k * .14, -1.9, .05)); });
  },
  posto_saude() {   // recepção do posto de saúde
    parede(V('#d8eeea', '#e4ecf6', '#eef0dc'), 'liso'); chao(V2('#dfe6e8', '#c9d8d4'), 'ladrilho'); bloco(S, 22, .35, .06, V('#4fae9d', '#4a86c8', '#6fae5a'), 0, 2.9, -3.98, .02); bloco(S, 4.4, .8, .14, V('#3f9d8c', '#3b74c6', '#5a9a48'), -.4, 5.4, -3.9); placa(S, 4.2, .74, tela(840, 148, g => letras(g, 'POSTO DE SAÚDE', 420, 78, 84, '#fff')), -.4, 5.4, -3.81);
    bloco(S, 2.9, 1.6, .9, '#fbfbfd', 1.9, .8, -3.1); bloco(S, 3.1, .14, 1.1, V('#4fae9d', '#4a86c8', '#6fae5a'), 1.9, 1.66, -3.05); bloco(S, .85, .6, .1, '#22252e', 2.3, 2.08, -3.2); bloco(S, 1.3, .6, .12, '#22252e', 2, 4.1, -3.88); placa(S, 1.2, .5, tela(300, 125, g => letras(g, 'SENHA 27', 150, 66, 56, '#ff8a5c')), 2, 4.1, -3.81);
    [-3.7, -2.55, -1.4].forEach(x => { bloco(S, 1, .14, .9, '#4a86c8', x, .85, -2.9, .06); bloco(S, 1, 1, .14, '#4a86c8', x, 1.55, -3.35, .06); [-.4, .4].forEach(k => cano(S, .04, .8, '#8d96a5', x + k, .4, -2.9)); }); bloco(S, 1.1, 1.5, .06, '#fff', -2.4, 4, -3.93); add(S, new THREE.SphereGeometry(.28, 18, 14), M('#e2574c'), -2.4, 4.1, -3.88).scale.z = .15; planta(4, -3);
  },
  sala() {
    parede(V('#cfe6d6', '#f3d9b8', '#d6d3ec', '#f2cfc8'), 'listra'); chao(V2('#c98f5a', '#a8734a'), 'tabua'); const [az, az2, az3] = V(['#5f74c4', '#7084d2', '#5265b0'], ['#3f8f7f', '#55a594', '#347a6c'], ['#d08a3a', '#e0a04f', '#b87630'], ['#8a5f9e', '#9f75b3', '#774f8a']);
    bloco(S, 4.6, .8, 1.5, az, 0, .55, -2.6); bloco(S, 4.6, 1.3, .5, az2, 0, 1.35, -3.3); [-2.45, 2.45].forEach(x => bloco(S, .5, 1.25, 1.6, az3, x, .62, -2.6)); [-1.3, 1.3].forEach((x, i) => { const q = bloco(S, .8, .8, .3, i ? '#f2b134' : '#e8694a', x, 1.3, -2.85, .14); q.rotation.z = i ? -.2 : .2; });
    bloco(S, 1.9, 1.5, .16, '#b9793f', -1.75, 4.6, -3.9); bloco(S, 1.6, 1.2, .1, '#f6ecd2', -1.75, 4.6, -3.8, .03); [[-.3, .55], [.3, .4]].forEach(([x, r]) => { const m = add(S, new THREE.ConeGeometry(r, r * 1.5, 4), M('#5a9b6e'), -1.75 + x, 4.05 + r * .7, -3.72); m.scale.z = .12; });
    if (V2(0, 1, 2) === 0) { bloco(S, 2.5, 1.5, .16, '#1d212b', 1.75, 4.6, -3.88); bloco(S, 2.3, 1.3, .06, luz('#33435f', .3), 1.75, 4.6, -3.79, .02); }   // TV
    else if (V2(0, 1, 2) === 1) { janela(1.75, 4.5, 1.7, 2); [-1.15, 1.15].forEach(k => bloco(S, .55, 2.7, .16, az2, 1.75 + k, 4.45, -3.72, .08)); }   // janela com cortina
    else [3.9, 5].forEach((y, j) => { bloco(S, 2.4, .12, .5, '#8a5a35', 1.75, y, -3.75, .03); for (let i = 0; i < 7; i++) bloco(S, .22, .55 + (i * 7 % 4) * .08, .32, ['#e2574c', '#f2b134', '#4f9d5f', '#4a86c8'][(i + j) % 4], .85 + i * .28, y + .38, -3.72, .03); });   // livros
    planta(-3.6, -2.3);
    cano(S, .05, 2.6, '#6b4a35', 3.7, 1.3, -2.6); cano(S, .55, .7, luz('#ffd98a', .55), 3.7, 2.8, -2.6, .34);
  },
  cozinha() {
    parede(V('#f3dcae', '#cfe5ea', '#f0cfc4', '#dfe8cf'), 'azulejo'); chao(V2('#d9a679', '#b7bcc6'), 'xadrez'); const [a1, a2] = V(['#4f9d8f', '#62b3a4'], ['#4a78b0', '#5f8ec6'], ['#b5533c', '#cb6a51'], ['#c98a3a', '#dda050']);
    bloco(S, 5.4, 1.5, 1.1, a1, -1.1, .75, -3.2); bloco(S, 5.6, .16, 1.25, '#f5efe2', -1.1, 1.58, -3.15); [-3.1, -1.9, -.1, 1.1].forEach(x => { bloco(S, .95, 1.1, .08, a2, x, .78, -2.62); bola(S, .06, '#f2c14b', x + .34, 1.05, -2.55); });
    bloco(S, 1.15, 1.2, .1, '#e9e9ee', -1, .78, -2.6); bloco(S, .85, .55, .08, '#22252e', -1, .7, -2.55); [-1.25, -.75].forEach(x => cano(S, .19, .05, '#22252e', x, 1.68, -3.1)); cano(S, .26, .38, '#d1453b', -1.25, 1.88, -3.1); cano(S, .29, .06, '#b5362e', -1.25, 2.08, -3.1);
    [-3.1, .7].forEach(x => { bloco(S, 1.7, 1.35, .7, a1, x, 4.35, -3.6); [-.42, .42].forEach(k => bloco(S, .76, 1.15, .08, a2, x + k, 4.35, -3.22)); }); janela(-1.2, 4.35, 1.5, 1.3);
    bloco(S, 1.6, 3.9, 1.3, V2('#eef1f5', '#d1453b', '#9fd3c7'), 2.7, 1.95, -3.1, .14); bloco(S, 1.62, .06, 1.32, '#b9c1cc', 2.7, 2.65, -3.1, .02); [3.1, 1.9].forEach(y => bloco(S, .09, .6, .12, '#8f98a5', 2.12, y, -2.4)); cano(S, .16, .5, '#8ecae6', .5, 1.9, -3.1, .12); bola(S, .16, '#e2574c', 1.05, 1.8, -3); bola(S, .16, '#f0a93b', 1.32, 1.8, -3.1);
  },
  restaurante() {
    parede(V('#e9b98a', '#a9cbb7', '#e8a79a', '#b9c3e0'), 'listra'); chao(V2('#a9683f', '#8a5a3c'), 'tabua'); const cd = V('#c8553d', '#3f7f6a', '#d9962f', '#4a6cb0');
    bloco(S, 3.2, 2.1, .14, '#7a4a2c', -1.4, 4.4, -3.92); placa(S, 2.95, 1.85, tela(640, 400, g => { g.fillStyle = '#23352c'; g.fillRect(0, 0, 640, 400); letras(g, 'CARDÁPIO', 320, 60, 62, '#ffd166'); ['PRATO DO DIA', 'SUCO', 'SOBREMESA'].forEach((x, i) => { letras(g, x, 50, 155 + i * 82, 42, '#fff', 'left'); letras(g, ['28', '9', '12'][i], 590, 155 + i * 82, 42, '#ffd166', 'right'); }); }), -1.4, 4.4, -3.83);
    janela(2.1, 4.2, 1.8, 1.9); [-2.7, 2.7].forEach(x => { cano(S, .12, 1.25, '#5b3a26', x, .62, -2.3); cano(S, .95, .14, '#fff4e2', x, 1.3, -2.3); cano(S, .36, .05, '#fff', x, 1.4, -2.2); bola(S, .2, '#c8553d', x, 1.44, -2.2).scale.y = .6; cano(S, .1, .4, '#8ecae6', x + .45, 1.58, -2.5, .13); [-1, 1].forEach(s => { bloco(S, .7, .12, .7, cd, x + s * 1.25, .8, -2.5); bloco(S, .12, 1, .7, cd, x + s * 1.58, 1.3, -2.5); cano(S, .07, .8, '#5b3a26', x + s * 1.25, .4, -2.5); }); });
    luminaria(-2.7, 5.7, -2); luminaria(2.7, 5.7, -2);
  },
  escritorio() {
    parede(V('#d3dde8', '#e9dcc6', '#cfe0d2', '#dcd2e6'), 'liso'); chao(V2('#8d9bb0', '#a88f74'), 'ladrilho'); const cad = V('#33415c', '#b5533c', '#3f8f7f', '#6f5796'); janela(-1.7, 4.3, 2.6, 2.4); janela(1.7, 4.3, 2.6, 2.4); [[-2.6, 1.1], [-2, 1.6], [-1.2, .9], [.9, 1.4], [1.7, 1], [2.5, 1.7]].forEach(([x, h]) => bloco(S, .55, h, .05, '#7f9cc0', x, 3.12 + h / 2, -3.84, .02));
    [-2, 2].forEach(x => { bloco(S, 3, .14, 1.2, '#c58b52', x, 1.45, -2.6); [-1.3, 1.3].forEach(k => bloco(S, .14, 1.4, 1, '#5d6a7e', x + k, .7, -2.6)); bloco(S, 1.3, .85, .1, '#22252e', x, 2.2, -2.8); bloco(S, 1.15, .7, .06, luz('#5fb0e8', .6), x, 2.2, -2.73, .02); cano(S, .06, .4, '#22252e', x, 1.65, -2.8); cano(S, .11, .22, '#e2574c', x + .95, 1.63, -2.4); bloco(S, .6, .05, .45, '#fff', x - .95, 1.55, -2.4, .02); bloco(S, .9, 1.1, .16, cad, x, 1, -1.75, .1); }); planta(0, -3.2);
  },
  onibus() {
    parede('#e4e8ee', 'liso'); chao('#77808f'); const [o1, o2, o3] = V(['#3a86c8', '#2f5fa8', '#3b74c6'], ['#3f9d6a', '#2f7a52', '#48ad78'], ['#d1553f', '#a83f2e', '#e06a52'], ['#7a5fb0', '#5f4892', '#8d72c4']); bloco(S, 22, 1.7, .5, o1, 0, .85, -3.75); bloco(S, 22, .2, .55, '#f2b134', 0, 1.75, -3.72);
    const fora = new THREE.Group(); S.add(fora); for (let i = 0; i < 26; i++) bloco(fora, .9 + ac() * .8, .8 + ac() * 1.3, .04, ['#9db7a1', '#d9a679', '#b7a0c4', '#8fb3cf'][i % 4], -9 + i * 1.6, 3.2, -3.9, .02); mexe.push(t => { fora.position.x = -((t * 1.8) % 6.4) * 1; });
    bloco(S, 22, 2.3, .03, luz('#a9dcf5', .4), 0, 3.6, -3.97, .01); for (let i = -4; i <= 4; i++) bloco(S, .34, 2.5, .2, '#e4e8ee', i * 2.3 + 1.15, 3.6, -3.8); bloco(S, 22, .3, .24, '#e4e8ee', 0, 4.9, -3.8); bloco(S, 22, .3, .24, '#e4e8ee', 0, 2.35, -3.8);
    [-3.3, -1.1, 1.1, 3.3].forEach(x => { bloco(S, 1.2, .3, 1, o2, x, .95, -2.6, .1); bloco(S, 1.2, 1.5, .28, o3, x, 1.7, -3.1, .12); bloco(S, .8, .35, .26, '#f2b134', x, 2.6, -3.1, .1); });
    const bar = cano(S, .07, 22, '#f2c14b', 0, 5.3, -1.6); bar.rotation.z = Math.PI / 2; [-2.2, 2.2].forEach(x => cano(S, .07, 5.3, '#f2c14b', x, 2.65, -1.6)); [-3.4, -1.1, 0, 1.1, 3.4].forEach((x, i) => { const g = new THREE.Group(); g.position.set(x, 5.3, -1.6); S.add(g); bloco(g, .1, .55, .05, '#333', 0, -.3, 0, .02); const a = add(g, new THREE.TorusGeometry(.17, .045, 10, 20), M('#333'), 0, -.7, 0); a.castShadow = false; mexe.push(t => { g.rotation.z = Math.sin(t * 2.2 + i * .3) * .13; }); });
    S.userData.sacode = 1;
  },
  rua() {
    cena.background = new THREE.Color(ceu()); chao('#c9c3b8', 'ladrilho'); const cc = V(['#f2b84b', '#e87f6a', '#6bb5c9', '#b48fd0'], ['#8cc084', '#f2d06b', '#e58fa8', '#6bb5c9'], ['#e58fa8', '#6bb5c9', '#f2b84b', '#8cc084'], ['#7fa8dc', '#8cc084', '#e87f6a', '#f2d06b']);
    casa(-3.5, 2.7, V2(3.9, 2.7), cc[0], '#b5533c'); casa(-.45, 2.9, V2(2.7, 3.9), cc[1], '#8a4b3a'); casa(2.9, 3, V2(4.1, 2.9), cc[2], '#b5533c'); casa(6.4, 2.8, 3, cc[3], '#8a4b3a'); casa(-6.8, 3, 3, cc[2], '#8a4b3a'); if (V2(0, 1)) carro(cc[3], -3.2, 0, -2.2).rotation.y = Math.PI / 2;
    arvore(V2(-2, 1), -2.3); arvore(4.4, -2.4); nuvem(-3, 9); nuvem(2.6, 10.4); cano(S, .07, 4.4, '#4a5160', 1.35, 2.2, -2.3); bloco(S, .5, .3, .5, luz('#fff2c4', .5), 1.35, 4.5, -2.3); bloco(S, 24, .22, .4, '#e9e4da', 0, .06, 2.6);
  },
  rua_chuva() {
    cena.background = new THREE.Color('#1c2745'); chao('#39425c'); for (let i = 0; i < 9; i++) { const h = 4 + ac() * 5, x = -8 + i * 2; bloco(S, 1.85, h, 1.4, ['#2b3658', '#34416a', '#27314f'][i % 3], x, h / 2, -5.4); for (let a = 0; a < 3; a++) for (let b = 0; b < h / .8 - 1; b++) if (ac() > .45) bloco(S, .3, .4, .06, luz('#ffd98a', .8), x - .5 + a * .5, .9 + b * .8, -4.68, .02); }
    [[-3.6, V('#c8453b', '#4a86c8', '#f4f4f8')], [-.1, V2('#e0b23c', '#5fae6a')], [3.5, V('#4a86c8', '#e0b23c', '#c8453b')]].forEach(([x, c]) => { const k = carro(c, x, 0, -2.7); k.rotation.y = .5; }); cano(S, .07, 5.4, '#8a93a8', -1.9, 2.7, -2); bola(S, .28, luz('#ffe9a8', 1.6), -1.9, 5.5, -2);
    const n = 170, pos = new Float32Array(n * 6), gt = [...Array(n)].map(() => [(ac() - .5) * 11, ac() * 12, -3 + ac() * 6]), geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); S.add(new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: '#cfe3ff', transparent: true, opacity: .55 })));
    mexe.push(t => { gt.forEach(([x, y, z], i) => { const Y = ((y - t * 13) % 12 + 12) % 12; pos.set([x, Y, z, x - .06, Y + .55, z], i * 6); }); geo.attributes.position.needsUpdate = true; });
  },
  escola() {
    parede(V('#f6e3a8', '#cfe3ef', '#d9ecd0', '#f3d3c4'), 'liso'); chao(V2('#c98f5a', '#c4bba9'), V2('tabua', 'ladrilho')); bloco(S, 5.2, 2.6, .16, '#8a5a35', -.5, 4.2, -3.92); placa(S, 4.9, 2.3, tela(1024, 480, g => { g.fillStyle = '#2f6b4f'; g.fillRect(0, 0, 1024, 480); letras(g, '2 + 3 = 5', 60, 130, 96, '#f3f7ee', 'left'); letras(g, 'A  B  C', 960, 330, 110, '#ffd9a0', 'right'); g.strokeStyle = '#f3f7ee'; g.lineWidth = 9; g.beginPath(); g.arc(210, 330, 80, 0, 7); g.stroke(); g.beginPath(); g.moveTo(360, 410); g.lineTo(450, 250); g.lineTo(540, 410); g.closePath(); g.stroke(); }), -.5, 4.2, -3.82);
    const rel = cano(S, .55, .12, '#fff', 3.3, 4.9, -3.9); rel.rotation.x = Math.PI / 2; bloco(S, .07, .4, .05, '#222', 3.3, 5.05, -3.8, .02); bloco(S, .3, .07, .05, '#222', 3.42, 4.9, -3.8, .02);
    [-3, -1, 1, 3].forEach((x, i) => { bloco(S, 1.35, .12, .8, '#e0a765', x, 1.25, -2.2); [-.55, .55].forEach(k => cano(S, .05, 1.2, '#5d6a7e', x + k, .6, -2.2)); bloco(S, .9, .9, .12, ['#4f8fd0', '#e2674c', '#5fae6a', '#f2b134'][i], x, 1.35, -2.85); bloco(S, .5, .07, .38, ['#e2574c', '#4f8fd0', '#f2b134', '#5fae6a'][i], x + .2, 1.35, -2.2, .02); });
  },
  mercado() {
    parede(V('#dfe9ee', '#f3e6c8', '#dcebd6'), 'liso'); chao('#e3e0d8', V2('xadrez', 'ladrilho')); const cs = ['#e2574c', '#f2b134', '#4f9d5f', '#4a86c8', '#b873c0', '#f07f3c', '#48b3a8'];
    [-3.2, 1.05].forEach((x0, p) => { bloco(S, 4, 5.2, .9, '#8d9bb0', x0, 2.6, -3.6); for (let y = 0; y < 4; y++) { bloco(S, 4, .12, 1.15, '#f4f6f9', x0, .5 + y * 1.25, -3.3, .03); for (let i = 0; i < 7; i++) { const c = cs[(i + y * 3 + p * 2 + (i >> 1)) % 7], x = x0 - 1.68 + i * .56, Y = .56 + y * 1.25; (y + p) % 2 ? cano(S, .2, .72, c, x, Y + .36, -3) : bloco(S, .44, .85, .4, c, x, Y + .42, -3); if ((y + p) % 2) cano(S, .11, .14, '#fff', x, Y + .78, -3); else bloco(S, .3, .22, .03, '#fff', x, Y + .45, -2.79, .01); } } });
    bloco(S, 3, .75, .14, V('#d1453b', '#3f8f5a', '#3b74c6'), 0, 6.1, -3.2); placa(S, 2.9, .7, tela(580, 140, g => letras(g, 'OFERTAS', 290, 74, 96, '#fff')), 0, 6.1, -3.1); bloco(S, 1.7, 1.45, 1, '#4f9d5f', 3.9, .72, -2.2); bloco(S, 1.9, .14, 1.2, '#22252e', 3.9, 1.5, -2.2);
  },
};

// ------------------------------------------------------------------ gente
// Cada expressão: [inclinação da sobrancelha (+ = brava), altura dela, sorriso (- = triste), tamanho do olho, boca aberta parada]
const CARA = { neutro: [0, 0, .25, 1, 0], bravo: [.42, -.03, -.7, .85, 0], triste: [-.38, .02, -.9, .85, 0], surpreso: [-.1, .11, 0, 1.25, .55], feliz: [-.08, .03, 1, 1, 0], desconfiado: [.16, .02, -.25, .72, 0] };
const VOCE = { pele: '#f4f4f8', roupa: '#dfe1ec', calca: '#cfd2e0', cabelo: '#f4f4f8', voce: 1 };
const DX = () => massa ? 1.75 : plast ? 1.9 : 1.65;   // distância entre uma pessoa e outra

function pessoaRecorte(p, i) {   // cenario3d: o desenho dos bonecos do robo/encena, em pé no lugar 3D
  const G = new THREE.Group(); S.add(G); const HP = 2.6, WP = 2.1, PX = 260, E = 1.6, c = document.createElement('canvas'); c.width = WP * PX; c.height = HP * PX;
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; const geo = new THREE.PlaneGeometry(WP, HP); geo.translate(0, HP / 2, 0);
  const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: t, transparent: true, alphaTest: .02, toneMapped: false })); m.castShadow = true; m.customDepthMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: t, alphaTest: .5 }); m.scale.setScalar(E); m.position.y = -.1; G.add(m);
  const cab = { coque: 'coque', longo: 'longo', curto: 'curto', black: 'cacheado', careca: 'careca' }[p.estilo] || 'careca', k = p.crianca ? .84 : 1;
  const v = { n: i * 1.3, tam: 1, pele: p.pele, cor: p.roupa, calca: p.voce ? '#cfd2e0' : '#33405f', corCabelo: p.cabelo, cabelo: cab, mulher: p.mulher && p.estilo !== 'black', roupa: p.gravata ? (p.roupa === '#fafafa' ? 'colete' : 'terno') : 'camisa', oculos: p.oculos, barba: p.barba, sem_rosto: p.voce };
  if (v.roupa === 'colete') v.cor = '#2f2f3a';
  const humor = { desconfiado: 'neutro' }[p.expr] || p.expr || 'neutro', g = c.getContext('2d'), FZ = BONECOS.fazer, lado = p.x > .1 ? -1 : 1;
  const parada = { bravo: 'cruza', desconfiado: 'pensa', surpreso: 'assusta', triste: 'parado', feliz: 'parado', neutro: 'parado' }[p.expr] || 'parado';
  G.scale.setScalar(k);
  return { G, p, k, move(t2, boca) {
    const fala = p.fala, pose = Object.assign({}, (fala ? FZ.conversa : FZ[parada])(t2 + i)); delete pose.fala; delete pose.treme; if (parada === 'assusta' && !fala) pose.y = 0; if (!fala) pose.olho = lado * (p.olha || 0) || pose.olho || 0;
    pose.abre = fala ? boca * .75 : p.expr === 'surpreso' ? .5 : 0;
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, c.width, c.height); g.translate(c.width / 2, c.height - .1 * PX); g.scale(PX, PX); BONECOS.desenhar(g, v, pose, humor, t2, null); t.needsUpdate = true; m.scale.x = E * lado;
  } };
}

function pessoaModelada(p, i) {   // plastico e massinha: boneco de verdade, em 3D
  const G = new THREE.Group(); S.add(G); const [tw, th, td, bw, lh] = plast ? [1.2, 1.2, .62, .5, 1.2] : [1.05, 1.15, .8, .38, .85];
  const { pele, roupa } = p, calca = p.calca || '#2f3a55', x = CARA[p.expr] || CARA.neutro, k = p.crianca ? .82 : 1;
  [-1, 1].forEach(s => { bloco(G, tw / 2 - .02, lh, td * .98, calca, s * tw / 4, lh / 2, 0); bloco(G, tw / 2, .22, td + .16, p.voce ? '#d9dbe6' : '#2b2b34', s * tw / 4, .11, .07); });
  const T = new THREE.Group(); T.position.y = lh; G.add(T); bloco(T, tw, th, td, roupa, 0, th / 2, 0, massa ? .35 : .08);
  if (p.gravata) { bloco(T, .16, .7, .08, '#2a2a36', 0, th * .55, td / 2 + .01, .04); bloco(T, .2, .16, .1, '#2a2a36', 0, th - .14, td / 2 + .02, .05); if (roupa !== '#fafafa') [-1, 1].forEach(s => { const l = bloco(T, .16, .55, .05, '#fff', s * .17, th - .33, td / 2 - .005, .02); l.rotation.z = s * -.45; }); }
  const cl = plast ? 1.15 : .95, br = [-1, 1].map(s => { const j = new THREE.Group(); j.position.set(s * (tw / 2 + bw / 2), th - .12, 0); T.add(j); bloco(j, bw, cl * .55, Math.min(td, bw + .06), roupa, 0, -cl * .275 + .1, 0); bloco(j, bw - .03, cl * .5, Math.min(td, bw), pele, 0, -cl * .74 + .1, 0); return j; });
  const H = new THREE.Group(); H.position.y = th; T.add(H); const cy = plast ? .53 : .72, zf = plast ? .435 : .64, ex = plast ? .2 : .25, cab = M(p.cabelo);
  if (plast) cano(H, .2, .2, pele, 0, .05, 0); const cabeca = add(H, plast ? new RoundedBoxGeometry(.92, .86, .86, 8, .3) : new THREE.SphereGeometry(.72, 40, 30), M(pele), 0, cy, 0); if (massa) { cabeca.scale.set(1, .95, .92); [-1, 1].forEach(s => bola(H, .14, pele, s * .71, cy, 0)); }
  let olhos = [], boca, sorriso;
  if (!p.voce) {
    if (p.estilo === 'black') for (let n = 0; n < 30; n++) { const a = n * 2.4, q = n / 30; bola(H, plast ? .24 : .33, cab, Math.cos(a) * (plast ? .46 : .62) * Math.sqrt(1 - q * q * .8), cy + .08 + q * (plast ? .5 : .75), -.2 + Math.sin(a) * (plast ? .32 : .4) * (1 - q * .4)); }
    else if (p.estilo !== 'careca') {
      if (plast) { add(H, new RoundedBoxGeometry(1.02, .32, .98, 5, .15), cab, 0, cy + .42, -.03); add(H, new RoundedBoxGeometry(1.02, .7, .5, 5, .16), cab, 0, cy + .18, -.27); } else { const c = add(H, new THREE.SphereGeometry(.77, 30, 20, 0, 7, 0, 1.25), cab, 0, cy + .03, -.06); c.rotation.x = -.22; }
      if (p.estilo === 'curto') for (let n = 0; n < (plast ? 3 : 6); n++) { if (plast) { const c = add(H, new RoundedBoxGeometry(.36, .26, .3, 4, .1), cab, -.3 + n * .29, cy + .52, .32); c.rotation.z = .3 - n * .2; } else bola(H, .24, cab, -.42 + n * .17, cy + .6 + Math.sin(n * 2) * .04, .22); }
      if (p.estilo === 'longo') { bloco(H, plast ? 1.1 : 1.5, plast ? 1.35 : 1.5, .42, cab, 0, cy - .2, plast ? -.36 : -.42, .2); [-1, 1].forEach(s => bloco(H, .2, plast ? .95 : 1, .4, cab, s * (plast ? .53 : .72), cy - .12, -.1, .1)); if (massa) [-1, 1].forEach(s => { const f = bola(H, .32, cab, s * .33, cy + .52, .36); f.scale.set(1.25, .6, .7); f.rotation.z = -s * .5; }); }
      if (p.estilo === 'coque') { bola(H, plast ? .27 : .34, cab, 0, cy + (plast ? .74 : .95), -.12); if (massa) [-1, 1].forEach(s => { const f = bola(H, .3, cab, s * .33, cy + .55, .34); f.scale.set(1.25, .55, .7); f.rotation.z = -s * .5; }); }
    }
    const branco = new THREE.MeshStandardMaterial({ color: '#fff', roughness: .3 }), preto = new THREE.MeshStandardMaterial({ color: '#1c1512', roughness: .2 }), es = plast ? .085 : .155;
    olhos = [-1, 1].map(s => { const o = new THREE.Group(); o.position.set(s * ex, cy + .04, zf); H.add(o); if (massa) { add(o, new THREE.SphereGeometry(es, 18, 14), branco, 0, 0, -.03).scale.z = .6; o.userData.pup = add(o, new THREE.SphereGeometry(es * .5, 14, 10), preto, 0, 0, .05); } else { const e = add(o, new THREE.SphereGeometry(es, 18, 14), preto); e.scale.set(1, 1.35, .3); add(o, new THREE.SphereGeometry(.028, 10, 8), branco, .03, .05, .025); } return o; });
    const cs = p.estilo === 'careca' || !p.cabeloClaro ? cab : M('#8f8f98');
    [-1, 1].forEach(s => { const o = add(H, new RoundedBoxGeometry(plast ? .24 : .3, .065, .07, 3, .03), cs, s * ex, cy + (plast ? .22 : .28) + x[1] + (p.expr === 'desconfiado' && s > 0 ? .08 : 0), zf + .02); o.rotation.z = s * x[0]; });
    if (p.oculos) { [-1, 1].forEach(s => { const o = add(H, new THREE.TorusGeometry(plast ? .15 : .2, .025, 10, 28), preto, s * ex, cy + .03, zf + .08); o.castShadow = false; }); bloco(H, .12, .035, .035, preto, 0, cy + .05, zf + .1, .01); }
    if (p.barba) { if (plast) add(H, new RoundedBoxGeometry(.96, .3, .5, 5, .14), cab, 0, cy - .33, .2); else for (let n = 0; n < 9; n++) { const a = -1.1 + n * .275; bola(H, .17, cab, Math.sin(a) * .56, cy - .42 + Math.abs(a) * .2, Math.cos(a) * .5); } }
    const by = cy - (plast ? .2 : .27), bz = zf + (p.barba ? (plast ? .03 : .1) : .02), vinho = new THREE.MeshStandardMaterial({ color: '#6b1a22', roughness: .8 });
    boca = add(H, new THREE.SphereGeometry(plast ? .1 : .13, 18, 12), vinho, 0, by, bz); boca.castShadow = false;
    // boca fechada: um risquinho curvo (sorriso ou tristeza)
    const w = plast ? .13 : .17, q = x[2] * .07; sorriso = add(H, new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(new THREE.Vector3(-w, q, 0), new THREE.Vector3(0, -q, .03), new THREE.Vector3(w, q, 0)), 14, .022, 8), vinho, 0, by, bz + (plast ? .005 : .02)); sorriso.castShadow = false;
  }
  G.scale.setScalar(k);
  return { G, p, k, move(t, vz) {
    const q = t + i * 1.7, f = p.fala ? 1 : 0, bravo = p.expr === 'bravo', susto = p.expr === 'surpreso', ab = f ? vz : x[4], pisca = (q % 3.1) < .12;
    T.rotation.z = Math.sin(q * 1.6) * .015; T.scale.y = 1 + Math.sin(q * 2.2) * .008;
    H.rotation.set((f ? Math.sin(t * 7) * .05 : p.expr === 'triste' ? .2 : 0), (p.olha || 0) * .32, f ? Math.sin(t * 5) * .06 : Math.sin(q) * .025 + (p.expr === 'desconfiado' ? .1 : 0));
    const g = f ? .35 + .65 * vz : 0, alto = susto && !f ? suave(t / .35) : 0, cint = bravo && !f ? 1 : 0;
    br[0].rotation.set(-.08 - f * .35 - alto * .9 - cint * .35, 0, -.08 - f * (.2 + Math.sin(t * 5) * .1) - alto * .25 + cint * -.35);
    br[1].rotation.set(-.08 - f * (.75 + Math.sin(t * 6) * .2) - g * .15 - alto * .9 - cint * .35, 0, .08 + f * (.25 + Math.sin(t * 5 + 1) * .12) + alto * .25 + cint * .35);
    if (!boca) return; boca.visible = ab > .17; sorriso.visible = !boca.visible; boca.scale.set(1.25 - ab * .25, .25 + ab * .85, .25);
    olhos.forEach(o => { o.scale.setScalar(x[3]); if (pisca) o.scale.y = .1; if (o.userData.pup) o.userData.pup.position.x = (p.olha || 0) * .045; });
  } };
}

// ------------------------------------------------------------------ o objeto da história em close (os do catalogo.json)
const OBJETOS = {
  envelope_dinheiro(g) { for (let i = 0; i < 4; i++) { const n = bloco(g, 1.5, .8, .04, ['#7cc48a', '#6ab37a'][i % 2], -.2 + i * .13, 1.15 + i * .06, -.03 - i * .05, .02); n.rotation.z = .12 - i * .08; placa(g, .5, .5, tela(128, 128, c => { c.beginPath(); c.arc(64, 64, 56, 0, 7); c.fillStyle = '#e9f7ec'; c.fill(); letras(c, '$', 64, 68, 86, '#3d8a50'); }), -.2 + i * .13, 1.3 + i * .06, 0 - i * .05); } bloco(g, 2.1, 1.35, .16, '#c99a62', 0, .68, .08, .05); const v = bloco(g, 1.45, .05, .05, '#a87a45', -.5, .95, .18, .02); v.rotation.z = -.65; const w = bloco(g, 1.45, .05, .05, '#a87a45', .5, .95, .18, .02); w.rotation.z = .65; },
  celular(g) { bloco(g, 1.25, 2.4, .16, '#20232c', 0, 1.2, 0, .1); placa(g, 1.1, 2.2, tela(330, 660, c => { c.fillStyle = '#e8f0f6'; c.fillRect(0, 0, 330, 660); c.fillStyle = '#3b74c6'; c.fillRect(0, 0, 330, 90); letras(c, 'MENSAGENS', 165, 48, 38, '#fff'); [[20, 120, 210, '#fff'], [90, 215, 220, '#bfe8c4'], [20, 310, 250, '#fff'], [130, 405, 180, '#bfe8c4'], [20, 500, 190, '#fff']].forEach(([x, y, w, k]) => { c.fillStyle = k; c.beginPath(); c.roundRect(x, y, w, 74, 20); c.fill(); c.fillStyle = 'rgba(40,50,70,.35)'; c.fillRect(x + 20, y + 20, w - 50, 11); c.fillRect(x + 20, y + 44, w - 90, 11); }); }), 0, 1.2, .09); },
  carteira(g) { bloco(g, 1.2, .5, .04, '#7cc48a', .1, 1.4, -.05, .02); bloco(g, 1.1, .5, .05, '#4a86c8', -.15, 1.25, .02, .04); bloco(g, 2.1, 1.35, .28, '#7a4a2c', 0, .68, .1, .12); bloco(g, .5, .4, .1, '#5e371f', .85, .7, .25, .05); bola(g, .08, '#f2c14b', .75, .7, .32); },
  chave(g) { add(g, new THREE.TorusGeometry(.38, .06, 12, 30), M('#b9c1cc', { metalness: .5 }), 0, 2, 0); [-1, 1].forEach(s => { const k = new THREE.Group(); k.position.set(s * .15, 1.65, s * .06); k.rotation.z = s * .3; g.add(k); add(k, new THREE.TorusGeometry(.26, .1, 12, 26), M(s > 0 ? '#f2c14b' : '#c3cbd6', { metalness: .4 }), 0, -.2, 0); bloco(k, .16, 1.05, .1, M(s > 0 ? '#f2c14b' : '#c3cbd6', { metalness: .4 }), 0, -.95, 0, .03); [-.75, -1.05, -1.35].forEach(y => bloco(k, .22, .11, .1, M(s > 0 ? '#f2c14b' : '#c3cbd6', { metalness: .4 }), .14, y, 0, .02)); }); },
  bolo(g) { cano(g, 1.35, .1, '#f4f6f9', 0, .05, 0); cano(g, 1.1, .7, '#e8a5b8', 0, .45, 0); cano(g, 1.14, .16, '#fff5ee', 0, .85, 0); cano(g, .72, .55, '#e8a5b8', 0, 1.2, 0); cano(g, .76, .14, '#fff5ee', 0, 1.5, 0); for (let i = 0; i < 12; i++) bola(g, .11, '#d1453b', Math.cos(i * .5236) * .97, .98, Math.sin(i * .5236) * .97); [-.35, 0, .35].forEach((x, i) => { cano(g, .05, .45, ['#4a86c8', '#f2b134', '#5fae6a'][i], x, 1.78, 0); const f = bola(g, .08, luz('#ffb02e', 1.6), x, 2.1, 0); mexe.push(t => f.scale.set(1, 1.5 + Math.sin(t * 13 + i) * .25, 1)); }); },
  conta(g) { bloco(g, 1.75, 2.3, .1, '#22252e', 0, 1.15, -.04, .06); placa(g, 1.55, 2.1, tela(400, 540, c => { c.fillStyle = '#fffdf6'; c.fillRect(0, 0, 400, 540); letras(c, 'CONTA', 200, 56, 60, '#22252e'); c.fillStyle = 'rgba(40,40,60,.35)'; for (let i = 0; i < 5; i++) { c.fillRect(36, 120 + i * 52, 190, 13); c.fillRect(300, 120 + i * 52, 64, 13); } c.fillStyle = '#22252e'; c.fillRect(30, 390, 340, 6); letras(c, 'TOTAL', 36, 460, 58, '#22252e', 'left'); letras(c, '$$', 364, 460, 62, '#d1453b', 'right'); }), 0, 1.15, .03); },
  presente(g) { bloco(g, 1.7, 1.4, 1.5, '#d1453b', 0, .7, 0, .06); bloco(g, 1.85, .35, 1.65, '#e2574c', 0, 1.5, 0, .06); bloco(g, .3, 1.72, 1.7, '#ffd166', 0, .86, 0, .02); bloco(g, 1.9, 1.72, .3, '#ffd166', 0, .86, 0, .02); [-1, 1].forEach(s => { const l = add(g, new THREE.TorusGeometry(.28, .1, 12, 24), M('#ffd166'), s * .3, 1.95, 0); l.rotation.z = s * .5; l.scale.y = .7; }); },
};

// ------------------------------------------------------------------ "sou obrigado?": a pista vista de trás e do alto, com o seu carro (azul)
function pista(jeito) {
  cena.background = new THREE.Color('#141b33'); add(S, new THREE.BoxGeometry(60, .2, 120), M('#24543a'), 0, -.12, -30); add(S, new THREE.BoxGeometry(7.4, .2, 120), M('#3a3f4c'), 0, -.05, -30);
  const f = new THREE.Group(); S.add(f); for (let i = 0; i < 34; i++) { bloco(f, .16, .04, 1.6, luz('#f4f4f4', .5), 0, .07, 14 - i * 3.6, .01); } [-3.4, 3.4].forEach(x => bloco(S, .14, .04, 120, luz('#f2c14b', .5), x, .07, -30, .01));
  const p = new THREE.Group(); S.add(p); for (let i = 0; i < 12; i++) [-1, 1].forEach(s => { cano(p, .07, 4, '#8a93a8', s * 4.6, 2, 8 - i * 9); bola(p, .3, luz('#ffe9a8', 1.6), s * 4.2, 4, 8 - i * 9); }); mexe.push(t => { f.position.z = (t * 9) % 3.6; p.position.z = (t * 9) % 9; });
  const meu = carro('#2f6fe0', -1.75, 0, 0, -1), outro = carro('#d8362f', -1.75, 0, 6, -1);
  const tag = new THREE.Sprite(new THREE.SpriteMaterial({ map: tela(256, 96, g => { g.fillStyle = '#ffd600'; g.beginPath(); g.roundRect(2, 2, 252, 92, 20); g.fill(); letras(g, 'VOCÊ', 128, 52, 64, '#000'); }), depthTest: false })); tag.scale.set(1.7, .64, 1); meu.add(tag); tag.position.y = 2.2;
  const fr = [-1, 1].map(s => bola(outro, .24, luz('#ffffff', 3), s * .55, .66, -1.75));
  return (t, T) => { meu.position.x = -1.75 + Math.sin(t * 3.1) * .03; const k = suave(t / Math.max(.1, T)); outro.position.set(jeito === 2 ? 1.75 : -1.75, 0, jeito === 0 ? 9 - 4.6 * k : jeito === 1 ? 4 + Math.sin(t * 2) * .1 : .8 - k * 1.2); fr.forEach(o => { o.visible = jeito === 1 && Math.floor(t * 2.5) % 2 === 0; }); };
}

// ------------------------------------------------------------------ a cena
// c = { estilo, cenario, plano: aberto|dupla|close|reacao|objeto|pista, gente: [{…aparência, expr, fala, x}], objeto, jeito, dur }
window.MONTA = c => {
  EST = c.estilo; plast = EST === 'plastico'; massa = EST === 'massinha'; dese = EST === 'cenario3d'; sem = 5 + (c.variante || 0) % 97; mexe = []; VR = (c.variante || 0) % 24; LADO = c.plano !== 'pista' && VR % 5 > 2 ? -1 : 1;
  if (!R) {
    R = new THREE.WebGLRenderer({ canvas: document.getElementById('c'), antialias: true, preserveDrawingBuffer: true }); R.setPixelRatio(1); R.setSize(L, A, false); R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFSoftShadowMap;
    dedo = tela(256, 256, g => { g.fillStyle = '#808080'; g.fillRect(0, 0, 256, 256); for (let i = 0; i < 420; i++) { const x = ac() * 256, y = ac() * 256, r = 6 + ac() * 22, q = g.createRadialGradient(x, y, 0, x, y, r), k = ac() > .5 ? 255 : 0; q.addColorStop(0, `rgba(${k},${k},${k},.22)`); q.addColorStop(1, `rgba(${k},${k},${k},0)`); g.fillStyle = q; g.fillRect(x - r, y - r, 2 * r, 2 * r); } }); dedo.wrapS = dedo.wrapT = THREE.RepeatWrapping;   // marcas de dedo na massinha
  }
  cena = new THREE.Scene(); S = new THREE.Group(); cena.add(S); S.userData.tarde = c.hora === 'tarde'; cena.background = new THREE.Color('#bfe0d0'); cam = new THREE.PerspectiveCamera(FOV, L / A, .1, 140);
  const noite = c.cenario === 'rua_chuva' || c.plano === 'pista';
  cena.add(new THREE.HemisphereLight(noite ? '#a9b8ff' : '#ffffff', '#a08870', noite ? 1.5 : dese ? 2 : 1.7)); const sol = new THREE.DirectionalLight(noite ? '#c3d0ff' : c.hora === 'tarde' ? '#ffd0a0' : '#fff3dc', noite ? 1.6 : 2.3); sol.position.set(4, 8, 7); sol.castShadow = true; sol.shadow.mapSize.set(2048, 2048); sol.shadow.radius = 5; sol.shadow.bias = -.0006; sol.shadow.normalBias = .03; Object.assign(sol.shadow.camera, { left: -8, right: 8, top: 9, bottom: -5 }); cena.add(sol);
  const abre = 2 * Math.tan(FOV * Math.PI / 360), D = larg => larg / (L / A) / abre;   // distância para caber essa largura na tela
  let anda = () => {}, camera, gente = [];
  if (c.plano === 'pista') { anda = pista(c.jeito || 0); camera = z => { cam.position.set(-.3 - z * .8, 8.6, 17 - z); cam.lookAt(-.7, .4, -.5); }; }
  else {
    (LUGARES[c.cenario] || LUGARES.sala)();
    if (c.plano === 'objeto') {
      const g = new THREE.Group(); g.position.set(0, 1.3, 1.2); S.add(g); cano(S, 2.1, .16, '#a9683f', 0, 1.22, 1.2); cano(S, .2, 1.2, '#7a4a2c', 0, .6, 1.2); (OBJETOS[c.objeto] || OBJETOS.celular)(g);
      anda = t => { const e = suave(t / .4); g.scale.setScalar(.8 + .2 * e); g.rotation.y = Math.sin(t * .9) * .35; }; camera = z => { const d = D(3.7 - z * .3); cam.position.set(.3, 4, d + 1.2); cam.lookAt(0, 2.15, 1.2); };
    } else {
      const n = c.gente.length, dx = DX() * (n > 3 ? .86 : 1);
      gente = c.gente.map((p, i) => { const q = Object.assign({}, p, p.voce ? VOCE : {}, { x: (i - (n - 1) / 2) * dx }); const P = (dese ? pessoaRecorte : pessoaModelada)(q, i); P.G.position.set(q.x, 0, 0); if (!dese) P.G.rotation.y = -q.x * .16; return P; });
      const perto = c.plano === 'close' || c.plano === 'reacao', k = perto && gente[0] ? gente[0].k : 1;
      const larg = perto ? (massa ? 2.9 : 2.7) * k : c.plano === 'dupla' ? Math.max(3.7, n * dx + .35) : Math.max(4.9, n * dx + .8), H = larg / (L / A), alvo = perto ? (massa ? 2.7 : 2.85) * k - .05 * H : c.plano === 'dupla' ? .2 * H + .35 : .215 * H;
      camera = z => { const d = D(larg) * (1 - .05 * z); cam.position.set((z - .5) * .5, alvo + (perto ? .15 : .7), d); cam.lookAt(0, alvo, 0); };
    }
  }
  window.FOTO = (t, boca) => {
    mexe.forEach(f => f(t)); anda(t, c.dur); gente.forEach(P => P.move(t, boca)); camera(suave(t / Math.max(.1, c.dur)));
    if (S.userData.sacode) cam.position.y += Math.sin(t * 9) * .02;
    if (massa) dedo.offset.set((Math.floor(t * 8) * .37) % 1 * .06, 0);   // a massa "respira" um pouquinho a cada foto
    R.render(cena, cam); return R.domElement.toDataURL('image/jpeg', .9);
  };
  return true;
};
window.LUGARES = Object.keys(LUGARES); window.OBJETOS = Object.keys(OBJETOS); window.PRONTO = 1;
