# Publicar e agendar no Instagram e no Facebook (passo a passo)

Tudo grátis, sem cartão. São duas partes, e cada uma você faz uma vez só:
1. **Token da Meta**: deixa o robô publicar na Página e no Instagram do E Você? (~10 min).
2. **Recepção na Cloudflare**: os cliques chegam na hora e o agendamento publica no minuto marcado (~10 min).

Depois disso, todo vídeo aprovado traz os botões **📤 Publicar agora** e **🕗 Agendar**.
YouTube e TikTok vão pelo Buffer (pacote manual até você ligar o automático em `config.yml → buffer_auto`).

---

## Parte 1 — Token da Meta (mesmo app do Jararaca)

> ⚠️ **Cuidado com o Jararaca:** quando a Meta perguntar quais Páginas e contas do Instagram o app pode usar,
> deixe marcadas **todas**: Jararaca, Sabia Não? **e** E Você?. Se desmarcar uma, aquele robô para de publicar.

1. Abra <https://developers.facebook.com/tools/explorer> (Explorador da Graph API).
2. À direita, em **Aplicativo da Meta**, escolha o app do Jararaca. Em **Usuário ou Página**, deixe **Token do usuário**.
3. Em **Permissões**, adicione: `pages_show_list`, `pages_read_engagement`, `pages_manage_posts`,
   `instagram_basic`, `instagram_content_publish`, `business_management`,
   `instagram_manage_insights` e `read_insights` (estas duas para as métricas: sem elas o relatório fica sem Instagram e Facebook).
4. Clique em **Generate Access Token**. Na janela da Meta, clique em **Editar acesso** e marque as Páginas
   **E Você?**, **Jararaca** e **Sabia Não?** e as contas do Instagram de todas. Conclua.
5. Clique no **ⓘ** ao lado do token → **Abrir na ferramenta de token de acesso** → botão **Estender token de acesso**
   (no fim da página). Copie o token longo que aparece.
6. Volte ao Explorador, cole o token longo no campo **Token de acesso**, escreva no campo de consulta
   `me/accounts?fields=name,access_token,instagram_business_account` e clique em **Enviar**.
7. Na resposta, ache o bloco com `"name": "E Você?"` e copie o valor de **`access_token`** dele
   (é o token de Página: começa com `EAA` e não vence).
7b. **Confira antes de gravar:** cole o token em <https://developers.facebook.com/tools/debug/accesstoken>.
   O campo **"Expira"** tem de dizer **"Nunca"**. Se mostrar data, ele saiu de um token curto: refaça a partir do
   passo 5 e, no passo 6, cole o token **estendido** antes de rodar `me/accounts`. (Em 22/11 um token com data
   venceu em poucas horas e a publicação agendada falhou.)
8. No GitHub: repositório **evoce** → **Settings** → **Secrets and variables** → **Actions** →
   **New repository secret**. Nome: `META_TOKEN`. Valor: o token do passo 7. **Add secret**.
9. Aba **Actions** → **Teste da Meta (Instagram e Facebook)** → **Run workflow**. Chega no Telegram
   "✅ Meta conectada" com o nome da Página e o @ do Instagram. Nada é publicado nesse teste.

Se o teste disser que o token "não é um token de Página com Instagram ligado": o Instagram do E Você?
precisa ser conta **profissional** (Criador de conteúdo ou Empresa) e estar ligado à Página no Facebook
(Configurações da Página → Contas vinculadas → Instagram).

---

## Parte 2 — Recepção na Cloudflare (igual à do Jararaca, mas instalada por um botão)

São três segredos no GitHub e um clique. Todos em **evoce → Settings → Secrets and variables → Actions → New repository secret**.

**1. `CF_WORKERS_TOKEN`: licença para o GitHub publicar o Worker**
- Abra <https://dash.cloudflare.com/profile/api-tokens> → **Create Token**.
- Ao lado de **Edit Cloudflare Workers**, clique em **Use template**.
- Em **Account Resources**, escolha a sua conta. Em **Zone Resources**, deixe **All zones**.
- **Continue to summary** → **Create Token** → copie e grave no GitHub como `CF_WORKERS_TOKEN`.

**2. `ROBO_PAT`: licença para o Worker chamar o robô**
- GitHub → sua foto → **Settings** → **Developer settings** → **Personal access tokens** → **Fine-grained tokens** → **Generate new token**.
- Nome: `evoce-worker`. Expiração: a maior que aceitar (**anote a data**: quando vencer, os cliques voltam a esperar a rodada de 3 em 3 horas).
- **Repository access** → **Only select repositories** → **evoce** (só ele: cada robô tem o seu).
- **Permissions** → **Repository permissions** → **Contents: Read and write**.
- **Generate token** → copie e grave como `ROBO_PAT`.

**3. `ROBO_WORKER_SECRET`: senha entre o robô e o Worker**
- Invente um texto longo, só com letras e números, **sem espaços**, com pelo menos 30 caracteres
  (ex.: misture letras e números à vontade). Grave como `ROBO_WORKER_SECRET`. Não precisa anotar.

**4. Instalar**
- Aba **Actions** → **Instalar a recepção (Cloudflare)** → **Run workflow** (deixe "instalar") → **Run workflow**.
- Em 1 a 2 minutos chega no Telegram: "✅ Recepção instalada".
- Teste: toque em qualquer botão de uma pauta. Aparece "⏳ recebido" na hora, e a resposta chega em 1 a 2 min.

Se der erro "não achei o endereço do Worker": abra **Workers & Pages** uma vez no painel da Cloudflare
(ela cria o seu endereço `…workers.dev`) e rode o passo 4 de novo.

**Publicar pela Cloudflare** (22/12/2026): a instalação copia o `META_TOKEN` para a Cloudflare e confere se ele funciona
(passo "Conferir o token da Meta na Cloudflare"). Trocou o `META_TOKEN` no GitHub? Rode "Instalar a recepção" de novo.

**Desligar** (voltar ao jeito antigo): mesmo workflow, escolhendo **desinstalar**.

---

## Como fica no dia a dia
- Vídeo chega → **✅ Aprovar vídeo** → vem a legenda exata e os botões **📤 Publicar agora** · **🕗 Agendar**.
- **🕗 Agendar**: 📅 horário da edição deste giro (7h30 ou 18h30, do `config.yml → edicoes`), 🌅 7h30, 🌆 18h30,
  ⌨️ outro ("hoje 8h", "19h") ou ✖️ cancelar. Horário depois da validade do giro é recusado (notícia velha).
- No minuto marcado, a Cloudflare acorda o robô e ele publica nas duas redes. Chega "🚀 no ar" com os links.
- Se a publicação falhar, ele tenta de novo em 20 min (até 3 vezes) e avisa.
- O resumo das 21h37 mostra quantos estão agendados.
- Se o robô estiver produzindo um vídeo na hora marcada, a publicação espera ele terminar (alguns minutos).
- A legenda leva as manchetes, os veículos de cada notícia e o aviso de IA. Na primeira publicação, confira no app se a Meta mostrou o
  rótulo "Informações de IA"; se não, dá para marcar à mão no post.
