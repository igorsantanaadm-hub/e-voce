// 💾 Vídeo guardado: busca o MP4 original para publicar.
// Primeiro o artefato que a produção guardou no GitHub (30 dias); se não der, a cópia que está no Telegram.
// (No Sabia Não? isto morava no lote semanal. Notícia não se estoca, então o E Você? não tem lote.)
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');
const c = require('./comum');

async function baixarArtefato(nome, destino) {
  const repo = process.env.GITHUB_REPOSITORY, token = process.env.GITHUB_TOKEN;
  if (!repo || !token) throw new Error('sem GITHUB_TOKEN para buscar o vídeo guardado');
  const cab = { authorization: 'Bearer ' + token, accept: 'application/vnd.github+json' };
  const lista = await (await c.buscar('https://api.github.com/repos/' + repo + '/actions/artifacts?name=' + nome + '&per_page=1', { headers: cab })).json();
  const art = (lista.artifacts || [])[0];
  if (!art) throw new Error('não achei o vídeo guardado "' + nome + '"');
  if (art.expired) throw new Error('o vídeo guardado "' + nome + '" expirou');
  const r = await c.buscar('https://api.github.com/repos/' + repo + '/actions/artifacts/' + art.id + '/zip', { headers: cab }, 300000);
  if (!r.ok) throw new Error('não consegui baixar "' + nome + '": HTTP ' + r.status);
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'artefato-'));
  const zip = path.join(tmp, 'video.zip');
  fs.writeFileSync(zip, Buffer.from(await r.arrayBuffer()));
  execFileSync('unzip', ['-o', '-j', zip, '-d', tmp], { stdio: 'ignore' });
  const mp4 = fs.readdirSync(tmp).find(a => a.endsWith('.mp4'));
  if (!mp4) throw new Error('o vídeo guardado "' + nome + '" veio sem MP4');
  fs.copyFileSync(path.join(tmp, mp4), destino);
  fs.rmSync(tmp, { recursive: true, force: true });
  return destino;
}

// Plano B: o bot do Telegram guarda o arquivo pelo file_id
async function baixarDoTelegram(fileId, destino) {
  if (!fileId) throw new Error('sem cópia no Telegram');
  const info = await c.chamarTelegram('getFile', { file_id: fileId });
  const r = await c.buscar('https://api.telegram.org/file/bot' + c.segredo('TELEGRAM_TOKEN') + '/' + info.file_path, {}, 300000);
  if (!r.ok) throw new Error('download do Telegram: HTTP ' + r.status);
  fs.writeFileSync(destino, Buffer.from(await r.arrayBuffer()));
  return destino;
}

async function buscarVideo(pauta, destino) {
  try { return { arquivo: await baixarArtefato('video-' + pauta.id, destino), origem: 'original' }; }
  catch (e) {
    c.log('artefato indisponível (' + e.message + '); tentando o Telegram');
    return { arquivo: await baixarDoTelegram(pauta.video && pauta.video.file_id, destino), origem: 'cópia do Telegram' };
  }
}

module.exports = { buscarVideo };
