# CLAUDE.md — Robô E Você?

## O que é este repositório
Robô que produz **1 vídeo de debate por dia** (publica 19h) para o canal **E Você?** — bio: "Os temas que dividem o Brasil,
com dados e fontes. Aqui o debate é seu: discorde à vontade." Vídeo vertical de 30 a 50 s sobre UM tema do noticiário.
**Formato balança (08/12/2026, `config.yml → formato`, `robo/balanca.js`)**: a pergunta abre o vídeo com SIM e NÃO e fica fixa
no topo; o fato em marcos com data; quem defende (azul, uma voz) e quem critica (laranja, outra voz), cada um com argumento e
1 dado com fonte; a balança pende para quem fala e volta ao meio; fim pedindo "Comenta sim ou não". Sem foto. Só sai com os
DOIS lados registrados na checagem (`lado_a`/`lado_b`); faltou um, o robô procura e, se não achar, troca de tema.
(`formato: classico` volta ao antigo: partes sobre imagens de IA, pergunta no fim.)
Criado em 02/12/2026 a partir do motor do **Giro 60** (mesmo código; `cenas_por_noticia: 4` faz um tema virar várias partes).
Publica no Instagram e no Facebook (API da Meta) e no YouTube e no TikTok (Buffer). Quem aprova é o **editor**
(agente revisor, `robo/revisor.js`); o Igor só recebe os avisos no Telegram.

O **motor** (Telegram, cliques, Cloudflare, produção, voz, Meta, Buffer, editor automático) veio do Giro 60, que juntou o
do **Sabia Não?** com a coleta e checagem do **Jararaca**. O que vale para todos leva **[motor]** no diário.

**Histórias desenhadas (05/12/2026):** 2º vídeo do dia (12h), uma história INVENTADA do cotidiano em rodízio entre 5 templates
(`quem_esta_errado`, `e_se_fosse_voce`, `na_minha_cidade`, `sou_obrigado`, `teste_da_regra`). O `sou_obrigado` (15/12/2026) traz uma LEI real no
campo `lei`, checada em fonte oficial antes de aprovar (sem lei confirmada, não sai). A IA escreve com o catálogo `historias/catalogo.json`, o código e o
editor conferem (`robo/historias.js`), e a produção desenha em Python (`historias/render.py`: Pillow). Pauta com
`tipo: "historia"`; legenda própria com aviso de ficção.
Voz (09/12/2026, aprovada pelo Igor): Gemini TTS, 1 pedido por voz (`gravarVozes`). Fila para não deixar de publicar:
3.8 Flash → 3.8 Flash-Lite → 2.5 Flash → espera 10 min e tenta de novo → modelo do debate → Kokoro (reprovado pelo Igor,
só último recurso). O Edge saiu (termos sem uso comercial claro). A legenda marca a palavra falada (caixinha amarela); os
tempos saem das pausas do áudio (`motor.tempos_alinhados`). Teste sem publicar: `historia_teste.yml` (manda no Telegram). Liga/desliga em `config.yml → historias`. A linha editorial do debate
vale aqui no que couber: nada de pessoa/marca real, preconceito, crime ou política; fato do mundo real só no `fato_real`, checado.

**Pergunta do dia a dia (26/12/2026):** dia sim, dia não, o vídeo das 19h troca a notícia por uma pergunta do cotidiano
(`perguntas_dia.yml`), com SIM e NÃO na tela o vídeo todo (`robo/diaadia.js`, pauta `tipo: "dia_a_dia"`, `config.yml → dia_a_dia`).
Sem fonte porque não tem fato: o código barra número, lei e pesquisa. Falhou, sai notícia. Não entra nos debates da semana.
**Teste das 19h (01 a 14/01/2027):** nesses dias o vídeo das 19h é uma HISTÓRIA, no lugar do debate e da pergunta (`robo/teste19.js`, chamado pelo
`pautas.js` na mesma largada; `config.yml → historias.teste_19h`, `ativo: false` desliga). Vale a data em que o vídeo SAI. Falhou: reserva que não repete
tema/template da das 12h → sem reserva, debate de notícia. Pauta marcada com `teste_19h: true` (métricas: `teste: "historia_19h"`). A comparação sai sozinha
no Telegram ~3 dias depois do fim. Depois da data, tudo volta ao normal sozinho; aí este bloco e o `teste19.js` podem sair.
**Estilos das histórias (26/12/2026):** rodízio em `config.yml → historias.estilos`: `normal` (2D), `plastico`, `massinha`, `cenario3d`. Os 3D: `historias/cena3d.js`
(desenho, Three.js) filmado por `historias/filmar3d.js`; `render.py` decide elenco e plano e põe legenda por cima; falhou, sai em 2D. Cenário novo = catálogo + `desenho.py` + `cena3d.js`.
**Teste da regra (31/12/2026, a balança-juíza):** template `teste_da_regra`, com roteiro e desenho próprios: `robo/juiza.js` (formato da IA, conferência, tempos, som, filmagem) e
`historias/juiza3d.js` (desenho). A IA só escolhe objeto e ação das listas `OBJETOS` e `ACOES`; a lei E cada veredito são conferidos na fonte (`checarLei`). Falhou a filmagem: sai em 2D e
avisa no Telegram. Objeto ou ação nova = nome em `juiza.js` + função em `juiza3d.js`. Teste sem publicar: `historia_teste.yml` com `balanca`.
**Bonecos das histórias (26/12/2026):** `historias/bonecos.py` (corpo, braços, gestos); `historias.bonecos: antigo` volta aos de antes.

**Debates da semana (16/12/2026, vídeo longo):** todo domingo às 12h27, um vídeo LONGO e DEITADO (16:9, 4 a 9 min) para o
YouTube com os debates que foram ao ar na semana; histórias (ficção) não entram (`robo/semana.js`, `robo/horizontal.js`,
`semana.yml`). Sobe direto pela API do YouTube (`robo/youtube_envio.js`; o Buffer só publica Shorts).

Documentos: `docs/youtube-automatico.md` (envio do vídeo longo), `docs/configurar.md` (contas e segredos), `docs/meta.md` (Meta e Cloudflare), `docs/custos.md` (cotas).

## Quem é o dono
Igor: pouca experiência com programação, constrói com IA. Portanto:
- Explique em português simples o que vai fazer **antes** de fazer, e o que ele precisa clicar, passo a passo.
- Código simples, com comentários em português. Prefira 1 arquivo claro a 5 abstrações.
- Antes de adicionar **qualquer serviço, conta ou dependência nova**, pergunte e diga se tem custo ou limite grátis.

## Regras que não se quebram
1. **Custo zero.** Nada que exija cartão de crédito. Cotas em `docs/custos.md` (várias são somadas com os outros robôs).
2. **Sem risco para as contas e grátis** (revisto em 28/11/2026). Publicar só pelas APIs oficiais (Meta, Buffer). Ler dado público
   (RSS, Google News, página de matéria) pode, mesmo sem API. Nunca robô que imita gente para postar, seguir ou curtir.
3. **IA da operação: qualquer uma, desde que grátis** (revisto em 28/11/2026). Hoje: Gemini (texto e voz), Cloudflare (imagem)
   e **Groq de reserva** (01/12/2026): se o Gemini falhar de vez, a mesma pergunta vai para o Groq (`servicos.js → groq`).
4. **Segredos só no GitHub Secrets.** Nunca em arquivo, log ou commit. Nunca imprima variáveis de ambiente.
5. **Testes rodam sem chaves nem internet** (`npm test`). Todo workflow roda os testes antes; se falhar, o robô não roda.
6. **Aprovação pelo agente revisor** (revisto em 30/11/2026; antes: "nada sem aprovação humana"). O `robo/revisor.js` aprova pauta
   e vídeo (ele ASSISTE o vídeo pelo Gemini; reserva: Groq olha quadros) e agenda no horário da edição; quem decide é o código
   (`decidirPauta`/`decidirVideo`), a IA só aponta problemas. Revisto em 01/12/2026: em `revisor: sozinho` **nunca espera o Igor**.
   **Na dúvida, fica de fora**: notícia com problema de conteúdo que a correção não resolve é cortada; imagem que não
   combina sai (fundo da editoria). **O giro tem que sair**: faltando notícia, o robô volta a procurar (rodadas extras,
   repescagens, novo giro se o editor descartar); a checagem nunca afrouxa. Freio de emergência: `revisor: desligado`.
7. **Notícia estraga.** Cada giro tem `vence_em` (config `validade_horas`); depois disso o robô não produz nem publica.

## Redator final (29/12/2026)
`robo/redator.js` (igual nos 5 canais, testes em `robo/teste-redator.js`): última leitura do texto antes da voz ou da arte. Limpeza pelo código + 1 pedido
à IA, que devolve só trechos. O código recusa troca de número, nome, negação ou ressalva; o que contradiz os fatos volta para o editor (`revisor.js`).
Mudou aqui? Leve o mesmo arquivo para os outros canais (`[motor]`). Desliga em `config.yml` → `redator_final`.

## Linha editorial (checada por código, não só por prompt)
- **O canal NUNCA toma lado** (02/12/2026). Mostra o fato, o melhor argumento e o dado de CADA lado (tempo parecido,
  sempre atribuído: "segundo a Câmara", "dizem os críticos") e devolve a pergunta ao público. Sem opinião, ironia,
  deboche, rótulo político ou adjetivo de valor (lista em `palavras_proibidas`).
- Tema bom: fato concreto e recente que divide opiniões e mexe com muita gente (gastos de políticos, impostos, trabalho,
  aposentadoria, segurança, educação…). **Fora**: tema que ataca grupo por religião, raça, origem, gênero ou orientação
  sexual; crime individual; tragédia; briga pessoal entre políticos.
- A pergunta é sobre a MEDIDA ou o TEMA, nunca sobre um político ou partido, e não induz a resposta.
- Abertura (balança): o fato + a pergunta + "escolhe um lado", até 18 palavras. Os dois lados com fala de tamanho parecido
  (até 25% de diferença, conferido por código). O fim pede "Comenta sim ou não".
- **Nunca imputar crime sem condenação**: "investigado", "suspeito", "acusado de".
- O tema: fato central confirmado por **2 veículos independentes** ou **1 fonte oficial** (.gov.br, .leg.br, .jus.br…);
  os lados só com o que as matérias registram (`checagem.lados`). Agência republicada conta como 1 veículo.
- Imagens neutras: nunca rosto de político ou pessoa real gerado por IA, nunca bandeira, cor ou símbolo de partido.
  Imagem de IA aparece como "Imagem ilustrativa" (31/12/2026, pedido do Igor), com o rótulo de IA ligado no TikTok e no YouTube.
- Legenda da narração palavra por palavra e telas animadas. Números por extenso na fala, em algarismos na tela.
- Legenda da rede sempre com os veículos e o aviso de IA (montada por código em `legendaRede`).

## Arquitetura
- **GitHub Actions** faz tudo: `pautas.yml` (16h37 + repescagens 17h17 e 17h47), `cliques.yml`, `producao.yml`, `rotina.yml`,
  `recepcao.yml`, `encomenda.yml` (pauta sob encomenda: `/pauta <tema>`, mesmo caminho e mesmo editor), e os testes manuais (`teste.yml`, `meta.yml`, `buffer.yml`, `amostra_voz.yml`).
- **Telegram** é a interface; a **recepção na Cloudflare** (`cloudflare/`) acorda o robô na hora do clique e do agendamento.
- **Estado em arquivos no repo**, gravados pelo workflow: `pautas/<id>.json` (um giro), `dados/temas.jsonl`
  (cada manchete usada ou barrada, e por quê), `dados/noticias.jsonl` (o que foi ao ar, com fontes), `dados/videos.jsonl`.
- **MP4 nunca no repo**: artefato do Actions (7 dias) + cópia no Telegram.
- Node 22, `js-yaml` e `playwright-core` (Chrome do servidor). FFmpeg e Kokoro só na produção.

## Fluxo de um giro
`pautas.js`: RSS (rodízio entre feeds) → filtro de não-notícia e assunto repetido → triagem pela IA (nota, assunto,
editoria) → checagem uma a uma (Tavily + Gemini + `aplicarRegras`) até juntar 2 temas → roteiro (a IA escolhe 1 tema, em até 4 partes) → travas + revisão → agente revisor (corrige até 2×, aprova sozinho) → produção → revisor assiste o vídeo → agenda 19h.
Com `revisor: desligado`, os botões do Telegram (`cliques.js`) voltam a esperar o Igor.

## Fluxo dos debates da semana (`robo/semana.js`)
Debates (não história) com status `video_aprovado`, formato balança, criados nos últimos 7 dias e já publicados → sem repetir
tema (fica o mais novo) → a IA escreve, para cada debate, a fala mais longa do fato e de cada lado, o título do capítulo e a
pergunta (as TELAS são as do dia, já conferidas; nada de pesquisa nova) → cada debate vira 1 capítulo de 4 partes (fato, quem
defende, quem critica, pergunta "E você? ... Comenta: debate N, sim ou não") → travas + equilíbrio dos lados de CADA debate +
revisão (a mesma do dia); problema grave → reescreve 1 vez → o debate que sobrar com problema é cortado inteiro (mínimo 3) →
`producao.produzir` faz as partes em pé (formato balança, pergunta fixa do próprio debate) → `horizontal.js` põe a parte à
esquerda e o painel de capítulos (um por debate) à direita (1920×1080) e faz a capa → YouTube (público, marcado como IA,
categoria 25, trava de canal "e voce") só se tudo estiver limpo e os segredos existirem; senão, Telegram + artefato.
Menos de 3 debates na semana: avisa no Telegram e não faz. Registro em `semana/S<AAMMDD>.json`.

**Tela cheia (25/12/2026, em teste, `semana.montagem: palco`):** `robo/longo/longo.js` desenha o vídeo longo já deitado, com cenas criadas pela IA. `canal.js` guarda cores,
regras e o cartão deste canal; `longo.js` é igual nos 3 robôs; `palco-kit`, `palco-receita` e `diretor` são cópias da fábrica (mude lá e copie).

## Peças da fábrica (fase 1, 25/12/2026)
`robo/{cotas,aviso,youtube,fabrica,estilos}.js` são só ligações: o código mora em `github.com/igorsantanaadm-hub/fabrica`, pasta `robos/`
(com `encena/` e `papel3d/`), e o `npm ci` baixa a versão presa ao commit do `package.json`. Para mudar uma peça, leia o `robos/README.md` de lá.

## Convenções
- Fuso `America/Sao_Paulo`. Cron em UTC e **fora da hora cheia**.
- IDs: `E<AAMMDD>-<n>` (ex.: `E261203-1`).
- Edições e horários em `config.yml → edicoes`; se mudar, mude também o cron do `pautas.yml`.
- Erros: avisar no Telegram com o nome do passo. Nunca falhar em silêncio.
- **Quem guarda é o código, não a IA.**

## Diário de bordo (obrigatório)
Ao terminar cada tarefa: acrescente em `docs/diario.md` data, o que foi feito, decisões e problemas (máximo 5 linhas).
Mensagens de commit em português, explicando o porquê. Serviço novo → anotar em `docs/custos.md`.
