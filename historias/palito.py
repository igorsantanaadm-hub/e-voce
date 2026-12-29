"""Bonecos de palito das histórias (28/12/2026, pedido do Igor): estilo "palito", mais um jeito de desenhar as MESMAS pessoas.
Usa a mesma tela (1200x2100) e o mesmo centro da cabeça do bonecos.py, por isso planos, posições e legendas não mudam.
Cada personagem continua reconhecível: cabelo, óculos, barba, gravata e a cor da roupa (que vira a cor do corpo de palito).
O "voce" (quem assiste) é o palito branco, sem rosto. Entra só se "palito" estiver em config.yml → historias → estilos.
"""
import math
from functools import lru_cache
from PIL import Image, ImageChops, ImageDraw, ImageFilter
import desenho as D
from bonecos import T, INK, VOCE, GESTO, curva, esc

CX, CY, R = 600, 735, 300        # cabeça: círculo com o mesmo centro do desenho de sempre
OMBRO, GROSSO = 1190, 62         # altura do ombro e grossura do palito


def _pontas(d, pts, w, cor):
    d.line(pts, fill=cor, width=w, joint="curve")
    for x, y in pts: d.ellipse((x - w / 2, y - w / 2, x + w / 2, y + w / 2), fill=cor)


def _palito(d, pts, cor):
    """Linha grossa, de ponta redonda, com contorno: lê bem em cima de qualquer cenário."""
    _pontas(d, pts, GROSSO + 26, INK); _pontas(d, pts, GROSSO, cor)


def _corpo(d, p, expr):
    cor = p["roupa"]; g = GESTO.get(expr, GESTO["neutro"])
    tronco = [(CX, CY + R - 10), (CX, 2300)]
    bracos = [[(CX, OMBRO), cot, mao] for cot, mao in g]
    for pts in [tronco] + bracos: _pontas(d, pts, GROSSO + 26, INK)      # todo o contorno antes da cor: a junção fica limpa
    for pts in [tronco] + bracos: _pontas(d, pts, GROSSO, cor)
    for _, _, (x, y) in bracos: d.ellipse((x - 54, y - 54, x + 54, y + 54), fill=p["pele"], outline=INK, width=13)
    if p.get("gravata"): d.polygon([(CX - 46, 1130), (CX + 46, 1130), (CX + 22, 1200), (CX + 60, 1420), (CX, 1490), (CX - 60, 1420), (CX - 22, 1200)], fill=(45, 42, 60), outline=INK, width=8)


def _cabelo_tras(d, e, c):
    if e == "longo": d.rounded_rectangle((CX - 365, CY - 330, CX + 365, CY + 440), 300, fill=c, outline=INK, width=16)
    if e == "coque": d.ellipse((CX - 140, CY - 540, CX + 140, CY - 260), fill=c, outline=INK, width=16)
    if e == "black": d.ellipse((CX - 440, CY - 480, CX + 440, CY + 300), fill=c, outline=INK, width=16)


def _cabelo_frente(img, e, c):
    """A franja é a parte de cima da própria cabeça, pintada: nunca sai do círculo."""
    if e == "careca": return
    cab = Image.new("L", T, 0); ImageDraw.Draw(cab).ellipse((CX - R, CY - R, CX + R, CY + R), fill=255)
    f = Image.new("L", T, 0); d = ImageDraw.Draw(f)
    if e == "curto": d.polygon([(0, 0), (1200, 0), (1200, CY - 40), (CX + 215, CY - 150), (CX + 90, CY - 110), (CX - 40, CY - 185), (CX - 170, CY - 115), (0, CY - 60)], fill=255)
    elif e == "longo": d.polygon([(0, 0), (1200, 0), (1200, CY + 40), (CX + 230, CY - 70), (CX + 60, CY - 215), (CX - 160, CY - 120), (CX - 250, CY + 20), (0, CY + 40)], fill=255)
    else: d.chord((CX - 420, CY - 620, CX + 420, CY - 150), 0, 360, fill=255)
    img.paste(c + (255,), (0, 0), ImageChops.multiply(cab, f))


@lru_cache(maxsize=64)
def base(nome, expr):
    p = VOCE if nome == "voce" else D.PESSOAS[nome]; img = Image.new("RGBA", T, (0, 0, 0, 0)); d = ImageDraw.Draw(img)
    _cabelo_tras(d, p["estilo"], p["cabelo"])
    _corpo(d, p, expr)
    d.ellipse((CX - R, CY - R, CX + R, CY + R), fill=p["pele"])
    if p.get("barba"):
        m = Image.new("L", T, 0); q = ImageDraw.Draw(m); q.ellipse((CX - R, CY - R, CX + R, CY + R), fill=255); q.rectangle((0, 0, 1200, CY + 90), fill=0); q.ellipse((CX - 190, CY - 60, CX + 190, CY + 225), fill=0)
        img.paste(esc(p["cabelo"], 1.3) + (255,), (0, 0), m)
    _cabelo_frente(img, p["estilo"], p["cabelo"])
    ImageDraw.Draw(img).ellipse((CX - R - 8, CY - R - 8, CX + R + 8, CY + R + 8), outline=INK, width=22)
    return img


def _rosto(d, p, expr, boca, piscando, olhar):
    ey, dx = CY + 10, olhar * 26
    for ex, s in ((CX - 115, 1), (CX + 115, -1)):
        x = ex + dx
        if piscando or expr == "feliz" and not boca: d.arc((x - 42, ey - 34, x + 42, ey + 44), 195 if expr == "feliz" else 15, 345 if expr == "feliz" else 165, fill=INK, width=18)
        else:
            h = {"surpreso": 54, "desconfiado": 22}.get(expr, 38); d.ellipse((x - 27, ey - h, x + 27, ey + h), fill=INK); d.ellipse((x - 4, ey - h + 9, x + 14, ey - h + 27), fill=(255, 255, 255))
        ang = {"bravo": 24, "triste": -22, "desconfiado": 12}.get(expr, 0); dy = math.tan(math.radians(ang)) * 58 * s
        by = ey - (118 if expr == "surpreso" else 82) - (26 if expr == "desconfiado" and s < 0 else 0)
        _pontas(d, [(x - 58, by - dy), (x + 58, by + dy)], 18, INK)
    if p.get("oculos"):
        for ex in (CX - 115, CX + 115): d.ellipse((ex + dx - 86, ey - 80, ex + dx + 86, ey + 86), outline=(70, 50, 75), width=14)
        d.line((CX + dx - 30, ey, CX + dx + 30, ey), fill=(70, 50, 75), width=14)
    x, my = CX + dx * .6, CY + 150
    if boca:
        h, w = (34, 58) if boca == 1 else (62, 66); d.ellipse((x - w, my - h * .7, x + w, my + h), fill=(130, 35, 50), outline=INK, width=13)
    elif expr == "feliz": d.chord((x - 88, my - 78, x + 88, my + 52), 0, 180, fill=(130, 35, 50), outline=INK, width=13)
    elif expr in ("triste", "bravo"): d.arc((x - 72, my - 8, x + 72, my + 88), 205, 335, fill=INK, width=18)
    elif expr == "surpreso": d.ellipse((x - 34, my - 34, x + 34, my + 46), fill=(130, 35, 50), outline=INK, width=13)
    elif expr == "desconfiado": d.line(curva((x - 62, my + 16), (x + 10, my + 22), (x + 66, my - 10)), fill=INK, width=18, joint="curve")
    else: d.arc((x - 66, my - 52, x + 66, my + 26), 25, 155, fill=INK, width=18)


@lru_cache(maxsize=1024)
def sprite(nome, expr="neutro", boca=0, piscando=False, olhar=0):
    """Os mesmos argumentos do bonecos.sprite."""
    img = base(nome, expr).copy()
    if nome != "voce": _rosto(ImageDraw.Draw(img), D.PESSOAS[nome], expr, boca, piscando, olhar)
    return img.resize((560, 980), Image.LANCZOS)


@lru_cache(maxsize=2)
def _quadriculado(w, h):
    m = Image.new("L", (w, h), 0); d = ImageDraw.Draw(m)
    for x in range(0, w, 54): d.line((x, 0, x, h), fill=46, width=2)
    for y in range(0, h, 54): d.line((0, y, w, y), fill=46, width=2)
    return m


def papel(img):
    """O cenário vira um desenho clarinho em papel quadriculado: o lugar continua reconhecível e o palito se destaca."""
    f = Image.blend(img.convert("RGB").filter(ImageFilter.GaussianBlur(2)), Image.new("RGB", img.size, (255, 251, 240)), .56)
    f.paste((120, 150, 190), (0, 0), _quadriculado(*img.size))
    return f
