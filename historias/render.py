"""🎨 Desenha o vídeo de uma HISTÓRIA do E Você? (05/12/2026).

Uso:  python historias/render.py roteiro.json saida.mp4
- roteiro.json: o "roteiro" da pauta (tipo historia), escrito pela IA e conferido pelo robo/historias.js.
- Imprime no fim uma linha JSON: {"ok": true, "duracao": 58.4}

Tudo de graça e sem chave: voz do Edge (edge-tts), desenho com Pillow, montagem com FFmpeg.
Os personagens e cenários estão em desenho.py; nomes, vozes e templates em catalogo.json.
"""
import json, math, os, sys, array

AQUI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, AQUI)
import motor
from motor import *            # noqa: F401,F403  (W, H, F, txt, box_text, cap_words, build, tone, place...)
from desenho import *          # noqa: F401,F403  (sprite, boneco, camera, CENARIOS, chuva, legenda_tito...)
from PIL import Image, ImageDraw
from functools import lru_cache

CAT = json.load(open(os.path.join(AQUI, "catalogo.json"), encoding="utf-8"))
P = CAT["personagens"]
BASE = 2950                     # linha do chão dos personagens no "mundo" (corta na altura da cintura)
CUR = {"quem": None}            # quem está falando agora (para a etiqueta do nome)

# ------------------------------------------------------------------ peças
@lru_cache(maxsize=4096)
def spr(nome, expr, b, pisc, olhar, esc):
    s = sprite(nome, expr, b, pisc, olhar)
    return s.resize((int(s.width * esc), int(s.height * esc)), Image.LANCZOS) if esc != 1 else s

def escala_de(nome):
    return 1.3 if P[nome]["faixa"] == "crianca" else 1.55

def posicoes(n):
    return {1: [810], 2: [470, 1150], 3: [400, 810, 1220]}.get(n, [300 + i * (1020 / max(n - 1, 1)) for i in range(n)])

def ator(world, nome, x, expr, falando, gt, olhar=0, aperto=1.0):
    esc = round(escala_de(nome) * aperto, 2)
    b = boca_de(boca(gt)) if falando else 0
    s = spr(nome, expr, b, piscar(gt, len(nome)), olhar, esc)
    world.paste(s, (int(x - s.width / 2), int(BASE - s.height)), s)
    return (x, BASE - s.height * 0.62)

def mundo(cenario, t, clima):
    w = CENARIOS.get(cenario, CENARIOS["sala"])()
    if clima == "chuva": chuva(ImageDraw.Draw(w), t, 160)
    return w

def whoosh(): return tone(300, 0.25, 0.25, 9, noise=0.95)
def dun():
    a = tone(70, 0.9, 0.9, 3.5); place(a, tone(55, 1.1, 0.9, 3.0), 0.0); return a
def pop(): return tone(880, 0.12, 0.5, 30)
def sons(pcm, total, timeline):
    for st, en, s in timeline:
        for kind, off in s.get("sfx", []):
            place(pcm, {"whoosh": whoosh, "dun": dun, "pop": pop}[kind](), st + off)

# ------------------------------------------------------------------ cenas
def cena_pessoas(c, falante, voce=False):
    """Cenário + personagens presentes; o falante mexe a boca; a câmera segue o 'plano'."""
    presentes = [p for p in (c.get("presentes") or []) if p in P][:3]
    if falante in P and falante not in presentes: presentes = (presentes + [falante])[-3:]
    expr = {e["personagem"]: e["expressao"] for e in (c.get("expressoes") or []) if e.get("personagem") in P}
    plano = c.get("plano") or "aberto"
    def sc(img, d, t, T, gt):
        CUR["quem"] = falante if falante in P else None
        w = mundo(c.get("cenario"), t, c.get("clima"))
        xs = posicoes(len(presentes) + (1 if voce else 0))
        rostos = {}
        if voce:  # o "você" é um boneco sem rosto, sempre à esquerda
            v = boneco(escala=1.55); w.paste(v, (int(xs[0] - v.width / 2), int(BASE - v.height + 260)), v)
            rostos["voce"] = (xs[0], BASE - v.height * 0.55); xs = xs[1:]
        for nome, x in zip(presentes, xs):
            olhar = 1 if x < 810 else (-1 if x > 810 else 0)
            rostos[nome] = ator(w, nome, x, expr.get(nome, "neutro"), nome == falante, gt, olhar, 0.85 if len(xs) >= 3 else 1.0)
        if plano == "close" and (falante in rostos or rostos):
            cx, cy = rostos.get(falante) or next(iter(rostos.values()))
            fr = camera(w, 1.5 + 0.06 * t / T, cx, cy + 260)
        elif plano == "dupla" and rostos:
            ys = [r[1] for r in rostos.values()]; xs2 = [r[0] for r in rostos.values()]
            fr = camera(w, 1.22 + 0.04 * t / T, sum(xs2) / len(xs2), sum(ys) / len(ys) + 200)
        elif rostos:
            # aberto: todos na tela, mas com zoom suficiente para o rosto ficar acima da legenda
            ys = [r[1] for r in rostos.values()]
            fr = camera(w, 1.12 + 0.04 * t / T, WW / 2, sum(ys) / len(ys) + 330)
        else:
            fr = camera(w, 1.0 + 0.04 * t / T)
        img.paste(fr)
        if c.get("destaque"):
            k = ease(t / 0.35)
            box_text(ImageDraw.Draw(img), (W / 2, 1180), str(c["destaque"]).upper(), fit(str(c["destaque"]).upper(), "black", int(64 * (0.85 + 0.15 * k)), 900), BLACK, YEL)
    return sc

def cena_cartela(c):
    def sc(img, d, t, T, gt):
        CUR["quem"] = None
        fr = camera(mundo(c.get("cenario"), t, c.get("clima")), 1.0)
        img.paste(Image.blend(fr, Image.new("RGB", fr.size, (10, 8, 14)), 0.78)); d2 = ImageDraw.Draw(img)
        k = ease(t / 0.4)
        txt(d2, (W / 2, 900), c["texto"], F("black", int(84 * (0.85 + 0.15 * k))), YEL, stroke=10, maxw=940)
    return sc

def cena_fato(f):
    def sc(img, d, t, T, gt):
        CUR["quem"] = None
        img.paste(grad((30, 40, 90), (10, 15, 40)))
        box_text(d, (W / 2, 560), "NO MUNDO DE VERDADE", F("black", 66), BLACK, YEL)
        txt(d, (W / 2, 860), f.get("tela") or f["texto"], F("black", 72), WHITE, stroke=8, sf=INK, maxw=940)
        if f.get("fonte"): txt(d, (W / 2, 1150), "Fonte: " + f["fonte"], F("bold", 44), (200, 210, 240), maxw=940)
    return sc

def cena_voto(k, cenario):
    tpl = k["template"]
    opcoes = k["pergunta"].get("opcoes") or []
    def sc(img, d, t, T, gt):
        CUR["quem"] = None
        w = mundo(cenario, t, None)
        if tpl == "quem_esta_errado":
            ids = [e["personagem"] for e in k["elenco"]][:3]
            for nome, x in zip(ids, posicoes(len(ids))): ator(w, nome, x, "desconfiado", False, gt)
        img.paste(camera(w, 1.0)); d = ImageDraw.Draw(img)
        if tpl == "quem_esta_errado":
            d.rounded_rectangle((40, 330, W - 40, 900), 40, fill=(20, 16, 26))
            txt(d, (W / 2, 420), "QUEM ESTÁ ERRADO?", F("black", 72), WHITE)
            elenco = k["elenco"][:3]; n = len(elenco); larg = 300 if n == 3 else 380
            for i, e in enumerate(elenco):
                p = ease((t - i * 0.3) / 0.5)
                if p <= 0: continue
                x = W / 2 + (i - (n - 1) / 2) * (larg + 40); y = 520
                cor = [(150, 80, 175), (40, 170, 120), (50, 100, 210)][i]
                d.rounded_rectangle((x - larg / 2, y, x + larg / 2, y + 330), 30, fill=cor, outline=WHITE, width=6)
                face = spr(e["personagem"], "neutro", 0, False, 0, 0.32).crop((0, 0, int(560 * 0.32), int(560 * 0.32)))
                img.paste(face, (int(x - face.width / 2), y + 10), face)
                nome = e["nome"].upper(); txt(d, (x, y + 270), nome, fit(nome, "black", 44, larg - 30), WHITE)
        else:
            a, b = (opcoes + ["SIM", "NÃO"])[:2]
            p = ease(t / 0.8)
            d.rounded_rectangle((50, 300, 50 + 470 * p, 560), 30, fill=(40, 170, 90), outline=WHITE, width=6)
            d.rounded_rectangle((W - 50 - 470 * p, 300, W - 50, 560), 30, fill=RED, outline=WHITE, width=6)
            if p > 0.7:
                txt(d, (285, 430), a.upper(), fit(a.upper(), "black", 80, 420), WHITE, maxw=440)
                txt(d, (W - 285, 430), b.upper(), fit(b.upper(), "black", 80, 420), WHITE, maxw=440)
            pergunta = "ISSO É JUSTO?" if tpl == "na_minha_cidade" else "E VOCÊ?"
            txt(d, (W / 2, 660), pergunta, F("black", 90), YEL, stroke=8, sf=INK)
    return sc

# ------------------------------------------------------------------ legendas e sobreposições
NOMES = {}
def cap_novela(d, words, gt):
    q = CUR["quem"]
    if q and q in NOMES: box_text(d, (W / 2, 1490), NOMES[q].upper(), F("black", 40), INK, (255, 255, 255), pad=(18, 8), r=10)
    cap_words(d, 1580, words, size=92, hi=set(), fill=WHITE)

def cap_voce(destaques):
    def f(d, words, gt): cap_words(d, 1520, words, size=94, hi=destaques)
    return f

def cap_tito(d, words, gt):
    legenda_tito(d, words, destaque_ate=1 if words and words[0].lower() in ("na", "no", "meu", "minha", "ele", "ela", "o", "a", "e", "só", "aqui") else 0)

def selo_ficcao(d):
    box_text(d, (W - 190, 1860), "HISTÓRIA FICTÍCIA", F("bold", 30), WHITE, (0, 0, 0), pad=(14, 6), r=8)

def overlay_de(k):
    tpl = k["template"]
    def ov(img, d, gt, T):
        if tpl == "quem_esta_errado":
            d.rectangle((0, 0, W, 130), fill=RED)
            d.text((W / 2, 66), "QUEM ESTÁ ERRADO?", font=F("black", 64), fill=WHITE, anchor="mm")
            capa = (k.get("capa") or "").upper()
            if capa: txt(d, (W / 2, 190), capa, fit(capa, "black", 56, 980), YEL, stroke=7, sf=INK)
        elif gt < 3.0:
            capa = (k.get("capa") or "").upper()
            txt(d, (W / 2, 330), capa, fit(capa, "black", 140, 1000), WHITE, stroke=12, sf=INK)
            if k.get("capa_caixa"):
                cx = k["capa_caixa"].upper(); box_text(d, (W / 2, 490), cx, fit(cx, "black", 72, 900), BLACK, YEL)
        selo_ficcao(d)
    return ov

# ------------------------------------------------------------------ montagem
def voz_de(quem, k):
    if quem in P: v = P[quem]
    elif k["template"] == "e_se_fosse_voce": v = CAT["narrador_voce"]
    elif k["template"] == "na_minha_cidade" and k.get("elenco"): v = P[k["elenco"][0]["personagem"]]   # a criança narra
    else: v = CAT["narrador"]
    return dict(voice=v["voz"], rate=v["rate"], pitch=v["pitch"])

def dirigir(k):
    """Direção de cena pelo CÓDIGO (05/12/2026: no 1º teste real a IA pôs tudo em plano aberto, uma pessoa por cena e
    sem expressão: personagem minúsculo, sem reação). Aqui: todo o elenco em cena na briga, close em quem fala,
    plano de dois a cada 3 falas, e expressões pelo tom da fala quando a IA não disse."""
    tpl = k["template"]; elenco = [e["personagem"] for e in k.get("elenco", [])][:3]
    falas = 0; depois_da_virada = False
    for i, c in enumerate(k["cenas"]):
        if c["tipo"] == "cartela":
            if "detalhe" in c["texto"].lower() or "só que" in c["texto"].lower(): depois_da_virada = True
            continue
        if tpl == "quem_esta_errado" and c["tipo"] == "fala":
            c["presentes"] = elenco
            falas += 1
            c["plano"] = "aberto" if falas == 1 else ("dupla" if falas % 3 == 0 else "close")
        elif c.get("plano") not in ("close", "dupla", "aberto"):
            c["plano"] = "close" if c.get("presentes") else "aberto"
        dadas = {e["personagem"] for e in (c.get("expressoes") or [])}
        quem = c.get("quem"); texto = c.get("texto", "")
        for p in c.get("presentes") or []:
            if p in dadas: continue
            if p == quem: ex = "bravo" if "!" in texto else ("desconfiado" if "?" in texto else ("triste" if depois_da_virada else "neutro"))
            else: ex = "surpreso" if (depois_da_virada or "!" in texto) else "desconfiado"
            c.setdefault("expressoes", []).append({"personagem": p, "expressao": ex})
    return k

def segmentos(k):
    dirigir(k)
    tpl = k["template"]; segs = []; ultimo_cenario = None
    narrador = k["elenco"][0]["personagem"] if tpl == "na_minha_cidade" and k.get("elenco") else None
    for i, c in enumerate(k["cenas"]):
        ultimo_cenario = c.get("cenario") or ultimo_cenario
        c.setdefault("cenario", ultimo_cenario)
        sfx = [] if i == 0 else [("whoosh", 0)]
        if c["tipo"] == "cartela":
            segs.append(dict(dur=max(2.0, 0.42 * len(c["texto"].split()) + 0.8), scene=cena_cartela(c), sfx=[("dun", 0.1)]))
            continue
        quem = c.get("quem") if c["tipo"] == "fala" else None
        falante = quem or narrador   # a criança narradora mexe a boca quando aparece
        segs.append(dict(say=c["texto"], scene=cena_pessoas(c, falante, voce=(tpl == "e_se_fosse_voce" and c.get("voce", True))),
                         pad=0.1, sfx=sfx, **voz_de(quem, k)))
    f = k.get("fato_real")
    if f and f.get("texto"):
        segs.append(dict(say=f["texto"], scene=cena_fato(f), sfx=[("whoosh", 0)], **voz_de(None, k)))
    pf = k["pergunta"]
    segs.append(dict(say=pf["fala"], scene=cena_voto(k, ultimo_cenario), sfx=[("pop", 0.2), ("pop", 0.5), ("pop", 0.8)],
                     **(voz_de(None, k) if tpl != "quem_esta_errado" else dict(voice=CAT["narrador"]["voz"], rate=CAT["narrador"]["rate"], pitch=CAT["narrador"]["pitch"]))))
    return segs

def renderizar(k, saida):
    NOMES.clear(); NOMES.update({e["personagem"]: e["nome"] for e in k.get("elenco", [])})
    tpl = k["template"]
    if tpl == "quem_esta_errado": cap = (cap_novela, 3, 18)
    elif tpl == "na_minha_cidade": cap = (cap_tito, 3, 18)
    else: cap = (cap_voce({w.upper() for c in k["cenas"] for w in str(c.get("destaque") or "").split()}), 3, 16)
    pasta, nome = os.path.split(os.path.abspath(saida))
    motor.OUT = pasta
    out = build(os.path.splitext(nome)[0], segmentos(k), caption=cap, overlay=overlay_de(k), bed=sons)
    return out

if __name__ == "__main__":
    roteiro = json.load(open(sys.argv[1], encoding="utf-8"))
    out = renderizar(roteiro, sys.argv[2])
    print(json.dumps({"ok": True, "arquivo": out}))
