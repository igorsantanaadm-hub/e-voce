# Custos e limites grátis — E Você?

Tudo no plano grátis, sem cartão. **Atenção:** várias cotas são **por conta**, não por robô: o E Você? divide
com o Jararaca e o Sabia Não? tudo o que usa a mesma conta ou a mesma chave. Estimativas para 1 vídeo por dia (02/12/2026).

| Serviço | Plano | Limite grátis | Uso estimado do E Você? | Anotado em |
|---|---|---|---|---|
| Telegram (bot próprio) | grátis | sem limite prático | — | 24/11/2026 |
| Gemini (texto) | grátis, chave compartilhada | cota por minuto e por dia do modelo | ~12 chamadas por edição (triagem, até 8 checagens, roteiro, revisão) + agente revisor 1 a 7 (leitura final; cada correção = roteiro + revisão + leitura) ≈ 27 a 40/dia; e o revisor ASSISTE cada vídeo (1 chamada com o vídeo + 1 a mais se refizer) | 30/11/2026 |
| Gemini TTS (voz principal) | grátis, mesma chave | cota não publicada (relatos de ~10 pedidos/dia) | formato balança (08/12/2026): **3 por debate** (narradora + 1 voz por lado), mais as repetições se o editor refizer; se acabar, o Kokoro grava | 24/11/2026 |
| Gemini (arquivos: vídeo para o revisor) | grátis, mesma chave | até 20 GB guardados por projeto, cada arquivo some em 48 h (o robô apaga na hora) | 2 a 4 vídeos/dia de ~1 min (vídeo conta ~300 tokens por segundo na cota de texto) | 30/11/2026 |
| **Groq** (reserva da IA) | grátis, sem cartão (console.groq.com) | por modelo: ~30 pedidos/min, 1.000/dia, 8.000 tokens/min, 200 mil tokens/dia (gpt-oss-120b; dez/2026) | só quando o Gemini falha: até ~40 chamadas no dia ruim; quadros do vídeo: 1 chamada por notícia (qwen3.8-27b, 3 imagens) | 01/12/2026 |
| Kokoro (voz reserva) | grátis (licença Apache) | roda no servidor do Actions (modelo em cache) | reserva do debate e, desde 09/12/2026, das histórias | 24/11/2026 |
| **Tavily** (busca das matérias) | grátis | **1.000 créditos/mês por conta** | 1 a 2 créditos por notícia checada, até 10 por edição ≈ **300 a 500/mês**; em dia fraco as rodadas extras checam até +16 (01/12/2026) | 24/11/2026 |
| **GitHub Actions** | grátis (repo **público**: sem limite de minutos) | **2.000 min/mês por conta, somando todos os robôs** | pautas ~4 min × 2, produção ~6 min × 2, cliques ~1 min × ~12, segurança 8/dia ≈ **900 a 1.200 min/mês** | 24/11/2026 |
| Pexels / Pixabay (fotos) | grátis, mesmas chaves do Jararaca | Pexels: 200 pedidos/hora; Pixabay: 100 por minuto | ~5 a 10 por vídeo | 24/11/2026 |
| Google News e feeds RSS | grátis, sem chave | o Google recusa muitos pedidos juntos (por isso o robô espera 1,5 s entre os feeds) | 12 feeds × 2 | 24/11/2026 |
| Meta Graph API (Reels) | grátis, app do Jararaca | 50 publicações por 24 h por conta | 2 por dia | 24/11/2026 |
| Cloudflare Workers (recepção) | grátis, mesma conta | 100 mil chamadas/dia | algumas dezenas | 24/11/2026 |
| Buffer (YouTube e TikTok) | Free | 3 canais por organização; 10 posts na fila por canal | 2 posts por dia por rede; **YouTube: só 1 por dia** (recusa do Buffer vista em 25/12/2026) | 26/12/2026 |
| Envio direto ao YouTube (YouTube Data API) | grátis, sem cartão | 100 envios por dia | vídeos curtos (2 por dia) e o longo de domingo | 26/12/2026 |
| YouTube Data API v3 (inscritos do canal) | grátis, sem cartão (chave YOUTUBE_API_KEY) | 10.000 unidades/dia | 1 consulta por dia | 04/12/2026 |
| YouTube Data API v3 (envio dos debates da semana, OAuth) | grátis, sem cartão (app próprio no Google Cloud, `YOUTUBE_CLIENT_*` e `YOUTUBE_REFRESH_TOKEN`) | 100 envios/dia; 10.000 unidades/dia (cada envio ~1.600) | 1 envio por semana + 2 consultas; no domingo também 2 a 5 chamadas de texto ao Gemini e 3 pedidos de voz (a voz do dia já gasta 3 dos ~10) | 16/12/2026 |
| Vídeo longo em tela cheia (`semana.montagem: palco`, Gemini texto) | mesma chave do Gemini, grátis | cota do dia do gemini-3.6-flash (pequena; acabou, usa o modelo de sempre) | ~20 a 30 pedidos por domingo; ~70 min de Actions; não usa foto nem imagem da Cloudflare | 25/12/2026 |
| **Gemini TTS das histórias** (`gemini-3.8-flash-tts` e, de reserva, `gemini-3.8-flash-lite-tts`: modelos só delas) | grátis, mesma chave; no plano grátis o Google usa o texto para melhorar os produtos | não publicado; o Google diz que os limites "variam por modelo" (não deixa claro se a cota é separada da do debate; o número aparece no AI Studio) | 1 pedido por voz: 3 a 4 por história (teto `historias.voz_gemini_max_pedidos: 4`); se falhar, a história inteira vai no Flash-Lite (mais 3 a 4) e, se ele falhar, no Kokoro | 09/12/2026 |
| Voz do Edge (edge-tts) | grátis, sem conta e sem chave; termos não deixam claro o uso comercial | não publicado | **fora da produção desde 09/12/2026**; volta só com `historias.voz_motor: edge` | 05/12/2026 |
| Histórias desenhadas (Pillow, fontes Noto) | grátis, roda no servidor | — | Gemini: 2 a 6 chamadas/dia (escrever, revisar, assistir; até 3 tentativas); Tavily: 1 crédito no dia do "na minha cidade"; Actions: ~3 min (escrever) + ~8 min (desenhar) por dia | 05/12/2026 |

## Os dois limites que apertam

1. **Minutos do GitHub.** Os três robôs juntos podem passar de 2.000 por mês. Confira em GitHub → foto →
   Settings → Billing and plans → Usage antes de ligar o E Você? e de novo depois de uma semana.
   Repositório **público** não gasta minutos (mas o histórico de pautas fica visível; segredos continuam protegidos).
2. **Tavily.** Se o E Você? usar a mesma chave do Jararaca e do Sabia, os três somados podem passar de 1.000 créditos.
   Saída grátis: uma conta Tavily só do E Você? (um e-mail novo seu) e o segredo
   `TAVILY_API_KEY` deste repositório com a chave nova.
3. **faster-whisper (29/12/2026, legenda das histórias).** Grátis, sem conta e sem chave: roda no servidor do GitHub (modelo "base", ~145 MB, guardado no cache). Gasta cerca de 1 min do Actions por história.
4. **Teste das 19h (01 a 14/01/2027).** 2 histórias por dia: ~6 a 8 pedidos de voz (+3 a 4 no dia de repor a reserva), no lugar dos 3 do debate; o texto cai, porque a história não checa notícias. O maior dia de dezembro teve 17 pedidos de voz e 104 de texto e coube. Tavily gasta menos.
