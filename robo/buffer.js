// 📲 Buffer (TikTok e reserva do YouTube). Peça da fábrica (github.com/igorsantanaadm-hub/fabrica, pasta robos/). Mude lá, não aqui: veja o robos/README.md de lá.
// Uso manual: node robo/buffer.js teste → lista os canais e confere o link público (NÃO publica nada).
const c = require('./comum');
module.exports = require('fabrica/robos/buffer')(c, {
  agente: 'robo-evoce', workerUrl: 'ROBO_WORKER_URL', workerSegredo: 'ROBO_WORKER_SECRET',
  categoria: '25',   // Notícias e política
  guardado: () => require('./guardado'),
  arquivoTeste: require('path').join(c.RAIZ, 'assets', 'trilhas', 'catalogo.json'),
});
if (require.main === module) module.exports.linhaDeComando();
