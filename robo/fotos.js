// 🖼️ Fotos e VÍDEOS ilustrativos de banco (Pixabay; Pexels se houver chave). Mesmas chaves do Robô Jararaca.
// Imagem gerada por IA (robo/imagens.js) é a 1ª opção quando ligada; este arquivo cuida do banco de imagens:
//   - vídeo de fundo para cada notícia (02/12/2026: "o fundo continua só com cor, gostaria de algo mais dinâmico");
//   - foto, de reserva; e, se nada servir, uma foto genérica da editoria (fundo só de cor só em último caso).
// Nunca derruba o vídeo: sem chave ou sem nada que sirva, devolve null.
const fs = require('fs');
const path = require('path');
const c = require('./comum');

const USO = { fotos: 0, videos: 0, sem_foto: 0 };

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
  'brasil': 'city skyline', 'saude e ciencia': 'hospital', 'tecnologia': 'technology', 'esportes': 'stadium', 'cultura': 'concert stage' };
const reservaDaEditoria = ed => RESERVA_EDITORIA[norm(ed).trim()] || 'newspaper';

// ------------------------------------------------------------------ fotos
async function pexels(termo, evitar) {
  const r = await c.buscar('https://api.pexels.com/v1/search?query=' + encodeURIComponent(termo) + '&per_page=20',
    { headers: { Authorization: process.env.PEXELS_API_KEY } }, 30000);
  if (!r.ok) throw new Error('Pexels HTTP ' + r.status);
  const f = sortear(((await r.json()).photos || []).filter(x => !evitar.has('pexels:' + x.id) && fotoServe(x.alt || '', termo)));
  return f && { id: 'pexels:' + f.id, url: f.src.large2x || f.src.large, credito: 'Pexels' + (f.photographer ? ' / ' + f.photographer : '') };
}
// sem filtro de orientação: com "vertical" o Pixabay devolvia quase nada (a imagem é cortada para a tela cheia)
async function pixabay(termo, evitar) {
  const r = await c.buscar('https://pixabay.com/api/?key=' + process.env.PIXABAY_API_KEY + '&q=' + encodeURIComponent(termo) +
    '&image_type=photo&safesearch=true&per_page=30', {}, 30000);
  if (!r.ok) throw new Error('Pixabay HTTP ' + r.status);
  const f = sortear(((await r.json()).hits || []).filter(x => !evitar.has('pixabay:' + x.id) && fotoServe(x.tags || '', termo)));
  return f && { id: 'pixabay:' + f.id, url: f.largeImageURL || f.webformatURL, credito: 'Pixabay' + (f.user ? ' / ' + f.user : '') };
}

const bancosDeFoto = () => [process.env.PEXELS_API_KEY && pexels, process.env.PIXABAY_API_KEY && pixabay].filter(Boolean);

async function baixar(url, destino, maxMB = 40) {
  const r = await c.buscar(url, {}, 120000);
  if (!r.ok) return false;
  const buf = Buffer.from(await r.arrayBuffer());
  if (buf.length > maxMB * 1048576) return false;
  fs.mkdirSync(path.dirname(destino), { recursive: true });
  fs.writeFileSync(destino, buf);
  return true;
}

// Procura e baixa uma foto. evitar = ids já usados neste vídeo. editoria (opcional) = foto genérica se nada servir.
// Devolve { arquivo, credito, id } ou null.
async function buscarFoto(termo, destino, evitar = new Set(), editoria) {
  const bancos = bancosDeFoto();
  if (!bancos.length) { USO.sem_foto++; c.log('sem PEXELS_API_KEY nem PIXABAY_API_KEY: cena sem foto'); return null; }
  const termos = termosDeBusca(termo).concat(editoria ? [reservaDaEditoria(editoria)] : []);
  for (const t of termos) for (const banco of bancos) {
    try {
      const f = await banco(t, evitar);
      if (!f || !(await baixar(f.url, destino))) continue;
      evitar.add(f.id); USO.fotos++;
      if (t !== termos[0]) c.log('foto achada com a busca mais larga "' + t + '"');
      return { arquivo: destino, credito: f.credito, id: f.id };
    } catch (e) { c.log('foto "' + t + '": ' + e.message); }
  }
  USO.sem_foto++;
  c.log('nenhuma foto para "' + termo + '"');
  return null;
}

// ------------------------------------------------------------------ vídeos de fundo
// O melhor arquivo: perto de 1080 na altura (fica nítido na tela cheia) e sem passar de ~25 MB (puro, testável)
function escolherArquivoDeVideo(arquivos, maxMB = 25) {
  const ok = (arquivos || []).filter(a => a && a.url && a.altura >= 640 && (!a.bytes || a.bytes < maxMB * 1048576));
  ok.sort((a, b) => Math.abs(a.altura - 1080) - Math.abs(b.altura - 1080));
  return ok[0] || null;
}
async function pixabayVideo(termo, evitar) {
  const r = await c.buscar('https://pixabay.com/api/videos/?key=' + process.env.PIXABAY_API_KEY + '&q=' + encodeURIComponent(termo) +
    '&video_type=film&safesearch=true&per_page=30', {}, 30000);
  if (!r.ok) throw new Error('Pixabay vídeos HTTP ' + r.status);
  const h = sortear(((await r.json()).hits || []).filter(x => !evitar.has('pixabayv:' + x.id) && x.duration >= 5 && fotoServe(x.tags || '', termo)));
  if (!h) return null;
  const arq = escolherArquivoDeVideo(Object.values(h.videos || {}).map(v => ({ url: v.url, altura: v.height, bytes: v.size })));
  return arq && { id: 'pixabayv:' + h.id, url: arq.url, credito: 'Pixabay' + (h.user ? ' / ' + h.user : ''), duracao: h.duration };
}
async function pexelsVideo(termo, evitar) {
  const r = await c.buscar('https://api.pexels.com/videos/search?query=' + encodeURIComponent(termo) + '&per_page=20',
    { headers: { Authorization: process.env.PEXELS_API_KEY } }, 30000);
  if (!r.ok) throw new Error('Pexels vídeos HTTP ' + r.status);
  // o Pexels não manda etiquetas: a URL da página traz o assunto ("…/video/fumaca-floresta-123/")
  const h = sortear(((await r.json()).videos || []).filter(x => !evitar.has('pexelsv:' + x.id) && x.duration >= 5 &&
    fotoServe(String(x.url || '').replace(/[-/]/g, ' '), termo)));
  if (!h) return null;
  const arq = escolherArquivoDeVideo((h.video_files || []).filter(v => /mp4/.test(v.file_type || 'mp4')).map(v => ({ url: v.link, altura: Math.min(v.height, v.width) })));
  return arq && { id: 'pexelsv:' + h.id, url: arq.url, credito: 'Pexels' + (h.user && h.user.name ? ' / ' + h.user.name : ''), duracao: h.duration };
}

// Procura e baixa um vídeo de fundo. Devolve { arquivo, credito, id, video: true } ou null.
async function buscarVideo(termo, destino, evitar = new Set()) {
  const bancos = [process.env.PEXELS_API_KEY && pexelsVideo, process.env.PIXABAY_API_KEY && pixabayVideo].filter(Boolean);
  for (const t of termosDeBusca(termo)) for (const banco of bancos) {
    try {
      const v = await banco(t, evitar);
      if (!v || !(await baixar(v.url, destino, 30))) continue;
      evitar.add(v.id); USO.videos++;
      return { arquivo: destino, credito: v.credito, id: v.id, video: true };
    } catch (e) { c.log('vídeo "' + t + '": ' + e.message); }
  }
  return null;
}

module.exports = { buscarFoto, buscarVideo, fotoServe, termosDeBusca, escolherArquivoDeVideo, reservaDaEditoria, USO };
