// 🖼️ Imagens geradas por IA para cada notícia (28/11/2026: liberado pelo Igor; antes eram só fotos de banco).
// FLUX.1-schnell no Cloudflare Workers AI (cota grátis diária, a mesma conta do Sabia Não?). Base: robo/imagens.js do Sabia.
// Regras: toda imagem de IA aparece na tela como "Imagem gerada por IA" (as redes exigem); nunca rosto reconhecível de
// pessoa real (deepfake); sem texto nem logotipo. Se falhar ou a cota acabar, o vídeo usa a foto de banco (robo/fotos.js).
const fs = require('fs');
const path = require('path');
const c = require('./comum');

const MODELO = '@cf/black-forest-labs/flux-1-schnell';
// estilo fixo acrescentado pelo código: foto de jornal, composição vertical (a imagem quadrada é cortada para a tela cheia)
const ESTILO = ', photojournalism style, realistic photo, natural light, dramatic but sober, vertical composition with the main ' +
  'subject in the center, shallow depth of field, high detail. No text, no letters, no logos, no watermark, ' +
  'no recognizable faces: people only from behind, far away or out of focus';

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
      fs.mkdirSync(path.dirname(destino), { recursive: true });
      fs.writeFileSync(destino, Buffer.from(b64, 'base64'));
      return destino;
    }
    ultimo = 'HTTP ' + r.status + ' ' + String(await r.text()).slice(0, 200);
    if (r.status === 401 || r.status === 403) throw new Error('Cloudflare: ' + ultimo + ' → confira os segredos CF_API_TOKEN e CF_ACCOUNT_ID');
    if (r.status === 429) throw new Error('Cloudflare: ' + ultimo + ' → acabou a cota grátis de hoje (volta amanhã)');
    await c.dormir(5000 * t);
  }
  throw new Error('Cloudflare: ' + ultimo);
}

module.exports = { gerarImagem, promptDaImagem, USO, ESTILO, MODELO };
