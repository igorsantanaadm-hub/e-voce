// 🎨 Visual do E Você?: telas 1080×1920 em HTML, fotografadas com o Chrome (Playwright).
// Estilo de telejornal: fundo azul-noite, marca vermelha, etiqueta colorida da editoria, manchete grande,
// foto ilustrativa com crédito e legenda da narração embaixo (acima da área que os botões do Reels/TikTok cobrem).
// Fonte: Archivo (Google Fonts, licença OFL), carregada na hora; sem internet, cai para Arial.
const fs = require('fs');
const os = require('os');
const path = require('path');

const LARGURA = 1080, ALTURA = 1920;
// E Você?: fundo roxo-noite, marca coral e destaque amarelo (o nome 'vermelho' ficou do Giro 60: é a cor da marca)
const COR = { noite: '#1E1035', noite2: '#33195A', vermelho: '#FF6B4A', amarelo: '#FFD166', branco: '#FFFFFF', cinza: '#CDBFE6' };
// cor da etiqueta de cada editoria (a que não estiver aqui usa o vermelho da marca)
const COR_EDITORIA = { 'politica': '#7B61FF', 'economia': '#1F9D55', 'trabalho': '#F77F00', 'seguranca': '#E63946',
  'educacao': '#3A86FF', 'saude': '#00A6C8', 'costumes': '#D6336C', 'meio ambiente': '#2A9D8F' };
const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').trim();
const corEditoria = ed => COR_EDITORIA[norm(ed)] || COR.vermelho;
const arq = p => 'file://' + path.resolve(p);

const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, x => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[x]));
// Números e a palavra entre *asteriscos* ficam em amarelo (o "60" do nome do canal não é dado: fica como está)
const destacar = s => esc(s).replace(/\*([^*]+)\*/g, '<b class="am">$1</b>').replace(/\b(\d+(?:[.,]\d+)*(?:\s?%)?)/gi, '<b class="am">$1</b>');

// ------------------------------------------------------------------ peças comuns
function cabeca() {
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><style>
@import url('https://fonts.googleapis.com/css2?family=Archivo:wght@500;700;800;900&display=block');
*{margin:0;padding:0;box-sizing:border-box}
html,body{width:${LARGURA}px;height:${ALTURA}px;overflow:hidden}
body{font-family:Archivo,'Liberation Sans',Arial,sans-serif;color:${COR.branco};position:relative;
  background:linear-gradient(160deg, ${COR.noite2} 0%, ${COR.noite} 55%, #071428 100%)}
.am{color:${COR.amarelo}}
.faixa{position:absolute;left:0;right:0;top:0;height:8px;background:${COR.vermelho}}
.logo{position:absolute;display:flex;align-items:center;gap:0;font-weight:900;letter-spacing:1px}
.logo .g{background:${COR.vermelho};color:#fff;border-radius:14px 0 0 14px;padding:6px 18px 6px 22px}
.logo .n{background:#fff;color:${COR.vermelho};border-radius:0 14px 14px 0;padding:6px 18px}
.data{position:absolute;right:60px;top:78px;font-size:34px;font-weight:600;color:${COR.cinza};text-align:right}
.pontos{position:absolute;left:60px;top:190px;display:flex;gap:14px}
.pontos i{display:block;width:70px;height:10px;border-radius:5px;background:rgba(255,255,255,.18)}
.pontos i.feito{background:rgba(255,255,255,.55)}
.pontos i.agora{background:${COR.vermelho}}
.etiqueta{position:absolute;left:60px;top:240px;font-size:38px;font-weight:800;text-transform:uppercase;letter-spacing:2px;
  padding:10px 26px;border-radius:10px}
.manchete{position:absolute;left:60px;right:60px;top:320px;height:300px;display:flex;align-items:center}
.manchete div{font-size:92px;font-weight:900;line-height:1.04;letter-spacing:-1px}
.foto{position:absolute;left:60px;right:60px;top:650px;height:700px;border-radius:28px;overflow:hidden;background:${COR.noite2};
  box-shadow:0 24px 60px rgba(0,0,0,.45)}
.foto img{width:100%;height:100%;object-fit:cover;display:block}
.foto .credito{position:absolute;left:0;right:0;bottom:0;padding:14px 22px;font-size:26px;font-weight:500;color:#fff;
  background:linear-gradient(transparent, rgba(0,0,0,.7))}
.foto .credito{display:flex;justify-content:space-between;gap:20px}
.foto .credito b{font-weight:800;white-space:nowrap}
.destaque{position:absolute;left:34px;top:34px;max-width:880px;background:${COR.amarelo};color:${COR.noite};font-size:92px;font-weight:900;
  line-height:1;padding:16px 30px;border-radius:18px;box-shadow:0 14px 40px rgba(0,0,0,.45);letter-spacing:-1px}
.semfoto{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;font-size:230px;font-weight:900;opacity:.25}
.legenda{position:absolute;left:60px;right:60px;top:1385px;height:220px;display:flex;align-items:center;justify-content:center}
.legenda div{font-size:64px;font-weight:800;line-height:1.12;text-align:center;background:rgba(7,20,40,.82);
  border-left:10px solid ${COR.vermelho};padding:18px 30px;border-radius:12px}
</style></head><body><div class="faixa"></div>`;
}
const logo = (x, y, tamanho) => `<div class="logo" style="left:${x}px;top:${y}px;font-size:${tamanho}px"><span class="g">E</span><span class="n">VOCÊ?</span></div>`;
// Diminui a fonte até o texto caber na caixa, DEPOIS de as fontes carregarem (senão mede com a fonte errada)
const AJUSTE = `<script>
const caber = () => document.querySelectorAll('[data-caber]').forEach(caixa => {
  const t = caixa.firstElementChild; let tam = parseFloat(getComputedStyle(t).fontSize);
  while ((t.scrollWidth > caixa.clientWidth || t.scrollHeight > caixa.clientHeight) && tam > 28) { tam -= 3; t.style.fontSize = tam + 'px'; }
});
const pronto = () => { caber(); document.body.dataset.pronto = '1'; };
window.addEventListener('load', () => {
  const espera = Promise.all(['900 80px Archivo', '800 60px Archivo', '600 30px Archivo'].map(f => document.fonts.load(f).catch(() => null)));
  Promise.race([espera.then(() => document.fonts.ready), new Promise(r => setTimeout(r, 8000))]).then(pronto, pronto);
});
</script></body></html>`;

// ------------------------------------------------------------------ telas
// tipo: 'gancho' | 'cena' | 'fechamento'
// dados: { tela, legenda, imagem (jpg), credito, editoria, indice (1, 2…), total, rotulo (ex.: "ter., 24/11 · manhã") }
function htmlTela(tipo, dados) {
  let h = cabeca();
  if (tipo === 'fechamento') {
    h += logo(190, 560, 150);
    h += `<div class="manchete" data-caber style="top:860px;height:260px;justify-content:center;text-align:center"><div style="font-size:96px">${destacar(dados.tela || 'Siga o *E Você?*')}</div></div>`;
    h += `<div style="position:absolute;left:80px;right:80px;top:1170px;text-align:center;font-size:44px;font-weight:600;color:${COR.cinza};line-height:1.3">` +
      `Os temas que dividem o Brasil, com dados e fontes.<br>Aqui o debate é seu: discorde à vontade.</div>`;
    if (dados.legenda) h += `<div class="legenda" data-caber style="top:1420px"><div>${destacar(dados.legenda)}</div></div>`;
    return h + AJUSTE;
  }
  h += logo(60, 60, 64);
  h += `<div class="data">${esc(dados.rotulo || '')}</div>`;
  if (tipo === 'cena' && dados.total) {
    h += '<div class="pontos">' + Array.from({ length: dados.total }, (_, i) =>
      `<i class="${i + 1 < dados.indice ? 'feito' : i + 1 === dados.indice ? 'agora' : ''}"></i>`).join('') + '</div>';
  }
  const etiqueta = tipo === 'gancho' ? (dados.serie || '') : dados.editoria;
  if (etiqueta) h += `<div class="etiqueta" style="background:${tipo === 'gancho' ? COR.vermelho : corEditoria(dados.editoria)}">${esc(etiqueta)}</div>`;
  h += `<div class="manchete" data-caber><div>${destacar(dados.tela)}</div></div>`;
  // destaque: o dado mais forte da notícia (número ou até 3 palavras), grande, em amarelo, sobre a foto
  // fonte: os veículos que confirmaram a notícia (o diferencial do canal aparecendo na tela)
  // texto longo diminui (até 12 letras: 92 px; até 20: 70 px; mais que isso: 54 px) para nunca estourar a foto
  const tamDestaque = String(dados.destaque || '').length <= 12 ? '' : String(dados.destaque).length <= 20 ? ' style="font-size:70px"' : ' style="font-size:54px"';
  const destaque = dados.destaque ? `<div class="destaque"${tamDestaque}>${esc(dados.destaque)}</div>` : '';
  const fonte = dados.fonte ? `<b>Fonte: ${esc(dados.fonte)}</b>` : '';
  h += '<div class="foto">' + (dados.imagem
    ? `<img src="${arq(dados.imagem)}"><div class="credito"><span>Imagem ilustrativa${dados.credito ? ' · ' + esc(dados.credito) : ''}</span>${fonte}</div>`
    : `<div class="semfoto" style="color:${corEditoria(dados.editoria)}">${tipo === 'cena' ? dados.indice : '?'}</div>${fonte ? '<div class="credito"><span></span>' + fonte + '</div>' : ''}`) + destaque + '</div>';
  if (dados.legenda) h += `<div class="legenda" data-caber><div>${destacar(dados.legenda)}</div></div>`;
  return h + AJUSTE;
}

// ------------------------------------------------------------------ telas ANIMADAS (28/11/2026)
// Mesma cara das telas paradas, mas cada cena é uma página com setT(t) (t em segundos desde o começo da cena):
// manchete entra palavra por palavra, foto entra e troca com transição e zoom lento, destaque "estoura" e o número conta,
// barra de progresso anda e a LEGENDA acende a palavra que está sendo falada. robo/animacao.js filma quadro a quadro.

// Palavras da manchete, com o destaque amarelo dos números e do *trecho entre asteriscos* (puro, testável)
function palavrasDaManchete(tela) {
  const saida = [];
  let dentro = false;
  for (const bruto of String(tela || '').split(/\s+/).filter(Boolean)) {
    let p = bruto;
    const abre = p.startsWith('*'), fecha = p.endsWith('*');
    p = p.replace(/^\*|\*$/g, '');
    if (abre) dentro = true;
    const am = dentro || (/\d/.test(p) && !/^60\b/.test(p));
    saida.push({ p, am });
    if (fecha) dentro = false;
  }
  return saida;
}

// Tela cheia (28/11/2026, pedido do Igor: "a foto no meio parece fraco"): imagem ocupando a tela toda com zoom lento,
// escurecida em cima (marca e editoria) e embaixo (manchete e legenda), que ficam por cima dela.
const CSS_CHEIA = `
.foto{left:0;right:0;top:0;height:${ALTURA}px;border-radius:0;box-shadow:none;z-index:0}
.sombra{position:absolute;left:0;right:0;z-index:1;pointer-events:none}
.sombra.cima{top:0;height:560px;background:linear-gradient(rgba(7,20,40,.88),rgba(7,20,40,0))}
.sombra.baixo{top:760px;bottom:0;background:linear-gradient(rgba(7,20,40,0),rgba(7,20,40,.78) 30%,rgba(7,20,40,.94))}
.logo,.data,.pontos,.etiqueta,.manchete,.legenda,.destaque,.fonte,.credito-ia{z-index:2}
.manchete{top:960px;height:340px;align-items:flex-end}
.manchete div{text-shadow:0 6px 30px rgba(0,0,0,.55)}
.destaque{position:absolute;left:60px;top:700px}
.fonte{position:absolute;left:60px;top:1318px;font-size:30px;font-weight:800;color:${COR.amarelo};opacity:0;letter-spacing:.5px}
.credito-ia{position:absolute;right:60px;top:130px;font-size:24px;font-weight:600;color:rgba(255,255,255,.8);text-align:right}
.data{z-index:2}
`;

// 25/12/2026: notícia sem foto vira só texto e a tela ficava PARADA (até 15 s). Uma luz larga e suave atravessa o fundo
// o tempo todo, atrás de tudo: nenhuma tela fica congelada e o texto continua fácil de ler.
const CSS_LUZ = `.luz{position:absolute;left:-400px;top:-100px;width:1100px;height:1500px;border-radius:50%;will-change:transform;
  background:radial-gradient(closest-side,rgba(255,255,255,.17),rgba(255,255,255,0))}`;
// a mesma função vai colada dentro das páginas (seg = segundo do vídeo)
const LUZ_JS = `function luz(seg){ const a=seg*.55; for(const l of document.querySelectorAll('.luz')) l.style.transform='translate('+(400+420*Math.sin(a)).toFixed(1)+'px,'+(250+300*Math.cos(a*.8)).toFixed(1)+'px)'; }`;

const CSS_ANIM = CSS_LUZ + `
.w{display:inline-block;will-change:transform,opacity;opacity:0}
.foto .fx{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;opacity:0;will-change:transform,opacity}
.foto .credito{z-index:2}
.destaque{z-index:3;transform-origin:left top;opacity:0}
.pontos i{position:relative;overflow:hidden}
.pontos i.agora{background:rgba(255,255,255,.18)}
.pontos i b{position:absolute;left:0;top:0;bottom:0;width:0;background:${COR.vermelho}}
#legt{font-size:64px;font-weight:800;line-height:1.14;text-align:center;background:rgba(7,20,40,.86);
  border-left:10px solid ${COR.vermelho};padding:18px 30px;border-radius:12px}
#legt .lw{display:inline-block}
#legt .lw.f{opacity:.5}
#legt .lw.a{color:${COR.noite};background:${COR.amarelo};border-radius:10px;padding:0 .1em;margin:0 -.04em}
`;

// O roteiro da animação que roda dentro da página (as funções de robo/animacao.js são coladas aqui)
const SCRIPT_ANIM = (contagemFn) => `
const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
const easeOut=x=>1-Math.pow(1-clamp(x),3);
const easeBack=x=>{x=clamp(x);const c1=1.7,c3=c1+1;return 1+c3*Math.pow(x-1,3)+c1*Math.pow(x-1,2);};
const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
const escH=s=>String(s).replace(/[&<>"]/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[x]));
const contagem=${contagemFn};
function entra(el,t0,t,dy=40,dur=.35,dx=0){ if(!el)return; const p=easeOut((t-t0)/dur); el.style.opacity=p;
  el.style.transform='translate('+((1-p)*dx)+'px,'+((1-p)*dy)+'px)'; }
let legAtual=-1;
function legenda(t){
  const ls=C.legendas, box=$('#legt'); if(!box||!ls.length) return;
  let i=ls.findIndex(l=>t>=l.inicio&&t<l.fim); if(i<0) i=t<ls[0].inicio?0:ls.length-1;
  if(i!==legAtual){ legAtual=i;
    box.innerHTML=ls[i].palavras.map(w=>'<span class="lw">'+escH(w[0])+'</span>').join(' ');
    box.style.fontSize=''; let tam=parseFloat(getComputedStyle(box).fontSize); const cx=$('#leg');
    while((box.scrollWidth>cx.clientWidth||box.offsetHeight>cx.clientHeight)&&tam>30){tam-=3;box.style.fontSize=tam+'px';} }
  const ws=ls[i].palavras; $$('#legt .lw').forEach((el,k)=>{const w=ws[k]; el.className='lw'+(t>=w[1]&&t<w[2]?' a':(t<w[1]?' f':''));});
}
function fotos(t){
  const imgs=$$('.fx'); let atual=0;
  imgs.forEach((im,k)=>{ const f=C.fotos[k]; if(!f) return;
    const op=k===0?easeOut((t+.35)/.35):(t<f.inicio?0:easeOut((t-f.inicio)/.3)); im.style.opacity=op;
    const p=clamp((t-f.inicio)/Math.max(.5,f.fim-f.inicio+.3)); const s=k%2?1.13-.1*p:1.03+.1*p;
    im.style.transform='scale('+s.toFixed(4)+')'; if(t>=f.inicio) atual=k; });
  const cr=$('#cred'); if(cr&&C.fotos[atual]) cr.textContent=C.fotos[atual].ia?'Imagem gerada por IA':(C.fotos[atual].video?'Vídeo ilustrativo':C.fotos[atual].seq&&!C.fotos[atual].seq.cena?'Arte sobre foto':'Imagem ilustrativa')+(C.fotos[atual].credito?' · '+C.fotos[atual].credito:'');
}
// vídeo de fundo: a cada quadro vai para o instante certo (em loop) e espera a imagem chegar
function videos(t){
  return Promise.all($$('video.fx').map(vd=>{ const k=$$('.fx').indexOf(vd), f=C.fotos[k]; if(!f||!vd.duration) return null;
    const alvo=Math.max(0,t-f.inicio)%Math.max(.5,vd.duration-.1); if(Math.abs(vd.currentTime-alvo)<.001) return null;
    return new Promise(ok=>{ const fim=()=>{vd.removeEventListener('seeked',fim);ok();}; vd.addEventListener('seeked',fim); setTimeout(fim,1500); vd.currentTime=alvo; }); }));
}
${LUZ_JS}
window.setT=function(t){
  luz(C.inicio+t);
  if(C.tipo==='fechamento'){
    const lg=$('.logo'); if(lg){const p=easeBack(t/.5); lg.style.transform='scale('+(.7+.3*p)+')'; lg.style.opacity=clamp(t/.25);}
    $$('.w').forEach((w,i)=>entra(w,.25+i*.06,t,36)); entra($('#sub'),.6,t,30); legenda(t); return;
  }
  const pronta=C.tipo==='gancho', te=pronta?t+5:t;   // abertura PRONTA no quadro 0 (é a capa nas redes): as entradas usam o relógio adiantado
  entra($('.etiqueta'),0,te,0,.3,-60);
  $$('.w').forEach((w,i)=>entra(w,.08+i*.045,te,36,.32));
  const ft=$('.foto'); if(ft){ft.style.opacity=easeOut((te+.15)/.3);}
  fotos(t);
  const dt=$('.destaque'); if(dt&&C.destaque){ const t0=C.tipo==='gancho'?.6:.45; const p=easeBack((te-t0)/.35);
    dt.style.opacity=clamp((te-t0)/.12); dt.style.transform='scale('+(.6+.4*p)+') rotate('+((1-clamp((te-t0)/.35))*-4)+'deg)';
    dt.textContent=contagem(C.destaque,(te-t0)/.9); }
  const fo=$('#fonte'); if(fo) fo.style.opacity=clamp((te-.6)/.3);
  const bar=$('.pontos i.agora b'); if(bar) bar.style.width=(clamp(t/C.duracao)*100)+'%';
  legenda(t);
  return Promise.all([videos(t), aplicarSequencias(C.fotos.map(f=>f.seq), t)]);   // foto num estilo: põe o quadro certo (robo/estilos.js)
};
window.addEventListener('load',()=>{
  const pronto=()=>{ document.querySelectorAll('[data-caber]').forEach(caixa=>{ const t=caixa.firstElementChild;
      let tam=parseFloat(getComputedStyle(t).fontSize);
      while((t.scrollWidth>caixa.clientWidth||t.scrollHeight>caixa.clientHeight)&&tam>28){tam-=3;t.style.fontSize=tam+'px';} });
    const vids=$$('video.fx').map(vd=>vd.readyState>=2?null:new Promise(ok=>{vd.addEventListener('loadeddata',ok,{once:true});vd.addEventListener('error',ok,{once:true});setTimeout(ok,10000);}));
    Promise.all(vids).then(()=>window.setT(0)).then(()=>{ document.body.dataset.pronto='1'; }); };
  const espera=Promise.all(['900 80px Archivo','800 60px Archivo','600 30px Archivo'].map(f=>document.fonts.load(f).catch(()=>null)));
  Promise.race([espera.then(()=>document.fonts.ready),new Promise(r=>setTimeout(r,8000))]).then(pronto,pronto);
});`;

// cena: { tipo, duracao, legendas: [{ inicio, fim, palavras: [{ p, inicio, fim }] }], fotos: [{ arquivo, credito, inicio, fim }],
//         dados: { tela, editoria, destaque, fonte, indice, total, rotulo, serie } }
function htmlAnimado(cena) {
  // formato balança (08/12/2026): páginas próprias, sem foto (robo/balanca.js)
  if ((cena.dados || {}).formato === 'balanca') return require('./balanca').htmlBalanca(cena);
  const d = cena.dados || {}, tipo = cena.tipo;
  let h = cabeca().replace('</style>', CSS_ANIM + (cena.tipo === 'fechamento' ? '' : CSS_CHEIA) + '</style>') + '<div class="luz"></div>';
  if ((cena.fotos || []).some(f => f.quadros)) h = h.replace('</style>', require('./estilos').CSS_ESTILO + '</style>');
  const manchete = palavrasDaManchete(d.tela || (tipo === 'fechamento' ? 'Siga o *E Você?*' : ''))
    .map(w => `<span class="w${w.am ? ' am' : ''}">${esc(w.p)}</span>`).join(' ');
  if (tipo === 'fechamento') {
    h += logo(190, 560, 150);
    h += `<div class="manchete" data-caber style="top:860px;height:260px;justify-content:center;text-align:center"><div style="font-size:96px">${manchete}</div></div>`;
    h += `<div id="sub" style="position:absolute;left:80px;right:80px;top:1170px;text-align:center;font-size:44px;font-weight:600;color:${COR.cinza};line-height:1.3;opacity:0">` +
      `Os temas que dividem o Brasil, com dados e fontes.<br>Aqui o debate é seu: discorde à vontade.</div>`;
  } else {
    h += logo(60, 60, 64);
    h += `<div class="data">${esc(d.rotulo || '')}</div>`;
    if (tipo === 'cena' && d.total) h += '<div class="pontos">' + Array.from({ length: d.total }, (_, i) =>
      i + 1 < d.indice ? '<i class="feito"></i>' : i + 1 === d.indice ? '<i class="agora"><b></b></i>' : '<i></i>').join('') + '</div>';
    const etiqueta = tipo === 'gancho' ? (d.serie || '') : d.editoria;
    if (etiqueta) h += `<div class="etiqueta" style="opacity:0;background:${tipo === 'gancho' ? COR.vermelho : corEditoria(d.editoria)}">${esc(etiqueta)}</div>`;
    h += `<div class="manchete" data-caber><div>${manchete}</div></div>`;
    const tamDestaque = String(d.destaque || '').length <= 12 ? '' : String(d.destaque).length <= 20 ? ' style="font-size:70px"' : ' style="font-size:54px"';
    const fotos = (cena.fotos || []).map((f, i) => f.quadros ? `<img class="fx" data-seq="${i}" src="${arq(f.quadros[0])}">` : f.video
      ? `<video class="fx" src="${arq(f.arquivo)}" muted playsinline preload="auto"></video>`
      : `<img class="fx" src="${arq(f.arquivo)}">`).join('');
    h += `<div class="foto" style="opacity:0">` + (fotos ||
      `<div class="semfoto" style="color:${corEditoria(d.editoria)}">${tipo === 'cena' ? d.indice : '?'}</div><div class="luz"></div>`) + '</div>' +
      '<div class="sombra cima"></div><div class="sombra baixo"></div>' +
      `<div class="credito-ia" id="cred">${fotos ? 'Imagem ilustrativa' : ''}</div>` +
      (d.fonte ? `<div class="fonte" id="fonte">Fonte: ${esc(d.fonte)}</div>` : '') +
      (d.destaque ? `<div class="destaque"${tamDestaque}>${esc(d.destaque)}</div>` : '');
  }
  h += `<div class="legenda" id="leg"${tipo === 'fechamento' ? ' style="top:1420px"' : ''}><div id="legt"></div></div>`;
  const dados = { tipo, duracao: cena.duracao, inicio: cena.inicioGlobal || 0, destaque: d.destaque || '',
    legendas: (cena.legendas || []).map(l => ({ inicio: l.inicio, fim: l.fim, palavras: l.palavras.map(w => [w.p, w.inicio, w.fim]) })),
    fotos: (cena.fotos || []).map(f => ({ seq: f.quadros ? { quadros: f.quadros.map(arq), laco: f.laco, fps: f.quadros_fps, cena: !!f.inteira, inicio: require('./estilos').inicioDaSequencia(tipo, f, f.inicio) } : null, inicio: f.inicio, fim: f.fim, credito: f.credito || '', ia: !!f.ia, video: !!f.video })) };
  const { contagem } = require('./animacao');
  return h + '<script>window.C=' + JSON.stringify(dados).replace(/</g, '\\u003c') + ';' + require('./estilos').SCRIPT_SEQUENCIA + SCRIPT_ANIM(contagem.toString()) + '</script></body></html>';
}

// ------------------------------------------------------------------ renderização
// O servidor do GitHub (ubuntu-latest) já vem com o Google Chrome; aqui só apontamos para ele.
const CHROME = process.env.CHROME_PATH || ['/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser',
  'C:/Program Files/Google/Chrome/Application/chrome.exe'].find(p => fs.existsSync(p));
async function abrirNavegador(extras = []) {   // extras: opções a mais do Chrome (o papel 3D pede o desenho 3D por processador)
  const { chromium } = require('playwright-core');
  if (!CHROME) throw new Error('Chrome não encontrado no servidor (defina CHROME_PATH)');
  return chromium.launch({ executablePath: CHROME, args: ['--allow-file-access-from-files', '--disable-web-security', ...extras] });
}
// Gera um PNG de cada tela. telas = [{ html, destino }]
async function renderizar(telas) {
  const nav = await abrirNavegador();
  try {
    const pag = await nav.newPage({ viewport: { width: LARGURA, height: ALTURA } });
    const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'giro-html-'));
    for (const [i, t] of telas.entries()) {
      const html = path.join(pasta, 'tela' + i + '.html');
      fs.writeFileSync(html, t.html);
      await pag.goto('file://' + html);
      await pag.waitForFunction(() => document.body.dataset.pronto === '1', null, { timeout: 20000 });
      fs.mkdirSync(path.dirname(t.destino), { recursive: true });
      await pag.screenshot({ path: t.destino, type: 'png' });
    }
  } finally { await nav.close(); }
  return telas.map(t => t.destino);
}

module.exports = { cabeca, esc, LARGURA, ALTURA, COR, htmlTela, htmlAnimado, palavrasDaManchete, renderizar, abrirNavegador, destacar, corEditoria };
