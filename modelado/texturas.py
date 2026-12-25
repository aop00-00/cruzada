"""Texturas del guante: detalle de piel (de la referencia, sin IA), grano, trenza y logos (color, relieve y puntadas).
uso: texturas.py carpeta   -> todo (lee carpeta/piezas.pkl)
     texturas.py logos     -> solo los logos, en menos de un minuto y sin la geometria"""
import sys, numpy as np, cv2
from PIL import Image
from scipy.ndimage import gaussian_filter, distance_transform_edt
R = __file__.rsplit('/', 2)[0]; OUT = R + '/public/moldes/agujeta/3d/'; CX = {'dorso': 397.5, 'palma': 1167.5}
W = np.array(Image.open(R + '/referencia/v2/guante-blanco.jpg').convert('RGB')).astype(np.float32)
C = np.array(Image.open(R + '/referencia/v2/guante-color.jpg').convert('RGB').resize((1664, 2080), Image.LANCZOS)).astype(np.float32)
SOLO_LOGOS = 'logos' in sys.argv[1:]
Lw = W.mean(2); Lc = C.max(2); G = lambda a, s: cv2.GaussianBlur(a, (0, 0), s)
if not SOLO_LOGOS:
    def rel(L, mask, s1, s2):
        """Contraste relativo de banda, ignorando lo enmascarado (logos, hilo, agujetas, fondo)."""
        m = mask.astype(np.float32); base = G(L * m, s2) / (G(m, s2) + 1e-3); f = np.where(mask, L, base); return (G(f, s1) - base) / (base + 12) * G(m, 2.5)
    fondo = G(Lw, 1.2) > 60
    # Fuera: todo lo que no es piel blanca lisa en la imagen blanca
    osc = (G(Lw, 1) / (G(np.where(fondo, Lw, 200), 18) + 1)) < .62
    malo = cv2.dilate((osc | ~fondo).astype(np.uint8), np.ones((9, 9), np.uint8)) > 0
    def tapa(x0, y0, x1, y1, k):
        """Tapa la figura del logo (cerrada y con margen), no el rectangulo: la piel de alrededor se conserva."""
        q = osc[y0:y1, x0:x1].astype(np.uint8); q = cv2.morphologyEx(np.pad(q, k), cv2.MORPH_CLOSE, np.ones((k, k), np.uint8))[k:-k, k:-k]; malo[y0:y1, x0:x1] |= cv2.dilate(q, np.ones((13, 13), np.uint8)) > 0
    tapa(170, 510, 630, 990, 61); tapa(160, 1350, 630, 1600, 61); tapa(1000, 470, 1300, 630, 41); tapa(1280, 1160, 1400, 1670, 31); malo[778:1760, 1062:1236] = True
    sys.path.insert(0, R + '/modelado'); import forma as F
    def linea(v, x, y, g): cv2.polylines(malo_, [np.round(np.stack([np.asarray(x) * 100 + CX[v], 1735 - np.asarray(y) * 100], 1)).astype(np.int32)], False, 1, g)
    malo_ = np.zeros(malo.shape, np.uint8); k = (F._Y > 9.9) & (F._Y < 12.6); linea('palma', F.LOB_L[k], F._Y[k], 26); k = (F._Y > 9.9) & (F._Y < 13.2); linea('palma', F.LOB_R[k], F._Y[k], 26); linea('palma', [F.LOB_L[F._Y > 9.9][0], F.LOB_R[F._Y > 9.9][0]], [9.9, 9.9], 26)
    rib = [(1362, 655), (1302, 722), (1286, 773), (1287, 832), (1314, 962), (1346, 1060), (1385, 1137), (1434, 1200)], [(1380, 640), (1338, 728), (1333, 780), (1350, 929), (1373, 1014), (1405, 1085), (1440, 1146)]
    for q in rib: cv2.polylines(malo_, [np.array(q)], False, 1, 22)
    q = np.array([(1440, 440), (1480, 428), (1510, 446), (1530, 480), (1548, 520)]); cv2.polylines(malo_, [q], False, 1, 18); cv2.rectangle(malo_, (100, 1200), (700, 1256), 1, -1)
    # Bajo el ovalo la foto trae su canto y su sombra: se tapa entero, para que al moverlo no quede su silueta en la piel.
    cv2.ellipse(malo_, (395, 1475), (245, 134), 0, 0, 360, 1, -1); malo |= malo_ > 0
    import pickle
    # hilo: tapar puntadas proyectadas (se modelan como geometria)
    P = pickle.load(open(sys.argv[1] + '/piezas.pkl', 'rb')); hv = P['hilo']['v']; hn = P['hilo']['n']
    for v, sel in (('palma', hv[:, 2] > 0), ('dorso', hv[:, 2] < 0)):
        q = np.stack([hv[sel, 0] * 100 + CX[v], 1735 - hv[sel, 1] * 100], 1).astype(int); t = np.zeros(malo.shape, np.uint8); t[np.clip(q[:, 1], 0, 2079), np.clip(q[:, 0], 0, 1663)] = 1; malo |= cv2.dilate(t, np.ones((9, 9), np.uint8)) > 0
    ok = ~malo
    alto = .5 * rel(Lw, ok, .8, 14) * 2.2 + .5 * rel(Lc, ok, 1.0, 14)
    # Cerca de lo enmascarado: se quita la sombra ancha de la foto, se desvanece y se continua con piel limpia de la misma foto.
    n_c, lab, st, _ = cv2.connectedComponentsWithStats(ok.astype(np.uint8), connectivity=4); ok &= ~np.isin(lab, np.where(st[:, 4] < 5000)[0]); alto *= ok
    dist = cv2.distanceTransform(np.pad(ok, 1).astype(np.uint8), cv2.DIST_L2, 5)[1:-1, 1:-1]; m = ok.astype(np.float32); suave = lambda t: np.clip(t, 0, 1) ** 2 * (3 - 2 * np.clip(t, 0, 1))
    alto -= G(alto, 7) / (G(m, 7) + 1e-3) * m * (1 - suave(dist / 34)); w = suave((dist - 2) / 14)
    q = alto[1012:1184, 150:600]; q = q - G(q, 9); q = np.vstack([np.hstack([q, q[:, ::-1]]), np.hstack([q, q[:, ::-1]])[::-1]]); q = np.tile(q, (2080 // q.shape[0] + 1, 1664 // q.shape[1] + 1))[:2080, :1664]
    real = alto; alto = real * w + q * np.sqrt(1 - w ** 2) * .8
    # Los logos se pueden mover: la piel de abajo queda a la vista y el relleno espejeado de arriba se notaria.
    def teje(fuente, box, rng, lado=44, borde=12):
        """Continua la piel bajo un logo con parches de piel lisa de la misma foto que casan con lo que ya hay (sin espejos)."""
        h = lado // 2; cy, cx = [t.ravel() for t in np.mgrid[h:fuente.shape[0] - h:2, h:fuente.shape[1] - h:2]]; C_ = np.stack([fuente[y - h:y + h, x - h:x + h].ravel() for y, x in zip(cy, cx)])
        r = np.sqrt((C_ ** 2).mean(1)); k = (r > .85 * np.median(r)) & (r < 1.35 * np.median(r)); C_, cy, cx, r = C_[k], cy[k], cx[k], r[k]; uso = np.ones(len(C_))
        b = (slice(box[1] - lado, box[3] + lado), slice(box[0] - lado, box[2] + lado)); v = w[b]; listo = v > .999; s = real[b] * listo; dentro = np.zeros(s.shape, np.uint8); dentro[lado:-lado, lado:-lado] = 1; falta = ~listo & (dentro > 0); media = lambda t: cv2.blur(t.astype(np.float32), (lado, lado), borderType=cv2.BORDER_CONSTANT)
        C_ = C_ * np.clip(np.sqrt(np.median(media(s * s)[media(listo) > .9])) / np.median(r), .5, .95); C2 = C_ * C_     # mismo contraste que la piel de alrededor
        while falta.any():      # del borde hacia adentro: primero el parche con mas vecinos conocidos
            t = media(listo); t[~falta] = -1; y, x = np.unravel_index(np.argmax(t), t.shape); p = (slice(y - h, y + h), slice(x - h, x + h)); m = listo[p].astype(np.float32); t = s[p] * m
            e = np.maximum(C2 @ m.ravel() - 2 * C_ @ t.ravel() + (t * t).sum(), 1e-4) * uso; j = rng.choice(np.where(e <= e.min() * 1.05)[0]); uso[np.hypot(cy - cy[j], cx - cx[j]) < 16] *= 1.35
            f = suave(1 - cv2.distanceTransform(m.astype(np.uint8), cv2.DIST_L2, 5) / borde); s[p] = t * (1 - f) + C_[j].reshape(lado, lado) * f; listo[p] = True; falta &= ~listo
        f = np.clip(cv2.distanceTransform(dentro, cv2.DIST_L2, 5) / 10, 0, 1); alto[b] = alto[b] * (1 - f) + (real[b] * v + s * np.sqrt(1 - v ** 2)) * f
    lisa = real[1006:1190, 146:622]; lisa = lisa - G(lisa, 9); rng = np.random.default_rng(5)
    for box in ((160, 500, 640, 1000), (140, 1330, 650, 1620), (1272, 1160, 1408, 1670)): teje(lisa, box, rng)     # caballero, ovalo y espada; bajo el arco el relleno ya no se nota
    alto = .17 * np.tanh(alto / .17)
    X0, X1, Y1, Y0 = -3.8, 4.8, 14.8, 0.0       # ventana en unidades; el visor usa la misma
    for v in ('palma', 'dorso'):
        x0 = int(CX[v] + X0 * 100); a = np.zeros((1480, 860), np.float32); src = alto[255:1735]; sx0, sx1 = max(0, x0), min(1664, x0 + 860)
        lim = (845, 1664) if v == 'palma' else (0, 845); sx0, sx1 = max(sx0, lim[0]), min(sx1, lim[1]); a[:, sx0 - x0:sx1 - x0] = src[:, sx0:sx1]
        dx, dy = cv2.Sobel(a, cv2.CV_32F, 1, 0, ksize=3) / 8, -cv2.Sobel(a, cv2.CV_32F, 0, 1, ksize=3) / 8
        k = 5.0; n = np.stack([np.clip(-dx * k, -.5, .5) + .5, np.clip(-dy * k, -.5, .5) + .5, np.clip(a * 1.4, -.5, .5) + .5], 2)
        Image.fromarray((n * 255 + .5).astype(np.uint8)).save(OUT + f'piel-{v}.webp', quality=90, method=6); print(v, 'std alto', a.std(), 'pendiente p99', np.percentile(np.hypot(dx, dy) * k, 99))
    # grano de piel: celdas de Voronoi repetibles
    rng = np.random.default_rng(3); N = 512; n = 620; p = rng.random((n, 2)) * N
    from scipy.spatial import cKDTree
    g = np.stack(np.meshgrid(np.arange(N), np.arange(N), indexing='ij'), -1).reshape(-1, 2).astype(float)
    o = np.stack([gaussian_filter(rng.normal(size=(N, N)), 9, mode='wrap') for _ in range(2)], -1); o /= o.std(); g2 = (g + 4.5 * o.reshape(-1, 2)) % N
    d, _ = cKDTree(p, boxsize=N).query(g2, k=2); h = np.clip((d[:, 1] - d[:, 0]) / 9, 0, 1).reshape(N, N) ** .55
    fin = gaussian_filter(rng.normal(size=(N, N)), 1.3, mode='wrap'); med = gaussian_filter(rng.normal(size=(N, N)), 14, mode='wrap'); h = gaussian_filter(h, 1.3, mode='wrap') + .10 * fin / fin.std() + .25 * med / med.std()
    dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) / 2; dy = -(np.roll(h, -1, 0) - np.roll(h, 1, 0)) / 2; k = 2.6
    Image.fromarray((np.stack([np.clip(-dx * k, -.5, .5) + .5, np.clip(-dy * k, -.5, .5) + .5, np.clip((h - h.mean()) * .5, -.5, .5) + .5], 2) * 255 + .5).astype(np.uint8)).save(OUT + 'grano.webp', quality=88, method=6)
    # trenza de la agujeta (u a lo largo, v a lo ancho)
    U, V = np.meshgrid(np.arange(128) / 128, np.arange(128) / 128, indexing='xy'); s = np.abs(((V * 4) % 1) - .5) * 2; q = ((U * 8 + s * .9) % 1); h = np.sin(np.pi * q) ** .6 * (.55 + .45 * np.sin(np.pi * ((V * 4) % 1)) ** .5)
    dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) / 2; dy = -(np.roll(h, -1, 0) - np.roll(h, 1, 0)) / 2
    Image.fromarray((np.stack([np.clip(-dx * 2, -.5, .5) + .5, np.clip(-dy * 2, -.5, .5) + .5, h], 2) * 255).astype(np.uint8)).save(OUT + 'trenza.webp', quality=90)

# ---------- logos en alta, colocados con la caja medida en la referencia ----------
L = lambda f: np.array(Image.open(R + '/referencia/logos/' + f).convert('L')).astype(np.float32) / 255
def caja(m): ys, xs = np.where(m); return xs.min(), ys.min(), xs.max() + 1, ys.max() + 1
def mide(x0, y0, x1, y1, u=.45):
    q = Lw[y0:y1, x0:x1] / 255 < u; a = caja(q); return a[0] + x0, a[1] + y0, a[2] + x0, a[3] + y0
def coloca(src, sb, rb, box, esc):
    """Lleva la caja sb del logo a la caja rb (px de referencia) dentro de la ventana box, a 'esc' px por px."""
    x0, y0, x1, y1 = box; w, h = int((x1 - x0) * esc), int((y1 - y0) * esc); sx, sy = (rb[2] - rb[0]) / (sb[2] - sb[0]) * esc, (rb[3] - rb[1]) / (sb[3] - sb[1]) * esc
    M = np.float32([[sx, 0, (rb[0] - x0) * esc - sb[0] * sx], [0, sy, (rb[1] - y0) * esc - sb[1] * sy]]); return cv2.warpAffine(src, M, (w, h), flags=cv2.INTER_CUBIC if sx > 1 else cv2.INTER_AREA, borderValue=0)
def nitido(a, e=1.7): return np.clip((G(a, .7) - .5) * e + .5, 0, 1)
u8 = lambda a: (np.clip(a, 0, 1) * 255 + .5).astype(np.uint8)
def guarda(n, rgb, a): Image.fromarray(np.dstack([u8(rgb)] * 3 + [u8(a)])).save(OUT + n, quality=92, method=6, exact=True)
def limpia(k, amin=60):
    n, lab, st, _ = cv2.connectedComponentsWithStats((k > .5).astype(np.uint8)); q = np.isin(lab, [i for i in range(1, n) if st[i, 4] < amin]); k = k.copy(); k[q] = 0; return k
box = (1010, 478, 1290, 622); s_ = limpia(1 - L('logo-curvatura.png')); s_[:, 1200:] = 0; rb = mide(1000, 470, 1300, 630); print('arco', rb); a = nitido(coloca(s_, caja(s_ > .5), rb, box, 4)); guarda('logo-arco.webp', np.ones_like(a), a); arco = a
box = (1282, 1168, 1394, 1664); s_ = limpia(1 - L('espada-hecho-en-mexico.png')); rb = mide(1284, 1168, 1394, 1664); print('espada', rb); a = nitido(coloca(s_, caja(s_ > .5), rb, box, 4)); guarda('logo-espada.webp', np.ones_like(a), a); espada = a
box = (176, 516, 624, 980); s_ = limpia(1 - L('logo-caballero.png')); rb = mide(150, 500, 650, 1000); print('caballero', rb); k = nitido(coloca(s_, caja(s_ > .5), rb, box, 3))
fuera = (k < .5).astype(np.uint8); n, lab, st, ce = cv2.connectedComponentsWithStats(fuera, connectivity=4); fondo_ = lab == lab[0, 0]
cruz = max((i for i in range(1, n) if i != lab[0, 0] and ce[i][1] > .72 * k.shape[0]), key=lambda i: st[i, 4]); print('cruz', st[cruz])
relleno = G((~fondo_).astype(np.float32), .8); borde = cv2.dilate((~fondo_).astype(np.uint8), cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (9, 9))).astype(np.float32)
cz = cv2.dilate((lab == cruz).astype(np.uint8), np.ones((5, 5), np.uint8)).astype(np.float32); a = np.clip(G(borde, 1.0), 0, 1); hueco = G((lab == cruz).astype(np.float32), .8); guarda('logo-caballero.webp', .93 * (1 - k) + .012, a * (1 - np.clip(hueco * 1.0, 0, 1))); a_cruz = G(cz, .8) * np.clip(1 - (k - .5) * 2, 0, 1); guarda('logo-cruz.webp', np.ones_like(k), a_cruz); caballero = np.maximum(a * (1 - np.clip(hueco, 0, 1)), a_cruz); tinta = k
s_ = L('logo-ovalo.png'); bl = s_ > .5; bl[:, 1250:] = False; n, lab, st, _ = cv2.connectedComponentsWithStats(bl.astype(np.uint8)); b_ = max(range(1, n), key=lambda i: st[i, 2] * st[i, 3]); x, y, w, h = st[b_][:4]; q = s_[y:y + h, x:x + w]
# El dibujo conserva su proporcion (el manual prohibe deformarlo). La pieza de hule es mas alta: en la foto lo que sobra es un filo blanco.
ow = 1272; oh = round(ow * h / w); q = cv2.resize(q, (ow, oh), interpolation=cv2.INTER_CUBIC); yy, xx = np.mgrid[0:oh, 0:ow]; q[((xx + .5) / ow * 2 - 1) ** 2 + ((yy + .5) / oh * 2 - 1) ** 2 > .955] = 1
lx, ly = (1290 - ow) // 2, (621 - oh) // 2; q = cv2.copyMakeBorder(q, ly, 621 - oh - ly, lx, 1290 - ow - lx, cv2.BORDER_CONSTANT, value=1)
yy, xx = np.mgrid[0:621, 0:1290]; q = nitido(q, 2); alt_ = G(q, 2.2); Image.fromarray(np.dstack([u8(.95 * q + .012), u8(alt_), u8(q * 0)])).save(OUT + 'ovalo.webp', quality=93, method=6)
# El mismo ovalo como logo plano. La elipse termina un pixel antes del borde para que la orilla no se embarre al repetir el ultimo pixel.
ovalo = np.clip((1 - np.hypot((xx + .5 - 645) / 644, (yy + .5 - 310.5) / 309.5)) * 310, 0, 1); guarda('logo-ovalo.webp', .95 * q + .012, ovalo)

# ---------- relieve: distancia al borde y altura interior ----------
MED = dict(caballero=(4.48, 4.64), ovalo=(4.3, 2.07), arco=(2.8, 1.44), espada=(1.12, 4.96))     # ancho y alto en unidades: 'medida' en molde.json
def relieve(id, forma, alto, lado=700, alcance=.25):
    """R: distancia con signo al borde del logo (.5 = borde, 1 = 'alcance' unidades adentro, 0 = afuera). G: altura interior."""
    m = MED[id]; f = 2; u = forma.shape[1] / m[0]; p = int(alcance * u) + 4; a = cv2.resize(np.pad(forma, p).astype(np.float32), None, fx=f, fy=f, interpolation=cv2.INTER_CUBIC) > .5
    d = np.where(a, distance_transform_edt(a) - .5, .5 - distance_transform_edt(~a))[p * f:-p * f, p * f:-p * f] / (u * f); t = tuple(round(x * lado / max(m)) for x in m); chico = lambda q: cv2.resize(q.astype(np.float32), t, interpolation=cv2.INTER_AREA)
    # Sin perdida: con perdida la rampa sale a cuadros y la altura se filtra a la distancia. La altura va en 32 tonos para que pese menos.
    Image.fromarray(np.dstack([u8(chico(np.clip(.5 + .5 * d / alcance, 0, 1))), u8(np.round(chico(G(alto.astype(np.float32), .012 * u)) * 31) / 31), np.zeros(t[::-1], np.uint8)])).save(OUT + f'logo-{id}-relieve.webp', lossless=True, quality=100, method=6)
relieve('caballero', caballero, 1 - tinta); relieve('ovalo', ovalo, q); relieve('arco', arco, np.ones_like(arco)); relieve('espada', espada, np.ones_like(espada))

# ---------- puntadas: bordado simulado hilo por hilo ----------
HILO, SEP, LARGO = .037, .031, .30      # ancho del hilo, separacion entre hilos y largo de puntada, en unidades
class Bordado:
    """Bordadora: traza cada puntada como un hilo con volumen y saca del resultado la normal y la altura."""
    def __init__(s, id, forma, lado=1100, fino=3):
        m = MED[id]; s.id = id; s.u0 = lado / max(m); s.tam = tuple(round(x * s.u0) for x in m); s.fino = fino; s.u = s.u0 * fino; s.forma = s.grande(forma) > .5
        s.Z = np.full(s.forma.shape, -1., np.float32); s.B = np.zeros_like(s.Z); s.rng = np.random.default_rng(4); s.n = 0
    def grande(s, m): return cv2.resize(m.astype(np.float32), (s.tam[0] * s.fino, s.tam[1] * s.fino), interpolation=cv2.INTER_CUBIC)
    def puntada(s, a, b, base, comba, hunde):
        """Un hilo recto de a a b (px): lomo redondo y torcido, extremos que se hunden en la aguja y comba al centro."""
        d = b - a; L = np.hypot(*d); r = HILO * s.u / 2 * s.rng.uniform(.92, 1.08)
        if L < 1: return
        e = d / L; x0, y0 = np.maximum(np.floor(np.minimum(a, b) - r - 1).astype(int), 0); x1, y1 = np.minimum(np.ceil(np.maximum(a, b) + r + 2).astype(int), s.Z.shape[::-1])
        if x1 <= x0 or y1 <= y0: return
        X, Y = np.meshgrid(np.arange(x0, x1) - a[0], np.arange(y0, y1) - a[1]); t = X * e[0] + Y * e[1]; x = (Y * e[0] - X * e[1]) / r; o = np.maximum(np.maximum(-t, t - L), 0) / r; k = x * x + o * o < 1; t, x, o = t[k], x[k], o[k]
        lomo = np.sqrt(1 - x * x - o * o); f = np.clip(np.minimum(t, L - t) / (1.3 * r), 0, 1); f = 1 - hunde * (1 - f * f * (3 - 2 * f)); T = np.clip(t / L, 0, 1); torcido = np.sin((t / (.052 * s.u) + x * .55) * 2 * np.pi + s.rng.uniform(0, 6.28)) * .04 * np.sqrt(1 - x * x)
        z = base + comba * (4 * T * (1 - T)) ** .8 + .017 * s.rng.uniform(.9, 1.1) * (lomo + torcido) * f + s.rng.uniform(-.0015, .0015)
        yy, xx = np.where(k); yy += y0; xx += x0; g = z > s.Z[yy, xx]; s.Z[yy[g], xx[g]] = z[g]; s.B[yy[g], xx[g]] = (lomo * f)[g]; s.n += 1
    def tramo(s, a, b, base, comba, corr, hunde=.65):
        """De orilla a orilla; si es largo se reparte en puntadas."""
        L = np.hypot(*(b - a)); l = LARGO * s.u
        if L < 1.5 * l: return s.puntada(a, b, base, comba, hunde)
        c = np.arange(corr * l - l, L, l); c = c[(c > .3 * l) & (c < L - .3 * l)]; c = np.r_[0, c + s.rng.normal(size=len(c)) * .02 * l, L]
        for p, q in zip(c[:-1], c[1:]): s.puntada(a + (b - a) * p / L, a + (b - a) * q / L, base, min(comba, .004), min(hunde, .4))
    def relleno(s, m, ang, base=0.):
        """Tatami: hileras paralelas con las agujas corridas de una hilera a otra."""
        M = np.pad(s.grande(m) > .5, 2); ys, xs = np.where(M); th = np.radians(ang); e = np.array([np.cos(th), -np.sin(th)]); n = np.array([-e[1], e[0]]); q = np.stack([xs, ys], 1); on, ot = q @ n, q @ e; t = np.arange(ot.min() - 2, ot.max() + 3, .5); lim = np.array(M.shape[::-1]) - 1
        for k, o in enumerate(np.arange(on.min() + SEP * s.u * .4, on.max(), SEP * s.u)):
            p = n * (o + s.rng.normal() * .05 * SEP * s.u); i = np.clip(np.round(p + e * t[:, None]).astype(int), 0, lim); c = np.flatnonzero(np.diff(M[i[:, 1], i[:, 0]].astype(int), prepend=0, append=0))
            for a, b in zip(t[c[::2]], t[np.minimum(c[1::2], len(t)) - 1]):
                if b - a > .02 * s.u: s.tramo(p + e * a - 2, p + e * b - 2, base, .003, (k * .382 - a / (LARGO * s.u)) % 1, .38)
    def satin(s, m, base=.01):
        """Satinado: los hilos cruzan el trazo de orilla a orilla y giran con el."""
        n, lab, st, _ = cv2.connectedComponentsWithStats((cv2.resize(m.astype(np.float32), s.tam, interpolation=cv2.INTER_AREA) > .5).astype(np.uint8), connectivity=4)
        for i in range(1, n):
            x, y, w, h, area = st[i]
            if area > (.03 * s.u0) ** 2: s.columna(np.pad(lab[y:y + h, x:x + w] == i, 3), np.array([x - 3, y - 3]), base)
    def columna(s, M, org, base, suave=.07, maximo=.55):
        # Hacia donde cruza el hilo: direccion al borde mas cercano, promediada con angulo doble para que los dos lados del trazo coincidan.
        D = cv2.distanceTransform(M.astype(np.uint8), cv2.DIST_L2, 5); d = G(D, 1.2); gx, gy = cv2.Sobel(d, cv2.CV_32F, 1, 0), cv2.Sobel(d, cv2.CV_32F, 0, 1); a = 2 * np.arctan2(gy, gx); g = np.hypot(gx, gy) * M; cs, sn = [G(g * f(a), suave * s.u0) for f in (np.cos, np.sin)]; firme = np.hypot(cs, sn) / (G(g, suave * s.u0) + 1e-6); th = .5 * np.arctan2(sn, cs)
        sep = SEP * s.u0; hecho = (~M).astype(np.uint8); lim = np.array(M.shape[::-1]) - 1; ent = lambda p: tuple(int(v) for v in np.round(p)); r = np.arange(0, maximo * s.u0, .5)
        def cose(p, K, tapa):
            j, i = ent(p[::-1]); e = np.array([np.cos(th[j, i]), np.sin(th[j, i])]); l = []
            for sg in (-1, 1): q = np.round(p + sg * r[:, None] * e).astype(int); f = ((q < 0) | (q > lim)).any(1); q = np.clip(q, 0, lim); f |= ~K[q[:, 1], q[:, 0]]; l.append(r[np.argmax(f)] if f.any() else r[-1])
            linea = lambda: np.clip(np.round(np.linspace(p - e * l[0], p + e * l[1], max(3, int(sum(l))))).astype(int), 0, lim); q = linea(); tope = 1.2 * D[q[:, 1], q[:, 0]].max()
            if sum(l) > 2 * tope: l = [min(l[0], max(tope, 2 * tope - l[1])), min(l[1], max(tope, 2 * tope - l[0]))]; q = linea()     # en los cruces el hilo no se mete por el otro trazo
            if sum(l) < .022 * s.u0 or (not tapa and hecho[q[:, 1], q[:, 0]].mean() > .3): return None
            A, B = p - e * l[0], p + e * l[1]; cv2.line(hecho, ent(A), ent(B), 1, max(1, round(sep * .72))); z = [(.006 + abs(s.rng.normal()) * .004) * s.u0 for _ in 'ab']
            s.tramo((A - e * z[0] + org + .5) * s.fino, (B + e * z[1] + org + .5) * s.fino, base - .007 * tapa, min(.16 * sum(l) / s.u0, .030), s.rng.uniform()); return (A + B) / 2, np.array([-e[1], e[0]]) * sep
        eje = np.argwhere((D >= cv2.dilate(D, np.ones((5, 5))) - .3) & M); cola = [eje[np.argmax((firme * np.minimum(D, .1 * s.u0))[eje[:, 0], eje[:, 1]])][::-1].astype(float)]
        for vuelta in range(400):       # primero las columnas, hilo junto a hilo; luego, por debajo, lo que quedo sin cubrir en esquinas y cruces
            while cola:
                p = cola.pop(0); i, j = ent(p)
                if not (0 <= i <= lim[0] and 0 <= j <= lim[1]) or hecho[j, i]: continue
                x = cose(p, M if vuelta == 0 else M & (cv2.dilate(1 - hecho, np.ones((5, 5), np.uint8)) > 0), vuelta > 0)
                if x is None: hecho[j, i] = 1
                else: cola += [x[0] + x[1], x[0] - x[1]]
            f = cv2.distanceTransform(1 - hecho, cv2.DIST_L2, 5); j, i = np.unravel_index(np.argmax(f), f.shape)
            if f[j, i] < .3 * sep: break
            cola = [np.array([i, j], float)]
    def guarda(s):
        """RG: normal (x derecha, y arriba, .5 = plano). B: altura del hilo, 0 en los huecos. Fuera del logo, plano."""
        Z = G(np.where(s.Z < -.5, -.006, s.Z), .8); gx, gy = cv2.Sobel(Z, cv2.CV_32F, 1, 0, scale=s.u / 8), -cv2.Sobel(Z, cv2.CV_32F, 0, 1, scale=s.u / 8); m = s.forma.astype(np.float32); k = m / np.sqrt(1 + gx * gx + gy * gy); hondo = np.clip((G(Z, .03 * s.u) - Z) / .02, 0, 1)
        r, g, b = [cv2.resize(q.astype(np.float32), s.tam, interpolation=cv2.INTER_AREA) for q in (gx * k, gy * k, s.B * (1 - .5 * hondo) * m)]
        # Sin perdida y con menos tonos: la compresion normal guarda el color a media resolucion y borra los hilos.
        pocos = lambda q, c, p: np.clip(np.round((q * 255 - c) / p) * p + c, 0, 255).astype(np.uint8); Image.fromarray(np.dstack([pocos(.5 - .5 * r, 128, 16), pocos(.5 - .5 * g, 128, 16), pocos(b, 0, 25.5)])).save(OUT + f'logo-{s.id}-puntadas.webp', lossless=True, quality=100, method=6); print('puntadas', s.id, s.n)
crece = lambda m, u: cv2.dilate(m.astype(np.uint8), cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * int(u) + 1,) * 2)) > 0
def abre(m, u): k = int(u); return cv2.morphologyEx(np.pad(m.astype(np.uint8), k), cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * k + 1,) * 2))[k:-k, k:-k] > 0
def motas(m, area): n, lab, st, _ = cv2.connectedComponentsWithStats(m.astype(np.uint8)); return np.isin(lab, [i for i in range(1, n) if st[i, 4] < area])
def anchas(m, u, lim=.45): g = crece(abre(m, lim * u / 2), .09 * u) & m; return g | motas(m & ~g, (.12 * u) ** 2)      # partes mas gruesas que lim, con sus esquinas
# Caballero (300 px por unidad): lo negro es el fondo; lo blanco va encima, satinado o de relleno segun su grueso. El filo blanco es mas delgado que un hilo y se queda con el fondo.
f = caballero > .5; cz = a_cruz > .5; bl = abre(f & (tinta < .5) & ~cz, .018 * 300); bl &= ~motas(bl, 225); w = anchas(bl, 300)
b = Bordado('caballero', caballero); b.relleno(crece(f & ~bl & ~cz, 6) & f, 12); b.relleno(w, 65, .012); b.satin(bl & ~w, .014); b.relleno(cz, 90, .012); b.guarda()
# Ovalo: campo blanco de relleno, orilla blanca y dibujo negro satinados.
f = ovalo > .5; ng = f & (q < .5); n, lab, st, _ = cv2.connectedComponentsWithStats((f & ~ng).astype(np.uint8)); orilla = lab == 1 + np.argmax(st[1:, 2]); b = Bordado('ovalo', ovalo); b.relleno(f & ~(orilla & ~crece(ng, 6)), 0); b.satin(orilla, .012); b.satin(ng, .016); b.guarda()
# Arco (400 px por unidad): marco satinado y relleno entre las letras. Espada: todo satinado.
f = arco > .5; cs, _ = cv2.findContours(f.astype(np.uint8), cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE); lleno = cv2.drawContours(np.zeros(f.shape, np.uint8), cs, -1, 1, -1); w = abre(f & (cv2.distanceTransform(np.pad(lleno, 1), cv2.DIST_L2, 5)[1:-1, 1:-1] > 34), 14); w &= ~motas(w, 1296)
b = Bordado('arco', arco); b.relleno(crece(w, 6) & f, 25); b.satin(f & ~w, .010); b.guarda(); b = Bordado('espada', espada); b.satin(espada > .5, .004); b.guarda()
