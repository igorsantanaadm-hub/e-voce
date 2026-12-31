// 🎙️ Narração (Gemini, com o Kokoro de reserva). Peça da fábrica (github.com/igorsantanaadm-hub/fabrica, pasta robos/). Mude lá, não aqui: veja o robos/README.md de lá.
module.exports = require('fabrica/robos/voz')(require('./comum'), {
  cotas: require('./cotas'),
  // o jeito de falar do E Você? (vale quando o config.yml não tem voz_gemini_estilo)
  estilo: 'Narre em português do Brasil, como apresentador de telejornal, voz firme e neutra, ritmo ágil de boletim de notícias, ' +
    'sem dramatizar. Faça uma pausa curta entre as notícias.',
});
