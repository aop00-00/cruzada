"""Forma de la careta: medidas en pixeles de las 4 referencias -> superficie exterior, contornos y costuras.
1 unidad ~ 2 cm. y arriba con la base en 0, z al frente, x a la derecha de quien la ve. Simetrica en x.
Los contornos viven en el plano (u, y): u = largo sobre la planta desde el centro de atras (0) hasta el centro del frente (UF)."""
import numpy as np, cv2
from scipy.interpolate import PchipInterpolator
from scipy.ndimage import gaussian_filter1d, map_coordinates
from comun import curva, remuestrea, desplaza, largo

# ---------- camaras de las referencias: centro (px), px por unidad en el eje, distancia, altura del ojo ----------
CAM = {'frente': (627.8, 545.5, 76.3, 36.6, 6.48, 0.), 'atras': (624.5, 634., 72.4, 50., 5.95, 180.), 'lado-derecho': (631.5, 598., 71.9, 170., 6.13, -90.), 'lado-izquierdo': (619.5, 597., 71.9, 170., 6.13, 90.)}
def base_cam(v): a = np.radians(CAM[v][5]); return np.array([np.cos(a), 0, -np.sin(a)]), np.array([np.sin(a), 0, np.cos(a)])     # derecha de la imagen, hacia la camara
def proyecta(v, p):
    cx, cy, S, D, yc, _ = CAM[v]; r, d = base_cam(v); p = np.asarray(p, float); k = S * D / (D - p @ d); return np.stack([cx + (p @ r) * k, cy - (p[..., 1] - yc) * k], -1)
def rayo(v, q):
    cx, cy, S, D, yc, _ = CAM[v]; r, d = base_cam(v); q = np.asarray(q, float); o = d * D + np.array([0, yc, 0]); t = ((q[:, :1] - cx) / (S * D)) * r + ((cy - q[:, 1:]) / (S * D)) * np.array([0, 1., 0]) - d; return o, t

# ---------- perfiles (unidades) ----------
ALTO = 13.2; Y_ = np.linspace(-.6, ALTO, 1381)
def perfil(p, s=4): p = np.array(sorted(p)); return gaussian_filter1d(PchipInterpolator(p[:, 0], p[:, 1], extrapolate=False)(np.clip(Y_, p[0, 0], p[-1, 0])), s, mode='nearest')
# medio ancho: silueta de frente
ANCHO = perfil([(-.6, 4.75), (0, 5.05), (.2, 5.22), (.44, 5.42), (.63, 5.62), (1.02, 5.93), (1.4, 6.13), (1.79, 6.27), (2.17, 6.38), (2.94, 6.55), (3.7, 6.67), (4.47, 6.75), (5.24, 6.80), (6., 6.82), (6.8, 6.81), (7.9, 6.75), (8.7, 6.68), (9.5, 6.60), (10.2, 6.50), (11., 6.35), (11.4, 6.22), (11.77, 6.02), (12.1, 5.80), (12.6, 5.45), (13.2, 5.0)])
# por atras el panel de la oreja abre mas arriba: se ve detras del frente
ANCHO_A = perfil([(-.6, 5.2), (0, 5.45), (.2, 5.58), (.44, 5.72), (.63, 5.84), (1.02, 6.04), (1.4, 6.18), (1.79, 6.28), (2.17, 6.38), (2.94, 6.55), (3.7, 6.67), (4.47, 6.75), (5.24, 6.80), (6., 6.82), (6.8, 6.81), (7.9, 6.77), (8.7, 6.72), (9.5, 6.66), (10.2, 6.72), (11., 6.72), (11.4, 6.66), (11.77, 6.55), (12.1, 6.40), (12.6, 6.0), (13.2, 5.6)])
# fondo hacia el frente: silueta de lado (frente arriba, barra de la cara abajo; en la ventana se continua)
FRENTE = perfil([(-.6, 4.9), (0, 5.12), (.45, 5.36), (.75, 5.50), (.95, 5.66), (1.27, 5.90), (1.7, 6.12), (2.24, 6.25), (2.72, 6.31), (3.2, 6.31), (4., 6.20), (5.5, 6.02), (7., 6.04), (7.7, 6.08), (8.3, 6.12), (9.2, 6.12), (10., 5.97), (10.5, 5.82), (10.98, 5.58), (11.34, 5.22), (11.67, 4.97), (12.1, 4.72), (13.2, 4.2)])
ATRAS = perfil([(-.6, 5.6), (0, 5.75), (1.5, 6.0), (4., 6.2), (11., 6.2), (11.8, 6.12), (13.2, 6.0)])
PF = perfil([(-.6, 2.15), (1, 2.12), (3, 2.05), (7, 2.0), (13.2, 2.05)]); PB = perfil([(-.6, 1.7), (.5, 1.62), (2.5, 1.4), (5, 1.28), (10, 1.28), (13.2, 1.32)])
def en(q, y): return np.interp(y, Y_, q)

# ---------- superficie exterior lisa: radio R(angulo, y) ----------
TH = np.linspace(0, np.pi, 1441)      # 0 = frente, pi = atras
def radio(th, y):
    c, s = np.cos(th), np.abs(np.sin(th)); f = c >= 0; k = np.clip((th - 1.05) / .75, 0, 1); k = k * k * (3 - 2 * k); W = en(ANCHO, y) * (1 - k) + en(ANCHO_A, y) * k; D = np.where(f, en(FRENTE, y), en(ATRAS, y)); p = np.where(f, en(PF, y), en(PB, y)); return ((s / W) ** p + (np.abs(c) / D) ** p + 1e-12) ** (-1 / p)
_r = radio(TH, np.full(TH.shape, 6.)); _p = np.stack([_r * np.sin(TH), _r * np.cos(TH)], 1); _l = largo(_p); UF = _l[-1]; _U = UF - _l      # u por angulo
def u_de_th(th): return np.interp(th, TH, _U)
def th_de_u(u): return np.interp(u, _U[::-1], TH[::-1])
EY = 60; NY = int(ALTO * EY) + 1; _yy = np.arange(NY) / EY; _TT, _YY = np.meshgrid(TH, _yy, indexing='ij'); RT = radio(_TT, _YY); RT = np.apply_along_axis(lambda a: gaussian_filter1d(a, 14, mode='mirror'), 0, RT)
# el panel de la oreja va mas adentro que el pomulo: asi la dona no pasa del ancho de la careta
_uu, _k = u_de_th(TH)[:, None], lambda t: np.clip(t, 0, 1) ** 2 * (3 - 2 * np.clip(t, 0, 1)); UL = 10.05
RT = RT - .52 * _k((UL - _uu) / 1.0) * (.25 + .75 * _k((_uu - 4.2) / 4.5)) * _k((_uu - 2.2) / 2.) * _k((_yy[None] - .9) / 2.2) * _k((10.7 - _yy[None]) / 2.6)
_dt = np.gradient(RT, TH, axis=0) / RT; _dy = np.gradient(RT, 1 / EY, axis=1); CT = 1 / np.sqrt(1 + _dt ** 2 + _dy ** 2)
def _t(q, th, y): return map_coordinates(q, [np.asarray(th) / np.pi * (len(TH) - 1), np.asarray(y) * EY], order=1, mode='nearest')
def d_ext(x, y, z):
    """Distancia (primer orden) a la superficie exterior lisa y angulo de cada punto."""
    x = np.abs(x); th = np.arctan2(x, z); return (np.hypot(x, z) - _t(RT, th, y)) * _t(CT, th, y), th
def sup(u, y, h=0., lado=1):
    """Punto a la altura h sobre la superficie lisa en (u, y), y su normal. lado = signo de x; u < 0 pasa al otro lado."""
    u, y = np.broadcast_arrays(np.asarray(u, float), np.asarray(y, float)); th = th_de_u(np.abs(u)); r = _t(RT, th, y); g = _t(_dt, th, y); k = _t(_dy, th, y); sg = lado * np.where(u < 0, -1, 1); c, s = np.cos(th), np.sin(th)
    n = np.stack([s - g * c, -k, c + g * s], -1); n /= np.linalg.norm(n, axis=-1, keepdims=True); p = np.stack([r * s, y, r * c], -1) + n * np.asarray(h)[..., None]; e = np.stack([sg, np.ones_like(sg), np.ones_like(sg)], -1); return p * e, n * e
def fondo(u, y, h, lado=1):
    """Punto con el mismo angulo y altura, hundido h (negativo = hacia adentro) segun d_ext."""
    u, y, h = np.broadcast_arrays(np.asarray(u, float), np.asarray(y, float), np.asarray(h, float)); th = th_de_u(np.abs(u)); r = _t(RT, th, y) + h / _t(CT, th, y); return np.stack([lado * np.where(u < 0, -1, 1) * r * np.sin(th), y, r * np.cos(th)], -1)
def u_de_z(z, y):
    """u del punto de la superficie que esta a la profundidad z."""
    z, y = np.broadcast_arrays(np.asarray(z, float), np.asarray(y, float)); return np.array([np.interp(-b, -(radio(TH, np.full(TH.shape, a)) * np.cos(TH)), _U) for a, b in zip(y.ravel(), z.ravel())]).reshape(y.shape)
def u_de_x(x, y): x, y = np.broadcast_arrays(np.asarray(x, float), np.asarray(y, float)); q = TH > np.pi / 2; return np.array([np.interp(b, (radio(TH[q], np.full(q.sum(), a)) * np.sin(TH[q]))[::-1], _U[q][::-1]) for a, b in zip(y.ravel(), x.ravel())]).reshape(y.shape)
def toca(v, q, h=0.):
    """Pixel de una referencia -> (u, y) donde su rayo toca la superficie a la altura h (primer cruce desde la camara)."""
    o, t = rayo(v, q); s = np.linspace(CAM[v][3] - 9, CAM[v][3] + 7, 1600); d = np.stack([d_ext(*(o + t * a).T)[0] for a in s]) - h; i = np.argmax(d < 0, 0); n = np.arange(len(t)); a, b = s[i - 1], s[i]; da, db = d[i - 1, n], d[i, n]
    p = o + t * (a + (b - a) * da / (da - db + 1e-12))[:, None]; return np.stack([u_de_th(np.arctan2(np.abs(p[:, 0]), p[:, 2])), p[:, 1]], 1)

# ---------- contornos en (u, y) ----------
Zd = lambda px: (px - 637.) / 72.4; Yd = lambda py: (1048. - py) / 72.4      # lado derecho, casi sin perspectiva
def de_lado(p): p = np.asarray(p, float); y = Yd(p[:, 1]); return np.stack([u_de_z(Zd(p[:, 0]), y), y], 1)
RV = .20       # radio de los vivos
UE = .42       # del centro de atras al eje del vivo de la abertura
# centro del vivo: arriba de atras hacia el frente, y abajo del corte diagonal hacia el frente
_arr = de_lado([(204, 250), (224, 229), (262, 214), (310, 204), (380, 194), (470, 182), (560, 175), (637, 171), (700, 170), (800, 175), (880, 183), (940, 192)]); ARRIBA = np.r_[_arr, [[UF - 1.3, 11.69], [UF, 11.66]]]
_aba = de_lado([(218, 752), (260, 805), (330, 902), (383, 975), (406, 1001), (430, 1018), (462, 1026), (520, 1031), (637, 1036), (800, 1036), (900, 1032)]); ABAJO = np.r_[_aba, [[UF - 1.5, .33], [UF, .35]]]
BORDE = np.r_[curva(ABAJO[::-1], 500), curva([[_aba[0, 0], _aba[0, 1]], [UE + .10, 4.62], [UE, 4.95]], 40)[1:], np.stack([np.full(60, UE), np.linspace(5., 10.5, 60)], 1), curva([[UE, 10.6], _arr[0], _arr[1]], 60), curva(ARRIBA[1:], 500)[1:]]
BORDE = remuestrea(BORDE, .03); _k = np.arange(len(BORDE)); BORDE[1:-1] = gaussian_filter1d(BORDE, 4, axis=0, mode='nearest')[1:-1]
# ventana de los ojos: costura entre la piel y el borde rojo, de frente
_v = [(629, 846), (560, 844), (500, 838), (440, 826), (375, 801), (318, 766), (270, 714), (243, 660), (232, 602), (236, 556), (256, 514), (290, 491), (340, 486), (420, 488), (520, 490), (629, 491)]
_s = lambda t: np.clip(t, 0, 1) ** 2 * (3 - 2 * np.clip(t, 0, 1))
def rollo_ojos(u, y):
    """Rollo rojo de la ventana segun el lugar: hondura de su costura con la piel, medio fondo, medio grueso y cuanto asoma sobre la orilla de la piel.
    Ancho a los lados, un filo abajo al centro, y bajo la frente apenas se ve desde abajo y de lado."""
    u, y = np.asarray(u, float), np.asarray(y, float); l, l2 = 1 - _s((u - 12.6) / 4.2), 1 - _s((u - 12.9) / 4.8); t = _s((y - 6.3) / .5) * _s((u - 13.5) / 1.7); m = lambda a, b, c, l=l: (a + (c - a) * l) * (1 - t) + b * t
    return m(.95, .86, 1.08), m(.17, .17, .36), m(.17, .17, .27), m(.0, -.05, .27, l2)
_hv = np.array([.95, .95, .95, .97, 1., 1.04, 1.07, 1.08, 1.08, 1.05, .98, .92, .88, .86, .86, .86])      # la hondura de cada punto medido
VENT = toca('frente', _v, -_hv); VENT[:, 1] += .22 * np.clip((5.2 - VENT[:, 1]) / 1.2, 0, 1); VENT = curva(VENT, 700)      # el labio de abajo, entre lo que dicen la foto de frente y la de lado
VENT[0, 0] = VENT[-1, 0] = UF
# costuras
C_LADO = curva(de_lado([(702, 168), (676, 196), (654, 232), (645, 270), (642, 330), (644, 400), (650, 470), (654, 560), (650, 650), (637, 750), (627, 850), (626, 940), (631, 1050)]), 500)     # pomulo con panel de la oreja
# frente con pomulo: arriba manda la foto de lado y abajo la de frente, donde baja en diagonal hacia la esquina de la ventana
C_FRENTE = curva(np.r_[de_lado([(748, 160), (775, 190), (810, 238), (843, 300)]), toca('frente', [(171, 340), (187, 393), (206, 440), (228, 482)], -.08), VENT[[np.argmin(np.linalg.norm(VENT - toca('frente', [(258, 511)], -.97), axis=1))]]], 400)
C_TIRA = curva(de_lado([(262, 180), (260, 240), (256, 330), (252, 450), (250, 600), (249, 830)]), 200)     # tira de la agujeta
C_CORTA = curva(de_lado([(334, 740), (343, 790), (348, 830), (351, 900), (352, 960)]), 80)     # costura corta bajo la oreja
OVALO = dict(y=9.30, ax=2.311, bx=1.1126)      # ovalo del frente: altura del centro y semiejes. El blanco mide .365 del ancho de la careta, como en la foto de frente
# oreja en el marco de la foto de lado: dona (contorno de fuera) y hoyo de almendra
DONA = (de_lado([(483, 581)])[0] - [.16, 0], 2.78, 3.93)      # centro (u, y) y semiejes en u y en y
CINTA_Y = 6.58     # centro de la cinta: entre lo que dicen la foto de lado y la de atras
HOYO_PX = [(484, 394), (507, 402), (525, 436), (537, 490), (543, 545), (541, 600), (533, 660), (515, 722), (496, 772), (485, 796), (470, 768), (455, 718), (444, 655), (438, 600), (436, 545), (438, 490), (445, 440), (461, 404)]
