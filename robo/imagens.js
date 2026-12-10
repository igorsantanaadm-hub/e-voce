// 🖼️ Imagens geradas por IA para cada notícia (28/11/2026: liberado pelo Igor; antes eram só fotos de banco).
// FLUX.1-schnell no Cloudflare Workers AI (cota grátis diária, a mesma conta do Sabia Não?). Base: robo/imagens.js do Sabia.
// Regras: toda imagem de IA aparece na tela como "Imagem gerada por IA" (as redes exigem); nunca rosto reconhecível de
// pessoa real (deepfake); sem texto nem logotipo. Se falhar ou a cota acabar, o vídeo usa a foto de banco (robo/fotos.js).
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

const USO = { imagens: 0, falhas: 0 };

// Descrição da imagem n (0, 1, 2) de uma cena: a cena descrita pela IA do roteiro + o foco de cada termo (puro, testável)
function promptDaImagem(cena, n) {
  const base = String(cena.imagem_ia || '').trim() || String((cena.imagens || [])[0] || cena.imagem_prompt || '').trim();
  const foco = (cena.imagens || [])[n];
  return (n > 0 && foco ? base + '. Different angle, focus on: ' + foco : base).slice(0, 1500);
}

async function gerarImagem(prompt, destino, { seed, passos } = {}) {
  passos = passos || c.lerConfig().passos_imagem || 4;
  const url = 'https://api.cloudflare.com/client/v4/accounts/' + c.segredo('CF_ACCOUNT_ID') + '/ai/run/' + MODELO;
  const corpo = { prompt: String(prompt).slice(0, 1700) + ESTILO, steps: passos };
  if (seed) corpo.seed = seed;
  let ultimo = '';
  for (let t = 1; t <= 3; t++) {
    USO.imagens++;
    const r = await c.buscar(url, {
      method: 'POST', headers: { authorization: 'Bearer ' + c.segredo('CF_API_TOKEN'), 'content-type': 'application/json' },
      body: JSON.stringify(corpo),
    }, 120000).catch(e => ({ ok: false, status: 0, text: async () => e.message }));
    if (r.ok) {
      const j = await r.json();
      const b64 = j.result && j.result.image;
      if (!b64) throw new Error('Cloudflare: resposta sem imagem');
      cotas.contar('imagens', cotas.neuronsFlux(passos), cotas.apelido('cloudflare', process.env.CF_ACCOUNT_ID));   // vigia de riscos (10/12)
      fs.mkdirSync(path.dirname(destino), { recursive: true });
      fs.writeFileSync(destino, Buffer.from(b64, 'base64'));
      return destino;
    }
    const texto = String(await r.text());
    ultimo = 'HTTP ' + r.status + ' ' + texto.slice(0, 200);
    if (r.status === 429 && cotas.ehCotaDiariaCloudflare(texto)) cotas.esgotou('imagens', cotas.apelido('cloudflare', process.env.CF_ACCOUNT_ID));
    if (r.status === 401 || r.status === 403) throw new Error('Cloudflare: ' + ultimo + ' → confira os segredos CF_API_TOKEN e CF_ACCOUNT_ID');
    if (r.status === 429) throw new Error('Cloudflare: ' + ultimo + ' → acabou a cota grátis de hoje (volta amanhã)');
    await c.dormir(5000 * t);
  }
  throw new Error('Cloudflare: ' + ultimo);
}

// ------------------------------------------------------------------ conferência da imagem (04/12/2026)
// Veio do Sabia Não: lá saiu cabra de duas cabeças e um cavalo num vídeo de cabras. A IA (Gemini; reserva: Groq que enxerga)
// olha cada imagem pronta: sujeito certo, nada a mais, anatomia normal, sem letras nem rosto reconhecível.
// Reprovou: gera de novo (config.yml → tentativas_imagem). Não passou nunca: a cena usa a foto de banco, como já fazia.
// Se a conferência não responder (cota, internet), segue sem ela no resto do vídeo: melhor do que travar.
const CONFERENCIA = { desligada: false };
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

async function conferirImagem(arquivo, prompt, cfg) {
  const s = require('./servicos');
  const P = require('./prompts');
  const pedido = 'DESCRIÇÃO PEDIDA:\n' + prompt;
  try {
    const foto = { mime: 'image/jpeg', data: fs.readFileSync(arquivo).toString('base64') };
    return lerVeredito(await s.gemini(cfg, P.CONFERE_IMAGEM, pedido, SCHEMA_CONFERE, 0, 'Conferência da imagem', [foto]));
  } catch (e) {
    if (!(process.env.GROQ_API_KEY && cfg.groq_modelo_visao)) throw e;
    c.log('Conferência da imagem: Gemini falhou (' + e.message.slice(0, 120) + '); tentando o Groq');
    return lerVeredito(await s.groq(cfg, P.CONFERE_IMAGEM, pedido, SCHEMA_CONFERE, 'Conferência da imagem', [arquivo]));
  }
}

// Gera e confere. Devolve { aprovada, tentativas, problemas }. gerar e conferir podem ser trocados nos testes (sem internet).
async function gerarConferida(prompt, destino, { cfg, gerar = gerarImagem, conferir = conferirImagem } = {}) {
  cfg = cfg || c.lerConfig();
  const usar = cfg.conferir_imagens !== false && !CONFERENCIA.desligada;
  const max = usar ? Math.max(1, Math.min(8, Number(cfg.tentativas_imagem) || 3)) : 1;
  let problemas = [];
  for (let t = 1; t <= max; t++) {
    await gerar(t === 1 ? prompt : prompt + REFORCO, destino);
    if (!usar || CONFERENCIA.desligada) return { aprovada: true, tentativas: t, problemas: [] };
    let v;
    try { v = await conferir(destino, prompt, cfg); } catch (e) {
      CONFERENCIA.desligada = true;   // não insiste nas próximas imagens deste vídeo
      c.log('conferência das imagens indisponível (' + e.message.slice(0, 120) + '): o vídeo segue sem ela');
      return { aprovada: true, tentativas: t, problemas: [] };
    }
    if (v.aprovada) return { aprovada: true, tentativas: t, problemas: [] };
    problemas = v.problemas;
    c.log('imagem de IA reprovada na tentativa ' + t + '/' + max + ': ' + problemas.join('; '));
  }
  return { aprovada: false, tentativas: max, problemas };
}

module.exports = { gerarImagem, promptDaImagem, gerarConferida, conferirImagem, lerVeredito, USO, ESTILO, REFORCO, MODELO, CONFERENCIA };
