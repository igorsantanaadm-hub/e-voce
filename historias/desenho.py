"""Desenho 2D com contorno grosso (estilo 'cartoon plano'), personagens com expressões e câmera virtual.

Tudo é desenhado em 2x e reduzido (antisserrilhado). O 'mundo' tem 1620x2880 e a câmera recorta e
reduz para 1080x1920, permitindo zoom de até 1.5x sem perder nitidez.
"""
import math
from functools import lru_cache
from PIL import Image, ImageDraw, ImageFilter
from motor import W, H, F, clamp, ease, lerp

WW, WH = 1620, 2880
INK = (38, 30, 44)
SS = 2  # supersampling

def _down(img, size): return img.resize(size, Image.LANCZOS)

# ---------------- personagens ----------------
PESSOAS = {
    "cida":   dict(pele=(238, 196, 164), cabelo=(205, 205, 212), estilo="coque", roupa=(150, 80, 175), oculos=True, idade=1),
    "julia":  dict(pele=(222, 170, 130), cabelo=(70, 40, 25), estilo="longo", roupa=(40, 170, 120), oculos=False, idade=0),
    "marcos": dict(pele=(200, 145, 105), cabelo=(30, 22, 20), estilo="curto", roupa=(50, 100, 210), oculos=False, idade=0, barba=True),
    "biel":   dict(pele=(150, 98, 66), cabelo=(25, 18, 15), estilo="black", roupa=(245, 200, 40), oculos=False, idade=-1),
    "pai":    dict(pele=(150, 98, 66), cabelo=(25, 18, 15), estilo="careca", roupa=(70, 140, 200), oculos=False, idade=1, barba=True),
    "garcom": dict(pele=(236, 190, 150), cabelo=(110, 70, 40), estilo="curto", roupa=(250, 250, 250), oculos=False, idade=0, gravata=True),
    "ze":     dict(pele=(228, 180, 140), cabelo=(215, 215, 220), estilo="curto", roupa=(120, 95, 70), oculos=True, idade=1),
    "bia":    dict(pele=(120, 78, 52), cabelo=(30, 20, 18), estilo="black", roupa=(235, 90, 120), oculos=False, idade=0),
    "rafa":   dict(pele=(232, 186, 150), cabelo=(90, 60, 35), estilo="curto", roupa=(220, 60, 60), oculos=False, idade=-1),
    "lu":     dict(pele=(205, 150, 112), cabelo=(60, 35, 25), estilo="longo", roupa=(250, 160, 50), oculos=True, idade=1),
    "chefe":  dict(pele=(230, 185, 150), cabelo=(60, 55, 55), estilo="curto", roupa=(60, 60, 75), oculos=True, idade=0, gravata=True),
}

def _cabelo_tras(d, s, c):
    if s == "longo": d.rounded_rectangle((210, 380, 990, 1350), 260, fill=c, outline=INK, width=18)
    if s == "coque": d.ellipse((440, 90, 760, 380), fill=c, outline=INK, width=18)
    if s == "black": d.ellipse((150, 120, 1050, 1000), fill=c, outline=INK, width=18)

def _cabelo_frente(d, s, c):
    if s in ("longo", "coque", "curto"):
        d.chord((235, 225, 965, 900), 180, 360, fill=c, outline=INK, width=18)
        if s == "curto": d.polygon([(300, 560), (420, 420), (560, 470), (700, 400), (900, 560), (900, 470), (300, 470)], fill=c)
        if s == "longo": d.polygon([(250, 560), (600, 380), (950, 560), (950, 470), (250, 470)], fill=c)
    if s == "black": d.chord((200, 170, 1000, 760), 180, 360, fill=c)

def _corpo(d, p):
    roupa = p["roupa"]
    d.rounded_rectangle((250, 1260, 950, 2100), 180, fill=roupa, outline=INK, width=18)
    d.rounded_rectangle((520, 1180, 680, 1320), 40, fill=p["pele"], outline=INK, width=16)
    if p.get("gravata"):
        d.polygon([(600, 1300), (560, 1360), (600, 1600), (640, 1360)], fill=(40, 40, 50), outline=INK)
    else:
        d.arc((480, 1220, 720, 1380), 0, 180, fill=INK, width=14)

@lru_cache(maxsize=4096)
def sprite(nome, expr="neutro", boca=0, piscando=False, olhar=0):
    """boca: 0 fechada, 1 meio aberta, 2 aberta. olhar: -1 esquerda, 0 frente, 1 direita."""
    p = PESSOAS[nome]
    img = Image.new("RGBA", (1200, 2100), (0, 0, 0, 0)); d = ImageDraw.Draw(img)
    _cabelo_tras(d, p["estilo"], p["cabelo"])
    _corpo(d, p)
    pele = p["pele"]
    d.ellipse((150, 560, 290, 780), fill=pele, outline=INK, width=16); d.ellipse((910, 560, 1050, 780), fill=pele, outline=INK, width=16)
    d.ellipse((230, 230, 970, 1240), fill=pele, outline=INK, width=18)
    _cabelo_frente(d, p["estilo"], p["cabelo"])
    if p.get("barba"): d.chord((300, 700, 900, 1235), 0, 180, fill=tuple(max(0, c - 40) for c in pele))
    # olhos
    ey = 760 if p["idade"] >= 0 else 790
    for ex in (440, 760):
        if piscando:
            d.arc((ex - 80, ey - 30, ex + 80, ey + 60), 200, 340, fill=INK, width=16)
            continue
        d.ellipse((ex - 85, ey - 100, ex + 85, ey + 100), fill=(255, 255, 255), outline=INK, width=14)
        px = ex + olhar * 30; r = 46 if expr != "surpreso" else 34
        d.ellipse((px - r, ey - r + 10, px + r, ey + r + 10), fill=(30, 25, 35))
        d.ellipse((px - r + 14, ey - r + 20, px - r + 40, ey - r + 46), fill=(255, 255, 255))
    if p.get("oculos"):
        for ex in (440, 760): d.ellipse((ex - 115, ey - 115, ex + 115, ey + 115), outline=INK, width=14)
        d.line((555, ey, 645, ey), fill=INK, width=12)
    # sobrancelhas
    by = ey - 140
    ang = {"neutro": 0, "bravo": 22, "triste": -22, "surpreso": -6, "feliz": -4, "desconfiado": 12}.get(expr, 0)
    for ex, sgn in ((440, 1), (760, -1)):
        dy = math.tan(math.radians(ang)) * 70
        y0 = by - (25 if expr == "surpreso" else 0)
        d.line((ex - 75, y0 - dy * sgn, ex + 75, y0 + dy * sgn), fill=p["cabelo"] if p["estilo"] != "careca" else INK, width=26)
        d.line((ex - 75, y0 - dy * sgn, ex + 75, y0 + dy * sgn), fill=INK, width=8) if p["estilo"] == "careca" else None
    # bochechas e nariz
    for cx in (330, 870): d.ellipse((cx - 55, 900, cx + 55, 950), fill=(240, 130, 130, 120))
    d.arc((560, 850, 640, 930), 20, 160, fill=INK, width=12)
    # boca
    my = 1040
    if boca == 0:
        if expr in ("feliz",): d.arc((500, my - 70, 700, my + 40), 20, 160, fill=INK, width=16)
        elif expr in ("triste", "bravo"): d.arc((510, my, 690, my + 90), 200, 340, fill=INK, width=16)
        else: d.line((530, my, 670, my), fill=INK, width=16)
    else:
        h = 55 if boca == 1 else 110; w = 85 if boca == 1 else 100
        if expr == "surpreso": w = 60
        d.ellipse((600 - w, my - h / 2, 600 + w, my + h / 2 + 10), fill=(120, 30, 40), outline=INK, width=14)
        d.chord((600 - w + 20, my, 600 + w - 20, my + h / 2 + 10), 0, 180, fill=(225, 95, 105))
    return _down(img, (560, 980))

def boneco(cor=(245, 245, 248), escala=1.0):
    """Boneco liso, sem rosto, para 'você' (estilo do @eoquevocefaria, em 2D)."""
    img = Image.new("RGBA", (800, 1800), (0, 0, 0, 0)); d = ImageDraw.Draw(img)
    d.rounded_rectangle((220, 520, 580, 1250), 160, fill=cor, outline=INK, width=16)
    d.ellipse((230, 120, 570, 470), fill=cor, outline=INK, width=16)
    d.rounded_rectangle((250, 1180, 380, 1760), 60, fill=cor, outline=INK, width=16)
    d.rounded_rectangle((420, 1180, 550, 1760), 60, fill=cor, outline=INK, width=16)
    d.rounded_rectangle((120, 560, 240, 1150), 60, fill=cor, outline=INK, width=16)
    d.rounded_rectangle((560, 560, 680, 1150), 60, fill=cor, outline=INK, width=16)
    return _down(img, (int(400 * escala), int(900 * escala)))

def piscar(gt, semente=0):
    """Piscada natural: fecha ~0.12 s a cada ~3.5 s."""
    ph = (gt + semente * 1.37) % 3.6
    return ph < 0.12

def boca_de(env):
    return 0 if env < 0.18 else (1 if env < 0.55 else 2)

def poe(world, spr, x, y, escala=1.0, espelhar=False):
    """Cola o sprite com a base (pés/peito) em (x, y) do mundo."""
    s = spr
    if espelhar: s = s.transpose(Image.FLIP_LEFT_RIGHT)
    if escala != 1.0: s = s.resize((int(s.width * escala), int(s.height * escala)), Image.LANCZOS)
    world.paste(s, (int(x - s.width / 2), int(y - s.height)), s)

# ---------------- câmera ----------------
def camera(world, z=1.0, cx=WW / 2, cy=WH / 2):
    """Recorta o mundo com zoom z (1 = mundo inteiro) centrado em (cx, cy) e devolve 1080x1920."""
    w, h = WW / z, WH / z
    x0 = clamp(cx - w / 2, 0, WW - w); y0 = clamp(cy - h / 2, 0, WH - h)
    return world.resize((W, H), Image.BILINEAR, box=(x0, y0, x0 + w, y0 + h))

# ---------------- cenários (pré-renderizados) ----------------
def _bg(fn):
    cache = {}
    def wrap(*a):
        if a not in cache:
            big = Image.new("RGB", (WW, WH)); d = ImageDraw.Draw(big)
            fn(d, *a); cache[a] = big
        return cache[a].copy()
    return wrap

@_bg
def cozinha(d):
    d.rectangle((0, 0, WW, WH), fill=(255, 226, 186))
    d.rectangle((0, 1700, WW, 2150), fill=(250, 250, 252))
    for x in range(0, WW, 120):
        for y in range(1700, 2150, 120): d.rectangle((x + 4, y + 4, x + 116, y + 116), outline=(225, 225, 232), width=4)
    d.rectangle((0, 2150, WW, WH), fill=(196, 140, 92)); d.line((0, 2150, WW, 2150), fill=INK, width=10)
    # armários
    for x in (60, 420, 780):
        d.rounded_rectangle((x, 260, x + 330, 760), 30, fill=(120, 190, 200), outline=INK, width=10)
        d.ellipse((x + 270, 490, x + 300, 520), fill=INK)
    # janela
    d.rounded_rectangle((1180, 280, 1560, 820), 30, fill=(170, 220, 255), outline=INK, width=12)
    d.line((1370, 280, 1370, 820), fill=INK, width=10); d.line((1180, 550, 1560, 550), fill=INK, width=10)
    # geladeira
    d.rounded_rectangle((1220, 1000, 1560, 2160), 40, fill=(235, 240, 245), outline=INK, width=12)
    d.line((1220, 1420, 1560, 1420), fill=INK, width=10); d.rounded_rectangle((1250, 1100, 1275, 1330), 10, fill=INK)
    # bancada
    d.rounded_rectangle((-20, 1640, 1100, 1720), 14, fill=(160, 110, 70), outline=INK, width=10)
    d.ellipse((150, 1450, 330, 1650), fill=(70, 160, 80), outline=INK, width=10); d.rectangle((210, 1560, 270, 1650), fill=(200, 110, 60), outline=INK, width=8)

@_bg
def marginal(d, nivel=0):
    for y in range(0, WH, 20):
        k = y / WH; d.rectangle((0, y, WW, y + 20), fill=(int(25 + 30 * k), int(30 + 25 * k), int(55 + 30 * k)))
    # prédios ao fundo
    import random as _r
    rr = _r.Random(4)
    for i in range(14):
        x = i * 120; h = rr.randint(300, 800)
        d.rectangle((x, 1250 - h, x + 110, 1250), fill=(35, 40, 70), outline=(20, 20, 40), width=4)
        for wy in range(1250 - h + 30, 1220, 70):
            for wx in (x + 15, x + 60):
                if rr.random() < 0.45: d.rectangle((wx, wy, wx + 30, wy + 35), fill=(255, 210, 120))
    d.polygon([(0, 1250), (WW, 1250), (WW, WH), (0, WH)], fill=(45, 45, 55))
    for i in range(8):  # faixas
        y = 1300 + i * 200; d.polygon([(780, y), (840, y), (880 + i * 30, y + 120), (740 - i * 30, y + 120)], fill=(220, 220, 220))

@_bg
def restaurante(d):
    d.rectangle((0, 0, WW, WH), fill=(255, 240, 215))
    for x in range(0, WW, 90): d.rectangle((x, 0, x + 45, 1700), fill=(250, 228, 200))
    d.rectangle((0, 1700, WW, WH), fill=(150, 95, 60)); d.line((0, 1700, WW, 1700), fill=INK, width=10)
    # quadro de menu
    d.rounded_rectangle((120, 260, 700, 820), 30, fill=(40, 70, 60), outline=INK, width=12)
    d.text((410, 340), "CARDÁPIO", font=F("black", 60), fill=(255, 255, 255), anchor="mm")
    for i, t in enumerate(["PF ........ R$ 25", "SUCO ...... R$ 9", "SERVIÇO 10%"]):
        d.text((180, 450 + i * 110), t, font=F("bold", 46), fill=(240, 240, 200), anchor="lm")
    # pia com avental (a lei da cidade)
    d.rounded_rectangle((1000, 1150, 1560, 1700), 30, fill=(200, 215, 225), outline=INK, width=12)
    d.rounded_rectangle((1060, 1180, 1500, 1330), 30, fill=(150, 175, 190), outline=INK, width=10)
    d.line((1280, 1000, 1280, 1180), fill=INK, width=14); d.arc((1230, 960, 1330, 1060), 180, 360, fill=INK, width=14)
    d.polygon([(1080, 520), (1220, 520), (1260, 980), (1040, 980)], fill=(240, 90, 90), outline=INK)
    d.text((1150, 760), "PIA DOS\n10%", font=F("black", 40), fill=(255, 255, 255), anchor="mm", align="center")
    # lâmpadas
    for x in (420, 1200):
        d.line((x, 0, x, 120), fill=INK, width=8); d.chord((x - 90, 100, x + 90, 260), 180, 360, fill=(255, 200, 60), outline=INK, width=8)

def mesa(d, x, y, w=700):
    d.rounded_rectangle((x - w / 2, y, x + w / 2, y + 60), 20, fill=(200, 130, 80), outline=INK, width=10)
    d.rectangle((x - w / 2 + 40, y + 60, x - w / 2 + 80, y + 400), fill=(160, 100, 60), outline=INK, width=8)
    d.rectangle((x + w / 2 - 80, y + 60, x + w / 2 - 40, y + 400), fill=(160, 100, 60), outline=INK, width=8)

def prato(d, x, y, r=110, comida=True):
    d.ellipse((x - r, y - r * 0.35, x + r, y + r * 0.35), fill=(255, 255, 255), outline=INK, width=8)
    if comida: d.ellipse((x - r * 0.55, y - r * 0.25, x + r * 0.55, y + r * 0.12), fill=(230, 150, 60), outline=INK, width=6)

def bolo(d, x, y, fatia=0.0, escala=1.0):
    s = escala
    d.ellipse((x - 260 * s, y + 60 * s, x + 260 * s, y + 160 * s), fill=(250, 250, 250), outline=INK, width=10)
    d.rounded_rectangle((x - 200 * s, y - 160 * s, x + 200 * s, y + 110 * s), 30, fill=(255, 170, 60), outline=INK, width=12)
    d.chord((x - 200 * s, y - 230 * s, x + 200 * s, y - 90 * s), 180, 360, fill=(255, 240, 200), outline=INK, width=10)
    if fatia > 0:
        x0 = x + 200 * s - 400 * s * fatia  # o bolo some da direita para a esquerda
        d.rectangle((x0, y - 240 * s, x + 215 * s, y + 112 * s), fill=(255, 226, 186))
        if fatia < 0.98: d.line((x0, y - 160 * s, x0, y + 110 * s), fill=INK, width=12)
        else: d.ellipse((x - 60 * s, y + 70 * s, x + 60 * s, y + 110 * s), fill=(255, 170, 60))  # só farelo

def chuva(d, t, dens=140, w=WW, h=WH):
    import random as _r
    rr = _r.Random(int(t * 24))
    for _ in range(dens):
        x, y = rr.randrange(w), rr.randrange(h); d.line((x, y, x - 14, y + 60), fill=(170, 190, 230), width=4)

def legenda_tito(d, words, destaque_ate=1, y=1630, tam=96):
    """Legenda no pé da tela, branca com as primeiras palavras em amarelo (estilo Histórias do Tito)."""
    texto = " ".join(words)
    f = F("black", tam)
    while f.getlength(texto) > 940 and tam > 50: tam -= 6; f = F("black", tam)
    import motor as _m                      # 09/12/2026: a palavra falada ganha a caixinha amarela (motor.marca)
    x = W / 2 - f.getlength(texto) / 2
    for i, w in enumerate(words):
        cor = (255, 214, 0) if i < destaque_ate else (255, 255, 255)
        if i == _m.ATUAL["i"]: _m.marca(d, x, y, w, f)
        else: d.text((x, y), w, font=f, fill=cor, anchor="lm", stroke_width=10, stroke_fill=INK)
        x += f.getlength(w + " ")

# ---------------- cenários a mais (05/12/2026: variedade para as histórias da IA) ----------------
def _chao(d, y, cor): d.rectangle((0, y, WW, WH), fill=cor); d.line((0, y, WW, y), fill=INK, width=10)

@_bg
def sala(d):
    d.rectangle((0, 0, WW, WH), fill=(200, 225, 215)); _chao(d, 1750, (170, 120, 80))
    d.rounded_rectangle((120, 300, 620, 760), 20, fill=(250, 240, 210), outline=INK, width=12)   # quadro
    d.polygon([(200, 700), (330, 470), (430, 620), (500, 540), (560, 700)], fill=(90, 160, 110))
    d.rounded_rectangle((900, 380, 1500, 760), 24, fill=(30, 30, 40), outline=INK, width=14)     # TV
    d.rectangle((1150, 760, 1250, 840), fill=INK)
    d.rounded_rectangle((80, 1350, 1540, 1760), 80, fill=(90, 110, 190), outline=INK, width=14)  # sofá
    d.rounded_rectangle((140, 1250, 1480, 1500), 70, fill=(110, 130, 210), outline=INK, width=12)

@_bg
def escritorio(d):
    d.rectangle((0, 0, WW, WH), fill=(225, 230, 240)); _chao(d, 1800, (120, 125, 140))
    for x in (80, 860):
        d.rounded_rectangle((x, 260, x + 680, 820), 16, fill=(170, 210, 245), outline=INK, width=12)
        d.line((x + 340, 260, x + 340, 820), fill=INK, width=10)
    d.rounded_rectangle((100, 1500, 1520, 1580), 14, fill=(230, 230, 235), outline=INK, width=10)
    d.rounded_rectangle((260, 1180, 700, 1480), 20, fill=(40, 45, 60), outline=INK, width=12)
    d.rounded_rectangle((920, 1180, 1360, 1480), 20, fill=(40, 45, 60), outline=INK, width=12)
    d.ellipse((1380, 900, 1560, 1100), fill=(70, 160, 80), outline=INK, width=10)

@_bg
def onibus(d):
    d.rectangle((0, 0, WW, WH), fill=(240, 220, 150))
    for x in (60, 600, 1140):
        d.rounded_rectangle((x, 300, x + 420, 900), 40, fill=(160, 205, 240), outline=INK, width=14)
    d.line((0, 1000, WW, 1000), fill=(200, 200, 205), width=26)
    for x in range(120, WW, 260): d.line((x, 1000, x, 1120), fill=(200, 200, 205), width=12); d.ellipse((x - 30, 1110, x + 30, 1170), outline=INK, width=8)
    _chao(d, 1900, (90, 90, 100))
    for x in (100, 900): d.rounded_rectangle((x, 1550, x + 620, 1950), 50, fill=(40, 110, 170), outline=INK, width=14)

@_bg
def rua(d):
    d.rectangle((0, 0, WW, 1300), fill=(150, 210, 250))
    d.ellipse((1250, 150, 1450, 350), fill=(255, 220, 80))
    cores = [(240, 170, 120), (180, 220, 160), (250, 230, 150), (200, 170, 220)]
    for i, x in enumerate(range(-40, WW, 420)):
        h = 700 + (i % 2) * 150
        d.rectangle((x, 1300 - h, x + 400, 1300), fill=cores[i % 4], outline=INK, width=12)
        d.rounded_rectangle((x + 140, 1050, x + 260, 1300), 14, fill=(130, 85, 55), outline=INK, width=10)
        for wx in (x + 50, x + 270): d.rectangle((wx, 1300 - h + 120, wx + 80, 1300 - h + 230), fill=(170, 220, 250), outline=INK, width=8)
    d.rectangle((0, 1300, WW, 1500), fill=(200, 200, 200)); d.line((0, 1300, WW, 1300), fill=INK, width=10)
    _chao(d, 1500, (80, 80, 90))
    for x in range(0, WW, 300): d.rectangle((x + 40, 2150, x + 200, 2190), fill=(240, 240, 240))

@_bg
def escola(d):
    d.rectangle((0, 0, WW, WH), fill=(250, 235, 200)); _chao(d, 1800, (190, 140, 90))
    d.rounded_rectangle((120, 260, 1500, 900), 20, fill=(40, 90, 70), outline=(150, 100, 60), width=26)
    d.text((810, 560), "a + b = ?", font=F("bold", 120), fill=(240, 240, 230), anchor="mm")
    for x in (180, 980):
        d.rounded_rectangle((x, 1550, x + 460, 1610), 12, fill=(210, 160, 100), outline=INK, width=10)
        d.rectangle((x + 30, 1610, x + 60, 1800), fill=(120, 120, 130)); d.rectangle((x + 400, 1610, x + 430, 1800), fill=(120, 120, 130))

@_bg
def mercado(d):
    d.rectangle((0, 0, WW, WH), fill=(245, 245, 240)); _chao(d, 1800, (215, 215, 220))
    cores = [(230, 70, 60), (250, 200, 50), (80, 170, 90), (70, 130, 220)]
    for prat in range(3):
        y = 300 + prat * 320
        d.rectangle((60, y + 240, 1560, y + 270), fill=(150, 150, 160), outline=INK, width=6)
        for i, x in enumerate(range(90, 1540, 110)):
            d.rounded_rectangle((x, y + 80, x + 90, y + 240), 12, fill=cores[(i + prat) % 4], outline=INK, width=6)
    d.rounded_rectangle((200, 1450, 1420, 1600), 20, fill=(60, 60, 70), outline=INK, width=12)   # caixa
    d.text((810, 1525), "CAIXA 3", font=F("black", 70), fill=(255, 255, 255), anchor="mm")

# ---------------- lugares novos (26/12/2026, pedido do Igor: variar os cenários) ----------------
def _arvore(d, x, y, r=190):
    d.rectangle((x - 28, y - 330, x + 28, y), fill=(130, 85, 55), outline=INK, width=8)
    for a, b, k in ((-120, -400, .7), (120, -400, .7), (0, -500, 1)): d.ellipse((x + a - r * k, y + b - r * k, x + a + r * k, y + b + r * k), fill=(90, 170, 90), outline=INK, width=10)
    d.ellipse((x - 130, y - 560, x + 130, y - 340), fill=(90, 170, 90))

@_bg
def praca(d):
    d.rectangle((0, 0, WW, 1500), fill=(150, 210, 250)); d.ellipse((1250, 150, 1450, 350), fill=(255, 220, 80))
    for x in range(-100, WW, 330): d.ellipse((x, 1230, x + 520, 1700), fill=(130, 195, 110))
    _chao(d, 1500, (120, 185, 95)); d.rectangle((0, 1750, WW, 2150), fill=(225, 205, 165))
    _arvore(d, 220, 1560); _arvore(d, 1420, 1560)
    d.line((800, 760, 800, 1520), fill=(70, 75, 90), width=26); d.ellipse((730, 640, 870, 780), fill=(255, 240, 190), outline=INK, width=10)
    for y in (1330, 1430): d.rounded_rectangle((420, y, 1200, y + 70), 16, fill=(180, 115, 70), outline=INK, width=10)
    for x in (480, 1100): d.rectangle((x, 1500, x + 40, 1660), fill=(80, 85, 100), outline=INK, width=8)
    d.rounded_rectangle((390, 1520, 1230, 1590), 16, fill=(200, 135, 85), outline=INK, width=10)

@_bg
def quintal(d):
    d.rectangle((0, 0, WW, 900), fill=(150, 210, 250)); _arvore(d, 260, 900)
    d.rectangle((0, 760, WW, 1750), fill=(235, 175, 120)); d.rectangle((0, 730, WW, 790), fill=(250, 245, 230), outline=INK, width=8); _chao(d, 1750, (130, 190, 105))
    d.line((40, 930, 960, 960), fill=(250, 250, 250), width=8)
    for i, cor in enumerate(((225, 90, 80), (250, 250, 250), (75, 135, 205), (245, 195, 70))): d.rectangle((90 + i * 215, 938 + i * 7, 250 + i * 215, 1190 + i * 7), fill=cor, outline=INK, width=8)
    d.rectangle((1050, 1000, 1520, 1760), fill=(185, 90, 65), outline=INK, width=12); d.rectangle((1160, 560, 1410, 1010), fill=(170, 80, 58), outline=INK, width=12)   # churrasqueira
    d.rectangle((1110, 1120, 1460, 1400), fill=(60, 35, 30), outline=INK, width=10); d.rectangle((1120, 1330, 1450, 1390), fill=(255, 130, 50))
    for x in range(1130, 1450, 60): d.line((x, 1290, x + 40, 1290), fill=(200, 205, 215), width=14)

@_bg
def portaria(d):
    d.rectangle((0, 0, WW, WH), fill=(235, 225, 208)); _chao(d, 1800, (200, 190, 175))
    d.rectangle((180, 520, 800, 1800), fill=(140, 150, 165), outline=INK, width=14)                                    # elevador
    for x in (220, 494): d.rectangle((x, 570, x + 266, 1795), fill=(200, 207, 217), outline=INK, width=10)
    d.rounded_rectangle((390, 400, 590, 490), 14, fill=(35, 37, 46), outline=INK, width=8); d.text((490, 446), "3", font=F("black", 64), fill=(255, 140, 95), anchor="mm")
    for i in range(3):
        for j in range(3): d.rectangle((960 + i * 190, 520 + j * 130, 1140 + i * 190, 640 + j * 130), fill=(190, 125, 70), outline=INK, width=8); d.line((1000 + i * 190, 560 + j * 130, 1100 + i * 190, 560 + j * 130), fill=INK, width=10)
    d.rounded_rectangle((900, 1290, 1640, 1370), 14, fill=(245, 242, 235), outline=INK, width=10); d.rectangle((930, 1370, 1640, 1800), fill=(140, 92, 55), outline=INK, width=10)

@_bg
def loja(d):
    d.rectangle((0, 0, WW, WH), fill=(248, 222, 226)); _chao(d, 1800, (215, 180, 140))
    d.rounded_rectangle((420, 240, 1200, 430), 24, fill=(225, 70, 65), outline=INK, width=12); d.text((810, 336), "PROMOÇÃO", font=F("black", 110), fill=(255, 255, 255), anchor="mm")
    d.rectangle((640, 600, 980, 1700), fill=(205, 230, 242), outline=(185, 120, 65), width=26)                          # espelho
    cores = [(225, 90, 80), (245, 195, 70), (80, 160, 95), (75, 135, 205), (185, 115, 195)]
    for x0 in (40, 1060):
        d.line((x0, 820, x0 + 520, 820), fill=(95, 105, 125), width=18)
        for i in range(5): d.line((x0 + 60 + i * 100, 820, x0 + 60 + i * 100, 860), fill=INK, width=6); d.rounded_rectangle((x0 + 20 + i * 100, 860, x0 + 105 + i * 100, 1330), 22, fill=cores[(i + x0) % 5], outline=INK, width=8)
        for k in (10, 510): d.line((x0 + k, 820, x0 + k, 1800), fill=(95, 105, 125), width=16)

@_bg
def posto_saude(d):
    d.rectangle((0, 0, WW, WH), fill=(218, 240, 236)); _chao(d, 1800, (222, 230, 232)); d.rectangle((0, 1120, WW, 1190), fill=(80, 175, 158))
    d.rounded_rectangle((160, 230, 1460, 430), 24, fill=(63, 157, 140), outline=INK, width=12); d.text((810, 332), "POSTO DE SAÚDE", font=F("black", 116), fill=(255, 255, 255), anchor="mm")
    d.rounded_rectangle((980, 600, 1480, 790), 18, fill=(35, 37, 46), outline=INK, width=10); d.text((1230, 698), "SENHA 27", font=F("black", 84), fill=(255, 140, 95), anchor="mm")
    d.rectangle((190, 560, 560, 1020), fill=(255, 255, 255), outline=INK, width=10); d.ellipse((290, 640, 460, 810), fill=(225, 90, 80))
    for y in (870, 930): d.line((240, y, 510, y), fill=(190, 200, 205), width=16)
    for x in (60, 440): d.rounded_rectangle((x, 1330, x + 330, 1600), 30, fill=(75, 135, 205), outline=INK, width=10); d.rounded_rectangle((x, 1580, x + 330, 1660), 20, fill=(95, 155, 225), outline=INK, width=10)
    d.rounded_rectangle((900, 1340, 1640, 1420), 14, fill=(80, 175, 158), outline=INK, width=10); d.rectangle((930, 1420, 1640, 1800), fill=(250, 250, 253), outline=INK, width=10)

# ---------------- pista vista de CIMA (15/12/2026, template "Sou obrigado? É multa?") ----------------
# Base: @organize.io (rua escura vista de cima, carrinhos coloridos). Aqui não aparece gente: só a pista e os carros.
# O asfalto e as faixas são desenhados a cada quadro em render.py (as faixas correm para dar a sensação de movimento);
# esta função é só a versão parada, para quando o cenário aparece desfocado (plano "objeto", cartela, cartão da lei).
ASFALTO, ACOSTAMENTO = (30, 33, 44), (22, 24, 32)
PISTA_X = (250, 830)        # bordas da pista na TELA (1080 de largura): 2 faixas de 290 px
def pista_quadro(img, d, deslocamento=0.0):
    """Desenha a pista direto na tela (1080x1920). deslocamento = quantos px as faixas já andaram."""
    x0, x1 = PISTA_X; meio = (x0 + x1) / 2
    d.rectangle((0, 0, W, H), fill=ACOSTAMENTO)
    d.rectangle((x0, 0, x1, H), fill=ASFALTO)
    for x in (x0 + 10, x1 - 10): d.line((x, 0, x, H), fill=(235, 235, 240), width=8)            # linhas da borda
    passo = 220; dy = deslocamento % passo
    for y in range(-passo, H + passo, passo):                                                  # faixa tracejada do meio
        d.rectangle((meio - 6, y + dy, meio + 6, y + dy + 120), fill=(235, 235, 240))
    for y in range(-400, H + 400, 400):                                                        # postes/árvores no acostamento
        yy = (y + deslocamento * 1.0) % (H + 400) - 200
        for x in (110, W - 110):
            d.ellipse((x - 60, yy - 60, x + 60, yy + 60), fill=(34, 60, 44), outline=(20, 40, 28), width=6)

@lru_cache(maxsize=8)
def carro_de_cima(cor, farol_alto=False):
    """Carrinho visto de cima (180x330), virado para CIMA da tela. RGBA."""
    k = SS; w, h = 180, 330
    img = Image.new("RGBA", ((w + 80) * k, (h + 160) * k), (0, 0, 0, 0)); d = ImageDraw.Draw(img)
    ox, oy = 40 * k, 120 * k
    if farol_alto:   # dois fachos amarelos para a frente
        for fx in (45, 135):
            d.polygon([(ox + (fx - 18) * k, oy + 10 * k), (ox + (fx + 18) * k, oy + 10 * k), (ox + (fx + 40) * k, oy - 115 * k), (ox + (fx - 40) * k, oy - 115 * k)], fill=(255, 235, 120, 190))
    d.rounded_rectangle((ox, oy, ox + w * k, oy + h * k), 46 * k, fill=cor, outline=INK, width=8 * k)
    escuro = tuple(max(0, c - 70) for c in cor)
    d.rounded_rectangle((ox + 26 * k, oy + 62 * k, ox + (w - 26) * k, oy + 120 * k), 18 * k, fill=(120, 170, 220), outline=INK, width=5 * k)   # para-brisa
    d.rounded_rectangle((ox + 30 * k, oy + 128 * k, ox + (w - 30) * k, oy + 245 * k), 16 * k, fill=escuro)                                      # teto
    d.rounded_rectangle((ox + 32 * k, oy + 252 * k, ox + (w - 32) * k, oy + 292 * k), 14 * k, fill=(100, 140, 180), outline=INK, width=4 * k)  # vidro de trás
    for fx in (34, w - 34):   # faróis (frente) e lanternas (trás)
        d.ellipse((ox + (fx - 16) * k, oy + 8 * k, ox + (fx + 16) * k, oy + 30 * k), fill=(255, 245, 190))
        d.rectangle((ox + (fx - 18) * k, oy + (h - 16) * k, ox + (fx + 18) * k, oy + (h - 4) * k), fill=(230, 40, 40))
    return _down(img, (w + 80, h + 160))

@_bg
def pista(d):
    """A mesma pista, parada, no tamanho do mundo (1620x2880 = tela x 1,5)."""
    k = WW / W; x0, x1 = PISTA_X[0] * k, PISTA_X[1] * k; meio = (x0 + x1) / 2
    d.rectangle((0, 0, WW, WH), fill=ACOSTAMENTO); d.rectangle((x0, 0, x1, WH), fill=ASFALTO)
    for x in (x0 + 15, x1 - 15): d.line((x, 0, x, WH), fill=(235, 235, 240), width=12)
    for y in range(0, WH, 330): d.rectangle((meio - 9, y, meio + 9, y + 180), fill=(235, 235, 240))

# nome do cenário (o que a IA escolhe) → função que desenha
CENARIOS = {"cozinha": cozinha, "sala": sala, "restaurante": restaurante, "escritorio": escritorio,
            "onibus": onibus, "rua": rua, "rua_chuva": marginal, "escola": escola, "mercado": mercado, "pista": pista,
            "praca": praca, "quintal": quintal, "portaria": portaria, "loja": loja, "posto_saude": posto_saude}


# ---------------- primeiro plano (09/12/2026) ----------------
# A legenda e a etiqueta do nome moram numa faixa no pé da tela (de FG_Y para baixo). Para não cobrirem ninguém, o pé
# da tela é um MÓVEL do cenário (encosto do banco, mesa, balcão) desenhado na frente das pessoas: o corpo some atrás
# dele e a legenda fica em cima do móvel, nunca em cima de um rosto.
FG_Y = 1430
_PP = {  # cenário → (cor do móvel, cor da borda de cima, tipo)
    "onibus": ((40, 110, 170), (60, 140, 205), "banco"), "cozinha": ((160, 110, 70), (200, 140, 90), "mesa"),
    "restaurante": ((200, 130, 80), (225, 160, 105), "mesa"), "sala": ((90, 110, 190), (110, 130, 210), "sofa"),
    "escritorio": ((120, 125, 140), (230, 230, 235), "mesa"), "rua": ((170, 95, 75), (200, 200, 200), "muro"),
    "rua_chuva": ((45, 45, 55), (90, 90, 105), "carro"), "escola": ((210, 160, 100), (230, 185, 125), "mesa"),
    "mercado": ((60, 60, 70), (150, 150, 160), "balcao"),
    "pista": ((22, 24, 32), (22, 24, 32), "nada"),
    "praca": ((170, 110, 70), (205, 145, 95), "mesa"), "quintal": ((165, 105, 65), (215, 155, 105), "mesa"),
    "portaria": ((140, 92, 55), (235, 230, 220), "mesa"), "loja": ((120, 95, 135), (235, 215, 235), "balcao"),
    "posto_saude": ((63, 157, 140), (235, 245, 243), "mesa"),
}

@lru_cache(maxsize=32)
def primeiro_plano(cenario):
    """Imagem transparente do tamanho da tela com o móvel da frente (de FG_Y até o pé)."""
    cor, borda, tipo = _PP.get(cenario, _PP["sala"])
    img = Image.new("RGBA", (W * SS, H * SS), (0, 0, 0, 0)); d = ImageDraw.Draw(img)
    y = FG_Y * SS; k = SS
    escuro = tuple(max(0, c - 35) for c in cor)
    if tipo == "nada":       # pista vista de cima: não tem móvel na frente
        return _down(img, (W, H))
    if tipo == "banco":      # encosto do banco da frente, com a alça de segurar
        d.rounded_rectangle((-40 * k, y, (W + 40) * k, (H + 200) * k), 120 * k, fill=cor, outline=INK, width=9 * k)
        d.rounded_rectangle((60 * k, y + 40 * k, (W - 60) * k, y + 90 * k), 25 * k, fill=borda)
        d.arc(((W / 2 - 110) * k, y - 70 * k, (W / 2 + 110) * k, y + 70 * k), 180, 360, fill=(200, 200, 205), width=18 * k)
    elif tipo == "sofa":
        d.rounded_rectangle((-60 * k, y, (W + 60) * k, (H + 200) * k), 140 * k, fill=cor, outline=INK, width=9 * k)
        d.line((W / 2 * k, y + 40 * k, W / 2 * k, H * k), fill=escuro, width=8 * k)
    elif tipo == "muro":     # mureta de tijolo
        d.rectangle((0, y, W * k, H * k), fill=cor); d.rectangle((0, y, W * k, y + 40 * k), fill=borda, outline=INK, width=8 * k)
        for i, yy in enumerate(range(y + 40 * k, H * k, 90 * k)):
            d.line((0, yy, W * k, yy), fill=escuro, width=6 * k)
            for xx in range((i % 2) * 90 * k, W * k, 180 * k): d.line((xx, yy, xx, yy + 90 * k), fill=escuro, width=6 * k)
        d.line((0, y, W * k, y), fill=INK, width=9 * k)
    elif tipo == "carro":    # capô do carro, com o limpador
        d.polygon([(0, y + 60 * k), (W * k, y + 60 * k), (W * k, H * k), (0, H * k)], fill=cor)
        d.chord((-200 * k, y - 20 * k, (W + 200) * k, y + 260 * k), 180, 360, fill=borda, outline=INK, width=9 * k)
        d.line((200 * k, y + 120 * k, 520 * k, y + 50 * k), fill=INK, width=12 * k)
    elif tipo == "balcao":   # caixa do mercado, com a esteira
        d.rectangle((0, y, W * k, H * k), fill=cor, outline=INK, width=9 * k)
        d.rectangle((0, y, W * k, y + 70 * k), fill=(35, 35, 40), outline=INK, width=8 * k)
        for xx in range(0, W * k, 60 * k): d.line((xx, y + 10 * k, xx, y + 60 * k), fill=(70, 70, 80), width=4 * k)
    else:                    # mesa (cozinha, restaurante, escritório, escola)
        d.rectangle((0, y + 60 * k, W * k, H * k), fill=escuro)
        d.rounded_rectangle((-30 * k, y, (W + 30) * k, y + 90 * k), 20 * k, fill=borda, outline=INK, width=9 * k)
        d.line((0, y + 90 * k, W * k, y + 90 * k), fill=INK, width=9 * k)
    return _down(img, (W, H))

# ---------------- objetos em close (09/12/2026) ----------------
# O objeto central da história (o envelope, o celular, o bolo...) aparece grande, em cima do móvel. O roteiro pede com
# "plano": "objeto" e "objeto": "<id>" (ids em catalogo.json → objetos). Cada função desenha numa tela 1000x800 (em 2x).
def _nota(d, x, y, ang, k=1.0):
    """Uma nota de dinheiro de desenho (genérica, sem imitar cédula de verdade)."""
    w, h = 420 * k, 210 * k
    cx, cy = x, y; a = math.radians(ang)
    pts = [(-w / 2, -h / 2), (w / 2, -h / 2), (w / 2, h / 2), (-w / 2, h / 2)]
    rot = lambda px, py: (cx + px * math.cos(a) - py * math.sin(a), cy + px * math.sin(a) + py * math.cos(a))
    d.polygon([rot(*p) for p in pts], fill=(120, 175, 215), outline=INK, width=int(10 * k))
    inner = [(-w / 2 + 24 * k, -h / 2 + 24 * k), (w / 2 - 24 * k, -h / 2 + 24 * k), (w / 2 - 24 * k, h / 2 - 24 * k), (-w / 2 + 24 * k, h / 2 - 24 * k)]
    d.polygon([rot(*p) for p in inner], outline=(70, 120, 170), width=int(6 * k))
    cx2, cy2 = rot(-80 * k, 0); r = 55 * k
    d.ellipse((cx2 - r, cy2 - r, cx2 + r, cy2 + r), fill=(150, 200, 230), outline=(70, 120, 170), width=int(6 * k))
    tx, ty = rot(90 * k, 0)
    d.text((tx, ty), "100", font=F("black", int(90 * k)), fill=(40, 80, 130), anchor="mm")

def _obj_envelope_dinheiro(d):
    for i, ang in enumerate((-18, -6, 6)):          # notas saindo do envelope, em leque
        _nota(d, 1000 + i * 60, 620 - i * 40, ang, 1.7)
    d.rounded_rectangle((330, 640, 1670, 1440), 40, fill=(222, 182, 118), outline=INK, width=20)       # envelope pardo
    d.polygon([(330, 660), (1000, 1080), (1670, 660)], fill=(205, 165, 100), outline=INK)
    d.line((330, 660, 1000, 1080), fill=INK, width=18); d.line((1000, 1080, 1670, 660), fill=INK, width=18)
    d.polygon([(330, 1440), (900, 1020), (1100, 1020), (1670, 1440)], fill=(212, 172, 108))
    d.line((330, 1430, 900, 1030), fill=INK, width=14); d.line((1670, 1430, 1100, 1030), fill=INK, width=14)

def _obj_celular(d):
    d.rounded_rectangle((650, 120, 1350, 1520), 90, fill=(35, 35, 45), outline=INK, width=22)
    d.rounded_rectangle((700, 220, 1300, 1420), 40, fill=(235, 240, 245))
    d.rounded_rectangle((900, 160, 1100, 190), 15, fill=(70, 70, 80))
    for i, (lado, w_) in enumerate([(0, 420), (1, 360), (0, 300), (1, 440), (0, 380)]):
        y = 290 + i * 210
        if lado: d.rounded_rectangle((1260 - w_, y, 1260, y + 150), 40, fill=(140, 220, 140), outline=INK, width=8)
        else: d.rounded_rectangle((740, y, 740 + w_, y + 150), 40, fill=(255, 255, 255), outline=INK, width=8)
        for j in range(2):
            x0 = (1260 - w_ + 40) if lado else 780
            d.rounded_rectangle((x0, y + 35 + j * 50, x0 + w_ - 80 - j * 90, y + 60 + j * 50), 12, fill=(150, 150, 160))

def _obj_carteira(d):
    d.rounded_rectangle((420, 520, 1580, 1360), 70, fill=(130, 80, 45), outline=INK, width=22)
    d.rounded_rectangle((470, 380, 1100, 820), 30, fill=(250, 200, 60), outline=INK, width=14)    # cartão
    d.rectangle((520, 480, 660, 580), fill=(220, 220, 210), outline=INK, width=8)
    _nota(d, 1200, 560, -10, 1.3)
    d.rounded_rectangle((420, 760, 1580, 1360), 70, fill=(150, 95, 55), outline=INK, width=22)
    d.rounded_rectangle((470, 810, 1530, 1310), 50, outline=(110, 65, 35), width=10)

def _obj_chave(d):
    d.ellipse((380, 300, 860, 780), outline=(190, 190, 200), width=40); d.ellipse((380, 300, 860, 780), outline=INK, width=8)
    for i, (x, cor) in enumerate(((820, (240, 200, 70)), (900, (200, 200, 210)))):
        a = 0.35 + i * 0.45
        d.ellipse((x - 150, 620 - 150 + i * 60, x + 150, 620 + 150 + i * 60), fill=cor, outline=INK, width=16)
        d.ellipse((x - 50, 620 - 50 + i * 60, x + 50, 620 + 50 + i * 60), fill=(255, 245, 225), outline=INK, width=10)
        x1 = x + 140; y1 = 620 + i * 60
        d.rounded_rectangle((x1, y1 - 50, x1 + 640 - i * 120, y1 + 50), 20, fill=cor, outline=INK, width=14)
        for dx in (420, 500, 580 - i * 120):
            d.rectangle((x1 + dx - 30, y1 + 40, x1 + dx, y1 + 110), fill=cor, outline=INK, width=8)

def _obj_bolo(d): bolo(d, 1000, 900, escala=2.6)

def _obj_conta(d):
    d.polygon([(640, 160), (1360, 160), (1360, 1460), (1300, 1420), (1240, 1460), (1180, 1420), (1120, 1460), (1060, 1420),
               (1000, 1460), (940, 1420), (880, 1460), (820, 1420), (760, 1460), (700, 1420), (640, 1460)],
              fill=(252, 252, 245), outline=INK)
    d.line((640, 160, 640, 1460), fill=INK, width=14); d.line((1360, 160, 1360, 1460), fill=INK, width=14); d.line((640, 160, 1360, 160), fill=INK, width=14)
    d.text((1000, 270), "CONTA", font=F("black", 110), fill=INK, anchor="mm")
    for i in range(6):
        y = 430 + i * 110
        d.rounded_rectangle((720, y, 1050 - (i % 3) * 60, y + 36), 12, fill=(180, 180, 190))
        d.rounded_rectangle((1150, y, 1280, y + 36), 12, fill=(180, 180, 190))
    d.line((700, 1130, 1300, 1130), fill=INK, width=10)
    d.text((720, 1240), "TOTAL", font=F("black", 90), fill=INK, anchor="lm")
    d.rounded_rectangle((1110, 1205, 1290, 1275), 16, fill=(225, 30, 40))

def _obj_presente(d):
    d.rounded_rectangle((480, 640, 1520, 1440), 30, fill=(230, 70, 90), outline=INK, width=22)
    d.rounded_rectangle((420, 500, 1580, 720), 30, fill=(240, 95, 115), outline=INK, width=22)
    d.rectangle((920, 500, 1080, 1440), fill=(255, 214, 0), outline=INK, width=14)
    for sx in (-1, 1):
        d.ellipse((1000 + sx * 40 - (260 if sx < 0 else 0), 280, 1000 + sx * 40 + (260 if sx > 0 else 0), 520), fill=(255, 214, 0), outline=INK, width=16)
    d.ellipse((930, 430, 1070, 540), fill=(255, 214, 0), outline=INK, width=14)

OBJETOS = {"envelope_dinheiro": _obj_envelope_dinheiro, "celular": _obj_celular, "carteira": _obj_carteira,
           "chave": _obj_chave, "bolo": _obj_bolo, "conta": _obj_conta, "presente": _obj_presente}

@lru_cache(maxsize=16)
def objeto(nome):
    """O objeto desenhado (1000x800, fundo transparente), com sombra no chão."""
    tela = Image.new("RGBA", (2000, 1600), (0, 0, 0, 0))
    OBJETOS.get(nome, _obj_envelope_dinheiro)(ImageDraw.Draw(tela))
    tela = tela.crop(tela.getbbox())               # todos os objetos com o mesmo tamanho na tela
    k = min(1500 / tela.width, 1200 / tela.height)
    tela = tela.resize((int(tela.width * k), int(tela.height * k)), Image.LANCZOS)
    img = Image.new("RGBA", (2000, 1600), (0, 0, 0, 0)); d = ImageDraw.Draw(img)
    d.ellipse((1000 - tela.width * 0.45, 1400, 1000 + tela.width * 0.45, 1540), fill=(0, 0, 0, 80))   # sombra
    img.paste(tela, (int(1000 - tela.width / 2), int(1470 - tela.height)), tela)
    return _down(img, (1000, 800))
