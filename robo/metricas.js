// 📊 Robô E Você? — MÉTRICAS DOS GIROS PUBLICADOS
// Só LÊ números: não publica nem muda nada. Roda no GitHub (os tokens só existem lá).
//   node robo/metricas.js coletar    → busca os números de cada giro publicado nos últimos 14 dias e
//                                      acrescenta uma linha por giro e rede em dados/metricas.jsonl
//   node robo/metricas.js relatorio  → manda no Telegram o resumo (por giro, rede, edição e editoria)
//   node robo/metricas.js tudo       → os dois
// Instagram e Facebook: API da Meta (base no coletor do Robô Jararaca). TikTok e YouTube: API do Buffer;
// YouTube com reserva direto na YouTube Data API (05/12, robo/youtube.js).
const fs = require('fs');
const path = require('path');
const c = require('./comum');

const DIAS_COLETA = 14;          // depois de 2 semanas os números quase não mudam: para de perguntar
const ARQ = path.join(c.RAIZ, 'dados', 'metricas.jsonl');

// ================================================================== regras puras (testáveis sem internet)

// a Meta devolve o número em values[0].value ou em total_value.value, conforme a métrica
function lerInsights(resposta) {
  const out = {};
  for (const m of (resposta && resposta.data) || []) {
    const v = m.total_value && m.total_value.value != null ? m.total_value.value
      : (m.values && m.values[0] ? m.values[0].value : null);
    if (v != null && typeof v !== 'object') out[m.name] = v;
  }
  return out;
}

// Cada rede chama a mesma coisa de um jeito. Aqui tudo vira o mesmo nome em português.
// (Métrica desconhecida fica guardada em "bruto", para não perder nada.)
const SINONIMOS = {
  visualizacoes: ['views', 'plays', 'video_views', 'blue_reels_play_count', 'fb_reels_total_plays', 'total_video_views', 'impressions', 'view_count', 'videoViews', 'Video Views'],
  alcance: ['reach', 'post_impressions_unique', 'unique_viewers', 'uniqueViewers'],
  curtidas: ['likes', 'like_count', 'reactions', 'post_reactions_like_total', 'likeCount'],
  comentarios: ['comments', 'comment_count', 'commentCount'],
  compartilhamentos: ['shares', 'share_count', 'shareCount', 'reposts'],
  salvamentos: ['saved', 'saves', 'favorites', 'bookmarks'],
  seguidores_ganhos: ['follows', 'followers_gained', 'subscribersGained', 'new_followers'],
};
function normalizar(bruto) {
  const n = {};
  const chaves = Object.keys(bruto || {});
  for (const [nosso, nomes] of Object.entries(SINONIMOS)) {
    const achado = nomes.map(x => chaves.find(k => k.toLowerCase() === x.toLowerCase())).find(Boolean);
    if (achado != null && Number.isFinite(Number(bruto[achado]))) n[nosso] = Number(bruto[achado]);
  }
  // tempo médio assistido: o Instagram manda em milissegundos; o Facebook, em ms também (post_video_avg_time_watched)
  const ms = bruto && (bruto.ig_reels_avg_watch_time != null ? bruto.ig_reels_avg_watch_time : bruto.post_video_avg_time_watched);
  if (ms != null && Number.isFinite(Number(ms))) n.tempo_medio_s = Math.round(Number(ms) / 100) / 10;
  // o Buffer (TikTok) já manda em segundos, com nome "de tela"
  const seg = bruto && bruto['Avg. Watch Time (sec)'];
  if (n.tempo_medio_s == null && seg != null && Number(seg) > 0) n.tempo_medio_s = Math.round(Number(seg) * 10) / 10;
  return n;
}

// Facebook (05/12, [motor]): as métricas "de objeto" que a Meta devolve viram números simples.
// post_video_likes_by_reaction_type = { REACTION_LIKE: 3, REACTION_LOVE: 1 } → likes = 4
// post_video_social_actions = { SHARE: 2, COMMENT: 5 } → shares = 2, comments = 5 ({} = ninguém comentou nem compartilhou)
// Só precisam de read_insights, que o token já tem.
const FB_SOCIAIS = ['post_video_likes_by_reaction_type', 'post_video_social_actions'];
function facebookSociais(resposta) {
  const v = {};
  for (const m of (resposta && resposta.data) || []) {
    const x = m.total_value && m.total_value.value != null ? m.total_value.value : (m.values && m.values[0] ? m.values[0].value : null);
    if (x && typeof x === 'object') v[m.name] = x;
  }
  const out = {};
  const soma = (o, filtro) => Object.entries(o).filter(([k]) => filtro(k)).reduce((t, [, n]) => t + (Number(n) || 0), 0);
  if (v.post_video_likes_by_reaction_type) out.likes = soma(v.post_video_likes_by_reaction_type, () => true);
  if (v.post_video_social_actions) {
    out.comments = soma(v.post_video_social_actions, k => /comment/i.test(k));
    out.shares = soma(v.post_video_social_actions, k => /share/i.test(k));
  }
  return out;
}

// Giros publicados, com o id do post em cada rede
function postsPublicados(pautas, agora = Date.now()) {
  const lista = [];
  for (const p of pautas) {
    const redes = Object.assign({}, p.redes || {});
    for (const [servico, b] of Object.entries(p.buffer_auto || {})) if (b && b.id) redes[servico] = { id: b.id, via: 'buffer', quando: b.quando || b.criado_em };
    for (const [rede, info] of Object.entries(redes)) {
      if (!info || !info.id) continue;
      const quando = info.quando || p.criada_em;
      if (agora - Date.parse(quando) > DIAS_COLETA * 86400000) continue;
      lista.push({ id: p.id, rede, post: String(info.id), via: info.via || 'meta', quando, link: info.permalink || '',
        edicao: (p.edicao && p.edicao.nome) || '', editoria: p.tipo === 'dia_a_dia' ? 'dia a dia' : ((p.noticias || [])[0] || {}).editoria || '',
        titulo: (p.roteiro || {}).titulo || '', abertura: (p.roteiro || {}).gancho_fala || '', duracao: (p.video && p.video.duracao) || null,
        ...(p.teste_19h ? { teste: 'historia_19h' } : {}) });   // 30/12/2026: marca as histórias do teste das 19h
    }
  }
  return lista;
}

// Fica só com a leitura mais nova de cada (giro, rede)
function ultimas(linhas) {
  const m = new Map();
  for (const l of linhas) {
    if (!l || l.erro) continue;
    const k = l.id + '|' + l.rede;
    if (!m.has(k) || String(l.data) > String(m.get(k).data)) m.set(k, l);
  }
  return [...m.values()];
}

const NOME_REDE = { instagram: 'Instagram', facebook: 'Facebook', tiktok: 'TikTok', youtube: 'YouTube' };
const fmt = n => n == null ? '—' : Number(n).toLocaleString('pt-BR');
const media = ls => ls.length ? Math.round(ls.reduce((s, x) => s + x, 0) / ls.length) : 0;

// Monta o relatório (texto do Telegram) a partir das leituras guardadas
function relatorio(linhas, agora = new Date()) {
  const us = ultimas(linhas);
  if (!us.length) return '📊 E Você? — ainda não há números de giros publicados. O coletor roda todo dia às 22h17.';
  // soma por giro (todas as redes)
  const giros = new Map();
  for (const l of us) {
    const g = giros.get(l.id) || { id: l.id, edicao: l.edicao, editoria: l.editoria, titulo: l.titulo, redes: {}, views: 0, interacoes: 0, tempos: [] };
    const n = l.numeros || {};
    g.redes[l.rede] = n.visualizacoes || 0;
    g.views += n.visualizacoes || 0;
    g.interacoes += (n.curtidas || 0) + (n.comentarios || 0) + (n.compartilhamentos || 0) + (n.salvamentos || 0);
    if (n.tempo_medio_s != null) g.tempos.push(n.tempo_medio_s);
    giros.set(l.id, g);
  }
  const lista = [...giros.values()].sort((a, b) => b.views - a.views);
  const l = ['📊 E Você? — números de ' + c.dataBR(agora), lista.length + ' giro(s) publicado(s) nos últimos ' + DIAS_COLETA + ' dias · ' +
    fmt(lista.reduce((s, g) => s + g.views, 0)) + ' visualizações no total', ''];
  // por rede
  l.push('📱 Por rede (média por giro):');
  for (const rede of ['instagram', 'facebook', 'tiktok', 'youtube']) {
    const ls = us.filter(x => x.rede === rede);
    if (!ls.length) continue;
    // retenção: quanto do vídeo as pessoas assistem, em média (tempo médio ÷ duração do giro)
    const ret = ls.filter(x => (x.numeros || {}).tempo_medio_s != null && x.duracao).map(x => x.numeros.tempo_medio_s / x.duracao * 100);
    l.push('• ' + NOME_REDE[rede] + ': ' + fmt(media(ls.map(x => (x.numeros || {}).visualizacoes || 0))) + ' views' +
      (ret.length ? ' · assistem ' + media(ret) + '% do vídeo' : ''));
  }
  // manhã × noite e editoria da abertura
  const grupo = (titulo, chave) => {
    const g = {};
    for (const x of lista) (g[x[chave] || '—'] = g[x[chave] || '—'] || []).push(x.views);
    const linhas = Object.entries(g).sort((a, b) => media(b[1]) - media(a[1]))
      .map(([k, vs]) => k + ' ' + fmt(media(vs)) + ' (' + vs.length + ')');
    if (linhas.length) l.push('', titulo + ' ' + linhas.join(' · '));
  };
  grupo('🕗 Edição (views médias por giro):', 'edicao');
  grupo('🗂️ Editoria da 1ª notícia:', 'editoria');
  // melhores e piores
  l.push('', '🏆 Melhores:');
  for (const g of lista.slice(0, 3)) l.push('• ' + g.id + ' · ' + fmt(g.views) + ' views · ' + fmt(g.interacoes) + ' interações — ' + g.titulo);
  if (lista.length > 3) {
    l.push('', '🔻 Piores:');
    for (const g of lista.slice(-3).reverse()) l.push('• ' + g.id + ' · ' + fmt(g.views) + ' views — ' + g.titulo);
  }
  const erros = linhas.filter(x => x.erro && String(x.data).slice(0, 10) === new Date(agora).toISOString().slice(0, 10));
  if (erros.length) l.push('', '⚠️ Sem números hoje: ' + [...new Set(erros.map(x => NOME_REDE[x.rede] + ' (' + String(x.erro).slice(0, 90) + ')'))].join('; '));
  return l.join('\n');
}

// ================================================================== coleta (internet)

// Meta: pede as métricas juntas; se recusar o pacote, pede uma a uma (nem toda métrica vale para todo tipo de post)
async function insightsMeta(api, caminho, metricas) {
  try { return lerInsights(await api(caminho, metricas ? { metric: metricas.join(',') } : {})); }
  catch (e) {
    if (!metricas) throw e;
    const out = {};
    let ultimo = e;
    for (const m of metricas) {
      try { Object.assign(out, lerInsights(await api(caminho, { metric: m }))); } catch (e2) { ultimo = e2; }
    }
    if (!Object.keys(out).length) throw ultimo;
    return out;
  }
}
const METRICAS_IG = ['reach', 'views', 'likes', 'comments', 'shares', 'saved', 'total_interactions', 'follows', 'ig_reels_avg_watch_time'];

// Buffer: o nome da consulta e dos campos de métrica é descoberto na hora (a API é nova e muda);
// o que for descoberto aparece no log do Actions
let descoberta = null;
async function descobrirBuffer(b) {
  if (descoberta) return descoberta;
  const T = 'name kind ofType { name kind ofType { name kind ofType { name kind } } }';
  const tipo = async n => (await b.api('query ($n: String!) { __type(name: $n) { name kind fields { name args { name type { ' + T + ' } } type { ' + T + ' } } inputFields { name type { ' + T + ' } } } }', { n })).__type;
  const nome = ty => { let x = ty; while (x && !x.name) x = x.ofType; return x ? x.name : ''; };
  const q = await tipo('Query');
  const campo = (q.fields || []).find(f => nome(f.type) === 'Post' && (f.args || []).length);
  if (!campo) throw new Error('não achei no Buffer uma consulta que devolva um post');
  const arg = campo.args[0];
  const tipoArg = nome(arg.type);
  const argEhObjeto = !/^(ID|String|PostId)$/.test(tipoArg);
  const m = await tipo('PostMetric');
  const camposMetrica = (m && m.fields || []).filter(f => /^(String|Int|Float|Boolean|ID|DateTime)$/.test(nome(f.type)) || ['SCALAR', 'ENUM'].includes((f.type.ofType || f.type).kind)).map(f => f.name);
  descoberta = { campo: campo.name, arg: arg.name, tipoArg: (arg.type.kind === 'NON_NULL' ? tipoArg + '!' : tipoArg), argEhObjeto, camposMetrica };
  c.log('Buffer (descoberto): ' + JSON.stringify(descoberta));
  return descoberta;
}
// transforma a lista de métricas do Buffer em { nome: valor }
function lerMetricasBuffer(lista) {
  const out = {};
  for (const m of lista || []) {
    const nome = m.name || m.type || m.metric || m.key;
    const valor = m.value != null ? m.value : (m.count != null ? m.count : m.total);
    if (nome != null && valor != null && typeof valor !== 'object') out[String(nome)] = valor;
  }
  return out;
}
async function metricasBuffer(b, idPost) {
  const d = await descobrirBuffer(b);
  const sel = d.camposMetrica.length ? d.camposMetrica.join(' ') : 'name value';
  const consulta = 'query ($v: ' + d.tipoArg + ') { ' + d.campo + '(' + d.arg + ': $v) { id status sentAt metricsUpdatedAt metrics { ' + sel + ' } } }';
  const r = (await b.api(consulta, { v: d.argEhObjeto ? { id: idPost } : idPost }))[d.campo];
  if (!r) throw new Error('o Buffer não achou o post ' + idPost);
  if (r.status && !/sent|published/i.test(String(r.status))) throw new Error('post ainda não saiu no Buffer (status ' + r.status + ')');
  // 04/12: sem data de atualização = o Buffer ainda não recebeu números da rede (até ~24 h depois de sair).
  // Antes isso virava "0 em tudo" e parecia que o vídeo não tinha visualização nenhuma.
  if (!r.metricsUpdatedAt) throw new Error('o Buffer ainda não recebeu os números deste post');
  return Object.assign(lerMetricasBuffer(r.metrics), { metricsUpdatedAt: r.metricsUpdatedAt });
}

async function coletar() {
  const pautas = fs.existsSync(c.ARQ.pautas) ? fs.readdirSync(c.ARQ.pautas).filter(a => a.endsWith('.json'))
    .map(a => c.lerJson(path.join(c.ARQ.pautas, a), null)).filter(Boolean) : [];
  const posts = postsPublicados(pautas);
  c.log(posts.length + ' post(s) para medir');
  const meta = process.env.META_TOKEN ? require('./meta') : null;
  const b = process.env.BUFFER_API_KEY ? require('./buffer') : null;
  const agora = new Date().toISOString();
  for (const p of posts) {
    const linha = { data: agora, id: p.id, rede: p.rede, post: p.post, edicao: p.edicao, editoria: p.editoria, titulo: p.titulo,
      duracao: p.duracao, ...(p.teste ? { teste: p.teste } : {}), horas_no_ar: Math.round((Date.now() - Date.parse(p.quando)) / 3600000) };
    try {
      let bruto;
      if (p.rede === 'instagram') {
        if (!meta) throw new Error('sem META_TOKEN');
        bruto = await insightsMeta(meta.api, '/' + p.post + '/insights', METRICAS_IG);
      } else if (p.rede === 'facebook') {
        if (!meta) throw new Error('sem META_TOKEN');
        bruto = await insightsMeta(meta.api, '/' + p.post + '/video_insights', null);
        // curtidas, comentários e compartilhamentos (05/12): pedidos à parte; se a Meta recusar, fica o que já veio
        for (const m of FB_SOCIAIS) {
          try { Object.assign(bruto, facebookSociais(await meta.api('/' + p.post + '/video_insights', { metric: m }))); }
          catch (e) { c.log(p.id + ' facebook: sem ' + m + ' (' + String(e.message).slice(0, 120) + ')'); }
        }
      } else if (p.rede === 'youtube' && p.via === 'youtube') {   // subiu direto (26/12/2026): o Buffer não conhece esse vídeo
        const y = await require('./youtube').numerosDoVideo(c.lerConfig(), p.quando);
        bruto = Object.assign({}, y.bruto); linha.fonte = 'youtube'; linha.youtube_video = y.video;
      } else {
        if (!b) throw new Error('sem BUFFER_API_KEY');
        try { bruto = await metricasBuffer(b, p.post); }
        catch (e) {
          // YouTube (05/12): o Buffer falhou ("post não encontrado", ainda sem números…) → pergunta direto ao YouTube
          if (p.rede !== 'youtube' || !process.env.YOUTUBE_API_KEY) throw e;
          let y;
          try { y = await require('./youtube').numerosDoVideo(c.lerConfig(), p.quando); }
          catch (e2) { throw new Error('Buffer: ' + e.message + ' | direto no YouTube: ' + e2.message); }
          bruto = Object.assign({}, y.bruto);
          linha.fonte = 'youtube';
          linha.youtube_video = y.video;
        }
      }
      linha.numeros = linha.fonte === 'youtube' ? require('./youtube').numerosYoutube(bruto) : normalizar(bruto);
      linha.bruto = bruto;
      c.log(p.id + ' ' + p.rede + ': ' + JSON.stringify(linha.numeros));
    } catch (e) {
      linha.erro = e.message.slice(0, 300);
      c.log(p.id + ' ' + p.rede + ': sem números (' + linha.erro + ')');
    }
    c.acrescentarJsonl(ARQ, linha);
  }
  // seguidores de cada rede (1 linha por rede e por dia em dados/seguidores.jsonl). Falha aqui não apaga os números acima.
  try {
    const s = await require('./seguidores').coletar();
    const graves = s.erros.filter(e => !/sem YOUTUBE_API_KEY/.test(e));   // chave do YouTube ainda não cadastrada: só no log
    if (graves.length) await c.avisarErro('seguidores', new Error(graves.join('; ')));
  } catch (e) { await c.avisarErro('seguidores', e); }
  return posts.length;
}

// Teste das 19h (robo/teste19.js): no fim, manda a comparação uma vez. "comparar" manda a parcial a qualquer hora.
const ARQ_T19 = path.join(c.RAIZ, 'dados', 'teste_19h.json');
async function compararTeste19(forcar) {
  const t19 = require('./teste19'), cfg = c.lerConfig(), agora = new Date();
  if (!forcar && !t19.horaDeComparar(cfg, c.lerJson(ARQ_T19, null), agora)) return;
  const texto = t19.comparacao(c.lerJsonl(ARQ), require('./pautas').lerPautas(), cfg);
  await c.telegram(texto);
  if (!forcar) c.salvarJson(ARQ_T19, { de: String(t19.cfgTeste(cfg).de), ate: String(t19.cfgTeste(cfg).ate), enviado_em: agora.toISOString(), texto });
}

async function principal() {
  const tarefa = process.argv[2] || 'tudo';
  try {
    if (tarefa === 'comparar') return await compararTeste19(true);
    if (tarefa === 'coletar' || tarefa === 'tudo') await coletar();
    if (tarefa === 'relatorio' || tarefa === 'tudo') await c.telegram(relatorio(c.lerJsonl(ARQ)));
    try { await compararTeste19(false); } catch (e) { await c.avisarErro('comparação do teste das 19h', e); }   // não derruba as métricas
  } catch (e) {
    await c.avisarErro('métricas (' + tarefa + ')', e);
    process.exit(1);
  }
}

if (require.main === module) principal();
module.exports = { lerInsights, facebookSociais, normalizar, postsPublicados, ultimas, relatorio, lerMetricasBuffer, DIAS_COLETA };
