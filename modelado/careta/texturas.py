"""Texturas de la careta: detalle de piel de las 4 fotos, llevado a los ejes del modelo, y el logo CRUZADA BOXING (color, relieve y puntadas).
uso: texturas.py carpeta   -> los 4 mapas de piel (lee carpeta/piezas.pkl)
     texturas.py logos     -> solo el logo, sin la geometria"""
import sys; sys.path[:0] = [__file__.rsplit('/', 1)[0], __file__.rsplit('/', 2)[0]]
import re, numpy as np, cv2
from PIL import Image
from scipy.ndimage import gaussian_filter, distance_transform_edt
R = __file__.rsplit('/', 3)[0]; OUT = R + '/public/moldes/careta/3d/'; G = lambda a, s: cv2.GaussianBlur(a, (0, 0), s)

# ---------- logo CRUZADA BOXING, del trazo original ----------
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
    cv2.fillPoly(m, cs, 255, cv2.LINE_8, 4); a = cv2.resize(m, (W, H), interpolation=cv2.INTER_AREA).astype(np.float32) / 255; a[[0, -1]] = 0; a[:, [0, -1]] = 0
    ns['guarda']('logo-boxing.webp', np.ones_like(a), a); ns['relieve']('boxing', a, np.ones_like(a)); f_ = a > .5; b_ = ns['Bordado']('boxing', a); b_.satin(f_, .006); b_.guarda()
if 'logos' in sys.argv[1:]: logos(); sys.exit()

# ---------- piel ----------
import pickle, forma as F
P = pickle.load(open(sys.argv[1] + '/piezas.pkl', 'rb')); PX = 72; VENTANA = (-7.2, 7.2, 0., 13.2); LADOS = (-6.8, 6.8, 0., 13.2)       # ventanas en unidades; el visor usa las mismas
PIEL = ('frente', 'ladoder', 'ladoizq', 'atras', 'tiras', 'orejas', 'cintas')
def frente_de(v):
    """Rejilla en los ejes del modelo: punto visible de cada pixel desde ese lado, pieza y que tan de frente esta."""
    eje, sg = {'frente': (2, 1), 'atras': (2, -1), 'lado-derecho': (0, -1), 'lado-izquierdo': (0, 1)}[v]; h = 0 if eje == 2 else 2; V = VENTANA if eje == 2 else LADOS; w_, h_ = round((V[1] - V[0]) * PX), round((V[3] - V[2]) * PX); Z = np.full(w_ * h_, -99.); I = np.full(w_ * h_, -1); C = np.zeros(w_ * h_)
    for i, (k, p) in enumerate(P.items()):
        t = p['v'][p['f']]; n = p['n'][p['f']].mean(1)[:, eje] * sg; q = np.stack([(t[..., h] - V[0]) * PX, (V[3] - t[..., 1]) * PX, t[..., eje] * sg], -1); m = np.ceil(np.max(np.linalg.norm(q[:, [1, 2, 0], :2] - q[:, :, :2], axis=2), 1) / .7).astype(int).clip(1, 200)
        for s in np.unique(m):
            j, l = np.mgrid[0:s + 1, 0:s + 1]; g = j + l <= s; b = np.stack([j[g], l[g], s - j[g] - l[g]], 1) / s; x = np.einsum('kc,tcd->tkd', b, q[m == s]).reshape(-1, 3); nn = np.repeat(n[m == s], len(b)); a = np.floor(x[:, :2]).astype(int); d = (a[:, 0] >= 0) & (a[:, 0] < w_) & (a[:, 1] >= 0) & (a[:, 1] < h_); a, x, nn = a[d], x[d, 2], nn[d]; idx = a[:, 1] * w_ + a[:, 0]
            o = np.argsort(x); idx, x, nn = idx[o], x[o], nn[o]; y = x > Z[idx]; Z[idx[y]] = x[y]; I[idx[y]] = i; C[idx[y]] = nn[y]
    Z, I, C = Z.reshape(h_, w_), I.reshape(h_, w_), C.reshape(h_, w_); yy, xx = np.mgrid[0:h_, 0:w_]; X = np.zeros((h_, w_, 3)); X[..., h] = V[0] + (xx + .5) / PX; X[..., 1] = V[3] - (yy + .5) / PX; X[..., eje] = Z * sg; return X, I, C
def rel(L, mask, s1, s2):
    """Contraste relativo de banda, ignorando lo enmascarado."""
    m = mask.astype(np.float32); base = G(L * m, s2) / (G(m, s2) + 1e-3); f = np.where(mask, L, base); return (G(f, s1) - base) / (base + 16) * G(m, 2.5)
suave = lambda t: np.clip(t, 0, 1) ** 2 * (3 - 2 * np.clip(t, 0, 1)); K = list(P)
def parche(q, lado, rng, corte=48, borde=14):
    """Piel sin costura del tamano pedido, tejida con parches de piel lisa de la misma foto."""
    H, W = lado; o = np.zeros((H + 2 * corte, W + 2 * corte), np.float32); w = np.zeros_like(o); h = corte + borde; r = np.minimum(np.arange(h) + 1, np.arange(h)[::-1] + 1); v = np.sqrt(suave(np.minimum.outer(r, r) / (borde + 1))); c = [(rng.integers(q.shape[0] - h), rng.integers(q.shape[1] - h)) for _ in range(600)]; s = np.stack([q[y:y + h, x:x + h].std() for y, x in c]); c = [c[i] for i in np.where(np.abs(s / np.median(s) - 1) < .25)[0]]
    for y in range(0, H + corte, corte):
        for x in range(0, W + corte, corte): a, b = c[rng.integers(len(c))]; t = q[a:a + h, b:b + h]; t = t[:, ::-1] if rng.random() < .5 else t; o[y:y + h, x:x + h] += (t * v)[:o.shape[0] - y, :o.shape[1] - x]; w[y:y + h, x:x + h] += (v ** 2)[:o.shape[0] - y, :o.shape[1] - x]
    return (o / np.sqrt(w + 1e-6))[:H, :W]
rng = np.random.default_rng(5); LISA = None
for v, nombre in (('lado-derecho', 'derecha'), ('lado-izquierdo', 'izquierda'), ('frente', 'frente'), ('atras', 'atras')):
    X, I, C = frente_de(v); foto = np.array(Image.open(R + f'/referencia/v3/careta-{v}.webp').convert('RGB')).astype(np.float32); q = F.proyecta(v, X.reshape(-1, 3)).reshape(*I.shape, 2).astype(np.float32); A = cv2.remap(foto, q[..., 0], q[..., 1], cv2.INTER_CUBIC); L = A.max(2); rojo = A[..., 0] - A[..., 1:].max(2) > 45
    ok = np.isin(I, [K.index(k) for k in PIEL]) & (C > .22); cinta = I == K.index('cintas')
    ok &= cinta | ~(cv2.dilate(rojo.astype(np.uint8), np.ones((7, 7))) > 0); ok &= ~cinta | rojo; ok &= L < np.where(cinta, 256, 170)      # rojo fuera de la cinta: espada y vivos; claro: hilo, fondo y ovalo
    b = cv2.morphologyEx(I.astype(np.float32), cv2.MORPH_GRADIENT, np.ones((3, 3))) > 0; h = np.isin(I, [i for i, k in enumerate(K) if k.startswith('hilo')]); lejos = lambda q, r: ~(cv2.dilate(q.astype(np.uint8), cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * r + 1,) * 2)) > 0); ok &= lejos(I == K.index('ovalo'), 26) & lejos(I == K.index('agujetas'), 13) & lejos(h, 24 if v == 'atras' else 9) & lejos(I == K.index('ojos'), 30 if v == 'frente' else 20)
    ok &= ~(cv2.dilate((b & ~h).astype(np.uint8), np.ones((17, 17))) > 0) 
    # letras grabadas de la cinta: se tapan enteras, el logo se pone aparte y se puede mover
    if v.startswith('lado'): yy, xx = np.where(cinta); cx = np.median(xx); cy = np.median(yy); ok[int(cy - .74 * PX):int(cy + .78 * PX), int(cx - 1.85 * PX):int(cx + 1.85 * PX)] = False
    if v == 'atras': ok &= ~cinta
    n, lab, st, _ = cv2.connectedComponentsWithStats(ok.astype(np.uint8), connectivity=4); ok &= ~np.isin(lab, np.where(st[:, 4] < 900)[0]); alto = rel(L, ok, .8, 6) * np.where(cinta, .7, .55) * ok
    if v == 'atras': alto *= 1 - .7 * G((I == K.index('orejas')).astype(np.float32), 4)      # la dona se ve de canto desde atras: sus arrugas salen estiradas
    dist = cv2.distanceTransform(np.pad(ok, 1).astype(np.uint8), cv2.DIST_L2, 5)[1:-1, 1:-1]; m = ok.astype(np.float32); alto -= G(alto, 7) / (G(m, 7) + 1e-3) * m * (1 - suave(dist / 26)); w = suave((dist - 2) / 12)
    if LISA is None:      # piel lisa del pomulo: con ella se teje lo que la foto no ensena
        s = alto[int((13.2 - 9.6) * PX):int((13.2 - 4.8) * PX), int((.9 + 6.8) * PX):int((2.9 + 6.8) * PX)]; LISA = s - G(s, 6); LISA = .0125 * LISA / np.sqrt(G(LISA ** 2, 10) + 1e-6); print('lisa', s.shape, 'cubierto', w[int(3.6 * PX):int(8.4 * PX), int(7.7 * PX):int(9.7 * PX)].mean())
    alto = alto * w + parche(LISA, alto.shape, rng) * np.sqrt(1 - w ** 2); alto = (.17 * np.tanh(alto / .17)).astype(np.float32)
    dx, dy = cv2.Sobel(alto, cv2.CV_32F, 1, 0, ksize=3) / 8, -cv2.Sobel(alto, cv2.CV_32F, 0, 1, ksize=3) / 8; k = 5.
    n = np.stack([np.clip(-dx * k, -.5, .5) + .5, np.clip(-dy * k, -.5, .5) + .5, np.clip(alto * 1.4, -.5, .5) + .5], 2); Image.fromarray((n * 255 + .5).astype(np.uint8)).save(OUT + f'piel-{nombre}.webp', quality=86, method=6); print(nombre, alto.shape, 'std', round(float(alto.std()), 4), 'real', round(float(w[C > .2].mean()), 2), flush=True)
if len(sys.argv) < 3: logos()
