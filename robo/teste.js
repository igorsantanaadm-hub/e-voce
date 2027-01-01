// ✅ Testes do Robô E Você? — rodam sem internet e sem chaves. Rodar: npm test
// Se um teste falhar, o workflow para antes de rodar o robô.
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const c = require('./comum');
const r = require('./regras');
const agd = require('./agenda');
const k = require('./cliques');
const pa = require('./pautas');
const pr = require('./producao');
const vz = require('./voz');
const v = require('./visual');
const ft = require('./fotos');
const rt = require('./rotina');

let n = 0;
const t = (nome, f) => { f(); n++; console.log('✅ ' + nome); };
require('./cotas').CONFIG.ligado = false;   // os testes nunca mexem no dados/cotas.json de verdade
// Os testes do MOTOR (herdados do Giro 60) usam o formato de giro (2 edições, 3 a 5 notícias, 1 cena cada, 30 a 75 s):
// assim testam a lógica, não o formato do canal. O formato de verdade do E Você? é testado à parte, com cfgReal.
const cfgReal = c.lerConfig();
const cfg = { ...cfgReal, edicoes: [{ nome: 'manhã', publica: '07:30' }, { nome: 'noite', publica: '18:30' }],
  validade_horas: 9, youtube_categoria: '25', duracao_min_seg: 30, duracao_max_seg: 75,
  noticias_por_giro: 5, noticias_minimo: 3, cenas_por_noticia: 1,
  formato: 'classico' };   // 17/12/2026: os roteiros de exemplo do motor são do formato de giro (a trava do formato não vale aqui)

// ------------------------------------------------------------------ um giro de exemplo (3 notícias)
const fonte = (n, dominio, titulo, trecho) => ({ n, dominio, url: 'https://' + dominio + '/materia-' + n, titulo, trecho, completo: '' });
function noticiaTeste(num, editoria, assunto, fontes) {
  return { n: num, manchete: assunto, veiculo: 'g1', link: 'https://g1.globo.com/x', assunto, editoria, nota: 8, fontes,
    checagem: { fato_central: assunto + '.', ressalvas: '', lados: '', data_do_fato: 'hoje', veredito: 'PASSA', motivo: '',
      afirmacoes: [{ texto: assunto, status: 'CONFIRMADO', fontes: fontes.map(f => f.n) }] } };
}
function pautaTeste() {
  const noticias = [
    noticiaTeste(1, 'economia', 'Inflação de outubro fica em 0,4%', [fonte(1, 'g1.globo.com', 'Inflação de outubro é de 0,4%', 'O IPCA subiu 0,4% em outubro, segundo o IBGE.'),
      fonte(2, 'folha.uol.com.br', 'IPCA de outubro: 0,4%', 'A inflação oficial ficou em 0,4% no mês.')]),
    noticiaTeste(2, 'política', 'Senado aprova projeto da reforma do setor elétrico', [fonte(1, 'agenciabrasil.ebc.com.br', 'Senado aprova reforma elétrica', 'Placar de 52 a 18.'),
      fonte(2, 'senado.leg.br', 'Plenário aprova reforma do setor elétrico', 'O projeto teve 52 votos favoráveis.')]),
    noticiaTeste(3, 'esportes', 'Seleção vence amistoso por 2 a 0', [fonte(1, 'ge.globo.com', 'Seleção vence por 2 a 0', 'Gols no segundo tempo.'),
      fonte(2, 'cnnbrasil.com.br', 'Brasil bate rival por 2 a 0', 'Vitória no amistoso.')]),
  ];
  return {
    id: 'E261124-1', criada_em: '2026-11-24T08:37:00.000Z', status: 'aguardando', categoria: 'giro',
    edicao: { nome: 'manhã', texto: '07:30', publicar_em: '2026-11-24T10:30:00.000Z' }, vence_em: '2026-11-24T17:37:00.000Z',
    tema: 'teste', noticias, duracao_estimada: 50, alertas: [], historico: [],
    roteiro: {
      gancho_fala: 'Inflação desacelera: zero vírgula quatro por cento em outubro.', gancho_tela: 'Giro da manhã',
      cenas: [
        { noticia: 1, editoria: 'economia', fala: 'A inflação de outubro ficou em zero vírgula quatro por cento, segundo o IBGE. É a menor taxa para o mês em três anos.', tela: 'Inflação de outubro: 0,4%', imagem_prompt: 'supermarket shelves prices' },
        { noticia: 2, editoria: 'política', fala: 'O Senado aprovou a reforma do setor elétrico por cinquenta e dois votos a dezoito. O texto segue para a Câmara.', tela: 'Senado aprova reforma elétrica', imagem_prompt: 'power lines sunset' },
        { noticia: 3, editoria: 'esportes', fala: 'A seleção brasileira venceu o amistoso por dois a zero, com gols no segundo tempo.', tela: 'Seleção vence por 2 a 0', imagem_prompt: 'soccer stadium night' },
      ],
      fechamento_fala: r.FECHAMENTO_FALA, fechamento_tela: r.FECHAMENTO_TELA,
      titulo: 'Inflação desacelera e Senado aprova reforma | E Você?', descricao: 'As principais notícias desta terça em 60 segundos.',
      pergunta: 'Qual notícia de hoje mais afeta você? 👇', hashtags: ['noticias', 'economia', 'brasil'],
    },
  };
}


t('fábrica: as medidas viram avisos em português; vídeo bom não avisa nada; falha na medição não atrapalha', () => {
  const f = require('./fabrica');
  const bom = { inicio: { medio: 90, max: 250 }, fim: { medio: 60, max: 250 }, parados: [], lufs: -14.3, pico: -2 };
  assert.deepStrictEqual(f.frases(bom), []);
  const ruim = f.frases({ inicio: { medio: 16, max: 31 }, fim: { medio: 16, max: 16 }, parados: [{ inicio: 3, duracao: 6.5 }], lufs: -20, pico: 0.5 }).join(' | ');
  for (const t of ['começa com a tela preta', 'termina com a tela preta', 'parada por 6,5 s', '-20,0 LUFS', 'estourando']) assert.ok(ruim.includes(t), t);
  // parado até o fim: o ffmpeg só escreve o começo
  assert.deepStrictEqual(f.lerParados('freeze_start: 1\nfreeze_duration: 5.5\nfreeze_end: 6.5\nfreeze_start: 20', 27), [{ inicio: 1, duracao: 5.5 }, { inicio: 20, duracao: 7 }]);
  assert.deepStrictEqual(f.lerParados('freeze_start: 24', 27), [], 'menos de 5 s não conta');
  assert.deepStrictEqual(f.avisos('/nao/existe.mp4'), []);
});
t('vigia: produção e cliques chamam outra rodada igual e derrubam a travada (no máximo 2 extras)', () => {
  const ler = a => require('js-yaml').load(fs.readFileSync(path.join(__dirname, '..', '.github', 'workflows', a), 'utf8'));
  for (const [arq, job, passo] of [['producao.yml', 'video', 'Produzir o vídeo'], ['cliques.yml', 'cliques', 'Ler e processar os cliques']]) {
    const w = ler(arq), vg = w.jobs.vigia;
    assert.ok(vg && !vg.needs, arq + ': o vigia roda ao lado da rodada');
    assert.ok(/tentativa \|\| 0\) < 2/.test(vg.if), arq + ': no máximo 2 extras');
    const run = vg.steps.map(s2 => s2.run || '').join('\n');
    assert.ok(!/npm/.test(run));
    assert.ok(run.includes('select(.name == "' + job + '")') && w.jobs[job], arq + ': o vigia procura o job certo');
    assert.ok(run.includes('"' + passo + '"') && w.jobs[job].steps.some(s2 => s2.name === passo), arq + ': o nome do passo tem de bater');
    assert.ok(run.indexOf('force-cancel') > run.indexOf('dispatches'), 'chama a nova antes de derrubar');
  }
  const pr = ler('producao.yml');
  assert.strictEqual(pr.on.workflow_dispatch.inputs.tentativa.default, 0);
  const env = pr.jobs.vigia.steps[0].env, runPr = pr.jobs.vigia.steps[0].run;
  assert.ok(/inputs\[pauta\]=\$PAUTA/.test(runPr) && /inputs\[teste\]=\$TESTE/.test(runPr) && env.PAUTA === '${{ inputs.pauta }}', 'a produção repetida é a mesma (mesma pauta)');
  const cq = ler('cliques.yml');
  assert.ok(/event_type="\$TIPO"/.test(cq.jobs.vigia.steps[0].run) && cq.on.repository_dispatch.types.includes('telegram'), 'cliques: repete o mesmo tipo de chamado');
});

// ================================================================== GitHub congelando no npm (14/12/2026)
t('workflows: o npm só roda se o cache das dependências faltar (14/12/2026: o GitHub congelava no npm)', () => {
  const pasta = path.join(__dirname, '..', '.github', 'workflows');
  for (const f of fs.readdirSync(pasta).filter(x => x.endsWith('.yml'))) {
    const txt = fs.readFileSync(path.join(pasta, f), 'utf8');
    assert.ok(!/npm test/.test(txt.replace(/#.*$/gm, '')), f + ': testes com node robo/teste.js, não npm test');
    assert.ok(!/cache: npm/.test(txt), f + ': o cache é da pasta node_modules, não do npm');
    for (const linha of txt.split('\n').filter(l => /npm ci/.test(l)))
      assert.ok(/bash ferramentas\/instalar\.sh \|\| npm ci/.test(linha), f + ': npm ci só se o instalador sem npm falhar');
    if (/npm ci/.test(txt)) assert.ok(/path: node_modules/.test(txt), f + ': falta o passo que recupera o node_modules');
  }
});

t('vigia: pauta e história chamam outra rodada e derrubam a travada (no máximo 2 extras, nunca no botão manual)', () => {
  for (const [arq, job, passo, ev] of [['pautas.yml', 'pautas', 'Montar o giro', 'largada'],
    ['historias.yml', 'historia', 'Escrever a história (IA + conferência do código + editor)', 'historia']]) {
    const w = require('js-yaml').load(fs.readFileSync(path.join(__dirname, '..', '.github', 'workflows', arq), 'utf8'));
    const vg = w.jobs.vigia;
    assert.ok(vg && !vg.needs, arq + ': o vigia roda ao lado da rodada');
    assert.ok(/workflow_dispatch/.test(vg.if) && /tentativa \|\| 0\) < 2/.test(vg.if));
    const run = vg.steps.map(s2 => s2.run || '').join('\n');
    assert.ok(!/npm/.test(run));
    assert.ok(run.includes('select(.name == "' + job + '")') && w.jobs[job], arq + ': o vigia procura o job certo');
    assert.ok(run.includes('"' + passo + '"') && w.jobs[job].steps.some(s2 => s2.name === passo), arq + ': o nome do passo tem de bater');
    assert.ok(run.indexOf('dispatches') < run.indexOf('force-cancel'), 'chama a nova antes de derrubar');
    assert.ok(run.includes('event_type=' + ev) && w.on.repository_dispatch.types.includes(ev), arq + ': o workflow atende o chamado do vigia');
  }
});

// ================================================================== configuração e datas
t('config.yml: tem os campos que o robô precisa', () => {
  for (const campo of ['modelo', 'edicoes', 'validade_horas', 'noticias_por_giro', 'noticias_minimo', 'candidatas_checadas', 'editorias',
    'fontes', 'duracao_min_seg', 'duracao_max_seg', 'palavras_proibidas'])
    assert.ok(cfgReal[campo] !== undefined, 'falta "' + campo + '" no config.yml');
  assert.ok(cfgReal.editorias.length >= 4, 'poucas editorias');
  assert.ok(cfgReal.fontes.length >= 3 && cfgReal.fontes.every(f => f.nome && (f.url || f.busca)), 'fonte de notícia sem nome ou sem url/busca');
  assert.ok(cfgReal.noticias_minimo <= cfgReal.noticias_por_giro && cfgReal.noticias_por_giro <= cfgReal.candidatas_checadas);
  assert.ok(cfgReal.duracao_min_seg < cfgReal.duracao_max_seg, 'duração mínima maior que a máxima');
  for (const e of cfgReal.edicoes) assert.match(String(e.publica), /^\d{2}:\d{2}$/, 'horário da edição ' + e.nome + ' fora do formato HH:MM');
});

t('ID do giro: padrão G<AAMMDD>-<n> no dia de Brasília', () => {
  assert.strictEqual(c.novoId(2, new Date('2026-11-20T15:00:00Z')), 'E261120-2');
  assert.strictEqual(c.novoId(1, new Date('2026-11-21T01:30:00Z')), 'E261120-1');   // 22h30 do dia 20 em Brasília
  assert.ok(c.ID_VALIDO.test('E261120-12'));
  assert.ok(!c.ID_VALIDO.test('S261120-1') && !c.ID_VALIDO.test('../segredo'));
});

t('datas: formato brasileiro', () => {
  assert.strictEqual(c.dataBR(new Date('2026-11-20T15:00:00Z')), '20/11/2026');
  assert.strictEqual(c.horaBR(new Date('2026-11-20T15:07:00Z')), '12h07');
});

t('JSONL: grava, lê e pula linha estragada sem travar', () => {
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'giro-'));
  const arq = path.join(pasta, 'dados', 'teste.jsonl');
  assert.deepStrictEqual(c.lerJsonl(arq), []);
  c.acrescentarJsonl(arq, { id: 'E261120-1', assunto: 'inflação' });
  fs.appendFileSync(arq, '{isso não é json\n');
  c.acrescentarJsonl(arq, { id: 'E261120-2', assunto: 'Senado' });
  const linhas = c.lerJsonl(arq);
  assert.strictEqual(linhas.length, 2);
  assert.strictEqual(linhas[1].assunto, 'Senado');
  fs.rmSync(pasta, { recursive: true, force: true });
});

t('Telegram: mensagem longa é dividida em partes de até 3900 caracteres, sem cortar linha', () => {
  const texto = Array(100).fill('x'.repeat(100)).join('\n');
  const partes = c.dividirMensagem(texto);
  assert.ok(partes.length >= 3);
  for (const p of partes) assert.ok(p.length <= 3900);
  assert.strictEqual(partes.join('\n'), texto);
});

t('Telegram: campo vazio não vai no envio de arquivo (vídeo aprovado pelo editor ia com botões "undefined", 02/12)', () => {
  const campos = c.camposDoFormulario({ caption: 'oi', duration: 48, reply_markup: undefined, thumb: null,
    teclado: { inline_keyboard: [[{ text: 'ok', callback_data: 'x' }]] } });
  assert.deepStrictEqual(campos.map(x => x[0]), ['caption', 'duration', 'teclado']);
  assert.strictEqual(campos[1][1], '48');
  assert.strictEqual(JSON.parse(campos[2][1]).inline_keyboard[0][0].text, 'ok');
  assert.ok(!campos.some(([, v]) => v === 'undefined' || v === 'null'));
});

t('segredo: falta de segredo dá erro claro (sem mostrar valor nenhum)', () => {
  delete process.env.SEGREDO_QUE_NAO_EXISTE;
  assert.throws(() => c.segredo('SEGREDO_QUE_NAO_EXISTE'), /falta o segredo SEGREDO_QUE_NAO_EXISTE/);
});

// ================================================================== edições e agenda
t('edições: pautas das 5h37 são da manhã (7h30); das 15h37 são da noite (18h30)', () => {
  const manha = agd.edicaoDaRodada(cfg, new Date('2026-11-24T08:37:00Z'));      // 5h37 de Brasília
  assert.deepStrictEqual([manha.nome, manha.publicar_em], ['manhã', '2026-11-24T10:30:00.000Z']);
  const noite = agd.edicaoDaRodada(cfg, new Date('2026-11-24T18:37:00Z'));      // 15h37
  assert.deepStrictEqual([noite.nome, noite.publicar_em], ['noite', '2026-11-24T21:30:00.000Z']);
  const tarde = agd.edicaoDaRodada(cfg, new Date('2026-11-25T00:00:00Z'));      // 21h: a próxima é a manhã de amanhã
  assert.deepStrictEqual([tarde.nome, tarde.publicar_em], ['manhã', '2026-11-25T10:30:00.000Z']);
});

t('E Você?: um debate por dia, pautas das 16h37 publicam às 19h; um tema contado em até 4 partes', () => {
  const e = agd.edicaoDaRodada(cfgReal, new Date('2026-11-24T19:37:00Z'));      // 16h37 de Brasília
  assert.deepStrictEqual([e.nome, e.publicar_em], ['dia', '2026-11-24T22:00:00.000Z']);
  assert.strictEqual(cfgReal.noticias_minimo, 1);
  const p = pautaTeste();
  const parte = (n, fala) => ({ noticia: n, fala, tela: fala, imagens: ['empty parliament chamber'] });
  const k = pa.arrumarRoteiro({ gancho_fala: 'x', cenas: [parte(1, 'o fato'), parte(1, 'quem defende'), parte(1, 'quem critica'),
    parte(1, 'e você?'), parte(1, 'quinta parte sobra'), parte(9, 'inventada')] }, p.noticias, r.serieDaEdicao('dia'), cfgReal.cenas_por_noticia);
  assert.deepStrictEqual(k.cenas.map(x => x.fala), ['o fato', 'quem defende', 'quem critica', 'e você?']);
  assert.strictEqual(k.serie, 'Debate do dia');
});

t('agenda: entende horário escrito no fuso de Brasília', () => {
  const agora = new Date('2026-11-20T15:00:00Z');   // sexta 20/11, 12h00 de Brasília
  assert.strictEqual(agd.interpretarHorario('19h', agora).iso, '2026-11-20T22:00:00.000Z');
  assert.strictEqual(agd.interpretarHorario('9h', agora).iso, '2026-11-21T12:00:00.000Z');
  assert.strictEqual(agd.interpretarHorario('amanhã 8h30', agora).iso, '2026-11-21T11:30:00.000Z');
  assert.strictEqual(agd.interpretarHorario('25/12 9:15', agora).iso, '2026-12-25T12:15:00.000Z');
  assert.ok(agd.interpretarHorario('qualquer hora', agora).erro);
  assert.ok(agd.interpretarHorario('31/02 9h', agora).erro);
});

t('agenda: próximo horário de edição livre pula o que já está agendado', () => {
  const agora = new Date('2026-11-24T12:00:00Z');   // 9h: a manhã já passou
  const noite = agd.proximoLivre(cfg, [], agora);
  assert.strictEqual(noite, '2026-11-24T21:30:00.000Z');
  assert.strictEqual(agd.proximoLivre(cfg, [noite], agora), '2026-11-25T10:30:00.000Z');
  assert.strictEqual(agd.quandoHora(7, agora, 30), '2026-11-25T10:30:00.000Z');
});

// ================================================================== coleta e regras de checagem
t('feed do UOL: data em português e acento em ISO-8859-1 (antes o feed inteiro era ignorado)', () => {
  const rg = require('./regras');
  const item = d => '<item><title><![CDATA[Preço à vista]]></title><link><![CDATA[https://noticias.uol.com.br/a.htm]]></link><pubDate>' + d + '</pubDate></item>';
  const lido = d => (rg.lerRss(item(d), 'UOL Notícias')[0] || {}).data;
  assert.strictEqual(lido('Seg, 21 Dez 2026 22:04:21 -0300'), Date.parse('2026-12-22T01:04:21Z'));
  assert.strictEqual(lido('Sáb, 05 Set 2026 10:00:00 -0300'), Date.parse('2026-09-05T13:00:00Z'));
  for (const m of ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez']) assert.ok(lido('Ter, 02 ' + m + ' 2026 10:00:00 -0300'), m);
  assert.strictEqual(lido('Mon, 21 Dec 2026 22:04:21 GMT'), Date.parse('2026-12-21T22:04:21Z'), 'inglês continua igual');
  assert.strictEqual(lido('2026-12-21T22:04:21Z'), Date.parse('2026-12-21T22:04:21Z'));
  assert.strictEqual(lido('sem data'), undefined);
});
t('RSS: lê título, link, data e veículo; tira " - Veículo" do título e pula rede social', () => {
  const xml = '<rss><channel>' +
    '<item><title>Senado aprova reforma &amp; segue &#8220;rápido&#8221; - g1</title><link>https://g1.globo.com/a</link>' +
    '<pubDate>Tue, 24 Nov 2026 08:00:00 GMT</pubDate><source url="https://g1.globo.com">g1</source></item>' +
    '<item><title><![CDATA[Dólar cai 1%]]></title><link>https://x.com/b</link><pubDate>Tue, 24 Nov 2026 07:00:00 GMT</pubDate><source>X</source></item>' +
    '<item><title>Sem data</title><link>https://a.com</link></item></channel></rss>';
  const itens = r.lerRss(xml, 'Feed');
  assert.strictEqual(itens.length, 1);
  assert.strictEqual(itens[0].titulo, 'Senado aprova reforma & segue “rápido”');
  assert.strictEqual(itens[0].veiculo, 'g1');
  assert.strictEqual(itens[0].dominioVeiculo, 'g1.globo.com', 'o site do veículo vem do <source url>: é o que a regra de fontes usa');
  assert.ok(r.ehReconhecido(itens[0].dominioVeiculo));
  assert.strictEqual(itens[0].data, Date.parse('2026-11-24T08:00:00Z'));
});

t('coleta: rodízio entre os feeds (um feed grande não toma todas as vagas)', () => {
  assert.deepStrictEqual(r.intercalar([['a1', 'a2', 'a3'], ['b1'], [], ['c1', 'c2']]), ['a1', 'b1', 'c1', 'a2', 'c2', 'a3']);
  assert.deepStrictEqual(r.intercalar([]), []);
});

t('coleta: coluna, horóscopo e publicidade nunca viram notícia', () => {
  assert.ok(r.naoENoticia('VÍDEOS: Bom Dia DF de terça-feira'));
  assert.ok(r.naoENoticia('Horóscopo do dia: veja o seu signo'));
  assert.ok(r.naoENoticia('Opinião: o governo errou'));
  assert.ok(r.naoENoticia('Conteúdo patrocinado: conheça o novo carro'));
  assert.ok(!r.naoENoticia('Senado aprova reforma do setor elétrico'));
});

t('sites: redes sociais não contam; .gov.br e .leg.br são oficiais; subdomínios contam como 1 veículo', () => {
  assert.ok(r.naoConta('pt.wikipedia.org') && r.naoConta('instagram.com') && !r.naoConta('g1.globo.com'));
  assert.ok(r.naoConta('bcharts.com.br', ['bcharts.com.br']));
  assert.ok(r.ehOficial('www12.senado.leg.br') && r.ehOficial('agenciagov.ebc.gov.br') && r.ehOficial('ibge.gov.br'));
  assert.ok(!r.ehOficial('g1.globo.com'));
  assert.strictEqual(r.grupoSite('g1.globo.com'), r.grupoSite('oglobo.globo.com'));
  assert.strictEqual(r.nomeVeiculo('www.folha.uol.com.br'), 'Folha');
  assert.strictEqual(r.nomeVeiculo('ge.globo.com'), 'ge');
});

t('checagem: 2 veículos independentes confirmam; 1 veículo só rebaixa e derruba o fato central', () => {
  // 28/12/2026: R7 (fora da lista de fontes únicas confiáveis) em 2 sites do mesmo grupo ainda é 1 veículo só
  const fontes = [fonte(1, 'r7.com', 'A', 'texto um'), fonte(2, 'noticias.r7.com', 'B', 'texto dois'), fonte(3, 'folha.uol.com.br', 'C', 'texto três'), fonte(4, 'g1.globo.com', 'D', 'texto quatro')];
  const so1 = r.aplicarRegras({ veredito: 'PASSA', afirmacoes: [{ texto: 'x', status: 'CONFIRMADO', fontes: [1, 2] }] }, fontes);
  assert.strictEqual(so1.afirmacoes[0].status, 'FONTE ÚNICA');
  assert.strictEqual(so1.veredito, 'NÃO PUBLICAR');
  const dois = r.aplicarRegras({ veredito: 'PASSA', afirmacoes: [{ texto: 'x', status: 'CONFIRMADO', fontes: [4, 3] }] }, fontes);
  assert.strictEqual(dois.veredito, 'PASSA');
  assert.deepStrictEqual(dois.afirmacoes[0].veiculos, ['g1', 'Folha']);
});

t('checagem: 2 veículos independentes com o mínimo de RECONHECIDOS do config; site desconhecido nunca confirma sozinho', () => {
  const fontes = [fonte(1, 'g1.globo.com', 'A', 'um'), fonte(2, 'oglobo.globo.com', 'B', 'dois'), fonte(3, 'agendadopoder.com.br', 'C', 'três'),
    fonte(4, 'folha.uol.com.br', 'D', 'quatro'), fonte(5, 'vietnam.vn', 'E', 'cinco')];
  const caso = (ns, minimo) => r.aplicarRegras({ veredito: 'PASSA', afirmacoes: [{ texto: 'x', status: 'CONFIRMADO', fontes: ns }] }, fontes, [], minimo);
  // valem em qualquer configuração
  assert.strictEqual(caso([3, 5]).veredito, 'NÃO PUBLICAR', '2 sites desconhecidos não confirmam');
  assert.strictEqual(caso([1, 2]).afirmacoes[0].independentes, 1, 'g1 + O Globo são o mesmo grupo: 1 veículo só');
  assert.strictEqual(caso([1, 2]).veredito, 'PASSA', '…mas é fonte única confiável (28/12/2026)');
  assert.strictEqual(caso([1, 4]).veredito, 'PASSA', 'g1 + Folha confirmam');
  assert.strictEqual(caso([1, 4, 5]).afirmacoes[0].reconhecidos, 2);
  // padrão (26/11): 1 reconhecido + outro veículo independente confirma
  assert.strictEqual(caso([1, 2, 3]).veredito, 'PASSA', 'globo + outro site independente: com mínimo 1, passa');
  // rigor máximo (config veiculos_reconhecidos_minimo: 2)
  assert.strictEqual(caso([1, 2, 3], 2).veredito, 'NÃO PUBLICAR', 'com mínimo 2, precisa de 2 grupos reconhecidos');
  assert.strictEqual(cfg.veiculos_reconhecidos_minimo, 1);
  const comExtra = r.aplicarRegras({ veredito: 'PASSA', afirmacoes: [{ texto: 'x', status: 'CONFIRMADO', fontes: [1, 3] }] }, fontes, ['agendadopoder.com.br']);
  assert.strictEqual(comExtra.veredito, 'PASSA', 'veículo acrescentado em config.yml → veiculos_extras passa a contar');
  assert.ok(r.ehReconhecido('www.reuters.com') && !r.ehReconhecido('mancheterio.com.br'));
});

t('fontes para o público: só veículos reconhecidos ou oficiais aparecem (site desconhecido conta, mas não aparece)', () => {
  const fontes = [fonte(1, 'vietnam.vn', 'A', 'um'), fonte(2, 'exame.com', 'B', 'dois'), fonte(3, 'noticias.uol.com.br', 'C', 'três')];
  const checagem = { afirmacoes: [{ status: 'CONFIRMADO', fontes: [1, 2, 3] }] };
  assert.deepStrictEqual(r.fontesParaMostrar(checagem, fontes).map(f => f.dominio), ['exame.com', 'noticias.uol.com.br']);
  // sem nenhum reconhecido (não deveria ter passado na checagem), mostra o que tiver
  assert.strictEqual(r.fontesParaMostrar({ afirmacoes: [{ status: 'CONFIRMADO', fontes: [1] }] }, fontes).length, 1);
});

t('coleta: episódio de podcast não vira notícia', () => {
  assert.ok(r.naoENoticia('Covid: o crescimento acelerado no número de casos - O Assunto #1852'));
  assert.ok(r.naoENoticia('Ep. 45: a eleição americana'));
  assert.ok(!r.naoENoticia('Lula assina 25 decretos'));
});

t('checagem: texto de agência republicado em 2 sites conta como 1; fonte oficial confirma sozinha; veto da IA vale', () => {
  const igual = 'Brasília - O Senado aprovou nesta terça-feira o projeto que reorganiza o setor elétrico, com 52 votos a favor e 18 contra.';
  const fontes = [fonte(1, 'istoe.com.br', 'Senado aprova', igual), fonte(2, 'terra.com.br', 'Senado aprova', igual), fonte(3, 'senado.leg.br', 'Plenário aprova', 'outro texto')];
  const agencia = r.aplicarRegras({ veredito: 'PASSA', afirmacoes: [{ texto: 'x', status: 'CONFIRMADO', fontes: [1, 2] }] }, fontes);
  assert.strictEqual(agencia.veredito, 'NÃO PUBLICAR');
  const oficial = r.aplicarRegras({ veredito: 'PASSA', afirmacoes: [{ texto: 'x', status: 'CONFIRMADO', fontes: [3] }] }, fontes);
  assert.strictEqual(oficial.veredito, 'PASSA');
  // 28/12/2026: fonte única confiável aprova; fonte única comum continua precisando de um 2º veículo
  const fConf = [{ n: 1, dominio: 'g1.globo.com', titulo: 'a' }, { n: 2, dominio: 'blogqualquer.com.br', titulo: 'b' }, { n: 3, dominio: 'meusite.com.br', titulo: 'c' }];
  const conf = r.aplicarRegras({ veredito: 'PASSA', afirmacoes: [{ texto: 'x', status: 'FONTE ÚNICA', fontes: [1] }] }, fConf);
  assert.strictEqual(conf.veredito, 'PASSA'); assert.strictEqual(conf.afirmacoes[0].status, 'CONFIRMADO'); assert.ok(conf.afirmacoes[0].fonte_unica_confiavel);
  const comum = r.aplicarRegras({ veredito: 'PASSA', afirmacoes: [{ texto: 'x', status: 'CONFIRMADO', fontes: [2] }] }, fConf);
  assert.strictEqual(comum.veredito, 'NÃO PUBLICAR'); assert.strictEqual(comum.afirmacoes[0].status, 'FONTE ÚNICA');
  const extraConf = r.aplicarRegras({ veredito: 'PASSA', afirmacoes: [{ texto: 'x', status: 'CONFIRMADO', fontes: [3] }] }, fConf, [], 1, ['meusite.com.br']);
  assert.strictEqual(extraConf.veredito, 'PASSA', 'nome a mais no config.yml vale');
  const vetoConf = r.aplicarRegras({ veredito: 'NÃO PUBLICAR', afirmacoes: [{ texto: 'x', status: 'CONFIRMADO', fontes: [1] }] }, fConf);
  assert.strictEqual(vetoConf.veredito, 'NÃO PUBLICAR', 'o veto da IA continua valendo');
  n++; console.log('✅ checagem: fonte única confiável aprova; fonte única comum não; veto da IA vale');
  const veto = r.aplicarRegras({ veredito: 'NÃO PUBLICAR', afirmacoes: [{ texto: 'x', status: 'CONFIRMADO', fontes: [1, 3] }] }, fontes);
  assert.strictEqual(veto.veredito, 'NÃO PUBLICAR');
  const inventada = r.aplicarRegras({ veredito: 'PASSA', afirmacoes: [{ texto: 'x', status: 'CONFIRMADO', fontes: [9] }] }, fontes);
  assert.strictEqual(inventada.veredito, 'NÃO PUBLICAR');
});

t('assunto repetido: mesma notícia com outras palavras é barrada; outra notícia não', () => {
  assert.ok(r.mesmoAssunto('Senado aprova reforma do setor elétrico', 'Reforma do setor elétrico é aprovada pelo Senado'));
  assert.ok(!r.mesmoAssunto('Senado aprova reforma do setor elétrico', 'Seleção vence amistoso contra o Japão'));
  const lista = [{ titulo: 'Senado aprova reforma elétrica', trecho: 'reforma do setor elétrico' }, { titulo: 'Receita de bolo', trecho: 'farinha' }];
  assert.strictEqual(r.relevantes(lista, 'Senado aprova reforma do setor elétrico').length, 1);
  assert.ok(r.emPortugues('O governo anunciou nesta terça que a taxa de juros não vai mudar até o fim do ano'));
  assert.ok(!r.emPortugues('The government announced on Tuesday that interest rates will not change'));
});

t('montar o giro: até N notícias, no máximo 2 da mesma editoria, sem assunto repetido; completa se faltar', () => {
  const a = (assunto, editoria) => ({ assunto, manchete: assunto, editoria });
  const lista = [a('Inflação de outubro fica em 0,4%', 'economia'), a('Dólar cai e fecha em R$ 5', 'economia'), a('Petrobras anuncia dividendos', 'economia'),
    a('Inflação oficial de outubro é 0,4%', 'economia'), a('Senado aprova reforma', 'política'), a('Seleção vence amistoso', 'esportes')];
  const giro = r.escolherNoticias(lista.map(x => Object.assign({}, x)), 4);
  assert.deepStrictEqual(giro.map(x => x.assunto), ['Inflação de outubro fica em 0,4%', 'Dólar cai e fecha em R$ 5', 'Senado aprova reforma', 'Seleção vence amistoso']);
  assert.deepStrictEqual(giro.map(x => x.n), [1, 2, 3, 4]);
  // só economia disponível: completa com a 3ª de economia (melhor do que giro curto)
  const so = r.escolherNoticias([a('Dólar cai', 'economia'), a('Bolsa sobe', 'economia'), a('Petrobras lucra', 'economia')], 3);
  assert.strictEqual(so.length, 3);
});

t('ordem de checagem: equilibra editorias antes de gastar crédito com a 3ª da mesma', () => {
  const x = (titulo, editoria) => ({ titulo, editoria });
  const ordem = pa.ordemDeChecagem([x('a', 'economia'), x('b', 'economia'), x('c', 'economia'), x('d', 'mundo')], 3);
  assert.deepStrictEqual(ordem.map(o => o.titulo), ['a', 'b', 'd']);
});

// ================================================================== roteiro e travas
t('roteiro: duração estimada pela quantidade de palavras', () => {
  assert.strictEqual(r.estimarDuracao({ gancho_fala: 'um dois três quatro cinco', cenas: [{ fala: 'seis sete oito nove dez' }], fechamento_fala: '' }), 6);
});

t('travas: giro certo passa sem alerta de número, opinião ou cena faltando', () => {
  const p = pautaTeste();
  const alertas = r.travas(p.roteiro, p.noticias, Object.assign({}, cfg, { duracao_min_seg: 10 }));
  assert.deepStrictEqual(alertas, []);
});

t('travas: algarismo na fala, número inventado na tela, opinião e notícia sem cena dão alerta', () => {
  const p = pautaTeste();
  assert.deepStrictEqual(r.travas(Object.assign({}, p.roteiro, { cenas: p.roteiro.cenas.map((c, i) => i ? c : Object.assign({}, c, { fala: 'Os casos de Covid-19 subiram.' })) }), p.noticias, Object.assign({}, cfg, { duracao_min_seg: 10 })), [], 'Covid-19 não é número na fala');
  p.roteiro.cenas[0].fala = 'A inflação foi de 0,4% em outubro, um absurdo.';
  p.roteiro.cenas[1].tela = 'Senado aprova por 60 votos';
  p.roteiro.cenas.pop();
  const alertas = r.travas(p.roteiro, p.noticias, cfg).join(' | ');
  assert.ok(alertas.includes('algarismo'), alertas);
  assert.ok(alertas.includes('número 60'), alertas);
  assert.ok(alertas.includes('"absurdo"'), alertas);
  assert.ok(alertas.includes('só 2 notícia(s) no roteiro'), alertas);
});

// ================================================================== conteúdo, fase 1 (25/11)
t('abertura: lista ("X, Y e mais") e abertura longa dão alerta; 1 fato curto passa', () => {
  const base = pautaTeste();
  const al = g => r.travas(Object.assign({}, base.roteiro, { gancho_fala: g }), base.noticias, Object.assign({}, cfg, { duracao_min_seg: 10 })).join(' | ');
  assert.ok(al('Governo demite policial, casos de covid sobem e mais no E Você?.').includes('forma de lista'));
  assert.ok(al('Inflação desacelera e Senado aprova reforma e mais coisas hoje no país.').includes('abertura longa'));
  assert.strictEqual(al('Covid volta a subir: dezessete mil casos por semana.'), '');
});

t('roteiro flexível: a IA escolhe 3 a 5 na ordem de impacto; o código tira repetida e inventada, põe fechamento da série', () => {
  const p = pautaTeste();
  const k = pa.arrumarRoteiro({ gancho_fala: 'x', cenas: [
    { noticia: 3, fala: 'a', tela: 'a', imagens: ['soccer stadium', 'football fans', 'trophy', 'extra'], destaque: '2 a 0' },
    { noticia: 1, fala: 'b', tela: 'b', imagem_prompt: 'supermarket' },
    { noticia: 3, fala: 'repetida', tela: 'c', imagens: ['x'] },
    { noticia: 9, fala: 'inventada', tela: 'd', imagens: ['y'] }] }, p.noticias, r.serieDaEdicao('noite'));
  assert.deepStrictEqual(k.cenas.map(x => x.noticia), [3, 1], 'mantém a ordem de impacto da IA, sem repetida nem inventada');
  assert.deepStrictEqual(k.cenas[0].imagens, ['soccer stadium', 'football fans', 'trophy']);
  assert.strictEqual(k.cenas[0].imagem_prompt, 'soccer stadium');
  assert.deepStrictEqual(k.cenas[1].imagens, ['supermarket']);
  // E Você?: uma edição só, sempre a série "Debate do dia", que fecha chamando para o comentário
  assert.strictEqual(k.serie, 'Debate do dia');
  assert.ok(k.fechamento_fala.includes('Discorda?') && k.fechamento_fala.includes('Comenta aqui'));
  assert.strictEqual(r.serieDaEdicao('dia').nome, 'Debate do dia');
  const sep = pa.separarNoticias(p.noticias, k);
  assert.deepStrictEqual(sep.usadas.map(n => n.n), [3, 1]);
  assert.deepStrictEqual(sep.fora.map(n => n.n), [2]);
});

t('seleção: no máximo 1 notícia de violência por giro (na escolha e na ordem de checagem)', () => {
  const a = (assunto, editoria, violencia) => ({ assunto, manchete: assunto, editoria, violencia });
  const giro = r.escolherNoticias([a('Ataque em escola deixa feridos', 'Brasil', true), a('Guerra: bombardeio em cidade', 'mundo', true),
    a('Inflação de outubro fica em 0,4%', 'economia', false), a('Vacina nova contra dengue aprovada', 'saúde e ciência', false)], 4);
  assert.strictEqual(giro.filter(x => x.violencia).length, 1);
  assert.strictEqual(giro.length, 3);
  const ordem = pa.ordemDeChecagem([{ titulo: 'a', editoria: 'Brasil', violencia: true }, { titulo: 'b', editoria: 'mundo', violencia: true },
    { titulo: 'c', editoria: 'economia' }], 3);
  assert.deepStrictEqual(ordem.map(o => o.titulo), ['a', 'c', 'b']);
});

t('fotos por notícia: 1 a cada ~5 s (até 3), trocando no começo de uma legenda; o zoom recomeça a cada foto', () => {
  const seg = (tipo, cena, duracao) => ({ tipo, cena, duracao });
  const segs = [seg('gancho', -1, 2), seg('cena', 0, 4), seg('cena', 0, 4), seg('cena', 0, 4), seg('cena', 1, 3), seg('cena', 2, 30), seg('fechamento', -2, 3)];
  const n = pr.planoDeFotos(segs);
  assert.deepStrictEqual([n.get(0), n.get(1), n.get(2)], [2, 1, 3]);
  assert.deepStrictEqual(segs.map(s => s.foto), [0, 0, 0, 1, 0, 0, 0]);
  pr.calcularZoom(segs);
  assert.strictEqual(segs[3].zoomGrupo, '0-1');
  assert.ok(segs[3].zoomInicio === 0 || segs[3].zoomInicio === 1, 'foto nova começa o zoom do zero');
});

t('visual: destaque grande, fonte na tela e nome da série na abertura', () => {
  const h = v.htmlTela('cena', { tela: 'Covid volta a subir', destaque: '17 mil', fonte: 'g1 · Folha', imagem: '/tmp/f.jpg', credito: 'Pexels', editoria: 'saúde e ciência', indice: 1, total: 4 });
  assert.ok(h.includes('<div class="destaque">17 mil</div>') && h.includes('Fonte: g1 · Folha'));
  assert.ok(v.htmlTela('cena', { tela: 'x', destaque: 'Reforma da previdência aprovada', indice: 1, total: 1 }).includes('font-size:54px'), 'destaque longo diminui');
  const sem = v.htmlTela('cena', { tela: 'x', fonte: 'Agência Brasil', indice: 2, total: 4 });
  assert.ok(sem.includes('Fonte: Agência Brasil') && !sem.includes('class="destaque"'));
  assert.ok(v.htmlTela('gancho', { tela: 'x', serie: 'Resumo do dia' }).includes('>Resumo do dia<'));
  assert.ok(!v.htmlTela('cena', { tela: 'x', destaque: '<b>oi</b>', indice: 1, total: 1 }).includes('<b>oi</b>'), 'destaque é texto, nunca HTML');
});

t('nome do canal: "E Você?" fica como está no título, na tela e na fala', () => {
  const k = r.nomeDoCanal({ titulo: 'Recesso de 55 dias: justo? | E Você?', gancho_fala: 'E você?', cenas: [{ fala: 'x', tela: 'E Você? hoje' }] });
  assert.strictEqual(k.titulo, 'Recesso de 55 dias: justo? | E Você?');
  assert.strictEqual(k.cenas[0].tela, 'E Você? hoje');
});

t('números: formatos brasileiro e inglês são entendidos', () => {
  assert.deepStrictEqual([...r.numeros('1.000 pessoas, 3,5% e 2,000 metros')], [1000, 3.5, 2000]);
});

// ================================================================== legenda
t('legenda por rede: lista as manchetes, veículos sem link no Instagram, link no YouTube, aviso de IA e #evoce', () => {
  const p = pautaTeste();
  const ig = r.legendaRede(p, 'instagram'), yt = r.legendaRede(p, 'youtube');
  assert.ok(ig.startsWith(p.roteiro.titulo) && !yt.includes(p.roteiro.titulo));
  assert.ok(ig.includes('• Inflação de outubro: 0,4%') && ig.includes('• Seleção vence por 2 a 0'));
  assert.ok(ig.includes('Fontes: g1, Folha, Agência Brasil, Senado, CNN Brasil'), ig);
  assert.ok(!ig.includes('https://') && yt.includes('https://g1.globo.com/materia-1'));
  // g1 e ge são do mesmo grupo (globo.com): aparece uma vez só
  assert.strictEqual((ig.match(/\bg1\b/g) || []).length, 1);
  for (const l of [ig, yt, r.legendaRede(p, 'tiktok')]) assert.ok(!/(narrad|feit)[oa]s? (por|com) IA/i.test(l), 'legenda sem aviso de IA (31/12)');
  for (const k of ['AVISO_FICCAO']) assert.ok(!/ IA\b/.test(require('./historias')[k]) && /fictícia/.test(require('./historias')[k]), 'a história continua dizendo que é ficção');
  for (const l of [ig, yt]) assert.ok(l.includes(r.AVISO_IA) && l.includes('#evoce') && l.length <= 2200);
  assert.deepStrictEqual(r.hashtagsFinais(['#Debate', 'congresso', 'EVoce']), ['#Debate', '#congresso', '#EVoce']);
});

// ================================================================== Telegram e cliques
t('Telegram: mensagem do giro mostra edição, validade, cada notícia com checagem e fontes, roteiro e alertas', () => {
  const p = pautaTeste();
  p.alertas = ['teste de alerta'];
  p.duracao_estimada = 52;
  const msg = pa.formatarPauta(p);
  for (const trecho of ['edição da manhã', 'Vale até', '1️⃣ [economia]', '✅ Inflação', 'g1 https://g1.globo.com/materia-1', 'ABERTURA:', 'FIM:', '⚠️ Alertas', 'teste de alerta'])
    assert.ok(msg.includes(trecho), 'faltou "' + trecho + '"');
});

t('cliques: só aceita botões no formato certo (prefixo G)', () => {
  assert.deepStrictEqual(k.lerCallback('ap|E261124-1'), { acao: 'ap', id: 'E261124-1' });
  assert.strictEqual(k.lerCallback('ap|S261124-1'), null);
  assert.strictEqual(k.lerCallback('xx|E261124-1'), null);
  assert.strictEqual(k.lerCallback('ap|../../x'), null);
});

t('cliques: aprovar grava as notícias (com fontes) e pede o vídeo; descartar fecha o giro', () => {
  const p = pautaTeste();
  const res = k.aplicarAcao(p, 'ap', '06h10', '2026-11-24T09:10:00.000Z');
  assert.strictEqual(p.status, 'aprovada');
  assert.ok(res.produzir && pr.precisaVideo(p, '2026-11-24T09:10:00.000Z'));
  const noticias = res.registros.filter(x => x.arquivo === 'noticias');
  assert.strictEqual(noticias.length, 3);
  assert.deepStrictEqual(noticias[0].dados.fontes.map(f => f.veiculo), ['g1', 'Folha']);
  assert.ok(res.registros.some(x => x.arquivo === 'temas' && x.dados.status === 'no_giro'));
  assert.ok(k.aplicarAcao(p, 'de', '06h11').aviso.includes('já aprovada'));
  const d = pautaTeste();
  k.aplicarAcao(d, 'de', '06h10', '2026-11-24T09:10:00.000Z');
  assert.strictEqual(d.status, 'descartada');
  assert.ok(k.aplicarAcao(null, 'ap', '06h10').aviso.includes('não encontrada'));
});

t('cliques: giro vencido não é aprovado nem publicado (notícia velha)', () => {
  const p = pautaTeste();
  assert.ok(k.aplicarAcao(p, 'ap', '15h00', '2026-11-24T18:00:00.000Z').aviso.includes('venceu'));
  assert.strictEqual(p.status, 'aguardando');
  const pronto = Object.assign(pautaTeste(), { status: 'video_aprovado', video: {} });
  assert.ok(k.aplicarAcao(pronto, 'pb', '15h00', '2026-11-24T18:00:00.000Z').aviso.includes('venceu'));
  assert.ok(k.aplicarAcao(pronto, 'pb', '06h50', '2026-11-24T09:50:00.000Z').publicar);
  // agendar para depois da validade é recusado
  const tarde = k.aplicarAcao(pronto, 'a2', '06h50', '2026-11-24T09:50:00.000Z', { cfg, ocupados: [] });   // noite 18h30 > vence 14h37
  assert.ok(tarde.aviso && tarde.aviso.includes('validade'));
  assert.strictEqual(pronto.agendado, undefined);
});

t('publicação: 📅 agenda no horário da edição do giro; cancelar tira o agendamento', () => {
  const p = Object.assign(pautaTeste(), { status: 'video_aprovado', video: {} });
  const res = k.aplicarAcao(p, 'a3', '06h50', '2026-11-24T09:50:00.000Z', { cfg, ocupados: [] });
  assert.strictEqual(p.agendado, '2026-11-24T10:30:00.000Z');
  assert.strictEqual(res.agenda, p.agendado);
  const r0 = k.aplicarAcao(p, 'a0', '06h55', '2026-11-24T09:55:00.000Z');
  assert.strictEqual(p.agendado, undefined);
  assert.strictEqual(r0.agenda, null);
  const teclado = k.AGENDA('E261124-1', 'ter., 24/11, 07:30 (edição)', agd.edicoes(cfg));
  assert.deepStrictEqual(teclado.inline_keyboard[1].map(b => b.text), ['🌅 07:30', '🌆 18:30', '⌨️ Outro']);
});

t('cliques: ajustar abre o submenu; "cena 2: ..." troca a busca da foto; resposta de horário é entendida', () => {
  const p = pautaTeste();
  assert.strictEqual(k.aplicarAcao(p, 'aj', '06h10').botoes, 'submenu');
  assert.ok(k.aplicarAcao(p, 'gc', '06h10').reescrever.includes('abertura'));
  assert.ok(k.trocarImagem(p, 'cena 2: wind turbines').includes('cena 2'));
  assert.strictEqual(p.roteiro.cenas[1].imagem_prompt, 'wind turbines');
  assert.ok(k.trocarImagem(p, 'abertura: newspaper').includes('abertura'));
  assert.strictEqual(p.roteiro.cenas[0].imagem_prompt, 'newspaper');
  assert.ok(k.trocarImagem(p, 'cena 9: x').includes('não achei'));
  assert.strictEqual(k.trocarImagem(p, 'fale mais do Senado'), null);
  const m = { text: 'hoje 8h', reply_to_message: { text: '🕗 horário para E261124-1\n\nResponda…' } };
  assert.deepStrictEqual(k.lerHorarioEscrito(m), { id: 'E261124-1', texto: 'hoje 8h' });
  assert.deepStrictEqual(k.lerComando('/fila'), { comando: 'fila', resto: '' });
});

t('Buffer: pacote com horário, título e legenda de cada rede; "Agendado no Buffer" registra as redes', () => {
  const p = Object.assign(pautaTeste(), { status: 'video_aprovado', video: {}, agendado: '2026-11-24T10:30:00.000Z' });
  const txt = k.textoBuffer(p, p.agendado);
  assert.ok(txt.includes('07:30') && txt.includes('TÍTULO DO YOUTUBE') && txt.includes(p.roteiro.titulo));
  const r1 = k.aplicarAcao(p, 'bf', '06h50', '2026-11-24T09:50:00.000Z');
  assert.deepStrictEqual(r1.registros.map(x => x.dados.rede), ['youtube', 'tiktok']);
  assert.ok(k.aplicarAcao(p, 'bf', '06h51').aviso.includes('já estava'));
});

t('Buffer: a conta do config.yml vale com ou sem @ e sem diferença de maiúsculas, só na rede certa', () => {
  const b = require('./buffer');
  assert.strictEqual(b.mesmaConta({ service: 'tiktok', name: 'canalevoce' }, 'tiktok', '@CanalEVoce'), true);
  assert.strictEqual(b.mesmaConta({ service: 'tiktok', name: 'x', displayName: '@canalevoce' }, 'tiktok', 'canalevoce'), true);
  assert.strictEqual(b.mesmaConta({ service: 'youtube', name: 'canalevoce' }, 'tiktok', 'canalevoce'), false);
  assert.strictEqual(b.mesmaConta({ service: 'tiktok', name: '' }, 'tiktok', ''), false);
});

t('Buffer automático: post agendado com marcação de IA; só rede com conta configurada', () => {
  const b = require('./buffer');
  const e = b.montarEntrada({ canalId: 'c1', servico: 'tiktok', texto: 'oi', titulo: 'T', videoUrl: 'https://w/midia/x.mp4', quando: '2026-11-24T10:30:00.000Z' });
  assert.strictEqual(e.mode, 'customScheduled');
  assert.deepStrictEqual(e.metadata, { tiktok: { isAiGenerated: true } });
  const yt = b.montarEntrada({ canalId: 'c2', servico: 'youtube', texto: 'oi', titulo: 'T', videoUrl: 'u', quando: null });
  assert.strictEqual(yt.metadata.youtube.categoryId, '25', 'o YouTube exige categoria (o Buffer recusa sem ela)');
  assert.strictEqual(String(cfg.youtube_categoria), '25');
  assert.deepStrictEqual(b.redesAutomaticas({ buffer_auto: { tiktok: '', youtube: ' canal ' } }), [{ servico: 'youtube', nome: 'canal' }]);
  // proteção: o automático só posta nas contas do E Você? (nunca nas do Jararaca, que já esteve na mesma chave)
  for (const x of b.redesAutomaticas(cfg)) assert.ok(!/jararaca|sabia/i.test(x.nome), 'buffer_auto aponta para conta de outro canal: ' + x.nome);
});

t('Meta: legenda do Instagram é a do giro; aviso claro quando o token não é "nunca expira"', () => {
  const meta = require('./meta');
  const leg = meta.legendaDaPauta(pautaTeste());
  assert.ok(leg.startsWith('Inflação desacelera') && leg.includes(r.AVISO_IA));
  assert.ok(meta.textoValidade({ valido: true, nunca: true }).includes('nunca expira'));
  assert.ok(meta.textoValidade({ valido: false, erro: 'Session has expired' }).includes('vencido'));
});

// ================================================================== produção, voz, visual, fotos
t('produção: roteiro vira frases (áudio) e segmentos (legendas) com zoom contínuo; fechamento fixo', () => {
  const frases = pr.montarFrases(pautaTeste().roteiro);
  assert.strictEqual(frases[0].tipo, 'gancho');
  assert.strictEqual(frases[frases.length - 1].tipo, 'fechamento');
  assert.strictEqual(frases[frases.length - 1].tela, r.FECHAMENTO_TELA);
  frases.forEach(f => { f.duracao = 2; });
  const segs = pr.calcularZoom(pr.montarSegmentos(frases));
  for (let i = 1; i < segs.length; i++) if (segs[i].cena === segs[i - 1].cena)
    assert.ok(Math.abs(segs[i].zoomInicio - segs[i - 1].zoomFim) < 0.001, 'zoom pula entre segmentos');
  const bl = pr.montarBlocos(pautaTeste().roteiro);
  assert.deepStrictEqual(bl.map(b => b.tipo + b.cena), ['gancho-1', 'cena0', 'cena1', 'cena2', 'fechamento-2']);
});

t('produção: fila pega aprovados sem vídeo e pedidos de refazer, na ordem do pedido; giro vencido fica de fora', () => {
  const agora = '2026-11-24T09:30:00Z';
  const ap = Object.assign(pautaTeste(), { id: 'E261124-1', status: 'aprovada', aprovada_em: '2026-11-24T09:00:00Z' });
  const ok = Object.assign(pautaTeste(), { id: 'E261124-2', status: 'com_video', video: { produzido_em: '2026-11-24T08:00:00Z' } });
  const refazer = Object.assign(pautaTeste(), { id: 'E261124-3', status: 'com_video', video: { produzido_em: '2026-11-24T08:00:00Z' }, producao_pedida: '2026-11-24T08:50:00Z' });
  const velho = Object.assign(pautaTeste(), { id: 'E261123-1', status: 'aprovada', aprovada_em: '2026-11-23T09:00:00Z', vence_em: '2026-11-23T17:00:00Z' });
  assert.deepStrictEqual(pr.filaDeProducao([ok, ap, refazer, velho], agora).map(p => p.id), ['E261124-3', 'E261124-1']);
});

t('voz: separa frases, corta a legenda em lugar natural e reparte a duração', () => {
  assert.deepStrictEqual(vz.frases('Primeira frase. Segunda frase! Terceira?'), ['Primeira frase.', 'Segunda frase!', 'Terceira?']);
  const pedacos = vz.dividirLegenda('O Senado aprovou a reforma do setor elétrico por cinquenta e dois votos a dezoito nesta terça.');
  for (const p2 of pedacos.slice(0, -1)) {
    const ultima = p2.split(' ').pop().toLowerCase().normalize('NFD').replace(/[^a-z]/g, '');
    assert.ok(!['de', 'da', 'do', 'que', 'em', 'por', 'com', 'a', 'o', 'e'].includes(ultima), 'legenda termina em "' + ultima + '"');
  }
  const d = vz.repartirDuracao(['abc', 'defghij', 'kl'], 5);
  assert.strictEqual(Math.round(d.reduce((a, b) => a + b, 0) * 1000) / 1000, 5);
  const sil = vz.lerSilencios('silence_start: 2.1\nsilence_end: 2.5\nsilence_start: 9.8\nsilence_end: 10.2\n');
  assert.deepStrictEqual(vz.escolherCortes(sil, 12, [20, 60, 20]), [2.3, 10]);
});

t('voz: o corte entre as falas cai na pausa de verdade, não na pausinha da vírgula (E261229-1)', () => {
  // as 4 falas do Rafa, com as pausas medidas no vídeo: antes o 1º corte caía em 5,68 (depois do "Não," da fala seguinte)
  const sil = [[3.3, 5.36], [5.6, 5.75], [6.72, 7.06], [9.44, 11.49], [12.43, 13.63], [15.65, 17.87]].map(([inicio, fim]) => ({ inicio, fim }));
  assert.deepStrictEqual(vz.escolherCortes(sil, 21.7, [64, 63, 65, 76]), [4.33, 10.465, 16.76]);
  assert.deepStrictEqual(vz.escolherCortes([], 10, [50, 50]), [5], 'sem silêncio: corta pelo tamanho do texto');
  // divisa sem pausa clara: fica com a pausinha de perto, não salta para a pausa comprida 6 s adiante (Giro 60, G261229-3)
  assert.deepStrictEqual(vz.escolherCortes([{ inicio: 31, fim: 31.2 }, { inicio: 35.8, fim: 36.6 }], 58, [50, 50]), [31.1]);
});

t('legenda: cada palavra acende na hora em que é dita [motor]', () => {
  const { acertar } = require('./palavras');
  const h = [['Não', 0.2, 0.4], ['importa,', 0.4, 1], ['Marcos!', 1.6, 2]].map(([p, ini, fim]) => ({ p, ini, fim }));
  const s = acertar([{ legenda: 'Não importa,', duracao: 1 }, { legenda: 'Marcos!', duracao: 1.5 }], h, 2.5);
  assert.deepStrictEqual(s.map(x => Number(x.duracao.toFixed(3))), [1.6, 0.9], 'a 2ª legenda entra com a palavra dela');
  assert.deepStrictEqual(s[0].palavras, [{ p: 'Não', inicio: 0.2, fim: 0.4 }, { p: 'importa,', inicio: 0.4, fim: 1.6 }]);
  const k = acertar([0, 1, 2].map(ativa => ({ legenda: 'Não importa, Marcos!', ativa, duracao: 1 })), h, 2.5);
  assert.deepStrictEqual(k.map(x => Number(x.duracao.toFixed(3))), [0.4, 1.2, 0.9], 'karaokê: um trecho por palavra');
  assert.strictEqual(acertar([{ legenda: 'outro texto bem maior', duracao: 1 }], h, 2.5)[0].duracao, 1, 'texto que não bate: não mexe');
});

t('histórias: a legenda acende na hora em que a palavra é dita', () => {
  const r = require('child_process').spawnSync('python3', [path.join(c.RAIZ, 'historias', 'teste_palavras.py')], { encoding: 'utf8' });
  assert.strictEqual(r.status, 0, (r.stdout || '') + (r.stderr || ''));
});

t('visual: tela mostra manchete, editoria, progresso, foto com crédito; texto perigoso é neutralizado', () => {
  const h = v.htmlTela('cena', { tela: 'Inflação de *outubro*: 0,4%', legenda: 'segundo o IBGE', imagem: '/tmp/f.jpg', credito: 'Pexels / Ana',
    editoria: 'economia', indice: 2, total: 5, rotulo: 'ter., 24/11 · manhã' });
  assert.ok(h.includes('<b class="am">outubro</b>') && h.includes('<b class="am">0,4%</b>'));
  assert.ok(h.includes('Imagem ilustrativa · Pexels / Ana') && h.includes('economia') && h.includes(v.corEditoria('economia')));
  assert.strictEqual((h.match(/<i class="agora">/g) || []).length, 1);
  assert.strictEqual((h.match(/<i class="feito">/g) || []).length, 1);
  const sem = v.htmlTela('cena', { tela: 'x', editoria: 'mundo', indice: 3, total: 5 });
  assert.ok(sem.includes('class="semfoto"'));
  const ataque = v.htmlTela('cena', { tela: '<script>alert(1)</script>', indice: 1, total: 3 });
  assert.ok(!ataque.includes('<script>alert') && ataque.includes('&lt;script&gt;'));
  assert.ok(v.htmlTela('fechamento', {}).includes('discorde à vontade'), 'fechamento com a bio do canal');
  assert.strictEqual(v.corEditoria('Política'), v.corEditoria('politica'));
});

t('fotos: retrato posado e comida fora de contexto são recusados; a foto precisa ser do assunto', () => {
  assert.ok(ft.fotoServe('empty senate chamber seats', 'senate chamber empty seats'));
  assert.ok(!ft.fotoServe('young woman portrait smiling', 'hospital corridor'));
  assert.ok(!ft.fotoServe('pancakes with honey', 'stack of coins'));
  assert.ok(!ft.fotoServe('beach sunset', 'hospital corridor'));
  assert.ok(ft.fotoServe('Soccer stadium lights at night', 'soccer stadium night'));
  // 02/12: adjetivo/nacionalidade sai das buscas mais largas (quase nenhuma foto tem a etiqueta "brazilian")
  assert.deepStrictEqual(ft.termosDeBusca('brazilian real banknotes'), ['brazilian real banknotes', 'real banknotes', 'real']);
  assert.deepStrictEqual(ft.termosDeBusca('brazilian ministry of finance building brasilia'),
    ['brazilian ministry of finance building brasilia', 'ministry finance', 'ministry']);
  assert.ok(ft.fotoServe('government ministry building', 'brazilian ministry of finance building brasilia'), 'o substantivo principal basta');
  assert.ok(!ft.fotoServe('brazilian flag beach', 'brazilian ministry of finance building'), 'só o adjetivo não basta');
  assert.strictEqual(ft.reservaDaEditoria('Economia'), 'money coins');
  assert.strictEqual(ft.reservaDaEditoria('saúde e ciência'), 'hospital');
  assert.strictEqual(ft.reservaDaEditoria('qualquer'), 'newspaper');
  // vídeo de fundo: o arquivo mais perto de 1080 de altura, sem passar de 25 MB
  assert.strictEqual(ft.escolherArquivoDeVideo([{ url: 'a', altura: 360 }, { url: 'b', altura: 2160, bytes: 90e6 }, { url: 'c', altura: 1080, bytes: 12e6 },
    { url: 'd', altura: 720 }]).url, 'c');
  assert.strictEqual(ft.escolherArquivoDeVideo([{ url: 'a', altura: 360 }]), null);
  const comVideo = v.htmlAnimado({ tipo: 'cena', duracao: 3, legendas: [], fotos: [{ arquivo: '/tmp/a.mp4', credito: 'Pixabay', video: true, inicio: 0, fim: 3 }],
    dados: { tela: 'x', indice: 1, total: 1 } });
  assert.ok(comVideo.includes('<video class="fx"') && comVideo.includes('muted') && comVideo.includes('Vídeo ilustrativo'));
  // 04/12/2026: na página animada, $ pega UM elemento e $$ pega a LISTA. $('video.fx').map quebrava toda cena
  // ("Cannot read properties of null"), a página nunca ficava pronta e a filmagem caía sempre.
  assert.ok(!/(?<!\$)\$\('[^']*'\)\.(map|indexOf|forEach|filter)\(/.test(comVideo), 'use $$ (lista) antes de .map/.indexOf na página animada');
  // 25/11: a busca curta usa o ASSUNTO (as 1ªs palavras), não o cenário; e a foto tem de casar com o assunto
  assert.deepStrictEqual(ft.termosDeBusca('satellite in space orbit'), ['satellite in space orbit', 'satellite']);
  assert.ok(!ft.fotoServe('full moon night sky space', 'satellite in space orbit'), 'a Lua não serve para notícia de satélite');
  assert.ok(ft.fotoServe('satellite orbiting the earth', 'satellite in space orbit'));
});

// ================================================================== métricas (25/11)
const mt = require('./metricas');
t('métricas: nomes de cada rede viram os mesmos campos; tempo do Instagram em segundos', () => {
  assert.deepStrictEqual(mt.normalizar({ views: 120, reach: 90, likes: 7, comments: 2, shares: 3, saved: 1, ig_reels_avg_watch_time: 18400 }),
    { visualizacoes: 120, alcance: 90, curtidas: 7, comentarios: 2, compartilhamentos: 3, salvamentos: 1, tempo_medio_s: 18.4 });
  assert.deepStrictEqual(mt.normalizar({ blue_reels_play_count: 50, post_impressions_unique: 40 }), { visualizacoes: 50, alcance: 40 });
  assert.deepStrictEqual(mt.lerInsights({ data: [{ name: 'views', values: [{ value: 9 }] }, { name: 'reach', total_value: { value: 4 } }] }), { views: 9, reach: 4 });
  assert.deepStrictEqual(mt.lerMetricasBuffer([{ name: 'views', value: 30 }, { type: 'likes', value: 2 }]), { views: 30, likes: 2 });
  // nomes reais devolvidos pelo Buffer em 25/11/2026
  assert.deepStrictEqual(mt.normalizar({ Reactions: 4, Comments: 1, 'Video Views': 210, Shares: 2, Reach: 150, 'Avg. Watch Time (sec)': 21.37 }),
    { visualizacoes: 210, alcance: 150, curtidas: 4, comentarios: 1, compartilhamentos: 2, tempo_medio_s: 21.4 });
});

t('métricas: acha os posts de cada rede (Meta e Buffer) e para de medir depois de 14 dias', () => {
  const p = Object.assign(pautaTeste(), { status: 'video_aprovado', video: { duracao: 50 },
    redes: { instagram: { id: 'ig1', quando: '2026-11-25T13:00:00Z' }, facebook: { id: 'fb1', quando: '2026-11-25T12:00:00Z' } },
    buffer_auto: { tiktok: { id: 'tt1', quando: null, criado_em: '2026-11-25T13:00:00Z' } } });
  const ps = mt.postsPublicados([p], Date.parse('2026-11-26T00:00:00Z'));
  assert.deepStrictEqual(ps.map(x => x.rede + ':' + x.post).sort(), ['facebook:fb1', 'instagram:ig1', 'tiktok:tt1']);
  assert.strictEqual(ps[0].duracao, 50);
  assert.strictEqual(mt.postsPublicados([p], Date.parse('2026-12-20T00:00:00Z')).length, 0);
});

t('métricas: relatório soma as redes por giro, compara edições e mostra retenção em %', () => {
  const l = (id, rede, edicao, views, tempo) => ({ data: '2026-11-25T22:17:00Z', id, rede, edicao, editoria: 'economia', titulo: 'T ' + id, duracao: 50,
    numeros: { visualizacoes: views, curtidas: 1, tempo_medio_s: tempo } });
  const txt = mt.relatorio([l('G1', 'instagram', 'manhã', 100, 25), l('G1', 'tiktok', 'manhã', 300), l('G2', 'instagram', 'noite', 50, 10),
    Object.assign(l('G1', 'instagram', 'manhã', 1), { data: '2026-11-24T22:17:00Z' })], new Date('2026-11-25T23:00:00Z'));
  assert.ok(txt.includes('450 visualizações no total'), txt);
  assert.ok(txt.includes('Instagram: 75 views · assistem 35% do vídeo'), txt);
  assert.ok(txt.includes('manhã 400 (1) · noite 50 (1)'), txt);
  assert.ok(txt.indexOf('G1') < txt.indexOf('G2'));
  assert.ok(mt.relatorio([]).includes('ainda não há números'));
});

// ================================================================== seguidores (04/12)
const sg = require('./seguidores');
t('métricas: Facebook ganha curtidas, comentários e compartilhamentos (05/12)', () => {
  const r = mt.facebookSociais({ data: [{ name: 'post_video_likes_by_reaction_type', values: [{ value: { REACTION_LIKE: 3, REACTION_LOVE: 1 } }] },
    { name: 'post_video_social_actions', values: [{ value: { SHARE: 2, COMMENT: 5 } }] }] });
  assert.deepStrictEqual(r, { likes: 4, comments: 5, shares: 2 });
  assert.deepStrictEqual(mt.normalizar(r), { curtidas: 4, comentarios: 5, compartilhamentos: 2 }, 'a central entende os nomes');
  assert.deepStrictEqual(mt.facebookSociais({ data: [{ name: 'post_video_social_actions', values: [{ value: {} }] }] }), { comments: 0, shares: 0 });
  assert.deepStrictEqual(mt.facebookSociais({ data: [] }), {}, 'sem as métricas, não inventa zero');
});

t('YouTube direto (05/12): acha o vídeo pelo horário e traduz os números', () => {
  const y = require('./youtube');
  const videos = [{ id: 'v1', publicado: '2026-12-04T15:31:10Z' }, { id: 'v2', publicado: '2026-12-04T22:00:05Z' }];
  assert.strictEqual(y.escolherVideo(videos, '2026-12-04T15:30:00.000Z').id, 'v1');
  assert.strictEqual(y.escolherVideo(videos, '2026-12-04T21:00:00.000Z').id, 'v2');
  assert.strictEqual(y.escolherVideo(videos, '2026-12-05T09:00:00.000Z'), null, 'longe demais: não chuta');
  assert.strictEqual(y.escolherVideo(videos, null), null);
  assert.deepStrictEqual(y.numerosYoutube({ viewCount: '73', likeCount: '2', commentCount: '0', favoriteCount: '0' }),
    { visualizacoes: 73, curtidas: 2, comentarios: 0 });
  assert.deepStrictEqual(y.numerosYoutube({ viewCount: '5' }), { visualizacoes: 5 }, 'curtidas escondidas: não inventa zero');
  assert.strictEqual(typeof sg.idCanalYoutube, 'function');
});

t('seguidores: dia de Brasília, não grava duas vezes no mesmo dia, só aceita número de verdade', () => {
  assert.strictEqual(sg.diaBR(new Date('2026-12-05T01:17:00Z')), '2026-12-04', '22h17 de Brasília ainda é o dia 04');
  const linhas = [{ dia: '2026-12-04', rede: 'instagram', n: 10 }, { dia: '2026-12-03', rede: 'facebook', n: 5 }, { dia: '2026-12-04', rede: 'youtube', erro: 'x' }];
  assert.deepStrictEqual([...sg.jaGravadas(linhas, '2026-12-04')], ['instagram']);
  assert.deepStrictEqual([sg.numero(12), sg.numero('340'), sg.numero(0), sg.numero(null), sg.numero('abc'), sg.numero(-1), sg.numero(undefined)],
    [12, 340, 0, null, null, null, null]);
});
t('seguidores: acha o canal do YouTube no Buffer pelo nome do config.yml', () => {
  const canais = [{ service: 'tiktok', name: 'canal', serviceId: 't1' }, { service: 'youtube', name: 'Outro', serviceId: 'UCa' }, { service: 'youtube', name: 'Meu canal', serviceId: 'UCb' }];
  assert.strictEqual(sg.canalYoutube(canais, 'Meu canal'), 'UCb');
  assert.strictEqual(sg.canalYoutube(canais, 'Não existe'), '', 'com 2 canais e nome errado, não chuta');
  assert.strictEqual(sg.canalYoutube([canais[1]], 'Nome velho'), 'UCa', 'com 1 canal só, usa ele');
});

// ================================================================== vídeo animado (28/11)
const an = require('./animacao');
t('animação: cada palavra ganha seu tempo dentro da legenda (soma exata, palavra longa dura mais)', () => {
  const ws = an.palavrasComTempo('Covid volta a subir.', 1, 2);
  assert.deepStrictEqual(ws.map(w => w.p), ['Covid', 'volta', 'a', 'subir.']);
  assert.strictEqual(ws[0].inicio, 1);
  assert.strictEqual(ws[ws.length - 1].fim, 3);
  for (let i = 1; i < ws.length; i++) assert.strictEqual(ws[i].inicio, ws[i - 1].fim, 'sem buraco entre palavras');
  assert.ok(ws[3].fim - ws[3].inicio > ws[2].fim - ws[2].inicio, '"subir." (com ponto) dura mais que "a"');
  assert.deepStrictEqual(an.palavrasComTempo('', 0, 1), []);
});

t('animação: segmentos viram cenas com tempo local, legendas e janelas de foto', () => {
  const segs = [{ tipo: 'gancho', cena: -1, legenda: 'Abre.', duracao: 2 },
    { tipo: 'cena', cena: 0, legenda: 'um dois', duracao: 3, foto: 0 }, { tipo: 'cena', cena: 0, legenda: 'três quatro', duracao: 3, foto: 1 },
    { tipo: 'cena', cena: 0, legenda: 'cinco', duracao: 2, foto: 1 }, { tipo: 'fechamento', cena: -2, legenda: 'Fim.', duracao: 2 }];
  const fotoDe = s => s.tipo === 'fechamento' ? null : { arquivo: s.tipo === 'gancho' ? 'a.jpg' : ['a.jpg', 'b.jpg'][s.foto], credito: 'X' };
  const cenas = an.linhaDoTempo(segs, fotoDe, s => ({ tela: s.tipo }));
  assert.deepStrictEqual(cenas.map(cn => cn.tipo + ':' + cn.duracao + '@' + cn.inicioGlobal), ['gancho:2@0', 'cena:8@2', 'fechamento:2@10']);
  assert.deepStrictEqual(cenas[1].legendas.map(l => [l.inicio, l.fim]), [[0, 3], [3, 6], [6, 8]], 'tempo local da cena');
  assert.deepStrictEqual(cenas[1].fotos.map(f => [f.arquivo, f.inicio, f.fim]), [['a.jpg', 0, 3], ['b.jpg', 3, 8]], 'fotos iguais seguidas se juntam');
  assert.deepStrictEqual(cenas[2].fotos, []);
  // quadros: somados dão o vídeo inteiro, sem escorregar do áudio
  const q = an.quadrosDasCenas(cenas, 24);
  assert.strictEqual(q.reduce((s, x) => s + x.quantos, 0), 12 * 24);
  assert.strictEqual(q[1].primeiro, 48);
});

t('animação: o número do destaque conta até o valor; nome com número, ano e palavra ficam parados', () => {
  assert.strictEqual(an.contagem('17 mil', 1), '17 mil');
  assert.strictEqual(an.contagem('17 mil', 0), '0 mil');
  assert.strictEqual(an.contagem('4,64%', 1), '4,64%');
  assert.strictEqual(an.contagem('R$ 56 bi', 0.5), 'R$ 49 bi');
  assert.strictEqual(an.contagem('1.200 mortos', 1), '1.200 mortos');
  for (const fixo of ['Fim da 6x1', '3ª alta', '2026', 'Golpes com IA']) assert.strictEqual(an.contagem(fixo, 0.3), fixo, fixo);
});

t('animação: a página da cena tem a manchete palavra por palavra, os dados da legenda e texto sempre neutralizado', () => {
  assert.deepStrictEqual(v.palavrasDaManchete('Inflação sobe *0,22%* no E Você?').map(w => w.p + (w.am ? '*' : '')), ['Inflação', 'sobe', '0,22%*', 'no', 'E', 'Você?']);
  const cena = { tipo: 'cena', duracao: 4, legendas: [{ inicio: 0, fim: 4, palavras: an.palavrasComTempo('O <b>dólar</b> cai', 0, 4) }],
    fotos: [{ arquivo: '/tmp/a.jpg', credito: 'Pexels', inicio: 0, fim: 4 }],
    dados: { tela: '<script>x</script>', editoria: 'economia', destaque: '5%', fonte: 'g1 · Folha', indice: 2, total: 3 } };
  const h = v.htmlAnimado(cena);
  assert.ok(h.includes('window.setT') && h.includes('class="fx"') && h.includes('<i class="agora"><b></b></i>'));
  assert.ok(!h.includes('<script>x</script>') && h.includes('&lt;script&gt;'), 'manchete é texto, nunca HTML');
  assert.ok(!/"O <b>/.test(h) && h.includes('\\u003cb>'), 'legenda vai como dado, sem virar HTML no meio do roteiro');
  assert.ok(v.htmlAnimado({ tipo: 'fechamento', duracao: 2, legendas: [], fotos: [], dados: {} }).includes('discorde à vontade'));
  assert.strictEqual(cfg.animacao, true);
});

t('imagem de IA: descrição da cena + foco de cada termo; estilo proíbe rosto reconhecível e texto; tela diz só "Imagem ilustrativa"', () => {
  const im = require('./imagens');
  const cena = { imagem_ia: 'a supermarket aisle with price tags', imagens: ['supermarket prices', 'shopping cart'] };
  assert.strictEqual(im.promptDaImagem(cena, 0), 'a supermarket aisle with price tags');
  assert.ok(im.promptDaImagem(cena, 1).includes('focus on: shopping cart'));
  assert.strictEqual(im.promptDaImagem({ imagens: ['gas station'] }, 0), 'gas station', 'sem descrição, usa o termo de busca');
  assert.ok(/no recognizable faces/.test(im.ESTILO) && /No text/.test(im.ESTILO));
  const h = v.htmlAnimado({ tipo: 'cena', duracao: 3, legendas: [], fotos: [{ arquivo: '/tmp/a.jpg', credito: '', ia: true, inicio: 0, fim: 3 }],
    dados: { tela: 'x', indice: 1, total: 1 } });
  assert.ok(h.includes('"ia":true') && h.includes('Imagem ilustrativa') && !h.includes('gerada por IA'), 'a página sabe que a imagem é de IA, sem o aviso na tela (31/12)');
  assert.ok(h.includes('class="sombra cima"'), 'tela cheia: imagem no fundo com escurecimento');
  assert.strictEqual(cfg.imagens, 'ia');
  const k = pa.arrumarRoteiro({ cenas: [{ noticia: 1, imagens: ['a'], imagem_ia: '' }] }, pautaTeste().noticias, r.serieDaEdicao('manhã'));
  assert.strictEqual(k.cenas[0].imagem_ia, 'a', 'sem descrição de IA, cai no termo de busca');
});

t('trilhas: catálogo só com músicas próprias que existem na pasta; sorteio não repete a última', () => {
  const tr = require('./trilhas');
  const cat = tr.lerCatalogo();
  assert.ok(cat.length >= 2);
  for (const x of cat) assert.ok(fs.existsSync(path.join(tr.PASTA, x.arquivo)) && /própria/.test(x.licenca), x.arquivo);
  for (let i = 0; i < 20; i++) assert.notStrictEqual(tr.sortearTrilha(cat, [cat[0].arquivo]).arquivo, cat[0].arquivo);
  assert.strictEqual(tr.sortearTrilha([], []), null);
});

t('resumo diário: mostra os giros do dia e avisa aprovado sem vídeo', () => {
  const noAr = Object.assign(pautaTeste(), { id: 'E261124-1', status: 'video_aprovado', redes: { instagram: {} } });
  const travada = Object.assign(pautaTeste(), { id: 'E261124-2', status: 'aprovada', aprovada_em: '2026-11-24T19:00:00Z',
    criada_em: '2026-11-24T18:37:00Z', vence_em: '2026-11-25T03:37:00Z', edicao: { nome: 'noite', publicar_em: '2026-11-24T21:30:00Z' } });
  const txt = rt.resumo([noAr, travada], cfg, new Date('2026-11-25T00:37:00Z'));
  assert.ok(txt.includes('Giros de hoje: 2 de 2') && txt.includes('E261124-1 (manhã): 🚀 no ar'));
  assert.ok(txt.includes('sem vídeo: E261124-2'), txt);
});

t('agente revisor: aprova pauta limpa, corrige com alerta e, sem conserto, decide sozinho (na dúvida, fica de fora)', () => {
  const rv = require('./revisor');
  const sozinho = Object.assign({}, cfg, { revisor: 'sozinho', revisor_tentativas: 2 });
  const antes = new Date('2026-11-24T09:00:00Z');
  assert.strictEqual(rv.modo({}), 'desligado', 'sem a linha no config, fica desligado');
  assert.strictEqual(rv.modo({ revisor: 'qualquer' }), 'desligado');
  assert.strictEqual(rv.modo(cfg), cfg.revisor);
  const limpa = Object.assign(pautaTeste(), { alertas: [], revisor: { problemas: [] } });
  assert.strictEqual(rv.decidirPauta(limpa, 0, sozinho, antes).acao, 'aprovar');
  const comAlerta = Object.assign(pautaTeste(), { alertas: ['palavra proibida: "absurdo"'], revisor: { problemas: ['revisor: título enganoso'] } });
  const d = rv.decidirPauta(comAlerta, 0, sozinho, antes);
  assert.strictEqual(d.acao, 'ajustar');
  assert.ok(d.instrucao.includes('absurdo') && d.instrucao.includes('título enganoso'), 'a correção leva todos os problemas');
  assert.strictEqual(rv.decidirPauta(comAlerta, 0, Object.assign({}, sozinho, { revisor: 'sombra' }), antes).acao, 'chamar', 'em sombra quem decide é o Igor');
  // esgotou as correções: título com problema de conteúdo → o código troca por texto seguro
  const ts = rv.decidirPauta(comAlerta, 2, sozinho, antes);
  assert.strictEqual(ts.acao, 'texto_seguro');
  assert.deepStrictEqual(ts.campos, ['titulo']);
  const p1 = pautaTeste(); p1.roteiro.titulo = 'Título que promete demais'; rv.aplicarTextoSeguro(p1, ['titulo', 'pergunta', 'descricao']);
  assert.ok(!/promete/.test(p1.roteiro.titulo) && p1.roteiro.pergunta.endsWith('?') && p1.roteiro.descricao.includes('Inflação'));
  assert.deepStrictEqual(p1.texto_seguro, ['titulo', 'pergunta', 'descricao']);
  // palavra proibida achada na fala da cena 2 → corta a notícia daquela cena
  const pp = pautaTeste(); pp.roteiro.cenas[1].fala = 'Um projeto absurdo passou no Senado.';
  Object.assign(pp, { alertas: ['palavra proibida: "absurdo"'], revisor: { problemas: [] } });
  const corte = rv.decidirPauta(pp, 2, sozinho, antes);
  assert.strictEqual(corte.acao, 'cortar');
  assert.deepStrictEqual(corte.noticias, [pp.roteiro.cenas[1].noticia]);
  // já cortou 2 vezes e não sabe onde está o problema → descarta e busca outro; na 3ª tentativa da edição, sai com o que tem
  const sem = Object.assign(pautaTeste(), { alertas: ['opinião/adjetivo: trecho que toma lado'], revisor: { problemas: [] }, cortes: 2 });
  assert.strictEqual(rv.decidirPauta(sem, 2, sozinho, antes).acao, 'descartar');
  assert.strictEqual(rv.decidirPauta(Object.assign(sem, { descartes_edicao: 2 }), 2, sozinho, antes).acao, 'aprovar');
  // problema só de forma não segura o giro
  const forma = Object.assign(pautaTeste(), { alertas: ['abertura longa (12 palavras; o ideal é até 9)'], revisor: { problemas: [] } });
  const df = rv.decidirPauta(forma, 2, sozinho, antes);
  assert.strictEqual(df.acao, 'aprovar');
  assert.ok(/forma/.test(df.avisos[0]));
  // a IA da revisão não respondeu: valem as travas do código
  const semRevisao = Object.assign(pautaTeste(), { alertas: ['revisão automática não rodou (503): confira'] });
  assert.strictEqual(rv.decidirPauta(semRevisao, 0, sozinho, antes).acao, 'aprovar', 'sem IA, decidem as travas do código');
  assert.strictEqual(rv.decidirSemRevisor(Object.assign(pautaTeste(), { alertas: [] }), sozinho).acao, 'aprovar');
  assert.strictEqual(rv.decidirSemRevisor(Object.assign(pautaTeste(), { alertas: ['palavra proibida: "absurdo"'] }), sozinho).acao, 'descartar');
  assert.strictEqual(rv.decidirPauta(limpa, 0, sozinho, new Date('2026-11-25T00:00:00Z')).acao, 'descartar', 'giro vencido não sai');
  assert.ok(/aprovou/.test(rv.textoDecisao({ acao: 'aprovar', motivos: [] }, 'sozinho')));
  assert.ok(/sombra/.test(rv.textoDecisao({ acao: 'aprovar', motivos: [] }, 'sombra')));
});

t('agente revisor: vídeo limpo aprova; com problema refaz; quebrado não vai ao ar', () => {
  const rv = require('./revisor');
  const sozinho = Object.assign({}, cfg, { revisor: 'sozinho' });
  const antes = new Date('2026-11-24T09:00:00Z');
  const ok = { checagem: { problemas: [], duracao: 50 } };
  const ruim = { checagem: { problemas: ['vídeo sem áudio'], duracao: 50 } };
  assert.strictEqual(rv.decidirVideo(pautaTeste(), ok, sozinho, antes).acao, 'aprovar');
  assert.strictEqual(rv.decidirVideo(pautaTeste(), ruim, sozinho, antes).acao, 'refazer');
  assert.strictEqual(rv.decidirVideo(Object.assign(pautaTeste(), { revisor_video: { refeitos: 1 } }), ruim, sozinho, antes).acao, 'falhou', 'sem som não vai ao ar');
  const longo = { checagem: { problemas: ['longo demais: 82.0 s'], duracao: 82 } };
  assert.strictEqual(rv.decidirVideo(Object.assign(pautaTeste(), { revisor_video: { refeitos: 1 } }), longo, sozinho, antes).acao, 'aprovar', 'defeito que refazer não conserta: sai');
  assert.strictEqual(rv.decidirVideo(pautaTeste(), { checagem: { problemas: [] }, falhaAnimacao: 'x' }, sozinho, antes).acao, 'refazer');
  assert.strictEqual(rv.decidirVideo(pautaTeste(), ok, sozinho, new Date('2026-11-25T00:00:00Z')).acao, 'descartar', 'vencido não sai');
});

// ------------------------------------------------------------------ histórias: volume (12/12/2026)
t('histórias: o som sai entre -15 e -13 LUFS, em estéreo e sem estourar (medido com ebur128)', () => {
  const cp = require('child_process');
  if (cp.spawnSync('ffmpeg', ['-version']).status !== 0) { console.log('   (sem FFmpeg aqui: roda só onde ele existe)'); return; }
  const hs = require('./historias');
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'evoce-vol-'));
  const mp4 = path.join(pasta, 'historia.mp4');
  // uma "história" de mentira como as de 05 a 07/12: mono, baixa (voz que liga e desliga) e com pico estourado
  cp.execFileSync('ffmpeg', ['-y', '-v', 'error', '-f', 'lavfi', '-i', 'color=c=black:s=360x640:r=10:d=12',
    '-f', 'lavfi', '-i', "aevalsrc='0.06*sin(2*PI*220*t)*(0.6+0.4*sin(2*PI*3*t))*gt(mod(t,2),0.4)+if(between(t,5,5.01),0.99,0)':s=24000:d=12",
    '-c:v', 'libx264', '-preset', 'ultrafast', '-c:a', 'aac', '-ac', '1', '-shortest', mp4]);
  const medir = a => {
    const r = cp.spawnSync('ffmpeg', ['-nostats', '-i', a, '-af', 'ebur128=peak=true', '-f', 'null', '-'], { encoding: 'utf8' }).stderr;
    const resumo = r.slice(r.lastIndexOf('Summary'));
    return { I: Number((resumo.match(/I:\s+(-?[\d.]+) LUFS/) || [])[1]), pico: Number((resumo.match(/Peak:\s+(-?[\d.]+) dBFS/) || [])[1]) };
  };
  const antes = medir(mp4);
  assert.ok(antes.I < -16, 'a história de teste começa baixa: ' + antes.I);
  hs.normalizarVolume(mp4);
  const depois = medir(mp4);
  assert.ok(depois.I >= -15 && depois.I <= -13, 'volume depois: ' + depois.I + ' LUFS (antes ' + antes.I + ')');
  assert.ok(depois.pico <= -1, 'pico depois: ' + depois.pico + ' dBFS (estourou)');
  const canais = cp.execFileSync('ffprobe', ['-v', 'error', '-select_streams', 'a', '-show_entries', 'stream=channels', '-of', 'csv=p=0', mp4], { encoding: 'utf8' }).trim();
  assert.strictEqual(canais, '2', 'som em estéreo, como o do debate');
  const dur = Number(cp.execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', mp4], { encoding: 'utf8' }));
  assert.ok(Math.abs(dur - 12) < 0.3, 'a duração não muda: ' + dur);
});

// ------------------------------------------------------------------ histórias: abertura do "Na minha cidade" (17/12/2026)
// Auditoria: em E261207-2 e E261211-1 as primeiras palavras eram "Na minha cidade," e o dilema só ficava claro depois de 5 s.
t('histórias: o "Na minha cidade" abre com o dilema em forma de pergunta (até 6 palavras, ~2 s)', () => {
  const hs = require('./historias');
  const tpl = hs.CAT.templates.na_minha_cidade;
  assert.ok(tpl.abertura && tpl.abertura_palavras, 'a regra da abertura mora no catálogo (fácil de trocar)');
  assert.strictEqual(hs.dilemaNoComeco('Na minha cidade, se você entra no caixa rápido do mercado com mais de dez itens, você paga?', 6), false);
  assert.strictEqual(hs.dilemaNoComeco('Serviço ruim, e ainda paga os dez por cento? Na minha cidade...', 6), false, '8 palavras: passa de 2 s');
  assert.strictEqual(hs.dilemaNoComeco('Paga os dez por cento? Na minha cidade, quem não paga lava a louça.', 6), true);
  assert.strictEqual(hs.dilemaNoComeco('Multa no caixa rápido? Na minha cidade...', 6), true);
  // a história de verdade de 11/12 volta para a IA; na última tentativa sai como veio (a história do dia tem de sair)
  const real = () => JSON.parse(JSON.stringify(require('../pautas/E261211-1.json').roteiro));
  const v1 = hs.validarHistoria(real(), 'na_minha_cidade', cfgReal);
  assert.ok(v1.problemas.some(p => /começar pelo dilema/.test(p)), v1.problemas.join(' | '));
  const v2 = hs.validarHistoria(real(), 'na_minha_cidade', cfgReal, { ultima: true });
  assert.ok(!v2.problemas.some(p => /começar pelo dilema/.test(p)));
  // com o dilema primeiro, passa
  const bom = real(); const i = bom.cenas.findIndex(x => x.tipo !== 'cartela');
  bom.cenas[i].texto = 'Multa no caixa rápido? ' + bom.cenas[i].texto;
  assert.ok(!hs.validarHistoria(bom, 'na_minha_cidade', cfgReal).problemas.some(p => /começar pelo dilema/.test(p)));
  // o pedido à IA leva a regra do catálogo; os outros modelos não mudam
  assert.ok(hs.pedidoDaHistoria('na_minha_cidade').includes('ABERTURA (obrigatório') && hs.pedidoDaHistoria('na_minha_cidade').includes(tpl.abertura));
  assert.ok(!hs.pedidoDaHistoria('quem_esta_errado').includes('ABERTURA (obrigatório'));
});

// ------------------------------------------------------------------ histórias: tela final do voto (12/12/2026)
// Auditoria: "ENTREGAR PRO MOT", "POSTAR NA INTERN" e "DINHEIRO DE VOLT" (05 e 07/12). O limite de 24 letras (acima) cuida
// do texto da IA; este cuida do DESENHO: historias/teste_voto.py desenha a tela final de cada modelo e confere que cada
// cartão mostra o texto inteiro, em até 2 linhas, sem passar da borda. Precisa do Pillow (no GitHub, nos workflows que
// desenham histórias); sem ele, o teste é pulado com aviso.
t('histórias: a tela final do voto mostra cada opção inteira, sem passar da borda do cartão', () => {
  const cp = require('child_process');
  if (cp.spawnSync('python3', ['-c', 'import PIL'], { encoding: 'utf8' }).status !== 0) {
    console.log('   (sem o Pillow aqui: o desenho do voto é conferido nos workflows que desenham histórias)'); return;
  }
  const r = cp.spawnSync('python3', [path.join(c.RAIZ, 'historias', 'teste_voto.py')], { encoding: 'utf8' });
  assert.strictEqual(r.status, 0, (r.stdout || '') + (r.stderr || ''));
});

// ------------------------------------------------------------------ histórias: etiqueta do nome (12/12/2026)
// Auditoria: em E261205-1 a etiqueta "LU"/"RAFA" caía na boca e nos óculos. Corrigido em 09/12 (pessoas acima de FG_Y,
// etiqueta e legenda na faixa do pé). Este teste guarda isso: lê os números do historias/render.py e do desenho.py
// (só com o Python, sem desenhar) e confere que nenhum queixo, em nenhum lugar de nenhum plano, desce até a faixa.
t('histórias: a etiqueta do nome e a legenda nunca cobrem um rosto (nenhum queixo desce até a faixa do pé)', () => {
  const cp = require('child_process');
  const py = String.raw`
import ast, json, re
src = open('historias/render.py', encoding='utf-8').read()
des = open('historias/desenho.py', encoding='utf-8').read()
lug = ast.literal_eval(re.search(r'^LUGARES = (\{.*?\n\})', src, re.M | re.S).group(1))
cab_p = ast.literal_eval(re.search(r'^CABECA_PESSOA = (\(.*?\))', src, re.M).group(1))
cab_v = ast.literal_eval(re.search(r'^CABECA_VOCE = (\(.*?\))', src, re.M).group(1))
fg = int(re.search(r'^FG_Y = (\d+)', des, re.M).group(1))
etq = re.search(r'def cap_novela.*?box_text\(d, \(W / 2, (\d+)\).*?F\("black", (\d+)\).*?pad=\((\d+), (\d+)\)', src, re.S)
print(json.dumps({'lug': {k: {str(n): v for n, v in d.items()} for k, d in lug.items()}, 'cab_p': cab_p, 'cab_v': cab_v, 'fg': fg,
  'etq': [int(x) for x in etq.groups()]}))
`;
  const g = JSON.parse(cp.execFileSync('python3', ['-c', py], { encoding: 'utf8', cwd: c.RAIZ }));
  // queixo no desenho (desenho.py → sprite: cabeça (230,230)-(970,1240) num quadro de 1200, encolhido para 560;
  // boneco do "você": (230,120)-(570,470) num quadro de 800, encolhido para 400)
  const QUEIXO_P = 1240 * 560 / 1200, QUEIXO_V = 470 * 400 / 800;
  const EMPURRA = 1.05;   // a câmera chega até 5% mais perto no close
  const problemas = [];
  for (const [plano, porN] of Object.entries(g.lug)) for (const [n, [esc, hy, xs]] of Object.entries(porN)) {
    const casos = [['adulto', hy, esc, QUEIXO_P - g.cab_p[1]], ['criança', hy + 70 * esc, esc * 0.84, QUEIXO_P - g.cab_p[1]],
      ['você', hy, esc * 1.5, QUEIXO_V - g.cab_v[1]]];
    for (const [quem, y, k, abaixo] of casos) {
      const queixo = y + abaixo * k * EMPURRA;
      if (queixo >= g.fg) problemas.push(plano + ' com ' + n + ' (' + quem + '): queixo em ' + Math.round(queixo) + ', faixa começa em ' + g.fg);
    }
  }
  assert.deepStrictEqual(problemas, []);
  // a etiqueta (centro, tamanho da letra, folga) começa abaixo de FG_Y
  const [yEtq, letra, , folga] = g.etq;
  assert.ok(yEtq - letra * 0.75 - folga > g.fg, 'etiqueta começa em ' + (yEtq - letra * 0.75 - folga) + ', acima da faixa (' + g.fg + ')');
});

// ------------------------------------------------------------------ balança: duração máxima (12/12/2026)
// E261210-2 saiu com 70 s e E261211-2 com 73 s, com o máximo de 50: a estimativa achava 44 e 51 s.
const roteiroBalancaDe = (palavrasPorParte) => {
  const fala = n => Array.from({ length: n }, (_, i) => 'palavra' + i).join(' ');
  const [g, f, a, b, v] = palavrasPorParte;
  return { formato: 'balanca', gancho_fala: fala(g), pergunta_curta: 'Foi certo?', fechamento_fala: fala(v - 4) + ' Comenta sim ou não.',
    cenas: [{ papel: 'fato', fala: fala(f), noticia: 1 }, { papel: 'a', fala: fala(a), tela: 'x', noticia: 1 }, { papel: 'b', fala: fala(b), tela: 'y', noticia: 1 }] };
};
t('balança: a estimativa usa a velocidade medida das vozes e barra o texto que não cabe em 50 s', () => {
  const max = cfgReal.duracao_max_seg;
  assert.strictEqual(cfgReal.formato, 'balanca');
  assert.ok(max <= 50, 'o máximo do canal é 50 s');
  const teto = r.palavrasQueCabem(max, r.PALAVRAS_POR_SEG_BALANCA);
  // o texto do E261210-2 (105 palavras) agora é barrado, com o número de palavras a tirar
  const longo = roteiroBalancaDe([12, 32, 23, 24, 14]);
  assert.ok(r.estimarDuracao(longo) > max, 'estimado: ' + r.estimarDuracao(longo));
  const alerta = r.travas(longo, [], cfgReal).find(m => /duração estimada/.test(m));
  assert.ok(alerta && /tire \d+/.test(alerta), alerta);
  // o que o pedido à IA manda (até o teto de palavras) cabe
  const certo = roteiroBalancaDe([12, 17, 17, 17, 12]);
  assert.ok(r.palavras([certo.gancho_fala, ...certo.cenas.map(c => c.fala), certo.fechamento_fala].join(' ')) <= teto);
  assert.ok(r.estimarDuracao(certo) <= max, 'estimado: ' + r.estimarDuracao(certo));
  assert.ok(!r.travas(certo, [], cfgReal).some(m => /duração/.test(m)));
  // o pedido à IA leva o teto de palavras (o {PALAVRAS} é trocado pelo número)
  assert.ok(require('./prompts').ROTEIRO_BALANCA.includes('{PALAVRAS}'));
});

t('balança: narração acima do máximo é acelerada (até 20%) e o que ainda passa volta para a IA encurtar', () => {
  const max = cfgReal.duracao_max_seg;
  assert.strictEqual(vz.fatorAceleracao(45, max, 1.2, 0.3), 1, 'dentro do máximo: não mexe');
  for (const total of [50, 52, 55, 59]) {
    const f = vz.fatorAceleracao(total, max, 1.2, 0.3);
    assert.ok(f > 1 && f <= 1.2, total + ' s → fator ' + f);
    assert.ok(total / f <= max, total + ' s acelerado para ' + (total / f).toFixed(1) + ' s passa de ' + max);
  }
  assert.strictEqual(vz.fatorAceleracao(70, max, 1.2, 0.3), 1.2, 'nunca mais que 20% (a voz fica estranha)');
  // o que nem acelerando cabe: o editor refaz com o texto mais curto (gravar o mesmo texto não resolve)
  assert.strictEqual(pr.cortePercentual(48, max), 0);
  assert.strictEqual(pr.cortePercentual(55, max), 20);
  assert.strictEqual(pr.cortePercentual(73, max), 40, 'no máximo 40% de uma vez');
  const rv = require('./revisor');
  const sozinho = Object.assign({}, cfgReal, { revisor: 'sozinho' });
  const pauta = Object.assign(pautaTeste(), { vence_em: '2099-01-01T00:00:00Z' });
  assert.strictEqual(rv.decidirVideo(pauta, { checagem: { problemas: ['longo demais: 70.3 s'], duracao: 70.3 } }, sozinho).acao, 'refazer');
});

t('balança: um vídeo acima do máximo é barrado na checagem técnica (folga de ' + cfgReal.duracao_folga_seg + ' s)', () => {
  const temFF = require('child_process').spawnSync('ffmpeg', ['-version']).status === 0;
  const max = cfgReal.duracao_max_seg, folga = cfgReal.duracao_folga_seg;
  assert.ok(Number.isFinite(folga) && folga <= 1, 'o E Você? não aceita mais 5 s além do máximo');
  if (!temFF) { console.log('   (sem FFmpeg aqui: a parte com vídeo de verdade roda só onde ele existe)'); return; }
  const { execFileSync } = require('child_process');
  const vd = require('./video');
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'evoce-dur-'));
  const fazer = (seg) => {
    const arq = path.join(pasta, seg + '.mp4');
    execFileSync('ffmpeg', ['-y', '-v', 'error', '-f', 'lavfi', '-i', 'color=c=black:s=' + v.LARGURA + 'x' + v.ALTURA + ':r=1:d=' + seg,
      '-f', 'lavfi', '-i', 'anullsrc=r=44100:cl=stereo', '-t', String(seg), '-c:v', 'libx264', '-preset', 'ultrafast', '-c:a', 'aac', arq]);
    return arq;
  };
  assert.deepStrictEqual(vd.conferir(fazer(max - 2), cfgReal).problemas, []);
  const longo = vd.conferir(fazer(max + folga + 1.5), cfgReal);
  assert.ok(longo.problemas.some(m => /longo demais/.test(m)), 'passou do máximo e não foi barrado: ' + longo.duracao + ' s');
  // a narração acelerada cabe mesmo (atempo de verdade) e os silêncios compridos do Gemini são encurtados
  const voz = path.join(pasta, 'voz.wav');
  execFileSync('ffmpeg', ['-y', '-v', 'error', '-f', 'lavfi', '-i', 'anullsrc=r=24000:cl=mono:d=3', '-f', 'lavfi', '-i', 'sine=f=300:r=24000:d=' + (max - 4),
    '-f', 'lavfi', '-i', 'anullsrc=r=24000:cl=mono:d=6', '-filter_complex', '[0][1][2]concat=n=3:v=0:a=1', voz]);
  const dur = a => Number(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', a], { encoding: 'utf8' }));
  const aparado = vz.apararSilencios(voz);
  assert.ok(dur(voz) - dur(aparado) > 7, 'silêncio do começo e do fim: ' + dur(voz) + ' → ' + dur(aparado) + ' s');
  const total = dur(voz);   // 3 + 46 + 6 = 55 s: passa de 50
  const f = vz.fatorAceleracao(total, max, 1.2, 0.3);
  const [rapido] = vz.acelerar([{ destino: voz, duracao: total }], f);
  assert.ok(dur(rapido.destino) <= max, 'acelerada ainda passa: ' + dur(rapido.destino) + ' s');
});

t('agente revisor assiste o vídeo: imagem ruim → troca; ainda ruim → fica de fora; sem conseguir assistir → aprova com aviso', () => {
  const rv = require('./revisor');
  const sozinho = Object.assign({}, cfg, { revisor: 'sozinho' });
  const antes = new Date('2026-11-24T09:00:00Z');
  const ok = { checagem: { problemas: [], duracao: 50 } };
  assert.strictEqual(rv.decidirVideo(pautaTeste(), ok, sozinho, antes, { problemas: [], trocas: [] }).acao, 'aprovar');
  const viu = { problemas: ['no vídeo: 14s, foto da Lua numa notícia de satélite'], trocas: [{ cena: 2, termos: 'satellite in orbit' }] };
  const d = rv.decidirVideo(pautaTeste(), ok, sozinho, antes, viu);
  assert.strictEqual(d.acao, 'refazer');
  assert.deepStrictEqual(d.trocas, [{ cena: 2, termos: 'satellite in orbit' }]);
  const d2 = rv.decidirVideo(Object.assign(pautaTeste(), { revisor_video: { refeitos: 1 } }), ok, sozinho, antes, viu);
  assert.strictEqual(d2.acao, 'refazer', 'imagem ainda ruim: refaz sem ela');
  assert.deepStrictEqual(d2.semImagem, [2]);
  const semImg = pautaTeste(); semImg.roteiro.cenas[1].sem_imagem = true; semImg.revisor_video = { refeitos: 2 };
  assert.strictEqual(rv.decidirVideo(semImg, ok, sozinho, antes, viu).acao, 'aprovar', 'depois de tirar a imagem, sai');
  const cego = { problemas: [], trocas: [], avisos: ['o revisor não conseguiu assistir o vídeo (429)'] };
  const dc = rv.decidirVideo(pautaTeste(), ok, sozinho, antes, cego);
  assert.strictEqual(dc.acao, 'aprovar', 'sem conseguir ver, vale a checagem técnica');
  assert.ok(/assistir/.test(dc.avisos[0]));
  // faixas de tempo de cada notícia (para o Groq olhar os quadros certos)
  const fx = rv.faixasDasCenas([{ tipo: 'gancho', cena: -1, duracao: 3 }, { tipo: 'cena', cena: 0, duracao: 5 }, { tipo: 'cena', cena: 0, duracao: 4 }, { tipo: 'cena', cena: 1, duracao: 6 }]);
  assert.deepStrictEqual(fx.get(0), { ini: 3, fim: 12 });
  assert.deepStrictEqual(fx.get(1), { ini: 12, fim: 18 });
  // a troca usa o mesmo caminho do "cena 2: termos" do Igor
  const p = pautaTeste();
  assert.ok(/trocada/.test(k.trocarImagem(p, 'cena 2: satellite in orbit')));
  assert.deepStrictEqual(p.roteiro.cenas[1].imagens, ['satellite in orbit']);
  // linha do tempo: em que segundo começa cada parte
  const lt = rv.linhaDoTempo([{ tipo: 'gancho', cena: -1, duracao: 3 }, { tipo: 'cena', cena: 0, duracao: 5 }, { tipo: 'cena', cena: 0, duracao: 4 },
    { tipo: 'cena', cena: 1, duracao: 10 }, { tipo: 'fechamento', cena: -2, duracao: 3 }], { cenas: [{ noticia: 1 }] });
  assert.deepStrictEqual(lt, ['ABERTURA (imagem da notícia 1): 0s a 3s', 'NOTÍCIA 1: 3s a 12s', 'NOTÍCIA 2: 12s a 22s', 'FECHAMENTO: 22s a 25s']);
});

t('agente revisor: agenda no horário da edição; edição passada e ainda válido → publica agora', () => {
  const pronta = () => Object.assign(pautaTeste(), { status: 'video_aprovado', video: { duracao: 50 }, revisor_agendar: '2026-11-24T09:00:00Z' });
  // edição 10h30 UTC (7h30), agora 9h UTC: agenda para a edição
  assert.deepStrictEqual(k.planoDoRevisor(pronta(), cfg, [], new Date('2026-11-24T09:00:00Z')), { agendar: '2026-11-24T10:30:00.000Z' });
  // edição já passou, giro vale até 17h37 UTC: o próximo horário livre (18h30 = 21h30 UTC) passa da validade → publica agora
  assert.deepStrictEqual(k.planoDoRevisor(pronta(), cfg, [], new Date('2026-11-24T12:00:00Z')), { publicarAgora: true });
  assert.deepStrictEqual(k.planoDoRevisor(pronta(), cfg, [], new Date('2026-11-24T18:00:00Z')), { vencida: true });
  assert.strictEqual(k.planoDoRevisor(Object.assign(pronta(), { agendado: '2026-11-24T10:30:00Z' }), cfg, [], new Date('2026-11-24T09:00:00Z')), null, 'já agendado');
  assert.strictEqual(k.planoDoRevisor(Object.assign(pronta(), { revisor_agendar: undefined }), cfg, [], new Date('2026-11-24T09:00:00Z')), null, 'aprovado pelo Igor: ele agenda');
});

t('aprovação manual do vídeo com o editor automático ligado: agenda sozinho na edição (E261207-2, 08/12)', () => {
  const p = Object.assign(pautaTeste(), { status: 'com_video', video: { duracao: 50 } });
  const res = k.aplicarAcao(p, 'va', '08:07', '2026-11-24T09:00:00Z', { cfg: Object.assign({}, cfg, { revisor: 'sozinho' }), ocupados: [] });
  assert.ok(res.salvar && p.revisor_agendar, 'marcado para o agendamento automático');
  assert.ok(res.mensagem.includes('sozinho no horário da edição'));
  assert.deepStrictEqual(k.planoDoRevisor(p, cfg, [], new Date('2026-11-24T09:00:00Z')), { agendar: '2026-11-24T10:30:00.000Z' });
  const q = Object.assign(pautaTeste(), { status: 'com_video', video: { duracao: 50 } });
  k.aplicarAcao(q, 'va', '08:07', '2026-11-24T09:00:00Z', { cfg: Object.assign({}, cfg, { revisor: 'desligado' }) });
  assert.ok(!q.revisor_agendar, 'editor desligado: continua pedindo o 2º clique');
  const r = Object.assign(pautaTeste(), { status: 'com_video', video: { duracao: 50 }, agendado: '2026-11-24T21:30:00Z' });
  k.aplicarAcao(r, 'va', '08:07', '2026-11-24T09:00:00Z', { cfg: Object.assign({}, cfg, { revisor: 'sozinho' }) });
  assert.ok(!r.revisor_agendar, 'já agendado à mão: não mexe');
});

t('reserva Groq: formato do Gemini vira JSON Schema; sem a chave, não entra', () => {
  const sv = require('./servicos');
  const js = sv.paraJsonSchema({ type: 'OBJECT', properties: { itens: { type: 'ARRAY', items: { type: 'OBJECT', properties: {
    id: { type: 'INTEGER' }, editoria: { type: 'STRING', enum: ['a', 'b'] } }, required: ['id'] } } }, required: ['itens'] });
  assert.deepStrictEqual(js, { type: 'object', properties: { itens: { type: 'array', items: { type: 'object',
    properties: { id: { type: 'integer' }, editoria: { type: 'string', enum: ['a', 'b'] } }, required: ['id'] } } }, required: ['itens'] });
  const guardada = process.env.GROQ_API_KEY;
  delete process.env.GROQ_API_KEY;
  assert.strictEqual(sv.groqPronto(cfg), false, 'sem o segredo, segue só com o Gemini');
  process.env.GROQ_API_KEY = 'x';
  assert.strictEqual(sv.groqPronto(cfg), !!cfg.groq_modelo);
  assert.strictEqual(sv.groqPronto(Object.assign({}, cfg, { groq_modelo: '' })), false, 'groq_modelo vazio desliga a reserva');
  if (guardada === undefined) delete process.env.GROQ_API_KEY; else process.env.GROQ_API_KEY = guardada;
});

t('editor: acha onde está o problema e corta a notícia', () => {
  const rv = require('./revisor');
  const p = pautaTeste();
  const k = p.roteiro;
  assert.deepStrictEqual(rv.localizar('revisor: notícia 3: frase que toma lado', k).noticias, [3]);
  assert.deepStrictEqual(rv.localizar('cena 1: o número 9 da tela não aparece nas matérias', k).noticias, [k.cenas[0].noticia]);
  assert.deepStrictEqual(rv.localizar('revisor: título: isca enganosa', k).campos, ['titulo']);
  assert.deepStrictEqual(rv.localizar('notícia 99: não existe', k).noticias, []);
  const sobram = rv.cortarNoticias(p, [2], ['opinião']);
  assert.strictEqual(sobram, 2);
  assert.ok(!p.noticias.some(n => n.n === 2) && p.cortadas[0].n === 2 && p.cortes === 1);
});

// ================================================================== pauta sob encomenda (/pauta, 03/12/2026)
t('encomenda: entra na primeira edição sem giro; nunca dois vídeos no mesmo horário', () => {
  const agora = new Date('2026-12-03T13:00:00Z');   // 10h de Brasília
  const hoje19 = '2026-12-03T22:00:00.000Z', amanha19 = '2026-12-04T22:00:00.000Z';
  const giro = (iso, status = 'aguardando') => ({ edicao: { publicar_em: iso }, status });
  assert.strictEqual(pa.edicaoLivre(cfgReal, [], agora).publicar_em, hoje19, 'sem giro: a edição de hoje');
  assert.strictEqual(pa.edicaoLivre(cfgReal, [giro(hoje19)], agora).publicar_em, amanha19, 'hoje já tem giro: amanhã');
  assert.strictEqual(pa.edicaoLivre(cfgReal, [giro(hoje19, 'descartada')], agora).publicar_em, hoje19, 'giro descartado libera a edição');
  assert.strictEqual(pa.edicaoLivre(cfgReal, [giro(hoje19), giro(amanha19)], agora).publicar_em, '2026-12-05T22:00:00.000Z');
  // encomenda (desdeAmanha): o debate de hoje fica; o pedido vai para a 1ª edição livre a partir de amanhã
  assert.strictEqual(pa.edicaoLivre(cfgReal, [], agora, true).publicar_em, amanha19, 'pedido de manhã: amanhã, não hoje');
  assert.strictEqual(pa.edicaoLivre(cfgReal, [giro(amanha19)], agora, true).publicar_em, '2026-12-05T22:00:00.000Z', 'amanhã ocupado: depois de amanhã');
  assert.strictEqual(pa.edicaoLivre(cfgReal, [], new Date('2026-12-04T01:00:00Z'), true).publicar_em, amanha19, '22h do dia 3: dia 4');
  // a encomenda ocupa a edição: a rodada normal daquela edição vê que já tem giro e não faz outro
  assert.ok(pa.jaTemGiro([Object.assign(giro(hoje19), { encomenda: { pedido: 'x' } })], { publicar_em: hoje19 }));
  // um tema em 4 partes entra uma vez só no giro (antes vinha repetido 4 vezes)
  assert.strictEqual(pa.separarNoticias([{ n: 1 }], { cenas: [{ noticia: 1 }, { noticia: 1 }, { noticia: 1 }] }).usadas.length, 1);
  // agendamento: horário da edição já ocupado por outro vídeo → próximo horário livre
  const p = pautaTeste();
  assert.strictEqual(k.horarioDaEdicao(p, cfg, [], new Date('2026-11-24T09:00:00Z')), '2026-11-24T10:30:00.000Z');
  assert.strictEqual(k.horarioDaEdicao(p, cfg, ['2026-11-24T10:30:00Z'], new Date('2026-11-24T09:00:00Z')), '2026-11-24T21:30:00.000Z');
});

t('encomenda: /pauta, pedido limpo, mensagem do Telegram e workflow seguro', () => {
  const en = require('./encomenda');
  assert.deepStrictEqual(k.lerComando('/pauta fim da escala 6x1'), { comando: 'pauta', resto: 'fim da escala 6x1' });
  assert.strictEqual(en.limparPedido('  fim   da\n escala 6x1 '), 'fim da escala 6x1');
  assert.strictEqual(en.limparPedido('   '), '');
  assert.strictEqual(en.limparPedido('a'.repeat(900)).length, en.LIMITE);
  // aprovada pelo editor: o giro completo, a decisão e o aviso da produção
  const p = Object.assign(pautaTeste(), { status: 'aprovada',
    encomenda: { pedido: 'fim da escala 6x1', modo: 'sozinho', decisao: { acao: 'aprovar', motivos: [], avisos: [] }, repetido: true } });
  const txt = en.textoEncomenda(p);
  assert.ok(txt.includes('você pediu: "fim da escala 6x1"') && txt.includes('Roteiro') && txt.includes('Editor aprovou') && txt.includes('produção'));
  assert.ok(txt.includes('parecido com um que já foi ao ar'));
  // descartada pelo editor: explica o motivo e não mostra roteiro
  const d = Object.assign(pautaTeste(), { status: 'descartada',
    encomenda: { pedido: 'x', modo: 'sozinho', decisao: { acao: 'descartar', motivos: ['opinião na notícia 1'] } } });
  const td = en.textoEncomenda(d);
  assert.ok(td.includes('opinião na notícia 1') && td.includes('Não vira vídeo') && !td.includes('Roteiro'));
  // workflow: texto só por env, grupo próprio, testes antes, salva só pautas/
  const txtYml = fs.readFileSync(path.join(__dirname, '..', '.github', 'workflows', 'encomenda.yml'), 'utf8');
  const wf = require('js-yaml').load(txtYml);
  const job = wf.jobs.encomenda;
  assert.ok(wf.on.workflow_dispatch.inputs.pauta.required);
  assert.strictEqual(job.env.PAUTA, '${{ inputs.pauta }}');
  assert.ok(job.steps.every(s => !String(s.run || '').includes('inputs.')), 'pedido colado no comando');
  assert.ok(wf.concurrency.group !== 'giro-dados' && wf.concurrency['cancel-in-progress'] === false);
  assert.ok(job.steps.some(s => s.run === 'node robo/teste.js'));
  assert.ok(job.steps.filter(s => /git add/.test(s.run || '')).every(s => /git add pautas 2/.test(s.run) && !/dados/.test(s.run)));
});

// ================================================================== largada (Cloudflare, 02/12/2026)
t('largada: cada horário do config.yml tem o cron de reserva no pautas.yml (Brasília = UTC−3)', () => {
  const yml = fs.readFileSync(path.join(__dirname, '..', '.github', 'workflows', 'pautas.yml'), 'utf8');
  assert.ok(Array.isArray(cfgReal.largadas) && cfgReal.largadas.length, 'falta largadas no config.yml');
  for (const h of cfgReal.largadas) {
    const [hh, mm] = String(h).split(':').map(Number);
    assert.ok(yml.includes("cron: '" + mm + ' ' + ((hh + 3) % 24) + " * * *'"), 'sem cron de reserva para a largada ' + h);
  }
  assert.ok(/repository_dispatch:[\s\S]*largada/.test(yml), 'pautas.yml não atende a largada');
});

// ------------------------------------------------------------------ histórias desenhadas (05/12/2026)
// ================================================================== estoque de reserva (21/12/2026)
const rsv = require('./reserva');
const cfgR = { edicoes: [{ nome: 'noite', publica: '19:00' }], historias: { ativo: true, publica: '12:00' }, reserva: { ativo: true, minimo: 3, espera_min: 10, janela_horas: 3, validade_dias: 45 } };
const MEIODIA = '2026-12-22T15:00:00.000Z', NOITE = '2026-12-22T22:00:00.000Z';
const reservaT = (n, extra) => Object.assign({ id: 'E261220-' + n, tipo: 'historia', reserva: true, status: 'video_aprovado', criada_em: '2026-12-20T0' + n + ':00:00Z',
  vence_em: '2027-02-01T00:00:00Z', video: {}, roteiro: { titulo: 'R' + n }, edicao: { nome: 'reserva', publicar_em: null }, redes: {} }, extra || {});
t('reserva: horário vazio usa a mais antiga; coberto, cedo demais ou tarde demais não usa', () => {
  const r2 = [reservaT(2), reservaT(1)], as = h => new Date('2026-12-22T' + h + ':00Z');
  assert.deepStrictEqual(rsv.horarios(cfgR, as('15:10')), [MEIODIA, NOITE]);
  const p = rsv.plano(cfgR, r2, as('15:10'));
  assert.strictEqual(p.length, 1); assert.strictEqual(p[0].slot, MEIODIA); assert.strictEqual(p[0].pauta.id, 'E261220-1');
  assert.deepStrictEqual(rsv.plano(cfgR, r2, as('15:05')), [], '5 min depois ainda espera');
  assert.deepStrictEqual(rsv.plano(cfgR, r2, as('18:30')), [], 'passou da janela de 3 h');
  assert.deepStrictEqual(rsv.plano(Object.assign({}, cfgR, { reserva: { ativo: false } }), r2, as('15:10')), [], 'desligado');
  const doDia = x => Object.assign({ id: 'E261221-1', tipo: 'historia', status: 'video_aprovado', video: {}, redes: {}, edicao: { publicar_em: MEIODIA } }, x);
  assert.deepStrictEqual(rsv.plano(cfgR, r2.concat(doDia({ redes: { instagram: { quando: '2026-12-22T15:02:19+0000' } } })), as('15:10')), [], 'já saiu');
  assert.deepStrictEqual(rsv.plano(cfgR, r2.concat(doDia({ agendado: '2026-12-22T15:20:00Z' })), as('15:10')), [], 'nova tentativa marcada');
  assert.strictEqual(rsv.plano(cfgR, r2.concat(doDia({ status: 'com_video' })), as('15:10')).length, 1, 'vídeo pronto mas parado esperando aprovação não cobre');
  assert.strictEqual(rsv.plano(cfgR, [], as('15:10'))[0].pauta, null, 'estoque vazio');
  assert.strictEqual(rsv.prontas([reservaT(1, { vence_em: '2026-12-01T00:00:00Z' }), reservaT(2, { status: 'com_video' })], as('15:10')).length, 0);
  assert.ok(rsv.faltaReserva(cfgR, r2, as('15:10')) && !rsv.faltaReserva(cfgR, r2.concat(reservaT(3, { status: 'aprovada', video: null })), as('15:10')), 'conta a que está em produção');
});
// ================================================================== teste das 19h (30/12/2026)
const t19 = require('./teste19');
const cfg19 = { ...cfgR, historias: { ativo: true, publica: '12:00', validade_horas: 6, templates: ['quem_esta_errado', 'e_se_fosse_voce', 'na_minha_cidade', 'sou_obrigado'],
  teste_19h: { ativo: true, de: '2027-01-01', ate: '2027-01-14' } } };
const S19 = '2027-01-05T22:00:00.000Z', S12 = '2027-01-05T15:00:00.000Z';
const hist19 = (id, slot, template, titulo, extra) => Object.assign({ id, tipo: 'historia', template, tema: titulo, roteiro: { titulo, descricao: titulo }, status: 'video_aprovado', video: {}, redes: {}, edicao: { publicar_em: slot } }, extra || {});
t('teste das 19h: vale pela data em que o vídeo sai, do primeiro ao último dia, e desliga fácil', () => {
  assert.ok(!t19.ehDia(cfg19, '2026-12-31T22:00:00.000Z')); assert.ok(t19.ehDia(cfg19, '2027-01-01T22:00:00.000Z'));
  assert.ok(t19.ehDia(cfg19, '2027-01-14T22:00:00.000Z')); assert.ok(!t19.ehDia(cfg19, '2027-01-15T22:00:00.000Z'), 'acabou: volta ao normal');
  assert.ok(!t19.ehDia(cfg19, S12), 'a das 12h não é do teste');
  assert.ok(!t19.ehDia({ ...cfg19, historias: { ...cfg19.historias, teste_19h: { ativo: false, de: '2027-01-01', ate: '2027-01-14' } } }, S19));
  assert.ok(!t19.ehDia({ ...cfg19, historias: { ativo: true } }, S19), 'sem a chave no config, nada muda');
  const x = cfgReal.historias.teste_19h; assert.strictEqual((Date.parse(x.ate) - Date.parse(x.de)) / 86400000 + 1, 14, '14 dias');
  assert.ok(typeof x.de === 'string' && agd.edicoes(cfgReal).some(e => e.hora === 19));
});
t('teste das 19h: as duas histórias do dia não repetem template nem tema', () => {
  const doze = hist19('E270104-1', S12, 'quem_esta_errado', 'Vizinho estacionou na vaga da garagem do prédio');
  const deOntem = hist19('E270103-1', '2027-01-04T15:00:00.000Z', 'sou_obrigado', 'Ontem');
  assert.deepStrictEqual(t19.outrasDoDia([doze, deOntem], S19).map(p => p.id), ['E270104-1']);
  assert.ok(t19.repete({ template: 'quem_esta_errado', tema: 'Bolo de aniversário' }, [doze]), 'template');
  assert.ok(t19.repete({ template: 'sou_obrigado', tema: 'Estacionou na vaga da garagem do vizinho' }, [doze]), 'tema');
  assert.ok(!t19.repete({ template: 'sou_obrigado', tema: 'Bolo de aniversário no trabalho' }, [doze]));
  for (let i = 0; i < 6; i++) assert.notStrictEqual(require('./historias').escolherTemplate(cfg19, Array.from({ length: i }, (_, j) => ({ template: cfg19.historias.templates[j % 4] })), ['quem_esta_errado']), 'quem_esta_errado');
  // reserva: pula a que repete o template do dia; fora do teste vale a ordem de sempre
  const fila = [hist19('E261224-1', null, 'quem_esta_errado', 'A', { reserva: true, criada_em: '1' }), hist19('E261225-1', null, 'e_se_fosse_voce', 'B', { reserva: true, criada_em: '2' })];
  const noAr12 = { ...doze, redes: { instagram: { quando: S12 } } };
  assert.strictEqual(rsv.plano(cfg19, fila.concat(noAr12), new Date('2027-01-05T22:15:00Z'))[0].pauta.id, 'E261225-1');
  assert.strictEqual(rsv.plano(cfgR, fila.concat(noAr12), new Date('2027-01-05T22:15:00Z'))[0].pauta.id, 'E261224-1');
});
t('teste das 19h: debate e história não saem juntos (a história vai para o estoque)', () => {
  const h = hist19('E270105-19', S19, 'sou_obrigado', 'X', { teste_19h: true, status: 'com_video' });
  const deb = { id: 'E270105-1', status: 'video_aprovado', agendado: S19, edicao: { publicar_em: S19 }, redes: {} };
  assert.ok(!rsv.viraReserva(h, [h], cfg19, new Date('2027-01-05T20:00:00Z')));
  assert.ok(rsv.viraReserva(h, [h, deb], cfg19, new Date('2027-01-05T20:00:00Z')) && h.reserva && !h.teste_19h && !h.edicao.publicar_em);
});
t('teste das 19h: comparação usa a leitura perto de 48 h e separa os grupos', () => {
  const ps = [hist19('A', S12, 'x', 'a'), hist19('B', S12, 'x', 'b', { roteiro: { curta: true } }), hist19('C', S19, 'x', 'c', { teste_19h: true }), hist19('Z', '2026-12-30T15:00:00Z', 'x', 'z'),
    { id: 'D', status: 'video_aprovado', edicao: { publicar_em: '2026-12-20T22:00:00.000Z' } }, { id: 'Q', tipo: 'dia_a_dia', status: 'video_aprovado', edicao: { publicar_em: '2026-12-21T22:00:00.000Z' } }, { id: 'V', status: 'video_aprovado', edicao: { publicar_em: '2026-12-10T22:00:00.000Z' } }];
  assert.deepStrictEqual(Object.values(t19.grupos(cfg19, ps)), [['A', 'B'], ['A'], ['C'], ['D'], ['Q']]);
  const l = (id, h, v, seg, rede = 'instagram') => ({ id, rede, horas_no_ar: h, duracao: 50, numeros: { visualizacoes: v, tempo_medio_s: seg } });
  const linhas = [l('A', 27, 5, 1), l('A', 51, 100, 25), l('A', 58, 999, 50), l('B', 40, 300, 25), l('C', 47, 1080, 40), l('C', 75, 5000, 40), l('D', 30, 80, 10), l('C', 47, 0, undefined, 'youtube')];
  assert.strictEqual(t19.leituras48h(linhas).find(x => x.id === 'A').numeros.visualizacoes, 100);
  const txt = t19.comparacao(linhas, ps, cfg19);
  assert.ok(/Instagram: 200 views · assistem 50% \(2/.test(txt), txt); assert.ok(/Instagram: 1\.080 views · assistem 80% \(1/.test(txt)); assert.ok(/YouTube: 0 views · assistem sem dado/.test(txt));
  assert.ok(!t19.horaDeComparar(cfg19, null, new Date('2027-01-17T09:00:00Z')) && t19.horaDeComparar(cfg19, null, new Date('2027-01-17T10:30:00Z')));
  assert.ok(!t19.horaDeComparar(cfg19, { de: '2027-01-01', ate: '2027-01-14' }, new Date('2027-01-20T10:30:00Z')), 'manda uma vez só');
});
async function testesTeste19() {
  const agora = new Date('2027-01-05T19:37:00Z'), ed = { nome: 'dia', publicar_em: S19 };
  const doze = hist19('E270104-1', S12, 'quem_esta_errado', 'Vaga da garagem');
  const res = (id, tpl) => hist19(id, null, tpl, 'Reserva ' + id, { reserva: true, vence_em: '2027-02-01T00:00:00Z', criada_em: id });
  const roda = async (pautas, fazer, quando = agora) => { const s = [], d = []; const saida = await t19.rodada(cfg19, pautas, ed, quando, { fazer: fazer || (async () => { throw new Error('não era para escrever'); }), salvar: p => s.push(p.id), avisar: async () => {}, disparar: async (a, b) => { d.push(a); return true; } }); return { saida, s, d }; };
  let escreveu = 0;
  assert.strictEqual((await roda([doze], async () => { escreveu++; })).saida, 'pronto'); assert.strictEqual(escreveu, 1, 'a das 12h do mesmo dia não conta como "já existe"');
  assert.deepStrictEqual(await roda([doze, hist19('E270104-19', S19, 'sou_obrigado', 'Y', { teste_19h: true })]), { saida: 'pronto', s: [], d: [] }, 'já existe a das 19h');
  // falhou: a reserva que não repete o template entra no horário e é agendada pelos cliques
  const r1 = res('E261224-1', 'quem_esta_errado'), r2 = res('E261225-1', 'e_se_fosse_voce');
  assert.deepStrictEqual(await roda([doze, r1, r2]), { saida: 'pronto', s: ['E261225-1'], d: ['cliques.yml'] });
  assert.ok(!r2.reserva && r2.teste_19h && r2.edicao.publicar_em === S19 && r2.vence_em === '2027-01-06T04:00:00.000Z' && r1.reserva);
  const pl = k.planoDoRevisor(r2, cfg19, [doze, r1, r2], agora); assert.ok(pl && JSON.stringify(pl).includes(S19), 'os cliques agendam para as 19h: ' + JSON.stringify(pl));
  assert.ok(pa.jaTemGiro([r2], ed), 'horário ocupado: não sai debate junto');
  assert.strictEqual((await roda([doze, r1])).saida, 'debate', 'sem reserva que sirva');
  assert.strictEqual((await roda([{ id: 'E270105-2', status: 'descartada', edicao: ed }, r1])).saida, 'debate', 'debate reprovado → outro debate');
  // parada sem vídeo: pede a produção de novo 1 vez; depois, plano B
  const parada = hist19('E270104-19', S19, 'sou_obrigado', 'Y', { teste_19h: true, status: 'aprovada', video: null, aprovada_em: '2027-01-05T01:00:00Z' });
  assert.deepStrictEqual(await roda([doze, parada]), { saida: 'pronto', s: ['E270104-19'], d: ['producao.yml'] });
  assert.strictEqual((await roda([doze, parada], null, new Date('2027-01-05T21:30:00Z'))).saida, 'debate'); assert.strictEqual(parada.status, 'descartada');
  // vídeo reprovado pelo editor e sem reserva: chama o debate de notícia
  const ruim = hist19('E270104-20', S19, 'sou_obrigado', 'W', { teste_19h: true }), d = [];
  await t19.videoReprovado(cfg19, [doze, ruim], ruim, ['sem som'], agora, { salvar: () => {}, avisar: async () => {}, disparar: async (a, b) => { d.push([a, b]); return true; } });
  assert.deepStrictEqual(d, [['pautas.yml', { tipo: 'noticia' }]]); assert.ok(!pa.jaTemGiro([ruim], ed));
  n++; console.log('✅ teste das 19h: história → reserva → debate, sem dois vídeos no mesmo horário');
}
async function testesReserva() {   // assíncrono: roda no fim, na fila
  const k = require('./cliques'), agora = new Date('2026-12-22T15:10:30Z');
  const atrasada = { id: 'E261221-1', tipo: 'historia', status: 'video_aprovado', revisor_agendar: 'x', video: {}, redes: {}, edicao: { publicar_em: MEIODIA }, vence_em: '2026-12-22T21:00:00Z' };
  const pautas = [reservaT(1), reservaT(2), atrasada], salvas = [], avisos = [], marcados = [], buf = [];
  const m = { pautas, salvar: p => salvas.push(p.id), avisar: async x => { avisos.push(x); }, buffer: async (p, q) => { buf.push([p.id, q]); }, marcar: async (id, q) => { marcados.push([id, q]); } };
  await k.cobrirHorarios(cfgR, agora, m);
  assert.deepStrictEqual(salvas, ['E261220-1']); assert.deepStrictEqual(buf, [['E261220-1', null]]); assert.ok(/sobraram: 1/.test(avisos[0]));
  assert.strictEqual(pautas[0].agendado, agora.toISOString()); assert.strictEqual(k.motivoNaoPublica(pautas[0], agora), null, 'pronta para a publicação de sempre');
  assert.deepStrictEqual(marcados, [['E261222-9019', '2026-12-22T22:10:00.000Z'], ['E261223-9012', '2026-12-23T15:10:00.000Z']]);
  for (const [id] of marcados) assert.ok(/^E\d{6}-\d+$/.test(id), 'formato que o Worker aceita');
  delete pautas[0].agendado;   // a rede recusou 3 vezes
  await k.cobrirHorarios(cfgR, new Date('2026-12-22T16:00:00Z'), m);
  assert.strictEqual(salvas.length, 1, 'não gasta a segunda reserva no mesmo horário');
  assert.ok(rsv.viraReserva(atrasada, pautas, cfgR, agora) && atrasada.reserva && !atrasada.revisor_agendar && atrasada.vence_em > '2027-02-01');
  assert.strictEqual(k.planoDoRevisor(Object.assign(reservaT(2), { revisor_agendar: 'x' }), cfgR, [], agora), null, 'reserva não se agenda sozinha');
  n++; console.log('✅ reserva: cobre o horário com 1 só, não repete na rodada seguinte, e a história atrasada vira reserva');
}
t('reserva: a pauta nasce sem horário, com validade longa, e fica no fim da fila de produção', () => {
  const agora = new Date('2026-12-21T23:37:00Z'), h = require('./historias');
  const k = Object.assign(historiaTeste(), { template: 'quem_esta_errado', duracao_estimada: 50, pergunta: { fala: 'Quem?', opcoes: ['A', 'B'] } });
  const p = h.montarPauta(k, 'E261221-3', { nome: 'reserva', texto: 'reserva', publicar_em: null }, cfgR, agora);
  assert.ok(p.reserva && p.vence_em === '2027-02-04T23:37:00.000Z'); assert.ok(/RESERVA/.test(h.textoDaHistoria(p)));
  assert.ok(!h.montarPauta(k, 'E261221-4', { publicar_em: MEIODIA }, cfgR, agora).reserva);
  const fila = require('./producao').filaDeProducao([p, { id: 'E261222-1', status: 'aprovada', aprovada_em: '2026-12-22T19:40:00Z' }], agora);
  assert.deepStrictEqual(fila.map(x => x.id), ['E261222-1', 'E261221-3']);
});

const hs = require('./historias');
function historiaTeste() {
  return { titulo: 'O vizinho pegou a vaga dela?', capa: 'VIZINHO x VIZINHA', descricao: 'A vaga é da rua ou de quem chegou primeiro?',
    elenco: [{ personagem: 'lu', nome: 'Dona Lu' }, { personagem: 'marcos', nome: 'Marcos' }, { personagem: 'inventado', nome: 'X' }],
    cenas: [
      { tipo: 'fala', quem: 'lu', texto: 'Você estacionou na minha vaga de novo, Marcos? É a terceira vez nesta semana, eu já cansei de pedir com educação.', cenario: 'rua', presentes: ['lu', 'marcos'], expressoes: [{ personagem: 'lu', expressao: 'bravo' }], plano: 'close' },
      { tipo: 'fala', quem: 'marcos', texto: 'Foi só meia hora, Dona Lu. Eu tava descarregando a mudança e não tinha outro lugar na rua inteira.', presentes: ['lu', 'marcos'], plano: 'close' },
      { tipo: 'cartela', texto: 'A vaga é dela há vinte anos...' },
      { tipo: 'fala', quem: 'lu', texto: 'Meia hora que virou a tarde inteira. Eu fiquei rodando o bairro com as compras no carro, e o sorvete derreteu todinho.', presentes: ['lu', 'marcos'], expressoes: [{ personagem: 'lu', expressao: 'zangadíssima' }], plano: 'dupla' },
      { tipo: 'fala', quem: 'marcos', texto: 'Mas a vaga é da rua, Dona Lu. Não tem placa com o nome da senhora em lugar nenhum, eu procurei.', presentes: ['lu', 'marcos'], plano: 'aberto' },
      { tipo: 'cartela', texto: 'Só que tinha um detalhe...' },
      { tipo: 'fala', quem: 'marcos', texto: 'E o carro que fica na garagem da senhora, hein? É do seu filho, que nem mora mais aqui faz dois anos.', presentes: ['lu', 'marcos'], plano: 'close' },
      { tipo: 'fala', quem: 'lu', texto: 'Isso não é da sua conta, menino. A garagem é minha e eu guardo o que eu quiser lá dentro.', presentes: ['lu', 'marcos'], plano: 'close' },
    ],
    pergunta: { fala: 'Quem está errado? Comenta, e não vale mentir.', opcoes: [] }, hashtags: ['#vizinhos', 'debate'] };
}
t('histórias: rodízio dos templates (nunca usado primeiro; depois o que está há mais tempo sem sair)', () => {
  const cfgH = { historias: { templates: ['quem_esta_errado', 'e_se_fosse_voce', 'na_minha_cidade'] } };
  assert.strictEqual(hs.escolherTemplate(cfgH, []), 'quem_esta_errado');
  assert.strictEqual(hs.escolherTemplate(cfgH, [{ template: 'quem_esta_errado' }]), 'e_se_fosse_voce');
  assert.strictEqual(hs.escolherTemplate(cfgH, [{ template: 'quem_esta_errado' }, { template: 'e_se_fosse_voce' }, { template: 'na_minha_cidade' },
    { template: 'quem_esta_errado' }]), 'e_se_fosse_voce');
  assert.strictEqual(hs.escolherTemplate({ historias: { templates: ['na_minha_cidade', 'nao_existe'] } }, []), 'na_minha_cidade');
});
t('histórias: o modelo reserva é sempre DIFERENTE do modelo da história (503 de 17/12)', () => {
  const base = { modelo: 'gemini-3.5-flash-lite', modelo_reserva: 'gemini-3.6-flash' };
  assert.deepStrictEqual(hs.cfgModeloHistoria(base, 'gemini-3.6-flash'),
    { modelo: 'gemini-3.6-flash', modelo_reserva: 'gemini-3.5-flash-lite' });   // reserva igual → usa o modelo de todo dia
  assert.strictEqual(hs.cfgModeloHistoria(base, 'outro').modelo_reserva, 'gemini-3.6-flash');   // reserva diferente → fica
  assert.strictEqual(hs.cfgModeloHistoria(base, ''), base);   // sem modelo próprio → config como está
});
t('histórias: banco de ideias lê, usa os nomes dos templates, não repete e entra no pedido da IA', () => {
  const banco = hs.lerBanco();
  assert.ok(Object.keys(banco).length, 'historias/banco.yml vazio ou com erro de formato');
  for (const tpl of Object.keys(banco)) assert.ok(hs.TEMPLATES.includes(tpl), 'lista "' + tpl + '" do historias/banco.yml não é um template do catálogo');
  const b = { quem_esta_errado: ['Marmita trocada', 'Carro sem gasolina'], e_se_fosse_voce: [] };
  assert.strictEqual(hs.ideiaDoBanco(b, 'quem_esta_errado', []), 'Marmita trocada');
  assert.strictEqual(hs.ideiaDoBanco(b, 'quem_esta_errado', [{ ideia_banco: 'marmita  TROCADA' }]), 'Carro sem gasolina', 'a que já saiu não volta');
  assert.strictEqual(hs.ideiaDoBanco(b, 'quem_esta_errado', [{ ideia_banco: 'Marmita trocada' }, { ideia_banco: 'Carro sem gasolina' }]), null, 'acabou: a IA inventa');
  assert.strictEqual(hs.ideiaDoBanco(b, 'e_se_fosse_voce', []), null);
  assert.strictEqual(hs.ideiaDoBanco(b, 'na_minha_cidade', []), null);
  assert.ok(hs.pedidoDaHistoria('quem_esta_errado', [], 'Marmita trocada').includes('IDEIA DO DONO DO CANAL') && hs.pedidoDaHistoria('quem_esta_errado', [], 'Marmita trocada').includes('Marmita trocada'));
  assert.ok(!hs.pedidoDaHistoria('quem_esta_errado', []).includes('IDEIA DO DONO'), 'sem ideia, o pedido fica como antes');
});
t('histórias: o código conserta o que dá e barra o que não dá (catálogo, voto, tamanho)', () => {
  const { k, problemas } = hs.validarHistoria(historiaTeste(), 'quem_esta_errado', cfgReal);
  assert.deepStrictEqual(k.elenco.map(e => e.personagem), ['lu', 'marcos'], 'personagem fora do catálogo sai do elenco');
  assert.deepStrictEqual(k.pergunta.opcoes, ['Dona Lu', 'Marcos'], 'no "Quem está errado?" as opções são o elenco');
  assert.strictEqual(k.cenas[1].cenario, 'rua', 'cena sem cenário herda o anterior');
  assert.strictEqual(k.cenas[3].expressoes[0].expressao, 'neutro', 'expressão fora do catálogo vira neutro');
  assert.deepStrictEqual(k.hashtags, ['vizinhos', 'debate']);
  assert.deepStrictEqual(problemas, [], problemas.join(' | '));
  assert.ok(k.duracao_estimada >= 35 && k.duracao_estimada <= 90, 'duração estimada: ' + k.duracao_estimada);
  const ruim = historiaTeste(); ruim.cenas = ruim.cenas.slice(0, 3); ruim.cenas[0].texto += ' Que absurdo!';
  const p2 = hs.validarHistoria(ruim, 'quem_esta_errado', cfgReal).problemas.join(' | ');
  assert.ok(/5 a 14 cenas/.test(p2) && /curta demais/.test(p2) && /palavra proibida: absurdo/.test(p2), p2);
  const crianca = hs.validarHistoria(historiaTeste(), 'na_minha_cidade', cfgReal).problemas.join(' | ');
  assert.ok(/criança/.test(crianca) && /fato_real/.test(crianca) && /2 opções/.test(crianca), crianca);
  // 08/12: na última tentativa a folga de 5 s some (uma história de 92 s com máximo 95 não derruba o dia)
  const dur = hs.estimarDuracao(k);
  const apertado = Object.assign({}, cfgReal, { historias: Object.assign({}, cfgReal.historias, { duracao_max_seg: Math.ceil(dur) + 3, duracao_min_seg: 10 }) });
  assert.ok(/longa demais/.test(hs.validarHistoria(historiaTeste(), 'quem_esta_errado', apertado).problemas.join(' | ')));
  assert.deepStrictEqual(hs.validarHistoria(historiaTeste(), 'quem_esta_errado', apertado, { ultima: true }).problemas, []);
});
t('histórias: "quem" com o nome em vez do id, ou personagem esquecido no elenco, o código conserta (20/12/2026)', () => {
  const h = historiaTeste();
  h.cenas[1].quem = 'Marcos';              // o nome, não o id
  h.cenas[4].quem = 'cida';                // do catálogo, mas fora do elenco: entra (cabe até 3)
  const { k, problemas } = hs.validarHistoria(h, 'quem_esta_errado', cfgReal);
  assert.deepStrictEqual(k.elenco.map(e => e.personagem), ['lu', 'marcos', 'cida']);
  assert.strictEqual(k.cenas[1].quem, 'marcos');
  assert.ok(!problemas.some(p => /elenco/.test(p)), problemas.join(' | '));
  const ruim = historiaTeste(); ruim.cenas[1].quem = 'fulano';
  const p2 = hs.validarHistoria(ruim, 'quem_esta_errado', cfgReal).problemas.join(' | ');
  assert.ok(/"quem": "fulano"; use um destes ids: lu, marcos/.test(p2), 'o aviso diz quem e quais ids valem: ' + p2);
});
t('histórias: o catálogo do Node e do Python é o mesmo arquivo, e cada template tem o seu jeito', () => {
  for (const p of Object.values(hs.CAT.personagens)) assert.ok(/^pt-BR-/.test(p.voz) && p.descricao && ['f', 'm'].includes(p.genero));
  assert.ok(['biel', 'rafa'].every(x => hs.CAT.personagens[x].faixa === 'crianca'));
  const desenho = fs.readFileSync(path.join(__dirname, '..', 'historias', 'desenho.py'), 'utf8');
  for (const x of Object.keys(hs.CAT.personagens)) assert.ok(desenho.includes('"' + x + '":'), 'personagem sem desenho: ' + x);
  for (const x of Object.keys(hs.CAT.cenarios)) assert.ok(desenho.includes('"' + x + '":'), 'cenário sem desenho: ' + x);
  for (const tpl of hs.TEMPLATES) assert.ok(hs.pedidoDaHistoria(tpl, ['Sogra x nora']).includes('Sogra x nora'));
});
t('histórias: opção do voto cabe inteira no botão e o objeto em close vem do catálogo (09/12/2026)', () => {
  assert.strictEqual(hs.cortarNaPalavra('Entregar pro motorista agora', 24), 'Entregar pro motorista');
  assert.strictEqual(hs.cortarNaPalavra('Leva pra casa', 24), 'Leva pra casa');
  const dilema = () => { const x = historiaTeste(); x.elenco = x.elenco.slice(0, 2); x.cenas.forEach(c => { if (c.tipo === 'fala') c.tipo = 'narracao'; });
    x.cenas[1].plano = 'objeto'; x.cenas[1].objeto = 'envelope_dinheiro'; x.cenas[3].plano = 'objeto'; x.cenas[3].objeto = 'disco_voador';
    x.pergunta = { fala: 'E aí, você entrega ou leva? Comenta.', opcoes: ['Entregar pro motorista agora mesmo', 'Leva pra casa'] }; return x; };
  const a = hs.validarHistoria(dilema(), 'e_se_fosse_voce', cfgReal);
  assert.ok(a.problemas.some(p => /opção do voto longa demais/.test(p)), a.problemas.join(' | '));
  assert.deepStrictEqual([a.k.cenas[1].plano, a.k.cenas[1].objeto], ['objeto', 'envelope_dinheiro']);
  assert.strictEqual(a.k.cenas[3].plano, 'dupla', 'objeto fora do catálogo vira plano de todos');
  const b = hs.validarHistoria(dilema(), 'e_se_fosse_voce', cfgReal, { ultima: true });
  assert.ok(!b.problemas.some(p => /opção do voto/.test(p)), 'na última tentativa corta, não barra');
  assert.ok(b.k.pergunta.opcoes.every(o => o.length <= hs.MAX_OPCAO && !/\s$/.test(o)), b.k.pergunta.opcoes.join(' | '));
  assert.ok(hs.pedidoDaHistoria('e_se_fosse_voce', []).includes('envelope_dinheiro'), 'a IA vê os objetos');
  const desenho = fs.readFileSync(path.join(__dirname, '..', 'historias', 'desenho.py'), 'utf8');
  for (const x of hs.OBJETOS) assert.ok(desenho.includes('"' + x + '":'), 'objeto sem desenho: ' + x);
});
t('histórias: "Sou obrigado? É multa?" exige a lei inteira, a dúvida no começo e avisa que a lei é real (15/12/2026)', () => {
  const lei = () => { const x = historiaTeste(); x.elenco = []; x.cenas = [
      { tipo: 'narracao', texto: 'Você tá na faixa da esquerda, cravado nos oitenta, que é o limite da pista.', cenario: 'pista', destaque: 'NO LIMITE' },
      { tipo: 'narracao', texto: 'O carro de trás cola e pisca o farol alto. Uma vez. Duas. Você é obrigado a sair?', destaque: 'FAROL ALTO' },
      { tipo: 'narracao', texto: 'Você pensa: eu tô no limite, quem quer correr que espere aí atrás, com calma e paciência.' },
      { tipo: 'narracao', texto: 'O outro motorista buzina, acende o farol de novo e encosta mais ainda no seu para-choque.' },
      { tipo: 'narracao', texto: 'Metade dos motoristas acha que não precisa sair. A outra metade acha que quem segura a faixa é que tá errado.', destaque: 'QUEM TÁ ERRADO?' }];
    x.lei = { codigo: 'CTB', artigo: 'Art. 30, I e Art. 198', resumo: 'Quem quer passar pela esquerda tem preferência: vá para a direita',
      pena: 'Infração média: R$ 130,16 e 4 pontos', texto: 'Pelo Código de Trânsito, quando alguém quer ultrapassar, você vai para a faixa da direita, sem acelerar. Não dar passagem é infração média: cento e trinta reais e quatro pontos. Só não precisa sair se a direita estiver fechada.' };
    x.fato_real = { texto: 'Segundo alguém, algo.', tela: 'algo' };
    x.pergunta = { fala: 'E você, sai na hora ou segura no limite? Comenta.', opcoes: ['SAIO NA HORA', 'SEGURO NO LIMITE'] }; return x; };
  const cfgCurto = Object.assign({}, cfgReal, { historias: Object.assign({}, cfgReal.historias, { duracao_min_seg: 20 }) });
  const a = hs.validarHistoria(lei(), 'sou_obrigado', cfgCurto);
  assert.deepStrictEqual(a.problemas, []);
  assert.ok(!a.k.fato_real && a.k.lei.busca, 'sem fato_real; a busca da lei é montada se a IA não mandar');
  assert.ok(a.k.cenas.every(c => c.cenario === 'pista'), 'a pista segue nas cenas seguintes');
  const semLei = lei(); delete semLei.lei.pena;
  assert.ok(/lei" está incompleta \(falta: pena\)/.test(hs.validarHistoria(semLei, 'sou_obrigado', cfgCurto).problemas.join(' | ')));
  const semDuvida = lei(); semDuvida.cenas[1].texto = 'O carro de trás cola e pisca o farol alto. Uma vez. Duas.';
  assert.ok(/dúvida/.test(hs.validarHistoria(semDuvida, 'sou_obrigado', cfgCurto).problemas.join(' | ')));
  assert.ok(!hs.validarHistoria(lei(), 'e_se_fosse_voce', cfgCurto).k.lei, 'nos outros templates não existe lei');
  assert.ok(hs.pedidoDaHistoria('sou_obrigado', []).includes('Obrigatório o campo "lei"'));
  const pauta = { roteiro: Object.assign(a.k, { lei: Object.assign(a.k.lei, { fonte: 'Planalto', url: 'https://www.planalto.gov.br/ccivil_03/leis/l9503compilado.htm' }) }) };
  const leg = hs.legendaHistoria(pauta, 'instagram');
  assert.ok(/a lei citada é real/.test(leg) && /CTB, Art\. 30/.test(leg) && !/personagens e situações são inventados/.test(leg), leg);
});
t('histórias: "Teste da regra" — o exemplo passa, a conferência barra o que não cabe e a lista da IA tem desenho (31/12/2026)', () => {
  const jz = require('./juiza'), ex = () => JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'historias', 'exemplos', 'arrependimento.json'), 'utf8'));
  const ver = (muda, o) => { const x = ex(); if (muda) muda(x); return hs.validarHistoria(x, jz.TEMPLATE, cfgReal, o); }, barra = (muda, re) => { const p = ver(muda).problemas.join(' | '); assert.ok(re.test(p), re + ' não apareceu em: ' + p); };
  const a = ver(); assert.deepStrictEqual(a.problemas, []);
  assert.deepStrictEqual(hs.validarHistoria(JSON.parse(JSON.stringify(a.k)), jz.TEMPLATE, cfgReal).problemas, [], 'conferir de novo não estraga (o redator faz isso)');
  assert.ok(a.k.lei.regras.length === 2 && !a.k.fato_real && a.k.cenas.every(x => x.cenario === 'loja' && x.tipo === 'narracao'), 'os campos do desenho 2D de reserva');
  barra(x => { x.testes.length = 1; }, /de 2 a 4 testes/); barra(x => { x.testes.forEach(y => { y.veredito = 'pode'; }); }, /mesmo veredito/); barra(x => { x.testes[0].objeto = 'foguete'; }, /objeto fora da lista/);
  barra(x => { x.testes[0].placa = 'UMA PLACA QUE NÃO CABE NA TELA'; }, /longa demais para a placa/); barra(x => { x.elenco[1].personagem = 'biel'; }, /2 personagens adultos/); barra(x => { x.cenas[2].texto = 'Os dois brigam feio na porta da loja'; }, /exatamente 2 frases/);
  barra(x => { delete x.lei.pena; }, /falta: pena/); barra(x => { x.testes[1].texto = 'Teste dois, vale ' + cfgReal.palavras_proibidas[0] + '. O prazo de sete já passou. Reprovado.'; }, /palavra proibida/);
  assert.strictEqual(ver(x => { x.testes[0].acao = 'pisa'; }).k.testes[0].acao, 'entra', 'caixa não pisa em pedal');
  // tudo o que a IA pode escolher existe no desenho, e o que o desenho tem está na lista
  const js = fs.readFileSync(path.join(__dirname, '..', 'historias', 'juiza3d.js'), 'utf8'), acoes = js.slice(js.indexOf('const ACOES = {'), js.indexOf('const bate ='));
  Object.keys(jz.OBJETOS).filter(x => x !== 'pe_descalco').forEach(x => assert.ok(new RegExp('^(  ' + x + '\\(g|OBJ\\.' + x + ' =)', 'm').test(js), 'objeto sem desenho: ' + x));
  Object.keys(jz.ACOES).filter(x => x !== 'pisa').forEach(x => assert.ok(new RegExp('^  ' + x + '\\(o', 'm').test(acoes), 'ação sem desenho: ' + x));
  Object.entries(jz.LUGARES).forEach(([x, cen]) => assert.ok(new RegExp('\\b' + x + ': \\[').test(js) && hs.CAT.cenarios[cen], 'lugar: ' + x));
  // textos do robô
  a.k.lei.fonte = 'Planalto'; const p = hs.montarPauta(a.k, 'E270101-1', { nome: 'história', publicar_em: '2027-01-01T15:00:00.000Z' }, cfgReal);
  assert.ok(/❌ Teste 2/.test(hs.textoDaHistoria(p)) && /a lei citada é real/.test(hs.legendaHistoria(p, 'instagram')));
  assert.ok(!hs.ehCurta(cfgReal, jz.TEMPLATE, '2026-12-31T15:00:00Z'), 'fica fora do teste das curtas');
  assert.ok(hs.pedidoDaHistoria(jz.TEMPLATE, ['Sogra'], 'Buzinar dá multa?').includes('Buzinar dá multa?') && hs.schemaDaHistoria(jz.TEMPLATE).required.includes('testes'));
});
t('histórias: "Teste da regra" — tempos, legendas e a ordem das falas igual à do desenho 2D (31/12/2026)', () => {
  const jz = require('./juiza'), k = hs.validarHistoria(JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'historias', 'exemplos', 'arrependimento.json'), 'utf8')), jz.TEMPLATE, cfgReal).k, lista = jz.trechos(k);
  const sons = lista.map(f => { const ps = f.texto.split(' '); return { ini: .2, fim: .2 + ps.length * .3, palavras: ps.map((p, i) => ({ p, ini: .2 + i * .3 })) }; }), m = jz.marcar(lista, sons);
  m.frases.forEach((f, i) => { assert.ok(f.ini < f.meio && f.meio < f.fim && f.ultima < f.fim && (!i || f.ini > m.frases[i - 1].fim), f.texto); assert.ok(f.palavras.every((w, j) => w[1] >= f.ini && w[1] < f.fim && (!j || w[1] >= f.palavras[j - 1][1]))); });
  const passou = m.frases.find(f => /Reprovado/.test(f.texto)); assert.strictEqual(passou.ultima, passou.palavras.find(w => w[0] === 'Reprovado.')[1], 'o veredito cai junto com a palavra');
  assert.strictEqual(m.legendas.flatMap(g => g.p.map(w => w[0])).join(' '), lista.map(f => f.texto).join(' '), 'a legenda tem tudo o que é falado'); assert.ok(m.legendas.every(g => g.p.length <= 3 && g.fim > g.t));
  assert.deepStrictEqual([jz.ritmo(60, 1), jz.ritmo(60, 3), jz.ritmo(60, 9)], [15, 10, 0], 'servidor lento: menos quadros; lento demais: 2D');
  // a parte em Python só roda onde o desenho está instalado (as rodadas de escrita testam sem ele)
  if (require('child_process').spawnSync('python3', ['-c', 'import PIL, edge_tts'], { encoding: 'utf8' }).status !== 0) { console.log('   (sem o Pillow ou o edge-tts nesta máquina: pulei a comparação com o render.py)'); return; }
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'juiza-')), arq = path.join(pasta, 'r.json'), py = (...x) => { const r = require('child_process').spawnSync('python3', [path.join(__dirname, '..', 'historias', 'render.py'), ...x], { encoding: 'utf8' }); assert.strictEqual(r.status, 0, r.stderr); };
  fs.writeFileSync(arq, JSON.stringify(k)); py('--falas', arq, path.join(pasta, 'f.json')); py('--gente', arq, path.join(pasta, 'g.json'));
  assert.deepStrictEqual(JSON.parse(fs.readFileSync(path.join(pasta, 'f.json'), 'utf8')).map(x => x.texto), lista.map(f => f.texto)); assert.ok(JSON.parse(fs.readFileSync(path.join(pasta, 'g.json'), 'utf8')).every(x => /^#/.test(x.pele)));
  fs.rmSync(pasta, { recursive: true, force: true });
});
t('histórias: pena de crime cabe, correção parte da versão anterior e RECITATION vira nova tentativa (16/12/2026)', () => {
  const cfgCurto = Object.assign({}, cfgReal, { historias: Object.assign({}, cfgReal.historias, { duracao_min_seg: 20 }) });
  const base = () => { const x = historiaTeste(); x.elenco = []; x.cenas = [
      { tipo: 'narracao', texto: 'Caiu um Pix de oitocentos reais na sua conta, de alguém que você nem conhece. Você é obrigado a devolver?', cenario: 'sala', destaque: 'PIX' },
      { tipo: 'narracao', texto: 'O nome no comprovante é de uma pessoa de outro estado, e ninguém te mandou mensagem nenhuma até agora.' },
      { tipo: 'narracao', texto: 'Você pensa no aluguel atrasado, na conta de luz, e no tanto de coisa que dava pra pagar com esse dinheiro.', destaque: 'ALUGUEL' },
      { tipo: 'narracao', texto: 'Seu primo diz que o banco que se vire, que o erro não foi seu e que dinheiro achado não tem dono.' },
      { tipo: 'narracao', texto: 'Sua mãe diz que isso é coisa de quem não presta, e que o dinheiro tem que voltar hoje mesmo.', destaque: 'DEVOLVE?' }];
    x.lei = { codigo: 'Código Penal', artigo: 'Art. 169', resumo: 'Ficar com dinheiro recebido por engano é crime',
      pena: 'Crime: 1 mês a 1 ano de detenção ou multa', texto: 'Pelo Código Penal, ficar com dinheiro que caiu na sua conta por engano é apropriação de coisa havida por erro. Dá de um mês a um ano de detenção, ou multa. O certo é avisar o banco e devolver.', busca: 'Código Penal artigo 169 apropriação de coisa havida por erro' };
    x.pergunta = { fala: 'E você, devolve na hora ou espera o dono pedir? Comenta.', opcoes: ['DEVOLVO NA HORA', 'ESPERO PEDIR'] }; return x; };
  const a = hs.validarHistoria(base(), 'sou_obrigado', cfgCurto);
  assert.ok(!a.problemas.some(p => /pena/.test(p)), 'pena de crime com 42 letras passa: ' + a.problemas.join(' | '));
  const longa = base(); longa.lei.pena = 'Detenção de um mês a um ano, ou multa, conforme o artigo';
  assert.ok(hs.validarHistoria(longa, 'sou_obrigado', cfgCurto).problemas.some(p => /"pena" está longa/.test(p)));
  // formato: cenas de 5 a 14 sempre; a lei inteira obrigatória só no "Sou obrigado?"
  const s = hs.schemaDaHistoria('sou_obrigado');
  assert.ok(s.properties.cenas.minItems === 5 && s.properties.cenas.maxItems === 14 && s.required.includes('lei') && s.properties.lei.required.includes('pena'));
  assert.ok(!hs.schemaDaHistoria('quem_esta_errado').required.includes('lei') && !hs.SCHEMA.properties.cenas.minItems, 'o SCHEMA original não muda');
  // correção: manda a versão anterior quando ela tem cenas; sem cenas, pede a história completa
  assert.ok(hs.pedidoDeCorrecao(['a pena longa'], a.k).includes('VERSÃO ANTERIOR (mantenha'));
  assert.ok(/COMPLETA/.test(hs.pedidoDeCorrecao(['x'], { cenas: [{ texto: 'só uma' }] })));
  assert.strictEqual(hs.pedidoDeCorrecao(null, a.k), '');
  // resposta bloqueada vira tentativa; cota e chave continuam derrubando
  assert.ok(hs.respostaRuim(new Error('História (sou_obrigado): resposta vazia (RECITATION) em gemini-3.6-flash')));
  assert.ok(!hs.respostaRuim(new Error('História: gemini: HTTP 429 quota')));
});
t('histórias: lei conferida no trecho do artigo certo, dúvida e pena consertadas pelo código (21/12/2026)', () => {
  assert.deepStrictEqual(hs.numerosDosArtigos('Art. 169, parágrafo único, II'), ['169']);
  assert.deepStrictEqual(hs.numerosDosArtigos('Art. 30, § 2º, I e Art. 198'), ['30', '198']);
  assert.deepStrictEqual(hs.numerosDosArtigos('Art. 1.228 e 171-A'), ['1228', '171-A']);
  const enche = 'Texto de outro artigo qualquer. '.repeat(3000);
  const codigo = enche + 'Art. 16. Outro. Art. 1690. Outro. Art. 169-A. Outro. ' + enche + 'Art. 169 - Apropriar-se de coisa alheia vinda por erro. ' + enche + 'Art. 1.228. O proprietário.';
  const rec = hs.recortarArtigos(codigo, ['169']);
  assert.ok(rec.startsWith('Art. 169 - Apropriar-se') && rec.length <= 1500, rec.slice(0, 80));
  assert.ok(hs.recortarArtigos(codigo, ['1228']).startsWith('Art. 1.228. O proprietário'));
  assert.ok(hs.recortarArtigos(codigo, ['169-A']).startsWith('Art. 169-A.'));
  assert.strictEqual(hs.recortarArtigos(codigo, ['999']), '');
  const pena = hs.encurtarPena('Crime: detenção de um mês a um ano ou multa');
  assert.ok(pena === 'Crime: detenção de 1 mês a 1 ano ou multa' && pena.length <= hs.MAX_PENA, pena);
  const k = historiaTeste(); k.elenco = [];
  k.cenas = Array.from({ length: 5 }, () => ({ tipo: 'narracao', texto: 'Você acha uma carteira na calçada', cenario: 'sala' }));
  const v1 = hs.validarHistoria(k, 'sou_obrigado', cfgReal, { ideia: 'Você acha uma carteira na rua. Ficar com o dinheiro é crime?' });
  assert.strictEqual(v1.k.cenas[0].texto, 'Você acha uma carteira na calçada. Ficar com o dinheiro é crime?');
  assert.ok(!v1.problemas.some(p => /dúvida/.test(p)));
  // vídeo deitado: o fps depois do scale (antes a memória passava de 11 GB e a máquina caía)
  assert.ok(/setsar=1,fps=30\[fundo\]/.test(fs.readFileSync(path.join(__dirname, 'horizontal.js'), 'utf8')));
});
t('histórias: toda voz do catálogo tem Gemini e Kokoro (com tom de criança mais agudo)', () => {
  const kokoro = ['pf_dora', 'pm_alex', 'pm_santa'];
  for (const ch of Object.keys(hs.CAT.personagens).concat(['narrador', 'narrador_voce'])) {
    const v = hs.vozDaChave(ch);
    assert.ok(/^[A-Z][a-z]+$/.test(v.gemini) && v.gemini_jeito, 'sem voz do Gemini: ' + ch);
    assert.ok(kokoro.includes(v.kokoro) && v.kokoro_tom > 0.7 && v.kokoro_tom < 1.4, 'voz do Kokoro estranha: ' + ch);
  }
  assert.ok(['biel', 'rafa'].every(x => hs.vozDaChave(x).kokoro_tom > 1.05), 'criança precisa de tom mais agudo');
  assert.ok(hs.estiloGemini('biel').includes('menino'));
  // 09/12/2026: o Flash-Lite leu a instrução em voz alta. Na história, direção e texto vão separados por títulos...
  const vz = require('./voz');
  const ped = vz.pedidoGemini([{ texto: 'Oi, Rafa.' }, { texto: 'Tchau!' }], { voz_gemini_estilo: hs.estiloGemini('cida'), voz_gemini_roteiro: true });
  assert.ok(/NÃO leia/.test(ped) && /#### TRANSCRIPT\nOi, Rafa\.\n\nTchau!$/.test(ped), ped);
  assert.ok(/^Narre/.test(vz.pedidoGemini([{ texto: 'x' }], {})), 'o debate continua no formato antigo');
  // 26/12/2026: no Gemini 3.8 tudo que está no texto é falado; o estilo vai num campo à parte e nunca no texto
  for (const mod of ['gemini-3.8-flash-tts', 'gemini-3.8-flash-lite-tts', 'gemini-4.0-flash-tts']) {
    const [p] = vz.partesGemini([{ texto: 'Oi, Rafa.' }, { texto: 'Tchau!' }], { voz_gemini_estilo: hs.estiloGemini('cida'), voz_gemini_estilo_curto: hs.estiloCurto('cida'), voz_gemini_roteiro: true }, mod);
    assert.strictEqual(p.text.replace(/<short pause>/g, '').replace(/\s+/g, ' '), 'Oi, Rafa. Tchau!'); assert.ok(p.speech_metadata.style.includes('senhora'));
  }
  assert.deepStrictEqual(vz.partesGemini([{ texto: 'x' }], {}, 'gemini-2.5-flash-preview-tts'), [{ text: vz.pedidoGemini([{ texto: 'x' }], {}) }]);
  // ...e áudio comprido demais para o texto (falou a instrução) é barrado
  assert.ok(hs.audioDemais(['Moço, entrega logo pro motorista! É o certo a fazer.'], 14));
  assert.ok(!hs.audioDemais(['Moço, entrega logo pro motorista! É o certo a fazer.'], 5));
  const cem = [Array(101).fill('oi').join(' ')];   // E261224-2: 101 palavras em uns 80 s, com a instrução lida no começo
  assert.ok(hs.audioDemais(cem, 80) && !hs.audioDemais(cem, 45));
  assert.deepStrictEqual(hs.agruparFalas([{ texto: 'a', chave: 'narrador' }, { texto: 'b', chave: 'cida' }, { texto: 'c', chave: 'narrador' }]),
    [{ chave: 'narrador', itens: [{ i: 0, texto: 'a' }, { i: 2, texto: 'c' }] }, { chave: 'cida', itens: [{ i: 1, texto: 'b' }] }]);
});
t('histórias: horário (12h de hoje; perto demais, amanhã) e pauta aprovada pelo editor', () => {
  const cfgH = Object.assign({}, cfgReal, { revisor: 'sozinho', historias: { publica: '12:00', validade_horas: 6 } });
  assert.strictEqual(hs.edicaoDaHistoria(cfgH, new Date('2026-12-05T12:37:00Z')).publicar_em, '2026-12-05T15:00:00.000Z', '9h37: hoje 12h');
  assert.strictEqual(hs.edicaoDaHistoria(cfgH, new Date('2026-12-05T14:30:00Z')).publicar_em, '2026-12-06T15:00:00.000Z', '11h30: amanhã');
  const { k } = hs.validarHistoria(historiaTeste(), 'quem_esta_errado', cfgReal);
  const p = hs.montarPauta(k, 'E261205-1', hs.edicaoDaHistoria(cfgH, new Date('2026-12-05T12:37:00Z')), cfgH, new Date('2026-12-05T12:40:00Z'));
  assert.deepStrictEqual([p.tipo, p.status, p.vence_em], ['historia', 'aprovada', '2026-12-05T21:00:00.000Z']);
  assert.ok(pr.precisaVideo(p, Date.parse('2026-12-05T13:00:00Z')), 'história aprovada entra na fila de produção');
  assert.strictEqual(hs.montarPauta(k, 'E261205-1', p.edicao, Object.assign({}, cfgH, { revisor: 'desligado' })).status, 'aguardando');
  assert.ok(require('./cliques').lerCallback('va|E261205-1'), 'os botões do Telegram aceitam o id');
});
t('histórias: legenda diz que é ficção e não fala em "checado em 2 veículos"; vídeo com problema não sai sozinho', () => {
  const { k } = hs.validarHistoria(historiaTeste(), 'quem_esta_errado', cfgReal);
  const p = { tipo: 'historia', roteiro: k, vence_em: '2026-12-05T21:00:00Z' };
  const ig = r.legendaRede(p, 'instagram'), yt = r.legendaRede(p, 'youtube');
  assert.ok(ig.includes('História fictícia') && ig.includes(k.titulo) && ig.includes('Quem está errado?') && !ig.includes('2 veículos'));
  assert.ok(!yt.startsWith(k.titulo) && yt.includes('#vizinhos'));
  const limpo = { checagem: { problemas: [] } };
  const quando = new Date('2026-12-05T14:00:00Z');
  assert.strictEqual(hs.decidirVideoHistoria(p, limpo, { revisor: 'sozinho' }, quando, { problemas: [] }).acao, 'aprovar');
  assert.strictEqual(hs.decidirVideoHistoria(p, limpo, { revisor: 'sozinho' }, quando, { problemas: ['legenda cortada'] }).acao, 'descartar');
  assert.strictEqual(hs.decidirVideoHistoria(p, { checagem: { problemas: ['vídeo sem áudio'] } }, { revisor: 'sombra' }, quando).acao, 'chamar');
  assert.strictEqual(hs.decidirVideoHistoria(p, limpo, { revisor: 'sozinho' }, new Date('2026-12-05T22:00:00Z')).acao, 'descartar');
});
t('histórias: o workflow começa no horário do config e a produção instala o desenho', () => {
  const yml = fs.readFileSync(path.join(__dirname, '..', '.github', 'workflows', 'historias.yml'), 'utf8');
  const prod = fs.readFileSync(path.join(__dirname, '..', '.github', 'workflows', 'producao.yml'), 'utf8');
  assert.ok(/cron: '37 12 \* \* \*'/.test(yml) && /node robo\/teste\.js/.test(yml) && /historias\.js --produzir/.test(yml));
  assert.ok(/fonts-noto-core/.test(prod) && /edge-tts/.test(prod) && /pillow/.test(prod));
  assert.strictEqual(hs.cfgHist(cfgReal).publica, '12:00', 'mudou o horário? mude o cron do historias.yml (9h37 = 12h37 UTC)');
  // 09/12/2026: o teste de voz só lê o repositório e manda no Telegram (nunca grava, nunca publica)
  const tv = fs.readFileSync(path.join(__dirname, '..', '.github', 'workflows', 'historia_teste.yml'), 'utf8');
  assert.ok(/contents: read/.test(tv) && !/contents: write/.test(tv) && !/git push|buffer|meta\.js/i.test(tv), 'teste de voz não pode gravar nem publicar');
});

// ------------------------------------------------------------------ vigia de riscos (10/12/2026): dados/cotas.json
t('cotas: soma o uso do dia, zera na hora certa e guarda quando acabou', () => {
  const q = require('./cotas');
  const agora = new Date('2026-12-10T15:00:00Z');
  // primeira vez: arquivo vazio, 2 imagens e a cota do Gemini acabou
  const uso = { imagens: { usado: 116, esgotada_em: null, conta: 'cloudflare-abc123' }, gemini: { usado: 3, esgotada_em: '2026-12-10T14:00:00.000Z', conta: 'gemini-def456' } };
  const a = q.mesclar({}, uso, null, agora);
  assert.strictEqual(a.atualizado_em, '2026-12-10T15:00:00.000Z');
  const img = a.cotas.find(x => x.nome === 'Imagens (Cloudflare)');
  assert.deepStrictEqual(img, { nome: 'Imagens (Cloudflare)', usado: 116, limite: 10000, unidade: 'neurons',
    zera_em: '2026-12-11T00:00:00.000Z', esgotada_em: null, conta: 'cloudflare-abc123' });
  assert.strictEqual(a.cotas.find(x => x.nome === 'Texto (Gemini)').esgotada_em, '2026-12-10T14:00:00.000Z');
  assert.strictEqual(a.cotas.find(x => x.nome === 'Texto (Gemini)').zera_em, '2026-12-11T08:00:00.000Z', 'meia-noite na Califórnia (inverno: UTC-8)');
  assert.ok(!a.cotas.find(x => x.nome === 'Busca (Tavily)'), 'cota nunca usada não aparece');
  assert.deepStrictEqual(a.producao, { ultima_ok: null, falhas_seguidas: 0, ultimo_erro: '' });
  // mesma tarde: soma; a hora em que acabou continua lá
  const b = q.mesclar(a, { imagens: { usado: 58 } }, null, new Date('2026-12-10T20:00:00Z'));
  assert.strictEqual(b.cotas.find(x => x.nome === 'Imagens (Cloudflare)').usado, 174);
  assert.strictEqual(b.cotas.find(x => x.nome === 'Texto (Gemini)').usado, 3);
  assert.strictEqual(b.cotas.find(x => x.nome === 'Imagens (Cloudflare)').conta, 'cloudflare-abc123');
  // passou da meia-noite UTC (21h de Brasília): a Cloudflare zera, o Gemini (Califórnia) ainda não
  const d = q.mesclar(b, { imagens: { usado: 58 } }, null, new Date('2026-12-11T01:00:00Z'));
  assert.strictEqual(d.cotas.find(x => x.nome === 'Imagens (Cloudflare)').usado, 58);
  assert.strictEqual(d.cotas.find(x => x.nome === 'Texto (Gemini)').usado, 3);
  // Tavily: zera no dia 1º do mês
  assert.strictEqual(q.zeraEm('mes', agora), '2027-01-01T00:00:00.000Z');
  // serviço sem hora de zerar conhecida (Pixabay): conta por dia UTC
  const p1 = q.mesclar({}, { pixabay: { usado: 5 } }, null, agora);
  assert.strictEqual(p1.cotas[0].zera_em, null);
  assert.strictEqual(q.mesclar(p1, { pixabay: { usado: 1 } }, null, new Date('2026-12-10T22:00:00Z')).cotas[0].usado, 6);
  assert.strictEqual(q.mesclar(p1, { pixabay: { usado: 1 } }, null, new Date('2026-12-11T09:00:00Z')).cotas[0].usado, 1);
});

t('cotas: produção conta falhas seguidas (até as escondidas do Actions) e zera quando um vídeo fica pronto', () => {
  const q = require('./cotas');
  let e = q.mesclar({}, {}, { ok: false, erro: 'cota grátis de imagens da Cloudflare esgotada' }, new Date('2026-12-10T10:00:00Z'));
  e = q.mesclar(e, {}, { ok: false, erro: new Error('Gemini: HTTP 503') }, new Date('2026-12-10T11:00:00Z'));
  assert.strictEqual(e.producao.falhas_seguidas, 2);
  assert.strictEqual(e.producao.ultimo_erro, 'Gemini: HTTP 503');
  e = q.mesclar(e, {}, null, new Date('2026-12-10T12:00:00Z'));   // rodada sem produção (pautas): não mexe
  assert.strictEqual(e.producao.falhas_seguidas, 2);
  e = q.mesclar(e, {}, { ok: true }, new Date('2026-12-10T13:00:00Z'));
  assert.deepStrictEqual(e.producao, { ultima_ok: '2026-12-10T13:00:00.000Z', falhas_seguidas: 0, ultimo_erro: '' });
});

t('cotas: nunca grava chave (apelido da conta e erro limpo)', () => {
  const q = require('./cotas');
  const chave = 'AIzaSyD-exemploDeChaveFalsa1234567890abc';
  const ap = q.apelido('gemini', chave);
  assert.match(ap, /^gemini-[0-9a-f]{6}$/);
  assert.strictEqual(ap, q.apelido('gemini', chave), 'mesma chave, mesmo apelido (assim a Central vê cota dividida)');
  assert.notStrictEqual(ap, q.apelido('gemini', chave + 'x'));
  assert.strictEqual(q.apelido('pixabay', ''), 'pixabay-sem-chave');
  const sujo = q.limparErro('falhou https://pixabay.com/api/?key=12345-abcdef&q=bode com ' + chave + ' e Bearer tok.en.123');
  assert.ok(!sujo.includes(chave) && !sujo.includes('12345-abcdef') && !sujo.includes('tok.en.123'), sujo);
  assert.ok(q.limparErro('x'.repeat(10) + ' ' + 'y '.repeat(200)).length <= 120);
});

t('cotas: neurons por imagem e "429" que é cota do dia (Google, Cloudflare, Groq)', () => {
  const q = require('./cotas');
  assert.strictEqual(q.neuronsFlux(4), 58);
  assert.ok(q.ehCotaDiariaGoogle('HTTP 429 {"quotaId": "GenerateRequestsPerDayPerProjectPerModel-FreeTier"}'));
  assert.ok(q.ehCotaDiariaGoogle('Quota exceeded for metric: generativelanguage.googleapis.com/generate_requests_per_model_per_day'));
  assert.ok(!q.ehCotaDiariaGoogle('HTTP 429 GenerateRequestsPerMinutePerProjectPerModel-FreeTier'));
  assert.ok(q.ehCotaDiariaCloudflare('{"errors":[{"message":"you have used up your daily free allocation of 10,000 neurons","code":4006}]}'));
  assert.ok(!q.ehCotaDiariaCloudflare('{"errors":[{"message":"Capacity temporarily exceeded","code":3040}]}'));
  assert.ok(q.ehCotaDiariaGroq('Rate limit reached for model gpt-oss-120b on requests per day (RPD): Limit 1000, Used 1000'));
  assert.ok(!q.ehCotaDiariaGroq('Rate limit reached on tokens per minute (TPM): Limit 8000'));
});

t('cotas: grava dados/cotas.json no fim da rodada (arquivo de teste) e não grava sem nada anotado', () => {
  const q = require('./cotas');
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'cotas-'));
  const antes = Object.assign({}, q.CONFIG);
  try {
    Object.assign(q.CONFIG, { arquivo: path.join(pasta, 'dados', 'cotas.json'), ligado: true });
    assert.strictEqual(q.salvar(), null, 'nada anotado: não grava');
    q.contar('imagens', 58, 'cloudflare-abc123');
    q.esgotou('imagens', 'cloudflare-abc123', new Date('2026-12-10T12:00:00Z'));
    q.producao(false, 'cota grátis de imagens da Cloudflare esgotada');
    q.salvar(new Date('2026-12-10T12:00:01Z'));
    const lido = JSON.parse(fs.readFileSync(q.CONFIG.arquivo, 'utf8'));
    assert.strictEqual(lido.cotas[0].esgotada_em, '2026-12-10T12:00:00.000Z');
    assert.strictEqual(lido.producao.falhas_seguidas, 1);
    assert.strictEqual(q.salvar(), null, 'depois de gravar, a rodada começa do zero');
  } finally { Object.assign(q.CONFIG, antes); fs.rmSync(pasta, { recursive: true, force: true }); }
});

// ------------------------------------------------------------------ debates da semana (16/12/2026, vídeo longo)
{
  const sm = require('./semana');
  const hz = require('./horizontal');
  const yt = require('./youtube_envio');
  const agora = new Date('2026-12-20T15:30:00Z');   // domingo, 12h30 de Brasília
  const fonteT = (n, dominio) => ({ n, dominio, url: 'https://' + dominio + '/m' + n, titulo: 't', trecho: 'x', completo: '' });
  const tema = (assunto) => ({ n: 1, assunto, manchete: assunto, editoria: 'trabalho', fontes: [fonteT(1, 'g1.globo.com'), fonteT(2, 'folha.uol.com.br')],
    checagem: { fato_central: assunto, afirmacoes: [{ texto: assunto, status: 'CONFIRMADO', fontes: [1, 2] }], veredito: 'PASSA',
      lado_a: { quem: 'governo', argumento: 'cumpre a lei', dado: '', fontes: [1] }, lado_b: { quem: 'empresas', argumento: 'prazo curto', dado: '', fontes: [2] } } });
  const partes = id => ['fato', 'a', 'b'].map(papel => ({ noticia: 1, editoria: 'trabalho', papel, fala: 'fala do dia ' + papel, imagens: [],
    tela: papel === 'fato' ? 'O fato' : 'Cartão ' + papel + ' ' + id, destaque: '', fonte_tela: 'Agência Brasil', marcos: papel === 'fato' ? [{ data: '14/12', texto: 'Marco', quando: 'Supremo' }] : undefined }));
  const debate = (id, criada, status, assunto, extra = {}) => Object.assign({ id, criada_em: criada, status, categoria: 'giro',
    edicao: { nome: 'dia', publicar_em: criada }, noticias: [tema(assunto)],
    roteiro: { formato: 'balanca', pergunta_curta: 'Pergunta ' + id + '?', cenas: partes(id) } }, extra);
  const pautas = [
    debate('E261214-1', '2026-12-14T19:40:00Z', 'video_aprovado', 'STF mantém fim da escala 6x1 para trabalhadores'),
    debate('E261215-1', '2026-12-15T19:40:00Z', 'video_aprovado', 'Câmara vota redução da maioridade penal'),
    debate('E261216-1', '2026-12-16T19:40:00Z', 'video_aprovado', 'STF confirma fim da escala 6x1 para trabalhadores nesta quarta'),
    debate('E261217-1', '2026-12-17T19:40:00Z', 'descartada', 'Debate descartado não entra'),
    debate('E261217-2', '2026-12-17T15:00:00Z', 'video_aprovado', 'História inventada não entra', { tipo: 'historia', categoria: 'historia' }),
    debate('E261218-1', '2026-12-18T19:40:00Z', 'video_aprovado', 'Formato antigo não entra', { roteiro: { cenas: [{ noticia: 1, tela: 'x' }] } }),
    debate('E261210-1', '2026-12-10T19:40:00Z', 'video_aprovado', 'Debate velho fora da janela'),
    debate('E261220-1', '2026-12-20T15:00:00Z', 'video_aprovado', 'Senado aprova CNH aos dezesseis anos', { edicao: { publicar_em: '2026-12-20T22:00:00Z' } }),
  ];

  t('semana: id, período e debates da semana (no ar, na janela, formato balança; sem história e sem tema repetido)', () => {
    assert.strictEqual(sm.idSemana(agora), 'S261220');
    assert.strictEqual(sm.rotuloSemana(agora, 7), '14 a 20/12');
    assert.strictEqual(sm.rotuloSemana(new Date('2026-12-02T15:00:00Z'), 7), '26/11 a 02/12');
    const ds = sm.debatesDaSemana(pautas, agora, 7);
    assert.deepStrictEqual(ds.map(d => d._pauta), ['E261215-1', 'E261216-1'], 'a 6x1 de 14/12 sai (voltou em 16/12); a de hoje 19h ainda não foi ao ar');
    assert.deepStrictEqual(ds.map(d => d.n), [1, 2]);
    assert.strictEqual(ds[1]._cenas[1].tela, 'Cartão a E261216-1');
    const bloco = sm.blocoParaIA(ds);
    assert.ok(bloco.includes('DEBATE 2 [trabalho] · foi ao ar na quarta, 16/12') && bloco.includes('Lado B (quem critica): empresas: prazo curto'));
  });

  const ds = sm.debatesDaSemana(pautas.concat([debate('E261218-3', '2026-12-18T19:40:00Z', 'video_aprovado', 'Proposta proíbe celular nas escolas públicas'),
    debate('E261219-1', '2026-12-19T19:40:00Z', 'video_aprovado', 'Governo anuncia mudança no Bolsa Família')]), agora, 7);
  const capIA = (debate, extra = {}) => Object.assign({ debate, capitulo: 'Capítulo ' + debate, fala_fato: 'O fato longo.', fala_a: 'Quem defende diz isso aqui.',
    fala_b: 'Quem critica diz aquilo ali.', pergunta: 'Foi a decisão certa' }, extra);
  const resposta = { gancho_fala: 'Três temas dividiram o Brasil.', titulo: 'Debates da semana: tudo', capa_texto: '*Escala 6x1*', descricao: 'd',
    pergunta: 'Qual debate divide a sua casa? 👇', hashtags: ['debate'], capitulos: [capIA(2), capIA(2), capIA(9), capIA(1, { pergunta: 'A 6x1 acabou?' }), capIA(3)] };

  t('semana: cada debate vira 1 capítulo com as telas do dia, as falas da IA e a pergunta numerada', () => {
    const k = sm.arrumarSemana(resposta, ds, sm.PADRAO, '14 a 20/12');
    assert.deepStrictEqual(k.cenas.map(x => x.noticia + x.papel), ['2fato', '2a', '2b', '2pergunta', '1fato', '1a', '1b', '1pergunta', '3fato', '3a', '3b', '3pergunta']);
    assert.strictEqual(k.cenas[1].tela, 'Cartão a E261216-1', 'tela do dia');
    assert.strictEqual(k.cenas[1].fala, 'Quem defende diz isso aqui.', 'fala da IA');
    assert.strictEqual(k.cenas[0].pergunta_curta, 'Pergunta E261216-1?', 'cada parte leva a pergunta do seu debate');
    assert.strictEqual(k.cenas[4].fixa_rotulo, 'DEBATE 2');
    assert.strictEqual(k.cenas[3].fala, 'E você? Foi a decisão certa? Comenta: debate um, sim ou não.');
    assert.strictEqual(k.cenas[7].fala, 'E você? Qual lado você escolhe? Comenta: debate dois, sim ou não.', 'pergunta com algarismo não vai para a fala');
    assert.strictEqual(k.cenas[7].comenta, 'Comenta *2* + SIM ou NÃO');
    assert.strictEqual(k.titulo, 'Debates da semana: tudo | E Você?');
    assert.strictEqual(k.capa_texto, 'Escala 6x1');
    assert.ok(k.fechamento_fala.includes('qual debate divide a sua casa?') && !/\d|👇/u.test(k.fechamento_fala));
    assert.ok(k.sem_botoes && k.formato === 'balanca');
    assert.deepStrictEqual(sm.ladosDaSemana(k), []);
    k.cenas[2].fala = 'Curta.';
    assert.deepStrictEqual(sm.ladosDaSemana(k), ['notícia 2: lados desequilibrados (quem defende tem 5 palavras e quem critica 1)']);
  });

  t('semana: alertas graves travam o envio; na dúvida o debate inteiro sai (se sobrarem 3) e a numeração refaz', () => {
    const { graves, avisos } = sm.separarAlertas(['notícia 2: detalhe sem fonte: data', 'abertura longa (22 palavras)', 'o fim não pede "Comenta sim ou não"',
      'formato balança: as partes têm de ser fato, quem defende e quem critica (veio: x)', 'duração estimada de 600 s, fora da faixa', 'notícia 1: lados desequilibrados (x)']);
    assert.deepStrictEqual(graves, ['notícia 2: detalhe sem fonte: data', 'notícia 1: lados desequilibrados (x)']);
    assert.deepStrictEqual(avisos, ['duração estimada de 600 s, fora da faixa']);
    const rot = () => sm.arrumarSemana(Object.assign({}, resposta, { capitulos: [capIA(1), capIA(2), capIA(3), capIA(4)] }), ds, sm.PADRAO);
    // abertura, capa e título não prometem notícia que ficou de fora (Neymar na capa, 25/12)
    const pv = { gancho_fala: 'O Palmeiras venceu e teve Neymar no Santos.', gancho_tela: 'A semana', capa_texto: 'PALMEIRAS E NEYMAR', titulo: 'Palmeiras campeão | X', descricao: 'Palmeiras campeão. Neymar renovou.',
      cenas: [{ noticia: 1, fala: 'O Palmeiras venceu.', capitulo: 'Palmeiras campeão' }] };
    const fora = [{ n: 1, checagem: { fato_central: 'Palmeiras venceu' } }, { n: 2, checagem: { fato_central: 'Neymar renovou com o Santos' } }];
    assert.strictEqual(sm.semPromessaVazia(pv, fora).length, 3);
    assert.ok(!/neymar/i.test(JSON.stringify(pv))); assert.strictEqual(pv.capa_texto, 'Palmeiras campeão'); assert.strictEqual(pv.titulo, 'Palmeiras campeão | X');
    assert.deepStrictEqual(sm.semPromessaVazia(pv, fora), []);
    const c1 = sm.cortarCapitulos(rot(), ['notícia 2: opinião/adjetivo: x', 'título: detalhe sem fonte'], 3);
    assert.deepStrictEqual([...new Set(c1.roteiro.cenas.map(x => x.noticia))], [1, 3, 4]);
    assert.deepStrictEqual(c1.cortadas, [2]);
    assert.deepStrictEqual(c1.resto, ['título: detalhe sem fonte'], 'problema fora de capítulo continua travando');
    assert.strictEqual(c1.roteiro.cenas[4].fixa_rotulo, 'DEBATE 2', 'renumera depois do corte');
    const c2 = sm.cortarCapitulos(rot(), ['cena 10: impacto sem fonte'], 3);
    assert.deepStrictEqual(c2.cortadas, [3], '"cena 10" é a 2ª parte do 3º debate');
    const c3 = sm.cortarCapitulos(rot(), ['notícia 1: x', 'debate 2: x'], 3);
    assert.strictEqual(c3.roteiro.cenas.length, 16, 'sobrariam 2: não corta, segura o envio');
    assert.strictEqual(c3.resto.length, 2);
  });

  t('semana: capítulos agrupam as partes de cada debate (painel e YouTube, nada abaixo de 10 s)', () => {
    const roteiro = { cenas: [{ noticia: 2, capitulo: 'Escala 6x1' }, { noticia: 2 }, { noticia: 2 }, { noticia: 5, pergunta_curta: 'CNH aos *16*?' }, { noticia: 5 }, { noticia: 7, capitulo: 'Bolsa' }] };
    const segs = [{ tipo: 'gancho', cena: -1, duracao: 4 }, { tipo: 'cena', cena: 0, duracao: 20 }, { tipo: 'cena', cena: 1, duracao: 15 }, { tipo: 'cena', cena: 2, duracao: 10 },
      { tipo: 'cena', cena: 3, duracao: 4 }, { tipo: 'cena', cena: 4, duracao: 4 }, { tipo: 'cena', cena: 5, duracao: 40 }, { tipo: 'fechamento', cena: -2, duracao: 8 }];
    const caps = hz.capitulos(segs, roteiro);
    assert.deepStrictEqual(caps.titulos, ['Escala 6x1', 'CNH aos 16?', 'Bolsa']);
    assert.deepStrictEqual(caps.painel.map(p => [p.tipo, p.cap, p.inicio, p.fim]), [['gancho', null, 0, 4], ['cena', 0, 4, 49], ['cena', 1, 49, 57], ['cena', 2, 57, 97], ['fechamento', null, 97, 105]]);
    assert.deepStrictEqual(caps.youtube, [{ inicio: 0, titulo: 'Escala 6x1' }, { inicio: 49, titulo: 'CNH aos 16? e Bolsa' }]);
    assert.strictEqual(hz.textoCapitulos(caps.youtube), '0:00 Escala 6x1\n0:49 CNH aos 16? e Bolsa');
    assert.strictEqual(hz.tempo(3725), '1:02:05');
    assert.strictEqual(hz.bitratePrevia(360), 891);
    const painel = hz.htmlPainel({ semana: '14 a 20/12', titulos: ['A', 'B'], atual: 1 });
    assert.ok(painel.includes('Debate 2 de 2') && painel.includes('VOCÊ?') && painel.includes('Debates da semana'));
    assert.ok(hz.htmlCapa({ texto: 'Escala 6x1', semana: 'Semana de 14 a 20/12' }).includes('NÃO'));
  });

  t('semana: descrição do YouTube e dados do envio (público, marcado como IA, Notícias, canal certo)', () => {
    const d = sm.descricaoYoutube({ descricao: 'Os temas da semana.', pergunta: 'Qual? 👇', hashtags: ['debate'] }, '0:00 A', [{ dominio: 'g1.globo.com', url: 'https://g1.globo.com/x' }]);
    assert.ok(d.startsWith('Os temas da semana.') && d.includes('Capítulos:\n0:00 A') && d.includes('https://g1.globo.com/x') && d.includes('não toma lado') && d.includes('#evoce'));
    const m = yt.metadados({ titulo: 'Debates <da> semana', descricao: 'x', tags: ['debate'] });
    assert.strictEqual(m.snippet.title, 'Debates da semana');
    assert.strictEqual(m.snippet.categoryId, '25');
    assert.strictEqual(m.status.privacyStatus, 'public');
    assert.strictEqual(m.status.containsSyntheticMedia, true);
    assert.ok(yt.canalCerto('E Você?', 'e voce') && yt.canalCerto('E VOCE', 'e você') && !yt.canalCerto('VARzeiro', 'e voce'));
  });

  t('semana: narração em partes, fotos por cena e balança com a pergunta de cada debate', () => {
    assert.deepStrictEqual(pr.gruposDeBlocos(7, 3), [[0, 1, 2], [3, 4, 5], [6]]);
    assert.deepStrictEqual(pr.gruposDeBlocos(2, 3), [[0, 1]]);
    const segs = () => [{ tipo: 'cena', cena: 0, duracao: 40 }];
    assert.strictEqual(pr.planoDeFotos(segs()).get(0), 3, 'dia: no máximo 3');
    assert.strictEqual(pr.planoDeFotos(segs(), 6).get(0), 6);
    const bz = require('./balanca');
    const abertura = bz.htmlBalanca({ tipo: 'gancho', duracao: 3, legendas: [], dados: { tela: 'Os debates da *semana*', sobre: 'Semana de 14 a 20/12', sem_botoes: true, pergunta_curta: 'Debates da semana', fixa_rotulo: 'SEMANA DE 14 A 20/12' } });
    assert.ok(abertura.includes('Semana de 14 a 20/12') && !abertura.includes('id="sim"') && abertura.includes('SEMANA DE 14 A 20/12'));
    const fim = bz.htmlBalanca({ tipo: 'cena', duracao: 3, legendas: [], dados: { papel: 'pergunta', comenta: 'Comenta *2* + SIM ou NÃO', pergunta_curta: 'CNH aos 16?' } });
    assert.ok(fim.includes('>2</b> + SIM ou NÃO') && fim.includes('id="sim"'));
    const dia = bz.htmlBalanca({ tipo: 'gancho', duracao: 3, legendas: [], dados: { tela: 'X?', pergunta_curta: 'X?' } });
    assert.ok(dia.includes('O debate de hoje') && dia.includes('id="sim"') && dia.includes('>O DEBATE<'), 'o debate do dia continua igual');
  });
}

// largada.mjs é do Worker (módulo ES): carrega à parte e só então fecha a contagem
import('../cloudflare/largada.mjs').then(L => {
  t('largada: próxima no minuto certo, de hoje ou de amanhã, e nunca a mesma duas vezes', () => {
    const ms = s => Date.parse(s);
    assert.deepStrictEqual(L.horarios('05:37, 15:37,x,25:00'), ['05:37', '15:37']);
    // 02/12 às 4h (Brasília) = 07:00 UTC → a próxima é 5h37 de hoje = 08:37 UTC
    assert.strictEqual(new Date(L.proximaLargada('05:37,15:37', ms('2026-12-02T07:00:00Z'))).toISOString(), '2026-12-02T08:37:00.000Z');
    // 23h de Brasília (02:00 UTC do dia 3) → amanhã 5h37 = 03/12 08:37 UTC
    assert.strictEqual(new Date(L.proximaLargada('05:37,15:37', ms('2026-12-03T02:00:00Z'))).toISOString(), '2026-12-03T08:37:00.000Z');
    assert.strictEqual(L.proximaLargada('', ms('2026-12-02T07:00:00Z')), null);
    // despertador tocou 3 min depois: ainda dá a largada; se já foi dada, não repete; 40 min depois, deixa para a reserva
    const v = L.largadaVencida('05:37', ms('2026-12-02T08:40:00Z'));
    assert.strictEqual(new Date(v).toISOString(), '2026-12-02T08:37:00.000Z');
    assert.strictEqual(L.largadaVencida('05:37', ms('2026-12-02T08:40:00Z'), v), null);
    assert.strictEqual(L.largadaVencida('05:37', ms('2026-12-02T09:17:00Z')), null);
  });
  testesBalanca();
  return testesNuvem();
}).then(() => {
  return filmagemComDefeito();
}).then(() => {
  return testesConferencia();
}).then(() => {
  return testesVozHistoria();
}).then(() => {
  return testesBancoHistorias();
}).then(() => {
  return testesLei().then(testesReserva);
}).then(() => {
  return testeFormatoDebate();
}).then(() => {
  return testeCartaoBalanca();
}).then(async () => {
  await testeVideoSemTelegram();
  console.log('\n' + n + ' testes passaram.');
}).catch(e => { console.error(e); process.exit(1); });

// ------------------------------------------------------------------ formato balança (08/12/2026)
function testesBalanca() {
  // o tema das bets, com os dois lados registrados na checagem
  const fontesBets = [fonte(1, 'agenciabrasil.ebc.com.br', 'MP proíbe bets', 'Sites saem do ar em 6 de outubro. O Congresso tem 120 dias para votar.'),
    fonte(2, 'agenciagov.ebc.com.br', 'Lula assina MP', 'Atendimentos por jogo no SUS cresceram cerca de 140% entre 2018 e 2025.'),
    fonte(3, 'em.com.br', 'Proibição das bets', 'Mercado ilegal já tinha mais de 40% das apostas.')];
  const tema = noticiaTeste(1, 'economia', 'Proibição das apostas online', fontesBets);
  const ladoA = { quem: 'o governo', argumento: 'é caso de saúde pública', dado: '140%', fontes: [2] };
  const ladoB = { quem: 'críticos', argumento: 'a aposta mudou de endereço', dado: '40%', fontes: [3] };
  const respostaIA = { noticia: 1, gancho_fala: 'As bets foram proibidas no Brasil. Foi a decisão certa? Escolhe um lado e fica até o fim.',
    gancho_tela: 'Proibir as bets foi a decisão *certa*?', pergunta_curta: 'Proibir as bets foi certo?',
    fato: { fala: 'Desde seis de outubro, sites de apostas estão fora do ar. O Congresso tem cento e vinte dias para votar.', fonte: 'Agência Brasil',
      marcos: [{ data: '06/10', texto: 'Sites fora do ar', quando: 'Desde' }, { data: '120 dias', texto: 'Prazo para votar', quando: 'cento' }] },
    lado_a: { fala: 'Quem defende fala em saúde. Segundo o governo, os atendimentos por jogo no SUS cresceram cento e quarenta por cento.',
      argumento: 'É caso de saúde pública', valor: '+140%', rotulo_valor: 'atendimentos por jogo no SUS', quando_valor: 'cento', fonte: 'Governo federal' },
    lado_b: { fala: 'Quem critica diz que a aposta mudou de endereço. Mais de quarenta por cento das apostas já eram em sites ilegais.',
      argumento: 'A aposta mudou de endereço', valor: '+ de 40%', rotulo_valor: 'das apostas em sites ilegais', quando_valor: 'quarenta', fonte: 'Levantamento BNLData' },
    voto_fala: 'Agora é com você. Proibir as bets foi certo?', titulo: 'Proibir as bets foi a decisão certa? | E Você?',
    descricao: 'As bets foram proibidas.', pergunta: 'Proibir as bets foi certo? Comenta SIM ou NÃO 👇', hashtags: ['bets', 'apostas'] };

  t('balança: o config.yml liga o formato novo, com uma voz para cada lado', () => {
    assert.strictEqual(cfgReal.formato, 'balanca');
    assert.ok(cfgReal.vozes_lados.a && cfgReal.vozes_lados.b && cfgReal.vozes_lados.a !== cfgReal.vozes_lados.b);
    assert.ok(cfgReal.duracao_max_seg <= 50);
  });
  t('balança: o tema só sai com os dois lados (argumento + matéria que existe)', () => {
    assert.strictEqual(r.ladoQueFalta({ lado_a: ladoA, lado_b: ladoB }), '');
    assert.strictEqual(r.ladoQueFalta({ lado_a: ladoA, lado_b: { argumento: '', fontes: [] } }), 'b');
    assert.strictEqual(r.ladoQueFalta({ lado_a: { argumento: 'x', fontes: [] }, lado_b: ladoB }), 'a');
    assert.strictEqual(r.ladoQueFalta({}), 'a');
    // a regra do código apaga fonte inventada (matéria 9 não existe): o lado fica sem fonte e o tema não passa
    const k = r.aplicarRegras({ afirmacoes: [{ texto: 'MP proíbe bets', status: 'CONFIRMADO', fontes: [1, 2] }], veredito: 'PASSA',
      lado_a: ladoA, lado_b: { quem: 'x', argumento: 'y', dado: '', fontes: [9] } }, fontesBets);
    assert.deepStrictEqual(k.lado_b.fontes, []);
    assert.strictEqual(r.ladoQueFalta(k), 'b');
  });
  const rot = pa.arrumarRoteiroBalanca(JSON.parse(JSON.stringify(respostaIA)), [tema]);
  t('balança: a resposta da IA vira o roteiro de sempre (pergunta, fato, quem defende, quem critica, voto)', () => {
    assert.strictEqual(rot.formato, 'balanca');
    assert.deepStrictEqual(rot.cenas.map(x => x.papel), ['fato', 'a', 'b']);
    assert.ok(rot.cenas.every(x => x.noticia === 1 && x.editoria === 'economia'));
    assert.strictEqual(rot.cenas[1].tela, 'É caso de saúde pública');
    assert.strictEqual(rot.cenas[2].destaque, '+ de 40%');
    assert.strictEqual(rot.cenas[0].marcos.length, 2);
    assert.ok(/Comenta sim ou não\.$/.test(rot.fechamento_fala), 'o fim sempre pede o voto');
    assert.strictEqual(rot.fechamento_tela, 'Proibir as bets foi certo?');
  });
  t('balança: travas conferem o equilíbrio entre os lados e o número de cada cartão', () => {
    const limpo = r.travasBalanca(rot, [tema]);
    assert.deepStrictEqual(limpo, []);
    const torto = JSON.parse(JSON.stringify(rot));
    torto.cenas[1].fala += ' E ainda tem muito mais coisa para falar sobre esse lado, com outros dados e outros argumentos que ninguém ouviu.';
    torto.cenas[2].destaque = '+ de 70%';
    const al = r.travasBalanca(torto, [tema]);
    assert.ok(al.some(a => a.includes('desequilibrados')), al.join(' | '));
    assert.ok(al.some(a => a.includes('70')), al.join(' | '));
    assert.ok(r.travasBalanca(Object.assign({}, rot, { cenas: rot.cenas.slice(0, 2) }), [tema]).some(a => a.includes('fato, quem defende e quem critica')));
    // a abertura com a pergunta pode ter até 18 palavras (a regra de 9 é do formato antigo)
    assert.ok(!r.travas(rot, [tema], cfgReal).some(a => a.includes('abertura longa')));
  });
  t('balança: cada lado sai com a sua voz; a narradora junta abertura, fato e fim', () => {
    const blocos = pr.montarBlocos(rot);
    assert.deepStrictEqual(blocos.map(b => b.voz || '-'), ['-', '-', 'a', 'b', '-']);
    const g = vz.gruposDeVoz(blocos);
    assert.deepStrictEqual([...g.entries()], [['narradora', [0, 1, 4]], ['a', [2]], ['b', [3]]]);
  });
  t('balança: as páginas de cada parte saem com pergunta fixa, cartões e balança', () => {
    const bz = require('./balanca');
    const leg = [{ inicio: 0, fim: 3, palavras: [{ p: 'Quem', inicio: 0, fim: .5 }, { p: 'defende', inicio: .5, fim: 1 }] }];
    const dados = papel => ({ formato: 'balanca', papel, pergunta_curta: 'Proibir as bets foi certo?', duracaoVideo: 40, marcos: rot.cenas[0].marcos,
      tela: papel === 'a' ? 'É caso de *saúde* pública' : 'Proibir as bets?', destaque: '+140%', quando_valor: 'cento', fonte: 'Governo federal' });
    const pags = [['gancho', ''], ['cena', 'fato'], ['cena', 'a'], ['cena', 'b'], ['fechamento', '']]
      .map(([tipo, papel]) => bz.htmlBalanca({ tipo, duracao: 8, inicioGlobal: 4, legendas: leg, dados: dados(papel) }));
    for (const h of pags) assert.ok(h.includes('Proibir as bets foi certo?') && h.includes('window.setT') && !h.includes('<script>window.C={"papel":""'));
    assert.ok(pags[0].includes('id="sim"') && pags[0].includes('id="nao"'));
    assert.ok(pags[1].includes('id="m1"') && pags[1].includes('120 dias'));
    assert.ok(pags[2].includes('id="card"') && pags[2].includes('+140%') && pags[2].includes('id="viga"'));
    assert.ok(pags[2].includes('<span class="bz-mark">saúde</span>'));
    assert.ok(pags[4].includes('Comenta') && !pags[4].includes('Amanhã'), 'sem promessa de resultado (o robô ainda não conta os votos)');
    // pelo htmlAnimado (o caminho da filmagem) também chega à página da balança
    assert.ok(v.htmlAnimado({ tipo: 'gancho', duracao: 5, legendas: leg, dados: dados('') }).includes('bz-perg'));
  });
  t('balança: nada fica parado mais de ' + require('./balanca').MAX_PARADO + ' s (cartão de 27 s sem dado, fato com 1 marco)', () => {
    // as partes de verdade do E261210-2 (medidas no vídeo): fato 20 s com 1 marco; quem critica 27,3 s SEM dado
    const bz = require('./balanca');
    const an = require('./animacao');
    const parte = (fala, dur) => [{ inicio: 0, fim: dur, palavras: an.palavrasComTempo(fala, 0, dur) }];
    const casos = [
      ['fato', 20, { marcos: [{ data: '09/12', texto: 'Envio direto ao STF', quando: 'Supremo' }], fonte: 'Agência Brasil',
        fala: 'Delegados da Polícia Federal enviaram diretamente ao Supremo Tribunal Federal relatórios com indícios de crimes envolvendo ministros da corte. O material agora será avaliado para eventual encaminhamento à Procuradoria Geral da República.' }],
      ['b', 27.3, { tela: 'Relatórios deviam ser só *descritivos*', fonte: 'Direção-geral da Polícia Federal',
        fala: 'Quem critica a iniciativa aponta que os documentos deveriam ter sido refeitos de forma estritamente descritiva e sem conter qualquer tipo de contexto criminal.' }],
      ['a', 22.5, { tela: 'Regra com horário e acompanhante', destaque: '5h-23h59', quando_valor: 'cinco', rotulo_valor: 'Horário permitido', fonte: 'Deputado relator',
        fala: 'Quem defende afirma que a permissão vale apenas das cinco da manhã até meia noite com acompanhante. O deputado relator diz que a medida garante segurança e reforça a formação.' }],
      ['fato', 16.3, { marcos: [{ data: '09/12', texto: 'Comissão aprova', quando: 'aprovou' }, { data: 'Plenário', texto: 'Votação pendente', quando: 'xyz' }], fonte: 'Agência Câmara',
        fala: 'A Câmara dos Deputados aprovou um projeto que autoriza jovens de dezesseis anos a dirigirem acompanhados. A proposta ainda precisa passar pelo Plenário e pelo Senado para virar lei.' }],
      ['gancho', 11.2, { tela: 'Liberar a CNH aos 16 é *certo*?', fala: 'Jovens de dezesseis anos poderão dirigir com acompanhante. Foi a decisão certa? Escolhe um lado e fica até o fim.' }],
      ['fechamento', 7.1, { fala: 'Agora é com você. Liberar a CNH aos dezesseis anos é certo? Comenta sim ou não.' }],
    ];
    for (const [papel, dur, d] of casos) {
      const cena = { tipo: ['gancho', 'fechamento'].includes(papel) ? papel : 'cena', duracao: dur, legendas: parte(d.fala, dur), dados: Object.assign({ papel }, d) };
      const ag = bz.agendaBalanca(cena, papel);
      const parado = bz.maiorParado(ag, dur);
      assert.ok(parado <= bz.MAX_PARADO + 0.01, papel + ' de ' + dur + ' s ficou ' + parado.toFixed(1) + ' s parado');
      if (papel === 'b') assert.ok(ag.fonte > 3 && ag.extras.length >= 4, 'lado sem dado (1 frase só): a fonte entra depois e a balança balança nos trechos vazios');
      if (papel === 'a') assert.strictEqual(ag.batidas.length, 1, 'a 2ª frase faz a balança reagir');
      if (papel === 'a') assert.ok(ag.valor > 2 && ag.fonte > ag.valor, 'o dado entra quando a voz diz "cinco"; a fonte, depois');
      if (papel === 'fato') {
        assert.ok(ag.marcos.every(t => t > 0.5), 'marco não entra antes da fala');
        assert.ok(ag.fonte > dur / 2, 'a fonte do fato entra no fim, não aos 0,8 s');
      }
      // a página leva a agenda e mostra a fonte do cartão só quando chega a hora
      const h = bz.htmlBalanca(Object.assign({}, cena, { dados: Object.assign({ formato: 'balanca', pergunta_curta: 'Foi certo?', duracaoVideo: 70 }, cena.dados) }));
      assert.ok(h.includes('"ag":{') && h.includes('"movimentos":['), papel);
    }
    // a regra que tapa os buracos: 20 s sem nada viram movimentos a cada 4 s no máximo
    assert.deepStrictEqual(bz.preencher([], 20), [4, 8, 12, 16]);
    assert.deepStrictEqual(bz.preencher([0, 3, 6], 8), []);
  });
  t('balança: legenda da rede sem "imagens ilustrativas" (o vídeo não tem foto)', () => {
    const p = pautaTeste();
    const ig = r.legendaRede(Object.assign({}, p, { roteiro: Object.assign({}, p.roteiro, { formato: 'balanca' }) }), 'instagram');
    assert.ok(!ig.includes('Imagens ilustrativas') && ig.includes('O canal não toma lado'));
  });
}

// 04/12/2026: se a filmagem animada falha (cena que não fica pronta, Chrome que não abre), o erro VOLTA para a produção,
// que monta com as telas paradas. Antes, a queixa do FFmpeg estourava solta e derrubava o robô (sem plano B).
// ------------------------------------------------------------------ balança: nada em cima de nada no cartão (17/12/2026)
// Auditoria: "Fonte: Deputado relator" em cima de "acompanhados" (E261211-2, ~38 s): o argumento tinha 3 linhas e o rótulo
// do dado 2, e a fonte ficava presa no pé do cartão. Abre o cartão no Chrome (o mesmo da filmagem) e mede cada texto.
// ------------------------------------------------------------------ debate sempre na balança (17/12/2026)
// Auditoria: E261209-1 saiu no formato antigo (tela roxa quase vazia): foi feito às 01h16 de 09/12 e a balança só entrou no
// robô às 08h00. Duas barreiras: a trava do roteiro (o editor manda reescrever) e a produção (reescreve antes de gravar).
async function testeFormatoDebate() {
  const pr = require('./producao');
  const antigo = () => JSON.parse(JSON.stringify(require('../pautas/E261209-1.json')));
  const balancaReal = require('../pautas/E261211-2.json').roteiro;
  // 1. a trava do roteiro aponta o formato antigo; roteiro na balança, história e debate da semana não
  assert.ok(r.travas(antigo().roteiro, [], cfgReal).some(m => /formato antigo/.test(m)));
  assert.ok(!r.travas(balancaReal, [], cfgReal).some(m => /formato antigo/.test(m)));
  assert.strictEqual(r.foraDoFormato(Object.assign({}, antigo().roteiro, { semana: true }), cfgReal), false);
  assert.strictEqual(r.foraDoFormato(antigo().roteiro, Object.assign({}, cfgReal, { formato: 'classico' })), false, 'com formato: classico no config, o antigo vale');
  // 2. a produção reescreve antes de gravar (nunca grava no formato antigo)
  const chamadas = [];
  const m = { salvar: p => chamadas.push('salvou ' + p.id), avisar: async t => chamadas.push('avisou'),
    refazer: async (cfg, p) => { chamadas.push('reescreveu'); p.roteiro = JSON.parse(JSON.stringify(balancaReal)); } };
  const p1 = antigo();
  assert.strictEqual(await pr.garantirFormato(cfgReal, p1, m), true);
  assert.strictEqual(p1.roteiro.formato, 'balanca');
  assert.deepStrictEqual(chamadas, ['reescreveu', 'salvou E261209-1', 'avisou']);
  // reescreveu e continuou no antigo: para com erro (avisa no Telegram) em vez de gravar
  await assert.rejects(pr.garantirFormato(cfgReal, antigo(), Object.assign({}, m, { refazer: async () => {} })), /continua fora do formato/);
  // já na balança, ou história: não mexe
  chamadas.length = 0;
  assert.strictEqual(await pr.garantirFormato(cfgReal, { id: 'X', roteiro: balancaReal }, m), false);
  assert.strictEqual(await pr.garantirFormato(cfgReal, { id: 'H', tipo: 'historia', roteiro: { template: 'quem_esta_errado' } }, m), false);
  assert.deepStrictEqual(chamadas, []);
  n++; console.log('✅ balança: debate fora do formato é barrado no roteiro e reescrito antes de gravar (o E261209-1 não sairia mais)');
}

async function testeCartaoBalanca() {
  let nav;
  try { nav = await v.abrirNavegador(); } catch (e) { console.log('   (sem Chrome aqui: o cartão da balança é conferido no GitHub)'); return; }
  const bz = require('./balanca'), an = require('./animacao');
  const fala = 'Quem defende afirma que a permissão vale apenas das cinco da manhã até meia noite com acompanhante. O deputado relator diz que a medida garante segurança.';
  const casos = [
    // o caso real do E261211-2
    { tela: 'Garante segurança com supervisão no trânsito', destaque: '5h-23h59', rotulo_valor: 'Horário permitido para os jovens acompanhados', fonte: 'Deputado relator' },
    // o pior caso que o código deixa passar: argumento de 60 letras, valor de 12, rótulo de 70 e fonte de 50
    { tela: 'Argumento comprido demais que ocupa três linhas inteiras no ca', destaque: 'R$ 1.234 mil', rotulo_valor: 'Rótulo do valor bem comprido explicando de onde veio esse número aqui',
      fonte: 'Levantamento da Confederação Nacional dos Municíp' },
    // lado sem dado
    { tela: 'Argumento comprido demais que ocupa três linhas inteiras no ca', destaque: '', rotulo_valor: '', fonte: 'Direção-geral da Polícia Federal' },
  ];
  try {
    for (const [i, x] of casos.entries()) {
      const cena = { tipo: 'cena', duracao: 22, inicioGlobal: 20, legendas: [{ inicio: 0, fim: 22, palavras: an.palavrasComTempo(fala, 0, 22) }],
        dados: Object.assign({ formato: 'balanca', papel: i === 2 ? 'b' : 'a', pergunta_curta: 'Liberar CNH aos 16 é certo?', duracaoVideo: 60, quando_valor: 'cinco' }, x) };
      const p = await nav.newPage({ viewport: { width: 1080, height: 1920 } });
      await p.setContent(bz.htmlBalanca(cena));
      await p.waitForFunction(() => document.body.dataset.pronto === '1', null, { timeout: 15000 });
      await p.evaluate(() => window.setT(21));   // fim da parte: tudo já entrou
      const caixas = await p.evaluate(() => ['.bz-card .bz-pill', '.bz-arg', '#val', '#vrot', '.bz-cfonte'].map(s => {
        const el = document.querySelector(s); if (!el) return null;
        // a caixa de verdade do texto (sem a animação de entrada)
        const r = el.getBoundingClientRect(), t = getComputedStyle(el).transform;
        const dy = t && t !== 'none' ? new DOMMatrix(t).m42 : 0;
        return { s, top: r.top - dy, bottom: r.bottom - dy };
      }).filter(Boolean).concat([(() => { const r = document.querySelector('#card').getBoundingClientRect(); return { s: '#card', top: r.top, bottom: r.bottom }; })()]));
      await p.close();
      const card = caixas.pop();
      for (let a = 0; a < caixas.length; a++) {
        assert.ok(caixas[a].bottom <= card.bottom - 20 + 0.5, 'caso ' + (i + 1) + ': ' + caixas[a].s + ' sai do cartão (' + Math.round(caixas[a].bottom) + ' > ' + (card.bottom - 20) + ')');
        for (let b = a + 1; b < caixas.length; b++)
          assert.ok(caixas[a].bottom <= caixas[b].top + 0.5, 'caso ' + (i + 1) + ': ' + caixas[a].s + ' (até ' + Math.round(caixas[a].bottom) + ') em cima de ' + caixas[b].s + ' (de ' + Math.round(caixas[b].top) + ')');
      }
    }
    n++; console.log('✅ balança: no cartão de cada lado nada fica em cima de nada (argumento de 3 linhas, rótulo de 2, fonte comprida)');
  } finally { await nav.close(); }
}

async function filmagemComDefeito() {
  const anim = require('./animacao');
  const cena = { tipo: 'gancho', duracao: 1, legendas: [], fotos: [], dados: { tela: 'x' }, inicioGlobal: 0 };
  const destino = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'teste-filma-')), 'sem-som.mp4');
  const naoFicaPronta = async () => ({ close: async () => {}, newPage: async () => ({
    goto: async () => {}, waitForFunction: async () => { throw new Error('Timeout 20000ms exceeded'); } }) });
  await assert.rejects(anim.filmar([cena], destino, 24, naoFicaPronta), /cena 1 \(gancho\) não ficou pronta/);
  await assert.rejects(anim.filmar([cena], destino, 24, async () => { throw new Error('Chrome não encontrado'); }), /Chrome não encontrado/);
  await new Promise(ok => setTimeout(ok, 300));   // dá tempo de um erro solto do FFmpeg aparecer (e derrubar o teste)
  n++; console.log('✅ animação: filmagem com defeito devolve o erro de verdade (para voltar às telas paradas)');
}

// Conferência das imagens de IA (04/12/2026, veio do Sabia Não): gerador e conferente de mentira, sem internet.
async function testesConferencia() {
  const im = require('./imagens');
  const ta = async (nome, f) => { await f(); n++; console.log('✅ ' + nome); };
  const cfgImg = extra => Object.assign({}, c.lerConfig(), { conferir_imagens: true, tentativas_imagem: 3 }, extra);
  const falso = respostas => {
    const pedidos = []; let i = 0;
    return { pedidos, gerar: async (p, d) => { pedidos.push(p); return d; },
      conferir: async () => { const r = respostas[i++]; if (r instanceof Error) throw r; return r; } };
  };
  await ta('conferência da imagem: só aprova quando a IA diz "aprovada" com todas as letras', async () => {
    assert.deepStrictEqual(im.lerVeredito({ aprovada: true, problemas: [] }), { aprovada: true, problemas: [] });
    assert.deepStrictEqual(im.lerVeredito({ aprovada: false, problemas: ['pessoa com três braços'] }).problemas, ['pessoa com três braços']);
    assert.strictEqual(im.lerVeredito({ aprovada: false, problemas: [] }).problemas.length, 1);
    assert.strictEqual(im.lerVeredito(null).aprovada, false);
    assert.strictEqual(im.lerVeredito({ aprovada: 'sim' }).aprovada, false);
    assert.ok(im.ESTILO.includes('one head each'), 'o estilo pede anatomia normal');
    assert.ok(require('./prompts').CONFERE_IMAGEM.includes('anatomia'));
  });
  await ta('imagem reprovada é gerada de novo, com reforço de anatomia, até passar', async () => {
    im.CONFERENCIA.desligada = false;
    const f = falso([{ aprovada: false, problemas: ['corpos fundidos'] }, { aprovada: true, problemas: [] }]);
    const res = await im.gerarConferida('a goat', 'x.jpg', { cfg: cfgImg(), gerar: f.gerar, conferir: f.conferir });
    assert.deepStrictEqual([res.aprovada, res.tentativas], [true, 2]);
    assert.deepStrictEqual(f.pedidos, ['a goat', 'a goat' + im.REFORCO]);
  });
  await ta('imagem que nunca passa: para nas tentativas do config e devolve reprovada (a cena vai para a foto de banco)', async () => {
    im.CONFERENCIA.desligada = false;
    const ruim = { aprovada: false, problemas: ['cavalo no lugar da cabra'] };
    const f = falso([ruim, ruim, ruim, ruim]);
    const res = await im.gerarConferida('a goat', 'x.jpg', { cfg: cfgImg(), gerar: f.gerar, conferir: f.conferir });
    assert.strictEqual(f.pedidos.length, 3);
    assert.strictEqual(res.aprovada, false);
    assert.deepStrictEqual(res.problemas, ['cavalo no lugar da cabra']);
  });
  await ta('conferência fora do ar: o vídeo segue e para de conferir; conferir_imagens: false nem confere', async () => {
    im.CONFERENCIA.desligada = false;
    const f = falso([new Error('HTTP 429')]);
    assert.strictEqual((await im.gerarConferida('a goat', 'x.jpg', { cfg: cfgImg(), gerar: f.gerar, conferir: f.conferir })).aprovada, true);
    assert.strictEqual(im.CONFERENCIA.desligada, true);
    // 28/12/2026: sem conferência, a cena fica sem imagem (tela de texto); conferida contra a NOTÍCIA, entra
    {
      const ft = require('./fotos'), prx = require('./producao'), px = pautaTeste(), cenaX = px.roteiro.cenas[0], pt = fs.mkdtempSync(path.join(os.tmpdir(), 'evoce-img-'));
      const antes = { b: ft.BANCOS.wikimedia, k: im.conferirCandidata, f: global.fetch }, pedidos = [];
      ft.BANCOS.wikimedia = async () => [{ id: 'wikimedia:1', tipo: 'foto', url: 'https://x/a.jpg', miniatura: 'https://x/a.jpg', credito: 'P' }];
      global.fetch = async () => new Response(Buffer.alloc(30000, 1), { status: 200 });
      im.conferirCandidata = async (a, ctx) => { pedidos.push(ctx); return { aprovada: true, problemas: [], conferida: true }; };
      const cfgP = Object.assign({}, cfgImg(), { ordem_imagens: ['wikimedia'], conferencias_max: 9 });
      const tentar = () => prx.imagemDaCena(px, cenaX, 0, 'calendar', path.join(pt, 'a.jpg'), new Set(), cfgP);
      try {
        assert.strictEqual(await tentar(), null, 'conferência fora do ar: não entra'); assert.strictEqual(pedidos.length, 0);
        im.CONFERENCIA.desligada = false;
        assert.strictEqual((await tentar()).id, 'wikimedia:1'); assert.ok(pedidos[0].noticia.manchete && pedidos[0].noticia.fato, 'compara com a notícia, não só com o pedido');
      } finally { ft.BANCOS.wikimedia = antes.b; im.conferirCandidata = antes.k; global.fetch = antes.f; fs.rmSync(pt, { recursive: true, force: true }); }
    }
    im.CONFERENCIA.desligada = false;
    const f2 = falso([]);
    const res = await im.gerarConferida('a goat', 'x.jpg', { cfg: cfgImg({ conferir_imagens: false }), gerar: f2.gerar, conferir: f2.conferir });
    assert.deepStrictEqual([res.aprovada, res.tentativas, f2.pedidos.length], [true, 1, 1]);
  });
}

// 09/12/2026: vozes da história
async function testesVozHistoria() {   // é assíncrono: roda no fim, na fila
  const os_ = require('os');
  const pasta = fs.mkdtempSync(path.join(os_.tmpdir(), 'voz-'));
  const falas = [{ texto: 'Era uma vez.', chave: 'narrador' }, { texto: 'Oi!', chave: 'cida' }, { texto: 'Fim.', chave: 'narrador' }];
  const chamadas = [];
  const falso = (qual, falhaEm) => async (blocos, cfg, sub, voz) => {
    chamadas.push(qual + ':' + (voz || cfg.voz) + ':' + (cfg.voz_gemini_modelo || ''));
    if (falhaEm && sub.endsWith(falhaEm)) throw new Error('HTTP 429');
    return blocos.map((b, j) => ({ destino: path.join(sub, j + '.wav'), duracao: 1 }));
  };
  const tons = [];
  const esperas = [];
  const m = { gemini: falso('g'), kokoro: falso('k'), tom: (w, t) => tons.push(t), espera: async ms => esperas.push(ms) };
  let r = await hs.gravarVozes(falas, cfgReal, pasta, m);
  assert.ok(/^Gemini \(gemini-3\.8-flash-tts, 2 vozes\)$/.test(r.motor), r.motor);
  assert.deepStrictEqual(chamadas, ['g:Charon:gemini-3.8-flash-tts', 'g:Gacrux:gemini-3.8-flash-tts'], 'um pedido por voz, no modelo das histórias');
  assert.ok(r.vozes[2].destino.endsWith(path.join('voz-gemini-3.8-flash-tts-narrador', '1.wav')), 'cada fala volta para o seu lugar');
  chamadas.length = 0;
  // falhou uma voz no Flash: a história inteira vai para o Flash-Lite (não mistura)
  r = await hs.gravarVozes(falas, cfgReal, pasta, Object.assign({}, m, { gemini: falso('g', 'voz-gemini-3.8-flash-tts-cida') }));
  assert.ok(/^Gemini \(gemini-3\.8-flash-lite-tts, 2 vozes\) — reserva: gemini-3\.8-flash-tts: HTTP 429/.test(r.motor), r.motor);
  assert.ok(r.vozes.every(v => v.destino.includes('voz-gemini-3.8-flash-lite-tts-')), 'todas as vozes no mesmo modelo');
  assert.ok(!chamadas.some(x => x.startsWith('k:')), 'o Kokoro nem é chamado');
  // 09/12 ("não deixar de publicar"): 3 modelos; o que não existe é pulado; espera 10 min e tenta os 2 primeiros de novo;
  // depois o modelo do debate; só então o Kokoro
  const pedidos = [];
  const sempreFalha = async (b, cfg) => { pedidos.push(cfg.voz_gemini_modelo); throw new Error(/2\.5/.test(cfg.voz_gemini_modelo) ? 'o modelo de voz "x" do config.yml não existe mais (HTTP 404)' : 'HTTP 429'); };
  r = await hs.gravarVozes(falas, cfgReal, pasta, Object.assign({}, m, { gemini: sempreFalha }));
  assert.deepStrictEqual([...new Set(pedidos)], ['gemini-3.8-flash-tts', 'gemini-3.8-flash-lite-tts', 'gemini-2.5-flash-preview-tts', 'gemini-3.1-flash-tts-preview']);
  assert.strictEqual(pedidos.filter(x => x === 'gemini-3.8-flash-tts').length, 2, 'o 1º modelo é tentado de novo depois da espera');
  assert.strictEqual(pedidos.filter(x => /2\.5/.test(x)).length, 1, 'modelo que não existe não é tentado de novo');
  assert.deepStrictEqual(esperas, [600000], 'espera 10 min antes da 2ª volta');
  assert.ok(/^Kokoro \(reserva: gemini-3\.8-flash-tts: HTTP 429/.test(r.motor), r.motor);
  assert.ok(r.vozes.every(v => v.destino.includes('voz-kokoro-')), 'falhou o Gemini: TODAS vão para o Kokoro');
  assert.deepStrictEqual(tons, [1, 1, 0.96], 'tom do catálogo aplicado no Kokoro');
  // a 2ª volta salva o dia: falha na 1ª, grava depois da espera
  let volta = 0;
  const voltaDois = async (b, cfg, sub, voz) => { if (esperas.length < 2) throw new Error('HTTP 503'); volta++; return falso('g')(b, cfg, sub, voz); };
  r = await hs.gravarVozes(falas, cfgReal, pasta, Object.assign({}, m, { gemini: voltaDois }));
  assert.ok(/^Gemini \(gemini-3\.8-flash-tts, 2 vozes\) — reserva:/.test(r.motor) && volta > 0, r.motor);
  chamadas.length = 0;
  const pouco = Object.assign({}, cfgReal, { historias: Object.assign({}, cfgReal.historias, { voz_gemini_max_pedidos: 1 }) });
  r = await hs.gravarVozes(falas, pouco, pasta, m);
  assert.ok(/^Kokoro \(reserva: 2 vozes, acima do teto/.test(r.motor) && chamadas.every(x => x.startsWith('k:')), 'acima do teto nem pede ao Gemini');
  const edge = Object.assign({}, cfgReal, { historias: Object.assign({}, cfgReal.historias, { voz_motor: 'edge' }) });
  assert.deepStrictEqual(await hs.gravarVozes(falas, edge, pasta, m), { vozes: null, motor: 'Edge (grátis)' });
  n++; console.log('✅ histórias: voz do Gemini com Kokoro de reserva (nunca mistura as duas; muitas vozes vão direto para o Kokoro)');
}

// ------------------------------------------------------------------ banco de histórias que se alimenta sozinho (15/12/2026)
async function testesBancoHistorias() {
  const hs = require('./historias');
  // desempenho: o maior número de cada rede, somando as redes; registro com erro não conta
  const regs = [{ id: 'E1', template: 'quem_esta_errado', titulo: 'Marmita' }, { id: 'E2', template: 'e_se_fosse_voce', titulo: 'Troco' }, { id: 'E3', template: 'na_minha_cidade', titulo: 'Sem dado' }];
  const met = [{ id: 'E1', rede: 'instagram', views: 10 }, { id: 'E1', rede: 'instagram', views: 400 }, { id: 'E1', rede: 'youtube', numeros: { visualizacoes: 100 } },
    { id: 'E2', rede: 'youtube', bruto: { 'Video Views': 50 } }, { id: 'E3', rede: 'tiktok', erro: 'ainda não saiu', views: 999 }];
  assert.deepStrictEqual(hs.desempenhoHistorias(regs, met).map(v => [v.id, v.views]), [['E1', 500], ['E2', 50]]);
  // conferência do que a IA propõe
  const ok = hs.filtrarIdeias([
    { template: 'quem_esta_errado', ideia: 'Vizinho usa o wi-fi da vizinha sem pedir e ainda reclama da velocidade.' },
    { template: 'quem_esta_errado', ideia: 'Vizinho usa o wi-fi da vizínha sem pedir e ainda reclama da velocidade.' },
    { template: 'quem_esta_errado', ideia: 'Passaria da cota de uma premissa por template neste teste aqui.' },
    { template: 'e_se_fosse_voce', ideia: 'Template que não está acabando não recebe premissa nova nenhuma.' },
    { template: 'na_minha_cidade', ideia: 'curta' },
    { template: 'na_minha_cidade', ideia: 'Quem fala do deputado no grupo da família tem que pagar o almoço.' },
  ], { cotas: { quem_esta_errado: 1, na_minha_cidade: 3 }, proibidas: ['deputado'] });
  assert.deepStrictEqual(ok.map(x => x.template), ['quem_esta_errado']);
  // reabastece só o template que está acabando, sem mexer no seu arquivo
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'banco-hist-'));
  const seu = path.join(pasta, 'seu.yml'), auto = path.join(pasta, 'auto.yml');
  const seuTexto = 'quem_esta_errado:\n  - Marmita trocada na geladeira do escritório\ne_se_fosse_voce:\n  - A\n  - B\n  - C\nna_minha_cidade:\n  - X\n  - Y\n  - Z\nsou_obrigado:\n  - L1\n  - L2\n  - L3\nteste_da_regra:\n  - R1\n  - R2\n  - R3\n';
  fs.writeFileSync(seu, seuTexto);
  fs.writeFileSync(auto, 'quem_esta_errado:\n  - Premissa velha do robô que já saiu\n');
  const usadas = [{ id: 'E9', template: 'quem_esta_errado', titulo: 'T', ideia_banco: 'Premissa velha do robô que já saiu' }];
  const cfgB = Object.assign({}, cfgReal, { palavras_proibidas: [], historias: Object.assign({}, cfgReal.historias, { banco_minimo: 3, banco_lote: 2 }) });
  let pedidos = 0, texto = '';
  const gemini = async (cfgX, sistema, pedido) => { pedidos++; texto = pedido; return { ideias: [
    { template: 'quem_esta_errado', ideia: 'Sogra reorganiza a cozinha da nora toda vez que vem visitar o neto.' },
    { template: 'quem_esta_errado', ideia: 'Marmita trocada na geladeira do escritório' },
    { template: 'quem_esta_errado', ideia: 'Amigo cobra a gasolina da carona que ele mesmo ofereceu para a festa.' }] }; };
  const r1 = await hs.reabastecerBanco(cfgB, usadas, { metricas: [], gemini, arquivo: seu, arquivoAuto: auto });
  assert.strictEqual(pedidos, 1);
  assert.ok(texto.includes('quem_esta_errado') && !texto.includes('- e_se_fosse_voce ('), 'só pede para o template que está acabando');
  assert.strictEqual(r1.novas.length, 2, 'repetida do seu banco não entra');
  assert.deepStrictEqual(hs.lerArquivoBanco(auto).quem_esta_errado.length, 2, 'tira a que já saiu e guarda as novas');
  assert.strictEqual(fs.readFileSync(seu, 'utf8'), seuTexto, 'o seu arquivo nunca muda');
  assert.strictEqual(hs.ideiaDoBanco(hs.lerBanco(seu, auto), 'quem_esta_errado', usadas), 'Marmita trocada na geladeira do escritório', 'as suas saem primeiro');
  await hs.reabastecerBanco(cfgB, usadas, { metricas: [], gemini, arquivo: seu, arquivoAuto: auto });
  assert.strictEqual(pedidos, 1, 'todas as listas com o suficiente: não gasta IA');
  fs.rmSync(pasta, { recursive: true, force: true });
  n++; console.log('✅ histórias: banco de ideias reabastece sozinho o formato que está acabando, sem mexer no seu arquivo');
}

async function testesLei() { // 21/12/2026: a carteira achada barrada 8 vezes pela mesma lei, e a história do dia não saiu
  const lei = { codigo: 'Código Penal', artigo: 'Art. 169, II', resumo: 'Ficar com coisa achada é crime', pena: 'Crime: 1 mês a 1 ano ou multa', texto: 'Pelo Código Penal...', busca: 'x' };
  const pagina = { dominio: 'planalto.gov.br', titulo: 'CP', url: 'https://planalto.gov.br/cp', trecho: '', completo: 'Outro artigo. '.repeat(1000) + 'Art. 169 - Apropriar-se' };
  const buscas = []; let pedido = '', confirma = true;
  const serv = { pesquisar: async (q, cf, sites) => { buscas.push(sites); return sites ? [pagina] : [{ ...pagina, dominio: 'blogdesconhecido.com' }]; },
    gemini: async (cf, sis, p) => { pedido = p; return confirma ? { confirmado: true, fonte: 1, motivo: '' } : { confirmado: false, fonte: 0, motivo: 'a pena é outra' }; } };
  const ok = await hs.checarLei(cfgReal, lei, serv);
  assert.ok(ok.ok && ok.ok.url === pagina.url && pedido.includes('Art. 169 - Apropriar-se'), 'a IA recebe o artigo citado');
  assert.ok(buscas.length === 2 && buscas[1].includes('planalto.gov.br'), 'sem fonte boa, procura nos sites oficiais');
  const comCasos = await hs.checarLei(cfgReal, { ...lei, casos: '1. Internet: Pode.' }, serv); assert.ok(pedido.includes('CASOS (o veredito') && pedido.includes('1. Internet: Pode.') && !comCasos.ok.casos, 'os vereditos também são conferidos na lei');
  confirma = false;
  assert.deepStrictEqual(await hs.checarLei(cfgReal, lei, serv), { motivo: 'a pena é outra' });

  const cfgCurto = Object.assign({}, cfgReal, { historias: Object.assign({}, cfgReal.historias, { duracao_min_seg: 5 }) });
  const historia = () => ({ titulo: 'T', capa: 'C', capa_caixa: 'X', descricao: 'D', hashtags: [], elenco: [],
    cenas: Array.from({ length: 5 }, (_, i) => ({ tipo: 'narracao', texto: 'Você achou a coisa ' + (i + 1) + ' na rua. Pode ficar com ela?', cenario: 'sala' })),
    lei: { ...lei, texto: 'Pelo Código Penal, ficar com coisa achada é crime, e a pena vai de um mês a um ano de detenção, ou então multa.' },
    pergunta: { fala: 'E você, devolve ou fica? Comenta.', opcoes: ['DEVOLVO', 'FICO'] } });
  const pedidos = [];
  const passos = { escrever: async (cf, tp, us, correcao, ideia, anterior) => { pedidos.push({ correcao, ideia, anterior }); return historia(); }, revisar: async () => [],
    conferirLei: async (cf, l) => pedidos.length < 3 ? { motivo: 'a pena é outra' } : { ok: l } };
  const feito = await hs.criarHistoria(cfgCurto, 'sou_obrigado', [], ['Carteira. É crime?', 'Chinelo. Dá multa?'], passos);
  assert.deepStrictEqual([feito.tentativas, feito.ideia], [3, 'Chinelo. Dá multa?'], 'barrada 2 vezes: passa para a ideia seguinte');
  assert.ok(pedidos[1].ideia === 'Carteira. É crime?' && /a pena é outra/.test(pedidos[1].correcao[0]) && pedidos[1].anterior, 'antes de trocar, a IA conserta sabendo o motivo');
  assert.ok(!pedidos[2].correcao && !pedidos[2].anterior, 'ideia nova começa do zero');
  await assert.rejects(hs.criarHistoria(cfgCurto, 'sou_obrigado', [], ['A?', 'B?'], { ...passos, conferirLei: async () => ({ motivo: 'nada' }) }), /6 tentativas/, 'sem lei confirmada, nunca sai');

  // 26/12/2026: roteiro pela metade não gasta a tentativa nem vira base da correção
  assert.ok(!hs.pelaMetade({ cenas: [{ texto: 'Mãe, Ju... era só um bolo.' }, { texto: 'Só que tinha um detalhe...' }] }), 'reticências normais passam');
  assert.ok(hs.pelaMetade({ cenas: [{ texto: '...' }] }) && hs.pelaMetade({ cenas: [], pergunta: { fala: 'E você, [...]' } }) && hs.pelaMetade({ lei: { texto: '…' } }));
  const vistos = [];
  const metade = await hs.criarHistoria(cfgCurto, 'sou_obrigado', [], ['A?'], {
    escrever: async (cf, tp, us, correcao, ideia, anterior) => { vistos.push({ correcao, anterior }); const h = historia(); if (vistos.length === 2) h.cenas[0].texto = '...'; return h; },
    revisar: async () => vistos.length < 5 ? ['falta detalhe na cena 2'] : [], conferirLei: async (cf, l) => ({ ok: l }) });
  assert.strictEqual(metade.tentativas, 5, 'a resposta pela metade ganha uma tentativa a mais');
  assert.ok(!hs.pelaMetade(vistos[2].anterior) && vistos[2].anterior && vistos[2].correcao.length === 2 && /falta detalhe/.test(vistos[2].correcao[0]), 'segue corrigindo a versão boa');
  // 26/12/2026: cena igual à fala da lei (ou a outra cena) não é narrada 2 vezes
  assert.deepStrictEqual(hs.semRepetidas({ cenas: [{ texto: 'Oi, tudo bem?' }, { texto: 'oi tudo bem' }, { texto: 'Outra.' }, { texto: 'Pelo CDC, vale o menor.' }], lei: { texto: 'Pelo CDC, vale o menor!' } }).map(x => x.texto), ['Oi, tudo bem?', 'Outra.']);
  // refazer vídeo já aprovado: o antigo só cai com o novo aprovado
  const pr = require('./producao'), velho = () => ({ status: 'video_aprovado', video: { versao: 1 }, agendado: '2026-12-27T15:00:00.000Z', buffer_auto: { youtube: { id: 'a', quando: '2026-12-27T15:00:00.000Z' }, tiktok: { id: 'b', quando: null } } });
  assert.ok(pr.mantemAntigo(velho(), { acao: 'descartar' }) && !pr.mantemAntigo(velho(), { acao: 'aprovar' }) && !pr.mantemAntigo({ status: 'aprovada' }, { acao: 'descartar' }));
  const solto = velho(); assert.ok(pr.soltarAgendamento(solto, '2026-12-26T20:00:00Z') && !solto.agendado && solto.buffer_auto.youtube.trocar && !solto.buffer_auto.tiktok.trocar);
  assert.ok(!pr.soltarAgendamento(velho(), '2026-12-27T16:00:00Z'), 'horário que já passou não se mexe');
  // teste das histórias curtas: metade curta, cada template reveza, fora do período e na reserva é sempre normal
  const cfgT = Object.assign({}, cfgReal, { palavras_proibidas: [], historias: Object.assign({}, cfgReal.historias, { templates: hs.TEMPLATES, teste_curtas: { de: '2026-12-28', ate: '2027-01-10' } }) });
  const regs = [], saiu = {};
  for (let i = 0; i < 14; i++) {
    const t = hs.TEMPLATES[i % 4], iso = new Date(Date.UTC(2026, 11, 28 + i, 15)).toISOString(), x = hs.ehCurta(cfgT, t, iso, regs);
    regs.push({ template: t, teste_curta: x }); (saiu[t] = saiu[t] || []).push(x);
  }
  assert.strictEqual(regs.filter(x => x.teste_curta).length, 7, 'metade das 14');
  for (const l of Object.values(saiu)) assert.ok(l.every((x, i) => !i || x !== l[i - 1]), 'cada template reveza');
  assert.ok(!hs.TEMPLATES.some(t => hs.ehCurta(cfgT, t, '2026-12-27T15:00:00Z') || hs.ehCurta(cfgT, t, '2027-01-11T15:00:00Z') || hs.ehCurta(cfgT, t, null)));
  const usouCurta = [];
  const virou = await hs.criarHistoria(cfgCurto, 'sou_obrigado', [], ['A?'], { escrever: async cf => { usouCurta.push(!!hs.cfgHist(cf).curta); return historia(); },
    revisar: async (cf, k) => k.curta ? ['rasa'] : [], conferirLei: async (cf, l) => ({ ok: l }) }, true).catch(e => e);
  assert.deepStrictEqual(usouCurta.slice(0, 4), [true, true, true, false], 'curta barrada 3 vezes: tenta no tamanho normal');
  assert.ok(virou.k && !virou.k.curta && virou.tentativas === 4);
  // Google lento: 12 min gastos na curta já passam para o tamanho normal; roteiro que desandou não vira base da correção
  let min = 0; const lento = [];
  await hs.criarHistoria(cfgCurto, 'sou_obrigado', [], ['A?'], { relogio: () => min * 60000, escrever: async (cf, a, b, d, e, anterior) => {
    min += 13; lento.push([!!hs.cfgHist(cf).curta, anterior]); const h = historia(); if (lento.length === 2) h.cenas[0].texto = 'palavra '.repeat(900); return h; },
  revisar: async (cf, k) => k.curta ? ['rasa'] : [], conferirLei: async (cf, l) => ({ ok: l }) }, true);
  assert.deepStrictEqual(lento.map(x => x[0]), [true, false, false], 'demorou demais: tamanho normal');
  assert.strictEqual(lento[2][1], null, 'história de 5 min não serve de base');
  // 27/12/2026: "quem" preso ao catálogo, lixo não vira base da correção e JSON quebrado não derruba o robô
  assert.deepStrictEqual(hs.schemaDaHistoria('sou_obrigado').properties.cenas.items.properties.quem.enum, Object.keys(hs.CAT.personagens));
  const bases = [];
  const depois = await hs.criarHistoria(cfgCurto, 'sou_obrigado', [], ['A?'], { escrever: async (cf, a, b, d, e, anterior) => { bases.push(anterior);
    if (bases.length === 1) JSON.parse('{"a": [1 2]}'); const h = historia(); if (bases.length === 2) h.cenas[0] = { tipo: 'fala', quem: 'rafa' + 'sdf'.repeat(50), texto: 'Oi, gente.' }; return h; },
  revisar: async () => [], conferirLei: async (cf, l) => ({ ok: l }) });
  assert.ok(depois.tentativas === 3 && bases[2] === null);
  const semFim = []; await assert.rejects(hs.criarHistoria(cfgCurto, 'sou_obrigado', [], ['A?'], { escrever: async () => { semFim.push(1); return { cenas: [{ texto: '...' }] }; } }), /5 tentativas.*pela metade/);
  assert.strictEqual(semFim.length, 5, 'só 1 tentativa a mais, nunca sem fim');
  n++; console.log('✅ histórias: roteiro pela metade não estraga a correção seguinte');
  n++; console.log('✅ histórias: lei não confirmada diz o motivo e, na 2ª vez, passa para a próxima ideia do banco');
}

// ------------------------------------------------------------------ publicação pela Cloudflare (22/12/2026)
// 26/12/2026: o Buffer só aceita 1 vídeo por dia no YouTube
async function testeYoutubeDireto() {
  const k = require('./cliques'), avisos = [], enviados = [], reg = [];
  const nova = x => Object.assign(pautaTeste(), { id: 'E261226-9', status: 'video_aprovado', video: { duracao: 40 }, vence_em: '2026-12-27T03:00:00Z' }, x);
  const base = { salvar: () => {}, avisar: async t => avisos.push(t), registrar: d => reg.push(d), buscarVideo: async () => ({ arquivo: 'v.mp4' }) };
  // o YouTube recusado não impede o TikTok
  let p = nova();
  const buffer = { canais: async () => [{ id: 'y', s: 'youtube' }, { id: 't', s: 'tiktok' }], mesmaConta: (x, s) => x.s === s, linkPublico: async () => 'u',
    criarPost: async d => { if (d.servico === 'youtube') throw new Error('LimitReachedError (1)'); return { id: 'tt' }; } };
  const antes = c.acrescentarJsonl; c.acrescentarJsonl = () => {};
  try {
    const rec = await k.bufferAutomatico(p, '2026-12-26T22:00:00Z', [{ servico: 'youtube', nome: 'E' }, { servico: 'tiktok', nome: 'e' }], Object.assign({ buffer }, base));
    assert.deepStrictEqual(rec.map(x => x.servico), ['youtube']); assert.strictEqual(p.buffer_auto.tiktok.id, 'tt'); assert.ok(!p.buffer_auto.youtube);
  } finally { c.acrescentarJsonl = antes; }
  // marca o horário; o que já está no Buffer nesse horário fica lá; mudou o horário, sai do Buffer
  p = nova({ buffer_auto: { youtube: { id: 'a', quando: '2026-12-26T15:00:00Z' } } }); const apagados = [], apagar = async id => apagados.push(id);
  assert.strictEqual(await k.marcarYoutube(p, '2026-12-26T15:00:00Z', apagar), false); assert.ok(!p.youtube_pendente);
  assert.strictEqual(await k.marcarYoutube(p, '2026-12-26T22:00:00Z', async () => { throw new Error('caiu'); }), false, 'não apagou: não duplica');
  assert.strictEqual(await k.marcarYoutube(p, '2026-12-26T22:00:00Z', apagar), true); assert.deepStrictEqual(apagados, ['a']); assert.strictEqual(p.youtube_pendente.quando, '2026-12-26T22:00:00Z');
  // antes da hora não vai; na hora vai uma vez só
  const m = Object.assign({ pautas: [p], publicar: async d => { enviados.push(d); return { id: 'yt1', url: 'https://youtu.be/yt1' }; } }, base);
  await k.enviarYoutube(cfg, new Date('2026-12-26T21:00:00Z'), m); assert.strictEqual(enviados.length, 0);
  await k.enviarYoutube(cfg, new Date('2026-12-26T22:01:00Z'), m); await k.enviarYoutube(cfg, new Date('2026-12-26T22:30:00Z'), m);
  assert.strictEqual(enviados.length, 1); assert.strictEqual(p.redes.youtube.id, 'yt1'); assert.strictEqual(enviados[0].canalEsperado, 'e voce'); assert.ok(enviados[0].descricao.length > 20);
  assert.strictEqual(reg[0].rede, 'youtube'); assert.strictEqual(avisos.filter(x => /Não entrou/.test(x)).length, 0);
  // falhou: tenta de novo (avisa na 1ª) e, na 3ª, passa para o Buffer (28/12/2026: a API é o 1º caminho, o Buffer a reserva)
  const q = nova({ youtube_pendente: { quando: '2026-12-26T22:00:00Z' } }); avisos.length = 0; const reservas = [], manuais = [];
  const falha = msg => Object.assign({}, m, { publicar: async () => { throw new Error(msg); }, pacoteManual: async (pp, qq, redes) => manuais.push(redes),
    reservaBuffer: async pp => { reservas.push(pp.id); return { ok: true }; } });
  for (let i = 0; i < 7; i++) await k.enviarYoutube(cfg, new Date('2026-12-26T22:05:00Z'), Object.assign(falha('caiu'), { pautas: [q] }));
  assert.strictEqual(reservas.length, 1, 'na 3ª falha vai pelo Buffer, uma vez só'); assert.ok(!q.youtube_pendente);
  assert.strictEqual(avisos.length, 2); assert.ok(/Buffer, publicando agora/.test(avisos[1])); assert.strictEqual(manuais.length, 0);
  // erro que não passa tentando (token revogado, cota do dia): vai pelo Buffer na 1ª
  const q2 = nova({ youtube_pendente: { quando: '2026-12-26T22:00:00Z' } }); reservas.length = 0;
  await k.enviarYoutube(cfg, new Date('2026-12-26T22:05:00Z'), Object.assign(falha('login no Google: 400 invalid_grant'), { pautas: [q2] }));
  assert.strictEqual(reservas.length, 1); assert.ok(!q2.youtube_pendente);
  assert.ok(k.semJeitoNaApi('envio: 403 quotaExceeded') && k.semJeitoNaApi('o token é do canal "X", não do e voce') && !k.semJeitoNaApi('fetch failed'));
  // o Buffer também não deu: pacote para subir à mão
  const q3 = nova({ youtube_pendente: { quando: '2026-12-26T22:00:00Z', falhas: 2 } }); avisos.length = 0;
  await k.enviarYoutube(cfg, new Date('2026-12-26T22:05:00Z'), Object.assign(falha('caiu'), { pautas: [q3], reservaBuffer: async () => ({ ok: false, motivo: 'LimitReachedError' }) }));
  assert.deepStrictEqual(manuais, [['youtube']]); assert.ok(/subir à mão/.test(avisos[0]));
  // a reserva de verdade: sem chave do Buffer não tenta; com ela, publica agora só o YouTube
  const antesK = process.env.BUFFER_API_KEY; delete process.env.BUFFER_API_KEY;
  try { assert.strictEqual((await k.youtubePeloBuffer(nova(), cfg)).ok, false); } finally { if (antesK !== undefined) process.env.BUFFER_API_KEY = antesK; }
  const antesJ = c.acrescentarJsonl; c.acrescentarJsonl = () => {};
  try {
    const q4 = nova(), criados = [];
    const bufOk = Object.assign({}, buffer, { criarPost: async d => { criados.push(d); return { id: 'yb' }; } });
    const res = await k.youtubePeloBuffer(q4, { buffer_auto: { youtube: 'E', tiktok: 'e' } }, Object.assign({ buffer: bufOk }, base));
    assert.ok(res.ok); assert.strictEqual(criados.length, 1); assert.strictEqual(criados[0].servico, 'youtube'); assert.strictEqual(criados[0].quando, null);
  } finally { c.acrescentarJsonl = antesJ; }
  const s = nova({ agendado: '2026-12-26T22:00:00Z', youtube_pendente: { quando: '2026-12-26T22:00:00Z' } });
  k.aplicarAcao(s, 'a0', '09h00', '2026-12-26T12:00:00Z'); assert.ok(!s.youtube_pendente, 'cancelou o agendamento: o YouTube também não sai');
  await k.enviarYoutube(cfg, new Date('2026-12-26T22:05:00Z'), Object.assign({}, m, { pautas: [nova({ status: 'descartada', youtube_pendente: { quando: '2026-12-26T22:00:00Z' } })] }));
  assert.strictEqual(enviados.length, 1);
  n++; console.log('✅ YouTube direto: sai na hora, uma vez só; recusa do Buffer não derruba o TikTok');
  n++; console.log('✅ YouTube direto: API recusou, vai pelo Buffer; Buffer recusou, pacote à mão');
}

async function testesNuvem() {
  await testeYoutubeDireto();
  const P = await import('../cloudflare/publicar.mjs');
  // Meta de mentira: guarda o que "foi ao ar" e falha onde o teste mandar
  const cenario = async (opc = {}) => {
    const ar = { instagram: opc.igNoAr ? [{ id: 'velho', caption: 'Legenda  X' }] : [], facebook: [] };
    const publicados = { instagram: 0, facebook: 0 };
    const pedir = async (cam, p, met) => {
      if (opc.foraDoAr) throw new Error('Meta: fora do ar');
      if (cam === '/IG/media' && met !== 'POST') return { data: ar.instagram };
      if (cam === '/IG/media') return { id: 'cont' };
      if (cam === '/cont') return { status_code: opc.igRecusa ? 'ERROR' : 'FINISHED' };
      if (cam === '/IG/media_publish') { publicados.instagram++; ar.instagram.push({ id: 'ig1', caption: 'Legenda X', permalink: 'https://i/1' });
        if (opc.respostaPerdida) throw new Error('tempo esgotado'); return { id: 'ig1' }; }
      if (cam === '/ig1') return { permalink: 'https://i/1' };
      if (cam === '/PG/video_reels' && met !== 'POST') return { data: ar.facebook };
      if (cam === '/PG/video_reels' && p.upload_phase === 'start') return { video_id: 'fb1' };
      if (cam === '/PG/video_reels') { publicados.facebook++; if (opc.respostaPerdida) throw new Error('tempo esgotado'); return { success: true }; }
      if (cam === '/fb1') return { status: { publishing_phase: { status: publicados.facebook ? 'complete' : 'not_started' } }, permalink_url: '/reel/1' };
      throw new Error('pedido inesperado ' + cam);
    };
    let agora = 1e12, passos = 0;
    const f = P.comecar(P.novaFicha({ id: 'E261222-1', video: 'https://w/v.mp4', legenda: 'Legenda X', redes: ['instagram', 'facebook'] }), agora);
    while (f.estado !== 'feito' && passos++ < 200) { await P.avancar(f, { pedir, enviarLink: async () => ({}), contas: { ig: 'IG', pagina: 'PG' }, salvar: async () => {}, agora }); agora += 15000; }
    return { f, publicados, r: P.resposta(f) };
  };
  const normal = await cenario(), perdida = await cenario({ respostaPerdida: true }), jaFoi = await cenario({ igNoAr: true });
  const recusa = await cenario({ igRecusa: true }), fora = await cenario({ foraDoAr: true });
  t('nuvem: publica uma vez em cada rede e devolve os links', () => {
    assert.deepStrictEqual(normal.publicados, { instagram: 1, facebook: 1 });
    assert.strictEqual(normal.r.redes.instagram.permalink, 'https://i/1');
    assert.strictEqual(normal.r.redes.facebook.permalink, 'https://www.facebook.com/reel/1');
  });
  t('nuvem: resposta perdida ou vídeo que já está no ar nunca viram post repetido', () => {
    assert.deepStrictEqual(perdida.publicados, { instagram: 1, facebook: 1 });
    assert.ok(perdida.r.redes.instagram && perdida.r.redes.facebook && !perdida.r.erros.length);
    assert.strictEqual(jaFoi.publicados.instagram, 0);
    assert.strictEqual(jaFoi.r.redes.instagram.id, 'velho');
  });
  t('nuvem: rede com erro não segura a outra, e Meta fora do ar devolve tudo para o GitHub', () => {
    assert.ok(!recusa.r.redes.instagram && recusa.r.redes.facebook && /instagram/.test(recusa.r.erros[0]));
    assert.strictEqual(fora.r.erros.length, 2);
    assert.deepStrictEqual(fora.publicados, { instagram: 0, facebook: 0 });
  });
  t('nuvem: quem pergunta antes da hora assume; durante a publicação, espera', () => {
    const f = P.novaFicha({ id: 'E261222-1', video: 'v', legenda: 'x', redes: ['instagram'] });
    assert.deepStrictEqual([P.resposta(null).ocupado, P.resposta(f).ocupado, P.resposta(f).apagar], [false, false, true]);
    assert.strictEqual(P.resposta(P.comecar(f, 1)).ocupado, true);
  });
  const cliques = require('./cliques');
  const ocupado = await cliques.nuvemPublicando({ id: 'E261222-1' }, async () => ({ ocupado: true }));
  const semResposta = await cliques.nuvemPublicando({ id: 'E261222-1' }, async () => { throw new Error('404'); });
  t('nuvem: o robô espera quando ela está publicando e segue sozinho quando ela não responde', () => {
    assert.strictEqual(ocupado, true);
    assert.strictEqual(semResposta, false);
  });
}

// ------------------------------------------------------------------ estilos visuais (24/12/2026)
{
  const est = require('./estilos'), assertE = require('assert');
  const cfgE = { estilos: { ativo: true, lista: ['natural', 'jornal', 'cordel', 'pixel', 'papel3d'], folga_papel3d_min: 90 } };
  t('estilos: o rodízio só repete depois de passar por todos', () => {
    const lista = ['a', 'b', 'c', 'd'], usados = [];
    for (let i = 0; i < 8; i++) { const e = est.rodizio(lista, usados, 'P' + i); assertE.ok(!usados.slice(0, 3).includes(e), e + ' repetiu cedo'); usados.unshift(e); }
    assertE.strictEqual(new Set(usados.slice(0, 4)).size, 4);
  });
  t('estilos: notícia triste só leva estilo sóbrio, e desligado é sempre natural', () => {
    for (let i = 0; i < 20; i++) assertE.ok(['natural', 'jornal'].includes(est.escolher(cfgE, { id: 'P' + i, texto: 'Acidente deixa dois mortos na estrada' })));
    for (let i = 0; i < 20; i++) assertE.strictEqual(est.escolher({ estilos: { ativo: false, lista: ['pixel'] } }, { id: 'P' + i, texto: 'x' }), 'natural');
  });
  t('estilos: assunto sério (violência, crime, doença, preconceito, desaparecimento, demissão em massa, fome) só leva estilo sóbrio', () => {
    for (const x of ['Homem é baleado no Rio', 'Tiroteio deixa feridos', 'Violência contra a mulher cresce', 'Casos de câncer aumentam', 'Jogador sofre racismo', 'Criança desaparecida', 'Agressão em escola',
      'Empresa demite mil pessoas', 'Fome avança no país', 'Epidemia de dengue', 'Prisão por tráfico', 'Ex-prefeito é preso em Goiás', 'Jovem morre em acidente']) {
      assertE.ok(est.assuntoSerio(x), 'escapou: ' + x);
      for (let i = 0; i < 10; i++) assertE.ok(['natural', 'jornal'].includes(est.escolher({ estilos: { ativo: true, lista: ['bonecos', 'natural', 'quadrinho', 'jornal', 'palco'] } }, { id: 'P' + i, texto: x })));
    }
    for (const x of ['O goleiro cobra o tiro de meta', 'As cabras são presas fáceis para o leão', 'Técnico demitido após a derrota', 'Plantas utilizam a luz', 'O gasto do Senado subiu', 'Remédio para prisão de ventre', ''])
      assertE.ok(!est.assuntoSerio(x), 'barrou à toa: ' + x);
  });
  t('estilos: foto de agência de notícias nunca é redesenhada', () => {
    assertE.strictEqual(est.podeAdaptar({ banco: 'agencias' }), false);
    assertE.strictEqual(est.podeAdaptar({ banco: 'wikimedia' }), true);
    assertE.strictEqual(est.podeAdaptar(null), false);
  });
  t('estilos: o cenário do papel 3D sai do assunto e o crédito avisa que a imagem foi adaptada', () => {
    const { cenarioDe } = require('fabrica/robos/papel3d/papel3d');
    assertE.strictEqual(cenarioDe('Flamengo vence no estádio'), 'estadio');
    assertE.strictEqual(cenarioDe('Dólar cai e juros sobem'), 'dinheiro');
    assertE.strictEqual(cenarioDe('Salário mínimo sobe em janeiro'), 'dinheiro');   // já caiu no mar: "salá" + "rio"
    assertE.strictEqual(cenarioDe('Navio encalha na praia'), 'mar');
    assertE.ok(/imagem adaptada/.test(est.creditoModificado('Autor / CC BY 4.0')));
    assertE.ok(!est.creditoModificado(''));
  });
  t('estilos: a capa do vídeo já começa com a imagem pronta', () => {
    assertE.strictEqual(est.inicioDaSequencia('gancho', { laco: 12, quadros_fps: 12 }, 0), -1);
    assertE.strictEqual(est.inicioDaSequencia('cena', { laco: 12, quadros_fps: 12 }, 3), 3);
  });
  t('estilos: os temas do debate mudam só o visual (mesmos textos, mesmas cores dos lados)', () => {
    const b = require('./balanca');
    const h = tema => b.htmlBalanca({ tipo: 'cena', duracao: 3, legendas: [], dados: { tema, papel: 'a', tela: 'Protege *quem* precisa', fonte: 'Agência Brasil', pergunta_curta: 'Sobe?' } });
    const semCss = x => x.replace(/<style>[\s\S]*?<\/style>/g, '');
    for (const tema of Object.keys(b.TEMAS)) { assertE.strictEqual(semCss(h(tema)), semCss(h('classico')), tema); assertE.ok(h(tema).includes(b.TEMAS[tema])); }
    assertE.ok(Object.keys(b.TEMAS).length >= 6);
  });
  t('estilos: os nomes dos estilos da história existem no historias/estilos.py ou no 3D (historias/cena3d.js)', () => {
    const fsE = require('fs'), h = require('./historias'), ler = a => fsE.readFileSync(__dirname + '/../historias/' + a, 'utf8');
    const nomes = (x, r) => x.match(r)[1].match(/['"](\w+)['"]/g).map(y => y.slice(1, -1));
    const tresD = nomes(ler('render.py'), /^TRES_D = \(([^)]+)\)/m), filtros = nomes(ler('estilos.py'), /^ESTILOS = \{([^}]+)\}/m), js = ler('cena3d.js');
    assertE.deepStrictEqual(h.ESTILOS_HISTORIA.filter(x => x !== 'normal').sort(), tresD.concat(filtros).sort());
    tresD.forEach(x => assertE.ok(js.includes("EST === '" + x + "'"), x));
    // todo cenário e todo objeto do catálogo tem desenho em 3D (a pista tem função própria), e todo cenário tem móvel da frente no 2D
    const pedaco = (a, b) => js.slice(js.indexOf(a), js.indexOf(b)), lug = pedaco('const LUGARES = {', 'const CARA = {'), ob = pedaco('const OBJETOS = {', 'function pista(');
    Object.keys(h.CAT.cenarios).filter(x => x !== 'pista').forEach(x => assertE.ok(new RegExp('^  ' + x + '\\(', 'm').test(lug), 'sem 3D: ' + x));
    Object.keys(h.CAT.objetos).forEach(x => assertE.ok(new RegExp('^  ' + x + '\\(', 'm').test(ob), 'objeto sem 3D: ' + x));
    const pp = ler('desenho.py').split('_PP = {')[1]; Object.keys(h.CAT.cenarios).forEach(x => assertE.ok(pp.includes('"' + x + '"'), x));
  });
  t('estilos: a história usa só os estilos ligados no config, em rodízio, e mantém o já escolhido', () => {
    const h = require('./historias'), cfg = e => ({ historias: { estilos: e } });
    assertE.strictEqual(h.estiloDaHistoria({ id: 'T-1' }, cfg(['massinha'])), 'massinha');
    assertE.strictEqual(h.estiloDaHistoria({ id: 'T-1' }, cfg(['inventado'])), 'normal');
    assertE.strictEqual(h.estiloDaHistoria({ id: 'T-1', estilo_historia: 'plastico' }, cfg(['massinha'])), 'plastico');
    assertE.strictEqual(h.estiloDaHistoria({ id: 'T-1' }, Object.assign({ estilos: { ativo: false } }, cfg(['massinha']))), 'normal');
    [].concat(require('./comum').lerConfig().historias.estilos).forEach(x => assertE.ok(h.ESTILOS_HISTORIA.includes(x), x));
  });
}

// ------------------------------------------------------------------ cenas criadas pela fala (24/12/2026): bonecos, palco e peças 3D
{
  const d = require('fabrica/robos/encena/diretor'), est = require('./estilos'), assertC = require('assert');
  const ITENS = [{ fala: 'O salário mínimo sobe para 1.743 reais em janeiro.', tela: 'Salário *sobe*' }, { fala: 'O Flamengo venceu o Santos por 3 a 2 no estádio.', tela: 'Virada' }];
  t('cenas: texto na tela só se estiver no roteiro, e com o acento do roteiro', () => {
    assertC.strictEqual(d.textoDito('SALARIO', ITENS[0], 12), 'Salário'); assertC.strictEqual(d.textoDito('1.743', ITENS[0], 12), '1.743');
    assertC.strictEqual(d.textoDito('salário dobra', ITENS[0], 20), ''); assertC.strictEqual(d.conferirBonecos({ lugar: 'rua', placa: 'GOLPE' }, ITENS[0]).placa, '');
  });
  t('cenas: placar só com times e resultado ditos na fala, na ordem certa', () => {
    const r = d.conferirPecas({ peca: 'placar', lado_a: 'Santos', lado_b: 'Flamengo' }, ITENS[1]);
    assertC.deepStrictEqual([r.casa, r.fora, r.gols[0]], ['FLAMENGO', 'SANTOS', [0, 3, 2]]);
    assertC.strictEqual(d.conferirPecas({ peca: 'placar', lado_a: 'Santos', lado_b: 'Flamengo' }, { fala: 'Ontem o Flamengo perdeu do Santos por 3 a 2.', tela: 'Derrota' }).peca, 'painel');
    assertC.strictEqual(d.conferirPecas({ peca: 'placar', lado_a: 'salário', lado_b: 'janeiro' }, ITENS[0]).peca, 'painel');
  });
  t('cenas: a balança fica equilibrada no canal que não toma partido', () => {
    const it = { fala: 'Você reclama ou aguenta?', tela: '' }, r = { peca: 'balanca', lado_a: 'reclama', lado_b: 'aguenta', pesa: 'a' };
    assertC.strictEqual(d.conferirPecas(r, it, { neutro: true }).pesos, 3); assertC.deepStrictEqual(d.conferirPecas(r, it).pesos, [4, 2]);
  });
  t('cenas: tudo que o diretor pode pedir existe no desenho, e as figuras existem', () => {
    const src = fs.readFileSync(require.resolve('fabrica/robos/encena/bonecos.js'), 'utf8'), palco = fs.readFileSync(require.resolve('fabrica/robos/encena/palco.js'), 'utf8'), kit = fs.readFileSync(require.resolve('fabrica/robos/encena/pecas3d.js'), 'utf8');
    d.LUGARES.concat(d.PAPEIS, d.ACOES, d.HUMORES).forEach(x => assertC.ok(new RegExp('\\b' + x + ':').test(src), x));
    d.CENARIOS.forEach(x => assertC.ok(new RegExp('\\b' + x + ':').test(palco), x)); d.PECAS.forEach(x => assertC.ok(kit.includes('CENAS.' + x + ' ='), x));
    const lugares = src.slice(src.indexOf('const LUGARES')), pecas = [...lugares.matchAll(/tem: \[([^\]]+)\]/g)].flatMap(m => m[1].replace(/'/g, '').split(', ')); pecas.forEach(x => assertC.ok(new RegExp('\\b' + x + '\\(G\\)').test(src), x));
    d.PISTAS.concat([[0, 'rua', 'dia', 'pessoa', 'speech-balloon'], [0, 'rua', 'dia', 'pessoa', 'eyes'], [0, 'rua', 'dia', 'pessoa', 'megaphone'], [0, 'rua', 'dia', 'pessoa', 'newspaper']]).forEach(x => {   // a reserva só pode usar o que existe
      assertC.ok(d.LUGARES.includes(x[1]) && d.CENARIOS.includes(x[2]) && d.PAPEIS.includes(x[3]), String(x)); assertC.strictEqual(d.acharFigura(x[4]), x[4]); });
    ['', 'oi', 'a burocracia quer controlar a sua tela'].forEach(fala => assertC.ok(d.conferirPalco(null, { fala, tela: '' }, 7).elementos.length, fala));
    ['money-bag', 'soccer-ball', 'octopus', 'red-heart'].forEach(x => assertC.strictEqual(d.acharFigura(x), x)); assertC.strictEqual(d.acharFigura('constructor'), '');
  });
  t('cenas: não entram em notícia triste nem quando o editor mandou refazer; a abertura começa do 1º quadro', () => {
    const cfg = { estilos: { ativo: true, lista: ['natural', 'bonecos', 'palco', 'pecas3d'] } };
    for (let i = 0; i < 12; i++) assertC.strictEqual(est.escolher(cfg, { id: 'T' + i, texto: 'Incêndio deixa dois mortos' }), 'natural');
    assertC.strictEqual(est.decidir(cfg, { id: 'P', estilo: 'bonecos', roteiro: {}, revisor_video: { refeitos: 1 } }, '/nao-existe'), 'natural');
    assertC.strictEqual(est.inicioDaSequencia('gancho', { laco: 60, inteira: true }, 0), 0);
  });
}
async function testeCenasSemIA() {
  const d = require('fabrica/robos/encena/diretor'), assertC = require('assert'), ITENS = [{ fala: 'O salário mínimo sobe para 1.743 reais em janeiro.', tela: 'Salário *sobe*' }, { fala: 'O Flamengo venceu o Santos por 3 a 2 no estádio.', tela: 'Virada' }];
    for (const ia of [null, async () => { throw new Error('fora do ar'); }, async () => ({ partes: [{ lugar: 'xis', pessoas: 'oi' }, null] })]) {
      const b = await d.receitas('bonecos', ITENS, { id: 'P1', ia }), p = await d.receitas('palco', ITENS, { id: 'P1', ia }), k = await d.receitas('pecas3d', ITENS, { id: 'P1', ia });
      assertC.deepStrictEqual(b.map(r => r.lugar), ['escritorio', 'estadio']); assertC.ok(b.every(r => r.pessoas.length + r.objetos.length));
      assertC.ok(p.every(r => r.elementos.length && r.elementos[0].entra === 'ja_esta')); assertC.notStrictEqual(p[0].elementos[0].peca, p[1].elementos[0].peca);
      assertC.ok(k.every(r => r.peca === 'painel' && r.linhas.every(l => l.length <= 9)));
    }
  n++; console.log('✅ cenas: sem IA (ou com a IA fora do ar) a cena sai das palavras da fala, e dois assuntos dão cenas diferentes');
}

// ------------------------------------------------------------------ vídeo longo em tela cheia (25/12/2026, robo/longo)
async function testeLongo() {
  const L = require('./longo/longo'), canal = require('./longo/canal'), R = require('./longo/palco-receita'), { dirigir, instrucao } = require('./longo/diretor'), sinc = require('./longo/sincronia');
  const pal = (s, i0, passo = 0.4) => s.split(' ').map((p, i) => ({ p, ini: i0 + i * passo, fim: i0 + i * passo + 0.35 }));
  const CENAS = [['fato', 'O governo publicou a regra nova na sexta-feira e ela vale para todo o país. A mudança começa em janeiro e segue até o fim do ano que vem.'], ['a', 'Quem defende diz que a regra protege o consumidor.'], ['b', 'Quem critica diz que a regra encarece o serviço.'], ['pergunta', 'E você? Concorda com a regra?']]
    .flatMap(([papel, fala]) => [7, 3].map(noticia => ({ noticia, papel, fala, pergunta_curta: 'Pergunta ' + noticia + '?', pergunta_debate: 'Concorda com a regra?', destaque: '10', rotulo_valor: 'dado' }))).sort((x, y) => y.noticia - x.noticia);
  const reg = { id: 'S1', semana: '19/12 a 25/12', noticias: [], roteiro: { titulo: 'Resumo', cenas: CENAS } };
  const falas = ['A semana começou assim.'].concat(CENAS.map(x => x.fala), ['Até domingo que vem.']);
  const blocos = falas.map((texto, i) => ({ tipo: !i ? 'gancho' : i > CENAS.length ? 'fechamento' : 'cena', cena: i - 1, texto, frases: [{ tela: 'Tela *' + i + '*' }] }));
  const horas = falas.map(f => pal(f, 0)), base = L.linhaDoTempo(blocos, horas.map(h => h[h.length - 1].fim + 0.2), horas, CENAS);
  base.forEach(x => { const cn = x.tipo === 'cena' ? CENAS[x.cena] : null; x.quadro = cn && canal.quadro(cn, reg, {}); x.ficha = canal.ficha(x.tipo, cn, reg, {}); x.papel = cn && cn.papel; x.noticia = cn && cn.noticia; });
  const linha = L.partirCenas(base), caps = L.capitulosDaLinha(linha, ['Um', 'Dois', 'Três']);
  // capítulos na ordem do roteiro; a fala comprida vira mais de uma cena; nenhum segundo se perde; placar e pergunta são do código
  assert.deepStrictEqual(caps.map(x => x.numero), [0, 1, 2, 0]);
  assert.ok(linha.length > base.length); assert.ok(Math.abs(linha.reduce((a, x) => a + x.dur, 0) - base.reduce((a, x) => a + x.dur, 0)) < 0.01);
  const ls = L.lotes(linha, 4); assert.deepStrictEqual([].concat(...ls).sort((a, b) => a - b), linha.map((x, i) => (x.quadro ? -1 : i)).filter(i => i >= 0));
  // o que o canal não usa é recusado pelo código e nem é oferecido à IA
  const conf = e => R.conferirReceita({ cenario: 'sala', elementos: [e] }, 'a lei foi aprovada', { humores: [], proibir: canal.PROIBIR });
  for (const e of [{ especial: 'selo', texto: 'bom' }, { especial: 'balao', texto: 'oi' }, { peca: 'monkey' }, { peca: 'clown-face' }, { peca: 'grinning-face' }]) assert.strictEqual(conf(e).receita.elementos.length, 0, JSON.stringify(e));
  assert.strictEqual(conf({ peca: 'classical-building' }).receita.elementos.length, 1);
  const sis = instrucao([], canal.REGRAS, canal.PROIBIR); assert.ok(sis.includes('REGRAS DESTE CANAL')); assert.ok(!/· selo|· balao|multidao \{|MASCOTE|tentaculos/.test(sis));
  assert.ok(R.temDesenhos() && R.svgDaFigura('judge').includes('<path'), 'os desenhos vêm no próprio repositório');
  // consertos do código: fundo que não é do assunto, objeto atrás do cartão, gente tombando e o "mil" esquecido no contador
  const cons = L.consertar({ cenario: 'laboratorio', elementos: [{ peca: 'busts-in-silhouette', x: 95, tam: 40, quantos: 1, acoes: [{ faz: 'tomba' }] }] }, 'o salário subiu', 0);
  assert.strictEqual(cons.cenario, 'quadro'); assert.ok(50 + (cons.elementos[0].x - 50) * 1.25 - 8 + 20 <= 93); assert.strictEqual(cons.elementos[0].acoes[0].faz, 'balanca');
  assert.strictEqual(L.consertar({ cenario: 'dia', elementos: [{ peca: 'airplane', x: 35, tam: 40, quantos: 1, acoes: [{ faz: 'tomba' }] }] }, 'voo cancelado', 0).elementos[0].acoes[0].faz, 'balanca');
  assert.strictEqual(R.grandeza(265, 'mais de duzentos e sessenta e cinco mil trabalhadores'), 'mil'); assert.strictEqual(R.grandeza(43, 'quarenta e três gols'), '');
  // direção sem internet + página pronta (sem cena em branco)
  const boa = { cenario: 'cidade', elementos: [{ id: 'a', peca: 'classical-building', x: 40, tam: 40 }], passagem: 'onda' }, d = await dirigir({ titulo: 'x', cenas: linha.map(x => ({ fala: x.fala, tela: x.tela })) }, { perguntar: async () => ({ cenas: linha.map(() => JSON.parse(JSON.stringify(boa))) }), humores: [], proibir: canal.PROIBIR });
  assert.strictEqual(d.relatorio.reserva.length, 0);
  const prontas = L.preparar(linha, d.receitas); assert.strictEqual(prontas.filter(x => x.novoCap).length, 2); assert.ok(prontas.every(x => !x.receita.mascote && x.legendas.length));
  assert.ok(L.html(prontas, caps).includes('PALCO.deitar()')); assert.strictEqual(L.cenaDaCapa(prontas).receita.elementos.length, 1);
  assert.strictEqual(sinc.encaixar(['um', 'dois.', 'três'], { ini: 0, fim: 2, pausas: [{ a: 1, b: 1.3 }] }).length, 3);
  // a pergunta é do código; os dois lados ficam com o mesmo cenário, sem efeito que assusta, e a balança pende só para quem fala
  assert.strictEqual(prontas.filter(x => x.quadro && x.quadro.tipo === 'pergunta').length, 2);
  const rs = linha.map((x, i) => ({ cenario: 'c' + i, efeitos: [{ tipo: 'perigo' }, { tipo: 'folhas' }], camera: { faz: 'treme' } })); canal.ajustar(rs, linha);
  const de = p => rs.filter((_, i) => linha[i].tipo === 'cena' && CENAS[linha[i].cena].papel === p); assert.deepStrictEqual(de('a').map(r => r.cenario), de('b').map(r => r.cenario));
  assert.ok(de('a').concat(de('b')).every(r => !r.camera && r.efeitos.length === 1)); assert.deepStrictEqual(['fato', 'a', 'b', 'pergunta'].map(p => canal.ficha('cena', CENAS.find(x => x.papel === p), reg).lado), ['meio', 'a', 'b', 'meio']);
  n++; console.log('✅ vídeo longo em tela cheia: capítulos, cenas, regras do canal e página');
}

// 25/12/2026: nada de tela preta no começo/fim nem de tela parada (VARzeiro teve 14 s parados em notícia sem foto)
async function testeTelaViva() {
  const v = require('./visual'), an = require('./animacao'), video = require('./video');
  assert.ok(!/fade/.test(video.filtroImagem()), 'a imagem não escurece no começo nem no fim');
  let nav; try { nav = await v.abrirNavegador(); } catch (e) { console.log('   (sem Chrome aqui: a tela viva é conferida no GitHub)'); return; }
  try {
    let p = null;   // página nova para cada tela, como na filmagem
    const foto = async t => { await p.evaluate(x => window.setT(x), t); return (await p.screenshot({ clip: { x: 0, y: 0, width: 1080, height: 1300 } })).toString('base64'); };
    const cena = (tipo, dados) => ({ tipo, duracao: 12, inicioGlobal: 0, fotos: [], legendas: [{ inicio: 0, fim: 12, palavras: an.palavrasComTempo('uma fala qualquer', 0, 12) }], dados });
    const abre = async html => { if (p) await p.close(); p = await nav.newPage({ viewport: { width: 1080, height: 1920 } }); await p.setContent(html); await p.waitForFunction(() => document.body.dataset.pronto === '1', null, { timeout: 15000 }); };
    const dados = { tela: 'Título de teste', editoria: 'x', indice: 1, total: 3, rotulo: 'sex, 25/12' };
    await abre(v.htmlAnimado(cena('gancho', dados))); await p.evaluate(() => window.setT(0));
    assert.ok(await p.evaluate(() => [...document.querySelectorAll('.w')].every(w => Number(getComputedStyle(w).opacity) === 1)), 'a abertura nasce com o título na tela');
    for (const html of [v.htmlAnimado(cena('cena', dados)), v.htmlAnimado(cena('fechamento', dados))]) { await abre(html); assert.notStrictEqual(await foto(6), await foto(8), 'a tela sem foto continua se mexendo'); }
    await abre(require('./balanca').htmlBalanca(cena('gancho', { formato: 'balanca', papel: 'gancho', tela: 'Isso foi certo?', pergunta_curta: 'Foi certo?', duracaoVideo: 40 }))); await p.evaluate(() => window.setT(0));
    assert.ok(await p.evaluate(() => [...document.querySelectorAll('.bz-perg .bz-w')].every(w => Number(getComputedStyle(w).opacity) === 1)), 'a pergunta da balança nasce na tela');
  } finally { await nav.close(); }
  n++; console.log('✅ vídeo: abertura pronta no quadro 0, sem escurecer e sem tela parada');
}

// 25/12/2026: melhorias que vêm da fábrica (conserto do vídeo, aprender com os números)
function testeMelhorias() {
  const rv = require('./revisor'), cfg0 = Object.assign({}, c.lerConfig(), { revisor: 'sozinho' });
  const pauta = refeitos => ({ id: 'X1', status: 'aprovada', roteiro: { cenas: [{ noticia: 1, fala: 'a', tela: 'b' }] }, noticias: [], revisor_video: { refeitos } });
  const res = refazer => ({ checagem: { problemas: [], avisos: refazer, refazer } });
  assert.strictEqual(rv.decidirVideo(pauta(0), res([]), cfg0).acao, 'aprovar');
  const d = rv.decidirVideo(pauta(0), res(['imagem parada por 9,0 s (a partir de 3,0 s)']), cfg0);
  assert.ok(d.acao === 'refazer' && /conserto não resolveu/.test(d.motivos[0]), 'defeito que ficou refaz o vídeo');
  assert.strictEqual(rv.decidirVideo(pauta(1), res(['imagem parada por 9,0 s (a partir de 3,0 s)']), cfg0).acao, 'aprovar', 'só refaz uma vez: depois publica com aviso');
  assert.strictEqual(typeof c.lerConfig().aprender, 'boolean');
  const texto = fs.readFileSync(path.join(__dirname, 'pautas.js'), 'utf8');
  for (const para of ['tema', 'abertura']) assert.ok(texto.includes("licoesDoRobo(c, '" + para + "'"), 'a IA recebe o que rendeu: ' + para);
  assert.strictEqual(typeof require('fabrica/robos/aprender').licoesDoRobo(c, 'tema', { log: () => {} }), 'string');
  n++; console.log('✅ melhorias: defeito que sobra refaz uma vez, e a IA recebe o que rendeu no canal');
}

// ------------------------------------------------------------------ pergunta do dia a dia (26/12/2026, robo/diaadia.js)
async function testeDiaADia() {
  const d = require('./diaadia'), regras = require('./regras');
  const cfg = { revisor: 'sozinho', dia_a_dia: { ativo: true }, formato: 'balanca', palavras_proibidas: ['vergonha'], validade_horas: 9 };
  const ed = dia => ({ nome: 'dia', publicar_em: '2026-12-' + dia + 'T22:00:00.000Z' });
  const pt = (dia, tipo, status = 'video_aprovado') => ({ tipo, status, edicao: ed(dia), criada_em: ed(dia).publicar_em, pergunta_banco: 'A?' });
  // reveza: depois de notícia vem pergunta, depois de pergunta vem notícia; história e pauta descartada não contam
  assert.strictEqual(d.eDiaDePergunta(cfg, [pt(26)], ed(27)), true);
  assert.strictEqual(d.eDiaDePergunta(cfg, [pt(26), pt(27, 'dia_a_dia'), pt(27, 'historia')], ed(28)), false);
  assert.strictEqual(d.eDiaDePergunta(cfg, [pt(26, 'dia_a_dia'), pt(27, undefined, 'descartada')], ed(28)), false);
  assert.strictEqual(d.eDiaDePergunta(cfg, [pt(26), pt(27, 'dia_a_dia', 'descartada')], ed(27)), false, 'pergunta descartada hoje: vai notícia');
  assert.strictEqual(d.eDiaDePergunta({ dia_a_dia: { ativo: false } }, [pt(26)], ed(27)), false);
  assert.strictEqual(d.escolherPergunta(['A?', 'B?'], [pt(26, 'dia_a_dia')]), 'B?');
  const banco = d.lerPerguntas(); assert.ok(banco.length >= 20 && banco.every(q => q.endsWith('?') && q.length <= 64) && new Set(banco).size === banco.length);
  const boa = { gancho_fala: 'A conta chegou e você só comeu a salada. Racha igual?', gancho_tela: 'Comeu menos, *racha* igual?', pergunta_curta: 'Racha a conta igual?',
    sim_fala: 'Quem diz sim lembra que todo mundo combinou de sair junto. Ficar somando prato por prato estraga o clima da mesa.', sim_tela: 'Somar prato *estraga* o clima',
    nao_fala: 'Quem diz não acha justo pagar só o que pediu. Quem comeu pouco não precisa bancar a sobremesa dos outros.', nao_tela: 'Cada um paga o que *pediu*',
    titulo: 'Comeu menos, racha a conta igual?', descricao: 'A conta chegou. E agora?', hashtags: ['conta', 'amigos', 'restaurante'] };
  const k = d.arrumar(boa); assert.deepStrictEqual(d.validar(k, cfg), []);
  const ruim = x => d.validar(d.arrumar(Object.assign({}, boa, x)), cfg).join(' ');
  assert.ok(/não use número/.test(ruim({ sim_tela: '70% racham a *conta*' }))); assert.ok(/não use número/.test(ruim({ descricao: 'A lei manda pagar.' })));
  assert.ok(/desequilibrados/.test(ruim({ nao_fala: 'Quem diz não acha justo pagar só o que pediu na mesa, sem bancar os outros.' }))); assert.ok(/proibida/.test(ruim({ descricao: 'Que vergonha.' })));
  // barrada pelo código → a IA recebe o motivo e conserta; errou sempre → erro (e o pautas.js segue com a notícia)
  const pedidos = []; const ia = async (c0, sis, ped, esq, t, nome) => { if (/Revisor/.test(nome)) return { problemas: [] }; pedidos.push(ped); return pedidos.length === 1 ? Object.assign({}, boa, { sim_tela: '70% racham' }) : boa; };
  assert.strictEqual((await d.escrever(cfg, 'X?', '', ia)).cenas[0].papel, 'a'); assert.ok(/BARRADA/.test(pedidos[1]));
  await assert.rejects(d.escrever(cfg, 'X?', '', async (c0, s0, p0, e0, t0, nome) => /Revisor/.test(nome) ? { problemas: ['lado fraco'] } : boa), /3 tentativas/);
  // pauta: segue o caminho normal da produção, e não entra no compilado de domingo (só debate com fato checado)
  const p = d.montarPauta(k, 'A?', 'E261227-1', ed(27), cfg, new Date('2026-12-27T19:40:00Z'));
  assert.ok(require('./producao').precisaVideo(p, Date.parse('2026-12-27T20:00:00Z'))); assert.strictEqual(regras.foraDoFormato(p.roteiro, cfg), false);
  assert.deepStrictEqual(require('./producao').montarBlocos(k).map(b => b.voz || ''), ['', 'a', 'b', '']);
  assert.strictEqual(require('./semana').debatesDaSemana([Object.assign({}, p, { status: 'video_aprovado' })], new Date('2026-12-28T12:00:00Z')).length, 0);
  const leg = regras.legendaRede(p, 'instagram'); assert.ok(/SIM: /.test(leg) && /opiniões comuns/.test(leg) && !/2 veículos|Fontes/.test(leg));
  // tela: SIM e NÃO em todas as partes, com o lado de quem fala aceso; a balança das notícias não muda
  const tela = (tipo, papel, fixo) => require('./balanca').htmlBalanca({ tipo, duracao: 3, inicioGlobal: 0, legendas: [], dados: { formato: 'balanca', papel, tela: 'Oi *você*', pergunta_curta: 'A?', sim_nao_fixo: fixo } }, true);
  for (const [t, x] of [['gancho', ''], ['cena', 'a'], ['cena', 'b'], ['fechamento', '']]) { const h = tela(t, x, true); assert.ok(h.includes('class="fixo"') && h.includes('id="fxa"') && h.includes('data-lado="' + x + '"')); }
  assert.ok(/id="fxb" class="on"/.test(tela('cena', 'b', true))); assert.ok(!/<div class="fx"/.test(tela('cena', 'a', false)));
  n++; console.log('✅ pergunta do dia a dia: reveza com a notícia, texto conferido, SIM e NÃO na tela toda');
}

// 22/12/2026: vídeo pronto e aprovado não se perde porque o Telegram caiu
async function testeVideoSemTelegram() {
  testeMelhorias();
  await testeTelaViva();
  await testeLongo();
  await testeDiaADia();
  await testeCenasSemIA();
  await testesTeste19();
  const caiu = async () => { throw new Error('Telegram (sendVideo): sem conexão (fetch failed)'); };
  assert.deepStrictEqual(await c.videoNoTelegram({}, 'v.mp4', true, caiu), {}, 'aprovado pelo editor: o vídeo segue');
  await assert.rejects(c.videoNoTelegram({}, 'v.mp4', false, caiu), /sem conexão/, 'quem aprova é o Igor: sem mensagem não há botão');
  assert.strictEqual((await c.videoNoTelegram({}, 'v.mp4', true, async (m, x, a) => ({ message_id: m === 'sendVideo' && a.video === 'v.mp4' ? 7 : 0 }))).message_id, 7);
  n++; console.log('✅ produção: Telegram fora do ar não joga fora o vídeo aprovado');
}
require('./teste-redator');   // redator final (29/12/2026)
