// 📲 Instagram e Facebook (API da Meta). Peça da fábrica (github.com/igorsantanaadm-hub/fabrica, pasta robos/). Mude lá, não aqui: veja o robos/README.md de lá.
// Uso manual: node robo/meta.js teste → diz se o token vale e que contas ele enxerga (NÃO publica nada).
module.exports = require('fabrica/robos/meta')(require('./comum'), {
  buffer: () => require('./buffer'),
  legenda: pauta => require('./regras').legendaRede(pauta, 'instagram'),
});
if (require.main === module) module.exports.linhaDeComando();
