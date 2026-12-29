"""Motor de vídeo vertical: voz (edge-tts), legenda queimada e cenas desenhadas com Pillow."""
import array, asyncio, hashlib, json, math, os, random, subprocess, wave
from PIL import Image, ImageDraw, ImageFont
import shutil
import edge_tts
import palavras

# FFmpeg: no servidor (GitHub) vem do apt; no PC, do pacote imageio-ffmpeg, se não estiver no PATH
FF = shutil.which("ffmpeg")
if not FF:
    import imageio_ffmpeg
    FF = imageio_ffmpeg.get_ffmpeg_exe()
W, H, FPS, SR = 1080, 1920, 30, 24000
ROOT = os.path.dirname(os.path.abspath(__file__))
CACHE = os.environ.get("HISTORIAS_CACHE") or os.path.join(ROOT, ".cache"); OUT = os.environ.get("HISTORIAS_SAIDA") or os.path.join(ROOT, ".videos")
os.makedirs(CACHE, exist_ok=True); os.makedirs(OUT, exist_ok=True)

ANTONIO, FRANCISCA, THALITA = "pt-BR-AntonioNeural", "pt-BR-FranciscaNeural", "pt-BR-ThalitaMultilingualNeural"
ENV = []  # envelope de voz por quadro, preenchido em build()
def boca(gt):
    """Abertura da boca (0 a 1) no instante gt, a partir do volume da voz."""
    import motor as _m
    i = int(gt * FPS)
    return _m.ENV[i] if 0 <= i < len(_m.ENV) else 0.0

YEL, WHITE, BLACK, RED =(255, 214, 0), (255, 255, 255), (0, 0, 0), (225, 30, 40)

# ---------- utilidades ----------
_fc = {}
# Fontes: no Windows, as do sistema; no servidor (Ubuntu), as Noto (apt install fonts-noto-core) e, na falta, DejaVu.
_FONTES = {
    "black":  ["C:/Windows/Fonts/ariblk.ttf", "/usr/share/fonts/truetype/noto/NotoSans-Black.ttf", "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"],
    "impact": ["C:/Windows/Fonts/impact.ttf", "/usr/share/fonts/truetype/noto/NotoSans-ExtraBold.ttf", "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"],
    "bold":   ["C:/Windows/Fonts/arialbd.ttf", "/usr/share/fonts/truetype/noto/NotoSans-Bold.ttf", "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"],
    "reg":    ["C:/Windows/Fonts/arial.ttf", "/usr/share/fonts/truetype/noto/NotoSans-Regular.ttf", "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"],
    "italic": ["C:/Windows/Fonts/arialbi.ttf", "/usr/share/fonts/truetype/noto/NotoSans-BoldItalic.ttf", "/usr/share/fonts/truetype/dejavu/DejaVuSans-BoldOblique.ttf"],
    "seg":    ["C:/Windows/Fonts/segoeuib.ttf", "/usr/share/fonts/truetype/noto/NotoSans-Bold.ttf", "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"],
}
def F(kind, size):
    k = (kind, size)
    if k not in _fc:
        arq = next((a for a in _FONTES[kind] if os.path.exists(a)), None)
        if not arq: raise RuntimeError("nenhuma fonte encontrada para " + kind + " (instale fonts-noto-core)")
        _fc[k] = ImageFont.truetype(arq, size)
    return _fc[k]

def clamp(x, a=0.0, b=1.0): return max(a, min(b, x))
def ease(x): x = clamp(x); return 1 - (1 - x) ** 3
def lerp(a, b, x): return a + (b - a) * x
def mix(c1, c2, x): return tuple(int(lerp(a, b, clamp(x))) for a, b in zip(c1, c2))

def wrap(text, font, maxw):
    lines, cur = [], ""
    for w in text.split():
        t = (cur + " " + w).strip()
        if font.getlength(t) <= maxw or not cur: cur = t
        else: lines.append(cur); cur = w
    if cur: lines.append(cur)
    return "\n".join(lines)

def txt(d, xy, text, font, fill=WHITE, stroke=0, sf=BLACK, maxw=None, anchor="mm", spacing=12, align="center"):
    if maxw: text = wrap(text, font, maxw)
    d.multiline_text(xy, text, font=font, fill=fill, anchor=anchor, stroke_width=stroke,
                     stroke_fill=sf, spacing=spacing, align=align)

def fit(text, kind, size, maxw, minsize=40):
    while size > minsize and F(kind, size).getlength(text) > maxw: size -= 4
    return F(kind, size)

def box_text(d, xy, text, font, fg=BLACK, bg=WHITE, pad=(28, 16), r=14, maxw=None, anchor="mm"):
    if maxw: text = wrap(text, font, maxw)
    bb = d.multiline_textbbox(xy, text, font=font, anchor=anchor, spacing=10, align="center")
    d.rounded_rectangle((bb[0] - pad[0], bb[1] - pad[1], bb[2] + pad[0], bb[3] + pad[1]), r, fill=bg)
    d.multiline_text(xy, text, font=font, fill=fg, anchor=anchor, spacing=10, align="center")
    return bb

_gc = {}
def grad(c1, c2, w=W, h=H):
    k = (c1, c2, w, h)
    if k not in _gc:
        s = Image.new("RGB", (1, 256))
        for i in range(256): s.putpixel((0, i), mix(c1, c2, i / 255))
        _gc[k] = s.resize((w, h))
    return _gc[k]

def stamp(d, xy, text, prog, font, fg=WHITE, bg=RED):
    """Carimbo que entra com escala (simulada pelo tamanho da fonte)."""
    if prog <= 0: return
    k = 1.0 + 0.6 * (1 - ease(prog * 3))
    f = F("black", int(font.size * k)) if hasattr(font, "size") else font
    box_text(d, xy, text, f, fg=fg, bg=bg, pad=(30, 18), r=12)

# ---------- voz ----------
async def _tts(text, voice, rate, pitch, mp3):
    c = edge_tts.Communicate(text, voice, rate=rate, pitch=pitch, boundary="WordBoundary")
    words = []
    with open(mp3, "wb") as f:
        async for ch in c.stream():
            if ch["type"] == "audio": f.write(ch["data"])
            elif ch["type"] == "WordBoundary":
                words.append([ch["offset"] / 1e7, (ch["offset"] + ch["duration"]) / 1e7, ch["text"]])
    return words

def tts(text, voice, rate="+0%", pitch="+0Hz"):
    key = hashlib.md5(f"{text}|{voice}|{rate}|{pitch}".encode()).hexdigest()[:14]
    mp3, js, wav = (os.path.join(CACHE, key + e) for e in (".mp3", ".json", ".wav"))
    if not os.path.exists(js):
        for tent in range(3):
            try:
                words = asyncio.run(_tts(text, voice, rate, pitch, mp3)); break
            except Exception:
                if tent == 2: raise
        json.dump(words, open(js, "w", encoding="utf-8"), ensure_ascii=False)
    words = json.load(open(js, encoding="utf-8"))
    if not os.path.exists(wav):
        subprocess.run([FF, "-y", "-loglevel", "error", "-i", mp3, "-ar", str(SR), "-ac", "1", "-sample_fmt", "s16", wav], check=True)
    with wave.open(wav) as w: pcm = array.array("h", w.readframes(w.getnframes()))
    return pcm, len(pcm) / SR, words

def audio_pronto(wav_in):
    """Áudio já gravado (Gemini ou Kokoro, 09/12/2026): converte para o formato do motor e inventa os tempos de cada
    palavra, repartindo a fala pelo tamanho das palavras (esses motores não dizem quando cada palavra começa)."""
    key = hashlib.md5(os.path.abspath(wav_in).encode()).hexdigest()[:14]
    wav = os.path.join(CACHE, "pronto_" + key + ".wav")
    subprocess.run([FF, "-y", "-loglevel", "error", "-i", wav_in, "-ar", str(SR), "-ac", "1", "-sample_fmt", "s16", wav], check=True)
    with wave.open(wav) as w: pcm = array.array("h", w.readframes(w.getnframes()))
    return pcm, len(pcm) / SR

def tempos_das_palavras(texto, inicio, fim):
    """[[ini, fim, palavra]] repartindo [inicio, fim] pelo tamanho de cada palavra (+1 pelo espaço)."""
    palavras = texto.split()
    if not palavras: return []
    pesos = [len(p) + 1 for p in palavras]; tot = sum(pesos); t = inicio; out = []
    for p, w in zip(palavras, pesos):
        d = (fim - inicio) * w / tot; out.append([t, t + d, p]); t += d
    return out

def silencios(pcm, ini, fim, limiar=600, minimo=0.12):
    """Pausas dentro da fala: [(começo, fim)] em segundos, de pelo menos `minimo` s, entre ini e fim."""
    passo = SR // 50; out = []; comeco = None
    for i in range(int(ini * SR), int(fim * SR), passo):
        bloco = pcm[i:i + passo:4]
        quieto = (max(abs(v) for v in bloco) if bloco else 0) <= limiar
        t = i / SR
        if quieto and comeco is None: comeco = t
        elif not quieto and comeco is not None:
            if t - comeco >= minimo: out.append((comeco, t))
            comeco = None
    return out

def tempos_alinhados(pcm, texto, ini, fim):
    """Tempos de cada palavra num áudio sem marcação (Gemini/Kokoro). 09/12/2026, para a legenda que marca a palavra
    falada: corta a fala nas vírgulas e pontos, encaixa cada corte na PAUSA de verdade mais perto do esperado e só
    reparte pelo tamanho das palavras dentro de cada pedaço (assim o erro não se acumula ao longo da frase)."""
    palavras = texto.split()
    grupos, cur = [], []
    for w in palavras:
        cur.append(w)
        if w[-1] in ",.!?;:…": grupos.append(cur); cur = []
    if cur: grupos.append(cur)
    if len(grupos) < 2: return tempos_das_palavras(texto, ini, fim)
    pausas = silencios(pcm, ini, fim)
    pesos = [sum(len(w) + 1 for w in g) for g in grupos]; tot = sum(pesos)
    escala = max(1.0, (fim - ini) * 0.25)
    esperados, acumulado = [], 0
    for k in range(len(grupos) - 1):
        acumulado += pesos[k]; esperados.append(ini + (fim - ini) * acumulado / tot)
    # 09/12/2026 (teste com o Gemini): escolher a pausa mais PERTO do esperado errava quando a voz fazia uma pausinha
    # no meio da frase ("Sete horas... da noite,"). Agora cada vírgula/ponto vai para a pausa que dá mais pontos:
    # pausa longa vale mais, pausa longe do esperado vale menos, e a ordem é mantida (escolha em conjunto, DP).
    def nota(p, esp): return (p[1] - p[0]) / (1 + abs((p[0] + p[1]) / 2 - esp) / escala)
    B, P = len(esperados), len(pausas)
    melhor = [[0.0] * (P + 1) for _ in range(B + 1)]    # melhor[k][j]: k cortes resolvidos usando as pausas [0, j)
    escolha = [[None] * (P + 1) for _ in range(B + 1)]
    for k in range(1, B + 1):
        for j in range(P + 1):
            opcoes = [(melhor[k - 1][j], ("nenhuma", j))]                      # este corte fica sem pausa
            if j > 0:
                opcoes.append((melhor[k][j - 1], ("pula", j - 1)))             # a pausa j-1 não é de corte
                opcoes.append((melhor[k - 1][j - 1] + nota(pausas[j - 1], esperados[k - 1]), ("usa", j - 1)))
            melhor[k][j], escolha[k][j] = max(opcoes, key=lambda o: o[0])
    usada, k, j = [None] * B, B, P
    while k > 0:
        tipo, jj = escolha[k][j]
        if tipo == "usa": usada[k - 1] = pausas[jj]; k -= 1; j = jj
        elif tipo == "pula": j = jj
        else: k -= 1
    cortes, anterior = [], ini
    for k in range(B):
        c = usada[k] or (max(esperados[k], anterior + 0.15),) * 2
        if c[0] < anterior: c = (anterior + 0.15,) * 2
        cortes.append(c); anterior = c[1]
    out, comeco = [], ini
    for k, g in enumerate(grupos):
        final = cortes[k][0] if k < len(cortes) else fim
        out += tempos_das_palavras(" ".join(g), comeco, max(final, comeco + 0.05 * len(g)))
        comeco = cortes[k][1] if k < len(cortes) else fim
    return out

def fala_util(pcm, limiar=600):
    """Onde a voz começa e termina de verdade (sem o silêncio das pontas), em segundos."""
    passo = SR // 50; blocos = [max(abs(v) for v in pcm[i:i + passo:4]) if pcm[i:i + passo] else 0 for i in range(0, len(pcm), passo)]
    altos = [i for i, b in enumerate(blocos) if b > limiar]
    if not altos: return 0.0, len(pcm) / SR
    return altos[0] * passo / SR, min(len(pcm), (altos[-1] + 1) * passo) / SR

# ---------- sons sintetizados ----------
def tone(freq, dur, vol=0.5, decay=8.0, noise=0.0):
    n = int(dur * SR); out = array.array("h")
    rnd = random.Random(1)
    for i in range(n):
        t = i / SR; env = math.exp(-decay * t)
        s = math.sin(2 * math.pi * freq * t) * (1 - noise) + (rnd.random() * 2 - 1) * noise
        out.append(int(32767 * vol * env * s))
    return out

def place(dst, src, at_s, gain=1.0):
    i0 = int(at_s * SR)
    for i, v in enumerate(src):
        j = i0 + i
        if j >= len(dst): break
        dst[j] = max(-32767, min(32767, dst[j] + int(v * gain)))

# ---------- legendas ----------
def chunks(words, n=3, maxchars=18):
    merged = []  # junta dígitos ditados um a um ("4 0 1 9 9" -> "40199")
    for w in words:
        if merged and len(w[2]) == 1 and w[2].isdigit() and merged[-1][2].isdigit():
            merged[-1] = [merged[-1][0], w[1], merged[-1][2] + w[2]]
        else: merged.append(list(w))
    words = merged
    out, cur = [], []
    for w in words:
        cur.append(w)
        txt_ = " ".join(x[2] for x in cur)
        if len(cur) >= n or len(txt_) >= maxchars:
            out.append(cur); cur = []
    if cur: out.append(cur)
    res = []
    for i, c in enumerate(out):
        end = c[-1][1] + 0.4
        if i + 1 < len(out): end = min(out[i + 1][0][0], end + 0.4)      # pausa comprida: a legenda não fica parada na tela
        res.append((c[0][0], end, [x[2] for x in c], [x[0] for x in c]))
    return res

ATUAL = {"i": None}   # qual palavra do pedaço de legenda está sendo falada agora (build preenche; None = nenhuma)
MARCA, MARCA_TXT = (255, 209, 102), (30, 16, 53)   # caixinha da palavra falada (amarelo e roxo do debate)

def marca(d, x, y, palavra, f):
    # 09/12/2026: a palavra que está sendo falada ganha uma caixinha amarela, com a letra roxa
    l = f.getlength(palavra); a = f.size
    d.rounded_rectangle((x - 14, y - a * 0.62, x + l + 14, y + a * 0.62), int(a * 0.22), fill=MARCA, outline=BLACK, width=5)
    d.text((x, y), palavra, font=f, fill=MARCA_TXT, anchor="lm")

def cap_words(d, y, words, size=92, hi=(), kind="black", fill=WHITE, hicol=YEL, stroke=9, maxw=980):
    atual = ATUAL["i"]
    line = " ".join(words)
    f = fit(line.upper(), kind, size, maxw - 40)       # 40 de folga para a caixinha da palavra falada
    sp = f.getlength(" "); tot = sum(f.getlength(w.upper()) for w in words) + sp * (len(words) - 1)
    x = W / 2 - tot / 2
    for i, w in enumerate(words):
        clean = w.upper().strip(".,!?:;")
        col = hicol if clean in hi else fill
        if i == atual: marca(d, x, y, w.upper(), f)
        else: d.text((x, y), w.upper(), font=f, fill=col, anchor="lm", stroke_width=stroke, stroke_fill=BLACK)
        x += f.getlength(w.upper()) + sp

def cap_box(d, y, words, size=110, bg=YEL, fg=BLACK):
    line = " ".join(words).upper()
    f = fit(line, "black", size, 900)
    box_text(d, (W / 2, y), line, f, fg=fg, bg=bg, pad=(30, 14), r=10)

# ---------- montagem ----------
def build(name, segs, caption=None, overlay=None, bed=None, tail=0.6, antes=None):
    """segs: dicts com scene e (say, voice, rate, pitch) ou dur. caption(d, words, t).
    antes(timeline): chamado com os tempos e a voz (ENV) prontos, antes do 1º quadro (é onde as cenas 3D são filmadas)."""
    pcm = array.array("h"); timeline = []; allwords = []; t = 0.0
    for s in segs:
        pad = s.get("pad", 0.18)
        if s.get("say") and s.get("wav"):          # voz já gravada fora daqui (Gemini ou Kokoro)
            a, dur = audio_pronto(s["wav"])
            ini, fim = fala_util(a)
            # 29/12/2026: horário medido por quem escutou a fala (palavras.py); sem ele, a conta aproximada de antes
            words = (palavras.alinhar(s["say"], s["ouvidas"], ini, fim, silencios(a, ini, fim)) if s.get("ouvidas") else None) \
                or tempos_alinhados(a, s["say"], ini, fim)
            pcm.extend(a); pcm.extend(array.array("h", bytes(2 * int(pad * SR))))
            for w in words: allwords.append([w[0] + t, w[1] + t, w[2], s])
            dur += pad
        elif s.get("say"):
            a, dur, words = tts(s["say"], s.get("voice", ANTONIO), s.get("rate", "+0%"), s.get("pitch", "+0Hz"))
            pcm.extend(a); pcm.extend(array.array("h", bytes(2 * int(pad * SR))))
            for w in words: allwords.append([w[0] + t, w[1] + t, w[2], s])
            dur += pad
        else:
            dur = s["dur"]; pcm.extend(array.array("h", bytes(2 * int(dur * SR))))
        timeline.append((t, t + dur, s)); t += dur
    total = t + tail
    pcm.extend(array.array("h", bytes(2 * int(tail * SR))))
    # envelope da voz por quadro (para a boca mexer junto com a fala)
    global ENV
    step = SR // FPS; env = []
    for i in range(0, len(pcm), step):
        blk = pcm[i:i + step:8]
        env.append(math.sqrt(sum(v * v for v in blk) / max(len(blk), 1)))
    ref = sorted(env)[int(len(env) * 0.95)] or 1
    ENV = [min(1.0, e / ref) for e in env]
    if antes: antes(timeline)
    if bed:
        import inspect
        if len(inspect.signature(bed).parameters) >= 3: bed(pcm, total, timeline)
        else: bed(pcm, total)
    wav = os.path.join(CACHE, name + "_mix.wav")
    with wave.open(wav, "wb") as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes(pcm.tobytes())
    capt = []
    if caption:
        groups = {}
        for w in allwords:
            if w[3].get("nocap"): continue
            groups.setdefault(id(w[3]), []).append(w)
        for g in groups.values():
            capt += chunks([x[:3] for x in g], n=g[0][3].get("capn", caption[1]), maxchars=caption[2])
    out = os.path.join(OUT, name + ".mp4")
    p = subprocess.Popen([FF, "-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}",
                          "-r", str(FPS), "-i", "-", "-i", wav, "-c:v", "libx264", "-preset", "medium", "-crf", "20",
                          "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "160k", "-shortest", "-movflags", "+faststart", out],
                         stdin=subprocess.PIPE)
    nf = int(total * FPS); thumb = None
    for i in range(nf):
        gt = i / FPS
        seg = timeline[-1]
        for tl in timeline:
            if tl[0] <= gt < tl[1]: seg = tl; break
        img = Image.new("RGB", (W, H), (0, 0, 0)); d = ImageDraw.Draw(img)
        st, en, s = seg
        s["scene"](img, d, gt - st, en - st, gt)
        if overlay: overlay(img, d, gt, total)
        if caption:
            for c in capt:
                if c[0] <= gt < c[1]:
                    ATUAL["i"] = max([k for k, ini in enumerate(c[3]) if ini <= gt], default=None) if len(c) > 3 else None
                    caption[0](d, c[2], gt); break
        p.stdin.write(img.tobytes())
        if i == int(min(1.2, total / 2) * FPS): thumb = img.copy()
    p.stdin.close(); p.wait()
    if thumb: thumb.save(os.path.join(OUT, name + "_capa.jpg"), quality=90)
    print(f"{name}: {total:.1f}s -> {out}")
    return out
