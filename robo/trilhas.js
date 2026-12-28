// 🎵 Trilhas do E Você?: só músicas próprias, compostas por código (as 2 primeiras no Robô Jararaca; as outras no
// robo/compor.js, com a paleta do canal em config.yml → trilhas), sem direito de terceiros.
// A lista fica em assets/trilhas/catalogo.json. O vídeo sorteia uma, sem repetir as últimas.
const fs = require('fs');
const path = require('path');
const c = require('./comum');

const PASTA = path.join(c.RAIZ, 'assets', 'trilhas');
const CATALOGO = path.join(PASTA, 'catalogo.json');

const lerCatalogo = () => c.lerJson(CATALOGO, []) || [];

// sorteia uma trilha que exista na pasta, evitando as últimas usadas (puro, testável)
// 28/12/2026, veio do Giro 60: com a biblioteca do robo/compor.js, evita as últimas 5 (eram 3, com só 2 trilhas elas alternavam)
const EVITAR_ULTIMAS = 5;
function sortearTrilha(catalogo, ultimas = [], aleatorio = Math.random) {
  const disponiveis = catalogo.filter(t => fs.existsSync(path.join(PASTA, t.arquivo)));
  if (!disponiveis.length) return null;
  const evitar = new Set(ultimas.slice(-Math.min(EVITAR_ULTIMAS, disponiveis.length - 1)));
  const opcoes = disponiveis.filter(t => !evitar.has(t.arquivo));
  const lista = opcoes.length ? opcoes : disponiveis;
  return lista[Math.floor(aleatorio() * lista.length)];
}
// últimas trilhas usadas, pelo registro dos vídeos
const ultimasUsadas = () => c.lerJsonl(c.ARQ.videos).filter(v => v.trilha).map(v => v.trilha);

module.exports = { PASTA, CATALOGO, lerCatalogo, sortearTrilha, ultimasUsadas };
