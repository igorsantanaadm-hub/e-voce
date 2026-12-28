// 🖥️ VÍDEO LONGO EM TELA CHEIA (1920×1080), com cenas desenhadas a partir da fala (config.yml → semana.montagem: palco). [motor]
// Veio do Sabia Não? (palco-longo.js, 25/12/2026). Este arquivo é IGUAL no Giro 60, no VARzeiro e no E Você?; o que é de cada canal
// (cores, regras, cartão da direita) fica em canal.js. palco-kit, palco-receita e diretor são cópias da fábrica (repo fabrica, motor/).
//   1. sincronia.js ouve a narração e diz a hora de cada palavra;
//   2. a IA (diretor.js) escreve a receita de cada cena, em lotes, e olha o resultado antes de valer;
//   3. o Chrome desenha quadro a quadro, em pedaços apagados logo depois, e o FFmpeg junta com a voz e a trilha.
// Quadro (cena sem IA): placar e pergunta final são escritos pelo CÓDIGO, com os dados já conferidos.
// Se algo falhar aqui, semana.js faz o vídeo de sempre (em pé + painel) com a mesma narração.
const fs = require('fs'), os = require('os'), path = require('path');
const { execFileSync } = require('child_process');
const c = require('../comum'), R = require('./palco-receita'), { dirigir } = require('./diretor'), sinc = require('./sincronia'), canal = require('./canal');
const TELA = { width: 1920, height: 1080 }, FPS = 30, FAIXA = 1.9;   // FAIXA = segundos da faixa que abre cada capítulo
const LOTE = 10, PEDACO = 1200;                                       // cenas por pedido à IA · quadros por pedaço
const semAst = s => String(s || '').replace(/\*/g, '').replace(/\s+/g, ' ').trim();

// ------------------------------------------------------------------ regras puras (testáveis)
// blocos da narração + horários → cenas com começo, fim, palavras e capítulo (-1 = abertura, -2 = fechamento)
function linhaDoTempo(blocos, duracoes, horarios, cenas) {
  let t = 0; const ordem = [...new Set(cenas.map(x => x.noticia))];
  return blocos.map((b, i) => { const ini = t; t += duracoes[i];
    return { tipo: b.tipo, cena: b.cena, fala: b.texto, tela: b.frases[0].tela || '', ini, dur: duracoes[i], cap: b.tipo === 'cena' ? ordem.indexOf(cenas[b.cena].noticia) : b.tipo === 'gancho' ? -1 : -2,
      palavras: horarios[i].map(p => ({ p: p.p, ini: ini + p.ini, fim: ini + p.fim })) }; });
}
// legenda em pedaços, cortando na pontuação e sem deixar palavrinha solta no fim
function legendas(palavras, maxP = 7, maxL = 38) {
  const saida = []; let g = []; const fecha = () => { if (g.length) saida.push(g); g = []; };
  for (const w of palavras) {
    if (g.length && (g.length >= maxP || g.concat(w).map(x => x.p).join(' ').length > maxL)) { const solta = g.length > 1 && /^(de|da|do|das|dos|em|no|na|nos|nas|por|para|com|sem|que|e|o|a|os|as|um|uma|ao|se|só)$/i.test(g[g.length - 1].p) ? g.pop() : null; fecha(); if (solta) g.push(solta); }
    g.push(w); if (/[.!?…]$/.test(w.p) || (/[,;:]$/.test(w.p) && g.length > 1)) fecha();
  }
  fecha();
  return saida.map((w, i) => ({ ini: w[0].ini, fim: saida[i + 1] ? saida[i + 1][0].ini : w[w.length - 1].fim + 0.35, w }));
}
// cena longa → uma cena por frase, sem deixar pedaço com menos de "minimo" segundos (quadro não se parte)
function partirCenas(linha, maximo = 7, minimo = 3) {
  return linha.flatMap(x => {
    if (x.dur <= maximo || x.quadro) return [x];
    const partes = []; let g = [], ini = x.ini;
    x.palavras.forEach((w, i) => { g.push(w); const prox = x.palavras[i + 1]; if (!prox || !/[.!?…]$/.test(w.p)) return;
      const corte = (w.fim + prox.ini) / 2; if (corte - ini < minimo || x.ini + x.dur - corte < minimo) return;
      partes.push([g, ini, corte]); g = []; ini = corte; });
    partes.push([g, ini, x.ini + x.dur]);
    return partes.map(([ps, a, b]) => Object.assign({}, x, { ini: a, dur: b - a, palavras: ps, fala: ps.map(p => p.p).join(' ') }));
  });
}
// lotes de até "max" cenas para a IA, sem separar as de um mesmo capítulo e sem as que são quadro
function lotes(linha, max = LOTE) {
  const caps = []; linha.forEach((x, i) => { if (x.quadro) return; const u = caps[caps.length - 1]; if (u && linha[u[0]].cap === x.cap) u.push(i); else caps.push([i]); });
  return caps.reduce((ls, cap) => { const u = ls[ls.length - 1]; if (u && u.length + cap.length <= max) u.push(...cap); else ls.push(cap.slice()); return ls; }, []);
}
// capítulos da barra: abertura, cada assunto e fechamento
function capitulosDaLinha(linha, titulos) {
  const caps = [];
  linha.forEach(x => { const u = caps[caps.length - 1]; if (u && u.n === x.cap) u.fim = x.ini + x.dur; else caps.push({ n: x.cap, numero: x.cap >= 0 ? x.cap + 1 : 0, titulo: titulos[x.cap] || '', ini: x.ini, fim: x.ini + x.dur }); });
  return caps;
}
// consertos do código na receita da IA (puro, testável): objeto não fica atrás do cartão da direita, gente não tomba nem gira (nem avião: parece queda),
// e laboratório, cozinha, mar... só aparecem quando a fala é sobre isso
const LUGAR = { laboratorio: /cien|pesquis|vacin|rem[eé]d|sa[uú]de|v[ií]rus|doen|exame|hospital|m[eé]dic|estud/i, cozinha: /comida|aliment|carne|arroz|feij|caf[eé]|cozinh|restaurante|refei|supermercado/i, fundo_mar: /\bmar\b|oceano|submar|peixe/i,
  espaco: /espa[cç]|planeta|lua\b|sat[eé]lite|foguete|astr|nasa/i, neve: /neve|nevasca|frio|gelo|inverno/i, deserto: /deserto|seca\b|calor/i, floresta: /florest|amaz|mata\b|desmat|[aá]rvore/i };
const NEUTROS = ['quadro', 'cidade', 'raios', 'sala', 'dia'], GENTE = /(^|-)(busts?|person|people|man|woman|worker|judge|scientist|teacher|farmer|family|child|boy|girl)(-|$)/;
function consertar(r, fala, i = 0, anterior = '') {
  const troca = n => { let k = i; while (NEUTROS[k % 5] === anterior) k++; return LUGAR[n] && !LUGAR[n].test(fala) ? NEUTROS[k % 5] : n; };
  r.cenario = troca(r.cenario); if (r.cenario_depois && troca(r.cenario_depois.qual) !== r.cenario_depois.qual) delete r.cenario_depois;
  r.elementos.forEach(e => { const meia = e.tam / 2 * (e.quantos > 1 && e.forma === 'fila' ? e.quantos * .92 : e.quantos > 1 ? 1.4 : 1), max = 50 + (46 - meia) / 1.25;
    e.x = Math.min(e.x, max); e.acoes.forEach(a => { if (a.para_x != null) a.para_x = Math.min(a.para_x, max); if ((GENTE.test(e.peca || '') || /airplane|helicopter/.test(e.peca || '')) && ['tomba', 'gira'].includes(a.faz)) a.faz = 'balanca'; }); });
  // câmera que anda para a direita empurraria o objeto para trás do cartão
  if (r.camera && (r.camera.faz === 'segue' || (r.camera.faz === 'aproxima' && r.elementos.some(e => e.x > 58 || e.acoes.some(a => a.para_x > 58))))) delete r.camera;
  return r;
}
const receitaDoQuadro = q => ({ ideia: 'quadro: ' + q.tipo, cenario: q.cenario || 'quadro', elementos: [], efeitos: [], fluxos: [], passagem: 'faixas' });
// linha (já partida) + receitas → o que a página desenha
function preparar(linha, receitas) {
  let cenAnt = '';
  const prontas = linha.map((x, i) => {
    const r = x.quadro ? receitaDoQuadro(x.quadro) : R.conferirReceita(receitas[i], x.fala, { primeira: i === 0, tela: x.tela, humores: [], proibir: canal.PROIBIR }).receita, ant = linha[i - 1];
    if (!x.quadro) consertar(r, x.fala, i, cenAnt); cenAnt = x.quadro ? '' : r.cenario;
    if (r.passagem === 'tentaculos') r.passagem = 'faixas';   // tentáculo é do polvo do Sabia Não?
    const seg = (w, pad) => { const q = w && x.palavras.find(p => R.norm(p.p) === w); return q ? +(q.ini - x.ini - 0.08).toFixed(3) : pad; };
    const figs = x.quadro ? [] : R.marcarTempos(r, x.dur, seg, i);
    Object.assign(r, { primeira: i === 0, ultima: i === linha.length - 1, passagem_antes: 'faixas' });
    const novoCap = x.cap >= 0 && (!ant || ant.cap !== x.cap), mesmo = !!ant && ant.cap === x.cap;
    return { ini: x.ini, dur: x.dur, tela: x.tela, cap: x.cap, receita: r, figs, legendas: legendas(x.palavras), quadro: x.quadro || null, ficha: x.ficha || null, novoCap,
      mesmoTitulo: mesmo && ant.tela === x.tela && !ant.quadro, mesmaFicha: mesmo && JSON.stringify(ant.ficha) === JSON.stringify(x.ficha) };
  });
  if (canal.ajustar) canal.ajustar(prontas.map(x => x.receita), linha);   // E Você?: os dois lados iguais
  return prontas.map((x, i, l) => { if (i) x.receita.passagem_antes = l[i - 1].receita.passagem; return x; });
}

// ------------------------------------------------------------------ a página
const b64 = (arq, mime) => 'data:' + mime + ';base64,' + fs.readFileSync(arq).toString('base64');
function html(cenas, caps, { limpo = false } = {}) {
  const nomes = [...new Set(cenas.flatMap(x => x.figs))], js = o => JSON.stringify(o).replace(/</g, '\\u003c'), E = canal.EST;
  const fonte = p => '@font-face{font-family:Archivo;font-weight:' + p + ';src:url(' + b64(path.join(__dirname, 'fontes', 'archivo-latin-' + p + '-normal.woff2'), 'font/woff2') + ')}';
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><style>${fonte(700)}${fonte(900)}
*{margin:0;padding:0;box-sizing:border-box;word-spacing:.1em}html,body{width:1920px;height:1080px;overflow:hidden;background:${E.escuro};font-family:Archivo,'Liberation Sans',Arial,sans-serif;font-weight:700;color:#fff}
body>*{position:absolute}.ct{-webkit-text-stroke:14px ${E.escuro};paint-order:stroke fill;font-weight:900;text-align:center;text-wrap:balance}.am{color:${E.ouro}}
#tit{left:90px;width:1300px;top:42px;line-height:1.04;filter:drop-shadow(0 7px 0 rgba(0,0,0,.3))}#tit span{display:inline-block;white-space:pre}
#cap{right:44px;top:44px;width:430px;background:${E.escuro};border-radius:26px;padding:10px 22px 10px 10px;font-size:25px;line-height:1.12;display:flex;align-items:center;gap:14px}
#cap i{font-style:normal;font-weight:900;font-size:27px;background:${E.lacre};border-radius:18px;min-width:50px;height:50px;display:flex;align-items:center;justify-content:center;flex:none}#cap u{text-decoration:none;text-wrap:balance}
#ficha{right:44px;top:190px;width:430px;background:${E.escuro};border:6px solid #fff;border-radius:30px;box-shadow:0 14px 0 rgba(0,0,0,.25);overflow:hidden;text-align:center}
#ficha .et{padding:14px 16px;font-weight:900;font-size:30px;text-transform:uppercase;letter-spacing:.5px}#ficha .co{padding:22px 24px 20px}
#ficha .nu{font-weight:900;color:${E.ouro};line-height:1;letter-spacing:-1px;white-space:nowrap;display:inline-block}#ficha .tx{font-size:32px;line-height:1.16;margin-top:12px;text-wrap:balance}#ficha .fo{font-size:21px;line-height:1.25;color:${E.claro};background:rgba(255,255,255,.08);padding:12px 18px}
#ficha svg{display:block;margin:16px auto 0}
#quadro{left:90px;top:176px;width:1300px;height:650px;display:none;flex-direction:column;align-items:center;justify-content:center;gap:16px}
#quadro .jogo{display:grid;grid-template-columns:1fr 210px 1fr;align-items:center;width:1300px;background:#fff;color:${E.escuro};border-radius:22px;font-weight:900;font-size:46px;line-height:1.05;box-shadow:0 8px 0 rgba(0,0,0,.28)}
#quadro.poucos{gap:26px}#quadro.poucos .jogo{font-size:58px;grid-template-columns:1fr 270px 1fr}#quadro.poucos .jogo>*{padding-top:34px;padding-bottom:34px}#quadro.dois{display:grid!important;grid-template-columns:1fr 1fr;align-content:center}#quadro.dois .jogo{width:100%;grid-template-columns:1fr 130px 1fr;font-size:29px}
#quadro .jogo>*{padding:16px 24px}#quadro .jogo>:first-child{text-align:right}#quadro .jogo b{background:${E.lacre};color:#fff;text-align:center;align-self:stretch;display:flex;align-items:center;justify-content:center;font-size:1.25em;white-space:nowrap;padding:10px}#quadro .jogo small{display:block;font-size:.5em}
#quadro .perg{font-size:96px;line-height:1.05}#quadro .bts{display:flex;gap:60px;margin-top:40px}#quadro .bt{width:420px;padding:26px 0;border-radius:80px;text-align:center;font-weight:900;font-size:96px;line-height:1;border:8px solid #fff;box-shadow:0 14px 0 rgba(0,0,0,.28)}#quadro .com{font-size:46px;margin-top:26px;-webkit-text-stroke-width:10px}
#leg{left:90px;width:1300px;top:850px;height:150px;display:flex;align-items:center;justify-content:center;font-size:58px;line-height:1.14}#leg b{display:inline-block;padding:0 9px 3px;margin:0 -4px;border-radius:14px;font-weight:900}#leg b.on{background:${E.lacre}}
#barra{left:44px;right:44px;bottom:22px;height:12px;display:flex;gap:6px}#barra div{height:12px;border-radius:9px;background:rgba(0,0,0,.45);overflow:hidden}#barra span{display:block;height:12px;background:${E.ouro};border-radius:9px;width:0}
#faixa{left:0;top:330px;width:1920px;height:330px;background:${E.lacre};border-top:14px solid ${E.ouro};border-bottom:14px solid ${E.ouro};display:flex;align-items:center;gap:60px;padding:0 130px}
#faixa i{font-style:normal;font-weight:900;font-size:190px;line-height:1;color:${E.ouro};-webkit-text-stroke:18px ${E.escuro};paint-order:stroke fill;flex:none}#faixa div{line-height:1.05;text-align:left}
${limpo ? 'body>div{display:none!important}' : ''}</style></head><body><canvas id="pal" width="1920" height="1080"></canvas>
<div class="ct" id="tit"></div><div id="quadro"></div><div id="ficha"></div><div id="cap"><i></i><u></u></div><div id="leg"><div class="ct"></div></div><div id="barra"></div><div id="faixa"><i></i><div class="ct"></div></div>
${nomes.map(n => `<img data-peca="${n}" style="display:none" src="data:image/svg+xml;base64,${Buffer.from(R.svgDaFigura(n)).toString('base64')}">`).join('')}
<script>${fs.readFileSync(path.join(__dirname, 'palco-kit.js'), 'utf8')}</script><script>
const C=${js(cenas.map(({ figs, ...x }) => x))},CAPS=${js(caps)},EST=${js(E)},FAIXA=${FAIXA};
const $=s=>document.querySelector(s),esc=s=>String(s==null?'':s).replace(/[&<>"]/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[x])),lim=(x,a=0,b=1)=>Math.min(b,Math.max(a,x)),sai=k=>1-Math.pow(1-k,3);
const mola=k=>k<=0?0:k>=1?1:1-Math.exp(-6.5*k)*Math.cos(k*11),fig=n=>document.querySelector('img[data-peca="'+n+'"]');let ultT=null,ultL=null,ultC=null;const prontas=new Map();
// só as 2 últimas cenas ficam montadas: um vídeo longo tem dezenas e o Chrome ficaria sem memória
function cena(i){if(!prontas.has(i)){if(prontas.size>1)prontas.delete(prontas.keys().next().value);prontas.set(i,PALCO.criar($('#pal'),EST,JSON.parse(JSON.stringify(C[i].receita)),C[i].dur,fig))}return prontas.get(i)}
function titulo(t){let on=false;return String(t).split(/\\s+/).filter(Boolean).map(w=>{if(w[0]==='*')on=true;const o='<span'+(on?' class="am"':'')+'>'+esc(w.replace(/\\*/g,''))+'</span>';if(w.lastIndexOf('*')>0)on=false;return o}).join(' ')}
function caber(el,z,altura,largura){el.style.fontSize=z+'px';while((el.scrollHeight>altura||el.scrollWidth>largura)&&z>26){z-=3;el.style.fontSize=z+'px'}}
// balança dos dois lados (E Você?): pende para quem fala e volta ao meio
const balanca=()=>'<svg width="370" height="190" viewBox="0 0 370 190"><path d="M185 30V170M125 172H245" stroke="#fff" stroke-width="12" stroke-linecap="round"/><g id="viga"><path d="M55 34H315" stroke="#fff" stroke-width="12" stroke-linecap="round"/></g><circle cx="185" cy="34" r="14" fill="'+EST.ouro+'"/>'+['a','b'].map(l=>'<g id="p'+l+'"><path d="M0 0L-42 62M0 0L42 62" stroke="#fff" stroke-width="5"/><path d="M-52 62H52Q44 98 0 98Q-44 98 -52 62Z" fill="'+EST[l]+'"/></g>').join('')+'</svg>';
function fichaHtml(f){return '<div class="et" style="background:'+(f.cor||EST.lacre)+(f.cor===EST.ouro?';color:'+EST.escuro:'')+'">'+esc(f.etiqueta)+'</div>'+(f.lado||f.numero||f.texto?'<div class="co">'+(f.lado?balanca():'')+(f.numero?'<div class="nu">'+esc(f.numero)+'</div>':'')+(f.texto?'<div class="tx">'+esc(f.texto)+'</div>':'')+'</div>':'')+(f.fonte?'<div class="fo">'+esc(f.fonte)+'</div>':'')}
function quadroHtml(q){if(q.tipo==='placar')return q.jogos.map(j=>'<div class="jogo"><span>'+esc(j.mandante)+'</span><b>'+esc(j.gm)+' x '+esc(j.gv)+'</b><span>'+esc(j.visitante)+(j.nota?'<small>'+esc(j.nota)+'</small>':'')+'</span></div>').join('');
 return '<div class="perg ct">'+titulo(q.pergunta)+'</div><div class="bts"><div class="bt" style="background:'+EST.a+'">SIM</div><div class="bt" style="background:'+EST.b+'">NÃO</div></div><div class="com ct">'+titulo(q.comenta||'')+'</div>'}
$('#barra').innerHTML=CAPS.map(k=>'<div style="flex:'+(k.fim-k.ini)+'"><span></span></div>').join('');
window.renderAt=t=>{let i=C.findIndex(x=>t<x.ini+x.dur);if(i<0)i=C.length-1;const x=C[i],q=t-x.ini,resta=x.dur-q,k=CAPS.find(z=>z.n===x.cap),seguinte=C[i+1],atraso=x.novoCap?FAIXA-.1:.28;cena(i)(q);
 if(ultT!==i){$('#tit').innerHTML=titulo(x.quadro&&x.quadro.tipo==='pergunta'?'':x.tela);caber($('#tit'),88,112,1300);const Q=$('#quadro');Q.style.display=x.quadro?'flex':'none';Q.className=x.quadro&&(x.quadro.jogos||[]).length>5?'dois':x.quadro&&(x.quadro.jogos||[]).length<4?'poucos':'';if(x.quadro){Q.innerHTML=quadroHtml(x.quadro);if(x.quadro.tipo==='pergunta')caber(Q.querySelector('.perg'),104,340,1300)}
  $('#ficha').style.display=x.ficha?'block':'none';if(x.ficha){$('#ficha').innerHTML=fichaHtml(x.ficha);const n=$('#ficha .nu');if(n){let z=104;n.style.fontSize=z+'px';while(n.offsetWidth>345&&z>34){z-=3;n.style.fontSize=z+'px'}if(n.offsetWidth>345)n.style.whiteSpace='normal'}}ultT=i}
 $('#tit').style.opacity=seguinte&&seguinte.mesmoTitulo?1:lim(resta/.2);
 [...$('#tit').children].forEach((s,j)=>{if(x.mesmoTitulo||(!i&&!x.novoCap)){s.style.opacity=1;s.style.transform='';return}const u=q-atraso-j*.06,m=mola(lim(u/.5));s.style.opacity=lim(u/.12);s.style.transform='translateY('+46*(1-m)+'px) scale('+(.6+.4*m)+')'});
 if(x.ficha){const m=x.mesmaFicha||!i?1:sai(lim((q-atraso-.1)/.45)),fim=seguinte&&seguinte.mesmaFicha?1:lim(resta/.2);$('#ficha').style.opacity=Math.min(m,fim);$('#ficha').style.transform='translateX('+500*(1-m)+'px)';const n=$('#ficha .nu');if(n&&!x.mesmaFicha)n.style.transform='scale('+mola(lim((q-atraso-.3)/.6))+')';
  if(x.ficha.lado){const alvo={a:-1,b:1}[x.ficha.lado]||0,so=C.slice(i).find(z=>!z.ficha||z.ficha.lado!==x.ficha.lado||z.cap!==x.cap),fimLado=so?so.ini:x.ini+x.dur,prim=C.slice(0,i+1).reverse().findIndex(z=>!z.ficha||z.ficha.lado!==x.ficha.lado||z.cap!==x.cap),ini=prim<0?0:C[i-prim+1].ini,v=alvo*mola(lim((t-ini-.4)/1.1))*sai(lim((fimLado-t-.15)/.6)),g=v*11*Math.PI/180;$('#viga').setAttribute('transform','rotate('+v*11+' 185 34)');[['a',-1],['b',1]].forEach(([l,s])=>$('#p'+l).setAttribute('transform','translate('+(185+s*130*Math.cos(g))+' '+(34+s*130*Math.sin(g))+')'))}}
 if(x.quadro){[...$('#quadro').querySelectorAll('.jogo,.perg,.bt,.com')].forEach((s,j)=>{const m=mola(lim((q-atraso-j*.12)/.55));s.style.opacity=lim((q-atraso-j*.12)/.12);s.style.transform='scale('+(.7+.3*m)*(s.className==='bt'&&q>2?1+.03*Math.sin((q-2)*4+j*3.14):1)+')'})}
 if(ultC!==x.cap){$('#cap').style.display=k&&k.numero?'flex':'none';if(k&&k.numero){$('#cap i').textContent=k.numero;$('#cap u').textContent=k.titulo;$('#faixa i').textContent=k.numero;$('#faixa div').textContent=k.titulo;$('#faixa').style.display='flex';caber($('#faixa div'),96,300,1400)}ultC=x.cap}
 $('#cap').style.opacity=x.novoCap?lim((q-FAIXA)/.3):1;
 const f=x.novoCap&&q<FAIXA,en=sai(lim((q-.12)/.32)),so=Math.pow(lim((q-FAIXA+.3)/.3),2);$('#faixa').style.display=f?'flex':'none';if(f){$('#faixa').style.transform='translateX('+(-1960*(1-en)+1960*so)+'px)';const m=mola(lim((q-.35)/.6));$('#faixa i').style.transform='scale('+m+') rotate('+(-20*(1-m))+'deg)'}
 document.querySelectorAll('#barra span').forEach((s,j)=>{s.style.width=100*lim((t-CAPS[j].ini)/(CAPS[j].fim-CAPS[j].ini))+'%'});
 const l=x.legendas.find(z=>t>=z.ini-.04&&t<z.fim-.04),el=$('#leg .ct');if(l!==ultL){el.innerHTML=l?l.w.map(w=>'<b>'+esc(w.p)+'</b>').join(' '):'';ultL=l}
 if(l)[...el.children].forEach((b,j)=>{const w=l.w[j],on=t>=w.ini-.04&&t<(l.w[j+1]?l.w[j+1].ini:l.fim)-.04;b.className=on?'on':'';b.style.transform=on?'translateY('+(-8*Math.sin(Math.PI*lim((t-w.ini+.04)/.18)))+'px)':''});$('#leg').style.opacity=l?lim((t-l.ini+.04)/.08):0;
};
PALCO.deitar();Promise.all([document.fonts.load('700 40px Archivo'),document.fonts.load('900 40px Archivo'),...[...document.images].map(i=>i.decode())]).then(()=>{document.body.dataset.pronto='1'}).catch(e=>{document.body.dataset.erro=e.message||'erro'});
</script></body></html>`;
}

// ------------------------------------------------------------------ Chrome: fotografa os instantes pedidos
async function fotografar(pagina, instantes, pasta, nome) {
  fs.rmSync(pasta, { recursive: true, force: true }); fs.mkdirSync(pasta, { recursive: true });
  const arq = path.join(pasta, nome + '.html'); fs.writeFileSync(arq, pagina);
  const n = Math.max(1, Math.min(instantes.length, os.cpus().length, 4)), navs = await Promise.all(Array.from({ length: n }, () => require('../visual').abrirNavegador()));
  try {
    await Promise.all(navs.map(async (nav, k) => {
      const pag = await nav.newPage({ viewport: TELA }), erros = []; pag.on('pageerror', e => erros.push(e.message));
      await pag.goto('file://' + arq);
      await pag.waitForFunction(() => document.body.dataset.pronto === '1' || document.body.dataset.erro, null, { timeout: 90000 });
      const erro = await pag.evaluate(() => document.body.dataset.erro); if (erro) throw new Error('a página não abriu (' + erro + ')');
      const de = Math.floor(instantes.length * k / n), ate = Math.floor(instantes.length * (k + 1) / n);
      // a 1ª foto pode sair antes de a página pintar (o vídeo abria com 1 quadro preto, 25/12): tira fotos de ensaio até ter desenho
      for (let v = 0; v < 8 && de < ate; v++) { await pag.evaluate(t => window.renderAt(t), instantes[de]); const f = await pag.screenshot({ type: 'jpeg', quality: 92 }); if (v && f.length > 45000) break; await pag.waitForTimeout(100); }
      for (let q = de; q < ate; q++) { await pag.evaluate(t => window.renderAt(t), instantes[q]); await pag.screenshot({ path: path.join(pasta, nome + String(q).padStart(5, '0') + '.jpg'), type: 'jpeg', quality: 92 }); }
      if (erros.length) throw new Error('erro ao desenhar (' + erros[0] + ')');
    }));
  } finally { await Promise.all(navs.map(x => x.close().catch(() => {}))); }
  return path.join(pasta, nome + '%05d.jpg');
}
// 3 momentos de cada cena, numa folha, para o diretor olhar
async function folha(linha, receitas, pasta) {
  const cenas = preparar(linha, receitas), t = cenas.flatMap(x => [x.novoCap ? 0.45 : 0.3, 0.65, 0.93].map(k => x.ini + Math.min(x.dur * k, x.dur - 0.3)));
  const dir = path.join(pasta, 'olhar'), pad = await fotografar(html(cenas, capitulosDaLinha(linha, [])), t, dir, 'o'), arq = path.join(dir, 'folha.jpg');
  execFileSync('ffmpeg', ['-y', '-v', 'error', '-i', pad, '-vf', 'scale=400:-2,tile=3x' + cenas.length + ':margin=6:padding=6', '-frames:v', '1', '-q:v', '4', arq]);
  return [{ mime: 'image/jpeg', base64: fs.readFileSync(arq).toString('base64') }];
}
// imagem da capa: só a figura principal do 1º assunto, grande e parada, no lado que o texto da capa não cobre
function cenaDaCapa(cenas) {
  const cap = cenas.filter(x => x.cap === 0 && !x.quadro), x = cap.find(y => y.receita.elementos.some(e => e.peca && !e.especial)) || cap[0] || cenas[0], r = x.receita, e = r.elementos.find(y => y.peca && !y.especial) || r.elementos[0];
  const figura = e && Object.assign({}, e, { x: 98, tam: 46, quantos: 1, apoio: 'chao', altura: 0, entra: 'ja_esta', em: 0, sai: undefined, acoes: [] });
  return Object.assign({}, x, { ini: 0, dur: 4, legendas: [], quadro: null, receita: Object.assign({}, r, { elementos: figura ? [figura] : [], efeitos: [], fluxos: [], camera: null, cenario_depois: null, primeira: true, ultima: true, passagem_antes: '' }) });
}

// o jeito de o diretor falar com a IA: o modelo mais caprichado primeiro; a reserva é o do dia a dia
function perguntarAoGemini(cfg) {
  const s = require('../servicos'), k = Object.assign({}, cfg, { modelo: cfg.palco_modelo || 'gemini-3.6-flash', modelo_reserva: cfg.modelo });
  return (sis, texto, imgs) => s.gemini(k, sis, texto, undefined, 0, 'diretor de cena', (imgs || []).map(i => ({ mime: i.mime, data: i.base64 })));
}

// ------------------------------------------------------------------ principal
// reg = registro da semana · blocos e narr = da produção. opcoes: { perguntar, receitas, semTrilha, soDirigir (testes) }
// Devolve o mesmo que producao.produzir (segs, imagens[0] = figura para a capa, checagem...), já com o vídeo deitado.
async function produzir(reg, blocos, narr, pasta, cfg, opcoes = {}) {
  const k = reg.roteiro, ordem = [...new Set(k.cenas.map(x => x.noticia))], titulos = ordem.map(n => semAst(canal.tituloDoCapitulo(k.cenas.find(x => x.noticia === n))));
  const horas = blocos.map((b, i) => sinc.horarios(b.texto, narr.audios[i].destino)), base = linhaDoTempo(blocos, narr.audios.map(a => a.duracao), horas, k.cenas);
  base.forEach(x => { const cn = x.tipo === 'cena' ? k.cenas[x.cena] : null; x.quadro = cn && canal.quadro(cn, reg, cfg); x.ficha = canal.ficha(x.tipo, cn, reg, cfg); x.papel = cn && cn.papel; x.noticia = cn && cn.noticia; });
  const linha = partirCenas(base), caps = capitulosDaLinha(linha, titulos), total = linha.reduce((a, x) => a + x.dur, 0), perguntar = opcoes.perguntar || perguntarAoGemini(cfg), rels = [];
  let receitas = opcoes.receitas;
  if (!receitas) {
    receitas = Array(linha.length).fill(null); const ls = lotes(linha); let recentes = [];
    c.log('diretor de cena: ' + linha.length + ' cenas (' + linha.filter(x => x.quadro).length + ' feitas pelo código) em ' + ls.length + ' lotes');
    for (const [n, idx] of ls.entries()) {
      let t0 = 0; const parte = idx.map(i => { const x = linha[i], d = x.ini - t0, y = Object.assign({}, x, { ini: t0, palavras: x.palavras.map(p => ({ p: p.p, ini: p.ini - d, fim: p.fim - d })) }); t0 += x.dur; return y; });
      // resposta quebrada da IA num lote não derruba o vídeo inteiro: pede aquele lote de novo (até 5 vezes)
      let rs, relatorio;
      for (let v = 1; v <= 5; v++) {
        ({ receitas: rs, relatorio } = await dirigir({ titulo: k.titulo, cenas: parte.map(x => ({ fala: x.fala, tela: semAst(x.tela) })) },
          { perguntar, humores: [], regras: canal.REGRAS, proibir: canal.PROIBIR, evitar: recentes.slice(-3), fotografar: cfg.palco_olhar === false ? null : q => folha(parte, q, pasta) }));
        if (!relatorio.erro && relatorio.reserva.length <= 1) break;
        c.log('  lote ' + (n + 1) + ', tentativa ' + v + ': ' + (relatorio.erro || 'sem receita: ' + relatorio.reserva.join(', ')));
      }
      c.log('  lote ' + (n + 1) + ': ' + relatorio.pedidos + ' pedidos · notas ' + (relatorio.notas.join(', ') || '-') + (relatorio.refeitas.length ? ' · refeitas: ' + relatorio.refeitas.length : '') + (relatorio.aviso ? ' · aviso: ' + relatorio.aviso : ''));
      if (relatorio.erro || relatorio.reserva.length > 1) throw new Error('o diretor não montou as cenas do lote ' + (n + 1) + ' (' + (relatorio.erro || 'sem receita: ' + relatorio.reserva.join(', ')) + ')');
      idx.forEach((i, j) => { receitas[i] = rs[j]; }); recentes = rs.map(r => r.cenario); rels.push(relatorio);
    }
  }
  if (opcoes.soDirigir) return { receitas, rels, linha, caps };
  const cenas = preparar(linha, receitas), quadros = Math.ceil(total * FPS), partes = [];
  c.log('quadros: ' + quadros + ' (' + total.toFixed(0) + ' s)');
  for (let q = 0; q < quadros; q += PEDACO) {
    const n = Math.min(PEDACO, quadros - q), dir = path.join(pasta, 'quadros'), arq = path.join(pasta, 'parte' + partes.length + '.mp4');
    const pad = await fotografar(html(cenas, caps), Array.from({ length: n }, (_, i) => (q + i) / FPS), dir, 'q');
    execFileSync('ffmpeg', ['-y', '-v', 'error', '-framerate', String(FPS), '-i', pad, '-frames:v', String(n), '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '19', '-pix_fmt', 'yuv420p', arq]);
    fs.rmSync(dir, { recursive: true, force: true }); partes.push(arq); c.log('  ' + (q + n) + '/' + quadros);
  }
  const lista = path.join(pasta, 'partes.txt'), semSom = path.join(pasta, 'sem-som.mp4');
  fs.writeFileSync(lista, partes.map(a => "file '" + a + "'").join('\n') + '\n');
  execFileSync('ffmpeg', ['-y', '-v', 'error', '-f', 'concat', '-safe', '0', '-i', lista, '-c', 'copy', semSom]);
  const video = require('../video'), trilha = opcoes.semTrilha ? null : video.acharTrilha();
  const mp4 = video.misturarAudio(semSom, narr.audios.map(a => a.destino), pasta, path.join(pasta, reg.id + '-16x9.mp4'), trilha);
  const foto = path.join(pasta, 'capa'); await fotografar(html([cenaDaCapa(cenas)], caps, { limpo: true }), [2], foto, 'c');
  return { mp4, montagem: 'palco', voz: narr.motor, trilha: trilha && trilha.info, checagem: conferir(mp4, total), imagens: [path.join(foto, 'c00000.jpg')], creditos: [], receitas, caps,
    segs: base.map(x => ({ tipo: x.tipo, cena: x.cena, duracao: x.dur })), palco: { cenas: linha.length, notas: rels.flatMap(r => r.notas), pedidos_ia: rels.reduce((a, r) => a + r.pedidos, 0) } };
}
// checagem técnica do vídeo deitado: tamanho da tela, som e duração
function conferir(mp4, esperado) {
  const j = JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'stream=codec_type,width,height:format=duration', '-of', 'json', mp4], { encoding: 'utf8' }));
  const v = j.streams.find(x => x.codec_type === 'video') || {}, dur = Number(j.format.duration), problemas = [];
  if (v.width !== TELA.width || v.height !== TELA.height) problemas.push('tela ' + v.width + '×' + v.height + ', esperado 1920×1080');
  if (!j.streams.some(x => x.codec_type === 'audio')) problemas.push('sem som');
  if (Math.abs(dur - esperado) > 1) problemas.push('duração ' + dur.toFixed(1) + ' s, esperado ' + esperado.toFixed(1) + ' s');
  return { problemas, duracao: dur };
}
module.exports = { produzir, conferir, linhaDoTempo, legendas, partirCenas, lotes, consertar, preparar, capitulosDaLinha, cenaDaCapa, html, fotografar, folha, TELA, FPS };
