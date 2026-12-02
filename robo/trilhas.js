// 🎵 Trilhas do E Você?: só músicas próprias (compostas por código no Robô Jararaca, sem direito de terceiros).
// A lista fica em assets/trilhas/catalogo.json. O vídeo sorteia uma, sem repetir as últimas.
const fs = require('fs');
const path = require('path');
const c = require('./comum');

const PASTA = path.join(c.RAIZ, 'assets', 'trilhas');
const CATALOGO = path.join(PASTA, 'catalogo.json');

const lerCatalogo = () => c.lerJson(CATALOGO, []) || [];

// sorteia uma trilha que exista na pasta, evitando as últimas usadas (puro, testável)
function sortearTrilha(catalogo, ultimas = [], aleatorio = Math.random) {
  const disponiveis = catalogo.filter(t => fs.existsSync(path.join(PASTA, t.arquivo)));
  if (!disponiveis.length) return null;
  const evitar = new Set(ultimas.slice(-Math.min(3, disponiveis.length - 1)));
  const opcoes = disponiveis.filter(t => !evitar.has(t.arquivo));
  const lista = opcoes.length ? opcoes : disponiveis;
  return lista[Math.floor(aleatorio() * lista.length)];
}
// últimas trilhas usadas, pelo registro dos vídeos
const ultimasUsadas = () => c.lerJsonl(c.ARQ.videos).filter(v => v.trilha).map(v => v.trilha);

module.exports = { PASTA, lerCatalogo, sortearTrilha, ultimasUsadas };
