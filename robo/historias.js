// 📖 Robô E Você? — HISTÓRIAS DESENHADAS (05/12/2026)
// 2º vídeo do dia (config.yml → historias, publica 12h): uma história INVENTADA num dos 3 templates, em rodízio:
//   quem_esta_errado (briga de família/vizinho com virada e voto) · e_se_fosse_voce (dilema em 2ª pessoa, boneco sem rosto)
//   na_minha_cidade (criança narra uma regra absurda + 1 fato real checado + "isso é justo?")
//   teste_da_regra (31/12/2026: a balança-juíza testa a regra em casos, em 3D; robo/juiza.js)
//   sou_obrigado (15/12/2026: situação comum que dá briga + a LEI de verdade, checada em fonte oficial + "e você?")
// Caminho: a IA escreve (Gemini; reserva Groq) → o CÓDIGO confere (catálogo, tamanho, palavras proibidas) → o editor (IA) lê →
// fato real checado na web (na dúvida, sai) → pauta "aprovada" → producao.yml desenha (historias/render.py) → editor assiste → agenda 12h.
// O debate de notícia das 19h não muda. Custo zero: Gemini/Groq/Tavily nas cotas grátis; voz do Gemini TTS (reserva Kokoro, no servidor) e desenho próprio.
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const c = require('./comum');
const r = require('./regras');
const ag = require('./agenda');
const rsv = require('./reserva');
const t19 = require('./teste19');
const P = require('./prompts');
const jz = require('./juiza');   // 31/12/2026: o "Teste da regra" (balança-juíza) tem roteiro e desenho próprios
const COM_LEI = ['sou_obrigado', jz.TEMPLATE];   // templates em que a lei real é obrigatória e conferida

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
// evitar = templates da outra história do mesmo dia (teste das 19h): só voltam se não sobrar nenhum
function escolherTemplate(cfg, registros = [], evitar = []) {
  const h = cfgHist(cfg);
  if (evitar.length && h.templates.some(t => !evitar.includes(t))) h.templates = h.templates.filter(t => !evitar.includes(t));
  const ultimo = t => { let i = -1; registros.forEach((x, j) => { if (x.template === t) i = j; }); return i; };
  return h.templates.slice().sort((a, b) => ultimo(a) - ultimo(b))[0];
}

// ------------------------------------------------------------------ teste das histórias curtas (26/12/2026, pedido do Igor)
// Entre teste_curtas.de e .ate (dia em que o vídeo sai), histórias de 30 a 40 s se alternam com as de tamanho normal, para
// comparar. Cada template reveza por conta própria (com 4 templates, um "dia sim, dia não" puro deixaria sempre os mesmos 2 curtos).
// A 1ª de cada template também se alterna pela ordem do config. Reserva fica de fora (pode sair semanas depois). Puro, testável.
function ehCurta(cfg, template, publicarEm, registros = []) {
  const h = cfgHist(cfg), t = h.teste_curtas;
  if (!t || !t.de || !t.ate || !publicarEm || template === jz.TEMPLATE) return false;   // o "Teste da regra" tem um tamanho só
  const dia = new Date(Date.parse(publicarEm) - 3 * 3600000).toISOString().slice(0, 10);   // Brasília
  if (dia < String(t.de) || dia > String(t.ate)) return false;
  // conta pelo que foi PLANEJADO: a curta que não passou e virou normal não emperra o rodízio
  const feitas = registros.filter(x => x.template === template && x.teste_curta !== undefined).length;
  return (h.templates.indexOf(template) + feitas) % 2 === 0;
}
// A config com os limites da curta. A folga de cima (até 45 s) e a de baixo na produção existem para um segundo a mais ou a menos não derrubar o vídeo do dia
const cfgCurta = cfg => Object.assign({}, cfg, { historias: Object.assign({}, cfgHist(cfg), { curta: true, duracao_min_seg: 28, duracao_max_seg: 45 }) });
const AVISO_CURTA = `

VERSÃO CURTA (vale no lugar das durações e quantidades ditas em outras partes): o vídeo inteiro tem de 30 a 40 segundos.
- De 95 a 110 palavras no TOTAL, somando todas as falas, a fala da lei ou do fato real (se houver) e a pergunta final.
- De 5 a 7 cenas curtas (no "Quem está errado?": 5 ou 6 falas de até 12 palavras + 1 cartela, a da virada "Só que tinha um detalhe...").
- Fala da lei: de 25 a 30 palavras. Fato real: até 18 palavras.
- Cartela: até 8 palavras. Se o template pede a 1ª frase em forma de pergunta, ela tem até 6 palavras, já contando o "?".
- Entre direto no conflito na 1ª frase. Mantenha os DOIS lados com motivo justo, 1 detalhe concreto e a virada: corte enfeite, não o sentido.`;
const AVISO_CURTA_REVISOR = `

Esta é uma VERSÃO CURTA de propósito (30 a 40 s): ter poucas cenas, só 1 cartela ou frases curtas NÃO é problema. Continue barrando
se faltar o motivo de um dos lados, se não houver nenhum detalhe concreto ou se ninguém entender de primeira.`;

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
  // 15/12/2026, só no "Sou obrigado?": a lei que responde a dúvida (o cartão da lei no vídeo)
  lei: { type: 'OBJECT', properties: { codigo: { type: 'STRING' }, artigo: { type: 'STRING' }, resumo: { type: 'STRING' },
    pena: { type: 'STRING' }, texto: { type: 'STRING' }, busca: { type: 'STRING' } } },
  pergunta: { type: 'OBJECT', properties: { fala: { type: 'STRING' }, opcoes: { type: 'ARRAY', items: { type: 'STRING' } } }, required: ['fala', 'opcoes'] },
  hashtags: { type: 'ARRAY', items: { type: 'STRING' } },
}, required: ['titulo', 'capa', 'elenco', 'cenas', 'pergunta', 'descricao', 'hashtags'] };
// 16/12/2026: o formato também trava o nº de cenas (veio 1 cena em duas tentativas) e, no "Sou obrigado?", exige a lei inteira
function schemaDaHistoria(template) {
  if (template === jz.TEMPLATE) return jz.esquema(PERSONAGENS);
  const s = JSON.parse(JSON.stringify(SCHEMA));
  Object.assign(s.properties.cenas, { minItems: 5, maxItems: 14 });
  // 27/12/2026: "quem" só pode ser um id do catálogo. Sem isto a IA às vezes escrevia centenas de letras sem sentido ali
  // ("rafaaferdafrdrafsd..."), ou nomes que não existem ("lu001"), e a história do dia era barrada.
  s.properties.cenas.items.properties.quem = { type: 'STRING', enum: PERSONAGENS };
  s.properties.elenco.items.properties.personagem = { type: 'STRING', enum: PERSONAGENS };
  if (template === 'sou_obrigado') {
    s.properties.lei.required = ['codigo', 'artigo', 'resumo', 'pena', 'texto', 'busca'];
    s.required = s.required.concat('lei');
  }
  return s;
}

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
Serviço ruim, e ainda paga os dez por cento? Na minha cidade, quem não paga os dez por cento do garçom tem que lavar a louça.
É lei. Todo restaurante tem uma pia do lado do caixa, com avental pendurado e tudo.
Meu pai é o maior defensor dessa lei. Ele diz que garçom trabalha em pé o dia inteiro, e que dez por cento é o mínimo.
Só que ontem, a comida do meu pai chegou fria. E o suco veio quente. E o garçom esqueceu a gente por quarenta minutos.
Na hora da conta, meu pai olhou pros dez por cento, olhou pra pia, e olhou pra mim.
Ele dobrou a manga da camisa e foi lavar a louça. Quarenta e três pratos.
Ele disse que preferia lavar prato do que pagar por um serviço que não existiu.
fato_real: Aqui no mundo de verdade é diferente: segundo o Procon, os dez por cento não são obrigatórios.
pergunta: E aí, isso é justo? Se o atendimento foi ruim, você paga os dez por cento, ou não paga? Comenta aí.
POR QUE É BOM: o dilema é a 1ª coisa que se ouve (em 2 segundos); a regra absurda vem logo em seguida; o defensor da regra é quem é testado por ela; detalhes engraçados e
concretos (43 pratos); o fato real é sobre o MESMO tema e tem a instituição que diz.`,
  sou_obrigado: `EXEMPLO (só o nível; NÃO copie o tema): "FAROL ALTO NA ESQUERDA" / "SAI OU SEGURA?", cenário pista, sem elenco.
Você tá na faixa da esquerda, cravado nos oitenta, que é o limite da pista. [destaque: NO LIMITE]
O carro de trás cola e pisca o farol alto. Uma vez. Duas. [destaque: FAROL ALTO]
Você pensa: eu tô no limite, quem quer correr que espere. Você é obrigado a sair? [destaque: OBRIGADO?]
Metade dos motoristas acha que não. A outra metade acha que quem segura a faixa é que tá errado.
lei: codigo "CTB", artigo "Art. 30, I e Art. 198", resumo "Quem quer passar pela esquerda tem preferência: vá para a direita", pena "Infração média: R$ 130,16 e 4 pontos",
  texto "Pelo Código de Trânsito, quando alguém quer ultrapassar, você vai para a faixa da direita, sem acelerar. Não dar passagem é infração média: cento e trinta reais e quatro pontos. Só não precisa sair se a direita estiver fechada.",
  busca "CTB artigo 30 artigo 198 deixar de dar passagem pela esquerda infração média"
pergunta: E você, sai na hora ou segura no limite? Comenta. [opções: SAIO NA HORA / SEGURO NO LIMITE]
POR QUE É BOM: a dúvida está na 1ª cena; a situação é comum e todo mundo já viveu um dos lados; mostra que a opinião se
divide ANTES de dar a lei; a lei tem artigo, pena e a exceção; a pergunta final deixa a pessoa defender o próprio jeito.`,
};

// ------------------------------------------------------------------ banco de ideias (15/12/2026)
// Dois arquivos, uma lista por template:
//   historias/banco.yml            → as premissas que VOCÊ escreve (saem primeiro; o robô nunca mexe nele)
//   dados/historias_banco_auto.yml → as que o ROBÔ gera sozinho quando a lista de um template está acabando
// No dia de cada template, o robô pega a 1ª premissa daquela lista que ainda não saiu e manda a IA desenvolver.
// Reabastecimento: template com menos de "banco_minimo" premissas ganha um lote de "banco_lote", escrito pela IA com as
// histórias que mais tiveram visualizações como exemplo; o código confere cada uma antes de guardar.
// Se a IA falhar, a história do dia sai normal (com o que tiver ou inventada, como antes).
const yaml = require('js-yaml');
const ARQ_BANCO = path.join(__dirname, '..', 'historias', 'banco.yml');
const ARQ_BANCO_AUTO = path.join(__dirname, '..', 'dados', 'historias_banco_auto.yml');
const normalizar = t => String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim();
function lerArquivoBanco(arquivo) {
  if (!fs.existsSync(arquivo)) return {};
  const dados = yaml.load(fs.readFileSync(arquivo, 'utf8')) || {};
  const banco = {};
  for (const [template, lista] of Object.entries(dados)) {
    if (Array.isArray(lista)) banco[template] = lista.map(x => String(x || '').trim()).filter(Boolean);
  }
  return banco;
}
// Junta os dois: no mesmo template, os seus vêm antes dos do robô
function lerBanco(arquivo = ARQ_BANCO, arquivoAuto = ARQ_BANCO_AUTO) {
  const banco = lerArquivoBanco(arquivo);
  for (const [t, lista] of Object.entries(lerArquivoBanco(arquivoAuto))) banco[t] = (banco[t] || []).concat(lista);
  return banco;
}
const usadasDoBanco = registros => new Set(registros.map(x => normalizar(x.ideia_banco)).filter(Boolean));
// Puro (testável): a próxima premissa do template que ainda não saiu (registros = dados/historias.jsonl), ou null
function ideiasDoBanco(banco, template, registros = []) {
  const usadas = usadasDoBanco(registros);
  return (banco[template] || []).filter(x => !usadas.has(normalizar(x)));
}
const ideiaDoBanco = (...a) => ideiasDoBanco(...a)[0] || null;
function restantesPorTemplate(banco, templates, registros = []) {
  const usadas = usadasDoBanco(registros);
  return Object.fromEntries(templates.map(t => [t, (banco[t] || []).filter(x => !usadas.has(normalizar(x))).length]));
}

// Visualizações de um registro de métrica, qualquer que seja a rede; um total por história (o maior de cada rede, somado)
function viewsDe(m) {
  const n = m.numeros || {};
  return Math.max(0, ...[m.views, m.fb_reels_total_plays, m.blue_reels_play_count, n.visualizacoes, (m.bruto || {})['Video Views']]
    .map(Number).filter(Number.isFinite));
}
function desempenhoHistorias(registros = [], metricas = []) {
  const porId = {};
  for (const m of metricas) {
    if (m.erro || !m.id) continue;
    (porId[m.id] = porId[m.id] || {})[m.rede] = Math.max((porId[m.id] || {})[m.rede] || 0, viewsDe(m));
  }
  return registros.filter(x => porId[x.id]).map(x => ({ id: x.id, template: x.template, titulo: x.titulo,
    views: Object.values(porId[x.id]).reduce((s, v) => s + v, 0) })).sort((a, b) => b.views - a.views);
}

// Confere o que a IA propôs (puro, testável): template certo, tamanho, sem repetir, sem palavra proibida, até a cota
function filtrarIdeias(propostas, { cotas, jaExistem = [], proibidas = [] }) {
  const vistas = new Set(jaExistem.map(normalizar));
  const conta = {};
  const aceitas = [];
  for (const p of propostas || []) {
    const ideia = String((p && p.ideia) || '').replace(/\s+/g, ' ').trim();
    const t = p && p.template;
    if (!cotas[t] || ideia.length < 25 || ideia.length > 260) continue;
    if (vistas.has(normalizar(ideia)) || proibidas.some(w => normalizar(ideia).includes(normalizar(w)))) continue;
    if ((conta[t] || 0) >= cotas[t]) continue;
    conta[t] = (conta[t] || 0) + 1;
    vistas.add(normalizar(ideia));
    aceitas.push({ template: t, ideia });
  }
  return aceitas;
}

const SISTEMA_BANCO = `Você é o roteirista-chefe das histórias INVENTADAS do canal "E Você?" (vídeos curtos em português do Brasil).
Escreva premissas para as próximas semanas: 1 ou 2 frases cada, com a situação e o conflito (os detalhes e a virada ficam para depois).
Regras:
- Dilemas do dia a dia em que cada lado tem um motivo justo e o público quer comentar: família, vizinhos, trabalho, amigos, dinheiro, trânsito.
- Siga o TIPO de situação das histórias que mais deram visualizações, com assuntos NOVOS. Evite o tipo das que renderam pouco.
- Nada de pessoa, marca, político, partido ou cidade real; nada de preconceito, crime violento, tragédia ou política.
- Não repita nem parafraseie as premissas já usadas ou guardadas.
- Respeite exatamente quantas premissas cada template pede, e o jeito de cada template.`;

// (arquivo, arquivoAuto e gemini só mudam nos testes)
async function reabastecerBanco(cfg, registros = [], { metricas = c.lerJsonl(path.join(c.RAIZ || path.join(__dirname, '..'), 'dados', 'metricas.jsonl')),
  gemini = null, arquivo = ARQ_BANCO, arquivoAuto = ARQ_BANCO_AUTO } = {}) {
  const h = cfgHist(cfg);
  const minimo = Number(h.banco_minimo ?? 3), lote = Number(h.banco_lote ?? 8);
  const banco = lerBanco(arquivo, arquivoAuto);
  const restam = restantesPorTemplate(banco, h.templates, registros);
  const cotas = Object.fromEntries(h.templates.filter(t => minimo && restam[t] < minimo).map(t => [t, lote]));
  if (!Object.keys(cotas).length) return { restam, novas: [] };

  const vistas = desempenhoHistorias(registros, metricas);
  const lista = vs => vs.map(v => '- ' + v.titulo + ' (' + v.template + ', ' + v.views + ' visualizações)').join('\n') || '(sem dados ainda)';
  const jaExistem = registros.map(x => x.ideia_banco || x.titulo).filter(Boolean).concat(Object.values(banco).flat());
  const pedido = 'QUANTAS PREMISSAS POR TEMPLATE:\n' + Object.entries(cotas).map(([t, n]) => '- ' + t + ' (' + CAT.templates[t].nome + ': ' + CAT.templates[t].como + '): ' + n).join('\n') +
    '\n\nAS QUE MAIS DERAM CERTO:\n' + lista(vistas.slice(0, 6)) + '\n\nAS QUE RENDERAM POUCO:\n' + lista(vistas.slice(6).slice(-4)) +
    '\n\nJÁ USADAS OU GUARDADAS (não repita):\n' + jaExistem.slice(-150).map(x => '- ' + String(x).slice(0, 140)).join('\n');
  const schema = { type: 'OBJECT', properties: { ideias: { type: 'ARRAY', items: { type: 'OBJECT', properties: {
    template: { type: 'STRING', enum: Object.keys(cotas) }, ideia: { type: 'STRING' } }, required: ['template', 'ideia'] } } }, required: ['ideias'] };
  const chamar = gemini || require('./servicos').gemini;
  const resp = await chamar(cfgModeloHistoria(cfg, h.modelo), SISTEMA_BANCO, pedido, schema, 0.9, 'Banco de histórias');
  const novas = filtrarIdeias(resp.ideias, { cotas, jaExistem, proibidas: cfg.palavras_proibidas || [] });

  // grava o arquivo do robô: só o que ainda não saiu + as novas
  const usadas = usadasDoBanco(registros);
  const saida = {};
  for (const [t, l] of Object.entries(lerArquivoBanco(arquivoAuto))) saida[t] = l.filter(x => !usadas.has(normalizar(x)));
  for (const n of novas) (saida[n.template] = saida[n.template] || []).push(n.ideia);
  for (const t of Object.keys(saida)) if (!saida[t].length) delete saida[t];
  fs.writeFileSync(arquivoAuto, '# 🤖 Premissas geradas pelo robô quando a lista do historias/banco.yml estava acabando (robo/historias.js).\n' +
    '# O robô reescreve este arquivo: para guardar uma ideia sua, use o historias/banco.yml. Pode apagar daqui o que não gostar.\n\n' +
    yaml.dump(saida, { lineWidth: 300 }));
  return { restam, novas, cotas };
}

// 15/12/2026: o "Sou obrigado? É multa?" (base @organize.io). A situação é inventada; a LEI é real e checada antes de aprovar.
// 16/12/2026: o carimbo da pena tem 2 linhas; conta LETRAS, não palavras (a pena de crime, "detenção de 1 mês a 1 ano",
// não cabia em 6 palavras, e a IA se perdia tentando encurtar)
const MAX_PENA = 42;
const INSTRUCAO_LEI = 'Elenco: 0 a 2 personagens (as pessoas ao redor). Quase tudo "narracao" em 2ª pessoa; personagens podem ter 1 fala curta cada. '
  + 'O protagonista é "você" e NUNCA vira "fala": o que você pensa ou pergunta vai na "narracao". Cada personagem só fala pelo lado dele (o garçom fala como garçom, nunca como cliente). '
  + 'Ponha 1 detalhe concreto (um valor, um horário, um objeto). '
  + 'A 1ª cena já traz a DÚVIDA (obrigado? multa? crime?). Use "destaque" em 3 ou mais cenas. Trânsito: cenário "pista" (vista de cima). '
  + 'De 5 a 8 cenas ANTES da lei; NÃO conte a resposta nas cenas: ela vem só no campo "lei". '
  + 'Obrigatório o campo "lei": "codigo" (sigla ou nome curto da lei FEDERAL, até 30 letras: CTB, CDC, Código Civil, Código Penal), '
  + '"artigo" (ex.: "Art. 30, I", até 24 letras), "resumo" (o que a lei diz, até 12 palavras, para a tela), '
  + '"pena" (curta, para a tela: até ' + MAX_PENA + ' letras, números em algarismos; ex.: "Infração média: R$ 130,16 e 4 pontos", '
  + '"Crime: 1 mês a 1 ano de detenção", "Não é infração", "Não é crime"), '
  + '"texto" (a fala: o que a lei diz + a pena + a exceção, de 25 a 50 palavras, números por extenso, começando por "Pelo [nome da lei]...") '
  + 'e "busca" (o que pesquisar para achar o artigo no site oficial). Só lei federal em vigor, com artigo que você tem CERTEZA que existe; '
  + 'na dúvida sobre o artigo ou o valor, escolha outra situação. NUNCA copie o texto do artigo palavra por palavra: explique com as suas palavras, '
  + 'em linguagem de conversa (cópia literal de lei faz a resposta ser bloqueada). Sem "fato_real". Pergunta final: "E você, X ou Y? Comenta." com as 2 opções.';

// Os lugares das últimas histórias, para a IA variar (26/12/2026: 64 de 117 cenas eram na sala ou na cozinha)
function lugaresRecentes(quantas = 4) {
  try { return [...new Set(todasAsPautas().filter(p => p.tipo === 'historia' && p.roteiro).sort((a, b) => a.id < b.id ? 1 : -1).slice(0, quantas).flatMap(p => (p.roteiro.cenas || []).map(x => x.cenario)).filter(Boolean))]; } catch (e) { return []; }
}
// O jeito do desenho desta história: os da lista do config.yml → historias.estilos, sem repetir os últimos
const ESTILOS_HISTORIA = ['normal', 'plastico', 'massinha', 'cenario3d', 'gibi', 'papel', 'lapis', 'tv', 'pixel'];
function estiloDaHistoria(pauta, cfg) {
  const est = require('./estilos'), lista = [].concat(cfgHist(cfg).estilos || []).filter(x => ESTILOS_HISTORIA.includes(x));
  if ((cfg.estilos || {}).ativo === false) return 'normal';
  return pauta.estilo_historia || est.rodizio(lista.length ? lista : ['normal'], est.usadosNasPautas(c.ARQ.pautas, pauta.id, 'estilo_historia'), pauta.id);
}

// O que a IA recebe: o template da vez, o catálogo, a premissa do banco (se houver) e os assuntos que já saíram
function pedidoDaHistoria(template, usados = [], ideia = null, lugares = lugaresRecentes()) {
  const t = CAT.templates[template];
  if (template === jz.TEMPLATE) return jz.pedido(t, CAT.personagens, usados, ideia);
  return ['TEMPLATE: ' + t.nome + ' (id ' + template + ')', 'COMO É: ' + t.como,
    ...(t.abertura ? ['ABERTURA (obrigatório, conferido pelo código): ' + t.abertura + ' A pergunta termina em até ' + (t.abertura_palavras || 6) + ' palavras.'] : []),
    '', EXEMPLOS[template], '',
    'CATÁLOGO', 'Personagens (id: como é):', ...PERSONAGENS.map(p => '- ' + p + ': ' + CAT.personagens[p].descricao),
    'Cenários (id: o que é; varie: escolha o que combina com a história, não caia sempre em sala ou cozinha' + (lugares.length ? '. Os das últimas histórias foram ' + lugares.join(', ') + ': prefira outros' : '') + '):', ...CENARIOS.map(x => '- ' + x + ': ' + CAT.cenarios[x]),
    'Expressões: ' + CAT.expressoes.join(', '),
    'Objetos (id: o que é; use em 1 ou 2 cenas com "plano": "objeto" quando a história gira em torno de um deles):', ...OBJETOS.map(x => '- ' + x + ': ' + CAT.objetos[x].descricao), '',
    template === 'quem_esta_errado' ? 'Elenco: 2 ou 3 personagens. De 8 a 12 falas (cada uma com até 20 palavras), 2 cartelas: uma de contexto no meio e a da virada ("Só que tinha um detalhe..."), seguida da revelação. Sem narração no meio. Em cada fala, preencha "expressoes" de TODOS os presentes.'
      : template === 'e_se_fosse_voce' ? 'Elenco: 0 a 2 personagens (as pessoas ao redor). Quase tudo "narracao" em 2ª pessoa; personagens podem ter 1 fala curta cada. Use "destaque" em 3 ou mais cenas.'
        : template === 'sou_obrigado' ? INSTRUCAO_LEI
        : 'Elenco: o 1º é a CRIANÇA que narra (biel ou rafa) e mais 1 ou 2 da família/cidade. Tudo é "narracao" da criança (pode ter 1 ou 2 "fala" de outro personagem). Obrigatório o "fato_real" com "texto" (a frase falada, começando por "Aqui no mundo de verdade..."), "tela" (até 9 palavras) e "busca" (o que pesquisar na web para confirmar).',
    ...(ideia ? ['', 'IDEIA DO DONO DO CANAL (desenvolva ESTA premissa no template acima; os nomes, os detalhes concretos e a virada são seus): ' + ideia] : []),
    '', 'ASSUNTOS JÁ USADOS (não repita):', ...(usados.length ? usados.map(u => '- ' + u) : ['- (nenhum)'])].join('\n');
}

// ------------------------------------------------------------------ conferência pelo CÓDIGO (pura, testável)
// 26/12/2026: cena com o MESMO texto da lei, do fato real, da pergunta ou de outra cena era narrada 2 vezes (E261225-2 e
// E261226-2). Fica a 1ª; da lei, do fato e da pergunta fica a tela própria deles (puro, testável)
function semRepetidas(k) {
  const chave = t => r.norm(String(t || '')).replace(/[^a-z0-9]+/g, ' ').trim();
  const vistos = new Set([(k.lei || {}).texto, (k.fato_real || {}).texto, (k.pergunta || {}).fala].map(chave).filter(Boolean));
  return (k.cenas || []).filter(x => { const t = chave(x.texto); if (!t) return true; if (vistos.has(t)) return false; vistos.add(t); return true; });
}
// Conserta o que dá (tira espaços, corta o que passou do limite, completa o elenco nos presentes) e lista o que não dá.
function palavrasDe(k) {
  return [].concat((k.cenas || []).filter(x => x.tipo !== 'cartela').map(x => x.texto), [(k.fato_real || {}).texto, (k.lei || {}).texto, ...(k.testes || []).map(x => x.texto), (k.volta || {}).texto, (k.pergunta || {}).fala])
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
// Abertura com o dilema primeiro (17/12/2026, auditoria item 7; puro, testável): a 1ª fala termina uma PERGUNTA em até
// "max" palavras. Ex.: "Serviço ruim, e ainda paga os dez por cento?" passa; "Na minha cidade, se você..." não.
function dilemaNoComeco(texto, max) {
  const ps = String(texto || '').trim().split(/\s+/).filter(Boolean);
  const i = ps.findIndex(p => /\?["'”»)]*$/.test(p));
  return i >= 0 && i < max;
}
// ultima = última tentativa: aceita até o máximo de verdade (duracao_max_seg), sem a folga de 5 s (06/12: barrou uma de 92 s)
// Pena que não cabe na tela: "um mês a um ano" vira "1 mês a 1 ano" (21/12/2026: barrada por UMA letra) (puro, testável)
function encurtarPena(p) {
  if (p.length <= MAX_PENA) return p;
  const n = { um: 1, dois: 2, 'três': 3, quatro: 4, cinco: 5, seis: 6, oito: 8, dez: 10 };
  return p.replace(/(^|\s)(um|dois|três|quatro|cinco|seis|oito|dez)(?=\s+(?:a\s|mês|meses|anos?\b|dias?\b))/gi, (_, e, x) => e + n[x.toLowerCase()]);
}

// A lei (nos templates COM_LEI): arruma os campos e lista o que falta ou não cabe na tela
function arrumarLei(k, limpa, problemas) {
  const l = k.lei || {};
  k.lei = { codigo: limpa(l.codigo).slice(0, 40), artigo: limpa(l.artigo), resumo: limpa(l.resumo), pena: encurtarPena(limpa(l.pena)),
    texto: limpa(l.texto), ...(l.regras ? { regras: l.regras } : {}), busca: limpa(l.busca) || (limpa(l.codigo) + ' ' + limpa(l.artigo)) };
  const faltam = ['codigo', 'artigo', 'resumo', 'pena', 'texto'].filter(x => !k.lei[x]);
  if (faltam.length) problemas.push('a "lei" está incompleta (falta: ' + faltam.join(', ') + ')');
  if (k.lei.artigo.length > 30) problemas.push('o "artigo" da lei está longo demais para a tela (até 30 letras): "' + k.lei.artigo + '"');
  if (k.lei.resumo.split(' ').length > 14) problemas.push('o "resumo" da lei está longo demais para a tela (até 12 palavras)');
  if (k.lei.pena.length > MAX_PENA) problemas.push('a "pena" está longa demais para a tela (até ' + MAX_PENA + ' letras, veio ' + k.lei.pena.length + '): "' + k.lei.pena + '"');
  const pl = k.lei.texto.split(' ').length;
  if (k.lei.texto && (pl < 15 || pl > 60)) problemas.push('a fala da lei precisa de 25 a 50 palavras (veio ' + pl + ')');
}

function validarHistoria(k, template, cfg, { ultima = false, ideia = null } = {}) {
  const problemas = [];
  const h = cfgHist(cfg);
  k.template = template;
  if (h.curta) k.curta = true; else delete k.curta;
  const limpa = x => String(x || '').replace(/\s+/g, ' ').trim();
  k.titulo = limpa(k.titulo).slice(0, 90); k.capa = limpa(k.capa).slice(0, 30); k.capa_caixa = limpa(k.capa_caixa).slice(0, 22);
  k.elenco = (k.elenco || []).filter((e, i, l) => PERSONAGENS.includes(e.personagem) && l.findIndex(x => x.personagem === e.personagem) === i)
    .map(e => ({ personagem: e.personagem, nome: limpa(e.nome).slice(0, 18) || e.personagem }));
  // 20/12/2026: a IA às vezes põe em "quem" o NOME ("Lu", "Dona Cida") em vez do id, ou um personagem do catálogo que
  // esqueceu no elenco; 4 tentativas barradas pela mesma fala e a história do dia não saiu. O código conserta o que dá:
  // nome → id; personagem do catálogo fora do elenco entra nele, se ainda couber (até 3).
  const semAcento = x => String(x || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  const acharQuem = q => {
    const s = semAcento(q);
    if (PERSONAGENS.includes(s)) return s;
    const e = k.elenco.find(e => semAcento(e.nome) === s || s.split(/\s+/).includes(semAcento(e.nome)));
    return e ? e.personagem : q;
  };
  for (const x of k.cenas || []) if (x && x.tipo === 'fala') {
    x.quem = acharQuem(x.quem);
    if (PERSONAGENS.includes(x.quem) && !k.elenco.some(e => e.personagem === x.quem) && k.elenco.length < 3)
      k.elenco.push({ personagem: x.quem, nome: x.quem.charAt(0).toUpperCase() + x.quem.slice(1) });
  }
  if (template === jz.TEMPLATE) {   // 31/12/2026: conferência própria (robo/juiza.js); a lei e o fim são os mesmos de todas
    delete k.fato_real;
    arrumarLei(k, limpa, problemas);
    problemas.push(...jz.validar(k, { personagens: CAT.personagens, maxOpcao: MAX_OPCAO, ultima }));
    return fecharValidacao(k, cfg, h, limpa, problemas, ultima);
  }
  const ids = k.elenco.map(e => e.personagem);
  const n = k.elenco.length;
  if (template === 'quem_esta_errado' && (n < 2 || n > 3)) problemas.push('o "Quem está errado?" precisa de 2 ou 3 personagens (veio ' + n + ')');
  if ((template === 'e_se_fosse_voce' || template === 'sou_obrigado') && n > 2) { k.elenco = k.elenco.slice(0, 2); }
  if (template === 'na_minha_cidade' && (!n || CAT.personagens[ids[0]].faixa !== 'crianca')) problemas.push('o "Na minha cidade" precisa de uma criança (biel ou rafa) como 1º do elenco');
  let ultimo = null;
  k.cenas = (k.cenas || []).map(x => {
    const cena = { tipo: TIPOS.includes(x.tipo) ? x.tipo : 'narracao', texto: limpa(x.texto) };
    if (cena.tipo === 'fala') {
      if (!ids.includes(x.quem)) { problemas.push('fala de quem não está no elenco ("quem": "' + (x.quem || '') + '"; use um destes ids: ' + ids.join(', ') + '): "' + cena.texto.slice(0, 40) + '"'); }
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
  // o dilema nos 2 primeiros segundos (regra em catalogo.json → templates.<id>.abertura); na última tentativa sai como veio
  const tpl = CAT.templates[template] || {};
  if (tpl.abertura && !ultima) {
    const primeira = (k.cenas.find(x => x.tipo !== 'cartela') || {}).texto || '';
    if (!dilemaNoComeco(primeira, tpl.abertura_palavras || 6))
      problemas.push('a abertura tem de começar pelo dilema, em forma de pergunta de até ' + (tpl.abertura_palavras || 6) + ' palavras (veio: "' + primeira.slice(0, 60) + '"). ' + tpl.abertura);
  }
  // "Sou obrigado?": a lei é o coração do vídeo. Sem ela inteira, volta para a IA. Nos outros templates, não existe.
  if (template === 'sou_obrigado') {
    delete k.fato_real;
    arrumarLei(k, limpa, problemas);
    // 21/12/2026: faltou a dúvida no começo? O código põe a pergunta da ideia do banco no fim da 1ª narração
    const temDuvida = () => /\?/.test(k.cenas.slice(0, 3).map(x => x.texto).join(' '));
    const duvida = (String(ideia || '').match(/[^.!?]+\?/g) || []).pop();
    const abre = k.cenas.slice(0, 3).find(x => x.tipo === 'narracao');
    if (!temDuvida() && duvida && abre) abre.texto = abre.texto.replace(/([^.!…])$/, '$1.') + ' ' + duvida.trim();
    if (!/\?/.test(k.cenas.slice(0, 3).map(x => x.texto).join(' '))) problemas.push('a dúvida ("é obrigado?", "dá multa?") tem que aparecer nas 3 primeiras cenas');
  } else delete k.lei;
  k.cenas = semRepetidas(k);
  if (k.cenas.length < 5 && !problemas.some(x => /5 a 14 cenas/.test(x))) problemas.push('sobraram só ' + k.cenas.length + ' cenas depois de tirar as repetidas (mínimo 5): não repita nas cenas a fala da lei, do fato real ou da pergunta');
  return fecharValidacao(k, cfg, h, limpa, problemas, ultima);
}
// O fim da conferência, igual em todos os templates: duração, palavras proibidas e os campos que o resto do robô espera
function fecharValidacao(k, cfg, h, limpa, problemas, ultima) {
  const dur = estimarDuracao(k);
  if (dur < h.duracao_min_seg) problemas.push('curta demais: uns ' + Math.round(dur) + ' s (mínimo ' + h.duracao_min_seg + ')');
  const maximo = ultima ? h.duracao_max_seg : h.duracao_max_seg - 5;
  if (dur > maximo) problemas.push('longa demais: uns ' + Math.round(dur) + ' s (máximo ' + maximo + ')');
  const tudo = r.norm([k.titulo, k.capa, k.capa_caixa, k.descricao, ...k.cenas.map(x => x.texto + ' ' + (x.destaque || '')), (k.fato_real || {}).texto, (k.lei || {}).texto, (k.lei || {}).resumo, ...(k.testes || []).map(x => x.texto + ' ' + x.nome + ' ' + x.placa),
    ...(k.placas || []).map(x => x.texto), ...(k.briga || []).map(x => x.placa), (k.volta || {}).texto, k.pergunta.fala].join(' '));
  for (const p of (cfg && cfg.palavras_proibidas) || []) if (new RegExp('\\b' + r.norm(p) + '\\b').test(tudo)) problemas.push('palavra proibida: ' + p);
  k.hashtags = (k.hashtags || []).map(x => String(x).replace(/[#\s]/g, '')).filter(Boolean).slice(0, 5);
  k.descricao = limpa(k.descricao).slice(0, 300);
  // campos que o resto do robô espera de um roteiro (registro, Telegram, revisor)
  k.gancho_fala = (k.cenas.find(x => x.tipo !== 'cartela') || {}).texto || '';
  k.duracao_estimada = Math.round(dur);
  return { k, problemas };
}

// ------------------------------------------------------------------ IA: escrever, revisar e checar o fato (internet)
// anterior (16/12/2026): a versão barrada vai junto, para a IA consertar SÓ o que foi apontado (sem ela, reescrevia do zero
// e piorava: uma pena longa virou uma história de 1 cena, sem artigo e sem pena)
function pedidoDeCorrecao(correcao, anterior) {
  if (!correcao) return '';
  const temCenas = anterior && (anterior.cenas || []).length >= 5;
  return '\n\nA VERSÃO ANTERIOR FOI BARRADA. Corrija isto:\n' + correcao.map(x => '- ' + x).join('\n') +
    (temCenas ? '\n\nVERSÃO ANTERIOR (mantenha tudo o que está bom, inclusive todas as cenas; mude só o necessário para corrigir os itens acima):\n' +
      JSON.stringify(anterior) : '\n\nEscreva a história COMPLETA de novo, com todas as cenas.');
}
// 17/12/2026: historias.modelo (o mais forte) era IGUAL ao modelo_reserva; com o Google sobrecarregado (503) a "reserva"
// batia no mesmo modelo e a história do dia não saiu. Agora a reserva é sempre um modelo DIFERENTE: o modelo_reserva,
// ou, se for o mesmo da história, o modelo de todo dia ("modelo" do config.yml). Puro, testável.
function cfgModeloHistoria(cfg, modelo) {
  if (!modelo) return cfg;
  const reserva = cfg.modelo_reserva && cfg.modelo_reserva !== modelo ? cfg.modelo_reserva
    : (cfg.modelo && cfg.modelo !== modelo ? cfg.modelo : '');
  return Object.assign({}, cfg, { modelo, modelo_reserva: reserva });
}
async function escreverHistoria(cfg, template, usados, correcao, ideia = null, anterior = null) {
  const s = require('./servicos');
  const proibidas = (cfg.palavras_proibidas || []).join(', ');   // 26/12/2026: a IA só descobria a lista depois de barrada
  const pedido = pedidoDaHistoria(template, usados, ideia) + (proibidas ? '\n\nPALAVRAS PROIBIDAS (não use em lugar nenhum, nem na legenda): ' + proibidas : '') + pedidoDeCorrecao(correcao, anterior);
  const modelo = cfgHist(cfg).modelo;
  return s.gemini(cfgModeloHistoria(cfg, modelo), (template === jz.TEMPLATE ? P.TESTE_DA_REGRA : P.HISTORIA) + (cfgHist(cfg).curta ? AVISO_CURTA : ''), pedido, schemaDaHistoria(template), 1, 'História (' + template + ')');
}
async function revisarHistoria(cfg, k) {
  const s = require('./servicos');
  const v = await s.gemini(cfg, P.REVISOR_HISTORIA + (k.curta ? AVISO_CURTA_REVISOR : ''), 'TEMPLATE: ' + CAT.templates[k.template].nome + '\n\nROTEIRO:\n' + JSON.stringify(k, null, 1),
    { type: 'OBJECT', properties: { problemas: { type: 'ARRAY', items: { type: 'STRING' } } }, required: ['problemas'] }, 0, 'Revisor da história');
  return (v.problemas || []).map(String).filter(Boolean);
}
// Redator final (29/12/2026, robo/redator.js): conserta português e fala sem sentido, trecho por trecho. Devolve o que barrou.
async function redatorDaHistoria(cfg, k, template, ideia, ia = (a, b, e) => require('./servicos').gemini(cfg, a, b, e, 0, 'Redator final')) {
  const copia = x => JSON.parse(JSON.stringify(x));
  const x = await require('./redator').passar(k, { cfg, log: c.log, ia, travas: r2 => validarHistoria(copia(r2), template, cfg, { ideia }).problemas });
  if (x.feitas.length) {   // refaz só o que sai do texto das cenas; validar tudo de novo mexeria na fonte da lei e nas cenas
    k.gancho_fala = (k.cenas.find(y => y.tipo !== 'cartela') || {}).texto || '';
    k.duracao_estimada = Math.round(estimarDuracao(k));
  }
  return x.graves;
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

// Os números dos artigos: "Art. 169, parágrafo único, II" → ["169"]; "Art. 30, I e Art. 198" → ["30", "198"] (puro, testável)
function numerosDosArtigos(artigo) {
  const semParagrafo = String(artigo || '').replace(/§+\s*\d+\s*[ºo°]?/g, ' ');
  return [...new Set((semParagrafo.match(/\d[\d.]*(?:-[A-Z]\b)?/g) || []).map(x => x.replace(/\./g, '')))];
}
// 21/12/2026: a página de um código tem centenas de artigos, e a IA só recebia o COMEÇO dela (2.500 letras): o Art. 169 do
// Código Penal nunca estava no pedaço, e a lei verdadeira era barrada. Aqui sai só o trecho de cada artigo citado (puro, testável).
function recortarArtigos(texto, numeros, tamanho = 1500) {
  const partes = [];
  for (const n of numeros) {
    const [num, letra] = n.split('-');
    const comPonto = num.length > 3 ? num.slice(0, -3) + '\\.?' + num.slice(-3) : num;   // 1228 ou 1.228
    const re = new RegExp('\\bArt(?:igo)?\\.?\\s*' + comPonto + (letra ? '\\s*-\\s*' + letra + '\\b' : '(?!\\d|\\.\\d|\\s?-[A-Z]\\b)'), 'g');
    // até 2 aparições: nas leis alteradas, a página do Planalto traz a redação antiga e a nova
    let m, fim = -1, achou = 0;
    while (achou < 2 && (m = re.exec(texto))) {
      if (m.index < fim) continue;
      partes.push(texto.slice(m.index, m.index + tamanho)); fim = m.index + tamanho; achou++;
    }
  }
  return partes.join('\n[...]\n');
}
// Sites onde o texto da lei está publicado (2ª busca, só se a 1ª não confirmar)
const SITES_DE_LEI = ['planalto.gov.br', 'senado.leg.br', 'camara.leg.br', 'tjdft.jus.br', 'stj.jus.br'];

// A lei do "Sou obrigado?" (15/12/2026): a fala inteira (artigo, o que diz, a pena e a exceção) tem que bater com fonte
// oficial ou veículo reconhecido. A fala da IA fica como está: ou confirma tudo, ou a história volta com o MOTIVO.
// Devolve { ok: lei com a fonte } ou { motivo }. serv: trocável nos testes.
async function checarLei(cfg, lei, serv = require('./servicos')) {
  // casos (31/12/2026, "Teste da regra"): cada veredito também afirma algo sobre a lei e tem de sair dos mesmos textos
  const { casos, ...soLei } = lei;
  const frase = lei.texto + ' (' + lei.codigo + ', ' + lei.artigo + ': ' + lei.resumo + '; pena: ' + lei.pena + ')' + (casos ? '\n\nCASOS (o veredito de cada um tem de decorrer do que os textos dizem; um só que não decorra = não confirmado, e diga qual):\n' + casos : '');
  const numeros = numerosDosArtigos(lei.artigo);
  // no trânsito, o artigo diz só "infração média": o valor da multa está no 258 e os pontos no 259
  if (/ctb|tr[âa]nsito/i.test(lei.codigo)) for (const n of ['258', '259']) if (!numeros.includes(n)) numeros.push(n);
  const cfgBusca = Object.assign({}, cfg, { topico_busca: 'general', texto_max: 3000000 });
  let motivo = 'nenhuma fonte oficial encontrada', achados = [];
  for (const sites of [undefined, SITES_DE_LEI]) {
    const novos = (await serv.pesquisar(sites ? lei.codigo + ' ' + lei.artigo + ' ' + lei.busca : lei.busca, cfgBusca, sites))
      .filter(x => (r.ehOficial(x.dominio) || r.ehReconhecido(x.dominio, cfg.veiculos_extras || [])) && !achados.some(a => a.url === x.url));
    if (!novos.length) continue;
    achados = achados.concat(novos);
    const pedido = 'FALA: ' + frase + '\n\nTEXTOS:\n' + achados.map((x, i) => '[' + (i + 1) + '] ' + x.dominio + ' — ' + x.titulo + '\n' +
      (x.trecho || '') + '\n' + (recortarArtigos(x.completo || '', numeros) || (x.completo || '').slice(0, 2500))).join('\n\n');
    const v = await serv.gemini(cfg, P.CONFERE_LEI, pedido, { type: 'OBJECT', properties: { confirmado: { type: 'BOOLEAN' }, fonte: { type: 'INTEGER' },
      motivo: { type: 'STRING' } }, required: ['confirmado', 'fonte', 'motivo'] }, 0, 'Checagem da lei');
    const f = achados[(v.fonte || 0) - 1];
    if (v.confirmado === true && f) return { ok: Object.assign({}, soLei, { fonte: r.nomeVeiculo(f.dominio), url: f.url }) };
    motivo = String(v.motivo || '').trim().slice(0, 250) || 'os textos encontrados não trazem tudo o que a fala diz';
  }
  return { motivo };
}

// Escreve, confere e revisa (até TENTATIVAS vezes; eram 3, viraram 4 em 08/12). Devolve { k, avisos } ou lança erro com os motivos.
const TENTATIVAS = 4;
// 26/12/2026: roteiro pela metade ("..." ou "[...]" no lugar da fala). Gastava uma tentativa e ainda virava a "versão anterior"
// da correção seguinte, que piorava em cima dela. Reticências no meio de uma fala de verdade ("Mãe, Ju... era só") são normais (puro, testável)
function pelaMetade(k) {
  const x = k || {}, vazio = t => typeof t === 'string' && (/\[\s*(\.{3}|…)\s*\]/.test(t) || /^[\s.…]*(\.{3}|…)[\s.…]*$/.test(t));
  return [...(x.cenas || []).concat(x.testes || [], x.volta || []).map(y => (y || {}).texto), (x.lei || {}).texto, (x.fato_real || {}).texto, (x.pergunta || {}).fala].some(vazio);
}
// 27/12/2026: JSON quebrado no meio ("Expected ',' ... in JSON at position 303") derrubava o robô na hora; agora conta como tentativa barrada
const respostaRuim = e => /resposta vazia|não veio em JSON|in JSON|JSON input|RECITATION/.test(String((e && e.message) || ''));
// 21/12/2026: lei não confirmada 2 vezes com a mesma ideia → passa para a ideia seguinte do banco, com 2 tentativas a mais
// (antes o aviso mandava "escolha OUTRA situação", mas a ideia do banco continuava no pedido: a IA repetia a mesma lei).
// ideias: as próximas do banco, em ordem (só o "Sou obrigado?" usa mais de uma). passos: trocáveis nos testes.
async function criarHistoria(cfg, template, usados, ideias = [], passos = {}, curta = false) {
  const cfgNormal = cfg;
  if (curta) cfg = cfgCurta(cfg);
  const relogio = passos.relogio || Date.now, inicio = relogio();
  const { escrever, revisar, conferirLei, redator } = Object.assign({ escrever: escreverHistoria, revisar: revisarHistoria, conferirLei: checarLei, redator: passos.escrever ? null : redatorDaHistoria }, passos);
  let correcao = null, ultimo = [], anterior = null, qual = 0, leiBarrada = 0, limite = TENTATIVAS, metade = false;
  for (let tentativa = 1; tentativa <= limite; tentativa++) {
    // 3 tentativas curtas barradas (ou 12 min gastos, com o Google sobrecarregado): escreve no tamanho normal, com mais 3 chances.
    // O teste nunca pode deixar o dia sem história, e a rodada tem limite de 35 min (historias.yml).
    if (cfgHist(cfg).curta && tentativa > 1 && (tentativa >= 4 || relogio() - inicio > 12 * 60000)) {
      c.log('a versão curta não passou: escrevendo no tamanho normal');
      cfg = cfgNormal; correcao = null; anterior = null; limite = Math.max(limite, tentativa + 2);
    }
    const ideia = ideias[qual] || null;
    let bruta;
    try { bruta = await escrever(cfg, template, usados, correcao, ideia, anterior); }
    catch (e) {
      // 16/12/2026: resposta bloqueada (RECITATION = copiou texto pronto, como o artigo de uma lei) ou fora do formato
      // derrubava o robô na hora. Agora conta como uma tentativa barrada e a IA escreve de novo. Cota, chave etc. seguem derrubando.
      if (!respostaRuim(e)) throw e;
      const motivo = /RECITATION/.test(e.message)
        ? 'a resposta foi bloqueada por copiar texto pronto (RECITATION): escreva TUDO com as suas palavras, sem transcrever o artigo da lei'
        : 'a resposta veio vazia ou fora do formato (' + e.message.slice(0, 80) + '): mande a história completa no formato pedido';
      c.log('história barrada (tentativa ' + tentativa + '): ' + motivo);
      correcao = (correcao || []).filter(x => !/^a resposta (foi bloqueada|veio vazia)/.test(x)).concat(motivo); ultimo = [motivo];
      continue;
    }
    if (pelaMetade(bruta)) {   // a versão boa anterior e a correção dela continuam valendo; a 1ª vez ganha uma tentativa a mais
      if (!metade) { metade = true; limite++; }
      ultimo = ['a IA mandou o roteiro pela metade ("..." no lugar das falas)'];
      c.log('história barrada (tentativa ' + tentativa + '): ' + ultimo[0]);
      const aviso = 'a resposta veio vazia ou pela metade: escreva TODAS as falas por inteiro, nunca "..." no lugar do texto';
      correcao = (correcao || []).filter(x => !/^a resposta (foi bloqueada|veio vazia)/.test(x)).concat(aviso);
      continue;
    }
    const { k, problemas } = validarHistoria(bruta, template, cfg, { ultima: tentativa === limite, ideia });
    let todos = problemas;
    if (!todos.length) todos = (await revisar(cfg, k)).map(p => 'editor: ' + p);
    if (!todos.length && redator) todos = await redator(cfg, k, template, ideia);   // última leitura do texto (29/12/2026)
    let trocar = false;
    if (!todos.length && k.lei) {
      const res = await conferirLei(cfg, k.testes ? Object.assign({}, k.lei, { casos: jz.casos(k) }) : k.lei).catch(e => { c.log('checagem da lei falhou: ' + e.message.slice(0, 100)); return { motivo: 'a checagem falhou' }; });
      if (res.ok) k.lei = res.ok;
      else {
        leiBarrada++;
        trocar = leiBarrada >= 2;
        todos = ['a lei não foi confirmada em fonte oficial (' + k.lei.codigo + ', ' + k.lei.artigo + '): ' + res.motivo +
          (trocar ? '' : '. Conserte só isso, na mesma situação')];
      }
    }
    if (!todos.length) {
      const avisos = [];
      if (k.fato_real) {
        const ok = await checarFato(cfg, k.fato_real).catch(e => { avisos.push('checagem do fato real falhou: ' + e.message.slice(0, 100)); return null; });
        if (ok) k.fato_real = ok;
        else { avisos.push('fato real não confirmado ("' + k.fato_real.texto.slice(0, 80) + '"): saiu do vídeo'); delete k.fato_real; }
      }
      return { k, avisos, tentativas: tentativa, ideia };
    }
    c.log('história barrada (tentativa ' + tentativa + '): ' + todos.join(' | ').slice(0, 300));
    correcao = todos; ultimo = todos;
    // 26/12/2026: a IA desandou e mandou uma "história" de 49 min, que ia inteira como base da correção: essa não serve de base
    // 27/12/2026: idem com lixo em "quem": ia na correção e a IA repetia o mesmo lixo 3 vezes
    const lixo = k.duracao_estimada > 2 * cfgHist(cfg).duracao_max_seg || k.cenas.some(x => String(x.quem || '').length > 25);
    anterior = lixo ? null : k;
    if (trocar) {   // situação nova: a versão anterior não vai junto
      leiBarrada = 0; anterior = null;
      if (ideias[qual + 1]) { qual++; correcao = null; limite = TENTATIVAS + 2 + (metade ? 1 : 0); c.log('trocando de ideia: ' + ideias[qual]); }
      else { if (ideia) qual++; correcao = [todos[0] + '. Escolha OUTRA situação, com artigo e pena que você tem certeza']; }
    }
  }
  throw new Error('a IA não acertou a história em ' + limite + ' tentativas: ' + ultimo.join(' · ').slice(0, 400));
}

// ------------------------------------------------------------------ pauta (pura, testável)
function montarPauta(k, id, edicao, cfg, agora = new Date()) {
  const h = cfgHist(cfg);
  const sozinho = (cfg.revisor || 'sozinho') === 'sozinho';
  const iso = agora.toISOString();
  return { id, tipo: 'historia', categoria: 'historia', tema: k.titulo, template: k.template, criada_em: iso,
    status: sozinho ? 'aprovada' : 'aguardando', ...(sozinho ? { aprovada_em: iso, producao_pedida: iso } : {}),
    // reserva (21/12/2026): sem horário marcado, vale por semanas
    edicao, ...(edicao.publicar_em ? {} : { reserva: true }),
    vence_em: new Date(edicao.publicar_em ? Date.parse(edicao.publicar_em) + h.validade_horas * 3600000
      : agora.getTime() + rsv.cfgReserva(cfg).validade_dias * 86400000).toISOString(),
    roteiro: k, noticias: [], alertas: [], historico: [{ ts: iso, acao: 'história escrita pela IA (' + k.template + ')' + (sozinho ? ' e aprovada pelo editor' : '') }] };
}

// Texto da história para o Telegram
function textoDaHistoria(p) {
  const k = p.roteiro;
  const nome = id => ((k.elenco || []).find(e => e.personagem === id) || {}).nome || id;
  return ['📖 E VOCÊ? — ' + (p.edicao.publicar_em ? 'história de ' + ag.diaHoraBR(p.edicao.publicar_em) : 'história de RESERVA') + ' · ' + p.id,
    '🎭 ' + CAT.templates[k.template].nome + ' · uns ' + k.duracao_estimada + ' s', '📌 ' + k.titulo, '',
    ...k.cenas.map(x => x.tipo === 'cartela' ? '🟨 ' + x.texto : x.tipo === 'fala' ? nome(x.quem) + ': ' + x.texto : '🎙️ ' + x.texto),
    ...(k.fato_real ? ['', '✅ Fato real: ' + k.fato_real.texto + ' (' + k.fato_real.fonte + ')'] : []),
    ...(k.lei ? ['', '⚖️ ' + k.lei.codigo + ', ' + k.lei.artigo + ' — ' + k.lei.pena, '🎙️ ' + k.lei.texto + (k.lei.fonte ? ' (' + k.lei.fonte + ')' : '')] : []),
    ...(k.testes ? ['', ...k.testes.map((x, i) => ({ pode: '✅', nao_pode: '❌', depende: '⚠️' }[x.veredito]) + ' Teste ' + (i + 1) + ': ' + x.texto + ' [' + x.placa + ']'), '🎙️ ' + k.volta.texto] : []),
    '', '❓ ' + k.pergunta.fala + ' [' + k.pergunta.opcoes.join(' / ') + ']'].join('\n');
}

// Legenda das redes (regras.legendaRede chama esta quando a pauta é história)
const AVISO_FICCAO = '📖 História fictícia, criada para o debate: personagens e situações são inventados. Desenho próprio.';
const AVISO_LEI = '📖 Situação fictícia, criada para o debate; a lei citada é real e foi conferida na fonte. Não é orientação jurídica. Desenho próprio.';
function legendaHistoria(pauta, rede) {
  const k = pauta.roteiro || {};
  const l = [];
  if (rede !== 'youtube') l.push(k.titulo || '', '');
  l.push(k.descricao || '', '', '🗣️ ' + ((k.pergunta || {}).fala || ''), '');
  if (k.fato_real && k.fato_real.fonte) l.push('Dado real: ' + k.fato_real.fonte + (rede === 'youtube' && k.fato_real.url ? ' — ' + k.fato_real.url : ''), '');
  if (k.lei && k.lei.fonte) l.push('⚖️ ' + k.lei.codigo + ', ' + k.lei.artigo + ' (' + k.lei.pena + '). Fonte: ' + k.lei.fonte + (rede === 'youtube' && k.lei.url ? ' — ' + k.lei.url : ''), '');
  l.push(k.lei ? AVISO_LEI : AVISO_FICCAO, '', r.hashtagsFinais(k.hashtags).join(' '));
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
// Para os modelos que recebem o estilo num campo à parte (3.8 em diante): curto, como o guia do Google pede
function estiloCurto(chave) { return 'português do Brasil, ' + (vozDaChave(chave).gemini_jeito || 'narrador') + ', natural e expressivo'; }
// Áudio longo demais para o texto = o Gemini falou mais do que devia (leu a instrução, repetiu). As vozes do robô falam
// de 2,2 a 3 palavras por segundo; 3 s de folga para as pausas. Barrado, a história passa para a próxima voz da fila.
function audioDemais(textos, duracaoTotal) {
  const palavras = textos.join(' ').split(/\s+/).filter(Boolean).length;
  return duracaoTotal > palavras / 2 + 3;   // 26/12/2026: era 1,5; dois vídeos só com narrador passaram com a instrução lida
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
        ? await m.gemini(blocos, Object.assign({}, cfg, { voz_gemini_modelo: modelo, voz_gemini_estilo: estiloGemini(g.chave), voz_gemini_estilo_curto: estiloCurto(g.chave), voz_gemini_roteiro: true }), sub, v.gemini)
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
  // estilo do desenho (24/12/2026, historias/estilos.py): roda sem repetir os últimos; "normal" é o de sempre
  const juiza = (pauta.roteiro || {}).template === jz.TEMPLATE;   // a balança-juíza tem desenho 3D próprio; a reserva dela é o 2D normal
  pauta.estilo_historia = juiza ? 'normal' : estiloDaHistoria(pauta, cfg);
  fs.writeFileSync(roteiro, JSON.stringify(Object.assign({}, pauta.roteiro, { estilo: pauta.estilo_historia, bonecos: cfgHist(cfg).bonecos || 'novo' })));
  const destino = path.join(pasta, pauta.id + '.mp4');
  const py = process.env.PYTHON || 'python3';
  const arqFalas = path.join(pasta, 'falas.json'), arqVozes = path.join(pasta, 'vozes.json');
  execFileSync(py, [RENDER, '--falas', roteiro, arqFalas], { encoding: 'utf8' });
  const { vozes, motor } = await gravarVozes(JSON.parse(fs.readFileSync(arqFalas, 'utf8')), cfg, pasta);
  c.log('vozes da história: ' + motor);
  let pronto = false;
  if (juiza && vozes) {
    try {
      const arqGente = path.join(pasta, 'gente.json');
      execFileSync(py, [RENDER, '--gente', roteiro, arqGente], { encoding: 'utf8' });
      await jz.filmar(pauta.roteiro, vozes, JSON.parse(fs.readFileSync(arqGente, 'utf8')), pasta, destino);
      pauta.estilo_historia = 'balanca'; pronto = true;
    } catch (e) {
      c.log('AVISO: a filmagem da balança-juíza falhou; a história sai no desenho 2D. Motivo: ' + e.message.slice(0, 300));
      await c.telegram('⚠️ ' + pauta.id + ': a filmagem 3D da balança-juíza falhou (' + e.message.slice(0, 200) + '). A história sai no desenho 2D.').catch(() => {});
    }
  }
  if (!pronto) {
  const args = [RENDER, roteiro, destino];
  if (vozes) { fs.writeFileSync(arqVozes, JSON.stringify(vozes)); args.push(arqVozes); }
  c.log('desenhando a história (historias/render.py)');
  const saida = execFileSync(py, args,
    { encoding: 'utf8', env: Object.assign({}, process.env, { HISTORIAS_CACHE: path.join(pasta, 'cache') }), maxBuffer: 20 * 1024 * 1024, timeout: 50 * 60000 });   // até 25 min são da filmagem 3D
  if (saida.includes('AVISO: as cenas 3D falharam')) { c.log(saida.split('\n').find(l => l.startsWith('AVISO'))); pauta.estilo_historia = 'normal'; }
  c.log(saida.trim().split('\n').slice(-2).join(' | '));
  }
  const vol = normalizarVolume(destino);
  c.log('volume: ' + vol.antes.toFixed(1) + ' LUFS → ' + vol.alvo + ' LUFS');
  const h = cfgHist(pauta.roteiro.curta ? cfgCurta(cfg) : cfg);
  const checagem = require('./video').conferir(destino, Object.assign({}, cfg, { duracao_min_seg: h.duracao_min_seg - 1,   // 1 s de folga (21/12/2026: um vídeo de 44,8 s foi barrado com mínimo de 45)
    duracao_max_seg: h.duracao_max_seg, duracao_folga_seg: 5 }));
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
function todasAsPautas() {
  if (!fs.existsSync(c.ARQ.pautas)) return [];
  return fs.readdirSync(c.ARQ.pautas).filter(a => a.endsWith('.json')).map(a => c.lerJson(path.join(c.ARQ.pautas, a), null)).filter(Boolean);
}
function pautasDoDia(publicarEm) {
  return todasAsPautas().filter(p => p.tipo === 'historia' && p.edicao && p.edicao.publicar_em === publicarEm && p.status !== 'descartada');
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
    // rodada da noite: só completa o estoque (robo/reserva.js); a história do dia não muda
    const paraReserva = process.env.RESERVA === 'true';
    if (paraReserva && !rsv.faltaReserva(cfg, todasAsPautas(), agora)) { c.log('estoque de reserva completo (ou desligado): nada a fazer'); return; }
    const edicao = paraReserva ? { nome: 'reserva', texto: 'reserva', publicar_em: null } : edicaoDaHistoria(cfg, agora);
    // olha o HORÁRIO, não só o dia: no teste das 19h há duas histórias no mesmo dia, uma às 12h e outra às 19h
    if (!paraReserva && pautasDoDia(edicao.publicar_em).length) { c.log('já existe história para ' + edicao.publicar_em); return; }
    const { id, pauta, avisos } = await escreverPauta(cfg, edicao, paraReserva, agora);
    fs.writeFileSync(ARQ_ULTIMA, id);
    if (pauta.status === 'aprovada') {
      await c.telegram((paraReserva ? '🧯 História de reserva escrita e aprovada pelo editor. O vídeo fica guardado e só sai se um horário ficar vazio.\n\n'
        : '🤖 Editor aprovou a história do dia. O vídeo vem a seguir; sai às ' + h.publica + '.\n\n') + textoDaHistoria(pauta) +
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

// A história das 19h do teste (robo/teste19.js, chamada pelo pautas.js). Lança erro se não der: quem chama usa a reserva ou o debate.
async function fazerHistoria19(cfg, pautas, edicao, agora = new Date()) {
  const { pauta, avisos } = await escreverPauta(cfg, Object.assign({}, edicao, { nome: t19.NOME }), false, agora, true);
  await c.telegram('🕖 Teste das 19h: editor aprovou a história. O vídeo vem a seguir; sai ' + ag.diaHoraBR(edicao.publicar_em) + '.\n\n' + textoDaHistoria(pauta) +
    (avisos.length ? '\n\nℹ️ ' + avisos.join(' · ') : '')).catch(e => c.log('Telegram: ' + e.message));
  if (pauta.status === 'aprovada' && !(await c.dispararWorkflow('producao.yml', {}))) await c.avisarErro('história das 19h — chamar a produção', 'a pauta ' + pauta.id +
    ' foi aprovada, mas não consegui começar a produção. Abra a aba Actions, escolha "Produzir vídeo" e clique em "Run workflow".');
  return pauta;
}

// Escolhe o template e a ideia, escreve com a IA, confere e grava a pauta. Vale para a das 12h, a de reserva e a das 19h (teste).
async function escreverPauta(cfg, edicao, paraReserva, agora, das19 = false) {
    const h = cfgHist(cfg), todos = lerRegistros();
    // cada horário tem o seu rodízio: num rodízio só, com 4 templates e 2 por dia, as 12h ficariam sempre com os mesmos 2
    const registros = todos.filter(x => !!x.teste_19h === das19);
    // as duas histórias do dia não repetem template nem tema
    const outras = edicao.publicar_em && t19.noPeriodo(cfg, t19.diaBR(edicao.publicar_em)) ? t19.outrasDoDia(todasAsPautas(), edicao.publicar_em) : [];
    const template = process.env.TEMPLATE && TEMPLATES.includes(process.env.TEMPLATE) ? process.env.TEMPLATE : escolherTemplate(cfg, registros, outras.map(p => p.template));
    const usados = todos.slice(-(t19.noPeriodo(cfg, t19.diaBR(agora.toISOString())) ? 2 : 1) * h.memoria).map(x => x.titulo + (x.resumo ? ' — ' + x.resumo : ''));
    // lista do template acabando? o robô gera premissas novas a partir das métricas (se falhar, segue)
    try {
      const rb = await reabastecerBanco(cfg, todos);
      if (rb.novas.length) c.log('banco de histórias reabastecido: ' + rb.novas.length + ' premissas novas (' + Object.keys(rb.cotas).join(', ') + ')');
    } catch (e) { c.log('reabastecer o banco de histórias falhou (a história segue): ' + e.message.slice(0, 200)); }
    const banco = lerBanco();
    const ideias = ideiasDoBanco(banco, template, todos).filter(x => !outras.some(o => r.mesmoAssunto(x, o.tema || ''))).slice(0, COM_LEI.includes(template) ? 3 : 1);
    const t = h.teste_curtas, planejada = !das19 && ehCurta(cfg, template, edicao.publicar_em, registros);
    // a repescagem (a 1ª rodada falhou) vai direto no tamanho normal: aí o que importa é o dia não ficar sem história
    const escreveCurta = planejada && process.env.REPESCAGEM !== 'true';
    // "emTeste": planejada curta ou normal; fora do período do teste (ou reserva) nada é anotado
    const emTeste = !das19 && !!edicao.publicar_em && !!t && [0, 1].some(i => ehCurta(cfg, template, edicao.publicar_em, Array(i).fill({ template, teste_curta: false })));
    if (emTeste) c.log('teste das histórias curtas: esta é ' + (escreveCurta ? 'CURTA (30 a 40 s)' : planejada ? 'normal (era curta, mas é repescagem)' : 'normal'));
    c.log('história de ' + (edicao.publicar_em || 'reserva') + ': template ' + template + (ideias.length ? ' · ideia do banco: ' + ideias[0] : ' · sem ideia no banco (a IA inventa)'));
    let feita = await criarHistoria(cfg, template, usados, ideias, {}, escreveCurta);
    if (t19.mesmoTema({ tema: feita.k.titulo, roteiro: feita.k }, outras)) {
      c.log('a história repetiu o tema da outra do dia ("' + feita.k.titulo + '"): escrevendo outra, sem ideia do banco');
      feita = await criarHistoria(cfg, template, usados.concat(feita.k.titulo + ' — ' + feita.k.descricao.slice(0, 120)), [], {}, escreveCurta);
    }
    const { k, avisos, tentativas, ideia } = feita;
    if (t19.mesmoTema({ tema: k.titulo, roteiro: k }, outras)) throw new Error('a história repetiu o tema da outra do mesmo dia ("' + k.titulo + '")');
    // a das 19h usa números a partir de 19: a das 12h roda em outra fila e as duas podem estar escrevendo ao mesmo tempo
    let numero = require('./pautas').proximoNumero(agora);
    if (das19) numero = Math.max(19, numero);
    const id = c.novoId(numero, agora);
    const pauta = montarPauta(k, id, edicao, cfg, agora);
    if (avisos.length) pauta.alertas = avisos;
    if (das19) pauta.teste_19h = true;   // marca do teste: vai também para as métricas
    c.salvarJson(path.join(c.ARQ.pautas, id + '.json'), pauta);
    c.acrescentarJsonl(ARQ_HIST, { data: agora.toISOString(), id, template, titulo: k.titulo, resumo: k.descricao.slice(0, 120), tentativas, ...(emTeste ? { teste_curta: planejada, saiu_curta: !!k.curta } : {}), ...(ideia ? { ideia_banco: ideia } : {}), ...(das19 ? { teste_19h: true } : {}) });
    return { id, pauta, avisos };
}

if (require.main === module) principal();
module.exports = { fazerHistoria19, redatorDaHistoria, ESTILOS_HISTORIA, estiloDaHistoria, lugaresRecentes, normalizarVolume, medirVolume, VOLUME, cfgModeloHistoria, lerBanco, lerArquivoBanco, ideiaDoBanco, restantesPorTemplate, desempenhoHistorias, filtrarIdeias, reabastecerBanco, CAT, TEMPLATES, cfgHist, escolherTemplate, edicaoDaHistoria, pedidoDaHistoria, validarHistoria, estimarDuracao,
  montarPauta, textoDaHistoria, legendaHistoria, AVISO_FICCAO, produzirHistoria, assistirHistoria, decidirVideoHistoria, SCHEMA, schemaDaHistoria, pedidoDeCorrecao, respostaRuim, MAX_PENA,
  numerosDosArtigos, recortarArtigos, checarLei, criarHistoria, escreverHistoria, ehCurta, cfgCurta, pelaMetade, semRepetidas, encurtarPena,
  cortarNaPalavra, dilemaNoComeco, OBJETOS, MAX_OPCAO, gravarVozes, agruparFalas, vozDaChave, estiloGemini, estiloCurto, audioDemais };
