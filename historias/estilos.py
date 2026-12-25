"""🎨 Estilos visuais das histórias desenhadas (24/12/2026): o mesmo desenho com outra cara a cada vídeo.

Quem escolhe é o robo/historias.js (rodízio, sem repetir os últimos) e grava em roteiro["estilo"].
Vale só para as cenas com desenho. Legenda, etiqueta, cartelas, lei e votação são desenhadas depois e continuam iguais.
"""
from functools import lru_cache
from PIL import Image, ImageChops, ImageDraw, ImageEnhance, ImageFilter, ImageOps

W, H = 1080, 1920


@lru_cache(maxsize=4)
def _papel(cor, forca):
    """Folha de papel com fibra (feita uma vez): multiplicada no quadro, dá a textura."""
    grao = Image.effect_noise((W // 2, H // 2), forca).filter(ImageFilter.GaussianBlur(0.8)).resize((W, H), Image.BILINEAR)
    return ImageChops.multiply(ImageOps.colorize(grao.point(lambda v: min(255, max(0, v + 100))), "#b3a58c", "#ffffff"), Image.new("RGB", (W, H), cor))


@lru_cache(maxsize=2)
def _pontos(passo):
    """Pontinhos de gibi: branco com bolinhas cinza."""
    p = Image.new("L", (passo * 4, passo * 4), 255)
    ImageDraw.Draw(p).ellipse([passo, passo, passo * 3, passo * 3], fill=0)
    p = p.resize((passo, passo), Image.LANCZOS)
    m = Image.new("L", (W, H))
    for y in range(0, H, passo):
        for x in range(0, W, passo):
            m.paste(p, (x + (passo // 2 if (y // passo) % 2 else 0), y))
    return m


@lru_cache(maxsize=1)
def _tubo():
    """Linhas e cantos escuros de TV antiga."""
    m = Image.new("L", (W, H), 255); d = ImageDraw.Draw(m)
    for y in range(0, H, 6): d.rectangle([0, y, W, y + 1], fill=205)
    v = Image.radial_gradient("L").resize((W, H)).point(lambda x: int(255 - max(0, x - 120) * 0.8))
    return ImageChops.multiply(m, v).convert("RGB")


def _pixel(img, t):
    return img.resize((W // 6, H // 6), Image.BOX).quantize(40, method=Image.Quantize.FASTOCTREE, dither=Image.Dither.NONE).convert("RGB").resize((W, H), Image.NEAREST)


def _gibi(img, t):
    c = ImageEnhance.Color(img).enhance(1.35)
    sombra = ImageOps.invert(img.convert("L")).point(lambda v: 255 if v > 135 else 0)
    escuro = Image.composite(c, ImageEnhance.Brightness(c).enhance(0.72), _pontos(12))
    return ImageChops.multiply(Image.composite(escuro, c, sombra), _papel("#fff6e0", 12))


def _papelao(img, t):
    return ImageChops.multiply(ImageOps.posterize(ImageEnhance.Brightness(img).enhance(1.18), 5), _papel("#f7ead0", 40))


def _tv(img, t):
    r, g, b = img.split()
    k = 4 if int(t * 12) % 17 else 9                       # de vez em quando, um tremidinho
    img = Image.merge("RGB", (ImageChops.offset(r, k, 0), g, ImageChops.offset(b, -k, 0)))
    return ImageChops.multiply(ImageEnhance.Contrast(img).enhance(1.12), _tubo())


def _lapis(img, t):
    """Lápis de cor: cor clara no papel e contorno a lápis."""
    c = ImageOps.grayscale(img)
    borrado = ImageOps.invert(c).filter(ImageFilter.BoxBlur(7))
    contorno = ImageChops.add(c, borrado).point(lambda v: 255 if v > 238 else int(v * 0.85))
    claro = Image.blend(img, Image.new("RGB", (W, H), "#fffaf0"), 0.35)
    return ImageChops.multiply(ImageChops.multiply(claro, contorno.convert("RGB")), _papel("#fffaf0", 34))


ESTILOS = {"pixel": _pixel, "gibi": _gibi, "papel": _papelao, "tv": _tv, "lapis": _lapis}


def estilizada(cena, estilo):
    """Embrulha a função da cena: desenha normal e passa o quadro pelo estilo. Estilo desconhecido ou erro = normal."""
    filtro = ESTILOS.get(estilo)
    if not filtro: return cena
    def sc(img, d, t, T, gt):
        cena(img, d, t, T, gt)
        try: img.paste(filtro(img, gt))
        except Exception as e:  # noqa: BLE001 — o estilo é extra: nunca derruba o vídeo
            print("estilo da história falhou:", e)
    return sc
