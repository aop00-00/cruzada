"""Texturas de la careta: relieve fino de la piel en los ejes del modelo y el grano repetible y el logo CRUZADA BOXING (color, relieve y puntadas).
uso: texturas.py carpeta   -> los 4 mapas de piel (lee carpeta/piezas.pkl)
     texturas.py logos     -> solo el logo, sin la geometria
     texturas.py grano     -> solo el grano repetible"""
import sys; sys.path[:0] = [__file__.rsplit('/', 1)[0], __file__.rsplit('/', 2)[0]]
import re, numpy as np, cv2
from PIL import Image
from scipy.ndimage import gaussian_filter, distance_transform_edt, map_coordinates
from scipy.spatial import cKDTree
R = __file__.rsplit('/', 3)[0]; OUT = R + '/public/moldes/careta/3d/'; G = lambda a, s: cv2.GaussianBlur(a, (0, 0), s)

# ---------- logo CRUZADA BOXING, del trazo original ----------
AIRE = 3.4      # aire de mas entre las letras de BOXING, en unidades del dibujo (el dibujo mide 603.8 de ancho)
def logos():
    """Usa las mismas herramientas del guante (relieve y bordadora) sobre el SVG de la marca."""
    src = open(R + '/modelado/texturas.py').read(); a, b, c = src.index('def nitido('), src.index('def limpia('), src.index('# ---------- relieve'); d = src.index('crece = lambda'); e = src.index('# Caballero (300 px')
    ns = dict(np=np, cv2=cv2, Image=Image, G=G, OUT=OUT, distance_transform_edt=distance_transform_edt); exec(re.sub(r"(?m)^relieve\(.*$", '', src[a:b] + src[c:e]), ns); ns['MED'] = dict(boxing=(3.6, 3.6 * 240.8 / 603.8))
    s = open(R + '/src/marca/cruzada-boxing.svg').read(); x0, y0, w, h = map(float, re.search(r'viewBox="([^"]+)"', s)[1].split()); W = 1400; H = round(W * h / w); f = 4; k = (W - 6) / w; m = np.zeros((H * f, W * f), np.uint8); cs = []
    for q in re.findall(r' d="([^"]+)"', s):
        for sub in re.findall(r'M[^M]+', q):
            c_ = []; n = lambda t: np.array(re.findall(r'-?\d*\.?\d+', t), float).reshape(-1, 2)
            for o, t in re.findall(r'([MLC])([^MLCZ]+)', sub):
                p = n(t)
                if o == 'C':
                    for i in range(0, len(p), 3): t_ = np.linspace(0, 1, 17)[1:, None]; a_ = c_[-1]; c_ += list((1 - t_) ** 3 * a_ + 3 * (1 - t_) ** 2 * t_ * p[i] + 3 * (1 - t_) * t_ ** 2 * p[i + 1] + t_ ** 3 * p[i + 2])
                else: c_ += list(p)
            cs.append(np.round(((np.array(c_) - [x0, y0]) * k + 3) * f * 16).astype(np.int32))
    # BOXING son letras de tres milimetros: marcadas en la piel se juntaban. Cada letra conserva su trazo y se separa un poco de la que sigue; la G no se mueve.
    y_ = 185 * k * f * 16; ch = sorted((c for c in cs if c[:, 1].min() > y_), key=lambda c: -c[:, 0].max()); fin = np.inf; n = -1
    for c in ch:
        if c[:, 0].max() < fin + 16 * f: n += 1; fin = c[:, 0].min()
        else: fin = min(fin, c[:, 0].min())
        c[:, 0] -= round(n * AIRE * k * f * 16)
    cv2.fillPoly(m, cs, 255, cv2.LINE_8, 4); a = cv2.resize(m, (W, H), interpolation=cv2.INTER_AREA).astype(np.float32) / 255; a[[0, -1]] = 0; a[:, [0, -1]] = 0
    # Marcado en la piel el trazo se lee mas delgado de lo que es: en la foto va mas grueso. Se engorda parejo hacia afuera (.016 en las letras
    # grandes, .009 en BOXING) y el dibujo se encoge apenas para que siga cabiendo en su caja.
    u = W / 3.6; mg = round(.018 * u); a = cv2.warpAffine(a, np.float32([[1 - 2 * mg / W, 0, mg], [0, 1 - 2 * mg / W, mg * H / W]]), (W, H), flags=cv2.INTER_AREA); d = distance_transform_edt(cv2.resize(a, None, fx=3, fy=3, interpolation=cv2.INTER_CUBIC) < .5) / 3; gr = np.full((H * 3, 1), .016 * u); gr[int(H * 3 * .81):] = .009 * u; a = cv2.resize(np.clip((gr - d) + .5, 0, 1).astype(np.float32), (W, H), interpolation=cv2.INTER_AREA)
    ns['guarda']('logo-boxing.webp', np.ones_like(a), a); ns['relieve']('boxing', a, np.zeros_like(a)); q = np.array(Image.open(OUT + 'logo-boxing-relieve.webp')); d = q[..., 0] / 255. - .5; d = np.where(d > 0, d + .09 * np.tanh(d / .09), d); b_ = int(len(d) * .81); d[b_:] *= np.where(d[b_:] > 0, 2.4, 2.); q[..., 0] = np.round((d + .5).clip(0, 1) * 255); Image.fromarray(q).save(OUT + 'logo-boxing-relieve.webp', lossless=True, quality=100, method=6)     # adentro la pared baja al doble de prisa: canto marcado y fondo plano. En BOXING, todavia mas angosto.      # altura 0: el fondo del grabado queda parejo y oscuro, como en la foto
    f_ = a > .5; b_ = ns['Bordado']('boxing', a); b_.satin(f_, .006); b_.guarda()
if 'logos' in sys.argv[1:]: logos(); sys.exit()

# ---------- grano de la piel: un cuadro que se repite, con el formato del grano del guante ----------
def ondas(n, ciclos, semilla, ancho=.28):
    """Ruido que se repite sin costura, con ese numero de ondas por lado. Desviacion 1."""
    k = np.fft.fftfreq(n) * n; q = np.hypot(*np.meshgrid(k, k)); a = np.fft.ifft2(np.fft.fft2(np.random.default_rng(semilla).normal(size=(n, n))) * np.exp(-((q - ciclos) / (ancho * ciclos)) ** 2)).real; return a / a.std()
def celdas(n, k, semilla):
    """Celdas disparejas que se repiten sin costura, unas k por lado: distancia al centro y a la orilla de la celda (en anchos de celda) y numero de celda."""
    r = np.random.default_rng(semilla); p = r.uniform(0, k, (k * k, 2)); q = np.stack(np.meshgrid(*[np.arange(n) * k / n] * 2, indexing='ij'), -1).reshape(-1, 2)
    for _ in range(2): i = cKDTree(p, boxsize=k).query(q)[1]; e = (q - p[i] + k / 2) % k - k / 2; m = np.bincount(i, minlength=len(p)).clip(1); p = (p + .8 * np.stack([np.bincount(i, e[:, j], len(p)) / m for j in (0, 1)], 1)) % k
    q = (q + .13 * np.stack([ondas(n, k * 1.1, semilla + j).ravel() for j in (1, 2)], 1)) % k; d, i = cKDTree(p, boxsize=k).query(q, k=2); return d[:, 0].reshape(n, n), (d[:, 1] - d[:, 0]).reshape(n, n), i[:, 0].reshape(n, n)
def grano():
    """Poro fino y parejo: bolitas disparejas de unas siete centesimas de unidad, separadas por surcos angostos que a ratos se pierden. Sin rayas largas que se enrosquen."""
    n = 512; k = 23; c, o, i = celdas(n, k, 3); r = np.random.default_rng(9); surco = np.exp(-(o / .17) ** 2) * (.45 + .55 / (1 + np.exp(-(ondas(n, 15, 43) + .3) * 3)))
    h = -surco - .55 * np.minimum(c, .75) ** 2 + .16 * r.uniform(-1, 1, k * k)[i] + .05 * ondas(n, 60, 5); h = gaussian_filter(h, 1.1, mode='wrap'); h -= gaussian_filter(h, 16, mode='wrap')
    d = lambda e: (np.roll(h, -1, e) - np.roll(h, 1, e)) / 2; gx, gy = d(1), -d(0); k_ = .5 / np.percentile(np.hypot(gx, gy), 98.5); z = (h - np.median(h)) * .8
    q = np.stack([.5 - np.clip(gx * k_, -.5, .5), .5 - np.clip(gy * k_, -.5, .5), np.clip(.56 + z * .40, 0, 1)], 2); q[..., 2] += .5 - q[..., 2].mean(); Image.fromarray((q.clip(0, 1) * 255 + .5).astype(np.uint8)).save(OUT + 'grano.webp', quality=86, method=6)
if 'grano' in sys.argv[1:]: grano(); sys.exit()

# ---------- piel ----------
# De las fotos solo se toman los frunces del aro de la oreja, y nada mas a lo largo del aro: asi la luz de la foto no se vuelve bulto. Lo demas
# (cuarteado fino, frunces de las orillas y linea de cada costura) se calcula sobre la forma, parejo en toda la piel y con el mismo tamano en las cuatro vistas.
_arg = sys.argv; sys.argv = _arg[:2]; import pickle, forma as F, construir as C; from comun import largo; sys.argv = _arg
P = pickle.load(open(sys.argv[1] + '/piezas.pkl', 'rb')); PX = 88; VENTANA = (-7.2, 7.2, 0., 13.2); LADOS = (-6.8, 6.8, 0., 13.2); K = list(P)       # ventanas en unidades; el visor usa las mismas
suave = lambda t: np.clip(t, 0, 1) ** 2 * (3 - 2 * np.clip(t, 0, 1)); entre = lambda q, a, b, m: suave((q - a) / m) * suave((b - q) / m); raya = lambda d, w: np.exp(-(d / w) ** 2)
def frente_de(v):
    """Rejilla en los ejes del modelo: punto visible de cada pixel desde ese lado y a que pieza pertenece."""
    eje, sg = {'frente': (2, 1), 'atras': (2, -1), 'lado-derecho': (0, -1), 'lado-izquierdo': (0, 1)}[v]; h = 0 if eje == 2 else 2; V = VENTANA if eje == 2 else LADOS; w_, h_ = round((V[1] - V[0]) * PX), round((V[3] - V[2]) * PX); Z = np.full(w_ * h_, -99.); I = np.full(w_ * h_, -1)
    for i, (k, p) in enumerate(P.items()):
        if k.startswith('hilo'): continue
        t = p['v'][p['f']]; q = np.stack([(t[..., h] - V[0]) * PX, (V[3] - t[..., 1]) * PX, t[..., eje] * sg], -1); m = np.ceil(np.max(np.linalg.norm(q[:, [1, 2, 0], :2] - q[:, :, :2], axis=2), 1) / .7).astype(int).clip(1, 200)
        for s in np.unique(m):
            j, l = np.mgrid[0:s + 1, 0:s + 1]; g = j + l <= s; b = np.stack([j[g], l[g], s - j[g] - l[g]], 1) / s; x = np.einsum('kc,tcd->tkd', b, q[m == s]).reshape(-1, 3); a = np.floor(x[:, :2]).astype(int); d = (a[:, 0] >= 0) & (a[:, 0] < w_) & (a[:, 1] >= 0) & (a[:, 1] < h_); a, x = a[d], x[d, 2]; idx = a[:, 1] * w_ + a[:, 0]
            o = np.argsort(x); idx, x = idx[o], x[o]; y = x > Z[idx]; Z[idx[y]] = x[y]; I[idx[y]] = i
    Z, I = Z.reshape(h_, w_), I.reshape(h_, w_); yy, xx = np.mgrid[0:h_, 0:w_]; X = np.zeros((h_, w_, 3)); X[..., h] = V[0] + (xx + .5) / PX; X[..., 1] = V[3] - (yy + .5) / PX; X[..., eje] = Z * sg; return X, I
def cuarteado(H, W, largo_, semilla):
    """Grano de la piel como en las fotos: arruguitas finas y onduladas, sin direccion fija, que se marcan mas en unas partes. Entre 0 (piel) y -1 (fondo)."""
    r = np.random.default_rng(semilla); k = largo_ * PX; f = lambda a, b: gaussian_filter(r.normal(size=(H, W)), (a, b)); n = lambda q: q / q.std(); p = [n(n(f(k * a, k * b)) - .75 * n(f(k * a * 2.2, k * b * 2.2))) for a, b in ((.7, 1.5), (1.5, .7))]
    m = suave(.5 + .45 * n(f(k * 9, k * 9))); q = n(p[0] * np.sqrt(m) + p[1] * np.sqrt(1 - m)); return -raya(q, .30) * (.45 + .55 * suave(.5 + .4 * n(f(k * 4, k * 4))))
# frunces de las orillas: surcos que cruzan la costura. Ruido estirado hacia afuera de la costura; el surco va donde cambia de signo.
_r = np.random.default_rng(11); RU = np.stack([gaussian_filter(_r.normal(size=(6000, 160)), (s_, 14), mode='wrap') for s_ in (4.2, 7.5, 2.4)]); RU /= RU.std((1, 2), keepdims=True)
def frunce(s, d, k):
    """Altura de los frunces a s unidades a lo largo de la costura y d hacia afuera: suma de dos tamanos."""
    n = cv2.remap(RU[k].astype(np.float32), (np.clip(d, 0, 3.1) * 50).astype(np.float32), ((s * 100) % 5990).astype(np.float32), cv2.INTER_LINEAR); return .5 * np.tanh(n) - raya(n, .33)
def cortes(s, d):
    """Rayas finas que cruzan el vivo: una cada .13 a .34 unidades, cada una con su largo, su inclinacion y su fuerza."""
    r = np.random.default_rng(4); p = np.cumsum(r.uniform(.13, .34, 400)); i = np.clip(np.searchsorted(p, s), 1, 399); o = np.zeros(s.shape); inc, fz, co = r.uniform(-.30, .30, 400), r.uniform(.35, 1, 400), r.uniform(-.12, .12, 400)
    for j in (i - 1, i): o = np.maximum(o, fz[j] * raya(s - p[j] - inc[j] * d, .017) * (1 - suave((np.abs(d - co[j]) - .10) / .10)))
    return o
def cuartos(n=480, lado=6., celda=.27):
    """Cuarteado de la cinta: celdas de lados casi rectos, con partes de la raya que se pierden. Se repite cada 'lado' unidades."""
    r = np.random.default_rng(31); p = r.uniform(0, lado, (int((lado / celda) ** 2 * 1.15), 2))
    for _ in range(3): q = np.stack(np.meshgrid(*[np.arange(240) * lado / 240] * 2, indexing='ij'), -1).reshape(-1, 2); i = cKDTree(p, boxsize=lado).query(q)[1]; e = (q - p[i] + lado / 2) % lado - lado / 2; m = np.bincount(i, minlength=len(p)).clip(1); p = (p + .7 * np.stack([np.bincount(i, e[:, j], len(p)) / m for j in (0, 1)], 1)) % lado
    q = np.stack(np.meshgrid(*[np.arange(n) * lado / n] * 2, indexing='ij'), -1).reshape(-1, 2); q = q + .028 * np.stack([ondas(n, 34, 35).ravel(), ondas(n, 34, 36).ravel()], 1); d = cKDTree(p, boxsize=lado).query(q % lado, k=2)[0]; return (raya(d[:, 1] - d[:, 0], .030).reshape(n, n) * (.15 + .85 / (1 + np.exp(-(ondas(n, 20, 33) + .5) * 5)))).astype(np.float32)
CUARTOS = cuartos(); EJE_C = P['cintas']['eje']; EJE_C = np.stack([np.interp(np.linspace(0, len(EJE_C) - 1, 900), np.arange(len(EJE_C)), EJE_C[:, i]) for i in (0, 1)], 1)
def cerca(curva_, u, y):
    """Largo sobre la curva del punto mas cercano."""
    return largo(curva_)[cKDTree(curva_).query(np.stack([u, y], -1).reshape(-1, 2), workers=3)[1]].reshape(u.shape)
# aro de la oreja: la foto de cada lado, extendida a lo largo (t) y a lo ancho (w)
_g = P['orejas']['aro']; NT, NW = 2400, 110; _a = lambda n, m: np.linspace(0, n - 1, m); _ii, _jj = np.meshgrid(_a(len(_g), NT), _a(17, NW), indexing='ij'); ARO = np.stack([cv2.remap(_g[..., i].astype(np.float32), _jj.astype(np.float32), _ii.astype(np.float32), cv2.INTER_LINEAR) for i in range(3)], -1); ARBOL = cKDTree(ARO.reshape(-1, 3))
def frunces_del_aro(v):
    foto = np.array(Image.open(R + f'/referencia/v3/careta-{v}.webp').convert('RGB')).astype(np.float32).max(2); p = ARO * ([-1, 1, 1] if v == 'lado-derecho' else [1, 1, 1]); q = F.proyecta(v, p.reshape(-1, 3)).reshape(NT, NW, 2).astype(np.float32); L = np.log(cv2.remap(foto, q[..., 0], q[..., 1], cv2.INTER_CUBIC).clip(0, 200) + 14)
    m = (np.abs(ARO[..., 1] - F.CINTA_Y) > 1.22).astype(np.float32); f = lambda a, s: gaussian_filter(a, s, mode=('wrap', 'nearest')); b = lambda a, s: f(a * m, s) / (f(m, s) + 1e-3); h = (b(L, (.9, 6)) - b(L, (9, 6))) * m; h = np.tanh(h / (np.sqrt(b(h * h, (70, 14))) + 1e-3) * .55); w = suave((f(m, (12, 0)) - .5) / .45) * m
    return (h * w + np.roll(h, 330, 0) * (1 - w)).astype(np.float32) * (.30 + .70 * suave((np.linspace(0, 1, NW)[None] - .12) / .5)).astype(np.float32)
AROS = [frunces_del_aro('lado-derecho'), frunces_del_aro('lado-izquierdo')]
CON_FRUNCE = ('frente', 'ladoder', 'ladoizq', 'atras', 'tiras')
for v, nombre in (('lado-derecho', 'derecha'), ('lado-izquierdo', 'izquierda'), ('frente', 'frente'), ('atras', 'atras')):
    X, I = frente_de(v); H, W = I.shape; es = lambda *k: np.isin(I, [K.index(q) for q in k]); d, th = F.d_ext(*X.reshape(-1, 3).T); u = F.u_de_th(th).reshape(H, W); y = X[..., 1]; l = lambda M: C.lee(M, u.ravel(), y.ravel()).reshape(H, W); otro = 25. * (X[..., 0] > 0)      # otro: que un lado no sea el espejo del otro
    vent, dona, borde, lado, sl, frente, tira, corta = [l(M) for M in (C.C_VENT, C.C_DONA, C.C_BORDE, C.C_LADO, C.S_LADO, C.C_FRENTE, C.C_TIRA, C.C_CORTA)]; piel = es(*CON_FRUNCE); s_v = cerca(F.VENT, u, y) + otro
    alto = .0010 * cuarteado(H, W, .026, 21 + len(nombre))
    # frunces: esquinas de la ventana, orilla del pomulo, colchon de la oreja y bajo el ribete de arriba
    f = 1.0 * frunce(s_v, vent, 0) * entre(vent, .06, 1.05, .35) * (.18 + .82 * entre(y, 2.9, 6.9, 1.1) * suave((F.UF - 1.6 - u) / 1.6))
    f += .55 * frunce(y * 1. + otro + 7, lado, 0) * entre(lado, .03, .62, .22) * (sl > 0) + .22 * frunce(y + otro + 12, lado, 0) * entre(lado, .03, .4, .15) * (sl < 0) * suave((dona - .4) / .3)
    f += .60 * frunce(np.arctan2((y - C.cv_) / C.RB, (u - C.cu) / C.RA) * 3.4 + otro + 21, np.maximum(dona - .34, 0), 1) * entre(dona, .36, 1.0, .25) * (sl < -.1)
    f += .50 * frunce(u + otro + 5, -borde, 0) * entre(-borde, .22, .85, .3) * (y > 9) * (u > 9.5) + .35 * frunce(u + y + otro + 40, -borde, 1) * entre(-borde, .25, .9, .3) * (u < 9.5)
    # rayitas finas que cruzan cada costura y se borran a media unidad, como en las fotos
    r_ = .8 * frunce(y + .35 * lado + otro + 3, lado, 2) * entre(lado, .04, .75, .25) + .8 * frunce(y + .5 * frente + otro + 27, frente, 2) * entre(frente, .04, .7, .25) * (y > 6.9)
    r_ += frunce(u + .45 * borde + otro + 15, -borde, 2) * entre(-borde, .25, 1.0, .35) * (y > 9) * (l(C.S_TIRA) > 0) + .7 * frunce(np.arctan2((y - C.cv_) / C.RB, (u - C.cu) / C.RA) * 3.4 + otro + 33, np.maximum(dona - .34, 0), 2) * entre(dona, .38, 1.1, .3) * (sl < -.1)
    alto += (.0052 * f + .0036 * r_) * piel
    # vivos: la piel que los forra tiene cortecitos atravesados, a distancias desiguales; el rollo de los ojos, frunces finos que nacen en su costura
    s_b = cerca(F.BORDE, u, y) + otro; alto -= .0125 * cortes(s_b, borde) * es('ribete') * (np.abs(borde) < .45)
    s_v = s_v + .10 * np.sin(s_v * 2.3); alto += .0100 * frunce(s_v * 1.35 + 9, np.clip((-d.reshape(H, W)) * .8, 0, 3), 0) * es('ojos') * (vent < .6)
    # cintas: cuarteado mas grande que el grano, sobre el largo de la cinta: asi casa en los mapas de atras y de lado
    ci = es('cintas'); q = X[ci] * np.where(X[ci][:, :1] < 0, [-1, 1, 1], 1); m = cKDTree(EJE_C); l_ = largo(EJE_C)[m.query(q[:, [0, 2]], workers=3)[1]]; alto[ci] -= .0065 * map_coordinates(CUARTOS, [(q[:, 1] % 6) * 80, ((l_ + 5 * (X[ci][:, 0] > 0)) % 6) * 80], order=1, mode='grid-wrap')
    # aro de la oreja
    aro = es('orejas', 'orejas-tapada'); q = X[aro]; i = ARBOL.query(q * np.where(q[:, :1] < 0, [-1, 1, 1], 1), workers=3)[1]; izq = q[:, 0] > 0; alto[aro] += .0170 * np.where(izq, AROS[1].ravel()[i], AROS[0].ravel()[i])
    # costuras: linea fina hundida. La cavidad la oscurece un poco en cualquier color
    c = np.maximum.reduce([raya(lado, .030), raya(frente, .034) * suave((y - 6.6) / .5) * suave((vent - .12) / .3), raya(tira, .028), raya(np.abs(u - F.UF), .030) * suave((3.9 - y) / .3), raya(corta, .026) * suave((dona - .37) / .1), raya(dona - .34, .028) * (sl < -.06)]) * piel * suave((-borde - .12) / .2)
    alto -= .015 * c; igual = cv2.morphologyEx(I.astype(np.float32), cv2.MORPH_GRADIENT, np.ones((3, 3))) == 0; igual |= cv2.morphologyEx(np.where(piel, 1., I + 50).astype(np.float32), cv2.MORPH_GRADIENT, np.ones((3, 3))) == 0      # entre una pieza y otra no hay pendiente
    alto = alto.astype(np.float32); dx, dy = cv2.Sobel(alto, cv2.CV_32F, 1, 0, ksize=3) / 8 * PX * igual, -cv2.Sobel(alto, cv2.CV_32F, 0, 1, ksize=3) / 8 * PX * igual
    n = np.stack([.5 - np.clip(dx / 1.24, -.5, .5), .5 - np.clip(dy / 1.24, -.5, .5), .5 + np.clip(alto * 6 - .20 * c, -.45, .3)], 2); Image.fromarray((n * 255 + .5).astype(np.uint8)).save(OUT + f'piel-{nombre}.webp', quality=88, method=6); print(nombre, n.shape, 'pendiente media', round(float(np.hypot(dx, dy)[piel].mean()), 3), 'p99', round(float(np.percentile(np.hypot(dx, dy)[piel], 99)), 3), flush=True)
if len(sys.argv) < 3: grano(); logos()
