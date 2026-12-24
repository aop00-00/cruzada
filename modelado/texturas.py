"""Texturas del guante: detalle de piel (de la referencia, sin IA), grano, trenza y logos."""
import sys, numpy as np, cv2
from PIL import Image
from scipy.ndimage import gaussian_filter
R = __file__.rsplit('/', 2)[0]; OUT = R + '/public/moldes/agujeta/3d/'; CX = {'dorso': 397.5, 'palma': 1167.5}
W = np.array(Image.open(R + '/referencia/v2/guante-blanco.jpg').convert('RGB')).astype(np.float32)
C = np.array(Image.open(R + '/referencia/v2/guante-color.jpg').convert('RGB').resize((1664, 2080), Image.LANCZOS)).astype(np.float32)
G = lambda a, s: cv2.GaussianBlur(a, (0, 0), s)
def rel(L, mask, s1, s2):
    """Contraste relativo de banda, ignorando lo enmascarado (logos, hilo, agujetas, fondo)."""
    m = mask.astype(np.float32); base = G(L * m, s2) / (G(m, s2) + 1e-3); f = np.where(mask, L, base); return (G(f, s1) - base) / (base + 12) * G(m, 2.5)
Lw = W.mean(2); Lc = C.max(2)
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
q = np.array([(1440, 440), (1480, 428), (1510, 446), (1530, 480), (1548, 520)]); cv2.polylines(malo_, [q], False, 1, 18); cv2.rectangle(malo_, (100, 1200), (700, 1256), 1, -1); malo |= malo_ > 0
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
alto = alto * w + q * np.sqrt(1 - w ** 2) * .8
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
box = (1010, 478, 1290, 622); s_ = limpia(1 - L('logo-curvatura.png')); s_[:, 1200:] = 0; rb = mide(1000, 470, 1300, 630); print('arco', rb); a = nitido(coloca(s_, caja(s_ > .5), rb, box, 4)); guarda('logo-arco.webp', np.ones_like(a), a)
box = (1282, 1168, 1394, 1664); s_ = limpia(1 - L('espada-hecho-en-mexico.png')); rb = mide(1284, 1168, 1394, 1664); print('espada', rb); a = nitido(coloca(s_, caja(s_ > .5), rb, box, 4)); guarda('logo-espada.webp', np.ones_like(a), a)
box = (176, 516, 624, 980); s_ = limpia(1 - L('logo-caballero.png')); rb = mide(150, 500, 650, 1000); print('caballero', rb); k = nitido(coloca(s_, caja(s_ > .5), rb, box, 3))
fuera = (k < .5).astype(np.uint8); n, lab, st, ce = cv2.connectedComponentsWithStats(fuera, connectivity=4); fondo_ = lab == lab[0, 0]
cruz = max((i for i in range(1, n) if i != lab[0, 0] and ce[i][1] > .72 * k.shape[0]), key=lambda i: st[i, 4]); print('cruz', st[cruz])
relleno = G((~fondo_).astype(np.float32), .8); borde = cv2.dilate((~fondo_).astype(np.uint8), cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (9, 9))).astype(np.float32)
cz = cv2.dilate((lab == cruz).astype(np.uint8), np.ones((5, 5), np.uint8)).astype(np.float32); a = np.clip(G(borde, 1.0), 0, 1); hueco = G((lab == cruz).astype(np.float32), .8); guarda('logo-caballero.webp', .93 * (1 - k) + .012, a * (1 - np.clip(hueco * 1.0, 0, 1))); guarda('logo-cruz.webp', np.ones_like(k), G(cz, .8) * (1 - k * 0) * np.clip(1 - (k - .5) * 2, 0, 1))
s_ = L('logo-ovalo.png'); bl = s_ > .5; bl[:, 1250:] = False; n, lab, st, _ = cv2.connectedComponentsWithStats(bl.astype(np.uint8)); b_ = max(range(1, n), key=lambda i: st[i, 2] * st[i, 3]); x, y, w, h = st[b_][:4]; q = s_[y:y + h, x:x + w]; q = cv2.resize(q, (1290, 621), interpolation=cv2.INTER_CUBIC)
yy, xx = np.mgrid[0:621, 0:1290]; f_ = ((xx - 645) / 645) ** 2 + ((yy - 310) / 310) ** 2 > .955; q[f_] = 1; q = nitido(q, 2); alt_ = G(q, 2.2); Image.fromarray(np.dstack([u8(.95 * q + .012), u8(alt_), u8(q * 0)])).save(OUT + 'ovalo.webp', quality=93, method=6)
