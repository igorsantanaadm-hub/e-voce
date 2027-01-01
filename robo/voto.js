// 🗳️ O PEDIDO DE COMENTÁRIO (28/12/2026, pedido do Igor): o vídeo termina com "Comenta PAGO ou NÃO PAGO".
// Por quê: a palavra já é a opinião da pessoa. "Comenta aí", "A ou B" e palavra-isca ("comenta QUERO") não dizem nada.
// Usado pelas histórias (robo/historias.js) e pela pergunta do dia a dia (robo/diaadia.js). O debate de notícia segue com SIM ou NÃO.
// Regras: um pedido só no vídeo; o pedido de mandar ou marcar alguém fica só na legenda. Quem escreve o pedido é o código.
// Tudo aqui é puro (testável sem internet).
const MAX_PALAVRA = (require('../historias/catalogo.json').limites || {}).palavra_voto || 14;   // letras de cada opção, para sair grande na tela
const GENERICAS = ['SIM', 'NÃO', 'NAO', 'A', 'B', 'C', '1', '2', 'EU', 'QUERO'];
const CONVITE = 'Manda pra quem ia escolher o outro lado.';

const limpa = t => String(t || '').replace(/\s+/g, ' ').trim();
const { limparTexto } = require('./redator');   // acento que a IA esqueceu ("nao" → "não")
// "Nao pago." → "NÃO PAGO"
const palavra = t => limparTexto(limpa(String(t || '').replace(/["'“”*.,!?:;]/g, ' ')).toLocaleLowerCase('pt-BR')).toLocaleUpperCase('pt-BR');

// O que está errado com as opções (lista vazia = pode usar)
function problemas(opcoes) {
  const op = (opcoes || []).map(palavra).filter(Boolean), p = [];
  if (op.length !== 2) return ['a pergunta final precisa de 2 opções'];
  if (op[0] === op[1]) p.push('as 2 opções do voto são iguais: "' + op[0] + '"');
  for (const o of op) {
    if (o.length > MAX_PALAVRA) p.push('opção do voto longa demais (até ' + MAX_PALAVRA + ' letras): "' + o + '"');
    if (GENERICAS.includes(o)) p.push('opção do voto genérica: "' + o + '". Use a escolha da pessoa, como "PAGO" e "NÃO PAGO"');
  }
  return p;
}

// ['a', 'b', 'c'] → "a, b ou c"
const lista = op => op.length < 2 ? op.join('') : op.slice(0, -1).join(', ') + ' ou ' + op[op.length - 1];
// O pedido falado: "Comenta pago ou não pago." Em minúsculas, para a voz não soletrar; nome de personagem fica como é.
const pedidoFalado = (opcoes, nomes = false) => 'Comenta ' + lista(nomes ? opcoes : opcoes.map(o => o.toLocaleLowerCase('pt-BR'))) + '.';
const pedidoEscrito = opcoes => 'Comenta ' + lista(opcoes.map(o => o.toLocaleUpperCase('pt-BR')));

// Tira da pergunta o pedido que a IA escreveu ("Comenta aí.", "..., comenta!"): o do código entra no lugar
function semPedido(fala) {
  const frases = limpa(fala).match(/[^.!?…]+[.!?…]*/g) || [];
  return limpa(frases.filter(f => !/^\s*(e\s+)?coment[ae]\b/i.test(f)).join(' ').replace(/,\s*coment[ae]\b(\s+(aí|aqui))?\s*[.!…]*$/i, '.'));
}

// O pedido de mandar ou marcar alguém (só na legenda). Fora do jeito certo? Usa o padrão.
function convite(t) {
  const x = limparTexto(limpa(String(t || '').replace(/[.!\s]+$/, '')));
  const serve = /^(manda|marca)\s+(pra|para|quem|aquel[ea]|[oa])\s/i.test(x) && x.length <= 80 && !/coment|@|https?:|[.!?]/i.test(x);
  return serve ? x + '.' : CONVITE;
}

module.exports = { MAX_PALAVRA, CONVITE, palavra, problemas, lista, pedidoFalado, pedidoEscrito, semPedido, convite };
