# Ligar o E Você? (passo a passo, uma vez só)

Tempo: cerca de 1 hora. Tudo grátis. Os segredos ficam em **GitHub → repositório evoce → Settings →
Secrets and variables → Actions → New repository secret** (nome exatamente como está aqui, valor sem espaço no fim).

## 1. Segredos que você copia dos outros robôs (mesmo valor)

| Segredo | De onde |
|---|---|
| `GEMINI_API_KEY` | mesma chave do Sabia/Jararaca (Google AI Studio) |
| `TAVILY_API_KEY` | ⚠️ de preferência uma conta Tavily **nova**, só do E Você? (ver `docs/custos.md`) |
| `PEXELS_API_KEY` e `PIXABAY_API_KEY` | mesmas do Jararaca (fotos) |
| `CF_ACCOUNT_ID` e `CF_WORKERS_TOKEN` | mesmos do Sabia (Cloudflare) |
| `GROQ_API_KEY` | reserva da IA (01/12/2026): console.groq.com → API Keys → Create API Key (grátis, sem cartão). Sem ele, o robô segue só com o Gemini |

## 2. Segredos novos, só do E Você?

| Segredo | Como conseguir |
|---|---|
| `TELEGRAM_TOKEN` | o token do bot do E Você? (@BotFather → seu bot → API Token) |
| `TELEGRAM_CHAT_ID` | mande /start para o bot do E Você?; o número é o mesmo do seu chat com os outros bots |
| `META_TOKEN` | token da **Página do E Você?** — `docs/meta.md`, parte 1 (marque também as Páginas antigas!) |
| `ROBO_PAT` | token do GitHub só com acesso ao repositório **evoce** — `docs/meta.md`, parte 2 |
| `ROBO_WORKER_SECRET` | uma senha nova inventada, 30+ letras e números, sem espaço — `docs/meta.md`, parte 2 |
| `BUFFER_API_KEY` | chave da conta do Buffer **onde estão conectados o YouTube e o TikTok do E Você?**. Há mais de uma conta no Buffer: não copie a de outro robô sem conferir. Na conta certa: Buffer → Settings → API → gerar chave. Sem ela, nada vai para o YouTube nem para o TikTok |

## 3. Testes, nesta ordem (aba Actions → escolher → Run workflow)

1. **Teste do Telegram** → chega "👋 Olá, sou o Robô E Você?" com a edição das 19h.
2. **Teste da Meta** → chega "✅ Meta conectada" com o nome da Página **E Você?** (se vier outra Página, o token está errado).
3. **Instalar a recepção (Cloudflare)** → no log, confira a linha **Bot: @…** com o bot **do E Você?**.
4. **Teste do Buffer** → lista os canais da conta do Buffer dessa chave. Confira que aparecem o TikTok e o YouTube **do E Você?**
   (se aparecerem canais de outro robô, a chave é da conta errada). Anote o nome exato de cada um e escreva em
   `config.yml → buffer_auto` (ex.: `tiktok: "nome exato"`, `youtube: "nome exato"`).
   ⚠️ Com `buffer_auto` vazio **e** `buffer_manual: []`, o YouTube e o TikTok **não recebem nada**. Para mandar o pacote
   manual enquanto o automático não está ligado, ponha as redes em `buffer_manual` (ex.: `[tiktok, youtube]`): você sobe
   no Buffer e toca em "✅ Agendado no Buffer".
5. **Pautas da edição** → Run workflow: gera um giro agora (para a próxima edição); o editor automático aprova, produz e agenda sozinho.
   Depois do primeiro vídeo, rode **Amostras de voz** para escolher a voz.

## 4. Antes de deixar no automático
- Confira os **minutos do GitHub** (Settings → Billing → Usage): repositório público não gasta minutos; confira se ele está mesmo público.
- O Instagram e a Página do E Você? precisam estar ligados (conta profissional).
- Na primeira publicação, confira no app se apareceu o rótulo de IA da Meta; se não, marque à mão.

## Dia a dia
- **~16h40**: o editor automático escolhe o tema, aprova, produz e agenda o vídeo para 19h. Você só recebe os avisos.
- Se algo travar, o aviso chega no Telegram com o nome do passo; as repescagens das 17h17 e 17h47 tentam de novo.
- **21h37**: resumo do dia.
- Freio de emergência: `config.yml → revisor: desligado` (aí os botões ✅ voltam a esperar você).
