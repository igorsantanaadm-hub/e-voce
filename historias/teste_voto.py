"""Teste da tela final do voto (12/12/2026, auditoria item 5): nenhuma opção sai cortada e o texto cabe no cartão.

Em 05 e 07/12 saíram "ENTREGAR PRO MOT", "POSTAR NA INTERN" e "DINHEIRO DE VOLT". O código que confere a IA já
limita a opção a 24 letras sem partir palavra (robo/historias.js → cortarNaPalavra, testado no npm test). Aqui o teste
é do DESENHO: a tela final de cada modelo é desenhada de verdade e cada cartão tem de mostrar o texto INTEIRO, em até
2 linhas, sem passar da borda do cartão.

Roda pelo npm test (robo/teste.js) quando o Pillow existe (no GitHub: workflows que desenham histórias).
Uso direto:  python historias/teste_voto.py   → imprime "ok" ou o problema e sai com erro.
"""
import os, sys, types

AQUI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, AQUI)
# o motor importa o edge_tts (a voz antiga); para desenhar a tela do voto ele não é usado
if "edge_tts" not in sys.modules:
    try:
        import edge_tts  # noqa: F401
    except ImportError:
        sys.modules["edge_tts"] = types.ModuleType("edge_tts")

import render  # noqa: E402
from PIL import Image, ImageDraw  # noqa: E402

# cada chamada a caber() durante o desenho fica anotada: texto, largura e altura do espaço, fonte e linhas escolhidas
CHAMADAS = []
_caber = render.caber
def caber_anotado(texto, larg, alt, linhas=2, maior=120, menor=54):
    f, t = _caber(texto, larg, alt, linhas, maior, menor)
    CHAMADAS.append({"texto": texto, "larg": larg, "alt": alt, "linhas_max": linhas, "fonte": f, "resultado": t})
    return f, t
render.caber = caber_anotado

ELENCO = [{"personagem": "cida", "nome": "Lu"}, {"personagem": "biel", "nome": "Rafa"}, {"personagem": "marcos", "nome": "Beto"}]
CASOS = [
    # os 3 que saíram cortados na auditoria (antes do limite de 24 letras)
    ("e_se_fosse_voce", ["Entregar pro motorista", "Ficar com o troco"]),
    ("e_se_fosse_voce", ["Postar na internet", "Falar só com ele"]),
    ("na_minha_cidade", ["Dinheiro de volta", "Deixa como está"]),
    ("sou_obrigado", ["Sim, é obrigado", "Não, é opcional"]),
    # o pior caso que o limite deixa passar: 24 letras, com palavras compridas
    ("e_se_fosse_voce", ["Desconstitucionalização", "Responsabilidades extras"]),
    ("sou_obrigado", ["Multa de quinhentos reais", "Nenhuma multa prevista"]),
    # 28/12/2026: palavras curtas, uma de cada lado da tela
    ("e_se_fosse_voce", ["Pago", "Não pago"]),
    ("na_minha_cidade", ["Desconfio", "Só o meu"]),
    ("sou_obrigado", ["Compartilharia", "Nem pensar não"]),
    # sem opções da IA: SIM e NÃO
    ("e_se_fosse_voce", []),
]


def conferir_caso(tpl, opcoes, serie=None):
    k = {"serie": serie, "template": tpl, "elenco": ELENCO, "pergunta": {"fala": "E você?", "opcoes": opcoes}}
    CHAMADAS.clear()
    img = Image.new("RGB", (render.W, render.H)); d = ImageDraw.Draw(img)
    render.cena_voto(k)(img, d, 5.0, 6.0, 30.0)      # instante em que tudo já entrou
    esperado = [o.upper() for o in ((opcoes or []) + ["SIM", "NÃO"])[:2]] if tpl != "quem_esta_errado" or serie else [e["nome"].upper() for e in ELENCO]
    problemas = []
    if [c["texto"] for c in CHAMADAS] != esperado:
        problemas.append("%s: cartões desenhados %s, esperado %s" % (tpl, [c["texto"] for c in CHAMADAS], esperado))
    for c in CHAMADAS:
        q = c["resultado"].split("\n")
        if " ".join(q) != c["texto"]:
            problemas.append('%s: "%s" saiu partido como %s' % (tpl, c["texto"], q))
        if len(q) > c["linhas_max"]:
            problemas.append('%s: "%s" em %d linhas (máximo %d)' % (tpl, c["texto"], len(q), c["linhas_max"]))
        for linha in q:
            largura = c["fonte"].getlength(linha)
            if largura > c["larg"]:
                problemas.append('%s: "%s" passa da borda do cartão (%d > %d px)' % (tpl, linha, largura, c["larg"]))
        if len(q) * c["fonte"].size * 1.12 > c["alt"]:
            problemas.append('%s: "%s" mais alto que o cartão' % (tpl, c["texto"]))
    return problemas


def main():
    problemas = []
    for tpl, opcoes in CASOS + [("quem_esta_errado", [])]:
        problemas += conferir_caso(tpl, opcoes)
    problemas += conferir_caso("quem_esta_errado", ["Continua", "Encerra"], {"nome": "Edifício Boa Paz", "episodio": 2})   # novela
    if problemas:
        print("\n".join(problemas)); sys.exit(1)
    print("ok: %d telas de voto, todos os cartões com o texto inteiro" % (len(CASOS) + 1))


if __name__ == "__main__":
    main()
