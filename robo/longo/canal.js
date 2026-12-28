// ⚖️ O que é só do E VOCÊ? no vídeo longo em tela cheia: cores, regras, a balança do cartão e a pergunta de cada debate.
// O canal NUNCA toma lado: os dois lados têm o mesmo cenário, o mesmo tipo de efeito e o mesmo cartão (quem garante é o código, em ajustar).
const { COR } = require('../visual');
const EST = { escuro: COR.noite, ouro: COR.amarelo, lacre: '#7B3FE4', agua: '#33195A', claro: COR.cinza, a: '#3A86FF', b: '#F77F00', fonte_titulo: 'Archivo' };

// Fora: peça que dá opinião (carimbo bom/ruim), inventa fala (balão) ou proporção (multidão, barras, termômetro); rosto com
// expressão; bicho que vira ofensa quando fica no lugar de uma pessoa.
const PROIBIR = { especiais: ['selo', 'balao', 'multidao', 'barras', 'termometro'],
  figuras: /(^|-)(name-badge|grinning|smiling|slightly-smiling|laughing|clown|goblin|ogre|devil|imp|alien|robot|poo|ghost|zombie|vampire|thumbs|money-mouth|angry|pouting|frowning|crying|nauseated|vomiting|sneezing|hugging|winking|tongue|zany|star-struck|partying|cowboy|disguised|nerd|monocle|see-no|hear-no|speak-no|monkey|gorilla|orangutan|banana|rat|pig|snake|donkey|supervillain|crown|drunk|kiss|lipstick)(-|$)/ };
const REGRAS = `- É um canal de DEBATE que NUNCA toma lado. Cada debate tem o fato, quem DEFENDE, quem CRITICA e a pergunta. A imagem mostra o ARGUMENTO de quem fala, com a mesma seriedade e a mesma força para os dois lados.
- Nunca deixe um lado bonito e o outro feio: nada de monstro, sujeira, escuridão, fogo ou alarme para um lado só. Sem piada, ironia ou deboche.
- NUNCA político, partido, bandeira, cor ou símbolo de partido, nem figura parecida com pessoa real. Instituição = classical-building; povo = busts-in-silhouette; profissões (office-worker, teacher, farmer, health-worker) quando a fala fala delas.
- Nada de bicho no lugar de gente. Religião, raça, gênero e origem não viram figura.
- grafico só quando a fala diz que algo subiu ou caiu. contador e calendario só com o número dito na fala.
- Cenários de lugares reais: cidade, dia, sala, laboratorio, por_do_sol. Assunto abstrato (lei, imposto): quadro ou raios. Nada de fundo_mar ou espaco.`;

const limpo = s => String(s || '').replace(/\*/g, '').trim();
const LADO = { fato: ['O fato', COR.amarelo, 'meio'], a: ['Quem defende', EST.a, 'a'], b: ['Quem critica', EST.b, 'b'], pergunta: ['E você?', '#7B3FE4', 'meio'] };
function ficha(tipo, cena, reg) {
  const n = new Set(reg.roteiro.cenas.map(x => x.noticia)).size;
  if (tipo === 'gancho') return { etiqueta: 'Debates da semana', lado: 'meio', numero: n + ' temas', texto: 'Os dois lados, com dados', fonte: 'Semana de ' + (reg.semana || '') };
  if (tipo === 'fechamento') return { etiqueta: 'Agora é com você', lado: 'meio', texto: 'Comenta o número do debate + SIM ou NÃO', fonte: 'Narração por IA · desenhos ilustrativos' };
  const [etiqueta, cor, lado] = LADO[cena.papel] || LADO.fato, lados = cena.papel === 'a' || cena.papel === 'b';
  return { etiqueta, cor, lado, numero: lados ? limpo(cena.destaque) : '', texto: lados ? limpo(cena.rotulo_valor) : '', fonte: limpo(cena.fonte_tela) ? 'Fonte: ' + limpo(cena.fonte_tela) : '' };
}
// a pergunta do dia fica no topo o debate inteiro (como no vídeo do dia)
const tituloDoCapitulo = cena => limpo(cena.pergunta_curta) || limpo(cena.capitulo);
// "E você?": a pergunta grande com SIM e NÃO é escrita pelo código
const quadro = cena => (cena.papel === 'pergunta' ? { tipo: 'pergunta', cenario: 'raios', pergunta: limpo(cena.pergunta_debate || cena.pergunta_curta), comenta: cena.comenta || 'Comenta SIM ou NÃO' } : null);

// Equilíbrio na imagem (puro, testável): cada cena de quem critica usa o cenário da cena de mesma ordem de quem defende, e
// nenhum dos dois lados tem efeito que assusta (escurecer, perigo, fumaça...) nem câmera tremendo, sinal de alerta ou figura caindo.
const ASSUSTA = ['perigo', 'escurece', 'lava', 'fumaca', 'cinzas', 'esquenta', 'gela', 'chuva', 'confete', 'brilhos'];
const ALERTA = /(^|-)(warning|cross|prohibited|no|stop|siren|police|collision|bomb|fire|lock|chains|broken)(-|$)/;
function ajustar(receitas, linha) {
  const doLado = {};
  linha.forEach((x, i) => { const r = receitas[i]; if (!r || !['a', 'b'].includes(x.papel)) return;
    r.efeitos = (r.efeitos || []).filter(f => !ASSUSTA.includes(f.tipo)); if (r.camera && r.camera.faz === 'treme') delete r.camera; delete r.cenario_depois;
    const calmos = (r.elementos || []).filter(e => !ALERTA.test(e.peca || '')); if (calmos.length) r.elementos = calmos;
    (r.elementos || []).forEach(e => (e.acoes || []).forEach(a => { if (['tomba', 'treme', 'foge', 'some', 'encolhe', 'gira'].includes(a.faz)) a.faz = 'balanca'; }));
    const L = doLado[x.noticia] = doLado[x.noticia] || { a: [], b: [] }; L[x.papel].push(r);
    if (x.papel === 'b' && L.a.length) r.cenario = L.a[(L.b.length - 1) % L.a.length].cenario; });
  return receitas;
}
module.exports = { EST, PROIBIR, REGRAS, ficha, quadro, tituloDoCapitulo, ajustar };
