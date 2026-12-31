// ⚖️ "Teste da regra" (31/12/2026, aprovado pelo Igor a partir do piloto do chinelo): o formato da BALANÇA-JUÍZA.
// Dois bonecos discutem na rua; a balança cai do céu com a LEI; a regra vira de 2 a 4 TESTES (objeto + ação + veredito); tudo volta ao começo.
// A IA escreve as falas e escolhe objeto e ação de uma lista fechada; o código confere (validar), marca os tempos e monta o vídeo (filmar).
// Quem desenha é o historias/juiza3d.js. Falhou qualquer coisa na filmagem: robo/historias.js desenha a mesma história em 2D, com as mesmas vozes.
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const c = require('./comum');
const TEMPLATE = 'teste_da_regra';
const VEREDITOS = ['pode', 'nao_pode', 'depende'];
// lugar da briga → cenário do desenho 2D (a reserva)
const LUGARES = { casa: 'quintal', predio: 'portaria', mercado: 'mercado', loja: 'loja', restaurante: 'restaurante', escritorio: 'escritorio' };
// nome → o que a IA lê. Cada um tem uma função de mesmo nome em historias/juiza3d.js → OBJ (o teste confere)
const OBJETOS = { chinelo: 'chinelo de dedo', sandalia: 'sandália presa no calcanhar', salto: 'sapato de salto alto', pe_descalco: 'pé sem calçado (só com a ação pisa)', carro: 'carro', bicicleta: 'bicicleta',
  braco: 'braço para fora da janela do carro', buzina: 'buzina', celular: 'celular', dinheiro: 'notas de dinheiro', cartao: 'cartão do banco', conta: 'conta do restaurante, nota ou recibo', contrato: 'contrato ou documento',
  sacola: 'sacola de compras', carrinho: 'carrinho de supermercado', caixa: 'caixa de entrega ou encomenda', presente: 'presente', roupa: 'camiseta com etiqueta', caixa_som: 'caixa de som', cachorro: 'cachorro',
  relogio: 'relógio (prazo ou horário)', porta: 'porta', cadeira: 'cadeira', lixeira: 'lixeira', copo: 'copo de bebida', prato: 'prato de comida', mala: 'mala de viagem', chave: 'chave' };
const PES = ['chinelo', 'sandalia', 'salto', 'pe_descalco'];
const ACOES = { pisa: 'pisa no pedal do carro (só chinelo, sandalia, salto ou pe_descalco)', entra: 'entra e fica (serve para tudo)', sai: 'entra, para e vai embora', devolve: 'vai embora e volta (troca, devolução)',
  cai: 'cai do alto e quica', pula: 'fica pulando, agitado', treme: 'treme e solta ondas de barulho', cresce: 'vai crescendo (valor, abuso)', multiplica: 'vira três (cobrança em dobro, repetição)', barrado: 'uma cancela desce e barra a passagem' };
const limpa = x => String(x == null ? '' : x).replace(/\s+/g, ' ').trim();
const frasesDe = t => limpa(t).split(/(?<=[.!?]["”]?)\s+/).filter(Boolean), palavras = t => limpa(t).split(' ').filter(Boolean);

// ------------------------------------------------------------------ o que a IA recebe e devolve
const S = { type: 'STRING' }, O = (properties, required = Object.keys(properties)) => ({ type: 'OBJECT', properties, required }), L = (items, minItems, maxItems) => ({ type: 'ARRAY', items, minItems, maxItems }), E = lista => ({ type: 'STRING', enum: lista });
function esquema(personagens) {
  const teste = O({ nome: S, objeto: E(Object.keys(OBJETOS)), acao: E(Object.keys(ACOES)), texto: S, veredito: E(VEREDITOS), placa: S, medida: S }, ['nome', 'objeto', 'acao', 'texto', 'veredito', 'placa']);
  return O({ titulo: S, capa: S, capa_caixa: S, descricao: S, hashtags: L(S, 3, 5), lugar: E(Object.keys(LUGARES)), elenco: L(O({ personagem: E(personagens), nome: S }), 2, 2), cenas: L(O({ texto: S }), 3, 3),
    placas: L(O({ texto: S, veredito: E(VEREDITOS) }), 1, 2), briga: L(O({ personagem: E(personagens), placa: S }), 2, 2),
    lei: O({ codigo: S, artigo: S, resumo: S, regras: L(S, 1, 2), pena: S, texto: S, busca: S }), testes: L(teste, 2, 4),
    volta: O({ texto: S, personagem: E(personagens), objeto: E(Object.keys(OBJETOS)) }, ['texto', 'personagem']), pergunta: O({ fala: S, opcoes: L(S, 2, 2) }) });
}
const EXEMPLO = `EXEMPLO (só o nível; NÃO copie o tema):
cenas: 1 "Dirigir de chinelo dá multa. Descalço, não." · 2 "Explica isso pra sogra, que pegou o genro saindo assim pra praia." · 3 "Ela jura que vai dar multa. Ele jura que todo mundo dirige assim."
placas: "CHINELO: MULTA" nao_pode, "DESCALÇO: PODE" pode · briga: cida "VAI DAR MULTA!", marcos "TODO MUNDO USA" · lugar casa
lei: "Quem decide é o Código de Trânsito: o calçado tem que ficar firme no pé, e não pode atrapalhar os pedais. A multa é de cento e trinta reais e dezesseis centavos, e quatro pontos." · regras "FIRME NO PÉ", "PEDAL LIVRE" · pena "R$ 130,16 e 4 pontos"
testes: chinelo/pisa "Teste um, chinelo. O pé sobe, o calcanhar solta, e ele vai parar embaixo do freio. Reprovado." nao_pode "REPROVADO"
  salto/pisa "Teste dois, salto alto. O bico alcança o pedal, mas o salto prende no tapete. Se atrapalhar, dá multa." depende "SE ATRAPALHAR, MULTA"
  pe_descalco/pisa "Teste três, pé no chão. A regra fala do calçado. Sem calçado, não tem o que soltar. No carro, pode." pode "PODE!"
volta: "No fim, ele foi descalço. E o chinelo ficou com a sogra. Na mão." personagem cida, objeto chinelo · pergunta: "E você, já dirigiu de chinelo? Comenta sim ou não." [JÁ DIRIGI / NUNCA]
POR QUE É BOM: abre no contraste que surpreende; cada teste MOSTRA um motivo físico ou um caso concreto; os vereditos são diferentes; a volta é uma piada leve com a dupla do começo.`;
function pedido(tpl, catalogo, usados, ideia) {
  const adultos = Object.entries(catalogo).filter(([, p]) => p.faixa !== 'crianca');
  return ['TEMPLATE: ' + tpl.nome, 'COMO É: ' + tpl.como, '', EXEMPLO, '', 'Personagens (id: como é; escolha 2):', ...adultos.map(([id, p]) => '- ' + id + ': ' + p.descricao), 'Lugares da briga: ' + Object.keys(LUGARES).join(', '),
    'Objetos dos testes (id: o que é):', ...Object.entries(OBJETOS).map(([id, d]) => '- ' + id + ': ' + d), 'Ações dos testes (id: o que acontece com o objeto):', ...Object.entries(ACOES).map(([id, d]) => '- ' + id + ': ' + d),
    ...(ideia ? ['', 'IDEIA DO DONO DO CANAL (desenvolva ESTA dúvida; os casos, os detalhes e a volta são seus): ' + ideia] : []), '', 'ASSUNTOS JÁ USADOS (não repita):', ...(usados.length ? usados.map(u => '- ' + u) : ['- (nenhum)'])].join('\n');
}

// ------------------------------------------------------------------ conferência pelo CÓDIGO (pura, testável). Muda k no lugar e devolve os problemas
function validar(k, { personagens, maxOpcao = 24, ultima = false } = {}) {
  const ruins = [], curto = (campo, t, max) => { t = limpa(t); if (!t) ruins.push('falta ' + campo); else if (t.length > max) ruins.push(campo + ' longa demais para a placa (até ' + max + ' letras, veio ' + t.length + '): "' + t + '"'); return t; };
  const tamanho = (campo, t, min, max) => { const n = palavras(t).length; if (n < min || n > max) ruins.push(campo + ' precisa de ' + min + ' a ' + max + ' palavras (veio ' + n + ')'); return limpa(t); };
  if (!LUGARES[k.lugar]) k.lugar = 'casa';
  k.elenco = (k.elenco || []).filter((e, i, l) => personagens[e.personagem] && personagens[e.personagem].faixa !== 'crianca' && l.findIndex(x => x.personagem === e.personagem) === i).slice(0, 2).map(e => ({ personagem: e.personagem, nome: limpa(e.nome).slice(0, 18) || e.personagem }));
  const ids = k.elenco.map(e => e.personagem); if (ids.length < 2) ruins.push('o "Teste da regra" precisa de 2 personagens adultos diferentes no elenco');
  const textos = (k.cenas || []).map(x => limpa(x && x.texto)).filter(Boolean); if (textos.length !== 3) ruins.push('são exatamente 3 cenas antes da lei: o contraste, a situação e a briga (veio ' + textos.length + ')');
  k.cenas = textos.map((texto, i) => ({ tipo: 'narracao', texto: tamanho('a cena ' + (i + 1), texto, 4, 24), cenario: LUGARES[k.lugar], presentes: i ? ids : ids.slice(0, 1), expressoes: [], plano: i ? 'dupla' : 'aberto' }));   // os campos a mais são do desenho 2D
  if (textos[2] && frasesDe(textos[2]).length !== 2) ruins.push('a cena 3 (a briga) tem exatamente 2 frases: o que um diz e o que o outro responde');
  k.placas = (k.placas || []).slice(0, 2).map((p, i) => ({ texto: curto('placa da abertura ' + (i + 1), p.texto, 20), veredito: VEREDITOS.includes(p.veredito) ? p.veredito : 'depende' }));
  if (!k.placas.length) ruins.push('faltam as "placas" da abertura'); if (k.placas.length === 2 && textos[0] && frasesDe(textos[0]).length < 2) ruins.push('com 2 placas, a cena 1 precisa de 2 frases (uma para cada placa)');
  k.briga = (k.briga || []).slice(0, 2).map((b, i) => ({ personagem: b.personagem, placa: curto('placa da briga ' + (i + 1), b.placa, 20) }));
  if (k.briga.length !== 2 || k.briga[0].personagem === k.briga[1].personagem || k.briga.some(b => !ids.includes(b.personagem))) ruins.push('a "briga" tem 2 placas, uma de cada personagem do elenco, na ordem das frases da cena 3');
  k.lei.regras = (k.lei.regras || []).slice(0, 2).map((x, i) => curto('regra ' + (i + 1) + ' da lei', x, 22)); if (!k.lei.regras.length) ruins.push('faltam as "regras" da lei (1 ou 2, curtinhas)');
  if (k.lei.artigo && k.lei.artigo.length > 24) ruins.push('o "artigo" da lei está longo demais para a placa (até 24 letras)');
  k.testes = (k.testes || []).slice(0, 4).map((x, i) => {
    const onde = 'teste ' + (i + 1), t = { nome: curto('nome do ' + onde, x.nome, 18), objeto: x.objeto, acao: x.acao, texto: tamanho('a fala do ' + onde, x.texto, 9, 26), veredito: x.veredito, placa: curto('placa do ' + onde, x.placa, 22) };
    if (!OBJETOS[t.objeto]) ruins.push('objeto fora da lista no ' + onde + ': ' + t.objeto); if (!VEREDITOS.includes(t.veredito)) ruins.push('veredito inválido no ' + onde + ': ' + t.veredito);
    if (t.objeto === 'pe_descalco') t.acao = 'pisa'; if (!ACOES[t.acao] || (t.acao === 'pisa' && !PES.includes(t.objeto))) t.acao = 'entra';
    if (frasesDe(t.texto).length < 2) ruins.push('a fala do ' + onde + ' precisa de 2 frases ou mais, e a última é o veredito');
    if (limpa(x.medida)) t.medida = limpa(x.medida).slice(0, 9); return t; });
  if (k.testes.length < 2) ruins.push('são de 2 a 4 testes (veio ' + k.testes.length + ')'); else if (new Set(k.testes.map(x => x.veredito)).size < 2) ruins.push('os testes têm todos o mesmo veredito: precisa de contraste (um que pode e um que não pode, ou depende)');
  if (new Set(k.testes.map(x => x.nome.toLowerCase())).size < k.testes.length) ruins.push('há testes com o mesmo nome');
  const v = k.volta || {}; k.volta = { texto: tamanho('a "volta"', v.texto, 6, 24), personagem: ids.includes(v.personagem) ? v.personagem : ids[0], ...(OBJETOS[v.objeto] ? { objeto: v.objeto } : {}) };
  const max = Math.min(maxOpcao, 18), op = ((k.pergunta || {}).opcoes || []).map(limpa).filter(Boolean).slice(0, 2); if (op.length < 2) ruins.push('a pergunta final precisa de 2 opções');
  if (!ultima) op.forEach(o => { if (o.length > max) ruins.push('opção do voto longa demais (até ' + max + ' letras): "' + o + '"'); });
  k.pergunta = { fala: limpa((k.pergunta || {}).fala), opcoes: op }; if (!/\?/.test(k.pergunta.fala)) ruins.push('a pergunta final não tem pergunta'); if (!/coment/i.test(k.pergunta.fala)) k.pergunta.fala += ' Comenta aí.';
  return ruins;
}
// Os vereditos também são afirmação sobre a lei: vão juntos para a checagem na fonte oficial (historias.js → checarLei)
const casos = k => [...(k.placas || []).map(p => p.texto + ' = ' + p.veredito), ...(k.testes || []).map((x, i) => (i + 1) + '. ' + x.nome + ': ' + x.texto + ' [veredito: ' + x.veredito + ', placa: ' + x.placa + ']')].join('\n');

// ------------------------------------------------------------------ tempos (puro, testável)
const FOLGA = { cena: .3, lei: .35, teste: .4, volta: .3, pergunta: 0 };
// na MESMA ordem dos trechos falados do historias/render.py (segmentos): cenas, lei, testes, volta, pergunta
function trechos(k) {
  const n = id => Math.max(0, k.elenco.findIndex(e => e.personagem === id));
  return [...k.cenas.map((x, i) => ({ tipo: 'cena', texto: x.texto, ...(i ? {} : { placas: k.placas }) })), Object.assign({}, k.lei, { tipo: 'lei' }), ...k.testes.map(x => Object.assign({}, x, { tipo: 'teste' })),
    { tipo: 'volta', texto: k.volta.texto, quem: n(k.volta.personagem), objeto: k.volta.objeto }, { tipo: 'pergunta', texto: k.pergunta.fala, opcoes: k.pergunta.opcoes }];
}
// sons = [{ ini, fim, palavras: [{ p, ini }] }] de cada trecho, em segundos dentro do próprio áudio
function marcar(lista, sons) {
  let t = .12;
  const frases = lista.map((f, i) => {
    const s = sons[i], corte = Math.max(0, s.ini - .04), ini = t, fim = t + (s.fim - corte) + .06; let antes = ini;
    const ps = s.palavras.map(w => { antes = Math.min(fim - .05, Math.max(antes, ini + w.ini - corte)); return [w.p, +antes.toFixed(3)]; }), n = ps.length, ponto = (j, re) => re.test(ps[j][0]);
    let meio = ini + (fim - ini) * .5, ultima = ini + (fim - ini) * .65;   // meio = começo da 2ª frase; ultima = começo da última
    for (let j = 0; j < n - 1; j++) if (ponto(j, /[.!?]["”]?$/)) { meio = ps[j + 1][1]; break; }
    for (let j = n - 2; j > 0; j--) if (ponto(j, /[.!?]["”]?$/)) { ultima = Math.max(ini + (fim - ini) * .35, ps[j + 1][1]); break; }
    t = fim + FOLGA[f.tipo]; return Object.assign({}, f, { ini: +ini.toFixed(3), fim: +fim.toFixed(3), corte, meio, ultima, palavras: ps });
  });
  const legendas = [];   // de 1 a 3 palavras, sem atravessar pontuação
  for (const f of frases) { let g = []; const solta = () => { if (g.length) legendas.push({ t: g[0][1], p: g }); g = []; }; for (const w of f.palavras) { if (g.length && (g.length === 3 || (g.map(x => x[0]).join(' ') + ' ' + w[0]).length > 15 || /[.,!?:;]["”]?$/.test(g[g.length - 1][0]))) solta(); g.push(w); } solta(); }
  legendas.forEach((g, i) => { const f = frases.find(x => g.t >= x.ini && g.t <= x.fim), prox = legendas[i + 1]; g.fim = Math.min(prox ? prox.t : 1e9, (f ? f.fim : g.t + 1) + .25); });
  return { frases, legendas, total: +(frases[frases.length - 1].fim + 1.1).toFixed(2) };
}

// ------------------------------------------------------------------ som: a voz no lugar certo + efeitos feitos por conta (sem amostra de terceiros)
const SR = 44100;
function mixar(tempos, vozes, destino) {
  const mix = new Float32Array(Math.ceil(tempos.total * SR)), soma = (t, som, g) => { const i0 = Math.round(Math.max(0, t) * SR); for (let i = 0; i < som.length && i0 + i < mix.length; i++) mix[i0 + i] += som[i] * g; };
  tempos.frases.forEach((f, i) => { const b = execFileSync('ffmpeg', ['-v', 'error', '-ss', f.corte.toFixed(3), '-i', vozes[i].destino, '-t', (f.fim - f.ini).toFixed(3), '-ac', '1', '-ar', String(SR), '-f', 's16le', '-'], { maxBuffer: 1 << 28 });
    const v = new Float32Array(b.length >> 1), m = SR * .008; for (let j = 0; j < v.length; j++) v[j] = b.readInt16LE(j * 2) / 32768 * Math.min(1, j / m, (v.length - j) / m); soma(f.ini, v, 1); });
  const n = tempos.total * 30 | 0, passo = SR / 30, boca = Array.from({ length: n }, (_, i) => { let s = 0; for (let j = 0; j < passo; j += 4) s += mix[i * passo + j | 0] ** 2; return Math.sqrt(s * 4 / passo); }), alto = boca.slice().sort((a, b) => a - b)[n * .95 | 0] || 1;   // a boca é o volume da voz, antes dos efeitos
  let semente = 7; const ruido = () => (semente = semente * 16807 % 2147483647) / 1073741823.5 - 1, vol = alto / .16;
  const tom = (f0, f1, d, q) => { let fase = 0; return Float32Array.from({ length: d * SR | 0 }, (_, i) => { const t = i / SR; fase += 2 * Math.PI * (f0 + (f1 - f0) * t / d) / SR; return (Math.sin(fase) + Math.sin(3 * fase) * .15) * Math.exp(-q * t / d) * Math.min(1, t / .004); }); };
  const sopro = d => { let y = 0; const m = d * SR | 0; return Float32Array.from({ length: m }, (_, i) => (y += (ruido() - y) * .08) * Math.sin(Math.PI * i / m) ** 2 * 3); };
  const pop = tom(380, 900, .12, 6), baque = tom(150, 55, .28, 6), por = tipo => tempos.frases.filter(f => f.tipo === tipo), cenas = por('cena');
  (cenas[0].placas || []).forEach((_, i) => { if (i) soma(cenas[0].meio - .08, pop, .3 * vol); }); [cenas[2].ini + .1, cenas[2].meio - .1].forEach(t => soma(t, pop, .3 * vol)); por('lei').concat(por('pergunta')).forEach(f => soma(f.ini + .34, baque, .5 * vol));
  por('teste').forEach(f => { soma(f.ini - .1, sopro(.6), .35 * vol); if (f.veredito === 'pode') { soma(f.ultima - .05, tom(880, 880, .12, 4), .16 * vol); soma(f.ultima + .06, tom(1318, 1318, .4, 5), .16 * vol); } else { soma(f.ultima - .05, tom(190, 180, .17, 2), .16 * vol); if (f.veredito === 'nao_pode') soma(f.ultima + .17, tom(150, 135, .32, 3), .18 * vol); } });
  const pcm = Buffer.alloc(44 + mix.length * 2); pcm.write('RIFF', 0); pcm.writeUInt32LE(36 + mix.length * 2, 4); pcm.write('WAVEfmt ', 8); pcm.writeUInt32LE(16, 16); pcm.writeUInt16LE(1, 20); pcm.writeUInt16LE(1, 22); pcm.writeUInt32LE(SR, 24); pcm.writeUInt32LE(SR * 2, 28); pcm.writeUInt16LE(2, 32); pcm.writeUInt16LE(16, 34); pcm.write('data', 36); pcm.writeUInt32LE(mix.length * 2, 40);
  for (let i = 0; i < mix.length; i++) pcm.writeInt16LE(Math.max(-1, Math.min(1, mix[i])) * 32767 | 0, 44 + i * 2); fs.writeFileSync(destino, pcm); return boca.map(x => +Math.min(1, x / alto).toFixed(2));
}

// ------------------------------------------------------------------ filmagem no Chrome do servidor (sem placa de vídeo)
const url = a => 'file://' + (path.sep === '\\' ? '/' : '') + a.split(path.sep).map((x, i) => i ? encodeURIComponent(x) : x).join('/');
async function abrir(P, pasta, extras = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']) {
  const raiz = path.join(__dirname, '..'), three = path.dirname(path.dirname(require.resolve('three'))), html = path.join(pasta, 'juiza.html'), letra = p => '@font-face{font-family:Archivo;font-weight:' + p + ';src:url(' + url(path.join(raiz, 'robo', 'longo', 'fontes', 'archivo-latin-' + p + '-normal.woff2')) + ')}';
  fs.writeFileSync(html, '<!doctype html><meta charset="utf-8"><style>' + letra(900) + letra(700) + '</style><canvas id="c"></canvas><canvas id="o" width="1080" height="1920"></canvas><p style="font:700 20px Archivo">a</p>' +
    '<script type="importmap">{"imports":{"three":"' + url(three + path.sep + path.join('build', 'three.module.js')) + '","three/addons/":"' + url(three + path.sep + path.join('examples', 'jsm')) + '/"}}</script><script type="module" src="' + url(path.join(raiz, 'historias', 'juiza3d.js')) + '"></script>');
  const nav = await require('./visual').abrirNavegador(extras);
  const pagina = async () => { const pag = await nav.newPage(), erros = []; pag.on('pageerror', e => erros.push(e.message)); await pag.goto(url(html));
    for (let v = 0; !(await pag.evaluate(() => !!window.PRONTO)); v++) { if (erros.length || v > 120) throw new Error('o desenho não abriu: ' + (erros[0] || 'demorou demais')); await c.dormir(250); }
    await pag.evaluate(x => window.MONTA(x), P); return { foto: async t => { const d = await pag.evaluate(x => window.FOTO(x), t); if (erros.length) throw new Error('erro no desenho: ' + erros[0]); return Buffer.from(d.split(',')[1], 'base64'); } }; };
  return { nav, pagina };
}
// 15 quadros por segundo; servidor lento demais para isso, 10; nem assim em LIMITE_MIN, desiste (e a história sai em 2D)
const LIMITE_MIN = 40;
const ritmo = (total, segPorQuadro) => [15, 10].find(f => total * f * segPorQuadro <= LIMITE_MIN * 60) || 0;
async function quadros(P, pasta) {
  const { nav, pagina } = await abrir(P, pasta);
  try {
    const pags = await Promise.all(Array.from({ length: require('os').cpus().length > 7 ? 3 : 2 }, pagina)); await Promise.all(pags.map(p => p.foto(.5)));
    const t0 = Date.now(), amostra = [.1, .3, .5, .7]; await Promise.all(pags.map(async p => { for (const x of amostra) await p.foto(P.total * x); }));
    const seg = (Date.now() - t0) / 1000 / (amostra.length * pags.length), fps = ritmo(P.total, seg); if (!fps) throw new Error('o servidor está lento demais para a filmagem (' + seg.toFixed(1) + ' s por quadro)');
    const n = Math.floor(P.total * fps), inicio = Date.now(); let i = 0;
    await Promise.all(pags.map(async p => { for (let q; (q = i++) < n;) { if (Date.now() - inicio > (LIMITE_MIN + 8) * 60000) throw new Error('a filmagem passou do tempo'); fs.writeFileSync(path.join(pasta, 'q' + String(q).padStart(5, '0') + '.jpg'), await p.foto(q / fps)); } }));
    c.log('balança-juíza: ' + n + ' quadros (' + fps + ' por segundo) em ' + Math.round((Date.now() - inicio) / 1000) + ' s'); return fps;
  } finally { await nav.close().catch(() => {}); }
}

// Tudo o que o desenho precisa saber. gente = aparência dos 2 bonecos (historias/render.py --gente)
function preparar(k, vozes, gente, pasta) {
  const lista = trechos(k); if (!vozes || vozes.length !== lista.length) throw new Error('vozes: ' + (vozes || []).length + ' áudios para ' + lista.length + ' falas');
  const sinc = require('./longo/sincronia'), wavs = vozes.map(v => v.destino), horas = require('./palavras').medir(lista.map(f => f.texto), wavs, pasta);
  const sons = wavs.map((w, i) => { const s = sinc.acharPausas(sinc.volumes(w)); if (!horas[i] || !horas[i].length) throw new Error('não deu para achar a hora das palavras no trecho ' + (i + 1)); return { ini: Math.min(s.ini, horas[i][0].ini), fim: Math.max(s.fim, horas[i][horas[i].length - 1].fim), palavras: horas[i] }; });
  const tempos = marcar(lista, sons), wav = path.join(pasta, 'juiza.wav'), boca = mixar(tempos, vozes, wav), n = id => k.elenco.findIndex(e => e.personagem === id);
  return { wav, P: Object.assign(tempos, { boca, gente, lugar: k.lugar, briga: k.briga.map(b => ({ quem: n(b.personagem), placa: b.placa })) }) };
}
// Vídeo pronto em "destino". Lança erro se não der: quem chama desenha em 2D
async function filmar(k, vozes, gente, pasta, destino) {
  const sub = path.join(pasta, 'juiza'); fs.mkdirSync(sub, { recursive: true });
  try {
    const { wav, P } = preparar(k, vozes, gente, sub), fps = await quadros(P, sub);
    execFileSync('ffmpeg', ['-y', '-v', 'error', '-framerate', String(fps), '-i', path.join(sub, 'q%05d.jpg'), '-i', wav, '-vf', 'fps=30,format=yuv420p', '-c:v', 'libx264', '-preset', 'medium', '-crf', '20', '-c:a', 'aac', '-b:a', '160k', '-shortest', '-movflags', '+faststart', destino]);
  } finally { fs.rmSync(sub, { recursive: true, force: true }); }
}
module.exports = { TEMPLATE, OBJETOS, ACOES, LUGARES, VEREDITOS, PES, esquema, pedido, validar, casos, trechos, marcar, ritmo, abrir, preparar, filmar, mixar };
