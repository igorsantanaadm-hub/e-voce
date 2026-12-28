// 📏 Regras do Robô E Você? — tudo aqui é código puro: não usa internet nem IA, por isso dá para testar.
// A IA escolhe, checa e escreve; estas regras conferem o trabalho dela e SÓ endurecem, nunca afrouxam.
// Base: checagem de veículos do Robô Jararaca + travas de roteiro do Robô Sabia Não?

// ------------------------------------------------------------------ texto
const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
  .replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
const palavras = s => String(s || '').trim().split(/\s+/).filter(Boolean).length;
const host = u => { try { return new URL(u).hostname.replace(/^www\d*\./, '').toLowerCase(); } catch (e) { return ''; } };
const limpa = t => String(t || '').replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/[#*_>|`]+/g, ' ').replace(/\s+/g, ' ').trim();

// ------------------------------------------------------------------ sites
// Não contam como fonte: redes sociais, vídeos, fóruns, agregadores e a Wikipedia.
const NAO_CONTA = ['wikipedia.org', 'wikimedia.org', 'instagram.com', 'facebook.com', 'fb.com', 'reddit.com', 'x.com',
  'twitter.com', 'tiktok.com', 'youtube.com', 'youtu.be', 'threads.net', 'threads.com', 'linkedin.com', 'kwai.com',
  'pinterest.com', 'quora.com', 'medium.com', 'blogspot.com', 'wordpress.com', 't.me', 'telegram.me', 'whatsapp.com',
  'news.google.com', 'msn.com', 'yahoo.com', 'tavily.com', 'brainly.com.br'];
const ehDe = (dominio, lista) => lista.some(d => dominio === d || dominio.endsWith('.' + d));
const naoConta = (dominio, extras = []) => ehDe(String(dominio || '').toLowerCase(), NAO_CONTA.concat(extras));

// Fonte oficial: confirma sozinha o que diz respeito a ela (ato publicado, dado divulgado).
const OFICIAIS = ['gov.br', 'leg.br', 'jus.br', 'mp.br', 'ibge.gov.br', 'bcb.gov.br', 'in.gov.br', 'planalto.gov.br',
  'who.int', 'un.org', 'unicef.org', 'imf.org', 'worldbank.org', 'europa.eu', 'whitehouse.gov', 'nasa.gov', 'fifa.com', 'cbf.com.br'];
const ehOficial = dominio => ehDe(String(dominio || '').toLowerCase(), OFICIAIS) || /\.(gov|mil)(\.[a-z]{2})?$/.test(String(dominio || ''));

// Grupo do site: g1.globo.com e oglobo.globo.com são o mesmo grupo (contam como 1 veículo)
function grupoSite(dominio) {
  const p = String(dominio || '').toLowerCase().split('.');
  if (p.length >= 3 && p[p.length - 1].length === 2 &&
    /^(com|org|net|gov|jus|leg|edu|mil|art|blog|tv|ac|co|mp)$/.test(p[p.length - 2])) return p.slice(-3).join('.');
  return p.slice(-2).join('.');
}
// Nome de exibição dos veículos mais comuns (os outros aparecem pelo endereço)
const NOMES_VEICULO = { 'g1.globo.com': 'g1', 'oglobo.globo.com': 'O Globo', 'valor.globo.com': 'Valor', 'ge.globo.com': 'ge', 'globo.com': 'Globo',
  'folha.uol.com.br': 'Folha', 'uol.com.br': 'UOL', 'estadao.com.br': 'Estadão', 'r7.com': 'R7', 'ebc.com.br': 'Agência Brasil',
  'agenciabrasil.ebc.com.br': 'Agência Brasil', 'gazetadopovo.com.br': 'Gazeta do Povo', 'poder360.com.br': 'Poder360',
  'cnnbrasil.com.br': 'CNN Brasil', 'metropoles.com': 'Metrópoles', 'infomoney.com.br': 'InfoMoney', 'exame.com': 'Exame',
  'abril.com.br': 'Veja', 'terra.com.br': 'Terra', 'correiobraziliense.com.br': 'Correio Braziliense', 'bbc.com': 'BBC',
  'band.uol.com.br': 'Band', 'sbtnews.sbt.com.br': 'SBT News', 'reuters.com': 'Reuters', 'apnews.com': 'AP',
  'camara.leg.br': 'Câmara', 'senado.leg.br': 'Senado', 'stf.jus.br': 'STF', 'in.gov.br': 'Diário Oficial',
  'planalto.gov.br': 'Planalto', 'ibge.gov.br': 'IBGE', 'bcb.gov.br': 'Banco Central', 'gov.br': 'gov.br' };
// Veículos reconhecidos (grupo do site): imprensa com redação própria e responsável conhecido.
// Para CONFIRMAR uma notícia são precisos 2 deles, de grupos diferentes (ou 1 fonte oficial). Site desconhecido aparece, mas não confirma.
// Motivo (25/11/2026): vietnam.vn, agendadopoder.com.br, jornalismoverdade.com.br e outros contavam como "veículo".
// Para acrescentar sem mexer no código: config.yml → veiculos_extras.
const RECONHECIDOS = ['globo.com', 'uol.com.br', 'estadao.com.br', 'r7.com', 'ebc.com.br', 'gazetadopovo.com.br', 'poder360.com.br',
  'cnnbrasil.com.br', 'metropoles.com', 'infomoney.com.br', 'exame.com', 'abril.com.br', 'terra.com.br', 'correiobraziliense.com.br',
  'bbc.com', 'bbc.co.uk', 'sbt.com.br', 'band.com.br', 'jovempan.com.br', 'cartacapital.com.br', 'istoe.com.br', 'jota.info',
  'em.com.br', 'otempo.com.br', 'clicrbs.com.br', 'opovo.com.br', 'correio24horas.com.br', 'jc.com.br', 'diariodepernambuco.com.br',
  'reuters.com', 'apnews.com', 'afp.com', 'dw.com', 'elpais.com', 'bloomberg.com', 'bloomberglinea.com', 'nytimes.com',
  'theguardian.com', 'washingtonpost.com', 'france24.com', 'rfi.fr', 'euronews.com', 'aljazeera.com', 'cnn.com', 'ft.com', 'wsj.com'];
// 28/12/2026 (pedido do Igor): fonte única CONFIÁVEL pode aprovar. Lista curta de propósito: agências e grandes redações com
// apuração própria (o resto da grande imprensa continua precisando de um 2º veículo). Mais nomes: config.yml → fontes_unicas_confiaveis.
const FONTES_UNICAS_CONFIAVEIS = ['agenciabrasil.ebc.com.br', 'g1.globo.com', 'oglobo.globo.com', 'valor.globo.com', 'ge.globo.com',
  'folha.uol.com.br', 'estadao.com.br', 'cnnbrasil.com.br', 'bbc.com', 'bbc.co.uk', 'reuters.com', 'apnews.com', 'afp.com'];
const ehConfiavel = (dominio, extras = []) => {
  const d = String(dominio || '').toLowerCase().replace(/^www\d*\./, '');
  return FONTES_UNICAS_CONFIAVEIS.concat(extras || []).some(x => d === x || d.endsWith('.' + x));
};
const ehReconhecido = (dominio, extras = []) => RECONHECIDOS.concat(extras || []).includes(grupoSite(String(dominio || '').replace(/^www\d*\./, '')));
function nomeVeiculo(dominio) {
  const d = String(dominio || '').replace(/^www\d*\./, '').toLowerCase();
  return NOMES_VEICULO[d] || NOMES_VEICULO[grupoSite(d)] || grupoSite(d);
}

// O texto está em português? (a busca às vezes devolve matéria em outra língua sobre outro país)
const PT_GERAL = new Set('de que para nao com uma dos das pelo pela pelos sobre entre apos segundo governo ao aos sao ate'.split(' '));
const PT_SO = new Set('nao uma com pelo pela das ao aos sao ate'.split(' '));
function emPortugues(texto) {
  const w = norm(texto).split(' ');
  return w.filter(x => PT_GERAL.has(x)).length >= 3 && w.some(x => PT_SO.has(x));
}

// ------------------------------------------------------------------ assunto repetido
const VAZIAS = new Set(('para pela pelo pelos pelas com sem sobre entre apos ante como mais menos muito pode podem deve devem esta este essa esse isso ' +
  'aquele aquela brasil brasileiro brasileira diz dizem ainda sera serao ser foi sao tem ter vai vao que qual quais quando onde porque uma umas uns ' +
  'dos das nos nas aos anos novo nova novos novas veja entenda saiba hoje ontem amanha segunda terca quarta quinta sexta sabado domingo ' +
  'federal nacional governo aprova aprovou projeto proposta ministro ministra presidente decide decidiu decisao medida estado estados ' +
  'reais milhoes milhao bilhoes bilhao contra agora pais cento valor por ate nao sim seu sua seus suas ele ela eles elas ano dia mes ' +
  'lei leis via tambem depois antes durante desde mil giro noticia noticias').split(' '));
// radical: as 5 primeiras letras (importação = importados = importar); números sozinhos não identificam assunto
const chaves = t => new Set(norm(t).split(' ').filter(w => w.length >= 3 && !/^\d+$/.test(w) && !VAZIAS.has(w)).map(w => w.slice(0, 5)));
const emComum = (a, b) => { let n = 0; for (const w of a) if (b.has(w)) n++; return n; };
function mesmoAssunto(a, b) {
  const ka = a instanceof Set ? a : chaves(a), kb = b instanceof Set ? b : chaves(b);
  const n = emComum(ka, kb), menor = Math.min(ka.size, kb.size) || 1;
  return n >= 4 || (n >= 3 && n / menor >= 0.6) || (n >= 2 && n === menor);
}
// só aproveita resultados de busca que falam do mesmo assunto da manchete
function relevantes(lista, referencia) {
  const k = chaves(referencia);
  const minimo = Math.min(2, k.size);
  return lista.filter(m => emComum(k, chaves(m.titulo + ' ' + m.trecho)) >= minimo);
}

// ------------------------------------------------------------------ RSS
// Decodifica o texto de um item de RSS (CDATA, tags HTML e entidades &amp; &#8220; &#x201C;)
const dec = s => String(s || '')
  .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').replace(/<[^>]+>/g, ' ')
  .replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'")
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;/g, ' ')
  .replace(/&#(\d+);/g, (m, n) => { try { return String.fromCodePoint(Number(n)); } catch (e) { return ' '; } })
  .replace(/&#x([0-9a-f]+);/gi, (m, n) => { try { return String.fromCodePoint(parseInt(n, 16)); } catch (e) { return ' '; } })
  .replace(/\s+/g, ' ').trim();
// Lê os itens de um feed RSS: [{ titulo, link, data (ms), veiculo }]
// Data do feed em número. O UOL escreve em português ("Seg, 21 Dez 2026 22:04:21 -0300"), que o JavaScript não entende (21/12/2026)
const MES_PT = { fev: 'Feb', abr: 'Apr', mai: 'May', ago: 'Aug', set: 'Sep', out: 'Oct', dez: 'Dec' };
const dataDoFeed = t => new Date(String(t).replace(/^\s*[^\s,]+,\s*/, '').replace(/\b(fev|abr|mai|ago|set|out|dez)\b/i, m => MES_PT[m.toLowerCase()])).getTime();
function lerRss(xml, nomeFonte) {
  const itens = [];
  for (const b of (String(xml).match(/<item[\s>][\s\S]*?<\/item>/g) || [])) {
    const tag = n => { const m = b.match(new RegExp('<' + n + '(?:\\s[^>]*)?>([\\s\\S]*?)<\\/' + n + '>')); return m ? dec(m[1]) : ''; };
    let titulo = tag('title'); const link = tag('link'); const data = dataDoFeed(tag('pubDate'));
    let veiculo = tag('source');
    const site = (b.match(/<source[^>]*\surl="([^"]+)"/) || [])[1] || '';
    if (veiculo && titulo.endsWith(' - ' + veiculo)) titulo = titulo.slice(0, -(veiculo.length + 3)).trim();
    if (!veiculo) veiculo = nomeFonte;
    if (!titulo || !link || isNaN(data)) continue;
    if (/^(instagram|facebook|x|twitter|youtube|tiktok|threads|linkedin|kwai)(\.com)?$/i.test(veiculo.trim())) continue;   // rede social não é veículo
    itens.push({ titulo, link, data, veiculo, dominioVeiculo: site ? host(site) : '' });
  }
  return itens;
}
// manchetes que nunca são notícia (coluna, publicidade, serviço, vídeo de programa): saem antes de gastar IA
const NAO_E_NOTICIA = /\b(horoscopo|signo|patrocinado|publieditorial|oferta|cupom|desconto|promocao|resultado da (mega|lotofacil|quina)|ao vivo|assista|opiniao|editorial|coluna|podcast|quiz)\b/;
// episódio de podcast ou programa ("O Assunto #1852", "Ep. 45") também sai
const EPISODIO = /#\s?\d{2,}|\bep\.?\s?\d+\b|\bepisodio\b|\bo assunto\b/;
const naoENoticia = titulo => NAO_E_NOTICIA.test(norm(titulo)) || /^videos?\b/.test(norm(titulo)) ||
  EPISODIO.test(String(titulo || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, ''));

// Rodízio entre listas: 1º de cada fonte, depois o 2º de cada… (cada lista já vem da mais nova para a mais velha)
function intercalar(listas) {
  const saida = [];
  const maior = Math.max(0, ...listas.map(l => l.length));
  for (let i = 0; i < maior; i++) for (const l of listas) if (i < l.length) saida.push(l[i]);
  return saida;
}

// ------------------------------------------------------------------ checagem
const STATUS = ['CONFIRMADO', 'FONTE ÚNICA', 'DIVERGENTE', 'NÃO ENCONTRADO'];
// Confere a resposta da IA: CONFIRMADO só com 2 veículos independentes OU 1 fonte oficial.
// Texto de agência republicado em vários sites (mesmo começo ou mesmo título) conta como 1 veículo só.
// O fato central (o primeiro) precisa estar CONFIRMADO, senão a notícia cai.
// minimoReconhecidos: quantos dos veículos que confirmam têm de ser da lista de reconhecidos (config.yml).
// 26/11/2026: com 2, as duas rodadas da manhã barraram TODAS as 16 notícias (a busca na grande imprensa não achou o
// 2º reconhecido) e não saiu giro. Padrão agora: 2 veículos independentes, sendo pelo menos 1 reconhecido.
// confiaveis: nomes a mais para a fonte única confiável (config.yml → fontes_unicas_confiaveis)
function aplicarRegras(c, fontes, extras = [], minimoReconhecidos = 1, confiaveis = []) {
  const porN = new Map(fontes.map(f => [f.n, f]));
  const ajustes = [];
  const assinatura = f => { const t = norm(f.trecho || '').slice(0, 120); return t.length >= 60 ? 'A:' + t : ''; };
  const tituloIgual = f => { const t = norm(f.titulo || '').slice(0, 50); return t.length >= 30 ? 'T:' + t : ''; };
  c.afirmacoes = c.afirmacoes || [];
  for (const a of c.afirmacoes) {
    a.fontes = [...new Set((a.fontes || []).filter(n => porN.has(n) && !naoConta(porN.get(n).dominio)))];
    const grupos = new Set(); const textos = new Map();
    for (const n of a.fontes) {
      const f = porN.get(n); let g = grupoSite(f.dominio);
      const iguais = [assinatura(f), tituloIgual(f)].filter(Boolean);
      const ja = iguais.find(t => textos.has(t));
      if (ja) g = textos.get(ja);
      for (const t of iguais) if (!textos.has(t)) textos.set(t, g);
      grupos.add(g);
    }
    const oficial = a.fontes.some(n => ehOficial(porN.get(n).dominio));
    a.independentes = grupos.size;
    a.oficial = oficial;
    a.veiculos = [...new Set(a.fontes.map(n => nomeVeiculo(porN.get(n).dominio)))];
    // grupos reconhecidos distintos (g1 e O Globo são o mesmo grupo: contam 1)
    a.reconhecidos = new Set(a.fontes.filter(n => ehReconhecido(porN.get(n).dominio, extras)).map(n => grupoSite(porN.get(n).dominio))).size;
    // uma fonte só, e ela é confiável: vale como confirmado (fica anotado em a.fonte_unica_confiavel)
    const unicaConfiavel = grupos.size === 1 && !oficial && a.fontes.some(n => ehConfiavel(porN.get(n).dominio, confiaveis));
    if (unicaConfiavel && (a.status === 'CONFIRMADO' || a.status === 'FONTE ÚNICA')) {
      if (a.status === 'FONTE ÚNICA') ajustes.push('aceitei "' + String(a.texto).slice(0, 50) + '…" com fonte única confiável (' + a.veiculos.join(', ') + ')');
      a.status = 'CONFIRMADO'; a.fonte_unica_confiavel = a.veiculos[0] || true;
    } else if (a.status === 'CONFIRMADO' && grupos.size < 2 && !oficial) {
      a.status = grupos.size === 1 ? 'FONTE ÚNICA' : 'NÃO ENCONTRADO';
      ajustes.push('rebaixei "' + String(a.texto).slice(0, 50) + '…" (só ' + grupos.size + ' veículo independente, sem fonte oficial)');
    } else if (a.status === 'CONFIRMADO' && !oficial && a.reconhecidos < minimoReconhecidos) {
      a.status = 'FONTE ÚNICA';
      ajustes.push('rebaixei "' + String(a.texto).slice(0, 50) + '…" (só ' + a.reconhecidos + ' veículo reconhecido entre ' + a.veiculos.join(', ') + ')');
    }
    if (a.status === 'FONTE ÚNICA' && grupos.size === 0) a.status = 'NÃO ENCONTRADO';
  }
  // lados do debate (formato balança): só valem as fontes que existem e que contam como veículo
  for (const k of ['lado_a', 'lado_b']) {
    if (!c[k] || typeof c[k] !== 'object') { c[k] = { quem: '', argumento: '', dado: '', fontes: [] }; continue; }
    c[k].fontes = [...new Set((c[k].fontes || []).filter(n => porN.has(n) && !naoConta(porN.get(n).dominio)))];
    c[k].argumento = String(c[k].argumento || '').trim();
  }
  const central = c.afirmacoes[0];
  if (c.veredito === 'PASSA' && (!central || central.status !== 'CONFIRMADO')) {
    c.veredito = 'NÃO PUBLICAR';
    c.motivo = 'O fato central não foi confirmado (2 veículos independentes, com o mínimo de reconhecidos do config.yml, 1 fonte oficial ou 1 fonte única confiável). ' + (c.motivo || '');
    ajustes.push('veredito trocado para NÃO PUBLICAR');
  }
  // o veto da IA (NÃO PUBLICAR) é sempre respeitado
  c.ajustes = ajustes;
  return c;
}
// Fontes que sustentam as afirmações confirmadas de uma notícia
function fontesUsadas(checagem, fontes) {
  const ns = new Set();
  for (const a of (checagem && checagem.afirmacoes) || []) if (a.status === 'CONFIRMADO') for (const n of a.fontes) ns.add(n);
  return (fontes || []).filter(f => ns.has(f.n));
}

// ------------------------------------------------------------------ montar o giro
// Das notícias que passaram na checagem (já em ordem de nota), escolhe até "quantas",
// com no máximo 2 da mesma editoria e sem duas sobre o mesmo assunto.
// Também: no máximo 1 notícia de violência (crime, morte, guerra, tragédia) por giro — decisão de 25/11/2026.
function escolherNoticias(aprovadas, quantas, maxPorEditoria = 2) {
  const escolhidas = [], conta = {};
  const violentas = () => escolhidas.filter(e => e.violencia).length;
  for (const n of aprovadas) {
    if (escolhidas.length >= quantas) break;
    const ed = norm(n.editoria) || 'outras';
    if ((conta[ed] || 0) >= maxPorEditoria) continue;
    if (n.violencia && violentas() >= 1) continue;
    if (escolhidas.some(e => mesmoAssunto(e.assunto + ' ' + e.manchete, n.assunto + ' ' + n.manchete))) continue;
    conta[ed] = (conta[ed] || 0) + 1;
    escolhidas.push(n);
  }
  // completa sem a trava de editoria se faltou (melhor 3 de economia do que um giro curto)
  for (const n of aprovadas) {
    if (escolhidas.length >= quantas) break;
    if (escolhidas.includes(n) || escolhidas.some(e => mesmoAssunto(e.assunto + ' ' + e.manchete, n.assunto + ' ' + n.manchete))) continue;
    if (n.violencia && violentas() >= 1) continue;   // a trava de violência vale mesmo para completar
    escolhidas.push(n);
  }
  return escolhidas.map((n, i) => Object.assign(n, { n: i + 1 }));
}

// ------------------------------------------------------------------ roteiro
// Fala em português: uns 2,5 palavras por segundo. Mais 1,5 s de respiro no fim.
const PALAVRAS_POR_SEG = 2.5;
// Formato balança (12/12/2026): medido nos vídeos de 10 e 11/12, as 3 vozes do Gemini com as trocas de voz e as pausas
// dão bem menos que 2,5 palavras por segundo (a estimativa dizia 44 s e o vídeo saiu com 70 s).
// 17/12/2026: no teste na branch, as vozes gravaram 123 palavras em 81 s (1,5/s) mesmo com os silêncios encurtados;
// o Igor escolheu texto mais curto (e não voz mais rápida): a conta passa a 1,6 palavra/s (teto de 77 palavras em 50 s).
const PALAVRAS_POR_SEG_BALANCA = 1.6;
// Quantas palavras faladas cabem no máximo de segundos (puro, testável): é o teto que vai no pedido à IA
const palavrasQueCabem = (maxSeg, porSeg) => Math.floor((maxSeg - 1.5) * porSeg);
const FECHAMENTO_FALA = 'Discorda? Comenta aqui. E segue o E Você? para o próximo debate.';
// Série (1 tema por dia, decisão de 02/12/2026): um tema que divide o Brasil, com os dados de cada lado.
// O código põe a despedida; a pergunta "E você…?" a IA escreve no fim da última cena.
const SERIES = {
  dia: { nome: 'Debate do dia', fala: 'Discorda? Comenta aqui. E segue o E Você? para o próximo debate.', tela: 'Discorde à *vontade*' },
};
const serieDaEdicao = () => SERIES.dia;
const FECHAMENTO_TELA = 'Siga o *E Você?*';
// O nome do canal é sempre "E Você?" (a IA às vezes escreve "E você" sem a interrogação no título)
const corrigeNome = s => s;
function nomeDoCanal(k) {
  for (const campo of ['gancho_fala', 'gancho_tela', 'titulo', 'descricao', 'pergunta']) k[campo] = corrigeNome(k[campo]);
  for (const c of k.cenas || []) { c.fala = corrigeNome(c.fala); c.tela = corrigeNome(c.tela); }
  return k;
}
const falas = r => [r.gancho_fala].concat((r.cenas || []).map(c => c.fala), [r.fechamento_fala]).filter(Boolean);
const telas = r => [r.gancho_tela, r.titulo].concat((r.cenas || []).map(c => c.tela)).filter(Boolean);
// Roteiro de debate fora do formato do config.yml (puro, testável). Histórias e o debate da semana têm formato próprio.
function foraDoFormato(roteiro, cfg) {
  if (!roteiro || roteiro.semana || !cfg || cfg.formato !== 'balanca') return false;
  return roteiro.formato !== 'balanca';
}
function estimarDuracao(roteiro) {
  const porSeg = roteiro && roteiro.formato === 'balanca' ? PALAVRAS_POR_SEG_BALANCA : PALAVRAS_POR_SEG;
  return Math.round(palavras(falas(roteiro).join(' ')) / porSeg + 1.5);
}

// Números de um texto, normalizados: "1.000" e "1,000" viram 1000; "3,5" vira 3.5; "70%" vira 70.
function numeros(texto) {
  const saida = new Set();
  for (const m of String(texto || '').matchAll(/\d+(?:[.,]\d+)*/g)) {
    let s = m[0];
    if (/^\d{1,3}([.,]\d{3})+$/.test(s)) s = s.replace(/[.,]/g, '');   // separador de milhar
    else s = s.replace(',', '.');                                       // vírgula decimal
    const v = parseFloat(s);
    if (!isNaN(v)) saida.add(v);
  }
  return saida;
}

// Travas: devolvem a lista de alertas (⚠️) que aparecem no Telegram. Não bloqueiam: quem decide é você.
function travas(roteiro, noticias, cfg) {
  const alertas = [];
  const dur = estimarDuracao(roteiro);
  const balanca = roteiro.formato === 'balanca';
  // 17/12/2026 (auditoria item 8): o debate E261209-1 saiu no formato antigo (feito horas antes de a balança entrar no
  // robô). Roteiro de debate fora do formato do config.yml vira problema: na correção do editor ele é reescrito no formato certo.
  if (foraDoFormato(roteiro, cfg)) alertas.push('formato antigo: o roteiro tem de ser reescrito no formato ' + cfg.formato + ' (config.yml)');
  if (dur < cfg.duracao_min_seg || dur > cfg.duracao_max_seg) {
    // longo demais: diz à IA quantas palavras tirar (sem o número, ela encurtava pouco)
    const teto = palavrasQueCabem(cfg.duracao_max_seg, balanca ? PALAVRAS_POR_SEG_BALANCA : PALAVRAS_POR_SEG);
    const total = palavras(falas(roteiro).join(' '));
    alertas.push('duração estimada de ' + dur + ' s, fora da faixa de ' + cfg.duracao_min_seg + ' a ' + cfg.duracao_max_seg + ' s' +
      (dur > cfg.duracao_max_seg ? ' (são ' + total + ' palavras faladas; o máximo é ' + teto + ': tire ' + (total - teto) + ', dividindo entre as partes)' : ''));
  }
  const maxAbertura = balanca ? 18 : 10;
  if (palavras(roteiro.gancho_fala) > maxAbertura) alertas.push('abertura longa (' + palavras(roteiro.gancho_fala) + ' palavras; o ideal é até ' + (maxAbertura - 1) + ')');
  // abertura em forma de lista ("X, Y e mais") não prende: tem de ser 1 fato só
  if (/\be mais\b/i.test(roteiro.gancho_fala || '') || (String(roteiro.gancho_fala || '').match(/,/g) || []).length >= 2)
    alertas.push('abertura em forma de lista: o ideal é 1 fato só, o mais forte');
  // exceções: o nome do canal ("E Você?") e "Covid-19" (as vozes leem "Giro sessenta" e "Covid dezenove" sem problema)
  const comDigito = falas(roteiro).filter(f => /\d/.test(f.replace(/giro\s*60/gi, '').replace(/covid-19/gi, '')));
  if (comDigito.length) alertas.push('número em algarismo na fala (a voz precisa de número por extenso): "' + comDigito[0].slice(0, 60) + '"');
  // cada notícia tem a sua cena, e o número da tela tem que aparecer nas matérias DAQUELA notícia
  const cenas = roteiro.cenas || [];
  const porN = new Map((noticias || []).map(n => [n.n, n]));
  if (cenas.length && cenas.length < (cfg.noticias_minimo || 3)) alertas.push('só ' + cenas.length + ' notícia(s) no roteiro (mínimo ' + (cfg.noticias_minimo || 3) + ')');
  for (const [i, c] of cenas.entries()) {
    const n = porN.get(Number(c.noticia));
    if (!n) { alertas.push('a cena ' + (i + 1) + ' não diz de qual notícia é'); continue; }
    const nasFontes = numeros((n.fontes || []).map(f => f.titulo + ' ' + f.trecho + ' ' + (f.completo || '')).join(' '));
    for (const v of numeros(c.tela)) if (!nasFontes.has(v)) alertas.push('cena ' + (i + 1) + ': o número ' + v + ' da tela não aparece nas matérias: confira');
    if (!balanca && !String(c.imagem_prompt || '').trim()) alertas.push('cena ' + (i + 1) + ' sem termos de busca da foto');
  }
  if (!cenas.length) alertas.push('roteiro sem cenas');
  if (balanca) alertas.push(...travasBalanca(roteiro, noticias));
  // palavras proibidas (opinião e imputação de crime)
  const tudo = norm(falas(roteiro).concat(telas(roteiro), [roteiro.descricao, roteiro.pergunta]).join(' '));
  for (const p of cfg.palavras_proibidas || []) {
    if ((' ' + tudo + ' ').includes(' ' + norm(p) + ' ')) alertas.push('palavra proibida: "' + p + '"');
  }
  return [...new Set(alertas)];
}

// ------------------------------------------------------------------ formato balança (08/12/2026)
// O debate só sai no formato balança com OS DOIS lados registrados: argumento e pelo menos 1 matéria que o diga.
// Devolve '' quando está completo, ou qual lado falta ('a' = quem defende, 'b' = quem critica). Puro, testável.
function ladoQueFalta(checagem) {
  const ok = l => !!(l && String(l.argumento || '').trim() && (l.fontes || []).length);
  if (!ok(checagem && checagem.lado_a)) return 'a';
  if (!ok(checagem && checagem.lado_b)) return 'b';
  return '';
}

// Travas próprias do formato balança (somam às de sempre): estrutura, equilíbrio entre os lados e o dado de cada cartão.
function travasBalanca(roteiro, noticias) {
  const alertas = [];
  const cenas = roteiro.cenas || [];
  const papeis = cenas.map(c => c.papel).join(',');
  if (papeis !== 'fato,a,b') alertas.push('formato balança: as partes têm de ser fato, quem defende e quem critica (veio: ' + (papeis || 'nada') + ')');
  const a = cenas.find(c => c.papel === 'a'), b = cenas.find(c => c.papel === 'b');
  if (a && b) {
    // o canal não toma lado: tempo parecido para os dois (até 25% de diferença)
    const pa = palavras(a.fala), pb = palavras(b.fala);
    if (Math.max(pa, pb) > Math.min(pa, pb) * 1.25 + 2) alertas.push('lados desequilibrados: quem defende tem ' + pa + ' palavras e quem critica ' + pb + ' (o ideal é diferença de até 25%)');
    for (const [nome, l] of [['quem defende', a], ['quem critica', b]]) {
      if (!String(l.tela || '').trim()) alertas.push(nome + ': cartão sem argumento');
      // o número do cartão tem de aparecer nas matérias do tema
      const n = (noticias || []).find(x => x.n === Number(l.noticia));
      const nasFontes = numeros(((n && n.fontes) || []).map(f => f.titulo + ' ' + f.trecho + ' ' + (f.completo || '')).join(' '));
      for (const v of numeros(l.destaque)) if (!nasFontes.has(v)) alertas.push(nome + ': o número ' + v + ' do cartão não aparece nas matérias: confira');
    }
  }
  if (!String(roteiro.pergunta_curta || '').trim()) alertas.push('falta a pergunta fixa do topo');
  else if (String(roteiro.pergunta_curta).length > 34) alertas.push('pergunta fixa longa (' + String(roteiro.pergunta_curta).length + ' letras; até 30)');
  if (!/comenta sim ou n[aã]o/i.test(roteiro.fechamento_fala || '')) alertas.push('o fim não pede "Comenta sim ou não"');
  return alertas;
}

// ------------------------------------------------------------------ legenda de cada rede
// Instagram, Facebook e TikTok: link na legenda NÃO abre, então as fontes vão só com o nome do veículo.
// YouTube: o título vai em campo próprio (não repete) e os links abrem, então as fontes vão com o link.
// 02/12/2026 (Igor): o aviso de IA sai da legenda onde a própria rede marca o vídeo como IA (TikTok e YouTube,
// marcados pelo Buffer). A API da Meta não tem essa marcação, então Instagram e Facebook continuam com AVISO_IA_META.
const AVISO_IA = 'Os dados de cada lado foram checados em 2 veículos (ou fonte oficial). O canal não toma lado: o debate é seu. Imagens ilustrativas.';
const AVISO_IA_META = 'Vídeo narrado por IA.';
const REDES_SEM_MARCA_IA = ['instagram', 'facebook'];
const TAG_MARCA = 'evoce';
const LIMITE_LEGENDA = { youtube: 5000, instagram: 2200, facebook: 2200, tiktok: 2200 };

// até 4 hashtags do assunto + a da marca no fim (sem repetir, sem espaço nem pontuação)
function hashtagsFinais(hashtags) {
  const vistas = new Set(), saida = [];
  for (const h of (hashtags || []).concat([TAG_MARCA])) {
    const tag = String(h || '').replace(/^#+/, '').replace(/[^\p{L}\p{N}_]/gu, '');
    const chave = norm(tag).replace(/\s/g, '');
    if (!tag || vistas.has(chave)) continue;
    if (saida.length >= 4 && chave !== TAG_MARCA) continue;
    vistas.add(chave); saida.push('#' + tag);
  }
  return saida;
}

// todas as fontes confirmadas do giro, sem repetir o mesmo veículo
// Fontes de uma notícia para MOSTRAR (tela e legenda): se houver veículo reconhecido ou oficial, só eles, nessa ordem.
// 26/11/2026: o 1º giro novo ia mostrar "Fonte: vietnam.vn · Exame" — site desconhecido conta na checagem, mas não aparece.
function fontesParaMostrar(checagem, fontes, extras = []) {
  const todas = fontesUsadas(checagem, fontes);
  const boas = todas.filter(f => ehOficial(f.dominio) || ehReconhecido(f.dominio, extras));
  return boas.length ? boas : todas;
}

function fontesDoGiro(pauta) {
  const grupos = new Set(), saida = [];
  for (const n of pauta.noticias || []) for (const f of fontesParaMostrar(n.checagem, n.fontes)) {
    const g = grupoSite(f.dominio);
    if (grupos.has(g)) continue;
    grupos.add(g); saida.push(Object.assign({ noticia: n.n }, f));
  }
  return saida;
}

const semAsterisco = s => String(s || '').replace(/\*/g, '');
function legendaRede(pauta, rede) {
  if (pauta.tipo === 'historia') return require('./historias').legendaHistoria(pauta, rede);   // 05/12/2026: história inventada
  if (pauta.tipo === 'dia_a_dia') return require('./diaadia').legenda(pauta, rede);   // 26/12/2026: pergunta do dia a dia
  const k = pauta.roteiro || {};
  const linhas = [];
  if (rede !== 'youtube') linhas.push(String(k.titulo || '').trim(), '');
  linhas.push(String(k.descricao || '').trim(), '');
  linhas.push('🗣️ Neste debate:');
  for (const c of k.cenas || []) linhas.push('• ' + semAsterisco(c.tela));
  if (String(k.pergunta || '').trim()) linhas.push('', String(k.pergunta).trim());
  linhas.push('');
  const fontes = fontesDoGiro(pauta);
  if (rede === 'youtube') { linhas.push('Fontes:'); for (const f of fontes) linhas.push('• ' + nomeVeiculo(f.dominio) + ' — ' + f.url); }
  else linhas.push('Fontes: ' + [...new Set(fontes.map(f => nomeVeiculo(f.dominio)))].join(', '));
  const aviso = k.formato === 'balanca' ? AVISO_IA.replace(' Imagens ilustrativas.', '') : AVISO_IA;
  linhas.push('', (REDES_SEM_MARCA_IA.includes(rede) ? AVISO_IA_META + ' ' : '') + aviso, '', hashtagsFinais(k.hashtags).join(' '));
  let texto = linhas.join('\n');
  if (rede === 'youtube') texto = texto.replace(/[<>]/g, '');   // o YouTube recusa descrição com < ou >
  return texto.slice(0, LIMITE_LEGENDA[rede] || 2200);
}

module.exports = { ehConfiavel, FONTES_UNICAS_CONFIAVEIS,
  norm, palavras, host, limpa, naoConta, ehOficial, ehReconhecido, RECONHECIDOS, grupoSite, nomeVeiculo, emPortugues, chaves, mesmoAssunto, relevantes,
  dec, lerRss, naoENoticia, intercalar, STATUS, aplicarRegras, fontesUsadas, escolherNoticias,
  PALAVRAS_POR_SEG, PALAVRAS_POR_SEG_BALANCA, palavrasQueCabem, FECHAMENTO_FALA, FECHAMENTO_TELA, SERIES, serieDaEdicao, nomeDoCanal, foraDoFormato, estimarDuracao, numeros, travas,
  ladoQueFalta, travasBalanca,
  legendaRede, hashtagsFinais, fontesDoGiro, fontesParaMostrar, AVISO_IA, AVISO_IA_META,
};
