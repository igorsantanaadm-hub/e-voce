# 🗣️ Robô E Você?

Os temas que dividem o Brasil, com dados e fontes. Aqui o debate é seu: discorde à vontade.

1. **16h37** — o robô lê o noticiário (g1, Agência Brasil, Câmara, Senado, Google News) e a IA escolhe o tema do dia que
   rende o melhor debate (ex.: os 55 dias de recesso de deputados e senadores).
2. O tema é checado em 2 veículos independentes (ou fonte oficial), com os argumentos e os dados de **cada lado**.
3. Vira um vídeo de 40 a 70 s em partes: o fato, quem defende, quem critica, e a pergunta "E você?".
4. O **editor automático** (`robo/revisor.js`) confere, manda produzir, assiste o vídeo e agenda para **19h**:
   Instagram e Facebook pela Meta, YouTube e TikTok pelo Buffer. O Igor só recebe os avisos no Telegram.

**História do dia (12h):** além do debate, o robô faz uma história inventada e desenhada por ele mesmo, em rodízio entre
3 formatos: "Quem está errado?", "E se fosse você?" e "Na minha cidade…". A IA escreve, o editor confere e o vídeo sai às 12h.
Para desligar: `config.yml → historias: ativo: false`.

**Pauta sob encomenda:** mande `/pauta <tema>` no Telegram (ou rode "Pauta sob encomenda" na aba Actions). O robô faz um
debate com esse tema pelo mesmo caminho (triagem, checagem dos dois lados, roteiro, editor automático) e ele entra na
primeira edição das 19h livre a partir de amanhã (o debate de hoje continua). Se o tema não passar, o robô explica o motivo no Telegram.

Para ligar: `docs/configurar.md`. Regras e arquitetura: `CLAUDE.md`. Cotas grátis: `docs/custos.md`.

Testes (sem internet e sem chaves): `npm test`.
