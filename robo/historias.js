// 📖 Robô E Você? — HISTÓRIAS DESENHADAS (05/12/2026)
// 2º vídeo do dia (config.yml → historias, publica 12h): uma história INVENTADA num dos 3 templates, em rodízio:
//   quem_esta_errado (briga de família/vizinho com virada e voto) · e_se_fosse_voce (dilema em 2ª pessoa, boneco sem rosto)
//   na_minha_cidade (criança narra uma regra absurda + 1 fato real checado + "isso é justo?")
// Caminho: a IA escreve (Gemini; reserva Groq) → o CÓDIGO confere (catálogo, tamanho, palavras proibidas) → o editor (IA) lê →
// fato real checado na web (na dúvida, sai) → pauta "aprovada" → producao.yml desenha (historias/render.py) → editor assiste → agenda 12h.
// O debate de notícia das 19h não muda. Custo zero: Gemini/Groq/Tavily nas cotas grátis; voz do Gemini TTS (reserva Kokoro, no servidor) e desenho próprio.
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const c = require('./comum');
const r = require('./regras');
const ag = require('./agenda');
const P = require('./prompts');

const CAT = require('../historias/catalogo.json');
const ARQ_HIST = path.join(c.RAIZ || path.join(__dirname, '..'), 'dados', 'historias.jsonl');
const TEMPLATES = Object.keys(CAT.templates);
const PERSONAGENS = Object.keys(CAT.personagens);
const CENARIOS = Object.keys(CAT.cenarios);
const TIPOS = ['fala', 'narracao', 'cartela'];
const PLANOS = ['aberto', 'dupla', 'close', 'reacao', 'objeto'];   // 09/12/2026: + reação de quem escuta e close no objeto
const OBJETOS = Object.keys(CAT.objetos || {});
const MAX_OPCAO = (CAT.limites || {}).opcao_voto || 24;   // letras de cada opção do voto (09/12: "ENTREGAR PRO MOT" saiu cortado)
const PALAVRAS_POR_SEG = 2.9;   // voz do Edge um pouco acelerada (medido no 1º teste real: 35 s estimados viraram 33 s)

// ------------------------------------------------------------------ config (com padrões)
function cfgHist(cfg) {
  const h = Object.assign({ ativo: false, publica: '12:00', validade_horas: 6, templates: TEMPLATES, duracao_min_seg: 45,
    duracao_max_seg: 95, youtube_categoria: '24', memoria: 30, modelo: '',
    // vozes (09/12/2026): gemini (com Kokoro de reserva), kokoro ou edge (a antiga)
    voz_motor: 'gemini', voz_gemini_max_pedidos: 4,
    voz_gemini_modelos: ['gemini-3.8-flash-tts', 'gemini-3.8-flash-lite-tts', 'gemini-2.5-flash-preview-tts'],
    voz_gemini_espera_min: 10,                         // tudo falhou? espera e tenta de novo os 2 primeiros
    voz_gemini_ultimo: 'gemini-3.1-flash-tts-preview',   // o modelo do DEBATE: só no dia em que todo o resto falhar
  }, (cfg && cfg.historias) || {});
  h.templates = (h.templates || []).filter(t => TEMPLATES.includes(t));
  if (!h.templates.length) h.templates = TEMPLATES;
  return h;
}

// ------------------------------------------------------------------ rodízio dos templates (puro, testável)
// O template que está há mais tempo sem sair (nunca usado vem primeiro, na ordem do config).
function escolherTemplate(cfg, registros = []) {
  const h = cfgHist(cfg);
  const ultimo = t => { let i = -1; registros.forEach((x, j) => { if (x.template === t) i = j; }); return i; };
  return h.templates.slice().sort((a, b) => ultimo(a) - ultimo(b))[0];
}

// Horário de hoje (ou de amanhã, se o de hoje já passou ou está a menos de 2 h): publicar_em em ISO
function edicaoDaHistoria(cfg, agora = new Date()) {
  const [hh, mm] = String(cfgHist(cfg).publica).split(':').map(Number);
  // quandoHora devolve hoje (ou amanhã, se já passou); perto demais (menos de 1 h para produzir), fica para amanhã
  let iso = ag.quandoHora(hh, agora, mm || 0);
  if (Date.parse(iso) < agora.getTime() + 3600000) iso = ag.quandoHora(hh, new Date(Date.parse(iso) + 60000), mm || 0);
  return { nome: 'história', texto: cfgHist(cfg).publica, publicar_em: iso };
}

// ------------------------------------------------------------------ formato que a IA devolve
const SCHEMA = { type: 'OBJECT', properties: {
  titulo: { type: 'STRING' }, capa: { type: 'STRING' }, capa_caixa: { type: 'STRING' }, descricao: { type: 'STRING' },
  elenco: { type: 'ARRAY', items: { type: 'OBJECT', properties: { personagem: { type: 'STRING' }, nome: { type: 'STRING' } }, required: ['personagem', 'nome'] } },
  cenas: { type: 'ARRAY', items: { type: 'OBJECT', properties: {
    tipo: { type: 'STRING' }, quem: { type: 'STRING' }, texto: { type: 'STRING' }, cenario: { type: 'STRING' },
    presentes: { type: 'ARRAY', items: { type: 'STRING' } },
    expressoes: { type: 'ARRAY', items: { type: 'OBJECT', properties: { personagem: { type: 'STRING' }, expressao: { type: 'STRING' } }, required: ['personagem', 'expressao'] } },
    plano: { type: 'STRING' }, objeto: { type: 'STRING' }, destaque: { type: 'STRING' }, clima: { type: 'STRING' } }, required: ['tipo', 'texto'] } },
  fato_real: { type: 'OBJECT', properties: { texto: { type: 'STRING' }, tela: { type: 'STRING' }, busca: { type: 'STRING' } } },
  pergunta: { type: 'OBJECT', properties: { fala: { type: 'STRING' }, opcoes: { type: 'ARRAY', items: { type: 'STRING' } } }, required: ['fala', 'opcoes'] },
  hashtags: { type: 'ARRAY', items: { type: 'STRING' } },
}, required: ['titulo', 'capa', 'elenco', 'cenas', 'pergunta', 'descricao', 'hashtags'] };

// Um exemplo BOM de cada template (os testes aprovados pelo Igor em 04/12/2026). 05/12/2026: sem exemplo, o 1º teste real
// saiu com 33 s, virada sem lógica ("o urso guarda a chave") e pergunta sem "comenta". O exemplo mostra o nível esperado.
const EXEMPLOS = {
  quem_esta_errado: `EXEMPLO (só o nível; NÃO copie o tema): "SOGRA x NORA" (cida = Dona Cida, julia = Júlia, marcos = Marcos), cenário cozinha.
cida: Você comeu o bolo que eu fiz pro aniversário do Marcos?
julia: Comi um pedaço, Dona Cida. Tava na geladeira da MINHA casa.
cida: Da sua casa? Quem paga esse aluguel é o meu filho.
julia: A gente divide. Metade é meu.
[cartela] Dona Cida tem a chave do apartamento... e entra sem avisar.
cida: Eu deixei aquele bolo pra fazer surpresa. De laranja, que ele ama desde criança.
julia: E como eu ia adivinhar? A senhora entrou aqui sem avisar de novo.
marcos: Que gritaria é essa?
cida: Sua mulher comeu o seu bolo de aniversário.
julia: Fala pra ela, Marcos. Fala que ela não pode entrar aqui quando quer.
marcos: Mãe, Ju... era só um bolo. Vamos comer o que sobrou e pronto.
[cartela] Só que tinha um detalhe...
julia: Não sobrou nada, Marcos. Eu comi um pedaço. Quem comeu o resto foi você, ontem à noite.
pergunta: Quem está errado? Comenta, e não vale mentir.
POR QUE É BOM: abre na acusação; cada um tem um motivo justo (surpresa x privacidade); a cartela do meio dá um contexto que
muda o peso da briga; a virada é um fato SIMPLES e lógico que ninguém tinha dito e que põe culpa em quem parecia neutro.`,
  e_se_fosse_voce: `EXEMPLO (só o nível; NÃO copie o tema): "A MARGINAL" / "SAI OU FICA?", cenário rua_chuva, clima chuva.
Seis e meia da tarde, Marginal Tietê, e a chuva não para há duas horas. Você tá no carro, voltando do trabalho, e o trânsito não anda nem um metro.
O rádio corta a música: alerta da Defesa Civil, risco de transbordamento do rio. [destaque: ALERTA]
Você olha pra frente. Os faróis dos carros lá na frente estão mais baixos. Não. É a água. Ela tá subindo pela pista e vem na sua direção. [destaque: A ÁGUA SOBE]
O motorista do lado abre a porta e sai correndo pra passarela. O cara de trás buzina e grita pra você ficar.
O celular vibra. É a sua mãe. [destaque: MÃE]
A passarela fica a uns cinquenta metros, do outro lado da água.
pergunta: E aí, você sai do carro ou fica? Comenta.
POR QUE É BOM: situação concreta (hora, lugar, detalhe), tensão que sobe a cada cena, duas pessoas puxando para lados
opostos, e as duas escolhas têm um risco real. (No seu roteiro, sem nome de lugar real.)`,
  na_minha_cidade: `EXEMPLO (só o nível; NÃO copie o tema): criança biel narra, pai e garcom aparecem, cenário restaurante.
Na minha cidade, quem não paga os dez por cento do garçom tem que lavar a louça.
É lei. Todo restaurante tem uma pia do lado do caixa, com avental pendurado e tudo.
Meu pai é o maior defensor dessa lei. Ele diz que garçom trabalha em pé o dia inteiro, e que dez por cento é o mínimo.
Só que ontem, a comida do meu pai chegou fria. E o suco veio quente. E o garçom esqueceu a gente por quarenta minutos.
Na hora da conta, meu pai olhou pros dez por cento, olhou pra pia, e olhou pra mim.
Ele dobrou a manga da camisa e foi lavar a louça. Quarenta e três pratos.
Ele disse que preferia lavar prato do que pagar por um serviço que não existiu.
fato_real: Aqui no mundo de verdade é diferente: segundo o Procon, os dez por cento não são obrigatórios.
pergunta: E aí, isso é justo? Se o atendimento foi ruim, você paga os dez por cento, ou não paga? Comenta aí.
POR QUE É BOM: regra absurda dita na 1ª frase; o defensor da regra é quem é testado por ela; detalhes engraçados e
concretos (43 pratos); o fato real é sobre o MESMO tema e tem a instituição que diz.`,
};

// O que a IA recebe: o template da vez, o catálogo e os assuntos que já saíram
function pedidoDaHistoria(template, usados = []) {
  const t = CAT.templates[template];
  return ['TEMPLATE: ' + t.nome + ' (id ' + template + ')', 'COMO É: ' + t.como, '', EXEMPLOS[template], '',
    'CATÁLOGO', 'Personagens (id: como é):', ...PERSONAGENS.map(p => '- ' + p + ': ' + CAT.personagens[p].descricao),
    'Cenários (id: o que é):', ...CENARIOS.map(x => '- ' + x + ': ' + CAT.cenarios[x]),
    'Expressões: ' + CAT.expressoes.join(', '),
    'Objetos (id: o que é; use em 1 ou 2 cenas com "plano": "objeto" quando a história gira em torno de um deles):', ...OBJETOS.map(x => '- ' + x + ': ' + CAT.objetos[x].descricao), '',
    template === 'quem_esta_errado' ? 'Elenco: 2 ou 3 personagens. De 8 a 12 falas (cada uma com até 20 palavras), 2 cartelas: uma de contexto no meio e a da virada ("Só que tinha um detalhe..."), seguida da revelação. Sem narração no meio. Em cada fala, preencha "expressoes" de TODOS os presentes.'
      : template === 'e_se_fosse_voce' ? 'Elenco: 0 a 2 personagens (as pessoas ao redor). Quase tudo "narracao" em 2ª pessoa; personagens podem ter 1 fala curta cada. Use "destaque" em 3 ou mais cenas.'
        : 'Elenco: o 1º é a CRIANÇA que narra (biel ou rafa) e mais 1 ou 2 da família/cidade. Tudo é "narracao" da criança (pode ter 1 ou 2 "fala" de outro personagem). Obrigatório o "fato_real" com "texto" (a frase falada, começando por "Aqui no mundo de verdade..."), "tela" (até 9 palavras) e "busca" (o que pesquisar na web para confirmar).',
    '', 'ASSUNTOS JÁ USADOS (não repita):', ...(usados.length ? usados.map(u => '- ' + u) : ['- (nenhum)'])].join('\n');
}

// ------------------------------------------------------------------ conferência pelo CÓDIGO (pura, testável)
// Conserta o que dá (tira espaços, corta o que passou do limite, completa o elenco nos presentes) e lista o que não dá.
function palavrasDe(k) {
  return [].concat((k.cenas || []).filter(x => x.tipo !== 'cartela').map(x => x.texto), [(k.fato_real || {}).texto, (k.pergunta || {}).fala])
    .filter(Boolean).join(' ').split(/\s+/).filter(Boolean).length;
}
function estimarDuracao(k) {
  const cartelas = (k.cenas || []).filter(x => x.tipo === 'cartela').reduce((s, x) => s + Math.max(2, 0.42 * String(x.texto).split(/\s+/).length + 0.8), 0);
  return palavrasDe(k) / PALAVRAS_POR_SEG + cartelas + (k.cenas || []).length * 0.15;
}
// Corta um texto em até `max` letras sem partir palavra ("Entregar pro motorista agora" → "Entregar pro motorista")
function cortarNaPalavra(t, max) {
  if (t.length <= max) return t;
  const parte = t.slice(0, max + 1).replace(/\s+\S*$/, '').trim();
  return parte || t.slice(0, max);
}
// ultima = última tentativa: aceita até o máximo de verdade (duracao_max_seg), sem a folga de 5 s (06/12: barrou uma de 92 s)
function validarHistoria(k, template, cfg, { ultima = false } = {}) {
  const problemas = [];
  const h = cfgHist(cfg);
  k.template = template;
  const limpa = x => String(x || '').replace(/\s+/g, ' ').trim();
  k.titulo = limpa(k.titulo).slice(0, 90); k.capa = limpa(k.capa).slice(0, 30); k.capa_caixa = limpa(k.capa_caixa).slice(0, 22);
  k.elenco = (k.elenco || []).filter((e, i, l) => PERSONAGENS.includes(e.personagem) && l.findIndex(x => x.personagem === e.personagem) === i)
    .map(e => ({ personagem: e.personagem, nome: limpa(e.nome).slice(0, 18) || e.personagem }));
  const ids = k.elenco.map(e => e.personagem);
  const n = k.elenco.length;
  if (template === 'quem_esta_errado' && (n < 2 || n > 3)) problemas.push('o "Quem está errado?" precisa de 2 ou 3 personagens (veio ' + n + ')');
  if (template === 'e_se_fosse_voce' && n > 2) { k.elenco = k.elenco.slice(0, 2); }
  if (template === 'na_minha_cidade' && (!n || CAT.personagens[ids[0]].faixa !== 'crianca')) problemas.push('o "Na minha cidade" precisa de uma criança (biel ou rafa) como 1º do elenco');
  let ultimo = null;
  k.cenas = (k.cenas || []).map(x => {
    const cena = { tipo: TIPOS.includes(x.tipo) ? x.tipo : 'narracao', texto: limpa(x.texto) };
    if (cena.tipo === 'fala') {
      if (!ids.includes(x.quem)) { problemas.push('fala de quem não está no elenco: "' + cena.texto.slice(0, 40) + '"'); }
      cena.quem = x.quem;
    }
    cena.cenario = CENARIOS.includes(x.cenario) ? x.cenario : ultimo || CENARIOS[0];
    if (x.cenario && !CENARIOS.includes(x.cenario)) problemas.push('cenário fora do catálogo: ' + x.cenario);
    ultimo = cena.cenario;
    cena.presentes = [...new Set((x.presentes || []).filter(p => ids.includes(p)).concat(cena.quem ? [cena.quem] : []))].slice(0, 3);
    cena.expressoes = (x.expressoes || []).filter(e => cena.presentes.includes(e.personagem)).map(e => ({ personagem: e.personagem,
      expressao: CAT.expressoes.includes(e.expressao) ? e.expressao : 'neutro' }));
    cena.plano = PLANOS.includes(x.plano) ? x.plano : 'aberto';
    if (cena.plano === 'objeto') { if (OBJETOS.includes(x.objeto)) cena.objeto = x.objeto; else cena.plano = 'dupla'; }
    if (limpa(x.destaque)) cena.destaque = limpa(x.destaque).split(' ').slice(0, 4).join(' ');
    if (x.clima === 'chuva') cena.clima = 'chuva';
    if (cena.tipo === 'cartela' && cena.texto.split(' ').length > 10) problemas.push('cartela longa demais: "' + cena.texto.slice(0, 40) + '"');
    return cena;
  }).filter(x => x.texto);
  if (k.cenas.length < 5 || k.cenas.length > 14) problemas.push('a história precisa de 5 a 14 cenas (veio ' + k.cenas.length + ')');
  if (template === 'quem_esta_errado') {
    if (k.cenas.filter(x => x.tipo === 'fala').length < 4) problemas.push('o "Quem está errado?" precisa de pelo menos 4 falas');
    k.pergunta = { fala: limpa((k.pergunta || {}).fala) || 'Quem está errado? Comenta, e não vale mentir.', opcoes: k.elenco.map(e => e.nome) };
  } else {
    const op = ((k.pergunta || {}).opcoes || []).map(limpa).filter(Boolean).slice(0, 2);
    if (op.length < 2) problemas.push('a pergunta final precisa de 2 opções');
    // a opção aparece INTEIRA no botão do voto: longa demais volta para a IA; na última tentativa, corta numa palavra inteira
    for (const o of op) if (o.length > MAX_OPCAO && !ultima) problemas.push('opção do voto longa demais (até ' + MAX_OPCAO + ' letras): "' + o + '"');
    k.pergunta = { fala: limpa((k.pergunta || {}).fala), opcoes: op.map(o => cortarNaPalavra(o, MAX_OPCAO)) };
  }
  if (!/\?/.test(k.pergunta.fala)) problemas.push('a pergunta final não tem pergunta');
  if (!/coment/i.test(k.pergunta.fala)) k.pergunta.fala = k.pergunta.fala.replace(/\s*$/, '') + ' Comenta aí.';   // sempre chama para comentar
  if (template === 'quem_esta_errado' && !k.cenas.some(x => x.tipo === 'cartela' && /detalhe|só que|mas/i.test(x.texto)))
    problemas.push('falta a cartela da virada ("Só que tinha um detalhe...")');
  if (k.fato_real && limpa(k.fato_real.texto)) k.fato_real = { texto: limpa(k.fato_real.texto), tela: limpa(k.fato_real.tela).slice(0, 70), busca: limpa(k.fato_real.busca) || limpa(k.fato_real.texto) };
  else delete k.fato_real;
  if (template === 'na_minha_cidade' && !k.fato_real) problemas.push('o "Na minha cidade" precisa do fato_real');
  const dur = estimarDuracao(k);
  if (dur < h.duracao_min_seg) problemas.push('curta demais: uns ' + Math.round(dur) + ' s (mínimo ' + h.duracao_min_seg + ')');
  const maximo = ultima ? h.duracao_max_seg : h.duracao_max_seg - 5;
  if (dur > maximo) problemas.push('longa demais: uns ' + Math.round(dur) + ' s (máximo ' + maximo + ')');
  const tudo = r.norm([k.titulo, k.capa, k.capa_caixa, k.descricao, ...k.cenas.map(x => x.texto + ' ' + (x.destaque || '')), (k.fato_real || {}).texto, k.pergunta.fala].join(' '));
  for (const p of (cfg && cfg.palavras_proibidas) || []) if (new RegExp('\\b' + r.norm(p) + '\\b').test(tudo)) problemas.push('palavra proibida: ' + p);
  k.hashtags = (k.hashtags || []).map(x => String(x).replace(/[#\s]/g, '')).filter(Boolean).slice(0, 5);
  k.descricao = limpa(k.descricao).slice(0, 300);
  // campos que o resto do robô espera de um roteiro (registro, Telegram, revisor)
  k.gancho_fala = (k.cenas.find(x => x.tipo !== 'cartela') || {}).texto || '';
  k.duracao_estimada = Math.round(dur);
  return { k, problemas };
}

// ------------------------------------------------------------------ IA: escrever, revisar e checar o fato (internet)
async function escreverHistoria(cfg, template, usados, correcao) {
  const s = require('./servicos');
  const pedido = pedidoDaHistoria(template, usados) + (correcao ? '\n\nA VERSÃO ANTERIOR FOI BARRADA. Corrija isto:\n' + correcao.map(x => '- ' + x).join('\n') : '');
  const modelo = cfgHist(cfg).modelo;
  return s.gemini(modelo ? Object.assign({}, cfg, { modelo }) : cfg, P.HISTORIA, pedido, SCHEMA, 1, 'História (' + template + ')');
}
async function revisarHistoria(cfg, k) {
  const s = require('./servicos');
  const v = await s.gemini(cfg, P.REVISOR_HISTORIA, 'TEMPLATE: ' + CAT.templates[k.template].nome + '\n\nROTEIRO:\n' + JSON.stringify(k, null, 1),
    { type: 'OBJECT', properties: { problemas: { type: 'ARRAY', items: { type: 'STRING' } } }, required: ['problemas'] }, 0, 'Revisor da história');
  return (v.problemas || []).map(String).filter(Boolean);
}
// Fato real: só fica se uma fonte oficial ou um veículo reconhecido confirmar. Na dúvida, sai do vídeo.
async function checarFato(cfg, fato) {
  const s = require('./servicos');
  const achados = (await s.pesquisar(fato.busca, Object.assign({}, cfg, { topico_busca: 'general' })))
    .filter(x => r.ehOficial(x.dominio) || r.ehReconhecido(x.dominio, cfg.veiculos_extras || []));
  if (!achados.length) return null;
  const pedido = 'FRASE: ' + fato.texto + '\n\nMATÉRIAS:\n' + achados.map((x, i) => '[' + (i + 1) + '] ' + x.dominio + ' — ' + x.titulo + '\n' + (x.completo || x.trecho).slice(0, 2500)).join('\n\n');
  const v = await s.gemini(cfg, P.CONFERE_FATO, pedido, { type: 'OBJECT', properties: { confirmado: { type: 'BOOLEAN' }, fonte: { type: 'INTEGER' },
    frase_corrigida: { type: 'STRING' } }, required: ['confirmado', 'fonte', 'frase_corrigida'] }, 0, 'Checagem do fato real');
  const f = achados[(v.fonte || 0) - 1];
  if (!v.confirmado || !f) return null;
  return { texto: String(v.frase_corrigida || fato.texto).trim(), tela: fato.tela, fonte: r.nomeVeiculo(f.dominio), url: f.url };
}

// Escreve, confere e revisa (até TENTATIVAS vezes; eram 3, viraram 4 em 08/12). Devolve { k, avisos } ou lança erro com os motivos.
const TENTATIVAS = 4;
async function criarHistoria(cfg, template, usados) {
  let correcao = null, ultimo = [];
  for (let tentativa = 1; tentativa <= TENTATIVAS; tentativa++) {
    const bruta = await escreverHistoria(cfg, template, usados, correcao);
    const { k, problemas } = validarHistoria(bruta, template, cfg, { ultima: tentativa === TENTATIVAS });
    let todos = problemas;
    if (!todos.length) todos = (await revisarHistoria(cfg, k)).map(p => 'editor: ' + p);
    if (!todos.length) {
      const avisos = [];
      if (k.fato_real) {
        const ok = await checarFato(cfg, k.fato_real).catch(e => { avisos.push('checagem do fato real falhou: ' + e.message.slice(0, 100)); return null; });
        if (ok) k.fato_real = ok;
        else { avisos.push('fato real não confirmado ("' + k.fato_real.texto.slice(0, 80) + '"): saiu do vídeo'); delete k.fato_real; }
      }
      return { k, avisos, tentativas: tentativa };
    }
    c.log('história barrada (tentativa ' + tentativa + '): ' + todos.join(' | ').slice(0, 300));
    correcao = todos; ultimo = todos;
  }
  throw new Error('a IA não acertou a história em ' + TENTATIVAS + ' tentativas: ' + ultimo.join(' · ').slice(0, 400));
}

// ------------------------------------------------------------------ pauta (pura, testável)
function montarPauta(k, id, edicao, cfg, agora = new Date()) {
  const h = cfgHist(cfg);
  const sozinho = (cfg.revisor || 'sozinho') === 'sozinho';
  const iso = agora.toISOString();
  return { id, tipo: 'historia', categoria: 'historia', tema: k.titulo, template: k.template, criada_em: iso,
    status: sozinho ? 'aprovada' : 'aguardando', ...(sozinho ? { aprovada_em: iso, producao_pedida: iso } : {}),
    edicao, vence_em: new Date(Date.parse(edicao.publicar_em) + h.validade_horas * 3600000).toISOString(),
    roteiro: k, noticias: [], alertas: [], historico: [{ ts: iso, acao: 'história escrita pela IA (' + k.template + ')' + (sozinho ? ' e aprovada pelo editor' : '') }] };
}

// Texto da história para o Telegram
function textoDaHistoria(p) {
  const k = p.roteiro;
  const nome = id => ((k.elenco || []).find(e => e.personagem === id) || {}).nome || id;
  return ['📖 E VOCÊ? — história de ' + ag.diaHoraBR(p.edicao.publicar_em) + ' · ' + p.id,
    '🎭 ' + CAT.templates[k.template].nome + ' · uns ' + k.duracao_estimada + ' s', '📌 ' + k.titulo, '',
    ...k.cenas.map(x => x.tipo === 'cartela' ? '🟨 ' + x.texto : x.tipo === 'fala' ? nome(x.quem) + ': ' + x.texto : '🎙️ ' + x.texto),
    ...(k.fato_real ? ['', '✅ Fato real: ' + k.fato_real.texto + ' (' + k.fato_real.fonte + ')'] : []),
    '', '❓ ' + k.pergunta.fala + ' [' + k.pergunta.opcoes.join(' / ') + ']'].join('\n');
}

// Legenda das redes (regras.legendaRede chama esta quando a pauta é história)
const AVISO_FICCAO = '📖 História fictícia, criada para o debate: personagens e situações são inventados. Desenho próprio; narração por IA.';
function legendaHistoria(pauta, rede) {
  const k = pauta.roteiro || {};
  const l = [];
  if (rede !== 'youtube') l.push(k.titulo || '', '');
  l.push(k.descricao || '', '', '🗣️ ' + ((k.pergunta || {}).fala || ''), '');
  if (k.fato_real && k.fato_real.fonte) l.push('Dado real: ' + k.fato_real.fonte + (rede === 'youtube' && k.fato_real.url ? ' — ' + k.fato_real.url : ''), '');
  l.push(AVISO_FICCAO, '', r.hashtagsFinais(k.hashtags).join(' '));
  let texto = l.join('\n');
  if (rede === 'youtube') texto = texto.replace(/[<>]/g, '');
  return texto.slice(0, rede === 'youtube' ? 5000 : 2200);
}

// ------------------------------------------------------------------ produção (chamada pelo producao.js)
// ------------------------------------------------------------------ vozes (09/12/2026)
// Antes era tudo na voz do Edge, cujos termos não deixam claro o uso comercial. Agora:
//   1. Gemini TTS, em modelos SÓ das histórias (historias.voz_gemini_modelos, um depois do outro: Flash e, se falhar,
//      Flash-Lite), para não gastar a cota de voz do debate. Um pedido por voz (narrador + cada personagem). Se a
//      história precisar de mais pedidos que voz_gemini_max_pedidos, nem tenta: vai direto para o Kokoro.
//      09/12 (o Igor: "não deixar de publicar"): se todos falharem, espera voz_gemini_espera_min minutos (limite por
//      minuto e servidor ocupado passam sozinhos) e tenta de novo os 2 primeiros; depois, o modelo do debate
//      (voz_gemini_ultimo), que gasta a cota dele, só nesse dia. Modelo que não existe mais é pulado.
//   2. Kokoro (último recurso, roda no servidor, sem cota). 09/12: o Igor achou "muito travado", por isso só entra se
//      todo o Gemini falhar. Se QUALQUER voz falhar num modelo, a história inteira passa para o próximo
//      (não mistura vozes no mesmo vídeo). As vozes do catálogo têm tom (criança mais aguda) e velocidade.
//   historias.voz_motor = edge volta a voz antiga (gravada pelo próprio render.py).
const RENDER = path.join(__dirname, '..', 'historias', 'render.py');
function vozDaChave(chave) { return CAT.personagens[chave] || CAT[chave] || CAT.narrador; }
// falas = [{ texto, chave }] → [{ chave, itens: [{ i, texto }] }] (um grupo por voz, na ordem em que aparecem)
function agruparFalas(falas) {
  const grupos = [];
  falas.forEach((f, i) => {
    let g = grupos.find(x => x.chave === f.chave);
    if (!g) grupos.push(g = { chave: f.chave, itens: [] });
    g.itens.push({ i, texto: f.texto });
  });
  return grupos;
}
function estiloGemini(chave) {
  return 'Português do Brasil, sotaque brasileiro. Quem fala: ' + (vozDaChave(chave).gemini_jeito || 'um narrador') +
    ', numa história do dia a dia. Jeito: natural, expressivo, sem exagero. Pausa clara entre cada parágrafo.';
}
// Áudio longo demais para o texto = o Gemini falou mais do que devia (leu a instrução, repetiu). Ninguém fala menos de
// 1,5 palavra por segundo; 3 s de folga para as pausas. Barrado, a história passa para a próxima voz da fila.
function audioDemais(textos, duracaoTotal) {
  const palavras = textos.join(' ').split(/\s+/).filter(Boolean).length;
  return duracaoTotal > palavras / 1.5 + 3;
}
// Muda o tom sem mudar a duração (criança mais aguda, idoso mais grave)
function ajustarTom(wav, tom) {
  if (!tom || Math.abs(tom - 1) < 0.01) return;
  const tmp = wav.replace(/\.wav$/, '_tom.wav');
  execFileSync('ffmpeg', ['-y', '-v', 'error', '-i', wav, '-af', 'asetrate=24000*' + tom + ',aresample=24000,atempo=' + (1 / tom).toFixed(4), tmp]);
  fs.renameSync(tmp, wav);
}
// Grava todas as falas. motores = { gemini, kokoro, tom } (trocáveis nos testes). → { vozes: [{ destino }] | null, motor }
async function gravarVozes(falas, cfg, pasta, motores) {
  const h = cfgHist(cfg);
  const m = Object.assign({ gemini: (...a) => require('./voz').gerarGemini(...a), kokoro: (...a) => require('./voz').gerarKokoro(...a), tom: ajustarTom,
    espera: c.dormir }, motores || {});
  if (h.voz_motor === 'edge') return { vozes: null, motor: 'Edge (grátis)' };
  const grupos = agruparFalas(falas);
  const montar = async (qual, modelo) => {
    const vozes = new Array(falas.length);
    for (const g of grupos) {
      const v = vozDaChave(g.chave);
      const sub = path.join(pasta, 'voz-' + (modelo || qual) + '-' + g.chave); fs.mkdirSync(sub, { recursive: true });
      const blocos = g.itens.map(x => ({ texto: x.texto }));
      const audios = qual === 'gemini'
        ? await m.gemini(blocos, Object.assign({}, cfg, { voz_gemini_modelo: modelo, voz_gemini_estilo: estiloGemini(g.chave), voz_gemini_roteiro: true }), sub, v.gemini)
        : await m.kokoro(blocos, Object.assign({}, cfg, { voz: v.kokoro, velocidade_voz: v.kokoro_velocidade || 1.0 }), sub);
      if (!audios || audios.length !== g.itens.length) throw new Error('voz de ' + g.chave + ': ' + (audios || []).length + ' áudios para ' + g.itens.length + ' falas');
      const total = audios.reduce((a, x) => a + (x.duracao || 0), 0);
      if (qual === 'gemini' && audioDemais(blocos.map(b => b.texto), total))
        throw new Error('voz de ' + g.chave + ' com ' + Math.round(total) + ' s para o texto: falou além do texto (leu a instrução?)');
      audios.forEach((a, j) => { if (qual === 'kokoro') m.tom(a.destino, v.kokoro_tom); vozes[g.itens[j].i] = { destino: a.destino }; });
    }
    return vozes;
  };
  const falhas = [];
  if (h.voz_motor === 'gemini') {
    const modelos = [].concat(h.voz_gemini_modelo || [], h.voz_gemini_modelos || []).filter((x, i, l) => x && l.indexOf(x) === i);
    if (grupos.length > h.voz_gemini_max_pedidos) {
      falhas.push(grupos.length + ' vozes, acima do teto de ' + h.voz_gemini_max_pedidos + ' pedidos');
    } else {
      const inexistentes = new Set();
      const tentar = async (modelo) => {
        if (inexistentes.has(modelo)) return null;
        try {
          const vozes = await montar('gemini', modelo);
          return { vozes, motor: 'Gemini (' + modelo + ', ' + grupos.length + ' vozes)' + (falhas.length ? ' — reserva: ' + falhas.join('; ').slice(0, 160) : '') };
        } catch (e) {
          c.log('voz do Gemini (' + modelo + ') falhou na história: ' + e.message);
          if (/não existe mais|HTTP 404/.test(e.message)) inexistentes.add(modelo);
          falhas.push(modelo + ': ' + e.message.slice(0, 80));
          return null;
        }
      };
      // 1ª volta: os modelos das histórias, um depois do outro
      for (const modelo of modelos) { const r = await tentar(modelo); if (r) return r; }
      // 2ª volta: espera e tenta de novo os 2 primeiros
      if (h.voz_gemini_espera_min > 0) {
        c.log('nenhum modelo do Gemini gravou; esperando ' + h.voz_gemini_espera_min + ' min para tentar de novo');
        await m.espera(h.voz_gemini_espera_min * 60000);
        for (const modelo of modelos.slice(0, 2)) { const r = await tentar(modelo); if (r) return r; }
      }
      // último Gemini: o modelo do debate
      if (h.voz_gemini_ultimo && !modelos.includes(h.voz_gemini_ultimo)) { const r = await tentar(h.voz_gemini_ultimo); if (r) return r; }
    }
    c.log('história vai com a voz do Kokoro (' + falhas.join('; ') + ')');
  }
  return { vozes: await montar('kokoro'), motor: 'Kokoro' + (falhas.length ? ' (reserva: ' + falhas.join('; ').slice(0, 160) + ')' : '') };
}

// ------------------------------------------------------------------ volume (12/12/2026)
// Auditoria: as histórias saíam com -18 a -21 LUFS e os debates com -14 a -15 (o render.py não acertava o volume).
// Depois de pronto, o som passa pelo loudnorm do FFmpeg em 2 passadas (mede, depois aplica): -14 LUFS, pico até -1,5 dB.
// A imagem não é refeita (só copiada); o som sai em estéreo, como o do debate.
const VOLUME = { I: -14, TP: -1.5, LRA: 11 };
function medirVolume(arquivo) {
  const r = require('child_process').spawnSync('ffmpeg', ['-hide_banner', '-nostats', '-i', arquivo, '-vn', '-af',
    'loudnorm=I=' + VOLUME.I + ':TP=' + VOLUME.TP + ':LRA=' + VOLUME.LRA + ':print_format=json', '-f', 'null', '-'], { encoding: 'utf8' });
  const m = String(r.stderr || '').match(/\{[^{}]*"input_i"[^{}]*\}/);
  if (!m) throw new Error('não deu para medir o volume: ' + String(r.stderr || '').slice(-200));
  return JSON.parse(m[0]);
}
function normalizarVolume(mp4) {
  const m = medirVolume(mp4);
  const tmp = mp4.replace(/\.mp4$/, '-volume.mp4');
  const filtro = 'loudnorm=I=' + VOLUME.I + ':TP=' + VOLUME.TP + ':LRA=' + VOLUME.LRA + ':measured_I=' + m.input_i + ':measured_TP=' + m.input_tp +
    ':measured_LRA=' + m.input_lra + ':measured_thresh=' + m.input_thresh + ':offset=' + m.target_offset + ':linear=true';
  execFileSync('ffmpeg', ['-y', '-v', 'error', '-i', mp4, '-map', '0:v', '-map', '0:a', '-c:v', 'copy', '-af', filtro,
    '-ar', '44100', '-ac', '2', '-c:a', 'aac', '-b:a', '160k', '-movflags', '+faststart', tmp]);
  fs.renameSync(tmp, mp4);
  return { antes: Number(m.input_i), alvo: VOLUME.I };
}

async function produzirHistoria(pauta, pasta, cfg = c.lerConfig()) {
  const roteiro = path.join(pasta, 'roteiro.json');
  fs.writeFileSync(roteiro, JSON.stringify(pauta.roteiro));
  const destino = path.join(pasta, pauta.id + '.mp4');
  const py = process.env.PYTHON || 'python3';
  const arqFalas = path.join(pasta, 'falas.json'), arqVozes = path.join(pasta, 'vozes.json');
  execFileSync(py, [RENDER, '--falas', roteiro, arqFalas], { encoding: 'utf8' });
  const { vozes, motor } = await gravarVozes(JSON.parse(fs.readFileSync(arqFalas, 'utf8')), cfg, pasta);
  c.log('vozes da história: ' + motor);
  const args = [RENDER, roteiro, destino];
  if (vozes) { fs.writeFileSync(arqVozes, JSON.stringify(vozes)); args.push(arqVozes); }
  c.log('desenhando a história (historias/render.py)');
  const saida = execFileSync(py, args,
    { encoding: 'utf8', env: Object.assign({}, process.env, { HISTORIAS_CACHE: path.join(pasta, 'cache') }), maxBuffer: 20 * 1024 * 1024, timeout: 30 * 60000 });
  c.log(saida.trim().split('\n').slice(-2).join(' | '));
  const vol = normalizarVolume(destino);
  c.log('volume: ' + vol.antes.toFixed(1) + ' LUFS → ' + vol.alvo + ' LUFS');
  const h = cfgHist(cfg);
  const checagem = require('./video').conferir(destino, Object.assign({}, cfg, { duracao_min_seg: h.duracao_min_seg, duracao_max_seg: h.duracao_max_seg, duracao_folga_seg: 5 }));
  return { mp4: destino, segs: [], frases: [], prompts: [], imagens: [], semFoto: 0, voz: motor, trilha: null,
    animado: true, falhaAnimacao: '', checagem };
}

// O editor ASSISTE o vídeo (Gemini). Sem conseguir, segue com um aviso (como no debate).
async function assistirHistoria(cfg, pauta, mp4) {
  const s = require('./servicos');
  let arquivo = null;
  try {
    arquivo = await s.enviarArquivo(mp4, 'video/mp4', pauta.id + '.mp4');
    const v = await s.gemini(cfg, P.REVISOR_VIDEO_HISTORIA, 'ROTEIRO:\n' + JSON.stringify(pauta.roteiro, null, 1),
      { type: 'OBJECT', properties: { problemas: { type: 'ARRAY', items: { type: 'STRING' } } }, required: ['problemas'] }, 0, 'Revisor do vídeo (história)', [arquivo]);
    return { problemas: (v.problemas || []).map(p => 'no vídeo: ' + String(p).slice(0, 200)), avisos: [], trocas: [] };
  } catch (e) {
    return { problemas: [], trocas: [], avisos: ['o revisor não conseguiu assistir o vídeo (' + e.message.slice(0, 120) + ')'] };
  } finally { if (arquivo) await s.apagarArquivo(arquivo); }
}

// Decisão sobre o vídeo da história (pura, testável). Refazer não adianta (o desenho sai igual): na dúvida, fica de fora,
// isto é, o vídeo vai para o Telegram com os botões e só sai se o Igor aprovar.
function decidirVideoHistoria(pauta, res, cfg, agora = new Date(), visao = null) {
  if (pauta.vence_em && agora.getTime() > Date.parse(pauta.vence_em)) return { acao: 'descartar', motivos: ['a história passou do horário'] };
  const motivos = ((res.checagem && res.checagem.problemas) || []).concat((visao && visao.problemas) || []);
  if (!motivos.length) return { acao: 'aprovar', motivos: [], avisos: (visao && visao.avisos) || [] };
  if ((cfg.revisor || 'sozinho') !== 'sozinho') return { acao: 'chamar', motivos };
  return { acao: 'descartar', motivos };
}

// ------------------------------------------------------------------ principal
function lerRegistros() { return c.lerJsonl(ARQ_HIST); }
function pautasDoDia(publicarEm) {
  if (!fs.existsSync(c.ARQ.pautas)) return [];
  return fs.readdirSync(c.ARQ.pautas).filter(a => a.endsWith('.json')).map(a => c.lerJson(path.join(c.ARQ.pautas, a), null))
    .filter(p => p && p.tipo === 'historia' && p.edicao && p.edicao.publicar_em === publicarEm && p.status !== 'descartada');
}
const ARQ_ULTIMA = path.join(require('os').tmpdir(), 'evoce-historia-id.txt');

async function principal() {
  const cfg = c.lerConfig();
  const h = cfgHist(cfg);
  try {
    if (process.argv.includes('--produzir')) {
      // passo 2 do workflow (depois de salvar no GitHub): chama a produção do vídeo
      const id = fs.existsSync(ARQ_ULTIMA) ? fs.readFileSync(ARQ_ULTIMA, 'utf8').trim() : '';
      const p = id && c.lerJson(path.join(c.ARQ.pautas, id + '.json'), null);
      if (p && p.status === 'aprovada') { c.log('chamando a produção de ' + id); await c.dispararWorkflow('producao.yml', {}); }
      return;
    }
    if (!h.ativo && process.env.FORCAR !== 'true') { c.log('histórias desligadas (config.yml → historias: ativo: false)'); return; }
    const agora = new Date();
    const edicao = edicaoDaHistoria(cfg, agora);
    if (pautasDoDia(edicao.publicar_em).length) { c.log('já existe história para ' + edicao.publicar_em); return; }
    const registros = lerRegistros();
    const template = process.env.TEMPLATE && TEMPLATES.includes(process.env.TEMPLATE) ? process.env.TEMPLATE : escolherTemplate(cfg, registros);
    const usados = registros.slice(-h.memoria).map(x => x.titulo + (x.resumo ? ' — ' + x.resumo : ''));
    c.log('história de ' + edicao.publicar_em + ': template ' + template);
    const { k, avisos, tentativas } = await criarHistoria(cfg, template, usados);
    const id = c.novoId(require('./pautas').proximoNumero(agora), agora);
    const pauta = montarPauta(k, id, edicao, cfg, agora);
    if (avisos.length) pauta.alertas = avisos;
    c.salvarJson(path.join(c.ARQ.pautas, id + '.json'), pauta);
    c.acrescentarJsonl(ARQ_HIST, { data: agora.toISOString(), id, template, titulo: k.titulo, resumo: k.descricao.slice(0, 120), tentativas });
    fs.writeFileSync(ARQ_ULTIMA, id);
    if (pauta.status === 'aprovada') {
      await c.telegram('🤖 Editor aprovou a história do dia. O vídeo vem a seguir; sai às ' + h.publica + '.\n\n' + textoDaHistoria(pauta) +
        (avisos.length ? '\n\nℹ️ ' + avisos.join(' · ') : ''));
    } else {
      const { BOTOES } = require('./cliques');
      await c.telegram(textoDaHistoria(pauta) + '\n\n(editor automático desligado: aprove ou descarte)', BOTOES ? BOTOES(id) : undefined);
    }
  } catch (e) {
    await c.avisarErro('história do dia', e);
    process.exit(1);
  }
}

if (require.main === module) principal();
module.exports = { normalizarVolume, medirVolume, VOLUME, CAT, TEMPLATES, cfgHist, escolherTemplate, edicaoDaHistoria, pedidoDaHistoria, validarHistoria, estimarDuracao,
  montarPauta, textoDaHistoria, legendaHistoria, AVISO_FICCAO, produzirHistoria, assistirHistoria, decidirVideoHistoria, SCHEMA,
  cortarNaPalavra, OBJETOS, MAX_OPCAO, gravarVozes, agruparFalas, vozDaChave, estiloGemini, audioDemais };
