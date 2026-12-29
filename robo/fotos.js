// 🖼️ Fotos e VÍDEOS ilustrativos de bancos GRÁTIS, com licença e crédito automáticos (07/12/2026).
// [motor] Este arquivo é igual no Varzeiro: a ORDEM dos bancos e o que muda por canal ficam no config.yml (ordem_imagens).
// Bancos (cada um devolve uma lista de candidatos; quem escolhe é buscarImagem, que confere cada um com a IA):
//   agencias  = a foto da PRÓPRIA MATÉRIA quando uma fonte da notícia é da Agência Brasil (CC BY), da Agência Senado
//               ("reprodução autorizada mediante citação da Agência Senado") ou da Agência Câmara ("a reprodução é
//               autorizada desde que contenha a assinatura Agência Câmara"). Só entra foto com crédito da própria agência
//               (foto da Reuters, AFP, "Divulgação" etc. publicada lá NÃO pode ser reproduzida).
//   openverse = Openverse (sem chave; 1.000 pedidos/dia), só licenças que permitem uso comercial e modificação
//   wikimedia = Wikimedia Commons (sem chave), mesmo filtro de licença, crédito com autor e licença
//   pixabay   = Pixabay (chave PIXABAY_API_KEY), licença própria do Pixabay
//   video     = vídeo de fundo do Pixabay (1ª parte de cada notícia), conferido pelo quadro de amostra
// Nunca derruba o vídeo: sem chave ou sem nada que sirva, devolve null.
const fs = require('fs');
const path = require('path');
const c = require('./comum');

const USO = { fotos: 0, videos: 0, sem_foto: 0, reprovadas: 0 };
// os bancos pedem que o robô se identifique (sem dado pessoal)
const UA = { 'user-agent': 'robo-noticias/1.0 (+https://github.com)' };

// tags que reprovam: retrato posado (rosto desconhecido confunde quem lê notícia) e comida fora de contexto
const VETO = ['portrait', 'selfie', 'model', 'fashion', 'wedding', 'bride', 'pancake', 'pancakes', 'cake', 'dessert', 'cookie', 'cookies', 'sweet', 'halloween', 'christmas'];
// palavras da busca que não dizem o assunto
const GENERICAS = new Set(('of a an the and with in on at dark table desk empty detail stack interior architecture facade night day close up view ' +
  'space orbit scene street lights exterior official modern background aerial top shot photo image').split(' '));
// adjetivos e nacionalidades: ajudam a busca, mas quase nenhuma foto tem essa etiqueta.
// 02/12/2026: "brazilian ministry of finance building" exigia a etiqueta "brazilian" e nenhuma foto servia.
const MODIFICADORES = new Set(('brazilian brazil american chinese european russian israeli argentine latin global national federal ' +
  'big small large old new green red blue black white heavy dense high low busy crowded closeup').split(' '));
const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
const nucleoDe = termo => norm(termo).split(/[^a-z]+/).filter(w => w && !GENERICAS.has(w));

// A foto (ou vídeo) serve? (puro, testável) — tags da API contra o veto e contra o assunto da busca:
// o substantivo principal (1ª palavra que não é adjetivo) tem de aparecer, ou pelo menos 2 palavras da busca.
function fotoServe(tags, termo) {
  const palavras = new Set(norm(tags).split(/[^a-z]+/).filter(Boolean));
  if (VETO.some(v => palavras.has(v))) return false;
  const nucleo = nucleoDe(termo);
  if (!nucleo.length) return true;
  const raiz = w => w.replace(/(es|s)$/, '');
  const casa = n => [...palavras].some(p => raiz(p) === raiz(n) || p.startsWith(raiz(n)) || (raiz(n).startsWith(raiz(p)) && p.length >= 4));
  const principal = nucleo.find(w => !MODIFICADORES.has(w)) || nucleo[0];
  return casa(principal) || nucleo.filter(casa).length >= 2;
}

// Escolhe ao acaso entre os 5 primeiros que servem (assim o 🔁 Refazer traz outros)
const sortear = (lista, aleatorio = Math.random) => lista.length ? lista[Math.floor(aleatorio() * Math.min(5, lista.length))] : undefined;

// Buscas em ordem, da mais precisa à mais larga: o pedido inteiro; sem adjetivos (2 palavras); só o substantivo principal.
function termosDeBusca(termo) {
  const t = String(termo || '').replace(/[^\p{L}\p{N} ]/gu, ' ').replace(/\s+/g, ' ').trim();
  const semAdj = t.split(' ').filter(w => !GENERICAS.has(norm(w)) && !MODIFICADORES.has(norm(w)));
  return [...new Set([t, semAdj.slice(0, 2).join(' '), semAdj[0] || ''].filter(Boolean))];
}

// Foto genérica da editoria: último recurso antes do fundo só de cor
const RESERVA_EDITORIA = { 'economia': 'money coins', 'politica': 'government building', 'mundo': 'world map',
  'brasil': 'city skyline', 'saude e ciencia': 'hospital', 'tecnologia': 'technology', 'esportes': 'stadium', 'cultura': 'concert stage',
  'arbitragem': 'soccer referee' };
const reservaDaEditoria = ed => RESERVA_EDITORIA[norm(ed).trim()] || 'newspaper';

// ------------------------------------------------------------------ licenças (puro, testável)
// Só licenças que deixam usar num vídeo de canal com anúncio e recortar/animar a imagem:
// domínio público (CC0, PDM, "pd"), CC BY e CC BY-SA (qualquer versão). NC (não comercial) e ND (sem modificação) NUNCA.
function licencaLivre(lic) {
  const l = norm(lic).trim().replace(/[\s_]+/g, '-');
  if (!l || /(^|-)(nc|nd)(-|$)|noncommercial|noderiv/.test(l)) return false;
  if (/^(cc0|pdm|pd|public-?domain|dominio-publico)(-[\d.]+)?$/.test(l)) return true;
  return /^(cc-)?by(-sa)?(-[\d.]+)?(-[a-z]{2,3})?$/.test(l);
}
// Nome da licença para a tela: "CC BY 2.0", "CC BY-SA 4.0", "domínio público"
function nomeLicenca(lic, versao) {
  const l = norm(lic).trim().replace(/[\s_]+/g, '-');
  if (/^(cc0)/.test(l)) return 'CC0';
  if (/^(pdm|pd|public-?domain|dominio-publico)/.test(l)) return 'domínio público';
  const m = l.match(/^(?:cc-)?(by(?:-sa)?)(?:-([\d.]+))?/);
  if (!m) return String(lic || '');
  return 'CC ' + m[1].toUpperCase() + ((versao || m[2]) ? ' ' + (versao || m[2]) : '');
}
// Texto do crédito: autor (sem HTML, curto) + licença. Ex.: "NASA Goddard / CC BY 2.0"
const semHtml = s => String(s || '').replace(/<[^>]*>/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#0?39;/g, "'")
  .replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
function creditoComLicenca(autor, licenca) {
  let a = semHtml(autor);
  if (a.length > 40) a = a.slice(0, 38).replace(/\s+\S*$/, '') + '…';
  return [a, licenca].filter(Boolean).join(' / ');
}

// ------------------------------------------------------------------ agências públicas: a foto da própria matéria
// "exige": o crédito tem de citar a própria agência (ou a casa). "proibido": crédito de terceiros, que não pode reproduzir.
const AGENCIAS = [
  { dominio: 'agenciabrasil.ebc.com.br', nome: 'Agência Brasil', exige: /ag[êe]ncia\s+brasil/i },
  { dominio: 'senado.leg.br', nome: 'Agência Senado', exige: /senado/i },
  { dominio: 'camara.leg.br', nome: 'Agência Câmara', exige: /c[âa]mara/i },
];
const CREDITO_PROIBIDO = /reuters|\bafp\b|\bap\b|associated press|getty|\befe\b|\bepa\b|proibid|divulga|reprodu[çc][ãa]o|arquivo pessoal|redes sociais/i;
const agenciaDe = url => { const h = norm(String(url || '').replace(/^https?:\/\//, '').split('/')[0]); return AGENCIAS.find(a => h === a.dominio || h.endsWith('.' + a.dominio)) || null; };

// Acha a foto principal e o crédito numa página de matéria (puro, testável). Devolve { url, miniatura, credito } ou null.
function fotoDaMateria(html, agencia) {
  const h = String(html || '');
  let url = '', miniatura = '';
  // Agência Câmara: o og:image é a imagem padrão do site; a foto da matéria está na <figure class="materia__midia">
  const fig = h.match(/<figure[^>]*materia__midia[^>]*>\s*<img[^>]*src="([^"]+)"/i);
  if (fig) { miniatura = fig[1]; url = fig[1].replace(/-\d+x\d+(\.\w+)$/, '$1'); }
  if (!url) {
    const og = h.match(/<meta[^>]*property="og:image"[^>]*content="([^"]+)"/i) || h.match(/<meta[^>]*content="([^"]+)"[^>]*property="og:image"/i);
    if (og) url = miniatura = og[1].replace(/&amp;/g, '&');
  }
  if (!url || /imagem-padrao|logo|default-share|sem-imagem/i.test(url)) return null;
  // crédito: atributo credito="..." (Senado), classe com "credito" (Agência Brasil, Câmara) ou "Foto: ..."
  // (só a classe do crédito da FOTO: "credito-foto" na Agência Brasil, "creditos-imagem" na Câmara; a "materia__creditos"
  // da Câmara é o crédito do TEXTO)
  const achado = h.match(/\bcredito="([^"]{3,120})"/i) || h.match(/class="[^"]*(?:credito-foto|creditos-imagem)[^"]*"[^>]*>\s*([^<]{3,120})</i) ||
    h.match(/Foto:\s*([^<"\n]{3,120})/i);
  let credito = achado ? semHtml(achado[1]).replace(/^©\s*/, '').replace(/^Foto:\s*/i, '').trim() : '';
  if (!credito || !agencia.exige.test(credito) || CREDITO_PROIBIDO.test(credito)) return null;
  if (!norm(credito).includes(norm(agencia.nome))) credito += ' (' + agencia.nome + ')';   // a assinatura que a agência pede
  return { url, miniatura: miniatura || url, credito: 'Foto: ' + credito };
}

const paginasLidas = new Map();   // a mesma matéria não é baixada duas vezes no mesmo vídeo
async function agencias(_termo, evitar, contexto = {}) {
  const lista = [];
  for (const link of [...new Set(contexto.fontes || [])]) {
    const ag = agenciaDe(link);
    if (!ag) continue;
    if (!paginasLidas.has(link)) {
      const r = await c.buscar(link, { headers: UA }, 30000).catch(() => null);
      paginasLidas.set(link, r && r.ok ? fotoDaMateria(await r.text(), ag) : null);
      if (!paginasLidas.get(link)) c.log('matéria de ' + ag.nome + ' sem foto própria que possa ser reproduzida: ' + link);
    }
    const f = paginasLidas.get(link);
    if (f) lista.push({ id: 'agencia:' + f.url, banco: 'agencias', tipo: 'materia', url: f.url, miniatura: f.miniatura, credito: f.credito, licenca: ag.nome });
  }
  return lista;
}

// ------------------------------------------------------------------ Openverse (sem chave)
async function openverse(termo) {
  const r = await c.buscar('https://api.openverse.org/v1/images/?q=' + encodeURIComponent(termo) +
    '&license=cc0,pdm,by,by-sa&mature=false&page_size=20', { headers: UA }, 30000);
  if (!r.ok) throw new Error('Openverse HTTP ' + r.status);
  return ((await r.json()).results || [])
    .filter(x => x.url && licencaLivre(x.license) && (!x.width || Math.max(x.width, x.height || 0) >= 800) &&
      fotoServe((x.title || '') + ' ' + (x.tags || []).map(t => t.name).join(' '), termo))
    .map(x => ({ id: 'openverse:' + x.id, banco: 'openverse', tipo: 'foto', url: x.url, miniatura: x.thumbnail || x.url,
      licenca: nomeLicenca(x.license, x.license_version), credito: creditoComLicenca(x.creator || x.source, nomeLicenca(x.license, x.license_version)) }));
}

// ------------------------------------------------------------------ Wikimedia Commons (sem chave)
async function wikimedia(termo) {
  const r = await c.buscar('https://commons.wikimedia.org/w/api.php?action=query&format=json&formatversion=2&generator=search' +
    '&gsrsearch=' + encodeURIComponent('filetype:bitmap ' + termo) + '&gsrnamespace=6&gsrlimit=20&prop=imageinfo' +
    '&iiprop=url|extmetadata|mime|size&iiurlwidth=1920&iiextmetadatafilter=LicenseShortName|License|Artist|Restrictions', { headers: UA }, 30000);
  if (!r.ok) throw new Error('Wikimedia HTTP ' + r.status);
  const paginas = (((await r.json()).query || {}).pages || []).sort((a, b) => (a.index || 0) - (b.index || 0));
  const lista = [];
  for (const p of paginas) {
    const i = (p.imageinfo || [])[0];
    if (!i || !/image\/(jpeg|png|webp)/.test(i.mime || '') || Math.max(i.width || 0, i.height || 0) < 1000) continue;
    const m = i.extmetadata || {};
    const lic = (m.License && m.License.value) || (m.LicenseShortName && m.LicenseShortName.value) || '';
    if (!licencaLivre(lic) || semHtml(m.Restrictions && m.Restrictions.value)) continue;   // restrição (marca, insígnia…) = fora
    const titulo = String(p.title || '').replace(/^File:/i, '').replace(/\.\w+$/, '');
    if (!fotoServe(titulo, termo)) continue;
    const url = i.thumburl || i.url;
    lista.push({ id: 'wikimedia:' + p.title, banco: 'wikimedia', tipo: 'foto', url, miniatura: url.replace(/\/\d+px-/, '/500px-'),
      licenca: nomeLicenca(lic), credito: creditoComLicenca(m.Artist && m.Artist.value, nomeLicenca(lic)) });
  }
  return lista;
}

// ------------------------------------------------------------------ Pixabay (chave PIXABAY_API_KEY)
// sem filtro de orientação: com "vertical" o Pixabay devolvia quase nada (a imagem é cortada para a tela cheia)
async function pixabay(termo) {
  const r = await c.buscar('https://pixabay.com/api/?key=' + process.env.PIXABAY_API_KEY + '&q=' + encodeURIComponent(termo) +
    '&image_type=photo&safesearch=true&per_page=30', {}, 30000);
  require('./cotas').contar('pixabay', 1, require('./cotas').apelido('pixabay', process.env.PIXABAY_API_KEY));   // vigia de riscos (10/12)
  if (!r.ok) throw new Error('Pixabay HTTP ' + r.status);
  return ((await r.json()).hits || []).filter(x => fotoServe(x.tags || '', termo))
    .map(f => ({ id: 'pixabay:' + f.id, banco: 'pixabay', tipo: 'foto', url: f.largeImageURL || f.webformatURL, miniatura: f.webformatURL || f.largeImageURL,
      licenca: 'Pixabay', credito: 'Pixabay' + (f.user ? ' / ' + f.user : '') }));
}

// O melhor arquivo de vídeo: perto de 1080 na altura (fica nítido na tela cheia) e sem passar de ~25 MB (puro, testável)
function escolherArquivoDeVideo(arquivos, maxMB = 25) {
  const ok = (arquivos || []).filter(a => a && a.url && a.altura >= 640 && (!a.bytes || a.bytes < maxMB * 1048576));
  ok.sort((a, b) => Math.abs(a.altura - 1080) - Math.abs(b.altura - 1080));
  return ok[0] || null;
}
// Vídeos do Pixabay: a conferência olha o quadro de amostra (thumbnail) que a API fornece
async function pixabayVideo(termo) {
  const r = await c.buscar('https://pixabay.com/api/videos/?key=' + process.env.PIXABAY_API_KEY + '&q=' + encodeURIComponent(termo) +
    '&video_type=film&safesearch=true&per_page=30', {}, 30000);
  require('./cotas').contar('pixabay', 1, require('./cotas').apelido('pixabay', process.env.PIXABAY_API_KEY));   // vigia de riscos (10/12)
  if (!r.ok) throw new Error('Pixabay vídeos HTTP ' + r.status);
  const lista = [];
  for (const h of ((await r.json()).hits || []).filter(x => x.duration >= 5 && fotoServe(x.tags || '', termo))) {
    const tamanhos = Object.values(h.videos || {});
    const arq = escolherArquivoDeVideo(tamanhos.map(v => ({ url: v.url, altura: v.height, bytes: v.size, miniatura: v.thumbnail })));
    if (!arq) continue;
    const miniatura = arq.miniatura || (tamanhos.find(v => v.thumbnail) || {}).thumbnail ||
      (h.picture_id ? 'https://i.vimeocdn.com/video/' + h.picture_id + '_640x360.jpg' : '');
    if (!miniatura) continue;   // sem quadro de amostra não dá para conferir: fica de fora
    lista.push({ id: 'pixabayv:' + h.id, banco: 'video', tipo: 'video', url: arq.url, miniatura, licenca: 'Pixabay',
      credito: 'Pixabay' + (h.user ? ' / ' + h.user : '') });
  }
  return lista;
}

// Bancos disponíveis (nome no config.yml → função). Sem a chave do Pixabay, os dois do Pixabay ficam de fora.
const BANCOS = { agencias, openverse, wikimedia, pixabay, video: pixabayVideo };
const bancoDisponivel = nome => !!BANCOS[nome] && (!['pixabay', 'video'].includes(nome) || !!process.env.PIXABAY_API_KEY);

async function baixar(url, destino, maxMB = 40) {
  const r = await c.buscar(url, { headers: UA }, 120000).catch(() => null);
  if (!r || !r.ok) return false;
  const buf = Buffer.from(await r.arrayBuffer());
  if (!buf.length || buf.length > maxMB * 1048576) return false;
  fs.mkdirSync(path.dirname(destino), { recursive: true });
  fs.writeFileSync(destino, buf);
  return true;
}

// ------------------------------------------------------------------ busca com conferência (07/12/2026)
// Procura num banco, confere cada candidato com a IA (conferir(arquivo, candidato) → { aprovada, problemas, conferida })
// e baixa o primeiro aprovado. Reprovado vai para "evitar" (não volta neste vídeo).
// conta = { feitas } é compartilhada entre os bancos da mesma imagem: no máximo maxConferencias por imagem (cota da IA).
// Devolve { arquivo, credito, id, banco, video, conferida, licenca } ou null.
const POR_BUSCA = 3;   // candidatos conferidos por busca, no máximo
async function buscarImagem({ termo, destino, evitar = new Set(), banco, contexto = {}, conferir, conta = { feitas: 0 }, maxConferencias = 6 }) {
  if (!bancoDisponivel(banco)) return null;
  const termos = banco === 'agencias' ? [''] : termosDeBusca(termo).slice(0, 2);
  for (const t of termos) {
    let lista;
    try { lista = await BANCOS[banco](t, evitar, contexto); } catch (e) { c.log(banco + ' "' + t + '": ' + e.message); continue; }
    for (const cand of lista.filter(x => !evitar.has(x.id)).slice(0, POR_BUSCA)) {
      if (conferir && conta.feitas >= maxConferencias) return null;
      const final = destino.replace(/\.\w+$/, cand.tipo === 'video' ? '.mp4' : '.jpg');
      // a amostra já é a própria imagem (ex.: foto da matéria): não baixa duas vezes
      const mesma = (cand.miniatura || cand.url) === cand.url && cand.tipo !== 'video';
      let conferida = false;
      if (conferir) {
        const amostra = destino.replace(/\.\w+$/, '-amostra.img');
        if (!(await baixar(cand.miniatura || cand.url, amostra, 15))) { evitar.add(cand.id); continue; }
        conta.feitas++;
        const v = await conferir(amostra, cand);
        if (!v.aprovada) {
          fs.rmSync(amostra, { force: true });
          evitar.add(cand.id); USO.reprovadas++;
          c.log('  ' + banco + ' reprovada na conferência (' + cand.id.slice(0, 60) + '): ' + (v.problemas || []).join('; ').slice(0, 160));
          continue;
        }
        conferida = v.conferida !== false;
        if (mesma) fs.renameSync(amostra, final); else fs.rmSync(amostra, { force: true });
      }
      if (!(conferir && mesma) && !(await baixar(cand.url, final, cand.tipo === 'video' ? 30 : 25))) { evitar.add(cand.id); continue; }
      evitar.add(cand.id);
      if (cand.tipo === 'video') USO.videos++; else USO.fotos++;
      if (t !== termos[0]) c.log('  achada com a busca mais larga "' + t + '"');
      return { arquivo: final, credito: cand.credito, id: cand.id, banco, video: cand.tipo === 'video', conferida, licenca: cand.licenca || '' };
    }
  }
  return null;
}

// Foto genérica (sem conferência): a foto da editoria quando nada serviu ou o editor tirou a imagem da cena.
// Procura no Pixabay e, sem chave, no Openverse. Devolve { arquivo, credito, id } ou null.
async function buscarFoto(termo, destino, evitar = new Set(), editoria) {
  const bancos = ['pixabay', 'openverse'].filter(bancoDisponivel);
  const termos = termosDeBusca(termo).concat(editoria ? [reservaDaEditoria(editoria)] : []);
  for (const t of termos) for (const b of bancos) {
    try {
      const f = sortear((await BANCOS[b](t, evitar)).filter(x => !evitar.has(x.id)));
      if (!f || !(await baixar(f.url, destino))) continue;
      evitar.add(f.id); USO.fotos++;
      if (t !== termos[0]) c.log('foto achada com a busca mais larga "' + t + '"');
      return { arquivo: destino, credito: f.credito, id: f.id, banco: b };
    } catch (e) { c.log('foto "' + t + '": ' + e.message); }
  }
  USO.sem_foto++;
  c.log('nenhuma foto para "' + termo + '"');
  return null;
}

module.exports = { baixar, buscarImagem, buscarFoto, fotoServe, termosDeBusca, escolherArquivoDeVideo, reservaDaEditoria, licencaLivre, nomeLicenca,
  creditoComLicenca, fotoDaMateria, agenciaDe, bancoDisponivel, BANCOS, AGENCIAS, USO };
