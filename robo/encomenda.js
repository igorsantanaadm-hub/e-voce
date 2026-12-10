// 📝 Robô E Você? — PAUTA SOB ENCOMENDA (03/12/2026; molde do Sabia Não?)
// Você manda o assunto (pelo /pauta no Telegram ou pelo botão "Run workflow" do GitHub) e o robô faz UM giro com ele,
// pelo MESMO caminho das pautas do dia: triagem (linha editorial) → pesquisa → checagem (2 veículos ou fonte oficial,
// os dois lados) → roteiro → travas + revisão → agente revisor (aprova, corrige, corta ou descarta) → produção → agenda.
// As regras não afrouxam: se o tema não serve ou não passa na checagem, o robô explica o motivo e não faz a pauta.
//
// Onde entra (decisão do Igor, 03/12/2026): o pedido SOMA, não troca o debate de hoje. Vai para a primeira edição (19h)
// livre a partir de AMANHÃ; a rodada normal daquele dia vê que já tem giro e não faz outro. 1 debate por edição.
//
// Roda em três tempos (workflow "Pauta sob encomenda"):
//   node robo/encomenda.js            → monta o giro, passa no revisor e grava em pautas/<id>.json
//   (o workflow salva no GitHub)
//   node robo/encomenda.js --enviar   → manda no Telegram (a pauta já está no repositório quando você clicar)
//   (o workflow salva o número da mensagem)
//   node robo/encomenda.js --produzir → aprovado pelo revisor: chama a produção do vídeo (ela já acha tudo salvo)
// Este workflow NÃO grava em dados/ (roda fora do grupo "giro-dados"): os registros ficam em pauta.dados_pendentes
// e o cliques.js grava na próxima rodada dele.
const path = require('path');
const c = require('./comum');
// Vigia de riscos (10/12/2026): a encomenda roda fora da fila "dados" e não salva a pasta dados/; por isso não
// grava dados/cotas.json (senão o arquivo ficaria alterado no meio do git pull). O gasto dela não entra na conta.
if (require.main === module) require('./cotas').CONFIG.ligado = false;   // só quando a encomenda é o programa (cliques e pautas também carregam este arquivo)
const r = require('./regras');
const s = require('./servicos');
const P = require('./prompts');
const ag = require('./agenda');
const pa = require('./pautas');

const LIMITE = 500;   // tamanho máximo do pedido (caracteres)

// Limpa o texto do pedido. Devolve '' se não sobrou nada.
function limparPedido(texto) {
  return String(texto || '').replace(/\s+/g, ' ').trim().slice(0, LIMITE);
}

// A IA só transforma o pedido numa manchete, no formato que a triagem recebe (ela não checa nada)
async function virarManchete(cfg, pedido) {
  const schema = { type: 'OBJECT', properties: { titulo: { type: 'STRING' }, assunto: { type: 'STRING' } }, required: ['titulo', 'assunto'] };
  const m = await s.gemini(cfg, P.ENCOMENDA, 'PEDIDO DO DONO DO CANAL: ' + pedido, schema, 0.3, 'Encomenda');
  const titulo = String(m.titulo || '').trim().slice(0, 200) || pedido.slice(0, 200);
  return { id: 1, titulo, assunto: String(m.assunto || '').trim().slice(0, 200) || titulo, veiculo: 'pedido do dono do canal (não é fonte)', link: '', data: Date.now() };
}

// Texto da mensagem do Telegram (puro, testável)
function textoEncomenda(p) {
  const rv = require('./revisor');
  const e = p.encomenda || {};
  const l = ['📝 PAUTA SOB ENCOMENDA — você pediu: "' + String(e.pedido || '').slice(0, 200) + '"'];
  if (e.repetido) l.push('ℹ️ Assunto parecido com um que já foi ao ar nos últimos dias.');
  l.push('');
  if (p.status === 'descartada') {
    l.push('🗑 ' + p.id + ' — ' + rv.textoDecisao(e.decisao || { acao: 'descartar', motivos: [] }, e.modo));
    l.push('Não vira vídeo. A edição de ' + ag.diaHoraBR(p.edicao.publicar_em) + ' fica para a rodada normal de pautas.');
    return l.join('\n');
  }
  l.push(pa.formatarPauta(p));
  if (e.decisao) l.push('', rv.textoDecisao(e.decisao, e.modo));
  if (p.status === 'aprovada') l.push('🎬 A produção do vídeo começa em seguida; o editor confere o vídeo e agenda para ' + ag.diaHoraBR(p.edicao.publicar_em) + '.');
  return l.join('\n');
}

const salvar = p => c.salvarJson(path.join(c.ARQ.pautas, p.id + '.json'), p);

// ------------------------------------------------------------------ 1º tempo: montar o giro
async function montar() {
  const cfg = c.lerConfig();
  const pedido = limparPedido(process.env.PAUTA);
  if (!pedido) { await c.telegram('⚠️ Pauta sob encomenda: o pedido veio vazio. Ex.: /pauta fim da escala 6x1'); return; }
  const recusar = motivo => c.telegram('📝 Pauta sob encomenda: "' + pedido.slice(0, 200) + '"\n❌ ' + motivo);
  const agora = new Date();
  const hoje = agora.toISOString();
  let passo = 'entender o pedido';
  try {
    c.log('pedido: ' + pedido);
    const manchete = await virarManchete(cfg, pedido);
    c.log('→ ' + manchete.titulo);

    // a mesma triagem da rodada: nota de debate e linha editorial (fora: crime individual, tragédia, ataque a grupo...)
    passo = 'triagem';
    const [x] = await pa.triagem(cfg, [manchete], []);
    if (!x) {
      await recusar('Não virou pauta: pela linha do canal, esse tema não rende um debate com dois lados e dados checáveis ' +
        '(nota abaixo de 5 na triagem, a mesma das pautas do dia).\nManchete testada: ' + manchete.titulo +
        '\n\nTente com um fato concreto e recente que divide opiniões (uma proposta, uma votação, uma decisão).');
      return;
    }

    passo = 'pesquisa';
    const fontes = await pa.pesquisarNoticia(cfg, x);
    if (!fontes.length) {
      await recusar('Não achei matérias sobre esse fato nos últimos dias. Tente escrever de outro jeito, com mais detalhe (nome da proposta, órgão, número).');
      return;
    }
    passo = 'checagem';
    const checagem = await pa.checar(cfg, x, fontes);
    if (checagem.veredito !== 'PASSA') {
      await recusar('Não passou na checagem, então não virou pauta.\nFato testado: ' + x.titulo + '\nMotivo: ' + checagem.motivo +
        (checagem.ressalvas ? '\nO que as matérias dizem: ' + checagem.ressalvas : '') +
        '\n\nSe quiser, mande de novo com o fato do jeito que as matérias sustentam.');
      return;
    }

    passo = 'roteiro';
    const edicao = pa.edicaoLivre(cfg, pa.lerPautas(), agora, true);   // sempre a partir de amanhã
    if (!edicao) throw new Error('não achei edição livre (confira config.yml → edicoes)');
    // escolherNoticias numera o tema (notícia 1), como na rodada
    const pauta = await pa.montarGiro(cfg, r.escolherNoticias([pa.noticiaAprovada(x, checagem, fontes)], 1), edicao, c.novoId(pa.proximoNumero(agora), agora), agora);
    // você pediu, então o robô não barra assunto repetido: só avisa
    pauta.encomenda = { pedido, origem: process.env.ORIGEM || 'github', pedida_em: hoje,
      repetido: pa.assuntosUsados(cfg).some(u => r.mesmoAssunto(x.assunto + ' ' + x.titulo, u)) };
    salvar(pauta);

    // o mesmo agente revisor das pautas do dia (ou os botões, com revisor desligado)
    passo = 'revisor';
    const { modo, decisao, registros: cortadas } = await pa.passarNoRevisor(cfg, pauta);
    Object.assign(pauta.encomenda, { modo, decisao });
    let registros = cortadas;
    if (modo === 'sozinho' && decisao && decisao.acao === 'descartar') pa.descartarPeloEditor(pauta);
    else {
      registros = pa.registrosDoGiro(pauta, hoje).concat(registros);
      if (modo === 'sozinho' && decisao && decisao.acao === 'aprovar') registros = registros.concat(pa.aprovarPeloRevisor(pauta));
    }
    pauta.dados_pendentes = registros;   // o cliques.js grava em dados/
    salvar(pauta);
    c.log('giro ' + pauta.id + ' (' + pauta.status + ', edição ' + edicao.publicar_em + ') gravado; vai para o Telegram depois de salvar no GitHub');
  } catch (e) {
    await c.avisarErro('pauta sob encomenda — ' + passo, e);
    process.exitCode = 1;
  }
}

// ------------------------------------------------------------------ 2º tempo: mandar no Telegram
async function enviar() {
  const k = require('./cliques');
  for (const p of pa.lerPautas().filter(p => p.encomenda && !(p.mensagens || []).length)) {
    try {
      // botões só se alguém ainda precisa decidir (revisor em "sombra" ou "desligado")
      const ids = await c.telegram(textoEncomenda(p), p.status === 'aguardando' ? k.BOTOES(p.id) : undefined);
      p.telegram_msg = ids[ids.length - 1];
      p.mensagens = ids;
      salvar(p);
      c.log('giro ' + p.id + ' enviado');
    } catch (e) {
      await c.avisarErro('pauta sob encomenda — Telegram (' + p.id + ')', e);
      process.exitCode = 1;
    }
  }
}

// ------------------------------------------------------------------ 3º tempo: chamar a produção
// Só depois de salvar tudo: a produção roda em outro grupo e precisa achar a pauta aprovada no repositório.
async function produzir() {
  const fila = require('./producao').filaDeProducao(pa.lerPautas()).filter(p => p.encomenda);
  if (!fila.length) return;
  if (!(await c.dispararWorkflow('producao.yml', {})))
    await c.avisarErro('pauta sob encomenda — chamar a produção', 'o giro ' + fila.map(p => p.id).join(', ') + ' foi aprovado, mas não consegui ' +
      'começar a produção. Abra a aba Actions, escolha "Produzir vídeo" e clique em "Run workflow" (a rodada de segurança dos cliques também tenta).');
}

if (require.main === module) (process.argv.includes('--enviar') ? enviar() : process.argv.includes('--produzir') ? produzir() : montar());
module.exports = { limparPedido, textoEncomenda, LIMITE, montar, enviar, produzir };
