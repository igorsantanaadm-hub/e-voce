# Diário de bordo — E Você?

## 02/12/2026 — nasce o robô
- Criado a partir do motor do Giro 60 (pedido do Igor): 1 debate por dia às 19h, editor automático, repo público.
- Formato: 1 tema em até 4 partes (fato, quem defende, quem critica, "E você?"); `cenas_por_noticia` novo em `arrumarRoteiro`.
- Neutralidade: os dois lados com dado e atribuição; fora tema que ataca grupo; pergunta sobre a medida, não sobre político.
- Tavily com `start_date` (o `days` parou de filtrar em 02/12). Testes do motor usam o formato de giro; o formato real tem teste próprio.

## 02/12/2026 — aviso de IA e tela final
- Pedido do Igor: "Vídeo narrado por IA" sai da legenda do TikTok e do YouTube (o Buffer já liga a marcação de IA da rede).
  Fica no Instagram e no Facebook, porque a API da Meta não tem essa marcação. Ficou a frase da checagem em todas.
- Tela final e tela sem imagem ainda mostravam o texto/"60" do Giro 60; agora com a frase e o símbolo do canal.

## 02/12/2026 — [motor] largada pela Cloudflare
- O horário automático do GitHub atrasava as pautas (Giro 60: 5h37 virou 7h58). Agora a recepção (Worker) tem uma
  "largada": no horário de config.yml → largadas, chama a "Pautas da edição" na hora (repository_dispatch "largada").
- O cron do pautas.yml fica de reserva; se o giro da edição já existe, a rodada só confere e para. Lógica em
  cloudflare/largada.mjs (testada); a instalação grava os horários no wrangler.toml. Precisa rodar "Instalar a recepção".

## 03/12/2026 — pauta sob encomenda (/pauta)
- `/pauta <tema>` (ou "Run workflow" do `encomenda.yml`): o tema passa pela mesma triagem, checagem, roteiro e editor automático; não passou → motivo no Telegram.
- Decisão: 1 debate por edição; a encomenda SOMA (não troca o debate de hoje): ocupa a 1ª edição sem giro a partir de amanhã (`edicaoLivre(..., desdeAmanha)`) e a rodada normal dela não roda. Grupo de concorrência próprio; só grava `pautas/` (dados/ via `dados_pendentes`, gravados pelo cliques.js).
- [motor] `horarioDaEdicao`: horário já ocupado → próximo livre (nunca 2 vídeos juntos). `separarNoticias` não repete mais o tema das 4 partes.
- pautas.js: montagem, revisor e aprovação separados em funções (`montarGiro`, `passarNoRevisor`, `aprovarPeloRevisor`) usadas pelos dois.

## 03/12/2026 — Buffer: chave própria e aviso de "nada publicado"
- O Teste do Buffer falhou: faltava o segredo `BUFFER_API_KEY`. O Igor tem mais de uma conta no Buffer, então a doc não diz
  mais "mesma chave": a chave é a da conta onde estão o YouTube (@canalevocebr) e o TikTok do E Você? (criados hoje).
- Corrigido o comentário de `buffer_manual` no config.yml: com `buffer_auto` vazio e `buffer_manual: []`, YouTube e TikTok
  não recebem nada (o comentário dizia que iam no automático). Só doc e comentário; nenhum código mudou.

## 04/12/2026 — [motor] filmagem animada caía sempre (e o plano B não rodava)
- Sintoma: toda "Produzir vídeo" falhava com "FFmpeg (filmagem): Output file does not contain any stream" (ex.: e-voce 47316566232, varzeiro 47317003069).
- Causa 1: na página da cena animada (visual.js → SCRIPT_ANIM), o trecho do vídeo de fundo usava `$('video.fx').map`; `$` pega UM elemento
  (ou nada), só `$$` pega a lista. Dava erro em TODA cena, com ou sem vídeo, a página nunca ficava "pronta" e o Chrome desistia em 20 s,
  antes do 1º quadro. Por isso o FFmpeg reclamava de vídeo vazio. Corrigido para `$$`. O Sabia Não não tem esse trecho (grava os quadros em arquivo).
- Causa 2: em `filmar`, a queixa do FFmpeg ficava solta (promessa rejeitada sem ninguém esperando) e o Node encerrava o robô inteiro,
  mesmo com a produção já indo para as telas paradas. Agora o erro de verdade volta para a produção, o FFmpeg é encerrado e o plano B roda.
- Testes novos: a página animada não usa `$(...).map`; `filmar` com cena que não fica pronta ou sem Chrome devolve o erro sem derrubar o processo.

## 04/12/2026 — [motor] conferência das imagens de IA
- Veio do Sabia Não (lá saiu cabra de duas cabeças e um cavalo num vídeo de cabras: prompt sem o nome do bicho e dois bichos colados, que o FLUX-schnell funde).
- Agora cada imagem de IA é conferida logo depois de gerada (imagens.gerarConferida): o Gemini olha a imagem (reserva: Groq que enxerga) e reprova sujeito errado, bicho a mais, anatomia errada, rosto reconhecível e letras/logos. Refaz até tentativas_imagem (3); não passou, a cena usa a foto de banco, como já fazia.
- Roteiro: imagem_ia com UM sujeito pelo nome exato e sem bichos/pessoas parecidos encostados. Estilo pede anatomia normal. servicos.gemini aceita imagem junto (inline_data).
- config.yml: conferir_imagens, tentativas_imagem. Grátis (cota do Gemini; ~1 pedido a mais por imagem). Testes novos de conferência.
- 04/12/2026: métricas completas (pedido do Igor, para a aba Métricas da Central). Novo robo/seguidores.js: 1 vez por dia grava em dados/seguidores.jsonl os seguidores do Instagram e do Facebook (Meta) e os inscritos do YouTube (YouTube Data API, chave grátis YOUTUBE_API_KEY; sem ela só pula — passo a passo em docs/youtube.md). Roda no fim do coletor das 22h17.
- O Buffer não informa seguidores (nenhum campo na API) e não há fonte grátis simples para o TikTok: TikTok fica sem seguidores por enquanto.
- Buffer: post sem "metricsUpdatedAt" agora vira "o Buffer ainda não recebeu os números" em vez de 0 em tudo (os zeros do TikTok eram isso: as contas do TikTok ainda não têm posts).

## 05/12/2026 — [motor] métricas completas, parte 2 (pedido da Central)
- Facebook: além dos plays, pede `post_video_likes_by_reaction_type` e `post_video_social_actions` (só `read_insights`, que o token já tem) e grava curtidas, comentários e compartilhamentos com os nomes que a Central entende.
- YouTube: novo `robo/youtube.js`. Quando o Buffer falha (ex.: VARzeiro "Post not found"), pergunta direto à YouTube Data API (mesma chave grátis dos inscritos, 3 unidades por rodada) e acha o vídeo pelo horário de publicação (até 3 h). Linha marcada com `fonte: "youtube"`.
- `seguidores.js` passou a exportar `idCanalYoutube` (mesma lógica de antes). Testes novos sem internet.
- Ficam de fora: seguidores do TikTok (API oficial exige aprovação do app) e do X (API agora é paga por uso).

## 05/12/2026 — histórias desenhadas (2º vídeo do dia, 12h)
- Pedido do Igor: pôr no fluxo os 3 templates testados à parte (quem está errado?, e se fosse você?, na minha cidade), variando. Decisões dele: 2º vídeo por dia (o debate das 19h continua) e a IA escreve sozinha, com o mesmo editor automático.
- Novo robo/historias.js + historias.yml (9h37): template em rodízio → Gemini escreve com o catálogo (historias/catalogo.json: 11 personagens, 9 cenários) → código confere (catálogo, tamanho, voto, palavras proibidas) → editor lê → fato real só com fonte oficial/reconhecida (Tavily, na dúvida sai) → pauta aprovada → produção.
- Produção: pauta tipo "historia" desenha com historias/render.py (Python: Pillow + voz do Edge, boca mexendo com a voz, câmera, selo "HISTÓRIA FICTÍCIA"). Editor assiste; com problema não refaz (sairia igual): vai para o Telegram com botões. Legenda das redes própria (aviso de ficção), YouTube na categoria 24.
- Serviço novo: voz do Edge (edge-tts), grátis e sem chave (docs/custos.md). Para desligar: config.yml → historias: ativo: false.

## 05/12/2026 — histórias: 1º teste real saiu ruim (E261205-1) e correções
- O que deu errado: a IA pôs todas as cenas em plano aberto, 1 pessoa por cena e sem expressão (personagem pequeno, legenda e nome em cima do rosto, ninguém reage); história de 33 s, virada sem lógica ("o urso guarda a chave reserva") e pergunta sem "comenta".
- Correção no desenho: a DIREÇÃO agora é do código (render.py → dirigir): na briga todo o elenco fica em cena, close em quem fala, plano de dois a cada 3 falas, "aberto" com zoom; expressões pelo tom da fala quando a IA não diz.
- Correção no texto: o pedido leva um exemplo bom de cada template (os testes aprovados em 04/12); a escrita usa o gemini-3.6-flash (historias.modelo, 2 a 3 pedidos/dia); 8 a 12 falas, cartela de contexto e de virada obrigatórias; mínimo de 45 s (estimativa recalibrada para 2,9 palavras/s); a pergunta sempre chama para comentar; o editor barra virada sem lógica e história rasa.

## 07/12/2026 — TikTok ligado pelo Buffer
- O Igor conectou o TikTok @canalevoce no Buffer: `buffer_auto` ganhou `tiktok: "canalevoce"` (YouTube e TikTok no automático, no mesmo horário do Instagram).
- [motor] `buffer.mesmaConta`: o nome do config.yml vale com ou sem @, sem diferença de maiúsculas, no name ou no displayName do Buffer.
- [motor] Proteção contra post duplicado: as contas são conferidas antes de criar qualquer post; a que não estiver no Buffer fica de fora com aviso no Telegram, e as outras seguem. Se uma rede der erro no meio, o que já foi criado fica salvo na pauta.

## 08/12/2026 — história do dia que falhava por tamanho
- 06/12: a IA errou 3 vezes (1 cena, 1 cena, 92 s) e o dia ficou sem história. Agora são 4 tentativas, e na última vale o máximo de verdade (`duracao_max_seg`, 95 s) sem a folga de 5 s. 84 testes.
- Os "cancelados" do Actions são repescagens na fila do grupo giro-dados que o GitHub descarta quando chega outra; a rodada principal tinha dado certo. Não mexi.

## 08/12/2026 — formato balança substitui o debate (decisão do Igor)
- Veio do piloto aprovado na fábrica (bets): a pergunta abre o vídeo com SIM/NÃO e fica fixa no topo; o fato em marcos com data; cada lado com cor (azul defende, laranja critica), voz própria (Gemini: Kore narra, Charon defende, Aoede critica) e cartão com argumento + 1 dado com fonte; a balança pende para quem fala e volta ao meio; fim "Comenta sim ou não". Sem foto: `robo/balanca.js`. Liga em `config.yml → formato` (`classico` volta ao antigo); 30 a 50 s.
- Checagem: `lado_a`/`lado_b` separados. Faltou um lado → 1 busca a mais na Tavily mirando o lado que falta e nova checagem; não achou → tema barrado ("só um lado") e a rodada segue (decisão do Igor: trocar de tema). Em 5 de 6 debates antigos só havia um lado registrado.
- Travas novas (`travasBalanca`): partes fato/a/b, lados com até 25% de diferença de fala, número do cartão nas matérias, pergunta fixa, fim pedindo o voto. Sem a promessa "amanhã o resultado" até o robô contar os comentários. 91 testes.
- Custos: voz do Gemini passa de 1 para 3 pedidos por debate; Tavily +1 a 2 créditos quando falta um lado; a imagem de IA (Cloudflare) sai do debate.

## 09/12/2026 — visual e voz das histórias desenhadas (branch `historias-visual`, juntada à main a pedido do Igor)
- Pessoas coladas direto na tela, em lugares fixos por plano (nenhum rosto cortado, "você" inteiro), atrás de um móvel do cenário no pé da tela; legenda, etiqueta do nome e "destaque" (agora no alto) não cobrem mais ninguém.
- Planos novos: `reacao` (quem escuta) e `objeto` (close desenhado: envelope com dinheiro, celular, carteira, chave, bolo, conta, presente; `catalogo.json → objetos`). O código abre no plano aberto, repete o aberto só quando muda o lugar e não deixa 2 planos de todos seguidos; se a IA não pedir o objeto, ele entra pela palavra do texto.
- Tela final nova no estilo do debate: cartões A azul `#3A86FF` e B laranja `#F77F00` (C amarelo no "Quem está errado?"), texto inteiro em até 2 linhas e "Comenta A ou B". Opção do voto até 24 letras (`limites.opcao_voto`): mais longa volta para a IA e, na última tentativa, é cortada sem partir palavra (antes saía "ENTREGAR PRO MOT"). 85 testes.
- Vozes (o Igor escolheu "vozes reserva"): a história sai no Gemini TTS num modelo só dela (`gemini-3.8-flash-tts`, 1 pedido por voz, teto de 4) e, se qualquer voz falhar, inteira no Kokoro (tom e velocidade por personagem no catálogo; criança mais aguda). O Edge saiu da produção (volta com `historias.voz_motor: edge`). O `render.py --falas` lista as falas, o Node grava, o `render.py` recebe os áudios e reparte a legenda pelo tamanho das palavras. 87 testes; testado no PC com áudios de mentira (sem chave do Gemini nem Kokoro aqui).
- Teste no GitHub (workflow só de leitura `historia_teste.yml`, manda no Telegram): o Igor aprovou a voz do Gemini e achou o Kokoro "muito travado". Agora a ordem é Gemini Flash → Gemini Flash-Lite (`voz_gemini_modelos`) → Kokoro, e o Kokoro fala na velocidade normal com tom leve (mais forte só nas crianças).
- 2º teste: o Flash-Lite leu a instrução de estilo em voz alta ("voz calma, confiante..."). Na história, direção e texto agora vão separados por títulos (DIRECTOR'S NOTES / TRANSCRIPT, formato do guia do Google; o debate não muda), e áudio longo demais para o texto (menos de 1,5 palavra/s) é barrado e passa para a próxima voz. O Kokoro continuou travado: decisão com o Igor.
- "Não deixar de publicar" (o Kokoro ficou fraco): fila Gemini 3.8 Flash → 3.8 Flash-Lite → 2.5 Flash (pulado se não existir) → espera 10 min e tenta os 2 primeiros de novo → o modelo do debate (só nesse dia) → Kokoro. Legenda dinâmica: a palavra falada ganha caixinha amarela; os tempos das palavras saem das pausas reais do áudio (conferido contra o Edge: erro médio de 0,23 s caiu para 0,04 s). Palavras curtas do "destaque" não ficam mais amarelas na legenda.
- 3º teste: a caixinha da legenda corria ~1 s na frente da voz do Gemini, que faz pausinhas no meio da frase ("Sete horas... da noite,"): o robô pegava a pausa mais perto do esperado. Agora vírgulas e pontos vão para as pausas mais LONGAS, em ordem e sem se afastar demais (escolha em conjunto). Conferido no áudio do teste e contra o Edge (erro médio 0,04 a 0,07 s).

## 09/12/2026 — vídeo aprovado à mão agora se agenda sozinho [motor]
- A história E261207-2 (produto vencido) nunca saiu: o editor mandou o vídeo para o Igor, ele aprovou às 8h07 de 08/12 e o robô ficou esperando um 2º clique em "agendar". Venceu às 18h sem sair (o Igor postou à mão no TikTok em 09/12, como teste da conta).
- Agora, com `revisor: sozinho`, o ✅ Aprovar vídeo também marca `revisor_agendar` e o agendamento automático põe no horário da edição; os botões continuam para mudar. Com o editor desligado, nada muda.
- Giro 60 e Varzeiro têm o mesmo motor com o mesmo buraco (não mexi: o Giro 60 tem mudança local não salva).

## 10/12/2026 — vigia de riscos: o robô anota as próprias cotas em `dados/cotas.json` [motor]
- A Central (só lê) passa a avisar antes de faltar vídeo. Novo `robo/cotas.js` (igual no Sabia, Giro 60, VARzeiro e E Você?): conta imagens da conta dividida da Cloudflare (CF_ACCOUNT_ID) (58 neurons por imagem, 10 mil/dia), Gemini texto e voz, Groq, Tavily e Pixabay, e anota `esgotada_em` quando o serviço diz que a cota do dia/mês acabou. As vozes das histórias (modelos TTS só delas) entram na mesma linha "Voz (Gemini TTS)".
- `producao`: vídeo montado zera `falhas_seguidas`; cada produção que falha soma. Grava sozinho no fim de cada rodada; o `git add ... dados` que já existe leva o arquivo junto. Formato: `central/docs/formatos.md` → "Vigia de riscos".
- "conta" é um apelido (serviço + 6 letras embaralhadas da chave, ex.: `gemini-3fa9c1`), nunca a chave: chave igual em robôs diferentes = mesmo apelido = a Central mostra a cota dividida. 100 testes.

## 12/12/2026 — balança acima de 50 s (auditoria, item 1)
- E261210-2 (70 s) e E261211-2 (73 s): a estimativa usava 2,5 palavras/s, mas as 3 vozes da balança dão ~2 (medido pela troca de tela). E o Gemini às vezes devolve silêncio comprido: "quem critica" do E261210-2 ocupou 27 s para 24 palavras, e refazer o mesmo texto deu 64→73 s e 75→70 s. A trava só avisava e o editor aprovava "ficou assim".
- Agora: estimativa da balança a 2 palavras/s; o pedido à IA leva o teto de palavras (97 para 50 s) e falas menores (fato e lados ~18 a 24, fim até 14); passou, o alerta diz quantas tirar.
- Produção: silêncio comprido do Gemini é encurtado (`apararSilencios`, só na balança); narração acima do máximo sai até 20% mais rápida (`atempo`, não afina). Checagem com folga de 1 s (`duracao_folga_seg`; histórias seguem com 5); vídeo longo → o editor manda a IA encurtar o texto antes de refazer (fica o antigo se o novo trouxer problema de conteúdo).
- 3 testes novos (103): estimativa, aceleração e checagem com vídeo de verdade (FFmpeg) — falham se a duração passar do máximo.

## 12/12/2026 — balança sem tela parada (auditoria, item 2)
- Tudo entrava no 1º segundo de cada parte: o cartão de quem critica do E261210-2 (sem dado) ficou ~25 s igual e "O fato" do E261211-2 ficou vazio depois dos 6 s.
- Agora `agendaBalanca` marca antes, pela fala, quando cada coisa entra: o dado na palavra falada, a fonte do cartão sozinha depois, o marca-texto do argumento no meio da fala, a balança reagindo a cada frase, cada marco do fato na sua palavra (sem a palavra, espalhado) e aceso enquanto é falado, a fonte do fato no fim.
- Trecho de mais de 4 s sem nada novo ganha um balanço da balança (ou um pulso na pergunta). Teste com as partes reais do E261210-2/E261211-2 falha se algo ficar parado mais de 4 s. 104 testes; quadros conferidos no Chrome.

## 12/12/2026 — volume das histórias (auditoria, item 3)
- As histórias saíam em mono, baixas e às vezes estouradas: E261205-1 −20,4 LUFS, E261207-2 −18,8, E261211-1 −15,3 com pico de +4 dBFS (o `render.py` não acerta o volume; o debate passa pelo loudnorm do `video.js`).
- Agora `normalizarVolume` (historias.js) roda depois do `render.py`: loudnorm em 2 passadas (mede e aplica), −14 LUFS, pico até −1,5 dB, som em estéreo; a imagem só é copiada (~5 s a mais).
- Na E261211-1 de verdade: −15,3 → −14,4 LUFS, pico +4,0 → −3,1 dBFS. Teste com história de mentira (mono, baixa, pico estourado) medida com ebur128 exige −15 a −13 e pico até −1. 105 testes.

## 12/12/2026 — etiqueta do nome em cima do rosto (auditoria, item 4)
- Era do código antigo: a E261205-1 (05/12) tinha "LU"/"RAFA" na boca e nos óculos; a correção de 09/12 (pessoas acima de FG_Y, etiqueta e legenda na faixa do pé) já resolvia. Conferido desenhando de novo a mesma E261205-1 com o código de hoje (vozes de mentira): a etiqueta fica no móvel, abaixo de todos os rostos.
- Teste novo (só Python, sem desenhar): lê `LUGARES`, cabeças e `FG_Y` e confere que nenhum queixo (adulto, criança, "você", câmera 5% mais perto) chega à faixa da etiqueta. Código da história não mudou. 106 testes.
## 14/12/2026 — rodadas congelando no npm: dependências pelo cache e vigia na pauta e na história [motor]
- Igual ao VARzeiro: as rodadas travadas (17 desde 04/12) pararam todas em `npm ci` ou `npm test`; o servidor do GitHub congela, o limite de 5 min do passo não age e não sobra log.
- `node_modules` no cache do GitHub (`actions/cache`, chave = `package-lock.json`); `npm ci` só se o cache faltar; testes com `node robo/teste.js`; sai o `cache: npm`.
- Vigia (job `vigia`, só a API do GitHub) no `pautas.yml` e no `historias.yml`: se em 6 min o passo principal não começou, chama outra rodada (`repository_dispatch` largada / historia, no máximo 2 extras) e derruba a travada. O `historias.yml` passou a atender `repository_dispatch: historia`. Não roda no botão manual. +2 testes (102).
- Complemento (14/12): sem cache, o `npm ci` também travava (1ª rodada do teste no E Você?), e aí o cache nunca era gravado. Agora quem instala é `ferramentas/instalar.sh` (curl + tar, confere o sha512 do package-lock.json); o npm só entra se o instalador falhar.
## 14/12/2026 — vigia também na produção e nos cliques [motor]
- Em 14/12 a produção refeita do giro travou (máquina do GitHub perdeu contato) e o vídeo só saiu com "Re-run" à mão; o robô não chamava outra porque via a travada "rodando".
- `producao.yml`: job `vigia` (6 min sem "Produzir o vídeo" → chama a mesma produção, mesma pauta e mesmo `teste`, com a entrada nova `tentativa`, e derruba a travada; no máximo 2 extras). `cliques.yml`: o mesmo, repetindo o tipo de chamado da Cloudflare (`telegram`/`agendada`; no horário ou no botão, `telegram`). +1 teste.

## 15/12/2026 — banco de ideias das histórias
- `historias/banco.yml` (novo): premissas escritas com antecedência, uma lista por template. No dia do template, `historias.js` pega a 1ª que ainda não saiu e manda a IA desenvolver (bloco "IDEIA DO DONO DO CANAL" no pedido); lista vazia = a IA inventa, como antes.
- O uso fica em `dados/historias.jsonl` (campo `ideia_banco`). Conferência do código, editor e checagem do fato real não mudaram.
- Banco inicial: 8 ideias por template, dilemas do dia a dia (melhores na análise de 10/12). +1 teste (104).
- O banco se alimenta sozinho (`reabastecerBanco` em `historias.js`): formato com menos de `historias.banco_minimo` (3) ganha `banco_lote` (8) premissas novas em `dados/historias_banco_auto.yml`, com as histórias de mais visualizações como exemplo; o código confere antes de guardar. Falhou? A história segue. `historias/banco.yml` nunca é reescrito e sai primeiro. +1 teste (105).

## 15/12/2026 — 4º formato das histórias: "Sou obrigado? É multa?"
- Base: @organize.io (reel do farol alto: ~460x a mediana do perfil, 6,5 comentários a cada 100 curtidas). Situação comum que dá briga, em 2ª pessoa, com a dúvida na 1ª cena; a resposta é uma LEI federal no campo `lei` (código, artigo, resumo, pena, fala).
- A lei é checada em fonte oficial/veículo reconhecido (`checarLei`) ANTES de aprovar; não confirmou = volta para a IA escolher outra situação (não sai sem lei). Legenda com a fonte e "a lei citada é real; não é orientação jurídica"; selo "SITUAÇÃO FICTÍCIA · LEI REAL".
- Desenho novo: cenário `pista` (vista de cima, faixas correndo, carro azul = você, vermelho = o outro, farol alto piscando) e o cartão da lei (`cena_lei`) com a pena num carimbo vermelho. Fora do trânsito usa os cenários de sempre com o boneco "você".
- Entrou no rodízio (`config.yml → historias → templates`): cada formato sai 1 vez a cada 4 dias. 8 ideias em `historias/banco.yml`. +1 teste (106).

## 16/12/2026 — "Sou obrigado?": a história do Pix não saía (2 erros no Telegram)
- Premissa do Pix por engano (Código Penal, art. 169): a pena ("detenção de 1 mês a 1 ano, ou multa") não cabia em 6 palavras; a IA, corrigindo do zero, piorou até mandar 1 cena sem artigo e sem pena. Agora a pena conta letras (até 42, o carimbo de 2 linhas), com exemplos de crime no pedido.
- A correção leva a versão barrada ("mude só o que foi apontado"), menos quando pede OUTRA situação. O formato do Gemini trava 5 a 14 cenas e, no `sou_obrigado`, a lei inteira (`schemaDaHistoria`).
- RECITATION (o Gemini bloqueia texto copiado, como o artigo da lei) derrubava o robô: agora tenta o modelo reserva e, se falhar, conta como tentativa barrada ("use as suas palavras"). Cota e chave seguem derrubando. +1 teste (107).
- Atenção: `GROQ_API_KEY` está vazio no Actions, então hoje não há reserva Groq.

## 16/12/2026 — debates da semana: vídeo longo no YouTube (plano de vídeos longos)
- Formato escolhido pelo Igor: "Debates da semana". `robo/semana.js` + `semana.yml` (domingo 12h27): os debates que foram ao ar na semana (só formato balança; histórias fora; sem pesquisa nova), 1 capítulo por debate com as telas do dia e a fala mais longa da IA (fato, cada lado, pergunta "Comenta: debate N, sim ou não"). Veio do resumo da semana do VARzeiro, com as lições dos 2 testes (corte por "cena N", roteiro curto pedido de novo, nada de frase de enchimento).
- Revisor: equilíbrio dos lados conferido em CADA debate; grave reescreve 1 vez e depois corta o debate inteiro (mínimo 3); sobrou problema, não sobe sozinho. `horizontal.js` agrupa as partes de cada debate num capítulo (painel e lista do YouTube), com as cores do canal; capa sem foto (SIM e NÃO).
- `balanca.js` ganhou opções só do vídeo da semana (abertura sem SIM/NÃO, rótulo "DEBATE N" na pergunta fixa, linha "Comenta 2 + SIM ou NÃO"); o debate do dia não muda. Voz: 3 pedidos (um por voz), `blocos_por_voz: 0`.
- Envio direto pela API do YouTube (`youtube_envio.js`, `ferramentas/youtube-autorizar.js`), trava de canal "e voce" sem contar acento. +6 testes (113). Seleção com as pautas reais em 16/12: 6 debates (10 a 15/12). Falta: criar os 3 segredos do YouTube e rodar um teste no GitHub.

## 17/12/2026 — opções do voto cortadas (auditoria, item 5)
- "ENTREGAR PRO MOT", "POSTAR NA INTERN", "DINHEIRO DE VOLT" (05 e 07/12) eram de antes do limite de 24 letras (09/12), que já tinha teste no texto da IA. Faltava conferir o DESENHO.
- `historias/teste_voto.py` desenha a tela final de cada modelo (incluindo "Sou obrigado?" e o pior caso de 24 letras) e exige o texto inteiro, em até 2 linhas, dentro do cartão; roda pelo npm test quando o Pillow existe (workflows que desenham histórias).
- Achou uma brecha: palavra muito comprida ("DESCONSTITUCIONALIZAÇÃO") passava da borda mesmo na menor letra. Agora `caber` continua diminuindo a letra (até 30) sem nunca partir a palavra. 120 testes.

## 17/12/2026 — texto sobreposto no cartão da balança (auditoria, item 6)
- E261211-2 (~38 s): "Fonte: Deputado relator" em cima de "acompanhados". O argumento real tinha 3 linhas e o rótulo do dado 2, e a fonte ficava presa no pé do cartão (`position:absolute`). Reproduzido no Chrome com o texto real.
- Agora o cartão é uma coluna: a fonte vem depois do rótulo, no pé só se sobrar espaço; se não couber tudo, as letras do argumento, do valor e do rótulo diminuem juntas (até 60%) antes do 1º quadro.
- Teste no Chrome (o mesmo da filmagem; pulado se não houver): caso real, pior caso permitido (60/12/70/50 letras) e lado sem dado; falha se um texto encostar em outro ou sair do cartão (com o código antigo, falha no caso real). 121 testes.

## 17/12/2026 — abertura do "Na minha cidade" com o dilema primeiro (auditoria, item 7)
- E261207-2 e E261211-1 abriam com "Na minha cidade," e o dilema só ficava claro depois de 5 s. Agora a 1ª frase falada é o dilema em pergunta, em até 6 palavras (~2 s), e só depois vem "Na minha cidade, ...".
- A regra mora em `catalogo.json → templates.na_minha_cidade.abertura` (texto a decidir com o Igor: é só trocar ali) e `abertura_palavras`; entra no pedido à IA e o código confere (`dilemaNoComeco`): fora da regra volta para a IA; na última tentativa sai como veio (a história tem de sair). O exemplo do prompt também abre com o dilema.
- Teste com a E261211-1 de verdade (barrada) e a mesma com o dilema na frente (passa). 122 testes.

## 17/12/2026 — debate sempre no formato balança (auditoria, item 8)
- Causa do E261209-1 no formato antigo: a pauta foi feita às 01h16 de 09/12 e o código da balança só entrou na main às 08h00 (o diário diz 08/12). Hoje todo caminho que escreve debate (giro, repescagem, encomenda, ajuste, semana) já usa a balança.
- Duas barreiras para não repetir: `travas` aponta "formato antigo" (o editor manda reescrever, e a reescrita sai no formato do config) e a produção (`garantirFormato`) reescreve antes de gravar; se continuar antigo, para com erro e avisa, nunca grava. Histórias e semana ficam de fora; com `formato: classico` no config, o antigo volta a valer.
- Teste com o roteiro do E261209-1. Os testes do motor passam a dizer `formato: 'classico'` (os exemplos deles são do formato de giro). 123 testes.
## 17/12/2026 — história do dia sem sair desde 15/12 (reserva, fila e travamento)
- 16/12: as 4 rodadas da história foram canceladas na fila comum `giro-dados` (o GitHub guarda só 1 rodada esperando; cada "Cliques" novo derrubava a história). 17/12: rodada manual travou 25 min em "Recuperar as dependências" (o vigia não roda no botão) e a das 11h07 falhou com o Gemini sobrecarregado (503).
- Reserva: `historias.modelo` e `modelo_reserva` eram o MESMO (gemini-3.6-flash), então a "reserva" batia no mesmo modelo. `cfgModeloHistoria`: a reserva da história é sempre outro modelo (cai no `modelo` de todo dia). `servicos.js` não repete modelo igual. +1 teste (114).
- `historias.yml`: fila própria (`historia-do-dia`); cache com limite de 3 min (travou → segue e instala pelo curl); "Salvar" tenta o push 4 vezes e, se o conflito for só no `dados/cotas.json`, fica a versão do GitHub.
- Pendente (Igor): `GROQ_API_KEY` continua vazio; sem ele, se os 2 modelos do Google caírem, a história não sai.

## 17/12/2026 — vídeos de teste na branch e balança recalibrada (auditoria, verificação)
- História de teste (`historia_teste.yml`): 52,8 s, Gemini, volume −19,0 → −14 LUFS. No GitHub os testes do voto (Pillow) e do cartão (Chrome) rodaram de verdade. 124 testes.
- Debate de teste (E261211-2, modo teste): a voz gravou 123 palavras em 81,3 s (1,5/s) mesmo com os silêncios encurtados; acelerado 20% saiu com 67,8 s. A conta de 2 palavras/s era otimista. O Igor escolheu texto mais curto: 1,6 palavra/s, teto de 77 palavras em 50 s (fato e lados ~14 a 17, fim até 12, abertura ideal 12 a 14).
- Cuidado: a produção divide a fila `giro-dados` com o robô; o GitHub só deixa 1 rodada esperando, então um teste disparado com outra na fila derruba uma das duas. Só disparar teste com a fila vazia. As 2 primeiras tentativas do teste caíram assim (vigia e fila), sem erro do código.

## 17/12/2026 — [motor] cliques parados: nome da conta da Cloudflare mudou
- Por volta das 19h os "Cliques do Telegram" dos 4 robôs falharam juntos com `recepção da Cloudflare (/fila): fetch failed` (o código já tenta 3 vezes).
- Causa: o Igor trocou o nome da conta na Cloudflare (para o nome dele não aparecer no navegador). Esse nome faz parte do endereço `*.workers.dev`, e os robôs e o webhook do Telegram continuavam no endereço antigo, que deixou de existir.
- Conserto: "Instalar a recepção (Cloudflare)" rodado nos 4 robôs; o `cloudflare/endereco.txt` passou para o endereço novo e o webhook foi religado sem apagar os cliques pendentes. Cliques testados logo depois: verdes nos 4.
- Regra: mudou o nome da conta (subdomínio) da Cloudflare → rodar "Instalar a recepção" em cada robô na hora.

**20/12/2026 — História do dia barrada 4× pela mesma fala.** A IA pôs uma fala ("Lu, você comeu a minha marmita…") em quem
não estava no elenco, e o aviso de volta não dizia QUEM, então ela repetia o erro. Agora o código conserta: "quem" com o nome
("Lu", "Dona Cida") vira o id, e personagem do catálogo esquecido no elenco entra nele (até 3). Se ainda assim não der, o
aviso diz o "quem" errado e os ids que valem. Teste novo em `robo/teste.js`.

**21/12/2026 — História do dia (2 falhas) e debates da semana (queda de domingo).**
- História: a checagem da lei só lia as 2.500 primeiras letras da página, e o Art. 169 do Código Penal fica muito depois. Agora lê o trecho do artigo citado (no CTB, também o 258 e o 259), tenta uma 2ª busca só em sites oficiais e diz o MOTIVO quando não confirma. A regra segue: sem lei confirmada, não sai.
- O aviso pedia "OUTRA situação", mas a ideia do banco continuava no pedido. Barrada 2 vezes pela lei → passa para a ideia seguinte (até 6 tentativas; limite do job 35 min). O código também conserta a dúvida que falta no começo e a pena que passa do tamanho.
- Semana: a montagem do vídeo deitado passava de 11 GB de memória (reproduzido) e a máquina do GitHub caía. `fps` depois do `scale` no `horizontal.js`: 0,7 GB, mesmo resultado. +2 testes (127).

## 20/12/2026 — [motor] salvar no repositório com 4 tentativas
- 30 workflows dos 4 robôs (e-voce, giro60, sabia-nao, varzeiro) salvavam com `git pull --rebase && git push` UMA vez só: se outro robô salvasse no meio ou a rede do GitHub caísse (fafito, 18/12: "GnuTLS recv error"), o trabalho da rodada se perdia.
- Agora são até 4 tentativas (espera 5, 10, 15, 20 s; desfaz rebase com conflito antes de tentar de novo). Se as 4 falharem, o aviso no Telegram sai como antes.

## 21/12/2026 — feeds a mais e leitor do UOL
- Pedido do Igor. Entraram: UOL Notícias, UOL Economia e BBC News Brasil (g1 e Google Notícias já estavam).
- O UOL manda data em português e acento em ISO-8859-1: o leitor ignorava o feed inteiro sem avisar. Corrigido em `lerRss` e `lerFeed`.
- Reuters ficou de fora: não consegui testar o feed direto, e pelo Google Notícias vieram 4 itens, o primeiro sem título. NewsAPI/GNews não entraram: pedem chave e o plano grátis tem restrições.
## 21/12/2026 — [motor] proteções da fábrica no vídeo pronto (só avisam)
- `robo/fabrica.js`, igual em todos os canais: primeiro/último quadro preto, imagem parada por 5 s ou mais, volume e pico medidos no MP4. ~10 s por vídeo.
- Não barra nada: vira a linha "🏭 Só aviso" no Telegram e `avisos_fabrica` na pauta. Depois de uma semana de medidas, decidir o que passa a refazer o vídeo.
- Calibrado com 6 Reels reais do Jararaca (nenhum alarme) e 3 vídeos com defeito de propósito (todos pegos); zoom lento não conta como parado.
- Histórias: 1 s de folga no mínimo de duração (vídeo de 44,8 s foi barrado com mínimo de 45).

## 21/12/2026 — estoque de reserva (pedido do Igor: garantir que sempre saia algo)
- `robo/reserva.js` + `reserva:` no config: até 3 histórias prontas e aprovadas pelo editor. 10 min depois das 12h e das 19h, se nada saiu nem está agendado, sai a mais antiga (Instagram, Facebook e Buffer).
- Completa 1 por dia, às 20h37 (depois do debate, para não disputar a cota de voz). Reserva fica sempre no fim da fila de produção.
- História que fica pronta depois que a reserva saiu no lugar dela vira reserva. Se a rede recusar a reserva, não gasta outra no mesmo horário.
- O despertador usa a agenda do Worker com um número fora das pautas (`-9012`, `-9019`): não precisa reinstalar a recepção.
- Simulado com os dados reais de 8 a 21/12: a reserva teria entrado em 7 dos 28 horários.

## 22/12/2026 — Instagram e Facebook saem pela Cloudflare (teste só neste canal)
- Antes, o despertador da Cloudflare só chamava o GitHub; com o GitHub parado, nada saía. Agora, ao agendar, o robô deixa vídeo e legenda na Cloudflare e o Worker publica no minuto marcado (`cloudflare/publicar.mjs`).
- Só depois ele chama o GitHub, que anota os links e publica o que tiver faltado. Se a Cloudflare falhar, o GitHub publica como antes.
- Contra post repetido: antes de publicar o GitHub pergunta (`/robo/publicacao/assumir`) e espera se ela estiver no meio; resposta perdida vira conferência nos posts recentes, nunca repetição.
- O `META_TOKEN` passa a ficar também como segredo na Cloudflare (autorizado pelo Igor em 22/12). Só vale depois de rodar "Instalar a recepção (Cloudflare)". Desligar: `publicar_pela_nuvem: false`.
- Testado no simulador da Cloudflare com Meta e GitHub falsos (inclusive GitHub fora do ar). Post real: ainda não.

## 22/12/2026 — [motor] Telegram fora do ar não joga fora o vídeo pronto
- A V261222-5 do VARzeiro ficou pronta e aprovada, mas a mensagem do Telegram falhou ("sem conexão") e o vídeo se perdeu.
- Com o editor aprovando sozinho, o robô anota no log e segue: guarda o vídeo no GitHub e agenda. Se é o Igor que aprova, o erro continua (precisa do botão).

## 24/12/2026 — [motor] estilos visuais em rodízio
- Pedido do Igor: mais tipos de vídeo e imagem em todos os canais. `robo/estilos.js` escolhe um estilo por vídeo (o que está há mais tempo sem sair) e redesenha as fotos e os vídeos de fundo: jornal, risografia, pixel, cordel, giz, quadrinho, planta, gravura, aquarela, camadas, colagem e papel 3D (a lista de cada canal fica no config.yml, `estilos`).
- Papel 3D (`robo/papel3d/`, papercraft + three, MIT, grátis): ~1,3 min por foto, só com mais de `folga_papel3d_min` até a publicação. Limite da produção: 45 → 110 min.
- Notícia triste: só estilos sóbrios. Foto de agência (Agência Brasil, Senado, Câmara): sempre natural. Editor mandou refazer ou o estilo falhou: fotos naturais.
- Debate da balança (sem foto): 6 temas em `robo/balanca.js` (`tema_visual`). Histórias: 6 estilos em `historias/estilos.py` (`estilo_historia`). Textos e cores dos lados não mudam.

## 24/12/2026 — [motor] estilos que criam a cena pela fala
- Pedido do Igor: estilo é código no robô, não cena pronta. Três estilos novos (`robo/encena/`) criam uma cena NOVA pela fala de cada parte: bonecos em cenário 3D, desenho animado e peças 3D (painel, dominó, balança, contador, mergulho, placar).
- 1 pedido de IA grátis por vídeo; o código confere a receita (texto na tela só se estiver no roteiro). IA fora do ar: a cena sai pelas palavras da fala. Leva menos de 1 min por 2 cenas.
- Notícia triste não usa esses estilos. Falhou: fotos naturais. Cores e faixa livre de texto: `config.yml` → `estilos` → `cena`.
- Aqui a balança fica sempre equilibrada: o canal não toma partido.

## 2026-12-25 — Vídeo longo de domingo em tela cheia, com cenas desenhadas **[motor]**
- Pedido do Igor: levar o visual novo do Sabia Não? para os outros canais. Fica em `robo/longo` (`canal.js` = o que é só deste canal). Desenhos e fonte no repositório: nada novo para instalar.
- A balança fica no cartão e só pende para quem fala. O código dá aos dois lados o mesmo cenário e tira alerta, susto e figura caindo; a pergunta com SIM e NÃO também é do código.
- DESLIGADO (`config.yml` → `semana.montagem: animada`). Teste: Actions → semana → `montagem: palco` (manda no Telegram, não publica). Se falhar, sai o formato com painel, com a mesma voz.
- Ensaio curto daqui, com voz de reserva: a cota do gemini-3.6-flash já tinha acabado e o modelo de reserva fez as cenas. Cota do dia esgotada agora vai direto para a reserva.

## 25/12/2026 — [motor] fase 1: peças iguais vêm da fábrica
- Pedido do Igor: passar os canais antigos para o esquema novo. `cotas`, `aviso`, `youtube`, `fabrica`, `estilos`, `encena` e `papel3d` saíram daqui e moram em `fabrica/robos/`; aqui ficou só a ligação.
- O `npm ci` baixa a fábrica presa a um commit (`package.json`). Mudança lá só chega aqui quando esse commit for trocado; voltar atrás = commit antigo.
- Conferido: os 15 estilos e a conferência do MP4 saem idênticos, byte a byte, aos de antes. Falta ver rodando no Actions.
- Cuidado: não fechar o repositório `fabrica` sem dar chave de leitura aos robôs; o `npm ci` falha e o robô para.

## 25/12/2026 — [motor] filtro de assunto sério ampliado nos estilos
- Pedido do Igor: o filtro só pegava morte e tragédia; "homem é baleado" ou "casos de câncer" podiam sair com bonecos coloridos.
- `estilos.assuntoSerio` agora pega também violência, crime, doença, preconceito, desaparecimento, demissão em massa e fome. Nesses, só os estilos sóbrios da lista do canal.
- Ficam de fora de propósito: "tiro de meta", "presa" (bicho), técnico demitido. Mesmo `robo/estilos.js` nos cinco canais. Teste novo.

## 25/12/2026 — sem tela preta e sem tela parada
- Causa da tela preta: a montagem escurecia 0,25 s no começo e no fim (`robo/video.js`). O Giro 60 já tinha tirado. O 1º quadro é a capa nas redes.
- A abertura nasce com o título na tela (quadro 0), em vez de ele entrar depois.
- Tela parada: notícia sem foto vira só texto e nada se mexia. Agora uma luz suave atravessa o fundo (`robo/visual.js` → `CSS_LUZ`).
- As histórias desenhadas (`historias/render.py`) não mudaram aqui: ainda podem ter trecho parado.

## 25/12/2026 — melhorias que vêm da fábrica
- Conserto (`fabrica/robos/conserto`): tela preta, imagem parada e volume são arrumados no vídeo pronto. O que sobrar refaz o vídeo 1 vez; depois ele sai com aviso.
- Aprender (`fabrica/robos/aprender`, `config.yml` → `aprender`): a escolha do assunto e a abertura recebem o que rendeu mais e menos. Só desempata. Horário não muda sozinho.
- Métricas com fila própria: na dos giros a coleta era cancelada quando outra tarefa entrava na espera (Giro 60, de 23 a 25/12).

## 26/12/2026 — bonecos novos e pergunta do dia a dia às 19h
- Pedido do Igor: bonecos das histórias com corpo, braços, gestos e luz (`historias/bonecos.py`); `bonecos: antigo` no config volta atrás.
- Às 19h, dia sim, dia não, pergunta do cotidiano com SIM e NÃO fixos (`robo/diaadia.js`, `perguntas_dia.yml`). Motivo: 21 debates de notícia deram 1 comentário; 14 histórias, 20.
- Sem fonte, então o código barra número, lei e pesquisa; se a IA errar 3 vezes, sai notícia. Debates da semana não mudam. Nas métricas aparece como "dia a dia".
- "Teste de voz da história" agora testa também a pergunta (`pergunta`), com voz e revisor de verdade, sem publicar. Comparar os comentários em 09/01.

## 26/12/2026 — histórias em 3 estilos novos e cenários variados
- Pedido do Igor: além do 2D, histórias em `plastico` (bonequinho), `massinha` e `cenario3d` (desenho num lugar 3D), em rodízio (`historias.estilos`). Saíram do rodízio gibi, papel, lápis, TV e pixel (continuam no código).
- `historias/cena3d.js` desenha e `filmar3d.js` filma no Chrome do servidor; o `render.py` manda elenco, plano e a boca pela voz, e põe legenda e título por cima. Falhou = história inteira em 2D.
- 5 lugares novos (praça, quintal, portaria, loja, posto de saúde), em 2D e 3D. Cada história sorteia cores, móveis e lado; a IA recebe os lugares das últimas histórias para variar.
- Demora: a filmagem leva alguns minutos por história (limite de 25 min). `robo/encena/bonecos.js` ganhou 3 opções: copiar para a fábrica.

## 26/12/2026 — voz das histórias: o Gemini 3.8 lia a instrução em voz alta
- Causa: o Gemini 3.8 fala tudo que está no texto, e o robô mandava "senhora de uns 70 anos, voz firme..." junto. Agora o jeito de falar vai em campo separado (`voz.js → partesGemini`).
- Conferido com voz real e transcrição: Cida 33 s → 4,4 s, só com o texto dela (Flash e Flash-Lite).
- Vídeos só com narrador passaram pela trava com a instrução lida: E261224-2 (no ar em 25/12) e E261225-2 (agendado para 26/12). Trava apertada de 1,5 para 2 palavras por segundo.
- "Teste de voz da história" ganhou `voz` (confere a fala sem fazer vídeo) e `ouvir:ID` (transcreve um vídeo pronto).
- E261225-2 refeito a pedido do Igor: saiu a 1ª cena, que repetia a frase de abertura (o código ainda não barra cena repetida).
- E261225-2 refeito outra vez: saiu a frase do Código Civil, que não foi confirmada. O robô avisa "saiu do vídeo", mas só apaga o campo `fato_real`; se a frase também está numa cena, ela fica (a corrigir).

## 26/12/2026 — história do dia: roteiro pela metade estragava a correção
- A rodada das 14h49 falhou em 4 tentativas (preço da prateleira); a rodada automática seguinte (15h02) acertou de primeira (E261226-2).
- Causa provável: na 2ª tentativa a IA mandou "..." no lugar das falas, e o robô usou essa versão como base das correções seguintes. O mesmo "..." apareceu na reserva de 26/12.
- Agora (`pelaMetade`) essa resposta é descartada, a versão boa anterior continua valendo e há 1 tentativa a mais. A checagem não afrouxou.
- O editor da história passa a dizer o trecho e o que está errado (antes copiava a frase da lista, e a IA não sabia o que consertar).
- E261226-2: tirada a última cena, igual à fala da lei (seria dita 2 vezes). Agora `semRepetidas` corta sozinho a cena repetida de toda história nova.
- Refazer vídeo já aprovado: o antigo e o horário dele só caem com o novo aprovado; reprovou, sai o antigo (pedido do Igor: não pode deixar de postar).

## 26/12/2026 — vídeo com estilo pontilhado não passa mais do tamanho
- No Giro 60, "risografia" e "jornal em retícula" deram 96 e 56 MB (o limite do Telegram é 50). O robô refazia no visual natural: perdia o estilo e gastava o dobro.
- A montagem final agora tem teto de tamanho (`fabrica` → `tetoDeTamanho`). Vídeo leve sai igual.

## 26/12/2026 — teste das histórias curtas (30 a 40 s)
- Pedido do Igor: de 28/12 a 10/01 (`historias.teste_curtas`), metade das histórias sai curta; cada template reveza curta e normal. Reserva fica fora do teste.
- Por quê: no Instagram as pessoas veem cerca de 1/3 da história seja qual for o tamanho; no YouTube as mais curtas foram melhor (poucos vídeos). O debate não muda: lá a pessoa sai em ~4 s, em qualquer duração.
- A curta barrada 3 vezes vira normal na mesma rodada: o teste não pode deixar o dia sem história. `dados/historias.jsonl` anota `teste_curta` (planejada) e `saiu_curta` (como saiu), para comparar com as métricas.
- "Teste de voz da história" ganhou `curta`: a IA escreve uma de cada template no log, sem vídeo.
- 1º teste com a IA de verdade: Google sobrecarregado (503), só 1 de 4 saiu curta e a rodada estourou 30 min. Por isso: 12 min ou 3 tentativas na curta → tamanho normal; a repescagem nunca faz curta; roteiro que desandou (49 min!) não vira base da correção; a IA recebe a lista de palavras proibidas antes de escrever.

## 27/12/2026 — histórias: lixo no "quem" e JSON quebrado derrubavam a história do dia
- 2º teste das curtas: a IA encheu o campo "quem" de letras sem sentido e a correção mandava o mesmo lixo de volta (3 vezes). Agora "quem" só aceita id do catálogo, e versão com lixo não vira base.
- JSON quebrado no meio derrubava o robô na hora; agora conta como tentativa barrada. Vale para as histórias normais também.

## 26/12/2026 — vídeos curtos direto no YouTube (o Buffer só aceita 1 por dia)
- Causa: o Buffer grátis recusa o 2º vídeo do dia no YouTube, e a recusa derrubava também o TikTok. Desde 18/12, quase todo dia saía só 1 dos 2.
- `config.yml → youtube_direto`: com os 3 segredos do `docs/youtube-automatico.md`, o vídeo sobe pela API oficial logo depois do horário (`cliques.js → enviarYoutube`). Sem eles, segue no Buffer.
- Uma rede recusada não impede mais a outra: o TikTok sai mesmo quando o YouTube é recusado.
- Falta: o Igor criar os 3 segredos e ver o primeiro envio de verdade. Depois, levar para o Sabia Não? e o Giro 60.

## 27/12/2026 — pedido nº 26 (YouTube direto e TikTok) revisado e juntado
- O debate de 27/12 (E261226-3) já estava agendado só no Instagram e no Facebook: a marca do agendamento foi solta para o robô agendar de novo, agora com o TikTok.

## 28/12/2026 — [motor] YouTube: API primeiro, Buffer de reserva
- Pedido do Igor: o YouTube sai pela API oficial e o Buffer fica como segunda opção (o grátis só aceita 1 vídeo por dia no YouTube).
- Antes, a API desistia depois de 5 falhas e o vídeo ficava fora do YouTube. Agora, erro sem jeito (token, canal errado, cota) na 1ª vez ou qualquer erro na 3ª → Buffer, publicando agora (`youtubePeloBuffer`). Buffer recusou → pacote à mão.
- Sem os 3 segredos, segue tudo pelo Buffer, com uma linha no log. Falta: o Igor criar os segredos (`docs/youtube-automatico.md`). +1 teste.

## 28/12/2026 — [motor] fonte única confiável aprova
- Pedido do Igor: "se tiver uma fonte única e ela for confiável, pode aprovar". Antes, fato com 1 veículo só (sem fonte oficial) era rebaixado e o fato central derrubava a notícia.
- Agora vale se o veículo for de confiança: Agência Brasil, g1, O Globo, Valor, ge, Folha, Estadão, CNN Brasil, BBC, Reuters, AP e AFP (`regras.js → FONTES_UNICAS_CONFIAVEIS`; mais nomes em `config.yml → fontes_unicas_confiaveis`). Fica anotado em `fonte_unica_confiavel`.
- O resto da grande imprensa (R7, Terra, Metrópoles…) continua precisando de um 2º veículo. O veto da IA continua valendo. +1 teste.

## 28/12/2026 — [motor] evitar imagem fora do assunto
- Pedido do Igor. O vídeo com foto usava vídeo e foto de banco sem ninguém conferir, e a imagem de IA só era comparada com o pedido. Agora tudo é comparado com a NOTÍCIA (imagens.js e fotos.js iguais aos do Giro 60).
- Nada aprovado ou conferência fora do ar: tela só de texto. Imagem recusada pelo editor não volta no refazer. O formato balança segue sem foto.
- Fontes: vídeo, IA e Pixabay. Os bancos que exigem crédito ficaram fora porque a legenda daqui não tem linha de créditos.

## 28/12/2026 — [motor] voz sem áudio e quadro preto (conserto de 25/12 trazido para a versão de hoje)
- O Gemini às vezes responde "ok" sem áudio, e o vídeo saía com a voz de reserva à toa: `voz.js` pede mais 1 vez antes. Vale para todo vídeo.
- Vídeo longo em tela cheia (hoje desligado): fotos de ensaio antes da primeira, para não abrir com 1 quadro preto.
- Resumo da semana: `semana.semPromessaVazia` troca abertura, capa, título e descrição que citem notícia que ficou de fora (o VARzeiro prometeu Neymar).
- Falta ver no Actions: o quadro preto só aparece lá.
## 29/12/2026 — Redator final: a última leitura do texto antes da voz **[motor]**
- Pedido do Igor: um passo de redator/editor final em todos os canais, para prevenir erro. O editor apontava o defeito, mas quem consertava era a reescrita do roteiro inteiro; se o defeito voltava, saía com "ficou assim". Foi ao ar, no E Você?, "Agora e com voce", sem nenhum acento.
- `robo/redator.js` (igual nos 5 canais): 1) limpeza pelo código (acento que falta, palavra dobrada, pontuação), que roda também logo antes de gravar a voz (pega placar, história e ajuste à mão); 2) 1 pedido à IA por pauta, que devolve só o trecho errado e o certo. O código recusa correção que mexa em número, nome, negação ou "segundo/investigado", e desfaz a que cria alerta.
- O que contradiz os fatos volta para o editor: 1 chance de corrigir; insistiu, vale a regra de sempre (corta ou descarta).
- Fica gravado em `pauta.redator` o que ele mudou, recusou e barrou. IA fora do ar: vale a limpeza do código. Desliga em `config.yml → redator_final`. Testes em `robo/teste-redator.js`.

## 29/12/2026 — [motor] legenda das histórias na hora da fala
- O Igor viu no E261229-1: a legenda não andava junto com a voz. Dois defeitos: (1) o corte entre as falas caiu numa pausinha de 0,2 s e o "Não" de "Não importa, Marcos!" foi parar no fim da cena anterior; (2) a hora de cada palavra era calculada pelo tamanho dela (até 0,5 s fora).
- (1) `voz.escolherCortes`: a pausa comprida vale mais que a mais perto. Vale também para o debate. (2) `historias/palavras.py`: o faster-whisper (grátis, no próprio servidor, o mesmo do Jararaca) escuta a fala e dá a hora de cada palavra; o texto na tela continua sendo o do roteiro.
- Falhou o faster-whisper: a legenda volta para a conta aproximada, e o vídeo sai. Na pausa comprida, a legenda some em vez de ficar parada.
- Conferido no PC com o áudio do próprio vídeo. Falta ver no Actions. O debate ainda usa a hora aproximada. +2 testes.
- Ajuste no mesmo dia: medido em 9 vídeos do Giro 60, Sabia Não? e VARzeiro, o corte novo saltava 7 s quando a divisa não tinha pausa clara. Pausa a mais de 3 s do esperado virou último recurso. Os outros 4 canais ainda têm o corte antigo.

## 29/12/2026 — legenda na hora da fala também no debate e na pergunta do dia a dia
- Pedido do Igor. `robo/palavras.js` (igual ao do Giro 60): o faster-whisper dá a hora de cada palavra; falhou, usa as pausas do áudio (`robo/longo/sincronia.js`). Vale também para os debates da semana.
- Os elementos da balança (marcos, cartões) já seguiam a legenda, então também entram na hora da fala. +1 teste. Falta ver o primeiro debate no Actions.

## 30/12/2026 — teste: história também às 19h, de 01 a 14/01/2027
- Pedido do Igor: a história rende muito mais que o debate (YouTube 1.080 x 80), mas o horário é outro. `robo/teste19.js` põe uma história às 19h por 14 dias; liga/desliga em `config.yml → historias.teste_19h`. Vale o dia em que o vídeo sai (o cron do GitHub costuma fazer a pauta na véspera).
- Plano B: história falhou ou o vídeo foi reprovado → reserva sem repetir tema/template da das 12h → sem reserva, debate. Sem vídeo há 90 min: pede a produção mais 1 vez antes de trocar. Encomenda do Igor em dia de teste ainda ocupa o horário.
- Crons, vigia, largada das 16h37 e despertadores da reserva já serviam: a recepção da Cloudflare não precisa ser reinstalada. `pautas.yml`: limite de 60 min e conflito de cotas resolvido sozinho; `.gitattributes` junta as linhas dos `.jsonl`.
- Cotas: em dezembro o texto foi a 104 pedidos/dia e a voz a 17, sem parar o robô; o teste troca os pedidos do debate pelos da história (~6 a 8 de voz/dia, mais 3 a 4 da reserva). O 3.8 Flash já estourou 2 vezes e o Flash-Lite cobriu.
- Compilado da semana: menos de 3 debates por causa do teste, pula calado. O YouTube não dá a porcentagem assistida ao robô. +5 testes; falta ver a primeira no Actions.

## 31/12/2026 — legendas sem aviso de IA
- Pedido do Igor: saiu "Vídeo narrado por IA" / "narração por IA" dos debates, das perguntas do dia a dia, das histórias e dos debates da semana. A história continua dizendo que é fictícia.
- A marcação oficial de IA continua ligada no TikTok e no YouTube. No Instagram e no Facebook o robô não manda marcação: a frase era o único aviso.
- Vale para tudo o que for publicado daqui em diante; o que já está no ar ou agendado no Buffer não muda.

## 31/12/2026 — tela dos vídeos longos sem "narração por IA"
- Pedido do Igor: a frase saiu da tela dos vídeos longos, como já tinha saído das legendas. A marcação oficial de IA do YouTube continua ligada.

## 31/12/2026 — tela sem "Imagem gerada por IA"
- Pedido do Igor: a imagem de IA agora mostra "Imagem ilustrativa".
- O revisor não cobra mais a frase, mas continua barrando rosto que parece real em imagem de IA (reconhece pela falta do autor).
- A marcação oficial de IA continua ligada no TikTok e no YouTube. No Instagram e no Facebook não há mais aviso de IA nenhum vindo do robô.

## 31/12/2026 — piloto "Dirigir de chinelo dá multa?" (prévia, não publicado)
- Pedido do Igor: testar no `sou_obrigado` o estilo de um reel (só o estilo): mascote juiz, cada regra vira uma demonstração, o cenário do começo volta no fim. Mascote: uma balança com rosto.
- Tudo em `testes/piloto-chinelo/` (fora do Git): roteiro, cena 3D e vídeo de 59,7 s. Nada mudou no robô.
- Lei conferida no Planalto e no CETRAN-GO. Falta a ficha 734-00 do manual em vigor (gov.br em manutenção) e a voz do Gemini (a da prévia é a do Windows).

## 31/12/2026 — "Teste da regra": o formato da balança-juíza entra no rodízio das histórias
- Pedido do Igor ("gostei do formato, pode add como mais uma variação"). 5º template: a IA escreve o tema, o código confere e o robô filma em 3D (`robo/juiza.js`, `historias/juiza3d.js`).
- Cada veredito também passa pela checagem da lei, não só o artigo. Falhou a filmagem: a mesma história sai em 2D e avisa no Telegram.
- A ideia do chinelo saiu da lista `sou_obrigado` e abre a lista nova (`historias/banco.yml`). Fica fora do teste das curtas.
- Falta: medir o tempo da filmagem no GitHub (Actions → "Teste de voz da história" → `balanca`). Passou de 40 min previstos, o robô desiste e faz em 2D.
