// ☁️ Publicação no Instagram e no Facebook pela Cloudflare (22/12/2026), sem depender do GitHub no horário.
// O robô deixa aqui, com antecedência, o link do vídeo e a legenda. No minuto marcado o Worker publica em passos curtos
// (cada passo é um toque do despertador) e só DEPOIS chama o GitHub, que anota o resultado e tenta o que faltou.
// Regra de ouro: nunca postar duas vezes. Antes de publicar, e depois de qualquer resposta perdida, confere os posts recentes.
// Este arquivo não conhece o token nem a internet: recebe "pedir" pronto (assim dá para testar sem chaves).
export const VERSAO = 'v23.0';
const PASSO = 15000, PRAZO = 20 * 60000, MAX_ERROS = 3, MAX_BUSCAS = 8;

const normalizar = t => String(t || '').replace(/\s+/g, ' ').trim();
export const mesmaLegenda = (a, b) => !!normalizar(a) && normalizar(a).slice(0, 300) === normalizar(b).slice(0, 300);

// ficha nova. redes = só as que ainda faltam
export function novaFicha({ id, video, legenda, redes }) {
  const f = { id, video, legenda, estado: 'esperando', redes: {} };
  for (const r of redes) f.redes[r] = { fase: 'inicio', erros: 0 };
  return f;
}
export const acabou = f => Object.values(f.redes).every(r => r.fase === 'feito' || r.fase === 'falhou');
export function comecar(f, agora) { f.estado = 'publicando'; f.inicio = agora; f.proximo = agora; return f; }

// quem já está no ar com esta legenda? (null = ninguém)
async function procurar(rede, f, m) {
  if (rede === 'instagram') {
    const r = await m.pedir('/' + m.contas.ig + '/media', { fields: 'id,caption,permalink,timestamp', limit: '25' });
    const a = (r.data || []).find(x => mesmaLegenda(x.caption, f.legenda));
    return a ? { id: a.id, permalink: a.permalink || '', quando: a.timestamp || '' } : null;
  }
  const r = await m.pedir('/' + m.contas.pagina + '/video_reels', { fields: 'id,description,permalink_url', limit: '15' });
  const a = (r.data || []).find(x => mesmaLegenda(x.description, f.legenda));
  return a ? { id: a.id, permalink: link(a.permalink_url) } : null;
}
const link = u => !u ? '' : /^https?:/.test(u) ? u : 'https://www.facebook.com' + u;
const feito = (r, dados, agora) => Object.assign(r, { fase: 'feito', quando: new Date(agora).toISOString() }, dados);

const PASSOS = {
  async instagram(f, r, m) {
    if (r.fase === 'inicio') {
      const ja = await procurar('instagram', f, m);
      if (ja) return feito(r, ja, m.agora);
      const c = await m.pedir('/' + m.contas.ig + '/media', { media_type: 'REELS', video_url: f.video, caption: f.legenda, share_to_feed: 'true' }, 'POST');
      Object.assign(r, { fase: 'processando', envio: c.id });
    } else if (r.fase === 'processando') {
      const s = await m.pedir('/' + r.envio, { fields: 'status_code,status' });
      if (s.status_code === 'ERROR' || s.status_code === 'EXPIRED') return Object.assign(r, { fase: 'falhou', erro: 'o Instagram recusou o vídeo: ' + (s.status || s.status_code) });
      if (s.status_code !== 'FINISHED') return;
      r.fase = 'conferir';      // salvo ANTES de publicar: se a resposta se perder, o próximo passo confere em vez de repetir
      await m.salvar(f);
      const p = await m.pedir('/' + m.contas.ig + '/media_publish', { creation_id: r.envio }, 'POST');
      feito(r, { id: p.id }, m.agora);
      await m.salvar(f);
      const d = await m.pedir('/' + p.id, { fields: 'permalink' }).catch(() => ({}));
      r.permalink = d.permalink || '';
    }
  },
  async facebook(f, r, m) {
    if (r.fase === 'inicio') {
      const ja = await procurar('facebook', f, m);
      if (ja) return feito(r, ja, m.agora);
      const i = await m.pedir('/' + m.contas.pagina + '/video_reels', { upload_phase: 'start' }, 'POST');
      await m.enviarLink(i.video_id, f.video);
      Object.assign(r, { fase: 'conferir', envio: i.video_id });
      await m.salvar(f);
      await m.pedir('/' + m.contas.pagina + '/video_reels', { upload_phase: 'finish', video_id: i.video_id, video_state: 'PUBLISHED', description: f.legenda }, 'POST');
      Object.assign(r, { fase: 'processando', aceito: m.agora });
    } else if (r.fase === 'processando') {
      // o Facebook aceitou e está baixando/processando o vídeo
      // (falha só na consulta não conta como erro: ele já aceitou, e refazer duplicaria)
      const s = await m.pedir('/' + r.envio, { fields: 'status,permalink_url' }).catch(() => ({}));
      const st = s.status || {}, pub = (st.publishing_phase || {}).status;
      if (st.video_status === 'error' || pub === 'error') return Object.assign(r, { fase: 'falhou', erro: 'o Facebook recusou o vídeo' });
      if (st.video_status === 'ready' || pub === 'complete' || m.agora - r.aceito > 5 * 60000)
        feito(r, { id: r.envio, permalink: link(s.permalink_url) }, m.agora);
    }
  },
};

// Um passo de cada rede que falta. m = { pedir, enviarLink, contas, salvar, agora }
// Uma rede com erro nunca segura a outra.
export async function avancar(f, m) {
  for (const [rede, r] of Object.entries(f.redes)) {
    if (r.fase === 'feito' || r.fase === 'falhou') continue;
    try {
      if (r.fase === 'conferir') {
        // publicou mas a resposta se perdeu: só procura (até 8 vezes, 2 min); não achou, entrega para o GitHub decidir
        let ja = await procurar(rede, f, m);
        // Reel do Facebook demora a aparecer na lista: pergunta também pelo próprio vídeo
        if (!ja && rede === 'facebook') {
          const pub = (((await m.pedir('/' + r.envio, { fields: 'status' })).status || {}).publishing_phase || {}).status;
          if (pub === 'in_progress' || pub === 'complete') { Object.assign(r, { fase: 'processando', aceito: m.agora }); continue; }
        }
        if (ja) feito(r, ja, m.agora);
        else if ((r.buscas = (r.buscas || 0) + 1) >= MAX_BUSCAS) Object.assign(r, { fase: 'falhou', erro: r.erro || 'a publicação não apareceu na rede' });
      } else await PASSOS[rede](f, r, m);
    } catch (e) {
      r.erro = String(e.message || e).slice(0, 200);
      if (r.fase !== 'feito' && r.fase !== 'conferir' && ++r.erros >= MAX_ERROS) r.fase = 'falhou';
      // na conferência, um erro também gasta uma busca (nunca fica preso)
      if (r.fase === 'conferir' && (r.buscas = (r.buscas || 0) + 1) >= MAX_BUSCAS) r.fase = 'falhou';
    }
    if (r.fase !== 'feito' && r.fase !== 'falhou' && m.agora - f.inicio > PRAZO) Object.assign(r, { fase: 'falhou', erro: r.erro || 'passou de 20 minutos' });
  }
  if (acabou(f)) { f.estado = 'feito'; delete f.proximo; } else f.proximo = m.agora + PASSO;
  return f;
}

// O que o GitHub ouve ao perguntar "posso publicar?". Quem pergunta antes da hora fica com a tarefa (a ficha some).
export function resposta(f) {
  if (!f || f.estado === 'esperando') return { ocupado: false, redes: {}, erros: [], apagar: !!f };
  if (f.estado === 'publicando') return { ocupado: true, redes: {}, erros: [] };
  const redes = {}, erros = [];
  for (const [n, r] of Object.entries(f.redes)) {
    if (r.fase === 'feito') redes[n] = { id: r.id, permalink: r.permalink || '', quando: r.quando, via: 'cloudflare' };
    else erros.push(n + ': ' + (r.erro || 'não completou'));
  }
  return { ocupado: false, redes, erros };
}
