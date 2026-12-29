"""🎨 Desenha o vídeo de uma HISTÓRIA do E Você? (05/12/2026; enquadramento novo em 09/12/2026).

Uso:  python historias/render.py roteiro.json saida.mp4
- roteiro.json: o "roteiro" da pauta (tipo historia), escrito pela IA e conferido pelo robo/historias.js.
- Imprime no fim uma linha JSON: {"ok": true, "arquivo": "..."}

Tudo de graça: vozes gravadas pelo robo/historias.js (Gemini TTS; reserva Kokoro) ou, sem elas, a voz do Edge; desenho com Pillow, montagem com FFmpeg.
Os personagens, cenários e objetos estão em desenho.py; nomes, vozes e templates em catalogo.json.

Como a tela é montada (09/12/2026, depois de ver "O envelope esquecido no ônibus"):
- O fundo é o cenário. As pessoas são coladas direto na TELA, em lugares fixos por plano, para nunca sair rosto cortado.
- O pé da tela (de FG_Y para baixo) é um móvel do cenário na frente das pessoas (encosto do banco, mesa, balcão).
  A legenda e a etiqueta do nome ficam em cima dele: nunca cobrem um rosto.
- Planos: aberto (o lugar, todo mundo pequeno), dupla (todos de meio corpo), close (só quem fala),
  reacao (close em quem ESCUTA, enquanto o outro fala) e objeto (o objeto da história em close).
"""
import json, math, os, re, shutil, subprocess, sys, tempfile, zlib

AQUI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, AQUI)
import motor
from motor import *            # noqa: F401,F403  (W, H, F, txt, box_text, cap_words, build, tone, place...)
from desenho import *          # noqa: F401,F403  (sprite, boneco, camera, CENARIOS, chuva, legenda_tito, FG_Y...)
from PIL import Image, ImageDraw, ImageFilter, ImageOps
from functools import lru_cache
from estilos import estilizada
import bonecos as novos
NOVO = {"ligado": True}         # bonecos novos (26/12/2026); o roteiro traz "bonecos": "antigo" para voltar aos de antes

CAT = json.load(open(os.path.join(AQUI, "catalogo.json"), encoding="utf-8"))
P = CAT["personagens"]
CUR = {"quem": None}            # quem está falando E aparece na tela agora (para a etiqueta do nome)
AZUL, LARANJA, AMARELO, FUNDO = (58, 134, 255), (247, 127, 0), (255, 209, 102), (30, 16, 53)   # as cores do debate (balança)

# ------------------------------------------------------------------ peças
@lru_cache(maxsize=160)
def spr(nome, expr, b, pisc, olhar, esc):
    s = (novos.sprite if NOVO["ligado"] else sprite)(nome, expr, b, pisc, olhar)
    return s.resize((int(s.width * esc), int(s.height * esc)), Image.LANCZOS) if esc != 1 else s

@lru_cache(maxsize=16)
def spr_voce(esc):
    return boneco(escala=esc)

# Onde fica o centro da cabeça dentro de cada desenho (em pixels do desenho sem escala)
CABECA_PESSOA = (280, 343)     # sprite 560x980
CABECA_VOCE = (200, 148)       # boneco 400x900

# Lugares na tela: plano → nº de pessoas → (escala, altura do centro da cabeça, [x de cada um]).
# Conferido no papel: nenhuma cabeça sai da tela e o corpo de todos termina atrás do móvel da frente (FG_Y).
LUGARES = {
    "aberto": {1: (0.70, 1060, [540]), 2: (0.66, 1080, [330, 750]), 3: (0.62, 1080, [210, 540, 870]), 4: (0.54, 1100, [160, 400, 680, 920])},
    "dupla":  {1: (1.00, 900, [540]), 2: (0.92, 900, [300, 780]), 3: (0.70, 1000, [200, 540, 880]), 4: (0.60, 1060, [150, 410, 670, 930])},
    "close":  {1: (1.40, 860, [540])},
}

def colar(img, nome, x, hy, esc, expr="neutro", falando=False, gt=0.0, olhar=0):
    """Cola uma pessoa (ou o 'você') com o centro da cabeça em (x, hy) da tela."""
    esc = round(esc, 2)
    if nome != "voce" and P[nome]["faixa"] == "crianca":       # criança: menor e com a cabeça mais baixa
        hy += 70 * esc; esc *= 0.84
    if nome == "voce" and NOVO["ligado"]:
        s = spr("voce", "neutro", 0, False, 0, esc); cx, cy = CABECA_PESSOA; k = esc
    elif nome == "voce":
        s = spr_voce(round(esc * 1.5, 2)); cx, cy = CABECA_VOCE; k = esc * 1.5
    else:
        b = boca_de(boca(gt)) if falando else 0
        s = spr(nome, expr, b, piscar(gt, len(nome)), olhar, esc); cx, cy = CABECA_PESSOA; k = esc
    img.paste(s, (int(x - cx * k), int(hy - cy * k)), s)

# Variação do cenário (26/12/2026, pedido do Igor): cada história sorteia, pelo título, o lado e o tom das cores do lugar.
VARIANTE = {"n": 0}
COM_LETREIRO = {"restaurante", "escola", "mercado", "loja", "portaria", "posto_saude"}   # tem texto: não pode espelhar
AO_AR_LIVRE = {"rua", "rua_chuva", "praca", "quintal", "pista"}                         # céu e grama não mudam de cor
def variar(img, cenario, espelha=False):
    n = VARIANTE["n"]
    if cenario == "pista": return img
    if espelha and n % 2 and cenario not in COM_LETREIRO: img = ImageOps.mirror(img)
    giro = 0 if cenario in AO_AR_LIVRE else (0, 10, -10, -16)[(n >> 1) % 4]
    if not giro: return img
    alfa = img.getchannel("A") if img.mode == "RGBA" else None
    h, s, v = img.convert("RGB").convert("HSV").split()
    img = Image.merge("HSV", (h.point(lambda x: (x + giro) % 256), s, v)).convert("RGB")
    if alfa: img.putalpha(alfa)
    return img

@lru_cache(maxsize=16)
def frente_de(cenario): return variar(primeiro_plano(cenario), cenario)

@lru_cache(maxsize=48)
def fundo(cenario, plano):
    """O cenário já enquadrado para o plano (guardado: é o mesmo em todos os quadros da cena)."""
    w = variar(CENARIOS.get(cenario, CENARIOS["sala"])(), cenario, True)
    luz = novos.luz if NOVO["ligado"] and cenario != "pista" else (lambda f: f)   # fundo mais suave: a pessoa se destaca
    if plano == "aberto": return luz(camera(w, 1.0))
    if plano == "dupla": return luz(camera(w, 1.2, WW / 2, 1250))
    fr = camera(w, 1.5, WW / 2, 1050).filter(ImageFilter.GaussianBlur(6))       # close: fundo desfocado
    if plano == "objeto": fr = Image.blend(fr, Image.new("RGB", fr.size, (20, 14, 30)), 0.45)
    return fr

def whoosh(): return tone(300, 0.25, 0.25, 9, noise=0.95)
def dun():
    a = tone(70, 0.9, 0.9, 3.5); place(a, tone(55, 1.1, 0.9, 3.0), 0.0); return a
def pop(): return tone(880, 0.12, 0.5, 30)
def sons(pcm, total, timeline):
    for st, en, s in timeline:
        for kind, off in s.get("sfx", []):
            place(pcm, {"whoosh": whoosh, "dun": dun, "pop": pop}[kind](), st + off)

# ------------------------------------------------------------------ cenas
def destaque(img, c, tpl, gt):
    """A etiqueta amarela fica no ALTO da tela (acima das cabeças), não mais em cima do rosto."""
    if not c.get("destaque"): return
    if tpl != "quem_esta_errado" and gt < 3.0: return      # nos 3 primeiros segundos o alto é do título
    t = str(c["destaque"]).upper()
    box_text(ImageDraw.Draw(img), (W / 2, 300), t, fit(t, "black", 72, 900), BLACK, YEL)

def sinal_de(img, ex, t):
    """Um "?" ou "!" ao lado de quem escuta (plano de reação)."""
    k = ease(t / 0.3)
    if k > 0: txt(ImageDraw.Draw(img), (870, 520), "!" if ex in ("surpreso", "bravo") else "?", F("black", int(190 * k) + 1), YEL, stroke=12, sf=INK)

def quadro(c, falante, voce=False):
    """Quem aparece e em que plano (vale para o 2D e para o 3D): (plano, presentes, expressões, ouvinte)."""
    presentes = [p for p in (c.get("presentes") or []) if p in P][:3]
    if falante in P and falante not in presentes: presentes = (presentes + [falante])[-3:]
    expr = {e["personagem"]: e["expressao"] for e in (c.get("expressoes") or []) if e.get("personagem") in P}
    plano = c.get("plano") or "aberto"
    ouvintes = [p for p in presentes if p != falante]
    # quem reage vai se revezando (09/12: era sempre o 1º da lista, e a mesma pessoa aparecia o vídeo todo)
    ouvinte = ouvintes[len(c.get("texto", "")) % len(ouvintes)] if ouvintes else None
    if plano == "reacao" and not ouvinte: plano = "close"
    if plano in ("close", "reacao") and not presentes: plano = "aberto"
    return plano, presentes, expr, ouvinte

def cena_pessoas(c, falante, tpl, voce=False):
    """Cenário + personagens presentes no plano pedido; o falante mexe a boca."""
    plano, presentes, expr, ouvinte = quadro(c, falante, voce)
    def sc(img, d, t, T, gt):
        img.paste(fundo(c.get("cenario"), "close" if plano == "reacao" else plano))
        empurra = 1 + (0.05 if plano in ("close", "reacao") else 0.03) * t / T      # câmera chegando devagar
        if plano in ("close", "reacao"):
            alvo = falante if (plano == "close" and falante in presentes) else (ouvinte if plano == "reacao" else presentes[0])
            esc, hy, xs = LUGARES["close"][1]
            ex = expr.get(alvo, "neutro")
            colar(img, alvo, xs[0], hy, esc * empurra, ex, alvo == falante, gt)
            if plano == "reacao": sinal_de(img, ex, t)
            CUR["quem"] = falante if falante in P else None       # a etiqueta diz de quem é a VOZ
        else:
            gente = (["voce"] if voce else []) + presentes
            n = min(len(gente), 4); gente = gente[:n]
            if n:
                esc, hy, xs = LUGARES[plano].get(n) or LUGARES["dupla"][n]
                for nome, x in zip(gente, xs):
                    olhar = 1 if x < W / 2 - 10 else (-1 if x > W / 2 + 10 else 0)
                    colar(img, nome, x, hy, esc * empurra, expr.get(nome, "neutro"), nome == falante, gt, olhar)
            CUR["quem"] = falante if falante in presentes else None
        if c.get("clima") == "chuva": chuva(ImageDraw.Draw(img), t, 120, W, H)
        frente = frente_de(c.get("cenario")); img.paste(frente, (0, 0), frente)
        destaque(img, c, tpl, gt)
    return sc

def cena_objeto(c, falante, tpl):
    """O objeto da história em close, em cima do móvel do cenário (09/12/2026: o envelope nunca aparecia)."""
    nome = c.get("objeto")
    def sc(img, d, t, T, gt):
        CUR["quem"] = None
        img.paste(fundo(c.get("cenario"), "objeto"))
        frente = frente_de(c.get("cenario")); img.paste(frente, (0, 0), frente)
        o = objeto(nome)
        k = 1.2 * (0.88 + 0.12 * ease(t / 0.45)) * (1 + 0.04 * t / T)
        o = o.resize((int(o.width * k), int(o.height * k)), Image.BILINEAR)
        base = FG_Y + 30 + int(8 * math.sin(gt * 2.2))           # balança de leve
        img.paste(o, (int(W / 2 - o.width / 2), int(base - o.height * 0.92)), o)
        destaque(img, c, tpl, gt)
    return sc

# ------------------------------------------------------------------ cenas em 3D (26/12/2026): plastico, massinha e cenario3d
# Aqui só se decide QUEM aparece, o plano, a expressão e a abertura da boca. Quem desenha é o historias/cena3d.js, no Chrome.
# Voz, legenda, título, etiqueta e votação são os mesmos. Se a filmagem falhar, a história inteira sai no desenho 2D.
TRES_D = ("plastico", "massinha", "cenario3d")
def aparencia(nome, expr, fala, olha):
    if nome == "voce": return {"voce": 1, "olha": olha}
    p, cor = PESSOAS[nome], lambda c: "#%02x%02x%02x" % tuple(c)
    return {"pele": cor(p["pele"]), "cabelo": cor(p["cabelo"]), "cabeloClaro": sum(p["cabelo"]) > 500, "estilo": p["estilo"], "roupa": cor(p["roupa"]),
            "oculos": bool(p.get("oculos")), "barba": bool(p.get("barba")), "gravata": bool(p.get("gravata")), "mulher": P[nome]["genero"] == "f",
            "crianca": P[nome]["faixa"] == "crianca", "expr": expr, "fala": fala, "olha": olha}

def hora_do_dia(k):
    """Fim de tarde só em metade das histórias, e nunca se o texto fala em outra hora do dia."""
    texto = " ".join(c.get("texto", "") for c in k["cenas"]).lower()
    return "tarde" if VARIANTE["n"] % 2 and not re.search(r"manhã|madrugada|noite|meio-dia|almoço|chuva", texto) else "dia"

def cena_3d(c, falante, tpl, estilo, cena2d, ident, hora, voce=False, n_pista=0):
    """Devolve (pedido para a filmagem, função da cena). Sem quadros filmados, a função é a cena 2D de sempre."""
    plano, presentes, expr, ouvinte = quadro(c, falante, voce); alvo = None
    ped = {"id": ident, "estilo": estilo, "cenario": c.get("cenario"), "variante": VARIANTE["n"], "hora": hora, "gente": []}
    if c.get("cenario") == "pista": ped.update(plano="pista", jeito=n_pista % 3)
    elif c.get("plano") == "objeto": ped.update(plano="objeto", objeto=c.get("objeto"))
    else:
        if plano in ("close", "reacao"):
            alvo = falante if (plano == "close" and falante in presentes) else (ouvinte if plano == "reacao" else presentes[0]); gente = [alvo]
        else: gente = ((["voce"] if voce else []) + presentes)[:4]
        meio = (len(gente) - 1) / 2
        ped.update(plano=plano, gente=[aparencia(p, expr.get(p, "neutro"), p == falante, 0 if alvo or i == meio else (1 if i < meio else -1)) for i, p in enumerate(gente)])
    pessoas = ped["plano"] not in ("pista", "objeto")
    def sc(img, d, t, T, gt):
        q = ped.get("quadros")
        if not q: return cena2d(img, d, t, T, gt)
        img.paste(filmado(q[min(len(q) - 1, int(t * ped["fps"]))]))
        # sem etiqueta na reação: no 3D ela cairia no peito de quem escuta, com o nome de quem fala
        CUR["quem"] = falante if pessoas and falante in presentes and alvo in (None, falante) else None
        if plano == "reacao" and alvo: sinal_de(img, expr.get(alvo, "neutro"), t)
        destaque(img, c, tpl, gt)
    return ped, sc

@lru_cache(maxsize=4)
def filmado(arq): return Image.open(arq).convert("RGB").resize((W, H), Image.LANCZOS)

def filmar(timeline, pasta):
    """Filma as cenas 3D da história (historias/filmar3d.js). Tudo ou nada: erro = história inteira em 2D."""
    peds = []
    for st, en, s in timeline:
        ped = s.get("ped3d")
        if not ped: continue
        fps = 8 if ped["estilo"] == "massinha" else 15        # a massinha é "travadinha" de propósito
        ped.update(fps=fps, dur=en - st)
        n = max(1, math.ceil((en - st) * fps))
        # a boca de cada quadro é o volume da voz naquele pedacinho de tempo
        ped["boca"] = [round(boca(st + i / fps), 2) for i in range(n)]
        peds.append(ped)
    if not peds: return
    arq = os.path.join(pasta, "pedido.json")
    json.dump({"cenas": peds}, open(arq, "w", encoding="utf-8"))
    try:
        r = subprocess.run(["node", os.path.join(AQUI, "filmar3d.js"), arq, pasta], capture_output=True, text=True, timeout=25 * 60)
        if r.returncode: raise RuntimeError(r.stderr.strip()[-300:])
        for ped in peds:
            ped["quadros"] = [os.path.join(pasta, "%s-%04d.jpg" % (ped["id"], i)) for i in range(len(ped["boca"]))]
            if not all(os.path.exists(a) for a in ped["quadros"]): raise RuntimeError("faltou quadro da cena " + ped["id"])
        print(r.stdout.strip())
    except Exception as e:  # noqa: BLE001 — o estilo é extra: nunca derruba o vídeo
        for ped in peds: ped.pop("quadros", None)
        print("AVISO: as cenas 3D falharam; a história sai no desenho 2D. Motivo:", e)

def cena_cartela(c):
    def sc(img, d, t, T, gt):
        CUR["quem"] = None
        img.paste(Image.blend(fundo(c.get("cenario"), "aberto"), Image.new("RGB", (W, H), (10, 8, 14)), 0.78)); d2 = ImageDraw.Draw(img)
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

# ------------------------------------------------------------------ "Sou obrigado? É multa?" (15/12/2026)
# Base: @organize.io. Trânsito = pista vista de CIMA, à noite, com o SEU carro (azul) e o outro (vermelho). Sem gente.
AZUL_CARRO, VERMELHO_CARRO = (40, 110, 230), (220, 50, 50)
def cena_pista(c, tpl, n):
    """n = quantas cenas de pista já vieram antes: os carros mudam de lugar a cada cena (atrás, colado, do lado)."""
    jeito = n % 3
    def sc(img, d, t, T, gt):
        CUR["quem"] = None
        pista_quadro(img, d, gt * 260)                       # as faixas correm: o carro está andando
        x0, x1 = PISTA_X; esq, dir_ = x0 + (x1 - x0) * 0.25, x0 + (x1 - x0) * 0.75
        voce = carro_de_cima(AZUL_CARRO)
        balanco = 6 * math.sin(gt * 3.1)
        img.paste(voce, (int(esq - voce.width / 2 + balanco), 560), voce)
        box_text(d, (int(esq + balanco), 600), "VOCÊ", F("black", 40), BLACK, YEL, pad=(16, 6), r=10)   # a etiqueta do seu carro
        if jeito == 0:   # o outro chega por trás, na mesma faixa
            y = int(1350 - 380 * ease(t / max(T, 0.1)))
            outro = carro_de_cima(VERMELHO_CARRO, farol_alto=False); img.paste(outro, (int(esq - outro.width / 2), y), outro)
        elif jeito == 1:  # colado e piscando o farol alto
            pisca = int(gt * 2.5) % 2 == 0
            outro = carro_de_cima(VERMELHO_CARRO, farol_alto=pisca); img.paste(outro, (int(esq - outro.width / 2 - balanco), 930), outro)
        else:            # do lado, na faixa da direita
            outro = carro_de_cima(VERMELHO_CARRO); img.paste(outro, (int(dir_ - outro.width / 2), int(820 + 40 * math.sin(gt * 1.3))), outro)
        destaque(img, c, tpl, gt)
    return sc

def cena_lei(lei):
    """O cartão da lei: código e artigo, o que diz, e a pena num carimbo vermelho (entra quando a voz chega nela)."""
    def sc(img, d, t, T, gt):
        CUR["quem"] = None
        img.paste(grad((24, 30, 58), (8, 10, 22))); d = ImageDraw.Draw(img)
        k = ease(t / 0.4)
        box_text(d, (W / 2, 300), "O QUE DIZ A LEI", F("black", 62), BLACK, YEL)
        # o cartão
        y0 = int(400 + (1 - k) * 80)
        d.rounded_rectangle((70, y0 + 14, W - 50, y0 + 620 + 14), 40, fill=(4, 4, 10))
        d.rounded_rectangle((60, y0, W - 60, y0 + 620), 40, fill=(250, 250, 252), outline=WHITE, width=6)
        d.rounded_rectangle((60, y0, W - 60, y0 + 130), 40, fill=(32, 44, 92)); d.rectangle((60, y0 + 90, W - 60, y0 + 130), fill=(32, 44, 92))
        txt(d, (W / 2, y0 + 66), lei.get("codigo", "").upper(), fit(lei.get("codigo", "").upper(), "black", 64, 900), WHITE)
        art = lei.get("artigo", "").upper()
        txt(d, (W / 2, y0 + 220), art, fit(art, "black", 92, 900), (32, 44, 92))
        f, t2 = caber(lei.get("resumo", ""), 860, 300, linhas=4, maior=68, menor=44)
        d.multiline_text((W / 2, y0 + 430), t2, font=f, fill=INK, anchor="mm", align="center", spacing=10)
        # a pena entra depois de ~45% da fala (é quando a voz chega nela)
        kp = ease((t - T * 0.45) / 0.35)
        if kp > 0 and lei.get("pena"):     # carimbo vermelho, em até 2 linhas, que "bate" na tela ("R$" nunca longe do valor)
            fp, tp = caber(lei["pena"].upper().replace("R$ ", "R$¤"), 860, 220, linhas=2, maior=88, menor=52)
            tp = tp.replace("¤", " ")
            z = 1.25 - 0.25 * kp; cy = y0 + 800
            hw, hh = 470 * z, 130 * z
            d.rounded_rectangle((W / 2 - hw + 10, cy - hh + 12, W / 2 + hw + 10, cy + hh + 12), 26, fill=(60, 0, 8))
            d.rounded_rectangle((W / 2 - hw, cy - hh, W / 2 + hw, cy + hh), 26, fill=RED, outline=WHITE, width=6)
            d.multiline_text((W / 2, cy), tp, font=F("black", int(fp.size * z)), fill=WHITE, anchor="mm", align="center", spacing=8)
        if lei.get("fonte"): txt(d, (W / 2, y0 + 1010), "Fonte: " + lei["fonte"], F("bold", 42), (190, 200, 235), maxw=940)
    return sc

# ------------------------------------------------------------------ tela final do voto (09/12/2026: no estilo do debate)
# 28/12/2026: a pessoa comenta a PALAVRA (PAGO ou NÃO PAGO), não mais a letra (A ou B). Palavras curtas: uma de cada lado.
MAX_LADO = (CAT.get("limites") or {}).get("palavra_voto", 14)
def caber(texto, larg, alt, linhas=2, maior=120, menor=54):
    """Maior fonte em que o texto cabe INTEIRO em até `linhas` linhas (nunca corta palavra)."""
    for tam in range(maior, menor - 1, -4):
        f = F("black", tam); q = wrap(texto, f, larg).split("\n")
        if len(q) <= linhas and all(f.getlength(x) <= larg for x in q) and len(q) * tam * 1.12 <= alt:
            return f, "\n".join(q)
    # 12/12/2026: palavra muito comprida ("DESCONSTITUCIONALIZAÇÃO") passava da borda mesmo na menor letra.
    # Nunca corta a palavra: a letra continua diminuindo (até 30) até tudo caber na largura.
    tam = menor
    while tam > 30:
        f = F("black", tam); q = wrap(texto, f, larg).split("\n")
        if all(f.getlength(x) <= larg for x in q) and len(q) * tam * 1.12 <= alt: return f, "\n".join(q)
        tam -= 2
    f = F("black", 30); return f, wrap(texto, f, larg)

def cartao(img, d, caixa, cor, texto, rosto=None, escuro=False):
    x0, y0, x1, y1 = caixa; alt = y1 - y0
    d.rounded_rectangle((x0 + 10, y0 + 14, x1 + 10, y1 + 14), 50, fill=(12, 6, 22))         # sombra
    d.rounded_rectangle(caixa, 50, fill=cor, outline=WHITE, width=8)
    cy = (y0 + y1) / 2; x_txt = x0 + 40          # sem letra A, B ou C: a pessoa comenta a palavra
    if rosto:
        face = spr(rosto, "desconfiado", 0, False, 0, round(min(0.34, (alt - 30) / 600), 2))
        face = face.crop((0, 0, face.width, int(face.width * 1.05)))
        img.paste(face, (int(x_txt - 10), int(cy - face.height / 2)), face); x_txt += face.width + 10
    larg = x1 - 40 - x_txt
    f, t = caber(texto.upper(), larg, alt - 40)
    d.multiline_text((x_txt + larg / 2, cy), t, font=f, fill=FUNDO if escuro else WHITE, anchor="mm", align="center", spacing=6)

def cartao_lado(d, caixa, cor, texto):
    """Cartão da tela dividida: só a palavra, do maior tamanho que couber."""
    x0, y0, x1, y1 = caixa
    d.rounded_rectangle((x0 + 10, y0 + 14, x1 + 10, y1 + 14), 50, fill=(12, 6, 22))         # sombra
    d.rounded_rectangle(caixa, 50, fill=cor, outline=WHITE, width=8)
    f, t = caber(texto.upper(), x1 - x0 - 50, y1 - y0 - 60, maior=150)
    d.multiline_text(((x0 + x1) / 2, (y0 + y1) / 2), t, font=f, fill=WHITE, anchor="mm", align="center", spacing=10)

def cena_voto(k):
    tpl = "novela" if k.get("serie") else k["template"]      # novela: vota-se nas 2 palavras, não nos personagens
    if tpl == "quem_esta_errado":
        itens = [(e["nome"], e["personagem"]) for e in k["elenco"][:3]]
    else:
        itens = [(o, None) for o in ((k["pergunta"].get("opcoes") or []) + ["SIM", "NÃO"])[:2]]
    n = len(itens)
    lados = tpl != "quem_esta_errado" and all(len(o) <= MAX_LADO for o, _ in itens)   # opção comprida: um cartão embaixo do outro
    cores = [(AZUL, False), (LARANJA, False), (AMARELO, True)]
    def sc(img, d, t, T, gt):
        CUR["quem"] = None; CUR["voto"] = True
        img.paste(grad((52, 28, 92), FUNDO)); d = ImageDraw.Draw(img)
        if tpl == "quem_esta_errado":
            topo, alt, gap = 300, (300 if n == 2 else 250), 46
        else:
            titulo = {"na_minha_cidade": "ISSO É JUSTO?", "novela": "VOCÊ DECIDE"}.get(tpl, "E VOCÊ?")
            txt(d, (W / 2, 250), titulo, fit(titulo, "black", 120, 960), AMARELO, stroke=10, sf=FUNDO)
            topo, alt, gap = 380, 330, 90
        fim = 1010 if lados else topo + n * alt + (n - 1) * gap        # onde acabam os cartões
        for i, (texto, rosto) in enumerate(itens):
            p = ease((t - 0.15 - i * 0.3) / 0.45)            # cada opção entra deslizando, uma de cada lado
            if p <= 0: continue
            y0 = topo + i * (alt + gap); dx = (1 - p) * (1200 if i % 2 == 0 else -1200)
            cor, escuro = cores[i]
            if lados:
                dx = (1 - p) * (-600 if i == 0 else 600); x0 = 40 if i == 0 else 555
                cartao_lado(d, (x0 + dx, 400, x0 + 485 + dx, fim), cor, texto)
                if i == 1 and p > 0.9:
                    y = fim - 72                                     # embaixo, para não cobrir as palavras
                    d.ellipse((W / 2 - 58, y - 58, W / 2 + 58, y + 58), fill=FUNDO, outline=WHITE, width=6)
                    d.text((W / 2, y), "OU", font=F("black", 58), fill=WHITE, anchor="mm")
                continue
            cartao(img, d, (60 - dx, y0, W - 60 - dx, y0 + alt), cor, texto, rosto, escuro)
            if tpl != "quem_esta_errado" and i == 0 and p > 0.9:
                txt(d, (W / 2, y0 + alt + gap / 2 + 6), "OU", F("black", 64), WHITE)
        # "COMENTA" e, embaixo, as palavras nas cores dos cartões, pulsando
        pc = ease((t - 0.15 - n * 0.3) / 0.4)
        if pc > 0:
            partes = []
            for i, (texto, _) in enumerate(itens):
                partes.append((texto.upper(), cores[i][0]))
                if i < n - 1: partes.append((", " if i < n - 2 else " OU ", WHITE))
            frase = "".join(s for s, _ in partes)
            tam = fit(frase, "black", 88, 930, 26).size
            f = F("black", int(tam * (1 + 0.05 * math.sin(gt * 6))))
            txt(d, (W / 2, fim + 95), "COMENTA", F("black", 84), WHITE, stroke=8, sf=FUNDO)
            x = W / 2 - f.getlength(frase) / 2
            for s, cor in partes:
                d.text((x, fim + 200), s, font=f, fill=cor, anchor="lm", stroke_width=8, stroke_fill=FUNDO); x += f.getlength(s)
    return sc

# ------------------------------------------------------------------ legendas e sobreposições
# Tudo isto fica no pé da tela, em cima do móvel da frente (de FG_Y = 1430 para baixo).
NOMES = {}
def cap_novela(d, words, gt):
    q = CUR["quem"]
    if q and q in NOMES: box_text(d, (W / 2, 1505), NOMES[q].upper(), F("black", 40), INK, (255, 255, 255), pad=(18, 8), r=10)
    cap_words(d, 1615, words, size=92, hi=set(), fill=WHITE)

def cap_voce(destaques):
    def f(d, words, gt): cap_words(d, 1580, words, size=94, hi=destaques)
    return f

def cap_tito(d, words, gt):
    legenda_tito(d, words, destaque_ate=1 if words and words[0].lower() in ("na", "no", "meu", "minha", "ele", "ela", "o", "a", "e", "só", "aqui") else 0, y=1600)

def selo_ficcao(d, texto="HISTÓRIA FICTÍCIA"):
    box_text(d, (W - 40 - F("bold", 30).getlength(texto) / 2, 1860), texto, F("bold", 30), WHITE, (0, 0, 0), pad=(14, 6), r=8)

def overlay_de(k):
    tpl = k["template"]
    def ov(img, d, gt, T):
        if tpl == "quem_esta_errado":
            d.rectangle((0, 0, W, 130), fill=RED)
            serie = k.get("serie")
            faixa = "%s · EP. %d" % (serie["nome"].upper(), serie["episodio"]) if serie else "QUEM ESTÁ ERRADO?"
            d.text((W / 2, 66), faixa, font=fit(faixa, "black", 64, 1000), fill=WHITE, anchor="mm")
            capa = (k.get("capa") or "").upper()
            if serie and CUR.get("voto"): capa = ""      # na tela do voto, esse lugar é do "VOCÊ DECIDE"
            if capa: txt(d, (W / 2, 190), capa, fit(capa, "black", 56, 980), YEL, stroke=7, sf=INK)
        elif gt < 3.0:
            capa = (k.get("capa") or "").upper()
            txt(d, (W / 2, 330), capa, fit(capa, "black", 140, 1000), WHITE, stroke=12, sf=INK)
            if k.get("capa_caixa"):
                cx = k["capa_caixa"].upper(); box_text(d, (W / 2, 490), cx, fit(cx, "black", 72, 900), BLACK, YEL)
        selo_ficcao(d, "SITUAÇÃO FICTÍCIA · LEI REAL" if tpl == "sou_obrigado" else "HISTÓRIA FICTÍCIA")
    return ov

# ------------------------------------------------------------------ direção (o CÓDIGO decide o plano)
def voz_de(quem, k):
    """Quem fala este trecho. "chave" é o nome da voz no catálogo (personagem, "narrador" ou "narrador_voce"):
    o robo/historias.js grava as vozes por chave (Gemini ou Kokoro); voice/rate/pitch são da voz do Edge."""
    if quem in P: chave = quem
    elif k["template"] in ("e_se_fosse_voce", "sou_obrigado"): chave = "narrador_voce"
    elif k["template"] == "na_minha_cidade" and k.get("elenco"): chave = k["elenco"][0]["personagem"]   # a criança narra
    else: chave = "narrador"
    v = P.get(chave) or CAT[chave]
    return dict(voice=v["voz"], rate=v["rate"], pitch=v["pitch"], chave=chave)

def objeto_do_texto(texto):
    """Qual objeto do catálogo o texto cita (o primeiro que aparecer), ou None."""
    t = " " + re.sub(r"[^\wà-ú ]", " ", texto.lower()) + " "
    for nome, o in CAT.get("objetos", {}).items():
        if any(" " + p + " " in t for p in o.get("palavras", [])): return nome
    return None

TROCA = {"close": "dupla", "dupla": "close", "aberto": "dupla", "reacao": "dupla"}   # plano repetido → o outro

def dirigir(k):
    """Direção de cena pelo CÓDIGO. 05/12/2026: a IA punha tudo em plano aberto. 09/12/2026: o plano era quase sempre o
    mesmo e o objeto da história nunca aparecia. Agora: abre no plano aberto do lugar; o objeto citado ganha um close
    (se a IA não pediu); close em quem fala, reação de quem escuta e plano de todos se revezam; nunca 3 planos iguais
    seguidos; e expressões pelo tom da fala quando a IA não disse."""
    tpl = k["template"]; elenco = [e["personagem"] for e in k.get("elenco", [])][:3]
    narrador = elenco[0] if tpl == "na_minha_cidade" and elenco else None
    objetos = CAT.get("objetos", {})
    cenas = k["cenas"]
    for c in cenas:   # objeto pedido pela IA mas fora do catálogo: vira plano de todos
        if c.get("plano") == "objeto" and c.get("objeto") not in objetos: c["plano"] = "dupla"; c.pop("objeto", None)
    if not any(c.get("plano") == "objeto" for c in cenas):
        for i, c in enumerate(cenas):
            if i == 0 or c["tipo"] == "cartela" or c.get("cenario") == "pista": continue
            ob = objeto_do_texto(c.get("texto", ""))
            if ob and (c["tipo"] == "narracao" or tpl != "quem_esta_errado"):
                c["plano"] = "objeto"; c["objeto"] = ob; break
    falas = 0; depois_da_virada = False; antes = []; lugar = None
    for i, c in enumerate(cenas):
        if c["tipo"] == "cartela":
            if "detalhe" in c["texto"].lower() or "só que" in c["texto"].lower(): depois_da_virada = True
            continue
        falante = c.get("quem") if c["tipo"] == "fala" else narrador
        if c.get("plano") == "objeto":
            pass
        elif tpl == "quem_esta_errado" and c["tipo"] == "fala":
            # na novela, só aparece quem o roteiro pôs na cena: mostrar todos entregaria a virada
            if not (k.get("serie") and c.get("presentes")): c["presentes"] = elenco
            falas += 1
            c["plano"] = "aberto" if falas == 1 else ("dupla" if falas % 3 == 0 else ("reacao" if falas % 4 == 2 else "close"))
        else:
            if c.get("plano") not in ("close", "dupla", "aberto", "reacao"): c["plano"] = "close" if c.get("presentes") else "aberto"
            novo_lugar = c.get("cenario") and c.get("cenario") != lugar
            if not antes or novo_lugar: c["plano"] = "aberto"                # lugar novo: plano aberto mostra onde estamos
            elif c["plano"] == "aberto": c["plano"] = "dupla"                # no mesmo lugar, o aberto não se repete
            if c["plano"] == "close" and not falante:                        # narração sem ninguém falando: reação de quem está lá
                c["plano"] = "reacao" if c.get("presentes") else "aberto"
            if c["plano"] == "dupla" and c.get("presentes") and antes and antes[-1] == "dupla":
                c["plano"] = "close" if falante else "reacao"                # dois planos iguais seguidos, não
            if len(antes) >= 2 and antes[-1] == antes[-2] == c["plano"] and c["plano"] != "aberto": c["plano"] = TROCA[c["plano"]]
        antes.append(c["plano"]); lugar = c.get("cenario") or lugar
        dadas = {e["personagem"] for e in (c.get("expressoes") or [])}
        texto = c.get("texto", "")
        for p in c.get("presentes") or []:
            if p in dadas: continue
            if p == falante: ex = "bravo" if "!" in texto else ("desconfiado" if "?" in texto else ("triste" if depois_da_virada else "neutro"))
            else: ex = "surpreso" if (depois_da_virada or "!" in texto) else "desconfiado"
            c.setdefault("expressoes", []).append({"personagem": p, "expressao": ex})
    return k

def segmentos(k):
    dirigir(k); VARIANTE["n"] = zlib.crc32(k.get("titulo", "").encode("utf-8")) % 9973; hora = hora_do_dia(k)
    tpl = k["template"]; segs = []; ultimo_cenario = None; n_pista = 0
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
        n3 = n_pista; voce = tpl in ("e_se_fosse_voce", "sou_obrigado") and c.get("voce", True)
        if c.get("cenario") == "pista": cena = cena_pista(c, tpl, n_pista); n_pista += 1
        elif c.get("plano") == "objeto": cena = cena_objeto(c, falante, tpl)
        else: cena = cena_pessoas(c, falante, tpl, voce=voce)
        cena, ped = estilizada(cena, k.get("estilo")), None
        if k.get("estilo") in TRES_D: ped, cena = cena_3d(c, falante, tpl, k["estilo"], cena, "c%02d" % i, hora, voce, n3)
        segs.append(dict(say=c["texto"], scene=cena, ped3d=ped, pad=0.1, sfx=sfx, **voz_de(quem, k)))
    f = k.get("fato_real")
    if f and f.get("texto"):
        segs.append(dict(say=f["texto"], scene=cena_fato(f), sfx=[("whoosh", 0)], **voz_de(None, k)))
    lei = k.get("lei")
    if lei and lei.get("texto"):
        segs.append(dict(say=lei["texto"], scene=cena_lei(lei), sfx=[("dun", 0.05)], **voz_de(None, k)))
    pf = k["pergunta"]
    segs.append(dict(say=pf["fala"], scene=cena_voto(k), pad=1.2, sfx=[("pop", 0.3), ("pop", 0.6), ("pop", 0.9)],
                     **(voz_de(None, k) if tpl != "quem_esta_errado" else dict(voice=CAT["narrador"]["voz"], rate=CAT["narrador"]["rate"], pitch=CAT["narrador"]["pitch"], chave="narrador"))))
    return segs

def falas(k):
    """Os trechos falados, na ordem do vídeo: [{"texto", "chave"}]. O robo/historias.js grava um áudio para cada."""
    return [{"texto": s["say"], "chave": s["chave"]} for s in segmentos(json.loads(json.dumps(k))) if s.get("say")]

def renderizar(k, saida, vozes=None):
    """vozes (opcional): um áudio já gravado para cada trecho de falas(k), na mesma ordem: [{"destino": wav}].
    Sem vozes, cada trecho é gravado aqui com a voz do Edge (como era até 09/12/2026)."""
    CUR["voto"] = False; NOMES.clear(); NOMES.update({e["personagem"]: e["nome"] for e in k.get("elenco", [])})
    NOVO["ligado"] = k.get("bonecos") != "antigo"; spr.cache_clear(); fundo.cache_clear(); frente_de.cache_clear(); filmado.cache_clear()
    tpl = k["template"]
    if tpl == "quem_esta_errado": cap = (cap_novela, 3, 18)
    elif tpl == "na_minha_cidade": cap = (cap_tito, 3, 18)
    else:   # palavras do "destaque" ficam amarelas na legenda (só as de 3 letras ou mais: antes todo "O" e "DE" saía amarelo)
        cap = (cap_voce({w.upper().strip(".,!?:;") for c in k["cenas"] for w in str(c.get("destaque") or "").split() if len(w.strip(".,!?:;")) > 2}), 3, 16)
    pasta, nome = os.path.split(os.path.abspath(saida))
    motor.OUT = pasta
    segs = segmentos(k)
    if vozes:
        faladas = [s for s in segs if s.get("say")]
        if len(vozes) != len(faladas): raise RuntimeError("vozes: %d áudios para %d trechos falados" % (len(vozes), len(faladas)))
        for s, v in zip(faladas, vozes): s["wav"] = v["destino"]
    quadros = tempfile.mkdtemp(prefix="cena3d-")
    try: return build(os.path.splitext(nome)[0], segs, caption=cap, overlay=overlay_de(k), bed=sons, antes=lambda linha: filmar(linha, quadros))
    finally: shutil.rmtree(quadros, ignore_errors=True)

if __name__ == "__main__":
    # python render.py --falas roteiro.json falas.json   → só lista os trechos falados (para gravar as vozes)
    # python render.py roteiro.json saida.mp4 [vozes.json] → desenha o vídeo (com as vozes já gravadas, se vierem)
    if sys.argv[1] == "--falas":
        json.dump(falas(json.load(open(sys.argv[2], encoding="utf-8"))), open(sys.argv[3], "w", encoding="utf-8"), ensure_ascii=False)
        print(json.dumps({"ok": True})); sys.exit(0)
    roteiro = json.load(open(sys.argv[1], encoding="utf-8"))
    vozes = json.load(open(sys.argv[3], encoding="utf-8")) if len(sys.argv) > 3 else None
    out = renderizar(roteiro, sys.argv[2], vozes)
    print(json.dumps({"ok": True, "arquivo": out}))
