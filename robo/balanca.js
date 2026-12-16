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
.bz-marco span{display:block;font-size:46px;font-weight:700;margin-top:8px;line-height:1.1}
.bz-fonte{position:absolute;left:60px;right:60px;top:1120px;font-size:30px;font-weight:700;color:#CDBFE6;opacity:0}
.bz-outro{position:absolute;top:370px;width:26px;height:700px;opacity:.85}
.bz-card{position:absolute;left:46px;right:46px;top:370px;height:700px;border-radius:26px;padding:40px 44px;overflow:hidden;box-shadow:0 30px 80px rgba(0,0,0,.5)}
.bz-listras{position:absolute;inset:0;opacity:.10;background-image:repeating-linear-gradient(-50deg,#fff 0 3px,transparent 3px 44px)}
.bz-card .bz-pill{position:relative;left:0;top:0;opacity:1;background:#fff}
.bz-arg{position:relative;margin-top:26px;font-size:84px;font-weight:900;line-height:1.02;letter-spacing:-.01em}
.bz-valor{position:relative;margin-top:34px;font-size:180px;font-weight:900;line-height:.9;letter-spacing:-.03em;white-space:nowrap;
  font-variant-numeric:lining-nums tabular-nums;text-shadow:0 10px 0 rgba(0,0,0,.15);transform-origin:0 50%;opacity:0}
.bz-vrot{position:relative;margin-top:16px;font-size:40px;font-weight:700;line-height:1.15;max-width:900px;opacity:0}
.bz-cfonte{position:absolute;left:44px;right:44px;bottom:30px;font-size:27px;font-weight:700;color:rgba(255,255,255,.9)}
.bz-bal{position:absolute;left:0;top:1090px}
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

// cena: { tipo, duracao, inicioGlobal, legendas, dados } (como robo/animacao.js → linhaDoTempo monta)
// dados: { papel, tela, destaque, rotulo_valor, quando_valor, marcos, fonte, pergunta_curta, duracaoVideo }
// Opcionais dos DEBATES DA SEMANA (robo/semana.js, 16/12/2026), vazios no debate do dia (fica tudo como antes):
//   sobre (o rótulo da abertura), sem_botoes (abertura sem SIM e NÃO), fixa_rotulo (o rótulo da pergunta fixa: "DEBATE 2"),
//   comenta (a linha de baixo do fim: "Comenta *2* + SIM ou NÃO"; o que está entre *asteriscos* fica em amarelo)
// parado = true: a página já abre no último quadro (tela parada, plano B quando a filmagem falha)
function htmlBalanca(cena, parado = false) {
  const d = cena.dados || {}, tipo = cena.tipo, papel = tipo === 'cena' ? d.papel : tipo;
  let h = cabeca().replace('</style>', CSS + '</style>').replace('<div class="faixa"></div>', '');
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
      <div class="bz-pill" style="color:${cor}">${papel === 'b' ? 'Quem critica' : 'Quem defende'}</div>
      ${palavrasHtml(d.tela, 'bz-arg')}
      ${d.destaque ? `<div class="bz-valor" id="val">${esc(d.destaque)}</div><div class="bz-vrot" id="vrot">${esc(d.rotulo_valor || '')}</div>` : ''}
      ${d.fonte ? `<div class="bz-cfonte">Fonte: ${esc(d.fonte)}</div>` : ''}</div>` + balancaSvg(papel);
  } else {
    h += `<div class="bz-chamada" id="ch">Agora é com <span class="bz-mark">você</span></div>` + botoes(730) +
      `<div class="bz-comenta" id="co">${d.comenta ? esc(d.comenta).replace(/\*([^*]+)\*/g, `<b style="color:${AMARELO}">$1</b>`)
        : `Comenta <b style="color:${LADO_A}">SIM</b> ou <b style="color:${LADO_B}">NÃO</b>`}</div>` + balancaSvg('');
  }
  h += `<div class="bz-logo"><b>E</b><span>VOCÊ?</span></div>
    <div class="bz-fixa" id="fixa"><small>${esc(d.fixa_rotulo || 'O DEBATE')}</small>${esc(d.pergunta_curta || '')}</div><div class="bz-prog"><i id="prog"></i></div>
    <div class="legenda" id="leg"><div id="legt"></div></div>`;
  const dados = { papel, duracao: cena.duracao, inicio: cena.inicioGlobal || 0, total: d.duracaoVideo || cena.duracao, destaque: d.destaque || '',
    quando_valor: d.quando_valor || '', marcos: (d.marcos || []).map(m => m.quando || ''), parado,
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
const norm=s=>String(s||'').toLowerCase().normalize('NFD').replace(/[\\u0300-\\u036f]/g,'').replace(/[^a-z0-9]/g,'');
// instante em que a voz diz a palavra (a primeira que começa igual); senão, o padrão
function quando(alvo,padrao){ const a=norm(String(alvo||'').split(/\\s+/)[0]); if(!a) return padrao;
  for(const l of C.legendas) for(const w of l.palavras) if(norm(w[0]).startsWith(a)) return w[1]; return padrao; }
function entra(el,t0,t,dy=40,dur=.35,dx=0){ if(!el)return; const p=easeOut((t-t0)/dur); el.style.opacity=p;
  el.style.transform='translate('+((1-p)*dx)+'px,'+((1-p)*dy)+'px)'; }
function estoura(el,t0,t,de=2.2,rot=0){ if(!el)return; const p=easeBack((t-t0)/.4); el.style.opacity=clamp((t-t0)/.15);
  el.style.transform='scale('+(de+(1-de)*p)+') rotate('+((1-clamp((t-t0)/.4))*rot)+'deg)'; }
function marca(el,t0,t){ if(!el)return; const p=easeOut((t-t0)/.45); el.style.backgroundSize=(p*100)+'% 100%'; el.style.color=p>.5?'${FUNDO}':'#fff'; }
// a balança: de "de" para "para" graus (negativo = lado A desce), com um balanço que assenta
function balanca(de,para,t0,t){ const v=$('#viga'); if(!v) return; const p=clamp((t-t0)/1.6), mola=1-Math.exp(-5*p)*Math.cos(9*p);
  const g=(de+(para-de)*mola)*Math.PI/180, dx=330*Math.cos(g), dy=330*Math.sin(g);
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
  if(P==='gancho'){
    entra($('#sobre'),0,t,0,.3);
    $$('.bz-perg .bz-w').forEach((w,i)=>entra(w,.05+i*.05,t,40,.3));
    marca($('.bz-perg .bz-mark'),1,t);
    const tb=quando('escolhe',Math.max(1.2,D-2.4)); estoura($('#sim'),tb,t,2.2,-8); estoura($('#nao'),tb+.22,t,2.2,8);
  } else if(P==='fato'){
    entra($('#rot'),.1,t,0,.4,-300);
    const ini=C.legendas.length?C.legendas[0].inicio:0, fim=C.legendas.length?C.legendas[C.legendas.length-1].fim:D;
    $('#tr').style.height=(easeOut((t-ini)/Math.max(1,fim-ini-1))*100)+'%';
    C.marcos.forEach((q,i)=>entra($('#m'+i),quando(q,ini+i*2),t,0,.45,120));
    entra($('#fo'),.8,t,0,.4);
  } else if(P==='a'||P==='b'){
    const b=P==='b', card=$('#card'), p=easeOut(t/.5);
    card.style.transform='translateX('+((1-p)*(b?1100:-1100))+'px) rotate('+((1-p)*(b?4:-4))+'deg)';
    $$('.bz-arg .bz-w').forEach((w,i)=>entra(w,.25+i*.09,t,40,.3));
    const tv=quando(C.quando_valor,Math.min(3,D*.5)); const vl=$('#val');
    if(vl){ estoura(vl,tv,t,.4); vl.textContent=contagem(C.destaque,(t-tv)/1); entra($('#vrot'),tv+.4,t,20,.4); }
    balanca(b?-10:0,b?10:-10,.2,t);
  } else {
    entra($('#ch'),0,t,60,.45); marca($('#ch .bz-mark'),.5,t);
    const tb=quando('comenta',Math.min(2,D*.4)); estoura($('#sim'),tb,t,2.2,-8); estoura($('#nao'),tb+.22,t,2.2,8);
    // depois de entrar, os dois botões pulsam, um de cada vez
    if(t>tb+.8){ const s=k=>1+.04*(.5-.5*Math.cos(Math.max(0,t-tb-.8-k)*Math.PI*2/.8)); $('#sim').style.transform='scale('+s(0).toFixed(3)+')'; $('#nao').style.transform='scale('+s(.4).toFixed(3)+')'; }
    entra($('#co'),tb+.5,t,40,.4);
    balanca(10,0,.2,t);
  }
  legenda(t);
};
window.addEventListener('load',()=>{
  const pronto=()=>{ window.setT(C.parado?Math.max(0,C.duracao-.05):0); document.body.dataset.pronto='1'; };
  const espera=Promise.all(['900 80px Archivo','800 60px Archivo','700 30px Archivo'].map(f=>document.fonts.load(f).catch(()=>null)));
  Promise.race([espera.then(()=>document.fonts.ready),new Promise(r=>setTimeout(r,8000))]).then(pronto,pronto);
});`;

module.exports = { htmlBalanca, palavrasComMarca, LADO_A, LADO_B };
