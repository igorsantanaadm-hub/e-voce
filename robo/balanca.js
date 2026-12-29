// ⚖️ Formato balança do E Você? (08/12/2026, decisão do Igor: substitui o debate antigo).
// Veio do piloto aprovado na fábrica ("Proibir as bets foi a decisão certa?"). Cada parte do vídeo é uma página com setT(t)
// (t = segundos desde o começo da parte), filmada quadro a quadro por robo/animacao.js, como as telas de sempre:
//   gancho     → a PERGUNTA grande, com SIM e NÃO (quem assiste escolhe um lado no 1º segundo)
//   cena fato  → o que aconteceu, em marcos com data
//   cena a / b → o cartão de cada lado (azul = quem defende, laranja = quem critica), argumento + 1 dado + fonte;
//                a balança pende para quem fala
//   fechamento → a balança volta ao meio e o vídeo pede o voto: "Comenta SIM ou NÃO"
// Em todas (menos no começo da abertura) a pergunta fica fixa no topo, com a barra de progresso do vídeo inteiro.
// Sem foto nenhuma: o debate é o visual (e nenhuma imagem de IA para conferir).
const { cabeca, esc } = require('./visual');

// as cores dos dois lados: nenhuma é "boa" ou "ruim" (nada de verde x vermelho)
const LADO_A = '#3A86FF', LADO_B = '#F77F00';
const FUNDO = '#1E1035', AMARELO = '#FFD166';

// Temas do debate (24/12/2026): o mesmo debate com outra cara a cada dia (rodízio, robo/estilos.js). As cores dos dois lados,
// os tempos e os textos não mudam; muda o fundo, o recorte do cartão e a textura. classico = como sempre foi.
const TEMAS = {
  classico: '',
  gibi: `body{background:radial-gradient(circle,#3b2a78 28%,transparent 30%) 0 0/26px 26px,#2a1a5e}.bz-raios{opacity:.2}
.bz-card{border-radius:6px;border:9px solid #120a24;box-shadow:16px 18px 0 #120a24}.bz-listras{opacity:.2;background-image:radial-gradient(circle,#000 34%,transparent 36%);background-size:22px 22px}
.bz-arg,.bz-perg,.bz-valor{-webkit-text-stroke:10px #120a24;paint-order:stroke fill}.bz-bt{border-radius:14px;border:8px solid #120a24;box-shadow:12px 12px 0 #120a24}.bz-fixa{border:7px solid #120a24;border-radius:4px}`,
  papel: `body{background:repeating-linear-gradient(93deg,rgba(255,255,255,.025) 0 3px,transparent 3px 9px),repeating-linear-gradient(2deg,rgba(0,0,0,.05) 0 2px,transparent 2px 7px),#4a3426}.bz-raios{display:none}
.bz-card{border-radius:3px;rotate:-1.1deg;box-shadow:0 26px 44px rgba(0,0,0,.55);outline:14px solid #f5ecd8;outline-offset:-2px}.bz-listras{opacity:.16;background-image:repeating-linear-gradient(88deg,#000 0 1px,transparent 1px 5px),repeating-linear-gradient(-3deg,#fff 0 2px,transparent 2px 9px)}
.bz-fixa{border-radius:2px;rotate:.7deg;background:#f8f0de}.bz-bt{border-radius:10px;rotate:-1.5deg;outline:9px solid #f5ecd8}`,
  lousa: `body{background:radial-gradient(ellipse at 30% 40%,rgba(255,255,255,.09),transparent 60%),#21382f;box-shadow:inset 0 0 0 22px #8a5a33}.bz-raios{opacity:.04}
.bz-card{border-radius:10px;box-shadow:none;outline:6px dashed rgba(255,255,255,.75);outline-offset:-20px}.bz-listras{opacity:.14;background-image:repeating-linear-gradient(-35deg,#fff 0 2px,transparent 2px 9px)}
.bz-fixa{background:#f4f1e6;border-radius:4px}.bz-bt{border-radius:16px;box-shadow:none;outline:5px dashed rgba(255,255,255,.8);outline-offset:-14px}`,
  pixel: `body{background:repeating-linear-gradient(0deg,rgba(0,0,0,.22) 0 6px,transparent 6px 12px),repeating-conic-gradient(#241a52 0 25%,#1b133f 0 50%) 0 0/72px 72px}.bz-raios{display:none}
.bz-card{border-radius:0;box-shadow:0 0 0 10px #fff,0 0 0 20px #120a24,20px 20px 0 20px rgba(0,0,0,.4)}.bz-listras{opacity:.13;background-image:repeating-conic-gradient(#000 0 25%,transparent 0 50%);background-size:24px 24px}
.bz-fixa,.bz-logo b,.bz-pill{border-radius:0}.bz-fixa{box-shadow:0 0 0 8px #120a24}.bz-bt{border-radius:0;box-shadow:0 0 0 8px #fff,0 0 0 16px #120a24}.bz-ponto{border-radius:0}`,
  neon: `body{background:linear-gradient(rgba(130,90,255,.16) 2px,transparent 2px) 0 0/90px 90px,linear-gradient(90deg,rgba(130,90,255,.16) 2px,transparent 2px) 0 0/90px 90px,#0b0618}.bz-raios{opacity:.03}
.bz-card{box-shadow:0 0 90px rgba(150,110,255,.55),inset 0 0 0 5px rgba(255,255,255,.85),inset 0 0 120px rgba(0,0,0,.45)}.bz-listras{opacity:.05}
.bz-perg,.bz-arg{text-shadow:0 0 34px rgba(255,255,255,.55)}.bz-bt{box-shadow:0 0 60px rgba(150,110,255,.6),inset 0 0 0 5px #fff}`,
};

// Palavras com *destaque* (puro, testável): [{ p, marca }]
function palavrasComMarca(texto) {
  return String(texto || '').split(/\s+/).filter(Boolean).map(w => {
    const m = w.match(/^\*([^*]+)\*(.*)$/);
    return m ? { p: m[1], resto: m[2], marca: true } : { p: w.replace(/\*/g, ''), resto: '', marca: false };
  });
}

const CSS = `
.bz-raios{position:absolute;left:50%;top:44%;width:2600px;height:2600px;margin:-1300px 0 0 -1300px;opacity:.07;
  background:repeating-conic-gradient(#fff 0deg 6deg, transparent 6deg 18deg)}
.bz-logo{position:absolute;left:60px;top:64px;display:flex;font-weight:900;font-size:44px;line-height:1;z-index:12}
.bz-logo b{background:${AMARELO};color:${FUNDO};padding:8px 14px}.bz-logo span{color:#fff;padding:8px 12px;border:3px solid ${AMARELO};border-left:0}
.bz-fixa{position:absolute;left:60px;right:60px;top:146px;background:#fff;color:${FUNDO};font-size:52px;font-weight:900;line-height:1.05;
  padding:18px 26px 20px;border-radius:14px;border-left:14px solid ${AMARELO};box-shadow:0 18px 50px rgba(0,0,0,.45);z-index:12}
.bz-fixa small{display:block;font-size:24px;letter-spacing:.18em;color:#33195A;opacity:.75;margin-bottom:6px}
.bz-prog{position:absolute;left:60px;right:60px;top:318px;height:8px;border-radius:4px;background:rgba(255,255,255,.18);overflow:hidden;z-index:12}
.bz-prog i{display:block;height:100%;width:0;background:${AMARELO}}
.bz-sobre{position:absolute;left:0;right:0;top:500px;text-align:center;font-size:40px;font-weight:900;letter-spacing:.2em;text-transform:uppercase;color:${AMARELO}}
.bz-perg{position:absolute;left:60px;right:60px;top:600px;text-align:center;font-size:116px;font-weight:900;line-height:1.02;letter-spacing:-.01em;text-shadow:0 10px 40px rgba(0,0,0,.5)}
.bz-w{display:inline-block;opacity:0}
.bz-mark{padding:0 10px;background:linear-gradient(${AMARELO},${AMARELO}) no-repeat 0 85%/0% 100%}
.bz-bts{position:absolute;left:60px;right:60px;display:flex;gap:40px;justify-content:center}
.bz-bt{width:440px;padding:28px 0 30px;border-radius:90px;text-align:center;font-size:88px;font-weight:900;color:#fff;letter-spacing:.04em;opacity:0;
  box-shadow:0 20px 50px rgba(0,0,0,.45), inset 0 -8px 0 rgba(0,0,0,.18)}
.bz-pill{position:absolute;left:60px;top:390px;display:inline-block;font-size:38px;font-weight:900;letter-spacing:.14em;text-transform:uppercase;padding:10px 24px;border-radius:10px;opacity:0}
.bz-trilho{position:absolute;left:96px;top:520px;width:8px;background:rgba(255,255,255,.15);border-radius:4px;overflow:hidden}
.bz-trilho i{display:block;width:100%;height:0;background:${AMARELO}}
.bz-marco{position:absolute;left:60px;right:60px;padding-left:110px;opacity:0}
.bz-ponto{position:absolute;left:22px;top:10px;width:44px;height:44px;border-radius:50%;background:${AMARELO};border:8px solid ${FUNDO};box-shadow:0 0 0 4px ${AMARELO}}
.bz-marco b{display:block;font-size:76px;font-weight:900;color:${AMARELO};line-height:1}
.bz-marco.on span{color:${AMARELO}}.bz-marco.on .bz-ponto{background:#fff}
.bz-marco span{display:block;font-size:46px;font-weight:700;margin-top:8px;line-height:1.1}
.bz-fonte{position:absolute;left:60px;right:60px;top:1120px;font-size:30px;font-weight:700;color:#CDBFE6;opacity:0}
.bz-outro{position:absolute;top:370px;width:26px;height:700px;opacity:.85}
.bz-card{position:absolute;left:46px;right:46px;top:370px;height:700px;border-radius:26px;padding:40px 44px;overflow:hidden;box-shadow:0 30px 80px rgba(0,0,0,.5);
  display:flex;flex-direction:column;align-items:flex-start}
.bz-listras{position:absolute;inset:0;opacity:.10;background-image:repeating-linear-gradient(-50deg,#fff 0 3px,transparent 3px 44px)}
.bz-card .bz-pill{position:relative;left:0;top:0;opacity:1;background:#fff}
.bz-arg{position:relative;margin-top:26px;font-size:84px;font-weight:900;line-height:1.02;letter-spacing:-.01em}
.bz-valor{position:relative;margin-top:34px;font-size:180px;font-weight:900;line-height:.9;letter-spacing:-.03em;white-space:nowrap;
  font-variant-numeric:lining-nums tabular-nums;text-shadow:0 10px 0 rgba(0,0,0,.15);transform-origin:0 50%;opacity:0}
.bz-vrot{position:relative;margin-top:16px;font-size:40px;font-weight:700;line-height:1.15;max-width:900px;opacity:0}
/* 17/12/2026 (auditoria item 6): a fonte ficava presa no pé do cartão e o rótulo do dado descia em cima dela quando o
   argumento tinha 3 linhas. Agora ela vem DEPOIS do rótulo (no fluxo do cartão), empurrada para baixo só se sobrar espaço. */
.bz-cfonte{position:relative;margin-top:auto;padding-top:14px;font-size:27px;font-weight:700;color:rgba(255,255,255,.9);opacity:0}
.bz-bal{position:absolute;left:0;top:1090px}
/* 26/12/2026: pergunta do dia a dia (robo/diaadia.js): SIM e NÃO na tela o vídeo todo, no lugar da balança e dos botões */
.fx{position:absolute;left:60px;right:60px;top:1130px;display:flex;gap:30px}.fx div{flex:1;text-align:center;font-size:var(--tam,92px);font-weight:900;padding:40px 0;border-radius:32px;color:#fff;box-shadow:0 12px 30px rgba(0,0,0,.35)}
.fx div{display:flex;align-items:center;justify-content:center;line-height:1.02;letter-spacing:0}
.fx .off{opacity:.35}.fx .on{outline:9px solid #fff}body.fixo .bz-bal,body.fixo .bz-bts,body.fixo .bz-cfonte{display:none}
body.fixo .bz-arg{font-size:118px;line-height:1.08;margin-top:70px}
.bz-chamada{position:absolute;left:60px;right:60px;top:420px;text-align:center;font-size:108px;font-weight:900;line-height:1.02;opacity:0}
.bz-comenta{position:absolute;left:0;right:0;top:930px;text-align:center;font-size:62px;font-weight:900;opacity:0}
.legenda{top:1470px;height:200px}
#legt{font-size:64px;font-weight:800;line-height:1.14;text-align:center;background:rgba(7,20,40,.86);border-left:10px solid ${AMARELO};padding:16px 28px;border-radius:12px}
#legt:empty{display:none}
#legt .lw{display:inline-block}#legt .lw.f{opacity:.5}
#legt .lw.a{color:${FUNDO};background:${AMARELO};border-radius:10px;padding:0 .1em;margin:0 -.04em}
`;

// a balança (SVG): a viga e os pratos são posicionados pelo setT
function balancaSvg(destaque) {
  const prato = (lado, cor, rot) => `<g id="p${lado}" class="${destaque === lado ? 'fala' : ''}">
    <line x1="0" y1="0" x2="-110" y2="96" stroke="rgba(255,255,255,.6)" stroke-width="4"/><line x1="0" y1="0" x2="110" y2="96" stroke="rgba(255,255,255,.6)" stroke-width="4"/>
    <path d="M-150,96 L150,96 Q130,150 0,150 Q-130,150 -150,96 Z" fill="${cor}" opacity="${destaque && destaque !== lado ? '.55' : '1'}"/>
    <text x="0" y="135" fill="#fff" font-size="30" font-weight="900" text-anchor="middle" letter-spacing="2" font-family="Archivo,Arial,sans-serif">${rot}</text></g>`;
  return `<svg class="bz-bal" width="1080" height="360" viewBox="0 0 1080 360">
    <path d="M540,60 L540,300" stroke="rgba(255,255,255,.55)" stroke-width="10" stroke-linecap="round"/>
    <rect x="430" y="300" width="220" height="22" rx="11" fill="rgba(255,255,255,.55)"/>
    <line id="viga" x1="210" y1="60" x2="870" y2="60" stroke="#fff" stroke-width="12" stroke-linecap="round"/>
    <circle cx="540" cy="60" r="16" fill="${AMARELO}"/>${prato('a', LADO_A, 'A FAVOR')}${prato('b', LADO_B, 'CONTRA')}</svg>`;
}

const botoes = top => `<div class="bz-bts" style="top:${top}px"><div class="bz-bt" id="sim" style="background:${LADO_A}">SIM</div>` +
  `<div class="bz-bt" id="nao" style="background:${LADO_B}">NÃO</div></div>`;

const palavrasHtml = (texto, classe) => `<div class="${classe}">` + palavrasComMarca(texto).map(w =>
  `<span class="bz-w">${w.marca ? `<span class="bz-mark">${esc(w.p)}</span>` : esc(w.p)}${esc(w.resto)}</span>`).join(' ') + '</div>';

// ------------------------------------------------------------------ agenda de movimentos (12/12/2026)
// Auditoria: o cartão de quem critica ficou ~25 s igual (E261210-2) e "O fato" ~15 s quase vazio (E261211-2): tudo
// acontecia no 1º segundo. Agora o robô marca ANTES, pela fala, quando cada coisa entra (puro, testável), e um trecho
// de mais de MAX_PARADO segundos sem nada novo ganha um balanço da balança (ou um pulso, onde não há balança).
const MAX_PARADO = 4;
const normP = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]/g, '');
// instante em que a voz diz a palavra (a primeira que começa igual); null se não disser
function quandoFala(alvo, legendas) {
  const a = normP(String(alvo || '').split(/\s+/)[0]);
  if (!a) return null;
  for (const l of legendas || []) for (const w of l.palavras || []) if (normP(w.p).startsWith(a)) return w.inicio;
  return null;
}
// começo de cada frase falada (depois da primeira): a legenda que vem depois de um ponto
function comecosDeFrase(legendas) {
  const ws = [].concat(...(legendas || []).map(l => l.palavras || []));
  return ws.filter((w, i) => i > 0 && /[.!?;]$/.test(ws[i - 1].p)).map(w => w.inicio);
}
// Completa os buracos: entre dois movimentos com mais de "max" s, põe "extras" no meio (devolve a lista de extras)
function preencher(tempos, duracao, max = MAX_PARADO) {
  const t = [...new Set(tempos.filter(x => x != null && x >= 0 && x <= duracao).map(x => Math.round(x * 100) / 100))].sort((a, b) => a - b);
  const pontos = [0].concat(t, [duracao]).sort((a, b) => a - b);
  const extras = [];
  for (let i = 1; i < pontos.length; i++) {
    const gap = pontos[i] - pontos[i - 1];
    const n = Math.ceil(gap / max) - 1;
    for (let k = 1; k <= n; k++) extras.push(Math.round((pontos[i - 1] + gap * k / (n + 1)) * 100) / 100);
  }
  return extras;
}
// cena = { duracao, legendas, dados } → { movimentos: [segundos], ...horas de cada elemento }
function agendaBalanca(cena, papel) {
  const D = cena.duracao || 0, ls = cena.legendas || [], d = cena.dados || {};
  const ini = ls.length ? ls[0].inicio : 0, fim = ls.length ? ls[ls.length - 1].fim : D;
  const ag = { batidas: [], extras: [] };
  let tempos = [];
  if (papel === 'a' || papel === 'b') {
    const nArg = palavrasComMarca(d.tela).length;
    ag.arg = 0.25; tempos.push(0, 0.25 + nArg * 0.09 + 0.3);
    ag.batidas = comecosDeFrase(ls).filter(t => t > 1.5 && t < D - 0.8);
    if (d.destaque) {
      ag.valor = quandoFala(d.quando_valor, ls);
      if (ag.valor == null) ag.valor = Math.min(3, D * 0.5);
      ag.vrot = ag.valor + 0.4;
      tempos.push(ag.valor, ag.vrot);
    }
    // a fonte entra sozinha: depois do dado, ou na 2ª frase (lado sem dado), ou perto do meio
    ag.fonte = ag.valor != null ? ag.valor + 1.8 : (ag.batidas[0] != null ? ag.batidas[0] + 0.6 : D * 0.4);
    // o marca-texto da palavra-chave do argumento: no meio da fala
    if (palavrasComMarca(d.tela).some(w => w.marca)) { ag.marca = ini + (fim - ini) * 0.55; tempos.push(ag.marca); }
    tempos.push(ag.fonte, ...ag.batidas);
  } else if (papel === 'fato') {
    const qs = (d.marcos || []).map(m => m.quando || '');
    const n = qs.length;
    // marco sem a palavra na fala: espalhado ao longo da fala do fato (antes, todos nos primeiros 6 s)
    ag.marcos = qs.map((q, i) => { const t = quandoFala(q, ls); return t != null ? t : ini + (fim - ini) * (i + 0.3) / Math.max(1, n); });
    ag.fonte = d.fonte ? Math.max(ini + 1, fim - 2) : null;
    tempos.push(0.1, ...ag.marcos, ag.fonte);
  } else if (papel === 'gancho') {
    const tb = quandoFala('escolhe', ls);
    ag.botoes = tb != null ? tb : Math.max(1.2, D - 2.4);
    tempos.push(0, 1, ag.botoes, D - 0.6);
  } else {
    const tb = quandoFala('comenta', ls);
    ag.botoes = tb != null ? tb : Math.min(2, D * 0.4);
    tempos.push(0, 0.5, ag.botoes, ag.botoes + 0.5);
  }
  ag.extras = preencher(tempos, D);
  ag.movimentos = [...new Set(tempos.concat(ag.extras).filter(x => x != null).map(x => Math.round(x * 100) / 100))].sort((a, b) => a - b);
  return ag;
}
// O maior trecho parado (puro, testável): usado no teste
function maiorParado(ag, duracao) {
  const p = [0].concat(ag.movimentos.filter(x => x >= 0 && x <= duracao), [duracao]).sort((a, b) => a - b);
  let max = 0;
  for (let i = 1; i < p.length; i++) max = Math.max(max, p[i] - p[i - 1]);
  return max;
}

// cena: { tipo, duracao, inicioGlobal, legendas, dados } (como robo/animacao.js → linhaDoTempo monta)
// dados: { papel, tela, destaque, rotulo_valor, quando_valor, marcos, fonte, pergunta_curta, duracaoVideo }
// Opcionais dos DEBATES DA SEMANA (robo/semana.js, 16/12/2026), vazios no debate do dia (fica tudo como antes):
//   sobre (o rótulo da abertura), sem_botoes (abertura sem SIM e NÃO), fixa_rotulo (o rótulo da pergunta fixa: "DEBATE 2"),
//   comenta (a linha de baixo do fim: "Comenta *2* + SIM ou NÃO"; o que está entre *asteriscos* fica em amarelo)
// parado = true: a página já abre no último quadro (tela parada, plano B quando a filmagem falha)
function htmlBalanca(cena, parado = false) {
  const d = cena.dados || {}, tipo = cena.tipo, papel = tipo === 'cena' ? d.papel : tipo;
  // 28/12/2026: na pergunta do dia a dia, os dois lados levam a palavra que a pessoa comenta (RACHO / SÓ O MEU)
  const [ladoA, ladoB] = d.opcoes && d.opcoes.length === 2 ? d.opcoes : ['SIM', 'NÃO'];
  let h = cabeca().replace('</style>', CSS + (TEMAS[d.tema] || '') + '</style>').replace('<div class="faixa"></div>', '');
  h += '<div class="bz-raios" id="raios"></div>';
  if (papel === 'gancho') {
    h += `<div class="bz-sobre" id="sobre">${esc(d.sobre || 'O debate de hoje')}</div>` + palavrasHtml(d.tela, 'bz-perg') + (d.sem_botoes ? '' : botoes(1120));
  } else if (papel === 'fato') {
    const marcos = d.marcos || [];
    h += `<div class="bz-pill" id="rot" style="background:${AMARELO};color:${FUNDO}">O fato</div>` +
      `<div class="bz-trilho" style="height:${Math.max(0, marcos.length - 1) * 200}px"><i id="tr"></i></div>` +
      marcos.map((m, i) => `<div class="bz-marco" id="m${i}" style="top:${500 + i * 200}px"><div class="bz-ponto"></div><b>${esc(m.data)}</b><span>${esc(m.texto)}</span></div>`).join('') +
      (d.fonte ? `<div class="bz-fonte" id="fo">Fonte: ${esc(d.fonte)}</div>` : '');
  } else if (papel === 'a' || papel === 'b') {
    const cor = papel === 'b' ? LADO_B : LADO_A;
    h += `<div class="bz-outro" style="${papel === 'b' ? 'left' : 'right'}:0;background:${papel === 'b' ? LADO_A : LADO_B}"></div>
      <div class="bz-card" id="card" style="background:${cor}"><div class="bz-listras"></div>
      <div class="bz-pill" style="color:${cor}">${papel === 'b' ? (d.sim_nao_fixo ? 'Quem diz ' + esc(ladoB) : 'Quem critica') : (d.sim_nao_fixo ? 'Quem diz ' + esc(ladoA) : 'Quem defende')}</div>
      ${palavrasHtml(d.tela, 'bz-arg')}
      ${d.destaque ? `<div class="bz-valor" id="val">${esc(d.destaque)}</div><div class="bz-vrot" id="vrot">${esc(d.rotulo_valor || '')}</div>` : ''}
      ${d.fonte ? `<div class="bz-cfonte">Fonte: ${esc(d.fonte)}</div>` : ''}</div>` + balancaSvg(papel);
  } else {
    h += `<div class="bz-chamada" id="ch">Agora é com <span class="bz-mark">você</span></div>` + botoes(730) +
      `<div class="bz-comenta" id="co">${d.comenta ? esc(d.comenta).replace(/\*([^*]+)\*/g, `<b style="color:${AMARELO}">$1</b>`)
        : `Comenta <b style="color:${LADO_A}">${esc(ladoA)}</b> ou <b style="color:${LADO_B}">${esc(ladoB)}</b>`}</div>` + balancaSvg('');
  }
  if (d.sim_nao_fixo) {
    const lado = papel === 'a' || papel === 'b' ? papel : '';
    // letra do tamanho que a maior palavra permite (cada caixa tem uns 465 px); 2 palavras podem ir em 2 linhas
    const maior = Math.max(...(ladoA + ' ' + ladoB).split(/\s+/).map(w => w.length)), tam = Math.min(92, Math.floor(430 / (0.72 * maior)));
    h = h.replace('<body', '<body class="fixo"') + `<div class="fx" style="--tam:${tam}px" data-lado="${lado}"><div id="fxa" class="${lado === 'a' ? 'on' : lado ? 'off' : ''}" style="background:${LADO_A}">${esc(ladoA)}</div>` +
      `<div id="fxb" class="${lado === 'b' ? 'on' : lado ? 'off' : ''}" style="background:${LADO_B}">${esc(ladoB)}</div></div>`;
  }
  h += `<div class="bz-logo"><b>E</b><span>VOCÊ?</span></div>
    <div class="bz-fixa" id="fixa"><small>${esc(d.fixa_rotulo || 'O DEBATE')}</small>${esc(d.pergunta_curta || '')}</div><div class="bz-prog"><i id="prog"></i></div>
    <div class="legenda" id="leg"><div id="legt"></div></div>`;
  const dados = { papel, duracao: cena.duracao, inicio: cena.inicioGlobal || 0, total: d.duracaoVideo || cena.duracao, destaque: d.destaque || '',
    quando_valor: d.quando_valor || '', marcos: (d.marcos || []).map(m => m.quando || ''), parado, ag: agendaBalanca(cena, papel),
    legendas: (cena.legendas || []).map(l => ({ inicio: l.inicio, fim: l.fim, palavras: l.palavras.map(w => [w.p, w.inicio, w.fim]) })) };
  const { contagem } = require('./animacao');
  return h + '<script>window.C=' + JSON.stringify(dados).replace(/</g, '\\u003c') + ';' + script(contagem.toString()) + '</script></body></html>';
}

// O que roda dentro da página: desenha o quadro do instante t
const script = contagemFn => `
const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
const easeOut=x=>1-Math.pow(1-clamp(x),3);
const easeBack=x=>{x=clamp(x);const c1=1.7,c3=c1+1;return 1+c3*Math.pow(x-1,3)+c1*Math.pow(x-1,2);};
const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
const escH=s=>String(s).replace(/[&<>"]/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[x]));
const contagem=${contagemFn};
function entra(el,t0,t,dy=40,dur=.35,dx=0){ if(!el)return; const p=easeOut((t-t0)/dur); el.style.opacity=p;
  el.style.transform='translate('+((1-p)*dx)+'px,'+((1-p)*dy)+'px)'; }
function estoura(el,t0,t,de=2.2,rot=0){ if(!el)return; const p=easeBack((t-t0)/.4); el.style.opacity=clamp((t-t0)/.15);
  el.style.transform='scale('+(de+(1-de)*p)+') rotate('+((1-clamp((t-t0)/.4))*rot)+'deg)'; }
function marca(el,t0,t){ if(!el)return; const p=easeOut((t-t0)/.45); el.style.backgroundSize=(p*100)+'% 100%'; el.style.color=p>.5?'${FUNDO}':'#fff'; }
// a balança: ângulo de "de" para "para" graus (negativo = lado A desce), com um balanço que assenta
const molaG=(de,para,t0,t)=>{ const p=clamp((t-t0)/1.6); return de+(para-de)*(1-Math.exp(-5*p)*Math.cos(9*p)); };
// reação à fala (12/12/2026): a cada frase o prato de quem fala desce mais um pouco e volta; nos trechos sem nada, um balanço leve
const chute=(t,t0,amp)=>{ const x=t-t0; return x<0||x>1.4?0:amp*Math.sin(x/1.4*Math.PI)*Math.exp(-x); };
const balanco=(t,t0,amp)=>{ const x=t-t0; return x<0||x>1.6?0:amp*Math.sin(x*Math.PI*2/.8)*(1-x/1.6); };
// pulso (escala) de um elemento nos trechos sem nada novo
function pulsa(el,ts,t){ if(!el) return; let s=1; for(const t0 of ts){ const x=t-t0; if(x>=0&&x<.6) s+= .045*Math.sin(x/.6*Math.PI); } el.style.transform='scale('+s.toFixed(4)+')'; }
function balanca(g){ const v=$('#viga'); if(!v) return; g=g*Math.PI/180; const dx=330*Math.cos(g), dy=330*Math.sin(g);
  v.setAttribute('x1',(540-dx).toFixed(1)); v.setAttribute('y1',(60-dy).toFixed(1)); v.setAttribute('x2',(540+dx).toFixed(1)); v.setAttribute('y2',(60+dy).toFixed(1));
  $('#pa').setAttribute('transform','translate('+(540-dx).toFixed(1)+','+(60-dy).toFixed(1)+')');
  $('#pb').setAttribute('transform','translate('+(540+dx).toFixed(1)+','+(60+dy).toFixed(1)+')'); }
let legAtual=-1;
function legenda(t){ const ls=C.legendas, box=$('#legt'); if(!box||!ls.length) return;
  let i=ls.findIndex(l=>t>=l.inicio&&t<l.fim); if(i<0) i=t<ls[0].inicio?0:ls.length-1;
  if(i!==legAtual){ legAtual=i; box.innerHTML=ls[i].palavras.map(w=>'<span class="lw">'+escH(w[0])+'</span>').join(' ');
    box.style.fontSize=''; let tam=parseFloat(getComputedStyle(box).fontSize); const cx=$('#leg');
    while((box.scrollWidth>cx.clientWidth||box.offsetHeight>cx.clientHeight)&&tam>30){tam-=3;box.style.fontSize=tam+'px';} }
  const ws=ls[i].palavras; $$('#legt .lw').forEach((el,k)=>{const w=ws[k]; el.className='lw'+(t>=w[1]&&t<w[2]?' a':(t<w[1]?' f':''));}); }
window.setT=function(t){
  const D=C.duracao, P=C.papel;
  $('#raios').style.transform='rotate('+((C.inicio+t)*1.2).toFixed(2)+'deg)';
  $('#prog').style.width=(clamp((C.inicio+t)/C.total)*100).toFixed(2)+'%';
  // a pergunta fixa: na abertura ela entra no fim (antes, a pergunta grande está no meio da tela)
  const fx=$('#fixa'); if(P==='gancho'){ const p=easeBack((t-(D-.6))/.45); fx.style.opacity=clamp((t-(D-.6))/.2); fx.style.transform='translateY('+((1-p)*-60)+'px)'; }
  const A=C.ag||{batidas:[],extras:[]};
  if(P==='gancho'){
    // 25/12/2026: a pergunta já nasce na tela: o quadro 0 é a capa nas redes (o risco amarelo e os botões seguem entrando na fala)
    entra($('#sobre'),0,t+5,0,.3);
    $$('.bz-perg .bz-w').forEach((w,i)=>entra(w,.05+i*.05,t+5,40,.3));
    marca($('.bz-perg .bz-mark'),1,t);
    const tb=A.botoes; estoura($('#sim'),tb,t,2.2,-8); estoura($('#nao'),tb+.22,t,2.2,8);
    pulsa($('.bz-perg'),A.extras,t);
  } else if(P==='fato'){
    entra($('#rot'),.1,t,0,.4,-300);
    const ini=C.legendas.length?C.legendas[0].inicio:0, fim=C.legendas.length?C.legendas[C.legendas.length-1].fim:D;
    $('#tr').style.height=(easeOut((t-ini)/Math.max(1,fim-ini-1))*100)+'%';
    const tm=A.marcos||[];
    // cada marco entra quando é falado; o marco da vez fica aceso até o próximo entrar
    tm.forEach((t0,i)=>{ const el=$('#m'+i); entra(el,t0,t,0,.45,120); const prox=tm.filter(x=>x>t0).sort((a,b)=>a-b)[0];
      if(el) el.classList.toggle('on',t>=t0&&t<(prox!=null?prox:D)); });
    if(A.fonte!=null) entra($('#fo'),A.fonte,t,0,.4);
    pulsa($('#fixa'),A.extras,t);
  } else if(P==='a'||P==='b'){
    const b=P==='b', card=$('#card'), p=easeOut(t/.5);
    card.style.transform='translateX('+((1-p)*(b?1100:-1100))+'px) rotate('+((1-p)*(b?4:-4))+'deg)';
    $$('.bz-arg .bz-w').forEach((w,i)=>entra(w,A.arg+i*.09,t,40,.3));
    if(A.marca!=null) marca($('.bz-arg .bz-mark'),A.marca,t);
    const vl=$('#val');
    if(vl&&A.valor!=null){ estoura(vl,A.valor,t,.4); vl.textContent=contagem(C.destaque,(t-A.valor)/1); entra($('#vrot'),A.vrot,t,20,.4); }
    entra($('.bz-cfonte'),A.fonte,t,16,.4);
    const lado=b?1:-1;
    let g=molaG(b?-10:0,b?10:-10,.2,t);
    for(const tb of A.batidas) g+=chute(t,tb,6*lado);
    for(const te of A.extras) g+=balanco(t,te,4);
    if(A.valor!=null) g+=chute(t,A.valor,8*lado);
    balanca(g);
  } else {
    entra($('#ch'),0,t,60,.45); marca($('#ch .bz-mark'),.5,t);
    const tb=A.botoes; estoura($('#sim'),tb,t,2.2,-8); estoura($('#nao'),tb+.22,t,2.2,8);
    // depois de entrar, os dois botões pulsam, um de cada vez
    if(t>tb+.8){ const s=k=>1+.04*(.5-.5*Math.cos(Math.max(0,t-tb-.8-k)*Math.PI*2/.8)); $('#sim').style.transform='scale('+s(0).toFixed(3)+')'; $('#nao').style.transform='scale('+s(.4).toFixed(3)+')'; }
    entra($('#co'),tb+.5,t,40,.4);
    let g=molaG(10,0,.2,t); for(const te of A.extras) g+=balanco(t,te,4);
    balanca(g);
  }
  // SIM e NÃO fixos: o lado de quem fala pulsa a cada frase; na abertura e no fim os dois pulsam, um de cada vez
  const doisLados=$('.fx'); if(doisLados){ const l=doisLados.dataset.lado; if(l) pulsa($('#fx'+l),[.3].concat(A.batidas,A.extras),t);
    else ['a','b'].forEach((x,i)=>{ $('#fx'+x).style.transform='scale('+(1+.035*Math.max(0,Math.sin(t*3.4+i*Math.PI))).toFixed(4)+')'; }); }
  legenda(t);
};
window.addEventListener('load',()=>{
  // cartão que não cabe (argumento e rótulo compridos): as letras do argumento, do valor e do rótulo diminuem juntas
  // (até 60%) até tudo caber, sem nada em cima de nada (17/12/2026, auditoria item 6)
  const caber=()=>{ const card=$('#card'); if(!card) return; const els=['.bz-arg','.bz-valor','.bz-vrot'].map(s=>$(s)).filter(Boolean);
    const base=els.map(e=>parseFloat(getComputedStyle(e).fontSize)); let k=1;
    while(card.scrollHeight>card.clientHeight+1&&k>0.6){ k-=0.04; els.forEach((e,i)=>e.style.fontSize=(base[i]*k).toFixed(1)+'px'); } };
  const pronto=()=>{ caber(); window.setT(C.parado?Math.max(0,C.duracao-.05):0); document.body.dataset.pronto='1'; };
  const espera=Promise.all(['900 80px Archivo','800 60px Archivo','700 30px Archivo'].map(f=>document.fonts.load(f).catch(()=>null)));
  Promise.race([espera.then(()=>document.fonts.ready),new Promise(r=>setTimeout(r,8000))]).then(pronto,pronto);
});`;

module.exports = { TEMAS, htmlBalanca, palavrasComMarca, agendaBalanca, maiorParado, preencher, comecosDeFrase, MAX_PARADO, LADO_A, LADO_B };
