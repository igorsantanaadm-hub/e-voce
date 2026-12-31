// 🌐 Serviços externos: Gemini (IA) e Tavily (busca). Aqui sim usa internet e as chaves.
const c = require('./comum');
const buscaReserva = require('fabrica/robos/busca')(c);   // Parallel, You.com e Firecrawl (este, só com o segredo)
const r = require('./regras');
const cotas = require('./cotas');   // anota o gasto das cotas grátis em dados/cotas.json (a Central lê)
const contaGemini = () => cotas.apelido('gemini', process.env.GEMINI_API_KEY);
const contaGroq = () => cotas.apelido('groq', process.env.GROQ_API_KEY);

// Contador de uso (aparece no resumo do Telegram, para acompanhar a cota grátis)
const USO = { gemini: 0, tavily: 0, groq: 0 };

// ------------------------------------------------------------------ Gemini
// Pede uma resposta em JSON seguindo o "schema" (formato) informado.
// Se o Google estiver sobrecarregado (503) ou no limite (429), tenta 3 vezes e depois passa para o modelo reserva do config.yml.
// Obs.: a partir do Gemini 3.5 Flash-Lite o Google descontinuou o ajuste de "temperatura"; por isso ele não é mais enviado.
// anexos (opcional): arquivos já enviados com enviarArquivo (ex.: o vídeo para o revisor assistir)
// Se o Gemini falhar de vez (os 2 modelos), a mesma pergunta vai para o Groq (reserva grátis, 01/12/2026).
// Vídeo o Groq não assiste: com anexos não há reserva aqui (o revisor tem a reserva própria, por quadros).
async function gemini(cfg, sistema, pedido, schema, _temperatura, rotulo, anexos = []) {
  try { return await geminiSo(cfg, sistema, pedido, schema, rotulo, anexos); }
  catch (e) {
    if (anexos.length || !groqPronto(cfg)) throw e;
    c.log(rotulo + ': Gemini falhou (' + e.message.slice(0, 160) + '); tentando a reserva Groq');
    try { return await groq(cfg, sistema, pedido, schema, rotulo); }
    catch (e2) { throw new Error(e.message + ' | reserva Groq também falhou: ' + e2.message); }
  }
}

async function geminiSo(cfg, sistema, pedido, schema, rotulo, anexos) {
  const body = {
    systemInstruction: { parts: [{ text: sistema }] },
    contents: [{ role: 'user', parts: anexos.map(a => a.data ? { inline_data: { mime_type: a.mime, data: a.data } }   // imagem pequena vai junto (conferência)
      : { file_data: { mime_type: a.mime, file_uri: a.uri } }).concat([{ text: pedido }]) }],
    generationConfig: { responseMimeType: 'application/json', responseSchema: schema },
  };
  const modelos = [...new Set([cfg.modelo, cfg.modelo_reserva].filter(Boolean))];   // 17/12/2026: reserva igual ao principal não conta 2 vezes
  let ultimo = '';
  for (const modelo of modelos) {
    for (let t = 1; t <= 3; t++) {
      await c.dormir((cfg.pausa_ia_seg || 4) * 1000);   // respeita o limite por minuto da cota grátis
      USO.gemini++;
      let resp;
      try {
        resp = await c.buscar('https://generativelanguage.googleapis.com/v1beta/models/' + modelo + ':generateContent', {
          method: 'POST', headers: { 'content-type': 'application/json', 'x-goog-api-key': c.segredo('GEMINI_API_KEY') },
          body: JSON.stringify(body),
        }, 240000);
      } catch (e) { ultimo = modelo + ': sem conexão ou tempo esgotado (' + e.message + ')'; await c.dormir(20000 * t); continue; }
      if (resp.ok) {
        cotas.contar('gemini', 1, contaGemini());
        const j = await resp.json();
        const cand = (j.candidates || [])[0];
        const texto = cand && cand.content ? (cand.content.parts || []).map(p => p.text || '').join('') : '';
        // 16/12/2026: resposta vazia (RECITATION, SAFETY...) não derruba na hora: tenta o modelo reserva com o mesmo pedido
        if (!texto) { ultimo = 'resposta vazia (' + ((cand && cand.finishReason) || (j.promptFeedback || {}).blockReason || '?') + ') em ' + modelo; break; }
        if (modelo !== cfg.modelo) USO.reserva = (USO.reserva || 0) + 1;
        try { return JSON.parse(texto); } catch (e) {
          const m = texto.match(/\{[\s\S]*\}/); if (m) return JSON.parse(m[0]);
          throw new Error(rotulo + ': a resposta da IA não veio em JSON');
        }
      }
      const erroTodo = await resp.text();
      ultimo = modelo + ': HTTP ' + resp.status + ' ' + erroTodo.slice(0, 300);
      // acabou a cota do DIA: esperar e insistir no mesmo modelo não adianta (perdia ~100 s por pedido); vai direto para a reserva
      if (resp.status === 429 && cotas.ehCotaDiariaGoogle(ultimo)) cotas.esgotou('gemini', contaGemini());   // aviso da Central, como sempre foi
      if (resp.status === 429 && cotas.ehCotaDiariaGoogle(erroTodo)) break;
      if (resp.status === 400 || resp.status === 403) {
        if (/API key|API_KEY|PERMISSION_DENIED/i.test(ultimo)) throw new Error(rotulo + ': ' + ultimo + ' → confira o segredo GEMINI_API_KEY');
        break;   // pedido recusado por este modelo: tenta o reserva
      }
      if (resp.status === 404) { ultimo += ' → o modelo "' + modelo + '" do config.yml não existe mais; troque por um atual'; break; }
      if ([429, 500, 502, 503, 504].includes(resp.status) && t < 3) { c.log(rotulo, modelo, 'tentativa', t, 'falhou (' + resp.status + '), esperando'); await c.dormir(30000 * t); continue; }
      break;
    }
    if (modelos.length > 1 && modelo === cfg.modelo) c.log(rotulo + ': passando para o modelo reserva ' + cfg.modelo_reserva);
  }
  if (/\b(503|429)\b/.test(ultimo)) ultimo += ' → o Google está sobrecarregado agora; o robô tenta de novo sozinho mais tarde';
  throw new Error(rotulo + ': ' + ultimo);
}

// ------------------------------------------------------------------ Groq (reserva grátis, 01/12/2026)
// Conta grátis sem cartão em console.groq.com; segredo GROQ_API_KEY. Modelos no config.yml (groq_modelo, groq_modelo_visao).
// Cota grátis (dez/2026): ~30 pedidos por minuto, 1.000 por dia e 8.000 tokens por minuto em cada modelo.
const groqPronto = cfg => !!(process.env.GROQ_API_KEY && cfg && cfg.groq_modelo);

// O formato (schema) do Gemini usa tipos em maiúsculas ("OBJECT"); o Groq usa o JSON Schema comum ("object"). Puro, testável.
function paraJsonSchema(s) {
  if (!s || typeof s !== 'object') return s;
  const o = {};
  if (s.type) o.type = String(s.type).toLowerCase();
  if (s.enum) o.enum = s.enum;
  if (s.properties) {
    o.properties = {};
    for (const [k, v] of Object.entries(s.properties)) o.properties[k] = paraJsonSchema(v);
    o.required = s.required || Object.keys(s.properties);
  }
  if (s.items) o.items = paraJsonSchema(s.items);
  return o;
}

// Tipo da imagem pelos primeiros bytes (a foto de banco pode vir em PNG ou WebP mesmo com nome .jpg). Puro, testável.
function mimeDaImagem(buf) {
  const b = Buffer.from(buf || []);
  if (b.length > 11 && b.toString('ascii', 0, 4) === 'RIFF' && b.toString('ascii', 8, 12) === 'WEBP') return 'image/webp';
  if (b.length > 3 && b[0] === 0x89 && b.toString('ascii', 1, 4) === 'PNG') return 'image/png';
  if (b.length > 2 && b.toString('ascii', 0, 3) === 'GIF') return 'image/gif';
  return 'image/jpeg';
}

// imagens (opcional): caminhos de arquivos JPG; aí usa o modelo que enxerga (groq_modelo_visao, no máximo 3 imagens)
async function groq(cfg, sistema, pedido, schema, rotulo, imagens = []) {
  const fs = require('fs');
  const visao = imagens.length > 0;
  const modelo = visao ? cfg.groq_modelo_visao : cfg.groq_modelo;
  if (!modelo) throw new Error(rotulo + ': falta ' + (visao ? 'groq_modelo_visao' : 'groq_modelo') + ' no config.yml');
  const conteudo = visao
    ? [{ type: 'text', text: pedido }].concat(imagens.slice(0, 3).map(a => ({ type: 'image_url',
      image_url: { url: 'data:image/jpeg;base64,' + fs.readFileSync(a).toString('base64') } })))
    : pedido;
  const body = {
    model: modelo,
    messages: [
      { role: 'system', content: sistema + '\n\nResponda SOMENTE com um objeto JSON neste formato (JSON Schema):\n' + JSON.stringify(paraJsonSchema(schema)) },
      { role: 'user', content: conteudo },
    ],
    // com imagem, o modelo de visão só garante "JSON válido"; sem imagem, o gpt-oss segue o formato
    response_format: visao ? { type: 'json_object' } : { type: 'json_schema', json_schema: { name: 'resposta', schema: paraJsonSchema(schema) } },
  };
  if (/gpt-oss/.test(modelo)) body.reasoning_effort = cfg.groq_raciocinio || 'medium';
  let ultimo = '';
  for (let t = 1; t <= 3; t++) {
    USO.groq = (USO.groq || 0) + 1;
    let resp;
    try {
      resp = await c.buscar('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + c.segredo('GROQ_API_KEY') },
        body: JSON.stringify(body),
      }, 180000);
    } catch (e) { ultimo = 'sem conexão ou tempo esgotado (' + e.message + ')'; await c.dormir(15000 * t); continue; }
    if (resp.ok) {
      cotas.contar('groq', 1, contaGroq());
      const j = await resp.json();
      const texto = (((j.choices || [])[0] || {}).message || {}).content || '';
      if (!texto) throw new Error(rotulo + ' (Groq): resposta vazia');
      try { return JSON.parse(texto); } catch (e) {
        const m = texto.match(/\{[\s\S]*\}/); if (m) return JSON.parse(m[0]);
        throw new Error(rotulo + ' (Groq): a resposta não veio em JSON');
      }
    }
    ultimo = 'HTTP ' + resp.status + ' ' + (await resp.text()).slice(0, 300);
    if (resp.status === 429 && cotas.ehCotaDiariaGroq(ultimo)) cotas.esgotou('groq', contaGroq());   // acabou a cota do dia
    if (resp.status === 401) throw new Error(rotulo + ' (Groq): ' + ultimo + ' → confira o segredo GROQ_API_KEY');
    if (resp.status === 404) throw new Error(rotulo + ' (Groq): ' + ultimo + ' → o modelo "' + modelo + '" do config.yml não existe mais; troque por um atual');
    if (resp.status === 413) throw new Error(rotulo + ' (Groq): pedido grande demais para a cota grátis (' + ultimo + ')');
    // 429 = limite por minuto: espera o tempo que o Groq pede (no máximo 65 s) e tenta de novo
    if ([429, 500, 502, 503].includes(resp.status) && t < 3) {
      const espera = Math.min(65, Number(resp.headers.get('retry-after')) || 20 * t);
      c.log(rotulo + ' (Groq) tentativa ' + t + ' falhou (' + resp.status + '), esperando ' + espera + ' s');
      await c.dormir(espera * 1000);
      continue;
    }
    break;
  }
  throw new Error(rotulo + ' (Groq): ' + ultimo);
}

// ------------------------------------------------------------------ Gemini: enviar arquivo (vídeo)
// API de arquivos do Google (grátis, mesma chave): o arquivo fica lá no máximo 48 h; o robô apaga logo depois de usar.
const BASE_GEMINI = 'https://generativelanguage.googleapis.com';
async function enviarArquivo(arquivo, mime, nome) {
  const fs = require('fs');
  const dados = fs.readFileSync(arquivo);
  const chave = c.segredo('GEMINI_API_KEY');
  // 1. avisa o tamanho e recebe o endereço de envio
  const ini = await c.buscar(BASE_GEMINI + '/upload/v1beta/files', { method: 'POST', headers: { 'x-goog-api-key': chave,
    'X-Goog-Upload-Protocol': 'resumable', 'X-Goog-Upload-Command': 'start', 'X-Goog-Upload-Header-Content-Length': String(dados.length),
    'X-Goog-Upload-Header-Content-Type': mime, 'content-type': 'application/json' }, body: JSON.stringify({ file: { display_name: nome } }) }, 60000);
  const destino = ini.headers.get('x-goog-upload-url');
  if (!ini.ok || !destino) throw new Error('envio do arquivo ao Gemini: HTTP ' + ini.status + ' ' + (await ini.text()).slice(0, 200));
  // 2. manda o arquivo inteiro
  const env = await c.buscar(destino, { method: 'POST', headers: { 'X-Goog-Upload-Offset': '0', 'X-Goog-Upload-Command': 'upload, finalize' }, body: dados }, 240000);
  if (!env.ok) throw new Error('envio do arquivo ao Gemini: HTTP ' + env.status + ' ' + (await env.text()).slice(0, 200));
  let f = (await env.json()).file;
  // 3. o Google precisa "processar" o vídeo antes de a IA poder assistir (uns segundos a 1 minuto)
  for (let t = 0; f && f.state === 'PROCESSING' && t < 40; t++) {
    await c.dormir(5000);
    const r = await c.buscar(BASE_GEMINI + '/v1beta/' + f.name, { headers: { 'x-goog-api-key': chave } }, 30000);
    if (r.ok) f = await r.json();
  }
  if (!f || f.state !== 'ACTIVE') throw new Error('o Gemini não terminou de processar o vídeo (' + (f ? f.state : 'sem resposta') + ')');
  return { uri: f.uri, mime: f.mimeType || mime, name: f.name };
}
async function apagarArquivo(a) {
  try { await c.buscar(BASE_GEMINI + '/v1beta/' + a.name, { method: 'DELETE', headers: { 'x-goog-api-key': c.segredo('GEMINI_API_KEY') } }, 30000); }
  catch (e) { c.log('não apaguei o arquivo do Gemini (some sozinho em 48 h): ' + e.message); }
}

// ------------------------------------------------------------------ Tavily
// Busca de NOTÍCIA: só os últimos dias (config dias_busca), só matéria em português, sem redes sociais.
// Busca básica = 1 crédito (cota grátis: 1.000 por mês, somando todos os robôs que usam a mesma chave).
// dominios (opcional): procura só nesses sites (ex.: a lista de veículos reconhecidos)
async function pesquisar(consulta, cfg = {}, dominios) {
  const q = String(consulta || '').slice(0, 380);
  if (!q.trim()) return [];
  // 31/12/2026: a Tavily falhou (cota, fora do ar)? Entram as buscas grátis da fábrica, no mesmo formato.
  const j = await buscaReserva.comReserva({ consulta: q, dias: cfg.topico_busca === 'general' ? 0 : cfg.dias_busca || 2, dominios }, async () => {
    USO.tavily += 1;
    const resp = await c.buscar('https://api.tavily.com/search', {
      method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + c.segredo('TAVILY_API_KEY') },
      // cfg.topico_busca = 'general' (05/12/2026, fato real das histórias): busca na web toda, sem janela de datas
      body: JSON.stringify({ query: q, topic: cfg.topico_busca || 'news',
        // 02/12/2026: janela por start_date (AAAA-MM-DD), como no Jararaca v12.4: o 'days' saiu da documentação da Tavily
        ...(cfg.topico_busca === 'general' ? {} : { start_date: new Date(Date.now() - (cfg.dias_busca || 2) * 86400000).toISOString().slice(0, 10) }),
        search_depth: 'basic', max_results: 8,
        include_answer: false, include_raw_content: true, ...(dominios && dominios.length ? { include_domains: dominios } : {}) }),
    }, 90000);
    cotas.contar('tavily', 1, cotas.apelido('tavily', process.env.TAVILY_API_KEY));
    if (!resp.ok) {
      const txt = (await resp.text()).slice(0, 200);
      if (resp.status === 432) cotas.esgotou('tavily', cotas.apelido('tavily', process.env.TAVILY_API_KEY));   // 432 = acabou o plano do mês
      throw new Error('Tavily: HTTP ' + resp.status + ' ' + txt + (resp.status === 401 ? ' → confira o segredo TAVILY_API_KEY' : '') +
        (resp.status === 432 || resp.status === 429 ? ' → acabou a cota do mês da Tavily' : ''));
    }
    return resp.json();
  });
  return (j.results || []).filter(x => x && x.url && !r.naoConta(r.host(x.url), cfg.fontes_ignoradas || []))
    .filter(x => r.ehOficial(r.host(x.url)) || r.emPortugues((x.title || '') + ' ' + (x.content || '')))
    .map(x => ({
      titulo: x.title || '', url: x.url, dominio: r.host(x.url), data: x.published_date || '',
      trecho: r.limpa(x.content).slice(0, 900), completo: r.limpa(x.raw_content).slice(0, cfg.texto_max || 5000),   // texto_max: a lei inteira (historias.js → checarLei)
    }));
}

// ------------------------------------------------------------------ RSS
// Baixa um feed e devolve os itens (a leitura do XML é código puro, em regras.js)
// Acentos: o UOL manda o feed em ISO-8859-1; lido como UTF-8, "à" virava símbolo estranho (21/12/2026)
async function textoDoFeed(resp) {
  const tipo = String((resp.headers && resp.headers.get && resp.headers.get('content-type')) || '');
  return /iso-8859-1|windows-1252/i.test(tipo) ? new TextDecoder('windows-1252').decode(await resp.arrayBuffer()) : resp.text();
}
async function lerFeed(fonte) {
  const url = fonte.url || 'https://news.google.com/rss/search?q=' + encodeURIComponent(fonte.busca + ' when:1d') + '&hl=pt-BR&gl=BR&ceid=BR:pt-419';
  // o Google News devolve 429 (muitos pedidos) quando vários feeds chegam juntos: espera e tenta de novo
  for (let t = 1; ; t++) {
    const resp = await c.buscar(url, { headers: { 'user-agent': 'Mozilla/5.0 (compatible; robo-evoce/1.0)' } }, 30000);
    const xml = await textoDoFeed(resp);
    if (resp.status === 429 && t < 3) { await c.dormir(5000 * t); continue; }
    if (!resp.ok || xml.indexOf('<item') === -1) throw new Error('HTTP ' + resp.status);
    return r.lerRss(xml, fonte.nome);
  }
}

// ------------------------------------------------------------------ Google News (grátis, sem chave)
// Manchetes do mesmo fato em vários veículos, cada uma com o site do veículo. Entram na checagem como
// "só manchete": confirmam o fato central quando a manchete diz isso, mas não sustentam detalhe.
// Motivo (26/11/2026): a busca da Tavily no modo notícias voltou quase vazia e todas as notícias eram barradas.
async function buscarManchetes(consulta) {
  const q = String(consulta || '').replace(/[“”"']/g, ' ').slice(0, 200);
  if (!q.trim()) return [];
  const url = 'https://news.google.com/rss/search?q=' + encodeURIComponent(q + ' when:2d') + '&hl=pt-BR&gl=BR&ceid=BR:pt-419';
  const itens = await lerFeed({ nome: 'Google News (busca)', url })
    .catch(e => { c.log('  Google News falhou: ' + e.message); return []; });
  return itens.filter(i => i.dominioVeiculo && !r.naoConta(i.dominioVeiculo)).map(i => ({
    titulo: i.titulo, url: i.link, dominio: i.dominioVeiculo, data: new Date(i.data).toISOString().slice(0, 10),
    trecho: i.titulo, completo: '', manchete: true,
  }));
}

module.exports = { USO, gemini, groq, groqPronto, mimeDaImagem, paraJsonSchema, enviarArquivo, apagarArquivo, pesquisar, lerFeed, textoDoFeed, buscarManchetes };
