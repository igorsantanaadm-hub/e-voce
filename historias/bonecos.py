"""Bonecos novos das histórias (26/12/2026, pedido do Igor): corpo com ombros, braços e mãos, gesto conforme a expressão,
cabelo e rosto próprios de cada personagem, luz e sombra. Usa a MESMA tela (1200x2100) e o MESMO centro da cabeça do
desenho antigo (desenho.sprite), por isso os planos e as posições do render.py não mudam.
Liga/desliga em config.yml → historias → bonecos (novo ou antigo). O "voce" (quem assiste) é um boneco branco, sem rosto.
"""
import math
from functools import lru_cache
from PIL import Image, ImageDraw, ImageFilter, ImageChops
import desenho as D

VOCE = dict(pele=(246, 246, 250), cabelo=(246, 246, 250), estilo="careca", roupa=(226, 228, 240), oculos=False, idade=0)
T=(1200,2100); INK=(52,38,58)
esc=lambda c,k:tuple(max(0,min(255,int(x*k))) for x in c)
def mask(fn):
    m=Image.new("L",T,0); fn(ImageDraw.Draw(m)); return m
def forma(img,fn,cor,luz=(-34,-30),contorno=11,sombra=.84):
    m=mask(fn)
    if contorno:
        g=m.filter(ImageFilter.MaxFilter(contorno*2+1)) if contorno<8 else m.filter(ImageFilter.GaussianBlur(contorno*.62)).point(lambda v:255 if v>26 else int(v*9.8))
        img.paste(INK+(255,),(0,0),ImageChops.lighter(g,m))
    img.paste(cor+(255,),(0,0),m)
    dentro=ImageChops.subtract(m,ImageChops.offset(m,*luz))
    img.paste(esc(cor,sombra)+(255,),(0,0),dentro)
    return m
def membro(pts,w):
    def f(d):
        d.line(pts,fill=255,width=w,joint="curve")
        for x,y in pts: d.ellipse((x-w/2,y-w/2,x+w/2,y+w/2),fill=255)
    return f
def curva(a,b,c,n=16): return [((1-t)**2*a[0]+2*(1-t)*t*b[0]+t*t*c[0],(1-t)**2*a[1]+2*(1-t)*t*b[1]+t*t*c[1]) for t in [i/n for i in range(n+1)]]
def ovo(d,x0,y0,x1,y1,f=255):   # rosto: testa larga, queixo macio
    cx=(x0+x1)/2;cy=y0+(y1-y0)*.45;rx=(x1-x0)/2;p=[]
    for i in range(120):
        a=i/120*2*math.pi;s=math.sin(a);c=math.cos(a)
        n=.84 if s>0 else .95
        p.append((cx+rx*math.copysign(abs(c)**n,c)*(1-.10*max(0,s)),cy+((y1-cy) if s>0 else (cy-y0))*math.copysign(abs(s)**.95,s)))
    d.polygon(p,fill=f)
# gesto: (cotovelo, mão) de cada braço; o ombro é fixo
GESTO={"neutro":[((205,1640),(300,1900)),((995,1640),(900,1900))],"feliz":[((205,1640),(300,1900)),((1075,1560),(1050,1270))],
"bravo":[((130,1600),(330,1790)),((1070,1600),(870,1790))],"triste":[((235,1660),(270,1930)),((965,1660),(930,1930))],
"surpreso":[((120,1560),(190,1250)),((1080,1560),(1010,1250))],"desconfiado":[((250,1720),(760,1740)),((1010,1640),(735,1235))]}
def mao(img,x,y,pele,aberta=False,lado=1):
    def f(d):
        d.ellipse((x-62,y-62,x+62,y+62),fill=255)
        if aberta:
            for a in (-115,-90,-65):
                q=math.radians(a);d.line((x,y,x+math.cos(q)*112,y+math.sin(q)*112),fill=255,width=42);d.ellipse((x+math.cos(q)*112-21,y+math.sin(q)*112-21,x+math.cos(q)*112+21,y+math.sin(q)*112+21),fill=255)
            q=math.radians(-150 if lado<0 else -30);d.line((x,y,x+math.cos(q)*96,y+math.sin(q)*96),fill=255,width=42);d.ellipse((x+math.cos(q)*96-21,y+math.sin(q)*96-21,x+math.cos(q)*96+21,y+math.sin(q)*96+21),fill=255)
        else: d.ellipse((x-lado*20-34,y-78,x-lado*20+34,y),fill=255)
    forma(img,f,pele,contorno=9,luz=(-14,-12))
def corpo(img,p,expr,frente):
    pele,roupa=p["pele"],p["roupa"];g=GESTO.get(expr,GESTO["neutro"])
    if not frente:
        forma(img,lambda d:d.rounded_rectangle((505,1010,695,1330),70,fill=255),esc(pele,.86),contorno=9)
        def tronco(d):
            d.rounded_rectangle((245,1230,955,2300),210,fill=255);d.rectangle((290,1600,910,2100),fill=255)
        forma(img,tronco,roupa,luz=(-60,-20))
        d=ImageDraw.Draw(img)
        if p.get("gravata"):
            d.polygon([(470,1232),(600,1420),(730,1232)],fill=pele);d.polygon([(560,1330),(640,1330),(625,1400),(660,1640),(600,1720),(540,1640),(575,1400)],fill=(45,42,60))
        elif p["idade"]>0:
            d.polygon([(480,1225),(600,1400),(720,1225)],fill=pele);d.line([(470,1228),(600,1412),(730,1228)],fill=esc(roupa,.62),width=30,joint="curve")
            for y in (1500,1640,1780): d.ellipse((584,y,616,y+32),fill=esc(roupa,.62))
        else:
            d.chord((460,1130,740,1330),0,180,fill=pele);d.arc((450,1120,750,1345),4,176,fill=esc(roupa,.66),width=24)
            if p["idade"]<0:
                for y in (1520,1640): d.rectangle((262,y,938,y+52),fill=esc(roupa,.78))
        return
    for i,(cot,mo) in enumerate(g):
        lado=-1 if i==0 else 1;omb=(330,1350) if i==0 else (870,1350)
        fim=(cot[0]*.35+mo[0]*.65,cot[1]*.35+mo[1]*.65)
        forma(img,membro([cot,mo],92),pele,contorno=9,luz=(-16,-10))
        forma(img,membro([omb,cot,(cot[0]*.72+mo[0]*.28,cot[1]*.72+mo[1]*.28)],150),roupa,contorno=9,luz=(-24,-10))
        mao(img,*mo,pele,expr=="surpreso" or (expr=="feliz" and i==1),lado)
def cabelo_tras(img,e,c):
    if e=="longo":
        def f(d): d.rounded_rectangle((205,330,995,1290),340,fill=255);d.polygon([(215,900),(180,1310),(380,1370),(600,1300),(820,1370),(1020,1310),(985,900)],fill=255)
        forma(img,f,esc(c,.8))
    if e=="coque": forma(img,lambda d:d.ellipse((445,110,755,400),fill=255),c);forma(img,lambda d:d.ellipse((235,310,965,960),fill=255),esc(c,.86))
    if e=="black":
        def f(d):
            for i in range(20):
                a=math.radians(150+i*(240/19));x=600+385*math.cos(a);y=640+385*math.sin(a);d.ellipse((x-105,y-105,x+105,y+105),fill=255)
            d.ellipse((235,270,965,960),fill=255)
        forma(img,f,c)
def cabelo_frente(img,e,c,rosto):
    if e=="careca": return
    def f(d):
        if e=="curto":
            d.pieslice((232,290,968,1130),180,360,fill=255);d.polygon([(232,700),(236,560),(420,300),(760,270),(964,540),(968,700),(905,700),(880,560),(760,500),(600,560),(440,470),(330,590),(300,700)],fill=255)
        elif e in("longo","coque"): d.pieslice((228,300,972,1200),180,360,fill=255)
        elif e=="black": d.pieslice((250,300,950,940),188,352,fill=255)
    m=mask(f)
    def tira(d):   # a testa aparece por baixo da franja
        if e=="curto": d.polygon([(290,760),(312,640),(420,520),(520,580),(640,600),(760,545),(860,590),(900,760),(900,1200),(290,1200)],fill=255)
        elif e=="longo": d.polygon([(275,1200),(285,800),(420,640),(700,500),(850,640),(920,800),(925,1200)],fill=255)
        elif e=="coque": d.polygon([(280,1200),(300,740),(440,570),(600,520),(760,570),(900,740),(920,1200)],fill=255)
        else: d.ellipse((290,520,910,1300),fill=255)
    m=ImageChops.subtract(m,mask(tira)).filter(ImageFilter.GaussianBlur(5)).point(lambda v:255 if v>140 else (0 if v<110 else int((v-110)*8.5)))
    borda=ImageChops.lighter(m,m.filter(ImageFilter.GaussianBlur(5)).point(lambda v:255 if v>26 else int(v*9.8)))
    img.paste(INK+(255,),(0,0),borda);img.paste(c+(255,),(0,0),m)
    br=mask(lambda d:d.arc((330,370,870,900),205,262,fill=255,width=34)).filter(ImageFilter.GaussianBlur(3))
    img.paste(tuple(min(255,x+42) for x in c)+(255,),(0,0),ImageChops.multiply(br,m))
@lru_cache(maxsize=64)
def base(nome,expr):
    """Tudo o que não muda enquanto a pessoa fala (guardado: é a parte demorada)."""
    p=VOCE if nome=="voce" else D.PESSOAS[nome];img=Image.new("RGBA",T,(0,0,0,0));pele,cab=p["pele"],p["cabelo"]
    cabelo_tras(img,p["estilo"],cab);corpo(img,p,expr,False)
    for x in(262,938): forma(img,lambda d:d.ellipse((x-62,700,x+62,865),fill=255),pele,contorno=9,luz=(-10,-8))
    m=forma(img,lambda d:ovo(d,258,340,942,1130),pele,luz=(-46,-34),sombra=.88)
    if nome=="voce": return img
    if p.get("barba"):
        b=mask(lambda d:ovo(d,258,340,942,1130));b=ImageChops.subtract(b,mask(lambda d:(d.rectangle((0,0,1200,830),fill=255),d.ellipse((345,640,855,1010),fill=255))))
        img.paste(esc(cab,1.25)+(255,),(0,0),b.filter(ImageFilter.GaussianBlur(3)))
    r=Image.new("RGBA",T,(0,0,0,0));rd=ImageDraw.Draw(r)
    for cx in(365,835): rd.ellipse((cx-66,890,cx+66,965),fill=(240,95,95,95))
    img.alpha_composite(r.filter(ImageFilter.GaussianBlur(16)))
    cabelo_frente(img,p["estilo"],cab,m)
    return img
@lru_cache(maxsize=64)
def frente(nome,expr):
    img=Image.new("RGBA",T,(0,0,0,0));corpo(img,VOCE if nome=="voce" else D.PESSOAS[nome],expr,True);return img
@lru_cache(maxsize=1024)
def sprite(nome,expr="neutro",boca=0,piscando=False,olhar=0):
    """boca: 0 fechada, 1 meio aberta, 2 aberta. olhar: -1 esquerda, 0 frente, 1 direita."""
    img=base(nome,expr).copy()
    if nome!="voce": rosto(img,D.PESSOAS[nome],expr,boca,piscando,olhar)
    img.alpha_composite(frente(nome,expr))
    return img.resize((560,980),Image.LANCZOS)
def rosto(img,p,expr,boca,piscando,olhar):
    pele,cab=p["pele"],p["cabelo"];d=ImageDraw.Draw(img)
    ey=790
    for ex,s in((455,1),(745,-1)):
        if piscando: d.arc((ex-68,ey-40,ex+68,ey+45),15,165,fill=INK,width=17);continue
        ab={"surpreso":92,"desconfiado":50,"bravo":62,"feliz":72}.get(expr,76)
        olho=mask(lambda q:q.ellipse((ex-70,ey-ab,ex+70,ey+ab),fill=255));img.paste((255,255,255,255),(0,0),olho)
        iris=Image.new("RGBA",T,(0,0,0,0));q=ImageDraw.Draw(iris);px=ex+olhar*24;q.ellipse((px-47,ey-47,px+47,ey+53),fill=(92,56,38,255));q.ellipse((px-29,ey-29,px+29,ey+35),fill=(28,20,30,255));q.ellipse((px-30,ey-34,px-4,ey-8),fill=(255,255,255,255))
        img.paste(iris,(0,0),ImageChops.multiply(iris.getchannel("A"),olho));d=ImageDraw.Draw(img)
        d.arc((ex-72,ey-ab-2,ex+72,ey+ab),188,352,fill=INK,width=17)
        if p["estilo"] in("longo","coque"):
            ld=-1 if s>0 else 1
            d.line((ex+ld*64,ey-ab*.45,ex+ld*94,ey-ab*.45-24),fill=INK,width=13)
    if p.get("oculos"):
        for ex in(455,745): d.rounded_rectangle((ex-112,ey-106,ex+112,ey+106),78,outline=(70,50,75),width=15)
        d.arc((560,ey-32,640,ey+30),190,350,fill=(70,50,75),width=14)
    ang={"bravo":20,"triste":-18,"feliz":-6,"desconfiado":10}.get(expr,0);by=ey-(168 if expr=="surpreso" else 122)
    sc=esc(cab,.75) if p["estilo"]!="careca" else INK
    for ex,s in((455,1),(745,-1)):
        dy=math.tan(math.radians(ang))*68*s
        if expr=="desconfiado" and s<0: dy=8;byy=by-42
        else: byy=by
        pts=curva((ex-72,byy-dy+8),(ex,byy-26),(ex+72,byy+dy+8));d.line(pts,fill=sc,width=27,joint="curve")
        for x,y in(pts[0],pts[-1]): d.ellipse((x-13,y-13,x+13,y+13),fill=sc)
    d.arc((566,850,634,918),25,155,fill=esc(pele,.62),width=14)
    my=1000
    if boca==0:
        if expr=="feliz": d.chord((500,my-62,700,my+58),0,180,fill=(130,35,50),outline=INK,width=11);d.chord((522,my-20,678,my+18),0,180,fill=(255,255,255))
        elif expr in("triste","bravo"): d.arc((520,my-8,680,my+80),205,335,fill=INK,width=17)
        elif expr=="surpreso": d.ellipse((562,my-34,638,my+48),fill=(130,35,50),outline=INK,width=12)
        elif expr=="desconfiado": d.line(curva((530,my+16),(610,my+22),(675,my-12)),fill=INK,width=17,joint="curve")
        else: d.arc((525,my-55,675,my+22),25,155,fill=INK,width=17)
    else:
        h=40 if boca==1 else 72;w=78 if expr!="surpreso" else 58
        bm=mask(lambda q:q.rounded_rectangle((600-w,my-h*.6,600+w,my+h),min(w,h*.8),fill=255));img.paste((130,35,50,255),(0,0),bm)
        t=Image.new("L",T,0);q=ImageDraw.Draw(t);q.ellipse((600-w*.7,my+h*.25,600+w*.7,my+h*1.5),fill=255);img.paste((235,110,115,255),(0,0),ImageChops.multiply(t,bm))
        t=Image.new("L",T,0);ImageDraw.Draw(t).rectangle((600-w,my-h*.6,600+w,my-h*.6+22),fill=255);img.paste((255,255,255,255),(0,0),ImageChops.multiply(t,bm))
        ImageDraw.Draw(img).rounded_rectangle((600-w,my-h*.6,600+w,my+h),min(w,h*.8),outline=INK,width=11)
def luz(img):   # cenário: mais claro no meio, escuro nas bordas, um pouco desfocado atrás das pessoas
    w=Image.new("L",(108,192),0);ImageDraw.Draw(w).ellipse((-20,5,128,150),fill=255);w=w.filter(ImageFilter.GaussianBlur(26)).resize(img.size)
    f=img.filter(ImageFilter.GaussianBlur(3.2))
    return Image.composite(Image.blend(f,Image.new("RGB",f.size,(255,240,205)),.16),Image.blend(f,Image.new("RGB",f.size,(60,35,90)),.22),w)
