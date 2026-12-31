// 🖼️ Imagens geradas por IA para cada notícia (28/11/2026: liberado pelo Igor; antes eram só fotos de banco)
// e a CONFERÊNCIA de toda imagem que entra no vídeo (07/12/2026: antes só a de IA era conferida).
// FLUX.1-schnell no Cloudflare Workers AI (cota grátis diária). Base: robo/imagens.js do Sabia.
// Regras: na tela a imagem de IA aparece como "Imagem ilustrativa" (31/12/2026, pedido do Igor; a marcação de IA do TikTok e do YouTube segue ligada); nunca rosto reconhecível de
// pessoa real (deepfake); sem texto nem logotipo. Se falhar ou a cota acabar, o vídeo usa a foto de banco (robo/fotos.js).
// [motor] Este arquivo é igual no Varzeiro: o que muda por canal fica no config.yml.
const fs = require('fs');
const path = require('path');
const c = require('./comum');
const cotas = require('./cotas');   // anota o gasto da cota grátis em dados/cotas.json (a Central lê)

const MODELO = '@cf/black-forest-labs/flux-1-schnell';
// estilo fixo acrescentado pelo código: foto de jornal, composição vertical (a imagem quadrada é cortada para a tela cheia)
const ESTILO = ', photojournalism style, realistic photo, natural light, dramatic but sober, vertical composition with the main ' +
  'subject in the center, shallow depth of field, high detail. No text, no letters, no logos, no watermark, ' +
  'no recognizable faces: people only from behind, far away or out of focus. Correct natural anatomy: ' +
  'people and animals with normal proportions, one head each, never fused together';
// Na segunda tentativa em diante, reforça o que mais dá errado (corpos fundidos ou deformados)
const REFORCO = '. Every person and animal is complete, clearly separate from the others, with correct natural anatomy';

const USO = { imagens: 0, falhas: 0, cota_esgotada: false };

// Descrição da imagem n (0, 1, 2) de uma cena: a cena descrita pela IA do roteiro + o foco de cada termo (puro, testável)
function promptDaImagem(cena, n) {
  const base = String(cena.imagem_ia || '').trim() || String((cena.imagens || [])[0] || cena.imagem_prompt || '').trim();
  const foco = (cena.imagens || [])[n];
  return (n > 0 && foco ? base + '. Different angle, focus on: ' + foco : base).slice(0, 1500);
}

// ------------------------------------------------------------------ conta da Cloudflare (veio do Sabia Não, 07/12/2026)
// A conta antiga é dividida entre 4 robôs (Sabia, E Você?, Giro 60, Varzeiro) e a cota grátis de 10 mil neurons/dia
// (~170 imagens) acabava cedo. Se existirem os segredos CF_IMAGENS_ACCOUNT_ID e CF_IMAGENS_TOKEN (conta só deste robô),
// usa eles; senão, a conta antiga (CF_ACCOUNT_ID + CF_API_TOKEN). A recepção dos cliques continua na conta antiga.
function contaImagens(env = process.env) {
  if (env.CF_IMAGENS_ACCOUNT_ID && env.CF_IMAGENS_TOKEN)
    return { conta: env.CF_IMAGENS_ACCOUNT_ID, token: env.CF_IMAGENS_TOKEN, nome: 'conta só deste robô', segredos: 'CF_IMAGENS_TOKEN e CF_IMAGENS_ACCOUNT_ID' };
  return { conta: c.segredo('CF_ACCOUNT_ID'), token: c.segredo('CF_API_TOKEN'), nome: 'conta dividida', segredos: 'CF_API_TOKEN e CF_ACCOUNT_ID' };
}
// Dá para gerar imagem de IA? (algum dos dois pares de segredos)
const temContaImagens = (env = process.env) => !!((env.CF_IMAGENS_ACCOUNT_ID && env.CF_IMAGENS_TOKEN) || (env.CF_ACCOUNT_ID && env.CF_API_TOKEN));

// ------------------------------------------------------------------ cota esgotada: pausa (veio do Sabia Não, 07/12/2026)
// Quando a Cloudflare diz "acabou a cota" (HTTP 429), o robô anota em dados/cota_imagens.json e, por algumas horas
// (config: pausa_cota_imagens_horas), nem tenta a IA: vai direto para as fotos de banco. Lá no Sabia a produção
// inteira espera; aqui não, porque notícia estraga: o vídeo sai com fotos de banco e a legenda do Telegram avisa.
const ARQ_COTA = path.join(c.RAIZ, 'dados', 'cota_imagens.json');
const ehFaltaDeCota = e => /Cloudflare: HTTP 429/.test(String(e && e.message || e));
// a pausa ainda vale? devolve a hora em que termina (Date) ou null (puro, testável)
function pausaDaCota(estado, agora, horas) {
  if (!estado || !estado.esgotada_em) return null;
  const fim = Date.parse(estado.esgotada_em) + (horas || 4) * 3600000;
  return fim > agora ? new Date(fim) : null;
}
function cotaPausada(agora = Date.now(), cfg = c.lerConfig()) {
  return pausaDaCota(c.lerJson(ARQ_COTA, null), agora, cfg.pausa_cota_imagens_horas);
}
function marcarCota(agoraIso = new Date().toISOString()) { USO.cota_esgotada = true; c.salvarJson(ARQ_COTA, { esgotada_em: agoraIso }); }
function liberarCota() { if (fs.existsSync(ARQ_COTA)) fs.unlinkSync(ARQ_COTA); }

async function gerarImagem(prompt, destino, { seed, passos } = {}) {
  passos = passos || c.lerConfig().passos_imagem || 4;
  const cf = contaImagens();
  if (!USO.imagens) c.log('imagens na Cloudflare: ' + cf.nome);
  const url = 'https://api.cloudflare.com/client/v4/accounts/' + cf.conta + '/ai/run/' + MODELO;
  const corpo = { prompt: String(prompt).slice(0, 1700) + ESTILO, steps: passos };
  if (seed) corpo.seed = seed;
  let ultimo = '';
  for (let t = 1; t <= 3; t++) {
    USO.imagens++;
    const r = await c.buscar(url, {
      method: 'POST', headers: { authorization: 'Bearer ' + cf.token, 'content-type': 'application/json' },
      body: JSON.stringify(corpo),
    }, 120000).catch(e => ({ ok: false, status: 0, text: async () => e.message }));
    if (r.ok) {
      const j = await r.json();
      const b64 = j.result && j.result.image;
      if (!b64) throw new Error('Cloudflare: resposta sem imagem');
      cotas.contar('imagens', cotas.neuronsFlux(passos), cotas.apelido('cloudflare', cf.conta));   // vigia de riscos (10/12)
      fs.mkdirSync(path.dirname(destino), { recursive: true });
      fs.writeFileSync(destino, Buffer.from(b64, 'base64'));
      return destino;
    }
    const texto = String(await r.text());
    ultimo = 'HTTP ' + r.status + ' ' + texto.slice(0, 200);
    if (r.status === 429 && cotas.ehCotaDiariaCloudflare(texto)) cotas.esgotou('imagens', cotas.apelido('cloudflare', cf.conta));
    if (r.status === 401 || r.status === 403) throw new Error('Cloudflare: ' + ultimo + ' → confira os segredos ' + cf.segredos);
    if (r.status === 429) throw new Error('Cloudflare: ' + ultimo + ' → acabou a cota grátis de imagens (volta em até 24 h)');
    await c.dormir(5000 * t);
  }
  throw new Error('Cloudflare: ' + ultimo);
}

// ------------------------------------------------------------------ conferência da imagem (04/12/2026; ampliada em 07/12/2026)
// A IA (Gemini; reserva: Groq que enxerga) olha CADA imagem antes de entrar no vídeo: a gerada por IA, a foto de banco,
// a foto da matéria e o quadro de amostra do vídeo de banco. Compara com a NOTÍCIA (manchete + fato checado), não só com
// a descrição pedida: em 7 de 10 vídeos o revisor mandou refazer por imagem errada vinda do banco (Copacabana para
// Amazônia, castelo para Pix, Capitólio dos EUA para o Ministério da Fazenda). Reprovou: o robô tenta a próxima.
// Cota: cada conferência é 1 pedido ao Gemini com 1 tentativa só; falhou (cota, 503), o resto do vídeo vai direto para
// o Groq. Se nem o Groq responder, ou no teto do vídeo (config conferencias_max), imagem sem conferir NÃO entra: a cena
// usa o acervo aprovado por tema ou vira cartão de texto (28/12/2026).
const CONFERENCIA = { desligada: false, semGemini: false, feitas: 0 };
const SCHEMA_CONFERE = { type: 'OBJECT', properties: {
  aprovada: { type: 'BOOLEAN' },
  problemas: { type: 'ARRAY', items: { type: 'STRING' } },
}, required: ['aprovada', 'problemas'] };

// Arruma a resposta da IA: só aprova se ela disse "aprovada" com todas as letras (puro, testável).
function lerVeredito(resp) {
  const problemas = (Array.isArray(resp && resp.problemas) ? resp.problemas : []).map(x => String(x).trim()).filter(Boolean);
  const aprovada = !!resp && resp.aprovada === true;
  return { aprovada, problemas: aprovada ? [] : (problemas.length ? problemas : ['imagem reprovada pela conferência']) };
}

const TIPOS = { ia: 'imagem GERADA POR IA', foto: 'FOTO de banco de imagens', video: 'QUADRO de amostra de um VÍDEO de banco',
  materia: 'FOTO DA PRÓPRIA MATÉRIA (agência de notícias pública)' };
// O pedido da conferência (puro, testável). contexto: { tipo, descricao, noticia: { manchete, fato, editoria }, credito }.
// Texto solto = imagem de IA com essa descrição (como era antes de 07/12).
function pedidoConferencia(contexto) {
  const x = typeof contexto === 'string' ? { tipo: 'ia', descricao: contexto } : (contexto || {});
  const n = x.noticia || {};
  return ['TIPO: ' + (TIPOS[x.tipo] || TIPOS.foto),
    n.manchete || n.fato ? 'NOTÍCIA: ' + [n.manchete, n.fato].filter(Boolean).join(' — ') : '',
    n.editoria ? 'EDITORIA: ' + n.editoria : '',
    n.mostra ? 'O QUE A CENA PRECISA MOSTRAR: ' + n.mostra : '',
    n.evita ? 'NÃO PODE APARECER: ' + n.evita : '',
    x.descricao ? (x.tipo === 'ia' ? 'DESCRIÇÃO PEDIDA: ' : 'BUSCA USADA: ') + x.descricao : '',
    x.credito ? 'CRÉDITO: ' + x.credito : ''].filter(Boolean).join('\n');
}

async function conferirImagem(arquivo, contexto, cfg) {
  const s = require('./servicos');
  const P = require('./prompts');
  const pedido = pedidoConferencia(contexto);
  const groq = () => s.groq(cfg, P.CONFERE_IMAGEM, pedido, SCHEMA_CONFERE, 'Conferência da imagem', [arquivo]).then(lerVeredito);
  if (CONFERENCIA.semGemini) return groq();
  try {
    const dados = fs.readFileSync(arquivo);
    const foto = { mime: s.mimeDaImagem(dados), data: dados.toString('base64') };
    // 1 tentativa só por modelo: com a cota no fim, não fica esperando minutos por imagem
    return lerVeredito(await s.gemini(Object.assign({}, cfg, { tentativas_ia: 1 }), P.CONFERE_IMAGEM, pedido, SCHEMA_CONFERE, 0,
      'Conferência da imagem', [foto]));
  } catch (e) {
    if (!(process.env.GROQ_API_KEY && cfg.groq_modelo_visao)) throw e;
    CONFERENCIA.semGemini = true;   // o resto deste vídeo vai direto para o Groq (poupa a cota do Gemini para o revisor)
    c.log('Conferência da imagem: Gemini falhou (' + e.message.slice(0, 120) + '); daqui em diante, o Groq confere');
    return groq();
  }
}

// Confere uma imagem candidata (de banco ou de IA). Devolve { aprovada, problemas, conferida }.
// conferida = false quando a conferência está desligada, fora do ar ou no teto do vídeo. Quem chama decide: foto de banco
// sem conferir não entra (producao.imagemDaCena); desde 28/12/2026 a de IA também não.
async function conferirCandidata(arquivo, contexto, { cfg, conferir = conferirImagem } = {}) {
  cfg = cfg || c.lerConfig();
  if (cfg.conferir_imagens === false || CONFERENCIA.desligada) return { aprovada: true, problemas: [], conferida: false };
  const teto = Number(cfg.conferencias_max) || 40;
  if (CONFERENCIA.feitas >= teto) {
    if (CONFERENCIA.feitas === teto) c.log('conferência das imagens: chegou ao teto deste vídeo (conferencias_max); o resto das fotos de banco fica de fora');
    CONFERENCIA.feitas++;
    return { aprovada: true, problemas: [], conferida: false };
  }
  CONFERENCIA.feitas++;
  try {
    return Object.assign({ conferida: true }, await conferir(arquivo, contexto, cfg));
  } catch (e) {
    CONFERENCIA.desligada = true;   // não insiste nas próximas imagens deste vídeo
    c.log('conferência das imagens indisponível (' + e.message.slice(0, 120) + '): foto de banco fica de fora no resto deste vídeo');
    return { aprovada: true, problemas: [], conferida: false };
  }
}

// Gera e confere. Devolve { aprovada, tentativas, problemas, conferida }. gerar e conferir podem ser trocados nos testes.
// contexto (opcional): a notícia, para a conferência comparar a imagem com ela (07/12/2026).
async function gerarConferida(prompt, destino, { cfg, contexto, gerar = gerarImagem, conferir = conferirImagem } = {}) {
  cfg = cfg || c.lerConfig();
  const usar = cfg.conferir_imagens !== false && !CONFERENCIA.desligada;
  const max = usar ? Math.max(1, Math.min(8, Number(cfg.tentativas_imagem) || 2)) : 1;
  const ctx = contexto ? Object.assign({ tipo: 'ia', descricao: prompt }, contexto) : prompt;
  let problemas = [];
  for (let t = 1; t <= max; t++) {
    await gerar(t === 1 ? prompt : prompt + REFORCO, destino);
    const v = await conferirCandidata(destino, ctx, { cfg, conferir });
    if (v.aprovada) return { aprovada: true, tentativas: t, problemas: [], conferida: v.conferida };
    problemas = v.problemas;
    c.log('imagem de IA reprovada na tentativa ' + t + '/' + max + ': ' + problemas.join('; '));
  }
  return { aprovada: false, tentativas: max, problemas, conferida: true };
}

module.exports = { contaImagens, temContaImagens, gerarImagem, promptDaImagem, gerarConferida, conferirImagem, conferirCandidata, pedidoConferencia,
  lerVeredito, USO, ESTILO, REFORCO, MODELO, CONFERENCIA, ARQ_COTA, ehFaltaDeCota, pausaDaCota, cotaPausada, marcarCota, liberarCota };
