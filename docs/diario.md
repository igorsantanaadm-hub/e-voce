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
