// 📰 Recepção do Robô E Você? na Cloudflare (copiada do Robô Jararaca v6.0, plano grátis).
// O Telegram entrega cada clique aqui (webhook). O Worker responde "recebido" na hora, guarda o clique
// numa fila e manda o GitHub rodar o robô AGORA. O trabalho pesado (vídeo, IA, publicação) continua no GitHub.
// Também é o despertador dos agendamentos: no minuto marcado, chama o GitHub para publicar.
//
// Rotas:
//   POST /telegram                 ← o Telegram (confere o cabeçalho secreto do webhook)
//   GET  /robo/fila                ← o robô lê os cliques guardados            (Authorization: Bearer ROBO_SECRET)
//   POST /robo/fila/confirmar      ← o robô confirma até um update_id {ate}     (idem)
//   POST /robo/agenda              ← o robô marca/desmarca {id, quando|null}    (idem)
//   GET  /robo/agenda              ← consulta a agenda                          (idem)
//   POST /robo/midia?nome=X.mp4    ← o robô guarda um vídeo (corpo = arquivo)   (idem; some sozinho em 70 dias)
//   POST /robo/publicacao          ← o robô deixa {id, video, legenda, redes} para o Worker publicar no horário da agenda (idem)
//   POST /robo/publicacao/assumir  ← o robô pergunta {id}: "posso publicar?" e recebe o que já saiu (idem)
//   GET  /robo/publicacao/teste    ← confere o token da Meta sem publicar nada (idem)
//   GET  /midia/X.mp4              → link PÚBLICO do vídeo (o Buffer busca daqui na hora de publicar)
//   GET  /instalar?chave=…         → liga o webhook do Telegram apontando para cá
//   GET  /desinstalar?chave=…      → desliga o webhook (o robô volta a buscar de 2 em 2 horas)
//
// Segredos (wrangler secret put): TELEGRAM_TOKEN, TELEGRAM_CHAT_ID, GITHUB_TOKEN, ROBO_SECRET, WEBHOOK_SECRET
//   e META_TOKEN (22/12/2026, autorizado pelo Igor; sem ele quem publica é o GitHub, como antes)
// Variáveis: GITHUB_REPO = "dono/repositorio" (wrangler.toml); LARGADAS = "HH:MM,…" (config.yml → largadas, na instalação)
// Largada (02/12/2026): no horário de cada largada, chama o GitHub para rodar a "Pautas da edição" (largada.mjs).
import { DurableObject } from 'cloudflare:workers';
import { proximaLargada, largadaVencida } from './largada.mjs';
import { VERSAO, novaFicha, comecar, avancar, resposta } from './publicar.mjs';

const json = (obj, status = 200) => new Response(JSON.stringify(obj), { status, headers: { 'content-type': 'application/json; charset=utf-8' } });
const texto = (t, status = 200) => new Response(t, { status, headers: { 'content-type': 'text/plain; charset=utf-8' } });

// comparação sem vazar tempo (evita adivinhar o segredo letra por letra)
function igual(a, b) {
  a = String(a || '').trim(); b = String(b || '').trim();   // segredo colado com Enter/espaço no fim não pode quebrar tudo
  if (!a || !b || a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

async function tg(env, metodo, corpo) {
  const r = await fetch('https://api.telegram.org/bot' + String(env.TELEGRAM_TOKEN || '').trim() + '/' + metodo, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(corpo) });
  return r.json().catch(() => ({ ok: false, description: 'HTTP ' + r.status }));
}

// manda o GitHub rodar o workflow "Cliques do Telegram" (evento repository_dispatch)
async function disparar(env, tipo) {
  const r = await fetch('https://api.github.com/repos/' + env.GITHUB_REPO + '/dispatches', {
    method: 'POST',
    headers: { authorization: 'Bearer ' + String(env.GITHUB_TOKEN || '').trim(), accept: 'application/vnd.github+json',
      'x-github-api-version': '2022-11-28', 'user-agent': 'evoce-worker', 'content-type': 'application/json' },
    body: JSON.stringify({ event_type: tipo }) });
  if (r.status !== 204) throw new Error('GitHub respondeu ' + r.status + ': ' + (await r.text()).slice(0, 200));
}

// ---- Meta. O token vai no cabeçalho (nunca no endereço) e nunca aparece em resposta ou log.
const tokenMeta = env => String(env.META_TOKEN || '').trim();
async function lerMeta(r) {
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.error) throw new Error('Meta: ' + ((j.error && j.error.message) || 'HTTP ' + r.status) + (j.error && j.error.code ? ' (código ' + j.error.code + ')' : ''));
  return j;
}
async function pedirMeta(env, caminho, params, metodo = 'GET') {
  const corpo = new URLSearchParams(params || {}), url = 'https://graph.facebook.com/' + VERSAO + caminho;
  return lerMeta(await fetch(metodo === 'POST' ? url : url + '?' + corpo, { method: metodo, body: metodo === 'POST' ? corpo : undefined,
    headers: { authorization: 'Bearer ' + tokenMeta(env) }, signal: AbortSignal.timeout(60000) }));
}
// o Facebook baixa o vídeo sozinho do link público (documentação da Meta: cabeçalho file_url)
async function enviarLinkMeta(env, videoId, link) {
  return lerMeta(await fetch('https://rupload.facebook.com/video-upload/' + VERSAO + '/' + videoId, { method: 'POST',
    headers: { authorization: 'OAuth ' + tokenMeta(env), file_url: link }, signal: AbortSignal.timeout(120000) }));
}
async function contasMeta(env) {
  const eu = await pedirMeta(env, '/me', { fields: 'id,name,instagram_business_account{id,username}' });
  if (!eu.instagram_business_account) throw new Error('o META_TOKEN não é um token de Página com Instagram ligado');
  return { pagina: String(eu.id), nome: eu.name || '', ig: String(eu.instagram_business_account.id), usuario: eu.instagram_business_account.username || '' };
}

// quem mandou o update (clique ou mensagem)
const autor = u => String(((u.callback_query || u.message || {}).from || {}).id || '');

export default {
  async fetch(req, env, ctx) {
    const url = new URL(req.url);
    const central = env.GIRO.get(env.GIRO.idFromName('evoce'));

    // ---- o Telegram entregando um clique
    if (url.pathname === '/telegram' && req.method === 'POST') {
      if (!igual(req.headers.get('x-telegram-bot-api-secret-token'), env.WEBHOOK_SECRET)) return texto('não', 401);
      const u = await req.json().catch(() => null);
      if (!u || typeof u.update_id !== 'number') return texto('ok');
      // só o dono manda no robô; clique de outra pessoa só tem o reloginho apagado
      if (autor(u) !== String(env.TELEGRAM_CHAT_ID || '').trim()) {
        if (u.callback_query) ctx.waitUntil(tg(env, 'answerCallbackQuery', { callback_query_id: u.callback_query.id }));
        return texto('ok');
      }
      // diferente do Jararaca: o E Você? também entende comandos escritos (/tema, /fila…), então guarda toda mensagem sua
      // guarda ANTES de responder: se falhar, devolve erro e o Telegram entrega de novo
      await central.fetch('https://central/guardar', { method: 'POST', body: JSON.stringify(u) });
      if (u.callback_query) ctx.waitUntil(tg(env, 'answerCallbackQuery', { callback_query_id: u.callback_query.id, text: '⏳ recebido — o robô responde em 1 a 2 min' })
        .then(r => console.log('recebido ' + u.update_id + ': ' + (r.ok ? 'ok' : 'RECUSADO — ' + r.description))));
      // se o GitHub não atender agora, o clique continua na fila e a rodada de segurança pega
      ctx.waitUntil(disparar(env, 'telegram').then(() => console.log('GitHub chamado (' + u.update_id + ')'), e => console.log('disparo falhou: ' + e.message)));
      return texto('ok');
    }

    // ---- o robô (GitHub Actions) conversando com a fila e a agenda
    // ---- link público de um vídeo guardado (o Buffer e as redes baixam daqui)
    if (url.pathname.startsWith('/midia/') && (req.method === 'GET' || req.method === 'HEAD')) {
      const r = await central.fetch('https://central/midia/ler?nome=' + encodeURIComponent(url.pathname.slice(7)));
      return req.method === 'HEAD' ? new Response(null, { status: r.status, headers: r.headers }) : r;
    }

    if (url.pathname.startsWith('/robo/')) {
      if (!String(env.ROBO_SECRET || '').trim() || !igual(req.headers.get('authorization'), 'Bearer ' + String(env.ROBO_SECRET).trim())) return json({ ok: false, erro: 'sem autorização' }, 401);
      // vídeo: o corpo é binário (não pode virar texto)
      if (url.pathname === '/robo/midia' && req.method === 'POST')
        return central.fetch('https://central/midia/guardar' + url.search, { method: 'POST', body: await req.arrayBuffer() });
      return central.fetch('https://central' + url.pathname.slice(5), { method: req.method, body: req.method === 'POST' ? await req.text() : undefined });
    }

    // ---- ligar / desligar o webhook (abre no navegador uma vez)
    if (url.pathname === '/instalar' || url.pathname === '/desinstalar') {
      if (!igual(url.searchParams.get('chave'), env.ROBO_SECRET)) return texto('chave errada', 401);
      // diz SEMPRE em qual bot está mexendo: um token trocado ligaria o webhook no bot errado (aconteceu na instalação)
      const eu = await tg(env, 'getMe', {});
      const bot = eu.ok ? '@' + eu.result.username + ' (' + eu.result.first_name + ')' : '⚠️ token não aceito pelo Telegram: ' + eu.description;
      if (url.pathname === '/desinstalar') {
        await central.fetch('https://central/publicacao/limpar', { method: 'POST', body: '{}' });   // desligado não publica
        const r = await tg(env, 'deleteWebhook', { drop_pending_updates: false });
        return texto('Bot: ' + bot + '\n' + (r.ok ? '✅ webhook desligado. O robô volta a buscar os cliques sozinho — apague o arquivo cloudflare/endereco.txt no GitHub.' : '⚠️ ' + r.description));
      }
      const r = await tg(env, 'setWebhook', { url: url.origin + '/telegram', secret_token: String(env.WEBHOOK_SECRET || '').trim(),
        allowed_updates: ['callback_query', 'message'], drop_pending_updates: false, max_connections: 5 });
      const info = await tg(env, 'getWebhookInfo', {});
      const lg = await central.fetch('https://central/largada').then(x => x.json()).catch(() => ({}));
      return texto('Bot: ' + bot + '\n' + (r.ok ? '✅ webhook ligado: ' + url.origin + '/telegram\nCliques esperando no Telegram: ' + ((info.result || {}).pending_update_count || 0) + ' (chegam aqui em seguida).' +
        '\nPróxima largada das pautas: ' + (lg.proxima || 'nenhuma (falta largadas no config.yml)') : '⚠️ ' + r.description));
    }

    return texto('📰 E Você?: recepção no ar.');
  }
};

// A "central": um único objeto durável guarda a fila de cliques e a agenda, com consistência forte
// (o que foi gravado aparece na leitura seguinte) e um despertador (alarm) para os agendamentos.
export class Central extends DurableObject {
  async fetch(req) {
    const caminho = new URL(req.url).pathname;
    const st = this.ctx.storage;
    // ---- vídeos (antes de ler o corpo como JSON: aqui ele é binário)
    if (caminho === '/midia/guardar') return this.guardarMidia(new URL(req.url).searchParams.get('nome'), await req.arrayBuffer());
    if (caminho === '/midia/ler') return this.lerMidia(new URL(req.url).searchParams.get('nome'));
    const corpo = req.method === 'POST' ? await req.json().catch(() => ({})) : {};
    // largada: se o despertador ainda não está ligado (Worker recém-instalado), liga agora
    if ((await st.getAlarm()) === null) await this.programar((await st.get('agenda')) || {});
    if (caminho === '/largada') {
      const prox = proximaLargada(this.env.LARGADAS, Date.now()), ultima = await st.get('ultima_largada');
      return json({ ok: true, largadas: this.env.LARGADAS || '', proxima: prox ? new Date(prox).toISOString() : null,
        ultima: ultima ? new Date(ultima).toISOString() : null, despertador: await st.getAlarm() });
    }

    if (caminho === '/guardar') {
      // chave com zeros à esquerda: a listagem sai na ordem dos cliques
      await st.put('u:' + String(corpo.update_id).padStart(16, '0'), corpo);
      return json({ ok: true });
    }
    if (caminho === '/fila') {
      const fila = await st.list({ prefix: 'u:', limit: 100 });
      return json({ ok: true, result: [...fila.values()] });
    }
    if (caminho === '/fila/confirmar') {
      const ate = Number(corpo.ate);
      if (!Number.isFinite(ate)) return json({ ok: false, erro: 'faltou "ate"' }, 400);
      const fila = await st.list({ prefix: 'u:' });
      const apagar = [...fila.entries()].filter(([, u]) => u.update_id <= ate).map(([k]) => k);
      for (let i = 0; i < apagar.length; i += 128) await st.delete(apagar.slice(i, i + 128));
      return json({ ok: true, apagados: apagar.length });
    }
    if (caminho === '/agenda') {
      const agenda = (await st.get('agenda')) || {};
      if (req.method === 'POST') {
        if (!/^E\d{6}-\d+$/.test(String(corpo.id || ''))) return json({ ok: false, erro: 'id inválido' }, 400);
        if (corpo.quando && Number.isFinite(Date.parse(corpo.quando))) agenda[corpo.id] = new Date(corpo.quando).toISOString();
        else {
          delete agenda[corpo.id];
          const f = await st.get('p:' + corpo.id);
          if (f && f.estado === 'esperando') await st.delete('p:' + corpo.id);   // cancelou: não publica mais
        }
        await st.put('agenda', agenda);
        await this.programar(agenda);
      }
      return json({ ok: true, agenda, despertador: await st.getAlarm() });
    }
    // ---- publicação pela nuvem (cloudflare/publicar.mjs)
    if (caminho === '/publicacao/teste') {
      try { const k = await contasMeta(this.env); return json({ ok: true, pagina: k.nome, instagram: k.usuario }); }
      catch (e) { return json({ ok: false, erro: e.message }); }
    }
    if (caminho === '/publicacao/limpar' && req.method === 'POST') {
      for (const [k, f] of await st.list({ prefix: 'p:' })) if (f.estado === 'esperando') await st.delete(k);
      return json({ ok: true });
    }
    if (caminho === '/publicacao/assumir' && req.method === 'POST') {
      const f = await st.get('p:' + corpo.id), r = resposta(f);
      if (r.apagar) await st.delete('p:' + corpo.id);
      return json(Object.assign({ ok: true }, r));
    }
    if (caminho === '/publicacao' && req.method === 'POST') {
      if (!tokenMeta(this.env)) return json({ ok: false, erro: 'sem META_TOKEN na Cloudflare' }, 400);
      const redes = (corpo.redes || []).filter(x => x === 'instagram' || x === 'facebook');
      if (!/^E\d{6}-\d+$/.test(String(corpo.id || '')) || !/^https:\/\//.test(String(corpo.video || '')) || !corpo.legenda || !redes.length)
        return json({ ok: false, erro: 'faltou id, video, legenda ou redes' }, 400);
      if (!((await st.get('agenda')) || {})[corpo.id]) return json({ ok: false, erro: 'esta pauta não está na agenda' }, 400);
      const atual = await st.get('p:' + corpo.id);
      if (atual && atual.estado === 'publicando') return json({ ok: false, erro: 'já está publicando' }, 409);
      await st.put('p:' + corpo.id, novaFicha({ id: corpo.id, video: corpo.video, legenda: corpo.legenda, redes }));
      // faxina: resultados com mais de 7 dias
      for (const [k, f] of await st.list({ prefix: 'p:' })) if (f.estado === 'feito' && Date.now() - f.inicio > 7 * 86400000) await st.delete(k);
      return json({ ok: true });
    }
    return json({ ok: false, erro: 'rota desconhecida' }, 404);
  }

  // Vídeos guardados em pedaços de 1 MB (cada valor guardado aceita no máximo 2 MB) e apagados depois de 70 dias
  // (o agendamento vai até 60 dias à frente e o Buffer baixa o vídeo só na hora de publicar).
  async guardarMidia(nome, dados) {
    if (!/^[A-Za-z0-9._-]{1,80}$/.test(String(nome || ''))) return json({ ok: false, erro: 'nome inválido' }, 400);
    if (!dados || !dados.byteLength) return json({ ok: false, erro: 'arquivo vazio' }, 400);
    if (dados.byteLength > 60 * 1024 * 1024) return json({ ok: false, erro: 'arquivo maior que 60 MB' }, 400);
    const st = this.ctx.storage;
    await this.limparMidia(nome);
    const PEDACO = 1024 * 1024, partes = Math.ceil(dados.byteLength / PEDACO);
    for (let i = 0; i < partes; i++) await st.put('m:' + nome + ':' + i, dados.slice(i * PEDACO, (i + 1) * PEDACO));
    await st.put('mm:' + nome, { partes, tamanho: dados.byteLength, criado: Date.now() });
    // faxina: apaga o que passou de 70 dias
    const meta = await st.list({ prefix: 'mm:' });
    for (const [k, m] of meta) if (Date.now() - m.criado > 70 * 86400000) await this.limparMidia(k.slice(3));
    return json({ ok: true, nome, tamanho: dados.byteLength });
  }
  async limparMidia(nome) {
    const st = this.ctx.storage;
    const m = await st.get('mm:' + nome);
    if (!m) return;
    for (let i = 0; i < m.partes; i++) await st.delete('m:' + nome + ':' + i);
    await st.delete('mm:' + nome);
  }
  async lerMidia(nome) {
    const st = this.ctx.storage;
    const m = /^[A-Za-z0-9._-]{1,80}$/.test(String(nome || '')) ? await st.get('mm:' + nome) : null;
    if (!m) return texto('não encontrado', 404);
    const saida = new Uint8Array(m.tamanho);
    let pos = 0;
    for (let i = 0; i < m.partes; i++) { const p = new Uint8Array(await st.get('m:' + nome + ':' + i)); saida.set(p, pos); pos += p.byteLength; }
    const tipo = /\.mp4$/i.test(nome) ? 'video/mp4' : /\.jpe?g$/i.test(nome) ? 'image/jpeg' : /\.png$/i.test(nome) ? 'image/png' : 'application/octet-stream';
    return new Response(saida, { headers: { 'content-type': tipo, 'content-length': String(m.tamanho), 'cache-control': 'public, max-age=3600' } });
  }

  // acorda no horário mais cedo da agenda ou da próxima largada
  async programar(agenda) {
    // enquanto o Worker publica uma pauta, quem manda é o próximo passo dela (o GitHub só é chamado no fim)
    const andando = [...(await this.ctx.storage.list({ prefix: 'p:' })).values()].filter(f => f.estado === 'publicando');
    const horas = Object.keys(agenda).filter(id => !andando.some(f => f.id === id)).map(id => Date.parse(agenda[id])).filter(Number.isFinite);
    for (const f of andando) horas.push(f.proximo || Date.now());
    const largada = proximaLargada(this.env.LARGADAS, Date.now());
    if (largada) horas.push(largada);
    if (horas.length) await this.ctx.storage.setAlarm(Math.min(...horas));
    else await this.ctx.storage.deleteAlarm();
  }

  // começa as fichas cujo horário chegou e dá um passo nas que estão andando. Devolve as pautas ainda em andamento.
  async publicarPelaNuvem() {
    const st = this.ctx.storage, agora = Date.now(), agenda = (await st.get('agenda')) || {};
    const andando = [];
    for (const [k, f] of await st.list({ prefix: 'p:' })) {
      if (f.estado === 'esperando' && agenda[f.id] && Date.parse(agenda[f.id]) <= agora + 5000) { comecar(f, agora); await st.put(k, f); }
      if (f.estado === 'publicando') andando.push(f);
    }
    let contas = null, erro = null;
    const presas = [];
    for (const f of andando) {
      if (f.proximo > agora + 5000) { presas.push(f.id); continue; }
      const salvar = x => st.put('p:' + x.id, x);
      if (!contas && !erro) { try { contas = await contasMeta(this.env); } catch (e) { erro = e; } }
      await avancar(f, { agora, salvar, contas: contas || {},
        pedir: erro ? async () => { throw erro; } : (...a) => pedirMeta(this.env, ...a), enviarLink: (id, l) => enviarLinkMeta(this.env, id, l) });
      await salvar(f);
      if (f.estado === 'publicando') presas.push(f.id);
      else console.log('nuvem: ' + f.id + ' ' + Object.entries(f.redes).map(([n, r]) => n + '=' + r.fase + (r.erro ? ' (' + r.erro + ')' : '')).join(' · '));
    }
    return presas;
  }

  async alarm() {
    const st = this.ctx.storage;
    let presas = [];
    // erro aqui nunca impede o caminho antigo (chamar o GitHub)
    try { presas = await this.publicarPelaNuvem(); } catch (e) { console.log('nuvem falhou: ' + e.message); }
    const agenda = (await st.get('agenda')) || {};
    const agora = Date.now();
    const vencidas = Object.keys(agenda).filter(id => Date.parse(agenda[id]) <= agora + 5000 && !presas.includes(id));
    let falhou = false;
    if (vencidas.length) {
      try {
        await disparar(this.env, 'agendada');   // o robô publica tudo o que venceu (lê o horário na própria pauta)
        for (const id of vencidas) delete agenda[id];
        await st.put('agenda', agenda);
      } catch (e) {
        console.log('disparo do agendamento falhou: ' + e.message + ' — tento de novo em 2 min');
        falhou = true;
      }
    }
    // largada: chama a "Pautas da edição" (se o giro desta edição já existe, o robô só confere e para)
    const largada = largadaVencida(this.env.LARGADAS, agora, (await st.get('ultima_largada')) || 0);
    if (largada) {
      try {
        await disparar(this.env, 'largada');
        await st.put('ultima_largada', largada);
        console.log('largada dada (' + new Date(largada).toISOString() + ')');
      } catch (e) {
        console.log('largada falhou: ' + e.message + ' — tento de novo em 2 min (vale por 30 min)');
        falhou = true;
      }
    }
    if (falhou) { await st.setAlarm(agora + 120000); return; }
    await this.programar(agenda);
  }
}
