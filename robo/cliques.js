// 👆 Robô E Você? — CLIQUES DO TELEGRAM (motor copiado do Robô Sabia Não?)
// Roda na hora do clique (recepção da Cloudflare) e, por segurança, de 3 em 3 horas.
// Botões do giro: ✅ Aprovar · ✏️ Ajustar (nova abertura, mais curto, instrução livre) · 🗑 Descartar
// Comandos: /pauta <assunto> (pauta sob encomenda) · /fila · /ajuda
// Responder a mensagem de um giro com um texto = pedir um ajuste livre no roteiro.
// Vídeo aprovado → 📤 Publicar agora · 🕗 Agendar (Instagram e Facebook pela Meta; YouTube e TikTok pelo Buffer).
// Notícia estraga: depois de "vence_em" (config validade_horas) o robô não publica mais o giro.
// Com a recepção da Cloudflare instalada (cloudflare/endereco.txt), roda na hora do clique e lê a fila de lá.
const fs = require('fs');
const os = require('os');
const path = require('path');
const c = require('./comum');
const r = require('./regras');
const ag = require('./agenda');
const rsv = require('./reserva');

// ------------------------------------------------------------------ recepção da Cloudflare (igual ao Jararaca)
// Endereço gravado pelo workflow "Instalar a recepção". Sem ele, o robô lê o Telegram direto (getUpdates).
const WORKER = String(process.env.ROBO_WORKER_URL ||
  (fs.existsSync(path.join(c.RAIZ, 'cloudflare', 'endereco.txt')) ? fs.readFileSync(path.join(c.RAIZ, 'cloudflare', 'endereco.txt'), 'utf8') : ''))
  .trim().replace(/\/+$/, '');
const ARQ_CONFIRMAR = path.join(c.RAIZ, '.confirmar.json');   // só existe durante a rodada (não vai para o repositório)
async function worker(caminho, corpo) {
  for (let t = 1; t <= 3; t++) {
    try {
      const resp = await c.buscar(WORKER + '/robo' + caminho, {
        method: corpo ? 'POST' : 'GET',
        headers: { authorization: 'Bearer ' + c.segredo('ROBO_WORKER_SECRET').trim(), 'content-type': 'application/json' },
        body: corpo ? JSON.stringify(corpo) : undefined }, 30000);
      const j = await resp.json();
      if (j.ok) return j;
      throw new Error(j.erro || ('HTTP ' + resp.status));
    } catch (e) {
      if (t === 3) throw new Error('recepção da Cloudflare (' + caminho + '): ' + e.message);
      await c.dormir(2000 * t);
    }
  }
}
// o despertador do Worker publica no minuto marcado; sem Worker, quem cuida é a próxima rodada do cron
async function avisarAgenda(id, quando) {
  if (!WORKER) return;
  try { await worker('/agenda', { id, quando }); }
  catch (e) { c.log('⚠️ o Worker não guardou o horário de ' + id + ' (' + e.message + '): fica para a rodada de segurança'); }
}

// ☁️ Publicação pela Cloudflare (22/12/2026, cloudflare/publicar.mjs): deixa vídeo e legenda lá com antecedência e o Worker
// publica no horário, mesmo com o GitHub fora do ar. Qualquer falha aqui só devolve ao jeito de antes (o GitHub publica).
async function guardarNaNuvem(pauta, cfg = c.lerConfig()) {
  if (!WORKER || !cfg.publicar_pela_nuvem || !pauta.agendado || Date.parse(pauta.agendado) < Date.now() + 60000) return false;
  const redes = ['instagram', 'facebook'].filter(x => !(pauta.redes || {})[x]);
  if (!redes.length) return false;
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'nuvem-'));
  try {
    const nome = pauta.id + '-v' + ((pauta.video && pauta.video.versao) || 1) + '.mp4';   // o mesmo arquivo que o Buffer usa
    let video = WORKER + '/midia/' + encodeURIComponent(nome);
    if (!(await c.buscar(video, { method: 'HEAD' }, 60000)).ok) {
      const arq = (await require('./guardado').buscarVideo(pauta, path.join(pasta, nome))).arquivo;
      video = await require('./buffer').linkPublico(arq, nome);
    }
    await worker('/publicacao', { id: pauta.id, video, legenda: require('./meta').legendaDaPauta(pauta), redes });
    c.log('☁️ ' + pauta.id + ' guardada na Cloudflare para publicar sozinha');
    return true;
  } catch (e) { c.log('⚠️ ' + pauta.id + ' não ficou na Cloudflare (' + e.message + '): quem publica é o GitHub'); return false; }
  finally { fs.rmSync(pasta, { recursive: true, force: true }); }
}
// Antes de publicar, pergunta ao Worker. true = ele está publicando agora: não mexer (ele chama o GitHub quando acabar).
// O que ele já publicou entra na pauta, e o robô só faz o que faltou.
async function nuvemPublicando(pauta, perguntar = worker) {
  if (!WORKER && perguntar === worker) return false;
  let r;
  try { r = await perguntar('/publicacao/assumir', { id: pauta.id }); }
  catch (e) { c.log('a Cloudflare não respondeu sobre ' + pauta.id + ' (' + e.message + '): sigo pelo GitHub'); return false; }
  if (r.ocupado) return true;
  for (const [rede, dados] of Object.entries(r.redes || {})) {
    if (pauta.redes && pauta.redes[rede]) continue;
    (pauta.redes = pauta.redes || {})[rede] = dados;
    (pauta.historico = pauta.historico || []).push({ ts: dados.quando || new Date().toISOString(), acao: 'publicado no ' + rede + ' pela Cloudflare' });
    c.acrescentarJsonl(c.ARQ.videos, { video_id: pauta.id, data: dados.quando || new Date().toISOString(), status: 'publicado', rede,
      url: dados.permalink || '', agendada: true, via: 'cloudflare', titulo: pauta.roteiro.titulo });
  }
  if ((r.erros || []).length) c.log('Cloudflare não completou ' + pauta.id + ': ' + r.erros.join(' | ') + ' — tento pelo GitHub');
  return false;
}

// ------------------------------------------------------------------ pautas no disco
function lerPauta(id) {
  if (!c.ID_VALIDO.test(id)) return null;   // id fora do padrão: nem tenta abrir arquivo
  return c.lerJson(path.join(c.ARQ.pautas, id + '.json'), null);
}
const salvarPauta = p => c.salvarJson(path.join(c.ARQ.pautas, p.id + '.json'), p);
function todasPautas() {
  if (!fs.existsSync(c.ARQ.pautas)) return [];
  return fs.readdirSync(c.ARQ.pautas).filter(a => a.endsWith('.json')).map(a => lerPauta(a.slice(0, -5))).filter(Boolean);
}
// Qual pauta é dona desta mensagem do Telegram? (para quando você responde a mensagem com um pedido)
function pautaDaMensagem(pautas, msgId) {
  return pautas.find(p => p.telegram_msg === msgId || (p.mensagens || []).includes(msgId)) || null;
}

// ------------------------------------------------------------------ botões
const BOTOES = id => ({ inline_keyboard: [
  [{ text: '✅ Aprovar', callback_data: 'ap|' + id }, { text: '✏️ Ajustar', callback_data: 'aj|' + id }],
  [{ text: '🗑 Descartar', callback_data: 'de|' + id }],
] });
const SUBMENU = id => ({ inline_keyboard: [
  [{ text: '🪝 Nova abertura', callback_data: 'gc|' + id }, { text: '✂️ Mais curto', callback_data: 'en|' + id }],
  [{ text: '💬 Instrução livre', callback_data: 'li|' + id }, { text: '↩️ Voltar', callback_data: 'vo|' + id }],
] });
const SEM_BOTOES = { inline_keyboard: [] };
// vídeo aprovado: publicar no Instagram e no Facebook
const PRONTA = id => ({ inline_keyboard: [
  [{ text: '📤 Publicar agora', callback_data: 'pb|' + id }, { text: '🕗 Agendar', callback_data: 'ag|' + id }]] });
// pacote do Buffer (YouTube e TikTok): confirmar que agendou
const BUFFER = id => ({ inline_keyboard: [[{ text: '✅ Agendado no Buffer', callback_data: 'bf|' + id }]] });
// rotuloEdicao: o horário da edição deste giro (ex.: "ter., 24/11, 07:30"); edicoes: as 2 do config.yml
const AGENDA = (id, rotuloEdicao, edicoes = []) => ({ inline_keyboard: [
  [{ text: '📅 ' + (rotuloEdicao || 'horário da edição'), callback_data: 'a3|' + id }],
  edicoes.slice(0, 2).map((e, i) => ({ text: (i ? '🌆 ' : '🌅 ') + e.texto, callback_data: 'a' + (i + 1) + '|' + id }))
    .concat([{ text: '⌨️ Outro', callback_data: 'ah|' + id }]),
  [{ text: '✖️ Cancelar agendamento', callback_data: 'a0|' + id }, { text: '↩️ Voltar', callback_data: 'pv|' + id }]] });

// ------------------------------------------------------------------ publicação: quando pode
const PODE_PUBLICAR = ['video_aprovado', 'agendada'];
const publicadaTudo = p => !!(p.redes && p.redes.instagram && p.redes.facebook);
// notícia estraga: passou do "vence_em", o giro não sai mais (nem agendado)
const vencida = (p, quando = new Date()) => !!p.vence_em && new Date(quando).getTime() > Date.parse(p.vence_em);
function motivoNaoPublica(p, agora = new Date()) {
  if (!p.video || !PODE_PUBLICAR.includes(p.status)) return 'aprove o vídeo primeiro';
  if (publicadaTudo(p)) return 'já está no Instagram e no Facebook';
  if (vencida(p, agora)) return 'este giro venceu em ' + ag.diaHoraBR(p.vence_em) + ' (notícia velha): descarte e espere a próxima edição';
  return null;
}
// horários já agendados por outras pautas (para o "próximo horário do canal" não repetir)
const ocupados = (pautas, menos) => pautas.filter(p => p.agendado && p.id !== menos).map(p => p.agendado);
function agendar(pauta, iso, agora) {
  if (vencida(pauta, iso)) return { aviso: 'esse horário passa da validade do giro (' + ag.diaHoraBR(pauta.vence_em) + '): escolha um mais cedo ou publique agora' };
  pauta.agendado = iso;
  (pauta.historico = pauta.historico || []).push({ ts: agora, acao: 'agendado para ' + iso });
  return { salvar: true, botoes: 'pronta', agenda: iso,
    mensagem: '🕗 ' + pauta.id + ' agendada para ' + ag.diaHoraBR(iso) + ' no Instagram e no Facebook. Publica sozinha nesse horário.\n' +
      'Para mudar ou desistir: 🕗 Agendar de novo.' };
}
// "✅ Agendado no Buffer": YouTube e TikTok ficam por conta do Buffer (pacote manual)
function acaoBuffer(pauta, agora) {
  if (!pauta.video || pauta.status === 'descartada') return { aviso: 'esta pauta não tem vídeo aprovado' };
  if (pauta.buffer) return { aviso: 'já estava marcado como agendado no Buffer', botoes: 'nenhum' };
  const quando = pauta.agendado || agora;
  pauta.buffer = { agendado_em: agora, publica_em: quando };
  (pauta.historico = pauta.historico || []).push({ ts: agora, acao: 'agendado no Buffer (YouTube e TikTok)' });
  return { salvar: true, botoes: 'nenhum', mensagem: '✅ ' + pauta.id + ' agendado no Buffer (YouTube e TikTok).',
    registros: ['youtube', 'tiktok'].map(rede => ({ arquivo: 'videos', dados: { video_id: pauta.id, data: agora, status: 'agendado', via: 'buffer',
      rede, publica_em: quando, titulo: pauta.roteiro.titulo } })) };
}
// texto do pacote do Buffer (puro, testável)
function textoBuffer(pauta, quandoIso, redes = ['youtube', 'tiktok']) {
  const k = pauta.roteiro || {};
  const nomes = redes.map(r => r === 'tiktok' ? 'TikTok' : r === 'youtube' ? 'YouTube' : r).join(' e ');
  return ['📲 BUFFER — ' + pauta.id + ' (' + nomes + ')',
    quandoIso ? '📅 Agende para: ' + ag.diaHoraBR(quandoIso) + ' (mesmo horário do Instagram e do Facebook)' : '📅 Publique agora (o Instagram e o Facebook já estão saindo)',
    '', '📝 TÍTULO' + (redes.includes('youtube') ? ' DO YOUTUBE' : '') + ' (copie):', k.titulo || '',
    // uma legenda por rede (YouTube com links completos; TikTok só com o nome dos sites)
    ...[].concat(...redes.map(rd => ['', '📄 LEGENDA DO ' + (rd === 'tiktok' ? 'TIKTOK' : rd === 'youtube' ? 'YOUTUBE' : rd.toUpperCase()) + ' (copie):',
      r.legendaRede(pauta, rd)])),
    '', '⚙️ No Buffer: anexe o arquivo que vem logo abaixo, marque ' + nomes + ', ligue a marcação de IA, agende e toque em "✅ Agendado no Buffer".',
  ].join('\n');
}

// botões de publicação (contexto: { cfg, ocupados })
function acaoPublicar(pauta, acao, agora, ctx = {}) {
  const motivo = motivoNaoPublica(pauta, agora);
  if (motivo) return { aviso: motivo };
  const quando = new Date(agora);
  if (acao === 'pb') return { publicar: true, botoes: 'nenhum', aviso: 'publicando…' };
  if (acao === 'ag') return { botoes: 'agenda', aviso: 'escolha o horário' };
  if (acao === 'pv') return { botoes: 'pronta', aviso: 'ok' };
  if (acao === 'ah') return { pedirHorario: true, aviso: 'responda a mensagem com o dia e a hora' };
  if (acao === 'a0') {
    if (!pauta.agendado) return { botoes: 'pronta', aviso: 'não havia agendamento' };
    delete pauta.youtube_pendente; delete pauta.agendado; (pauta.historico = pauta.historico || []).push({ ts: agora, acao: 'agendamento cancelado' });
    return { salvar: true, botoes: 'pronta', agenda: null, mensagem: '✖️ Agendamento de ' + pauta.id + ' cancelado.' };
  }
  if (acao === 'a1' || acao === 'a2') {
    const e = ag.edicoes(ctx.cfg || {})[acao === 'a1' ? 0 : 1];
    if (!e) return { aviso: 'o config.yml não tem essa edição' };
    return agendar(pauta, ag.quandoHora(e.hora, quando, e.minuto), agora);
  }
  if (acao === 'a3') {
    const iso = horarioDaEdicao(pauta, ctx.cfg || {}, ctx.ocupados || [], quando);
    return iso ? agendar(pauta, iso, agora) : { aviso: 'não achei horário livre' };
  }
  return { aviso: 'botão desconhecido' };
}


// O horário da edição deste giro (se ainda não passou); senão, o próximo horário de edição livre
function horarioDaEdicao(pauta, cfg, ocupados, agora = new Date()) {
  const iso = pauta.edicao && pauta.edicao.publicar_em;
  // nunca dois vídeos no mesmo horário (ex.: pauta sob encomenda e giro do dia na mesma edição): ocupado → próximo livre
  const ocupado = iso && (ocupados || []).some(o => Date.parse(o) === Date.parse(iso));
  if (iso && !ocupado && Date.parse(iso) > new Date(agora).getTime() + 5 * 60000) return iso;
  return ag.proximoLivre(cfg, ocupados, new Date(agora));
}

// ------------------------------------------------------------------ regras puras (testáveis sem internet)
function lerCallback(data) {
  const m = String(data || '').match(/^(ap|aj|de|gc|en|li|vo|va|vr|vd|pb|ag|pv|ah|a0|a1|a2|a3|bf)\|(E\d{6}-\d+)$/);
  return m ? { acao: m[1], id: m[2] } : null;
}
const fechada = p => p.status === 'descartada' || p.status === 'publicado' || p.status === 'agendada' ||
  (p.status === 'aprovada' && !p.video) || p.status === 'video_aprovado';

function lerComando(texto) {
  const m = String(texto || '').trim().match(/^\/(\w+)(?:@\w+)?\s*([\s\S]*)$/);
  return m ? { comando: m[1].toLowerCase(), resto: m[2].trim() } : null;
}

// Aplica um clique à pauta e diz o que fazer no Telegram (aqui dentro não tem internet):
// { salvar, botoes: 'principal'|'submenu'|'nenhum'|null, aviso (balãozinho), mensagem (mensagem nova), reescrever, registros }
function aplicarAcao(pauta, acao, hora, agora = new Date().toISOString(), ctx = {}) {
  if (!pauta) return { aviso: 'pauta não encontrada no repositório' };
  if (['pb', 'ag', 'pv', 'ah', 'a0', 'a1', 'a2', 'a3'].includes(acao)) return acaoPublicar(pauta, acao, agora, ctx);
  if (acao === 'bf') return acaoBuffer(pauta, agora);
  if (fechada(pauta) && acao !== 'vo') return { aviso: 'já ' + pauta.status + ': clique sem efeito', botoes: 'nenhum' };
  const marca = a => (pauta.historico = pauta.historico || []).push({ ts: agora, acao: a });
  if (acao === 'ap' && vencida(pauta, agora)) return { aviso: 'este giro já venceu (notícia velha): descarte', botoes: 'principal' };

  // --- botões do vídeo
  if (acao === 'va' || acao === 'vr' || acao === 'vd') {
    if (!pauta.video) return { aviso: 'esta pauta ainda não tem vídeo' };
    if (acao === 'va') {
      pauta.status = 'video_aprovado'; pauta.video.aprovado_em = agora; marca('vídeo aprovado');
      // 09/12: com o editor automático ligado, o vídeo que ele mandou para você e você aprovou também se agenda sozinho
      // no horário da edição (antes ficava esperando um 2º clique em "agendar" e a história de 08/12 nunca saiu).
      // ctx.cfg só vem dos cliques; a produção marca revisor_agendar por conta própria.
      const sozinho = !!(ctx.cfg && (ctx.cfg.revisor || 'sozinho') === 'sozinho' && !pauta.agendado);
      if (sozinho) pauta.revisor_agendar = agora;
      return { salvar: true, botoes: 'nenhum', botoesMensagem: 'pronta',
        mensagem: '✅ Vídeo de ' + pauta.id + ' aprovado às ' + hora + '.\n\n' +
          (pauta.reserva ? '🧯 É reserva: fica guardada e só sai se um horário ficar vazio. Os botões abaixo publicam antes, se quiser.\n\n'
            : sozinho ? '🕗 Vai sair sozinho no horário da edição (aviso a seguir). Os botões abaixo mudam isso, se quiser.\n\n'
            : '📲 Publicar agora ou agendar? (Instagram e Facebook direto; YouTube e TikTok pelo Buffer, no mesmo horário)\n\n') +
          '✍️ LEGENDA DO INSTAGRAM E DO FACEBOOK (vai assim; YouTube e TikTok têm a versão de cada rede):\n' + require('./meta').legendaDaPauta(pauta),
        registros: [{ arquivo: 'videos', dados: { video_id: pauta.id, data: agora, status: 'aprovado', titulo: pauta.roteiro.titulo,
          duracao: pauta.video.duracao, edicao: pauta.edicao && pauta.edicao.nome } }] };
    }
    if (acao === 'vd') {
      pauta.status = 'descartada'; marca('vídeo descartado');
      return { salvar: true, botoes: 'nenhum', mensagem: '🗑 Vídeo de ' + pauta.id + ' descartado.',
        registros: [{ arquivo: 'videos', dados: { video_id: pauta.id, data: agora, status: 'descartado' } }] };
    }
    marca('refazer vídeo'); pauta.producao_pedida = agora;
    return { salvar: true, botoes: 'nenhum', produzir: true,
      mensagem: '🔁 Refazendo o vídeo de ' + pauta.id + ' (as fotos podem mudar). Chega em alguns minutos.\n' +
        'Dica: para trocar só uma foto, responda a mensagem do vídeo com "cena 2: termos em inglês" (ex.: "cena 2: hospital corridor").' };
  }

  if (acao === 'ap') {
    pauta.status = 'aprovada'; pauta.aprovada_em = agora; pauta.producao_pedida = agora; marca('aprovada');
    const alertas = (pauta.alertas || []).length;
    return { salvar: true, botoes: 'nenhum', produzir: true,
      mensagem: '✅ ' + pauta.id + ' aprovada às ' + hora + (alertas ? ' (tinha ' + alertas + ' alerta' + (alertas > 1 ? 's' : '') + ')' : '') +
        '. Começando a produção do vídeo — chega em alguns minutos.',
      registros: registrosNoticias(pauta, agora, 'aprovada') };
  }
  if (acao === 'de') {
    pauta.status = 'descartada'; marca('descartada');
    return { salvar: true, botoes: 'nenhum', mensagem: '🗑 ' + pauta.id + ' descartado às ' + hora + '.',
      registros: registrosNoticias(pauta, agora, 'descartada') };
  }
  if (acao === 'aj') return { botoes: 'submenu', aviso: 'escolha o ajuste' };
  if (acao === 'vo') return { botoes: fechada(pauta) ? 'nenhum' : 'principal', aviso: 'ok' };
  if (acao === 'gc') return { reescrever: 'Troque SÓ a abertura (gancho_fala e gancho_tela) por uma mais forte e direta, de até 10 palavras, com a notícia mais importante. Mantenha o resto igual.', aviso: 'gerando nova abertura…' };
  if (acao === 'en') return { reescrever: 'Deixe as falas uns 20% mais curtas, sem tirar nenhuma notícia e sem perder o fato central de cada uma.', aviso: 'encurtando…' };
  if (acao === 'li') return { aviso: 'Responda a mensagem do giro com o que quer mudar',
    mensagem: '💬 Para um ajuste livre em ' + pauta.id + ': toque e segure a mensagem do giro, escolha "Responder" e escreva o que quer mudar ' +
      '(ex.: "comece pela notícia 3" ou "explique melhor o que muda no bolso"). Os fatos e as fontes não mudam: só o texto.' };
  return { aviso: 'botão desconhecido' };
}

// Registro de cada notícia do giro em dados/temas.jsonl (memória de assuntos) e, quando aprovada, em dados/noticias.jsonl
function registrosNoticias(pauta, agora, status) {
  const lista = [];
  for (const n of pauta.noticias || []) {
    lista.push({ arquivo: 'temas', dados: { data: agora, id: pauta.id, manchete: n.manchete, assunto: n.assunto, editoria: n.editoria,
      status: status === 'aprovada' ? 'no_giro' : 'giro_descartado' } });
    if (status === 'aprovada') lista.push({ arquivo: 'noticias', dados: { id: pauta.id, aprovado_em: agora, edicao: pauta.edicao && pauta.edicao.nome,
      n: n.n, editoria: n.editoria, fato: n.checagem.fato_central, ressalvas: n.checagem.ressalvas || '',
      fontes: r.fontesUsadas(n.checagem, n.fontes).map(f => ({ veiculo: r.nomeVeiculo(f.dominio), url: f.url, titulo: f.titulo })) } });
  }
  return lista;
}

// "cena 2: hospital corridor" → troca os termos de busca da foto daquela cena (1 = primeira notícia).
// "abertura: ..." troca a foto da notícia 1 (a abertura usa a mesma). Devolve o aviso, ou null se não for pedido de foto.
function trocarImagem(pauta, texto) {
  const m = String(texto || '').match(/^\s*(gancho|abertura|cena\s*(\d+))\s*[:\-–]\s*(.+)$/is);
  if (!m) return null;
  const desc = m[3].trim().slice(0, 200);
  const cenas = pauta.roteiro.cenas || [];
  const i = m[2] ? Number(m[2]) - 1 : 0;
  if (!(i >= 0 && i < cenas.length)) return 'O giro tem ' + cenas.length + ' cenas; não achei a cena ' + m[2] + '.';
  cenas[i].imagem_prompt = desc;
  cenas[i].imagens = [desc];   // a lista de fotos da cena passa a ser só esta
  cenas[i].imagem_ia = desc;   // e a imagem gerada por IA segue a mesma descrição
  return 'Foto da cena ' + (i + 1) + ' trocada' + (i === 0 ? ' (vale também para a abertura)' : '') + '.';
}

// Resumo da fila (comando /fila e mensagem depois de aprovar)
function resumoFila(pautas) {
  const conta = s => pautas.filter(p => p.status === s).length;
  return '📦 Fila: ' + conta('aguardando') + ' giro(s) esperando sua decisão · ' + conta('aprovada') + ' em produção · ' +
    conta('com_video') + ' vídeo(s) esperando aprovação · ' + pautas.filter(p => p.agendado).length + ' agendado(s).';
}

const AJUDA = ['🤖 Comandos do Robô E Você?',
  '/pauta <assunto> — o robô faz um debate com esse tema AGORA, com as regras de sempre (ex.: /pauta fim da escala 6x1). ' +
    'Entra na edição das 19h de amanhã (ou na próxima livre); o debate de hoje continua.',
  '/fila — como estão os giros (esperando, em produção, agendados)',
  '/ajuda — esta lista',
  '',
  'Para ajustar o texto de um giro com suas palavras: responda a mensagem do giro.',
  'Para trocar uma foto: responda a mensagem do VÍDEO com "cena 2: termos em inglês".',
  'O debate do dia chega por volta das 16h37 (publica às 19h).'].join('\n');

// ------------------------------------------------------------------ Telegram
async function botoesNaMensagem(msgId, botoes) {
  if (!msgId) return;
  try { await c.chamarTelegram('editMessageReplyMarkup', { chat_id: c.segredo('TELEGRAM_CHAT_ID'), message_id: msgId, reply_markup: botoes }); }
  catch (e) { if (!/not modified/i.test(e.message)) c.log('não consegui trocar os botões:', e.message); }
}
async function responderClique(cbId, texto) {
  // clique antigo (mais de algumas horas) não aceita resposta: tudo bem, a mensagem nova avisa
  try { await c.chamarTelegram('answerCallbackQuery', { callback_query_id: cbId, text: String(texto || '').slice(0, 190) }); } catch (e) { /* ignora */ }
}

// Reescreve o roteiro (nova abertura, mais curto ou instrução livre) e manda a versão nova
async function reescrever(cfg, pauta, instrucao) {
  const { refazerRoteiro, formatarPauta } = require('./pautas');
  await refazerRoteiro(cfg, pauta, instrucao);
  await botoesNaMensagem(pauta.telegram_msg, SEM_BOTOES);   // a versão antiga perde os botões
  const ids = await c.telegram('✏️ VERSÃO ' + pauta.versao + '\n' + formatarPauta(pauta), BOTOES(pauta.id));
  pauta.mensagens = (pauta.mensagens || []).concat(pauta.telegram_msg ? [pauta.telegram_msg] : [], ids);
  pauta.telegram_msg = ids[ids.length - 1];
  salvarPauta(pauta);
}

// ------------------------------------------------------------------ publicar (Instagram + Facebook)
// Baixa o MP4 guardado (artefato do GitHub, ou a cópia do Telegram) e publica nas duas redes.
// Uma falha no Facebook nunca desfaz o Instagram; cada rede que deu certo fica gravada na pauta e não repete.
async function publicarPauta(pauta, agendada) {
  if (await nuvemPublicando(pauta)) {
    c.log(pauta.id + ': a Cloudflare está publicando agora; ela chama o robô quando terminar');
    if (!agendada) await c.telegram('☁️ ' + pauta.id + ' já está sendo publicada agora. O aviso com os links chega em alguns minutos.');
    return;
  }
  const meta = require('./meta');
  const { buscarVideo } = require('./guardado');
  pauta.redes = pauta.redes || {};
  const erros = [];
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'publicar-'));
  try {
    // tudo já saiu pela Cloudflare: nem baixa o vídeo
    const arquivo = publicadaTudo(pauta) ? null : (await buscarVideo(pauta, path.join(pasta, pauta.id + '.mp4'))).arquivo;
    const legenda = meta.legendaDaPauta(pauta);
    for (const [rede, publicar] of [['instagram', meta.publicarInstagram], ['facebook', meta.publicarFacebook]]) {
      if (pauta.redes[rede]) continue;
      try {
        pauta.redes[rede] = await publicar(arquivo, legenda);
        (pauta.historico = pauta.historico || []).push({ ts: new Date().toISOString(), acao: 'publicado no ' + rede });
        salvarPauta(pauta);
        c.acrescentarJsonl(c.ARQ.videos, { video_id: pauta.id, data: new Date().toISOString(), status: 'publicado', rede,
          url: pauta.redes[rede].permalink || '', agendada: !!agendada, titulo: pauta.roteiro.titulo });
      } catch (e) { erros.push(rede + ': ' + e.message.slice(0, 300)); }
    }
  } catch (e) { erros.push('vídeo: ' + e.message.slice(0, 300)); }
  finally { fs.rmSync(pasta, { recursive: true, force: true }); }

  const links = ['instagram', 'facebook'].filter(x => pauta.redes[x]).map(x => (x === 'instagram' ? '📸 ' : '📘 ') + (pauta.redes[x].permalink || 'publicado'));
  if (!erros.length) {
    delete pauta.agendado; delete pauta.falhas_publicacao;
    salvarPauta(pauta);
    await c.telegram('🚀 ' + pauta.id + ' no ar' + (agendada ? ' (agendada)' : '') + '!\n' + links.join('\n'));
    return;
  }
  // deu erro: agendada tenta de novo em 20 min (até 3 vezes); "publicar agora" devolve os botões
  const falhas = (pauta.falhas_publicacao || 0) + 1;
  const desiste = !agendada || falhas >= 3;
  if (agendada && !desiste) pauta.agendado = new Date(Date.now() + 20 * 60000).toISOString();
  else delete pauta.agendado;
  pauta.falhas_publicacao = desiste ? 0 : falhas;
  salvarPauta(pauta);
  // o motivo vai também para o log do Actions (02/12/2026: o G261201-1 falhou 3 vezes e o log não dizia por quê)
  c.log('⚠️ ' + pauta.id + ': publicação não completou (tentativa ' + falhas + '): ' + erros.join(' | '));
  if (agendada) await avisarAgenda(pauta.id, pauta.agendado || null);
  // o motivo da falha fica também no histórico do giro
  (pauta.historico = pauta.historico || []).push({ ts: new Date().toISOString(), acao: 'publicação falhou: ' + erros.join(' | ').slice(0, 200) });
  salvarPauta(pauta);
  await c.telegram('⚠️ ' + pauta.id + ': a publicação não completou.\n' + erros.join('\n') + (links.length ? '\nJá no ar: ' + links.join(' · ') : '') +
    (agendada && !desiste ? '\n\n🔁 Tento de novo em 20 minutos (tentativa ' + falhas + ' de 3).' : '\n\nA pauta continua pronta: toque em 📤 para tentar de novo.'),
  PRONTA(pauta.id));
}

// Pacote do Buffer: texto + MP4 original (documento, sem recompressão) + botão "✅ Agendado no Buffer".
// Se já está no Buffer e o horário mudou, só avisa para ajustar lá.
async function pacoteBuffer(pauta, quandoIso) {
  // agendada: além do Buffer, deixa o Instagram e o Facebook prontos na Cloudflare (depois do Buffer, para usar o mesmo arquivo)
  try { await enviarAoBuffer(pauta, quandoIso); } finally { if (quandoIso) await guardarNaNuvem(pauta); }
}
async function enviarAoBuffer(pauta, quandoIso) {
  const cfg = c.lerConfig();
  const b = require('./buffer');
  let auto = process.env.BUFFER_API_KEY ? b.redesAutomaticas(cfg) : [];
  if (cfg.youtube_direto && !youtubeDireto(cfg)) c.log('YouTube direto ligado, mas faltam os 3 segredos (docs/youtube-automatico.md): o YouTube vai pelo Buffer');
  if (youtubeDireto(cfg) && await marcarYoutube(pauta, quandoIso, b.apagarPost)) { salvarPauta(pauta); auto = auto.filter(a => a.servico !== 'youtube'); }
  const manuais = (cfg.buffer_manual || []).filter(r => !auto.some(a => a.servico === r));
  if (auto.length) {
    try {
      // 26/12/2026: uma rede recusada (o Buffer só aceita 1 vídeo por dia no YouTube) não derruba mais a outra
      const recusadas = await bufferAutomatico(pauta, quandoIso, auto);
      if (recusadas.length) {
        await c.telegram('⚠️ ' + pauta.id + ': o Buffer recusou ' + recusadas.map(x => x.servico + ' (' + x.motivo.slice(0, 200) + ')').join(' e ') + '. Segue o pacote para subir à mão.');
        recusadas.forEach(x => manuais.includes(x.servico) || manuais.push(x.servico));
      }
    } catch (e) {
      // o automático falhou: não deixa o vídeo sem TikTok — manda o pacote manual dessas redes
      await c.telegram('⚠️ ' + pauta.id + ': não consegui agendar sozinho no Buffer (' + e.message.slice(0, 200) + '). Segue o pacote para agendar à mão.');
      auto.forEach(a => manuais.includes(a.servico) || manuais.push(a.servico));
    }
  }
  if (manuais.length) await pacoteManual(pauta, quandoIso, manuais);
}

// Agenda sozinho pelo Buffer (API): guarda o vídeo na Cloudflare (link público) e cria um post por rede.
// Horário mudou: apaga o post antigo no Buffer e cria outro. quandoIso = null → publica agora.
// Devolve as redes que o Buffer recusou: [{ servico, motivo }].
async function bufferAutomatico(pauta, quandoIso, auto, m = {}) {
  const b = m.buffer || require('./buffer'), recusadas = [];
  pauta.buffer_auto = pauta.buffer_auto || {};
  const pendentes = [];
  for (const a of auto) {
    const atual = pauta.buffer_auto[a.servico];
    if (atual && quandoIso && atual.quando === quandoIso && !atual.trocar) continue;   // já está agendado nesse horário (trocar = vídeo refeito)
    // já foi como "publicar agora" (quando = null): já saiu, nunca refaz. Sem isto, um novo 📤 (para tentar de novo
    // só o Instagram) apagava e recriava o post, duplicando no TikTok e no YouTube (achado em 25/11/2026)
    if (atual && atual.quando === null) continue;
    if (atual && atual.id) { try { await b.apagarPost(atual.id); } catch (e) { c.log('não apaguei o post antigo ' + atual.id + ': ' + e.message); } }
    delete pauta.buffer_auto[a.servico];
    pendentes.push(a);
  }
  if (!pendentes.length) return recusadas;
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'buffer-'));
  try {
    const buscarVideo = m.buscarVideo || require('./guardado').buscarVideo;
    const arq = (await buscarVideo(pauta, path.join(pasta, pauta.id + '.mp4'))).arquivo;
    const url = await b.linkPublico(arq, pauta.id + '-v' + ((pauta.video && pauta.video.versao) || 1) + '.mp4');
    const lista = await b.canais();
    const feitos = [];
    // confere as contas ANTES de criar qualquer post (07/12): antes, um nome errado no config.yml parava no meio,
    // com o YouTube já criado e a pauta sem salvar, e a tentativa seguinte duplicava o post.
    // Agora a conta que não está no Buffer fica de fora (com aviso no fim) e as outras seguem.
    const faltam = pendentes.filter(a => !lista.some(x => b.mesmaConta(x, a.servico, a.nome)));
    // try/finally: se uma rede der erro no meio, o que já foi criado fica salvo na pauta (sem duplicar depois)
    try {
    for (const a of pendentes.filter(a => !faltam.includes(a))) {
      const ch = lista.find(x => b.mesmaConta(x, a.servico, a.nome));
      let post;
      try { post = await b.criarPost(Object.assign({ canalId: ch.id, servico: a.servico, texto: r.legendaRede(pauta, a.servico),
        titulo: pauta.roteiro.titulo, videoUrl: url, quando: quandoIso },
        // 05/12/2026: história no YouTube vai como Entretenimento (24), não Notícias (25)
        pauta.tipo === 'historia' ? { categoria: require('./historias').cfgHist(c.lerConfig()).youtube_categoria } : {}));
      } catch (e) { c.log('Buffer recusou ' + a.servico + ' de ' + pauta.id + ': ' + e.message); recusadas.push({ servico: a.servico, motivo: e.message }); continue; }
      pauta.buffer_auto[a.servico] = { id: post.id, quando: quandoIso, conta: a.nome, criado_em: new Date().toISOString() };
      (pauta.historico = pauta.historico || []).push({ ts: new Date().toISOString(), acao: a.servico + ' agendado pelo Buffer' });
      c.acrescentarJsonl(c.ARQ.videos, { video_id: pauta.id, data: new Date().toISOString(), status: quandoIso ? 'agendado' : 'publicando',
        via: 'buffer_api', rede: a.servico, publica_em: quandoIso, titulo: pauta.roteiro.titulo });
      feitos.push(a.servico);
    }
    } finally { (m.salvar || salvarPauta)(pauta); }
    const redes = feitos.map(r => r === 'tiktok' ? 'TikTok' : r === 'youtube' ? 'YouTube' : r).join(' e ');
    if (feitos.length) await (m.avisar || c.telegram)('📲 ' + pauta.id + ': ' + redes + (quandoIso ? ' agendado pelo Buffer para ' + ag.diaHoraBR(quandoIso) : ' publicando agora pelo Buffer') +
      ', com a marcação de conteúdo feito com IA.');
    if (faltam.length) await c.telegram('⚠️ ' + pauta.id + ': não achei no Buffer ' + faltam.map(a => a.servico + ' "' + a.nome + '"').join(', ') +
      '. Essa rede ficou de fora. Confira buffer_auto no config.yml e rode o Teste do Buffer.');
    return recusadas;
  } finally { fs.rmSync(pasta, { recursive: true, force: true }); }
}

// ------------------------------------------------------------------ YouTube direto (26/12/2026)
// O Buffer grátis passou a aceitar só 1 vídeo por dia no YouTube. Com config.yml → youtube_direto e os 3 segredos
// (docs/youtube-automatico.md), o vídeo curto sobe pela API oficial, como o vídeo longo de domingo.
// O Google não aceita mais agendar por aqui (vídeo de app não auditado não pode ficar privado até a hora), então a pauta
// ganha a marca "youtube_pendente" com o horário, e a rodada dos cliques que passa depois dele envia.
const youtubeDireto = cfg => !!cfg.youtube_direto && require('./youtube_envio').configurado();
// → true: o YouTube desta pauta não vai pelo Buffer · false: já está no Buffer nesse horário (deixa lá)
async function marcarYoutube(pauta, quandoIso, apagar) {
  const y = (pauta.buffer_auto || {}).youtube;
  if (y && (y.quando === null || (quandoIso && y.quando === quandoIso))) return false;
  // só troca o Buffer pelo envio direto se o post antigo saiu mesmo de lá: na dúvida, o YouTube fica com o Buffer (não duplica)
  if (y) { try { await apagar(y.id); } catch (e) { c.log('não apaguei o post antigo do YouTube (' + e.message + '): segue no Buffer'); return false; } delete pauta.buffer_auto.youtube; }
  if (!(pauta.redes || {}).youtube) pauta.youtube_pendente = { quando: quandoIso || new Date().toISOString() };
  return true;
}
// Erros da API que não passam tentando de novo: token revogado, canal errado, cota ou limite de envios do dia
const semJeitoNaApi = msg => /invalid_grant|unauthorized|canal|quota|limit|forbidden|\b40[13]\b/i.test(String(msg || ''));
const TENTATIVAS_API = 3;
// Reserva: o YouTube desta pauta vai pelo Buffer, publicando agora. → { ok, motivo }
async function youtubePeloBuffer(p, cfg, m = {}) {
  if (!process.env.BUFFER_API_KEY && !m.buffer) return { ok: false, motivo: 'sem a chave do Buffer' };
  const auto = require('./buffer').redesAutomaticas(cfg).filter(a => a.servico === 'youtube');
  if (!auto.length) return { ok: false, motivo: 'o YouTube não está em buffer_auto no config.yml' };
  try {
    const recusadas = await bufferAutomatico(p, null, auto, m);
    if (recusadas.length) return { ok: false, motivo: recusadas[0].motivo.slice(0, 200) };
    return (p.buffer_auto || {}).youtube ? { ok: true } : { ok: false, motivo: 'a conta do YouTube não apareceu no Buffer' };
  } catch (e) { return { ok: false, motivo: e.message.slice(0, 200) }; }
}
// m = peças trocáveis no teste; no robô, as de verdade
async function enviarYoutube(cfg, agora = new Date(), m = {}) {
  const yt = require('./youtube_envio'), salvar = m.salvar || salvarPauta, avisar = m.avisar || (t => c.telegram(t));
  for (const p of m.pautas || todasPautas()) {
    const pend = p.youtube_pendente;
    if (!pend || !p.video || !PODE_PUBLICAR.includes(p.status) || Date.parse(pend.quando) > agora.getTime() + 60000) continue;
    if (vencida(p, agora)) {
      delete p.youtube_pendente; salvar(p);
      await avisar('⚠️ Não entrou no YouTube: ' + p.id + ' passou da validade.' + (pend.erro ? '\nMotivo: ' + pend.erro : ''));
      continue;
    }
    const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'youtube-'));
    try {
      const arquivo = (await (m.buscarVideo || require('./guardado').buscarVideo)(p, path.join(pasta, p.id + '.mp4'))).arquivo;
      const v = await (m.publicar || yt.publicar)({ arquivo, titulo: p.roteiro.titulo, descricao: r.legendaRede(p, 'youtube'),
        categoria: p.tipo === 'historia' ? require('./historias').cfgHist(cfg).youtube_categoria : cfg.youtube_categoria,
        tags: p.roteiro.hashtags, canalEsperado: (cfg.semana || {}).canal || 'e voce' });
      const ts = agora.toISOString();
      (p.redes = p.redes || {}).youtube = { id: v.id, permalink: v.url, quando: ts, via: 'youtube' };
      delete p.youtube_pendente;
      (p.historico = p.historico || []).push({ ts, acao: 'publicado no youtube' });
      salvar(p);
      (m.registrar || (d => c.acrescentarJsonl(c.ARQ.videos, d)))({ video_id: p.id, data: ts, status: 'publicado', rede: 'youtube', url: v.url, via: 'youtube_api', titulo: p.roteiro.titulo });
      c.log('▶️ ' + p.id + ' no YouTube: ' + v.url);
    } catch (e) {
      // 28/12/2026: a API é o 1º caminho e o Buffer é a reserva. Erro que não se resolve sozinho (autorização, canal
      // errado, cota ou limite do dia) passa na hora para o Buffer; outro erro tenta de novo e, na 3ª falha, também passa.
      pend.falhas = (pend.falhas || 0) + 1; pend.erro = e.message.slice(0, 300);
      c.log('⚠️ YouTube de ' + p.id + ' falhou (' + pend.falhas + 'ª vez): ' + e.message);
      if (semJeitoNaApi(e.message) || pend.falhas >= TENTATIVAS_API) {
        delete p.youtube_pendente; salvar(p);
        const res = await (m.reservaBuffer || youtubePeloBuffer)(p, cfg, m);
        await avisar('⚠️ ' + p.id + ' — ' + p.roteiro.titulo + ': a API do YouTube recusou (' + pend.erro + ').\n' +
          (res.ok ? '📲 Mandei pelo Buffer, publicando agora.' : 'O Buffer também não deu (' + res.motivo + '): segue o pacote para subir à mão.'));
        if (!res.ok) await (m.pacoteManual || pacoteManual)(p, null, ['youtube']);
      } else {
        salvar(p);
        if (pend.falhas === 1) await avisar('⚠️ Não entrou no YouTube: ' + p.id + ' — ' + p.roteiro.titulo + '\nMotivo: ' + pend.erro +
          '\nTento de novo sozinho nas próximas rodadas; se não der, vai pelo Buffer.');
      }
    } finally { fs.rmSync(pasta, { recursive: true, force: true }); }
  }
}

// Cancelou o agendamento: apaga os posts automáticos no Buffer
async function cancelarBufferAuto(pauta) {
  const b = require('./buffer');
  const redes = Object.keys(pauta.buffer_auto || {});
  for (const r of redes) {
    try { await b.apagarPost(pauta.buffer_auto[r].id); delete pauta.buffer_auto[r]; }
    catch (e) { await c.telegram('⚠️ Não consegui cancelar o ' + r + ' de ' + pauta.id + ' no Buffer (' + e.message.slice(0, 120) + '). Apague à mão no Buffer.'); }
  }
  if (redes.length) { salvarPauta(pauta); await c.telegram('✖️ ' + pauta.id + ': cancelado também no Buffer (' + redes.join(', ') + ').'); }
}

// Pacote manual: texto + MP4 original (documento, sem recompressão) + botão "✅ Agendado no Buffer".
// Se já está no Buffer e o horário mudou, só avisa para ajustar lá.
async function pacoteManual(pauta, quandoIso, redes) {
  if (pauta.buffer) {
    if (quandoIso && quandoIso !== pauta.buffer.publica_em)
      await c.telegram('📲 ' + pauta.id + ' já está no Buffer para ' + ag.diaHoraBR(pauta.buffer.publica_em) + '. Mude lá para ' + ag.diaHoraBR(quandoIso) + ', para as redes saírem juntas.');
    return;
  }
  await c.telegram(textoBuffer(pauta, quandoIso, redes));
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'buffer-'));
  try {
    const { buscarVideo } = require('./guardado');
    const arq = (await buscarVideo(pauta, path.join(pasta, pauta.id + '.mp4'))).arquivo;
    await c.telegramArquivo('sendDocument', { caption: '🎬 ' + pauta.id + ' — vídeo original para o Buffer', reply_markup: BUFFER(pauta.id) }, { document: arq });
  } catch (e) {
    await c.telegram('⚠️ Não consegui mandar o arquivo de ' + pauta.id + ' (' + e.message.slice(0, 150) + '). Use o vídeo da mensagem de aprovação e depois toque aqui:', BUFFER(pauta.id));
  } finally { fs.rmSync(pasta, { recursive: true, force: true }); }
}

// agendadas cujo horário chegou (roda em toda rodada; o despertador do Worker chama na hora certa)
async function agendadasVencidas() {
  const agora = Date.now();
  for (const p of todasPautas()) {
    // giro agendado que passou da validade (ex.: a publicação falhou 3 vezes): não sai mais, e avisa
    if (p.agendado && Date.parse(p.agendado) <= agora + 60000 && vencida(p)) {
      delete p.agendado; salvarPauta(p);
      await c.telegram('⌛ ' + p.id + ' passou da validade (' + ag.diaHoraBR(p.vence_em) + ') e não foi publicado: notícia velha.');
      continue;
    }
    if (p.agendado && Date.parse(p.agendado) <= agora + 60000 && !motivoNaoPublica(p)) {
      c.log('agendamento vencido: ' + p.id + ' (' + p.agendado + ') — publicando');
      try { await publicarPauta(p, true); } catch (e) { await c.avisarErro('publicar ' + p.id, e); process.exitCode = 1; }
    }
  }
}

// ------------------------------------------------------------------ agente revisor: agendar sozinho
// Vídeo aprovado pelo revisor (producao.js marca "revisor_agendar"): agenda no 📅 horário da edição, como o Igor fazia.
// Se esse horário passa da validade do giro (ex.: a produção atrasou e a edição já foi), publica na hora.
// Puro, testável: { agendar: iso } | { publicarAgora: true } | { vencida: true } | null (nada a fazer)
function planoDoRevisor(pauta, cfg, ocupadosLista, agora = new Date()) {
  if (pauta.reserva) return null;   // estoque: só sai quando um horário fica vazio (robo/reserva.js)
  if (!pauta.revisor_agendar || pauta.status !== 'video_aprovado' || pauta.agendado || publicadaTudo(pauta)) return null;
  if (vencida(pauta, agora)) return { vencida: true };
  const iso = horarioDaEdicao(pauta, cfg, ocupadosLista, agora);
  if (iso && !vencida(pauta, iso)) return { agendar: iso };
  return { publicarAgora: true };
}
async function agendarPeloRevisor(cfg) {
  const todas = todasPautas();
  for (const p of todas) {
    if (p.status === 'video_aprovado' && rsv.viraReserva(p, todas, cfg)) { salvarPauta(p); c.log(p.id + ' chegou depois da reserva: guardada no estoque'); continue; }
    const plano = planoDoRevisor(p, cfg, ocupados(todas, p.id));
    if (!plano) continue;
    delete p.revisor_agendar;   // tira a marca antes: nunca agenda duas vezes
    try {
      if (plano.vencida) {
        salvarPauta(p);
        await c.telegram('⌛ ' + p.id + ': o revisor aprovou o vídeo, mas o giro já venceu (' + ag.diaHoraBR(p.vence_em) + '). Não sai.');
        continue;
      }
      if (plano.agendar) {
        const res = agendar(p, plano.agendar, new Date().toISOString());
        salvarPauta(p);
        await avisarAgenda(p.id, p.agendado);
        await c.telegram('🤖 ' + res.mensagem, PRONTA(p.id));
        await pacoteBuffer(p, p.agendado);
      } else {
        salvarPauta(p);
        await c.telegram('🤖 ' + p.id + ': o horário da edição já passou e o giro ainda vale até ' + ag.diaHoraBR(p.vence_em) + '. Publicando agora.');
        await publicarPauta(p, false);
        await pacoteBuffer(p, null);
      }
    } catch (e) { await c.avisarErro('revisor — agendar ' + p.id, e); process.exitCode = 1; }
  }
}

// ------------------------------------------------------------------ estoque de reserva (21/12/2026, robo/reserva.js)
// Horário de hoje passou e nada saiu nem está agendado? Coloca a reserva mais antiga para sair agora.
// m = peças trocáveis no teste; no robô, as de verdade.
async function cobrirHorarios(cfg, agora = new Date(), m = {}) {
  const salvar = m.salvar || salvarPauta, avisar = m.avisar || (t => c.telegram(t)), buffer = m.buffer || pacoteBuffer;
  const marcar = m.marcar || avisarAgenda, pautas = m.pautas || todasPautas();
  for (const { slot, pauta } of rsv.plano(cfg, pautas, agora)) {
    if (!pauta) { c.log('⚠️ nada saiu no horário de ' + ag.diaHoraBR(slot) + ' e o estoque de reserva está vazio'); continue; }
    rsv.usar(pauta, slot, agora, cfg);
    salvar(pauta);
    await avisar('🧯 Nada saiu no horário de ' + ag.diaHoraBR(slot) + '. Publicando a reserva ' + pauta.id + ': ' + pauta.roteiro.titulo +
      '\nReservas que sobraram: ' + rsv.prontas(pautas, agora).length);
    try { await buffer(pauta, null); } catch (e) { await c.avisarErro('reserva — Buffer ' + pauta.id, e); }
  }
  for (const d of rsv.despertadores(cfg, agora)) await marcar(d.id, d.quando);   // a próxima conferência no minuto certo
}

// Registros que a pauta sob encomenda deixou para dados/ (memória de assuntos, notícias aprovadas): grava e apaga da pauta
function gravarPendentes(pautas = todasPautas()) {
  for (const p of pautas) {
    if (!p.dados_pendentes) continue;
    for (const reg of p.dados_pendentes) if (c.ARQ[reg.arquivo]) c.acrescentarJsonl(c.ARQ[reg.arquivo], reg.dados);
    delete p.dados_pendentes;
    salvarPauta(p);
  }
}

// a produção está rodando ou na fila do GitHub? (para não pedir de novo à toa)
async function producaoRodando() {
  const repo = process.env.GITHUB_REPOSITORY, token = process.env.GITHUB_TOKEN;
  if (!repo || !token) return false;
  try {
    const resp = await c.buscar('https://api.github.com/repos/' + repo + '/actions/workflows/producao.yml/runs?per_page=5',
      { headers: { authorization: 'Bearer ' + token, accept: 'application/vnd.github+json' } }, 30000);
    const j = await resp.json();
    return (j.workflow_runs || []).some(x => x.status !== 'completed');
  } catch (e) { return false; }
}

// "🕗 horário para S…": resposta escrita com o dia e a hora
function lerHorarioEscrito(m) {
  const alvo = m && m.reply_to_message;
  if (!alvo || !/🕗 horário para/.test(String(alvo.text || ''))) return null;
  const id = (String(alvo.text).match(/E\d{6}-\d+/) || [])[0];
  const texto = String(m.text || '').trim();
  return id && texto ? { id, texto: texto.slice(0, 80) } : null;
}
const pedirHorario = (id, erro) => c.telegram('🕗 horário para ' + id + '\n\n' + (erro ? '⚠️ ' + erro + '\n\n' : '') +
  'Responda ESTA mensagem com o dia e a hora. Exemplos: "19h", "amanhã 12h", "sex 18h30", "22/11 9h".',
{ force_reply: true, input_field_placeholder: 'quando publicar ' + id });

// ------------------------------------------------------------------ principal
async function principal() {
  const cfg = c.lerConfig();
  const meuChat = String(c.segredo('TELEGRAM_CHAT_ID'));
  // Lê TUDO o que ainda não foi confirmado e só confirma (apaga) DEPOIS de salvar no repositório (passo --confirmar).
  // Com a recepção da Cloudflare, a fila fica lá; sem ela, no próprio Telegram.
  // Antes o robô pedia "a partir do offset X": quando o Telegram recomeçou a numeração abaixo de X (20/11/2026,
  // como no Jararaca em 16/11), cada leitura apagava os cliques novos sem ler. Por isso: sem offset na leitura.
  const updates = WORKER ? (await worker('/fila')).result || []
    : await c.chamarTelegram('getUpdates', { timeout: 0, allowed_updates: ['callback_query', 'message'] }) || [];
  c.log(updates.length + ' novidade(s) ' + (WORKER ? 'na recepção da Cloudflare' : 'no Telegram'));
  if (!updates.length) await diagnosticoFilaVazia();
  let ultimo = -1;
  let produzir = false;   // a produção é chamada UMA vez no fim (várias chamadas seguidas o GitHub cancela)

  for (const u of updates) {
    ultimo = Math.max(ultimo, u.update_id);
    // anota até onde já leu (a confirmação de verdade só acontece depois de salvar no repositório)
    c.salvarJson(ARQ_CONFIRMAR, { ate: ultimo });
    c.salvarJson(c.ARQ.offset, { ultimo_lido: ultimo, atualizado: new Date().toISOString() });   // só registro
    try {
      // --- clique em botão
      if (u.callback_query) {
        const q = u.callback_query;
        if (String(q.from && q.from.id) !== meuChat && String(q.message && q.message.chat.id) !== meuChat) continue;  // só você manda no robô
        const cb = lerCallback(q.data);
        if (!cb) { await responderClique(q.id, 'botão antigo ou inválido'); continue; }
        const pauta = lerPauta(cb.id);
        const todas = todasPautas();
        const res = aplicarAcao(pauta, cb.acao, c.horaBR(), new Date().toISOString(), { cfg, ocupados: ocupados(todas, cb.id) });
        await responderClique(q.id, res.aviso || 'ok');
        // com a recepção, o balãozinho já foi o "⏳ recebido": um aviso sem mais nada vira mensagem
        if (WORKER && res.aviso && !res.botoes && !res.mensagem && !res.publicar && !res.pedirHorario && !res.reescrever)
          await c.telegram('ℹ️ ' + cb.id + ': ' + res.aviso);
        if (res.salvar) salvarPauta(pauta);
        for (const reg of res.registros || []) c.acrescentarJsonl(c.ARQ[reg.arquivo], reg.dados);
        if ('agenda' in res) await avisarAgenda(cb.id, res.agenda);
        if ('agenda' in res && res.agenda === null && pauta && pauta.buffer_auto) await cancelarBufferAuto(pauta);
        const alvo = q.message && q.message.message_id;
        const livre = pauta && horarioDaEdicao(pauta, cfg, ocupados(todas, cb.id));
        const teclado = tipo => tipo === 'principal' ? BOTOES(cb.id) : tipo === 'submenu' ? SUBMENU(cb.id) : tipo === 'pronta' ? PRONTA(cb.id)
          : tipo === 'agenda' ? AGENDA(cb.id, livre && ag.diaHoraBR(livre) + ' (edição)', ag.edicoes(cfg)) : SEM_BOTOES;
        if (res.botoes) await botoesNaMensagem(alvo, teclado(res.botoes));
        if (res.mensagem) await c.telegram(res.mensagem + (cb.acao === 'ap' ? '\n' + resumoFila(todasPautas()) : ''),
          res.botoesMensagem ? teclado(res.botoesMensagem) : undefined);
        if (res.produzir) produzir = true;
        if (res.pedirHorario) await pedirHorario(cb.id);
        if (res.publicar) await publicarPauta(pauta, false);
        if ((res.agenda || res.publicar) && pauta) await pacoteBuffer(pauta, res.agenda || null);
        if (res.reescrever) await reescrever(cfg, pauta, res.reescrever);
        continue;
      }
      // --- mensagem de texto
      const m = u.message;
      if (!m || String(m.chat && m.chat.id) !== meuChat || !m.text) continue;
      const hor = lerHorarioEscrito(m);
      const cmd = lerComando(m.text);
      if (hor) {
        const pauta = lerPauta(hor.id);
        const motivo = pauta ? motivoNaoPublica(pauta) : 'não achei a pauta';
        if (motivo) { await c.telegram('⚠️ ' + hor.id + ': ' + motivo + '.'); continue; }
        const h = ag.interpretarHorario(hor.texto);
        if (h.erro) { await pedirHorario(hor.id, '"' + hor.texto + '": ' + h.erro); continue; }
        const res = agendar(pauta, h.iso, new Date().toISOString());
        if (!res.salvar) { await pedirHorario(hor.id, res.aviso); continue; }
        salvarPauta(pauta);
        await avisarAgenda(pauta.id, pauta.agendado);
        await c.telegram(res.mensagem, PRONTA(pauta.id));
        await pacoteBuffer(pauta, pauta.agendado);
      } else if (cmd && cmd.comando === 'pauta') {
        // pauta sob encomenda: chama o workflow "Pauta sob encomenda", que faz UM giro com esse assunto agora
        const pedido = require('./encomenda').limparPedido(cmd.resto);
        if (!pedido) { await c.telegram('Escreva o assunto depois do comando. Ex.: /pauta fim da escala 6x1'); continue; }
        if (await c.dispararWorkflow('encomenda.yml', { pauta: pedido, origem: 'telegram' })) {
          await c.telegram('📝 Pauta recebida: "' + pedido.slice(0, 200) + '".\nO robô vai checar agora, com as regras de sempre (os dois lados, ' +
            '2 veículos ou fonte oficial) e o editor automático. O resultado chega aqui em uns 5 a 10 minutos; se não passar, ele explica o motivo.');
        } else {
          // não deu para chamar agora: o pedido fica escrito aqui para você mandar de novo ou rodar pelo GitHub
          await c.telegram('⚠️ Não consegui começar a pauta "' + pedido.slice(0, 200) + '" agora. Mande o /pauta de novo daqui a pouco, ' +
            'ou faça pelo GitHub: aba Actions → "Pauta sob encomenda" → "Run workflow".');
        }
      } else if (cmd && cmd.comando === 'fila') {
        await c.telegram(resumoFila(todasPautas()));
      } else if (m.reply_to_message) {
        const pauta = pautaDaMensagem(todasPautas(), m.reply_to_message.message_id);
        if (!pauta) await c.telegram('Não achei a pauta dessa mensagem. Responda a mensagem que tem os botões.');
        else if (fechada(pauta)) await c.telegram('A pauta ' + pauta.id + ' já está ' + pauta.status + '; não dá mais para ajustar.');
        else {
          const img = trocarImagem(pauta, m.text);
          if (img && /trocada/.test(img) && ['aprovada', 'com_video'].includes(pauta.status)) {
            pauta.producao_pedida = new Date().toISOString();
            (pauta.historico = pauta.historico || []).push({ ts: pauta.producao_pedida, acao: 'imagem trocada: ' + img });
            salvarPauta(pauta);
            await c.telegram('🖼️ ' + img + ' Refazendo o vídeo de ' + pauta.id + '.');
            produzir = true;
          } else if (img && /trocada/.test(img)) {
            // pauta ainda não aprovada: só guarda a imagem nova, sem gastar produção
            salvarPauta(pauta);
            await c.telegram('🖼️ ' + img + ' Ela vale quando você aprovar a pauta ' + pauta.id + '.');
          } else if (img) {
            await c.telegram('🖼️ ' + img);
          } else if (pauta.video) {
            await c.telegram('Para trocar uma foto, escreva assim: "cena 2: hospital corridor" (termos em inglês).\n' +
              'Para mudar o texto do roteiro, responda a mensagem do GIRO (não a do vídeo).');
          } else await reescrever(cfg, pauta, m.text.slice(0, 500));
        }
      } else {
        await c.telegram(AJUDA);
      }
    } catch (e) {
      // um erro numa novidade não trava as outras
      await c.avisarErro('cliques — novidade ' + u.update_id, e);
      process.exitCode = 1;
    }
  }

  // pauta sob encomenda: o encomenda.yml não grava em dados/ (roda fora do grupo "giro-dados"); quem grava é esta rodada
  gravarPendentes();

  // vídeos aprovados pelo agente revisor: agendar no horário da edição
  await agendarPeloRevisor(cfg);

  // horário que passou sem nada: entra a reserva (ela sai logo abaixo). Erro aqui não pode parar a publicação normal.
  try { await cobrirHorarios(cfg); } catch (e) { await c.avisarErro('estoque de reserva', e); process.exitCode = 1; }

  // publicações agendadas cujo horário chegou
  await agendadasVencidas();
  try { await enviarYoutube(cfg); } catch (e) { await c.avisarErro('envio ao YouTube', e); process.exitCode = 1; }

  // pede a produção dos vídeos (ela começa depois que esta leitura salvar tudo no repositório).
  // Rede de segurança: se há pauta esperando vídeo e nenhuma produção rodando (o GitHub cancelou), pede de novo.
  const fila = require('./producao').filaDeProducao(todasPautas());
  if (produzir || (fila.length && !(await producaoRodando()))) {
    if (!produzir) c.log('há ' + fila.length + ' pauta(s) esperando vídeo e nenhuma produção rodando: chamando');
    if (!(await c.dispararWorkflow('producao.yml', {})))
      await c.avisarErro('cliques — chamar a produção', 'não consegui começar a produção do vídeo. Abra a aba Actions, ' +
        'escolha "Produzir vídeo" e clique em "Run workflow" (ele pega todas as pautas aprovadas sem vídeo).');
  }
}

// fila vazia: confere com o Telegram se há cliques parados que a leitura não pegou (e avisa, em vez de calar)
async function diagnosticoFilaVazia() {
  let info = {};
  try { info = await c.chamarTelegram('getWebhookInfo', {}) || {}; } catch (e) { return; }
  let problema = '';
  if (WORKER && !info.url) problema = 'o webhook do Telegram está desligado: os cliques ficam presos. Rode "Instalar a recepção (Cloudflare)" de novo.';
  else if (WORKER && info.url.indexOf(WORKER) !== 0) problema = 'o webhook do Telegram aponta para ' + info.url + ', não para a recepção do E Você?.';
  else if (!WORKER && info.url) problema = 'há um webhook ligado neste bot (' + info.url + '): os cliques vão para lá, não para o robô.';
  else if (!WORKER && info.pending_update_count > 0) problema = 'o Telegram diz ter ' + info.pending_update_count + ' clique(s) parado(s), mas a leitura voltou vazia.';
  c.log('webhook: ' + (info.url || 'nenhum') + ' · pendentes no Telegram: ' + (info.pending_update_count || 0));
  if (problema) { await c.avisarErro('cliques — leitura do Telegram', problema); process.exitCode = 1; }
}

// Passo final do workflow (node robo/cliques.js --confirmar), só DEPOIS de salvar no repositório:
// apaga da fila (Cloudflare ou Telegram) os cliques já processados. Se o salvamento falhou, eles voltam na próxima rodada.
async function confirmar() {
  const { ate } = c.lerJson(ARQ_CONFIRMAR, {}) || {};
  if (!Number.isFinite(ate) || ate < 0) { c.log('nada a confirmar'); return; }
  if (WORKER) await worker('/fila/confirmar', { ate });
  else await c.chamarTelegram('getUpdates', { offset: ate + 1, limit: 1, timeout: 0, allowed_updates: ['callback_query', 'message'] });
  fs.unlinkSync(ARQ_CONFIRMAR);
  c.log('cliques confirmados até ' + ate);
}

if (require.main === module) {
  (process.argv.includes('--confirmar') ? confirmar() : principal())
    .catch(async e => { await c.avisarErro('cliques', e); process.exit(1); });
}
module.exports = { bufferAutomatico, marcarYoutube, enviarYoutube, youtubePeloBuffer, semJeitoNaApi, lerCallback, lerComando, aplicarAcao, trocarImagem, registrosNoticias, resumoFila, pautaDaMensagem, lerHorarioEscrito,
  motivoNaoPublica, vencida, horarioDaEdicao, textoBuffer, planoDoRevisor, cobrirHorarios, nuvemPublicando, gravarPendentes, principal, confirmar, BOTOES, SUBMENU, PRONTA, AGENDA, BUFFER };
