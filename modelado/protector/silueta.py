"""Superficie del protector, calcada de las referencias (referencia/v3). Unidades: 1 = 2 cm; y arriba, z al frente, x a la derecha de quien lo ve.
La piel es una familia de secciones: horizontales en la faja y abanicadas en la copa, que se mete por abajo y hacia atras (perfil en J).
Cada punto es (t, h): t = largo de la linea del centro desde el borde de arriba; h = largo alrededor desde el centro, con el signo de x."""
import numpy as np
from scipy.interpolate import PchipInterpolator, splprep, splev
from scipy.ndimage import distance_transform_edt, map_coordinates, gaussian_filter1d
import cv2

VENTANA, LADOS = (-7.4, 7.4, -.4, 14.8), (-6.3, 6.3, -.4, 14.8)      # lo que cubren los mapas de piel: (x0, x1, y0, y1) y (z0, z1, y0, y1)
# ---------- pixeles medidos ----------
SL, SR, SF = 88.9, 91.2, 86.9          # px por unidad: lado izquierdo, lado derecho y frente (cada foto a su escala: 14.5 de alto)
izq = lambda px, py: ((558 - px) / SL, (1321 - py) / SL)       # lado izquierdo -> (z, y)
fr = lambda px, py: ((px - 616) / SF, (1270 - py) / SF)        # frente -> (x, y)

# Linea del centro (perfil del frente, con todo su bulto), de arriba hacia la punta: (z, y). En la foto del lado derecho la copa va mas llena por abajo: queda en el promedio de las dos.
lleno = lambda p: (p[0] + float(np.interp(p[1], [-.1, .1, .6, 1.2, 1.8, 3, 5, 7.5, 11], [.17, .28, .27, .23, .20, .135, .08, .045, 0])), p[1])
CENTRO = np.array([(5.70, 14.6), *[lleno(izq(*p)) for p in [(50, 110), (48, 180), (47, 270), (49, 330), (51, 390), (54, 450), (60, 510), (67, 570), (76, 630), (86, 690), (97, 750), (110, 810), (126, 870), (144, 930), (164, 990), (188, 1050), (218, 1110), (253, 1170), (302, 1230), (339, 1260), (392, 1290), (450, 1312), (520, 1321)]], (-.20, .045), (-.70, .25), (-1.10, .52), (-1.44, .85), (-1.68, 1.09), (-2.02, 1.20), (-2.50, 1.24), (-3.0, 1.25)])      # sube redonda hasta donde se juntan los ribetes; de ahi en adelante es una lengua plana
def _curva(p, n, s=0): tck, _ = splprep(np.asarray(p, float).T, s=s, k=3); return np.stack(splev(np.linspace(0, 1, n), tck), 1)
_c = _curva(CENTRO, 4000, .004); _l = np.r_[0, np.cumsum(np.linalg.norm(np.diff(_c, axis=0), axis=1))]; TMAX = _l[-1]
centro = lambda t: np.stack([np.interp(t, _l, _c[:, 0]), np.interp(t, _l, _c[:, 1])], -1)
def tde(p): return _l[np.argmin(np.hypot(_c[:, 0] - p[0], _c[:, 1] - p[1]))]
T_BASE = tde((.5, 0))      # el punto mas bajo

# Abertura de la pierna, visto de lado (z, y), de atras hacia la punta. Las fotos no coinciden (de frente sube 0.8 mas que de lado): arriba de la
# lengueta sube 0.35, a medio camino, y asi de frente se ve el corte en diagonal y la lengueta empieza justo debajo.
PIERNA = [(-5.60, 7.26), (-4.6, 7.33), (-3.6, 7.42), (-2.6, 7.62), (-1.8, 7.79), (-.92, 7.90), (-.1, 7.87), (.55, 7.72), (1.15, 7.48), (1.70, 7.10), (2.12, 6.68), (2.33, 6.34), (2.37, 6.05), (2.29, 5.70),
          (2.15, 5.38), (1.98, 5.05), (1.61, 4.42), (1.09, 3.74), (.49, 3.07), (-.19, 2.41), (-.68, 2.04), (-1.16, 1.75), (-1.70, 1.49), (-2.15, 1.36), (-2.62, 1.31), (-3.05, 1.30)]
ESCORZO = .35      # las fotos de lado se tomaron unos 8 grados giradas: la orilla cercana sale mas atras de lo que esta
adelante = lambda z: z + ESCORZO * np.clip((np.asarray(z) + 2.4) / 2.4, 0, 1)
PIERNA = [(float(adelante(z)), y) for z, y in PIERNA]; pierna = _curva(PIERNA, 1500, .003)
# Medio ancho del borde de la pierna segun su altura (foto de frente)
_x = np.array([(.9, 1.86), (1.04, 1.96), (1.38, 2.16), (1.73, 2.34), (2.07, 2.49), (2.42, 2.64), (2.76, 2.77), (3.1, 2.88), (3.45, 3.0), (3.8, 3.12), (4.14, 3.26), (4.49, 3.4), (4.83, 3.54), (5.18, 3.71), (5.52, 3.88), (5.87, 4.09), (6.21, 4.35), (6.56, 4.65), (6.9, 5.0), (7.25, 5.36), (7.6, 5.75)])
ancho = PchipInterpolator(*_x.T)

# Pareja de cada punto del centro con el borde de la pierna: hacia donde corre la seccion y que tan honda es
_par = [((5.12, 6.10), (2.37, 6.05)), ((4.80, 4.90), (2.02, 5.12)), ((4.55, 4.05), (1.63, 4.45)), ((4.16, 3.05), (1.02, 3.70)), ((3.62, 2.0), (.49, 3.07)), ((2.90, 1.03), (.0, 2.58)), ((1.87, .35), (-.42, 2.24)), ((.60, .0), (-.95, 1.87)), ((-.45, .13), (-1.42, 1.62)), ((-1.37, .78), (-1.85, 1.44)), ((-2.02, 1.20), (-2.20, 1.35)), ((-2.5, 1.24), (-2.62, 1.31)), ((-3.0, 1.25), (-3.05, 1.31))]
_par = [(c, (float(adelante(z)), y)) for c, (z, y) in _par]; _t = np.array([tde(c) for c, _ in _par]); _d = np.array([np.subtract(e, c) for c, e in _par]); _we = np.hypot(*_d.T); _an = np.unwrap(np.arctan2(_d[:, 1], _d[:, 0]) % (2 * np.pi)); TC = _t[0]
_an[0] = np.pi; ang = PchipInterpolator(np.r_[-1, _t[0] - .8, _t], np.r_[np.pi, np.pi, _an]); T_Y = lambda y: np.interp(-np.asarray(y, float), -_c[:2600, 1], _l[:2600])
HOND = 1.6      # la seccion llega a su mayor ancho un poco despues del borde
_xe = np.array([*ancho([q[1][1] for q in _par[:7]]), 2.20, 1.84, 1.44, 1.04, .62, .56]); HUNDE = .10

# Faja: medio ancho mayor y medio ancho atras. De la cadera (y = 9) para abajo el frente se cierra poco a poco hacia la copa, y el costado
# baja casi derecho hasta el ribete: de lado se ve un panel liso, sin escalon, y de frente la correa sale justo de abajo de la esquina.
_yb = np.array([6.15, 6.5, 6.85, 7.2, 7.5]); _ze = np.interp(_yb, pierna[600:1100, 1][::-1], pierna[600:1100, 0][::-1])
_alta = np.array([(7.85, 6.22), (8.1, 6.40), (8.35, 6.58), (8.6, 6.75), (8.80, 6.91), (9.02, 7.08), (9.25, 7.15), (9.6, 7.14), (10.2, 7.07), (11.5, 6.92), (13, 6.79), (14.7, 6.68)])
_yr = np.array([(6.0, 6.66), (7.3, 6.69), (8.0, 6.72), (8.45, 6.77), (8.9, 6.90), (9.25, 6.97), (9.6, 6.96), (12, 6.80), (14.7, 6.62)])
Z_LADO, Z_ATRAS = -.9, -4.85
def _tabla(ts, vs, suave=0):
    """Curva por los puntos, sin ondas: 'suave' es la desviacion del filtro, en unidades."""
    o = np.argsort(ts); f = PchipInterpolator(np.asarray(ts)[o], np.asarray(vs)[o], extrapolate=True)
    if not suave: return f
    u = np.linspace(0, TMAX, 2000); return PchipInterpolator(u, gaussian_filter1d(f(u), suave / u[1], mode='nearest'))
_we0 = np.interp(T_Y(_yb), _l, _c[:, 0]) - _ze
B = _tabla(np.r_[T_Y([14.7, 11.5, 10.2, 9.4, 8.6, 7.6, 6.85, 6.15]), _t[1:]], np.r_[6.6, 6.5, 6.15, 5.7, 5.2, 4.8, 4.55, 4.25, _we[1:] * HOND], .5)      # baja poco a poco: si cae de golpe se hace una onda abajo de la cintura
_ae = lambda x, w, b: (x + HUNDE * np.minimum(1, w / 2.2)) / (1 - (1 - np.minimum(w / b, 1)) ** 2) ** .5
_ta, _va = np.r_[T_Y(_alta[:, 0]), T_Y(_yb), _t[1:]], np.r_[_alta[:, 1], _ae(ancho(_yb), _we0, B(T_Y(_yb))), _ae(_xe[1:], _we[1:], B(_t[1:]))]
A, FILO = _tabla(_ta, _va, .80), _tabla(_ta, _va, .42)      # al frente la piel corre pareja; la esquina de la cadera solo se marca en el costado
_r = _tabla(np.r_[T_Y(_yr[:, 0]), TMAX], np.r_[_yr[:, 1], 6.3], .12)
P = _tabla(np.r_[T_Y([14.7, 12, 10, 7.5, 6]), _t[2], _t[4], _t[8], TMAX], [2.75, 2.6, 2.4, 2.1, 2.0, 2.0, 1.9, 1.86, 2.2], .5)      # arriba el frente es mas plano: de lado la orilla remata en escuadra
def _seccion(a, b, p, L, xr, da, w0, w1):
    """Seccion -> (x, profundidad, largo), una tabla por fila. da: lo que se abre de mas el costado. Entre las profundidades w0 y w1 pasa al ancho de atras (xr)."""
    n = 240; th = np.linspace(0, np.pi / 2, n); e = (2 / p)[:, None]; x = a[:, None] * np.sin(th) ** e; w = b[:, None] * (1 - np.cos(th) ** e); k = np.clip((x / a[:, None] - .45) / .55, 0, 1); x = x + da[:, None] * k * k * (3 - 2 * k); a = a + da
    q = np.linspace(0, 1, 90)[1:]; w2 = b[:, None] + L[:, None] * q; x2 = np.repeat(a[:, None], 89, 1); x = np.c_[x, x2]; w = np.c_[w, w2]; q = np.clip((w - w0[:, None]) / (w1 - w0)[:, None], 0, 1); x = x + (xr - a)[:, None] * q ** 3 * (q * (6 * q - 15) + 10)
    l = np.c_[np.zeros(len(a)), np.cumsum(np.hypot(np.diff(x, axis=1), np.diff(w, axis=1)), axis=1)]
    return x, w, l
def _paso(u, b, L):
    """Donde empieza y termina el paso al ancho de atras: en la faja, por profundidad (z de 1.9 a -2.1); en la copa, despues del ancho mayor."""
    k = np.clip((T_Y(6.35) - u) / (T_Y(6.35) - T_Y(7.2)), 0, 1); k = k * k * (3 - 2 * k); z = centro(u)[:, 0]; return b * (1 - k) + (z - 1.9) * k, (b + L) * (1 - k) + (z + 2.1) * k
def superficie(t, h):
    """Superficie de afuera, sin acolchado del borde: (t, h) -> puntos (n, 3)."""
    t = np.asarray(t, float); h = np.asarray(h, float); u, inv = np.unique(np.round(t, 5), return_inverse=True); inv = inv.ravel(); a, b, p, xr = A(u), B(u), P(u), _r(u); c = centro(u); L = np.maximum(c[:, 0] - b - (Z_ATRAS - .25), .6); L = np.where(u > TC, np.maximum(L, 2), L)
    x, w, l = _seccion(a, b, p, L, xr, FILO(u) - a, *_paso(u, b, L)); an = ang(u); X = np.empty(len(t)); W = np.empty(len(t)); ah = np.abs(h); o = np.argsort(inv, kind='stable'); cort = np.searchsorted(inv[o], np.arange(len(u) + 1))
    for k in range(len(u)):
        i = o[cort[k]:cort[k + 1]]; X[i] = np.interp(ah[i], l[k], x[k]); W[i] = np.interp(ah[i], l[k], w[k]) + np.maximum(ah[i] - l[k, -1], 0)
    return np.stack([np.sign(h) * X, c[inv, 1] + W * np.sin(an[inv]), c[inv, 0] + W * np.cos(an[inv])], 1)
def normal(t, h, e=.02):
    # con pasos cortos en el borde del centro la normal queda simetrica
    du = superficie(t + e, h) - superficie(t - e, h); dv = superficie(t, h + e) - superficie(t, h - e); n = np.cross(du, dv); n /= np.linalg.norm(n, axis=1, keepdims=True) + 1e-9
    return n

# ---------- region de piel vista de lado: campo de distancia (negativo adentro) ----------
E_ = 100; Z0, Y0, AN, AL = -7.0, -1.0, 14.0, 17.0; Y_ALTO = 14.24; Z_FIN = -4.62
def _campo():
    m = np.zeros((int(AL * E_), int(AN * E_)), np.uint8); q = np.r_[[(-6.9, pierna[0, 1])], pierna, [(-3.05, -.9), (6.9, -.9), (6.9, 15.9), (-6.9, 15.9)]]; cv2.fillPoly(m, [np.round(np.stack([(q[:, 0] - Z0) * E_, (q[:, 1] - Y0) * E_], 1)).astype(np.int32)], 1)
    return ((distance_transform_edt(m == 0) - distance_transform_edt(m > 0)) / E_).astype(np.float32)
_C = _campo()
def g_pierna(p): return map_coordinates(_C, [(p[:, 1] - Y0) * E_, (p[:, 2] - Z0) * E_], order=1, mode='nearest')
HMAX = 16.6; T_ALTO = float(T_Y(Y_ALTO)); T_FIN = tde((-2.56, 1.06))
_u = np.linspace(0, TMAX, 300)
def _lim():
    x, w, l = _seccion(A(_u), B(_u), P(_u), np.full(300, 2.), _r(_u), FILO(_u) - A(_u), *_paso(_u, B(_u), 2.)); return np.where(_u > TC - .6, l[:, 239] + np.interp(_u, [TC, TC + 1], [2.2, .6]), HMAX)
_hl = _lim()
def h_lim(t): return np.interp(t, _u, _hl)          # las secciones de la copa no siguen mas alla del borde de la pierna
def sobre_pierna(paso=.05):
    """Borde de la pierna en (t, h), lado +x, de atras hacia la punta."""
    from scipy.spatial import cKDTree
    q = pierna[pierna[:, 0] > Z_FIN - .001]; q = q[:len(q) // 2 + np.argmax(q[len(q) // 2:, 0] < -2.56)]; l = np.r_[0, np.cumsum(np.linalg.norm(np.diff(q, axis=0), axis=1))]; u = np.linspace(0, l[-1], int(l[-1] / paso)); q = np.stack([np.interp(u, l, q[:, k]) for k in (0, 1)], 1)
    tt, hh = [a.ravel() for a in np.meshgrid(np.arange(T_Y(9), T_FIN + .3, .05), np.arange(.3, HMAX, .05), indexing='ij')]; k = hh < h_lim(tt); tt, hh = tt[k], hh[k]; S = superficie(tt, hh); k = np.abs(g_pierna(S)) < .15; tt, hh, S = tt[k], hh[k], S[k]; tr = cKDTree(S[:, [2, 1]]); prev = None; out = []
    for zy in q:
        d, i = tr.query(zy, k=60); i = i[d < d[0] + .08]; i = i[np.argmin(tt[i] if prev is None else (tt[i] - prev[0]) ** 2 + (hh[i] - prev[1]) ** 2)]; a = np.array([tt[i], hh[i]])
        for _ in range(8):
            e = .01; p = superficie(*np.array([a, a + [e, 0], a + [0, e]]).T)[:, [2, 1]]; J = np.stack([(p[1] - p[0]) / e, (p[2] - p[0]) / e], 1); a = a + np.clip(np.linalg.lstsq(J, zy - p[0], rcond=.05)[0], -.1, .1)
        prev = a; out.append(a)
    return gaussian_filter1d(np.array(out), 1.5, axis=0, mode='nearest')
