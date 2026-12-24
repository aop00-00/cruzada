"""Forma del guante derecho como funciones implicitas (negativo = adentro).

Ejes: x hacia el pulgar, y hacia arriba, z hacia quien mira la palma. 1 u = 100 px de la
referencia. Los anchos vienen MEDIDOS de las dos vistas; las profundidades (z) son inferidas
porque las referencias no tienen vista lateral. Todo lo inferido vive en PERFIL_*.
"""
import numpy as np, cv2
from scipy.interpolate import PchipInterpolator
from scipy.ndimage import gaussian_filter1d
from PIL import Image

REF = __file__.rsplit('/', 2)[0] + '/referencia/v2/'
CX = {'dorso': 397.5, 'palma': 1167.5}
Y0 = 1735.0
ALTO = 14.53


def px(v, pts):
    """Puntos en pixeles de la referencia -> unidades."""
    p = np.asarray(pts, float)
    return np.stack([(p[:, 0] - CX[v]) / 100, (Y0 - p[:, 1]) / 100], 1)


def _siluetas():
    W = np.array(Image.open(REF + 'guante-blanco.jpg').convert('RGB')).max(2)
    s = cv2.GaussianBlur(W, (0, 0), 1.2) > 26
    out = {}
    for v, (a, b) in {'dorso': (0, 845), 'palma': (845, 1664)}.items():
        ys, l, r = [], [], []
        for y in range(278, 1700):
            i = np.where(s[y, a:b])[0]
            if len(i) < 60: continue
            ys.append((Y0 - y) / 100); l.append((i.min() + a - CX[v]) / 100); r.append((i.max() + a - CX[v]) / 100)
        ys = np.array(ys[::-1]); out[v] = (ys, np.array(l[::-1]), np.array(r[::-1]))
    return out


SIL = _siluetas()
_Y = np.linspace(-0.5, 15, 3101)


def _suma_tope():
    """Curva superior y(x) promedio de ambas vistas, y su inversa por lado (evita escalones por fila)."""
    W = np.array(Image.open(REF + 'guante-blanco.jpg').convert('RGB')).max(2)
    m = cv2.GaussianBlur(W, (0, 0), 1.2) > 26
    xs = np.arange(-3.3, 3.9, .01); ys = np.zeros((2, len(xs)))
    for k, v in enumerate(('dorso', 'palma')):
        t = []
        for x in xs:
            i = np.where(m[270:700, int(round(x * 100 + CX[v]))])[0]
            t.append((Y0 - 270 - i[0]) / 100 if len(i) else 11.)
        t = np.array(t); ys[k] = t * ALTO / t.max()
    y = gaussian_filter1d(ys.mean(0), 9)
    return xs, y * ALTO / y.max()


_TX, _TY = _suma_tope()
_AP = int(np.argmax(_TY))


def _prom(k):
    """Promedio de ambas vistas. Arriba de y=13.4 se usa la inversa de la curva superior."""
    q = []
    for v in ('dorso', 'palma'):
        ys, l, r = SIL[v]
        q.append(np.interp(_Y, ys * ALTO / ys.max(), (l, r)[k]))
    m = gaussian_filter1d((q[0] + q[1]) / 2, 36)
    if k == 0: ty, tx = np.maximum.accumulate(_TY[:_AP + 1]), _TX[:_AP + 1]
    else: ty, tx = np.maximum.accumulate(_TY[_AP:][::-1]), _TX[_AP:][::-1]
    t = np.interp(_Y, ty, tx)
    w = np.clip((_Y - 12.8) / 1.4, 0, 1); w = w * w * (3 - 2 * w)
    return m * (1 - w) + t * w


SIL_L, SIL_R = _prom(0), _prom(1)


def perfil(tab, cierra=13.6):
    t = np.asarray(tab, float)
    f = PchipInterpolator(t[:, 0], t[:, 1], extrapolate=False)
    v = f(np.clip(_Y, t[0, 0], t[-1, 0]))
    g = gaussian_filter1d(v, 60)
    w = np.clip((cierra - _Y) / .6, 0, 1) * np.clip((_Y - 10.8) / .4 if t[0, 0] > 9 else 1, 0, 1)
    return v * (1 - w) + g * w


def en(t, y):
    return np.interp(y, _Y, t).astype(np.float32)


# --- anchos -----------------------------------------------------------------
_xr = np.asarray([(0, 2.66), (5.0, 2.68), (5.6, 2.70), (6.3, 2.80), (7, 2.90), (8, 3.06), (9, 3.18), (10, 3.24), (11, 3.30),
       (11.6, 3.46), (12.2, 3.66), (12.7, 3.765), (13.0, 3.765)])
_w = np.clip((_Y - 12.2) / .7, 0, 1); _w = _w * _w * (3 - 2 * _w)
CUERPO_R = perfil(_xr) * (1 - _w) + SIL_R * _w
_s = np.clip((13.9 - _Y) / .5, 0, 1)
CUERPO_R = gaussian_filter1d(CUERPO_R, 40) * _s + CUERPO_R * (1 - _s)
CUERPO_L = SIL_L

_lob = np.asarray([(745.5, 1120, 1145), (742, 1080, 1185), (735, 1055, 1220), (720, 1020, 1254), (700, 988, 1288), (660, 948, 1336),
        (600, 912, 1378), (540, 890, 1403), (480, 874, 1420), (440, 868, 1430), (400, 866, 1434), (350, 882, 1430)])
_ly = (Y0 - _lob[:, 0]) / 100
_t = np.argsort(_ly)
def _mezcla(a, b, y0, y1):
    w = np.clip((_Y - y0) / (y1 - y0), 0, 1); w = w * w * (3 - 2 * w)
    return a * (1 - w) + b * w


# De la mitad hacia arriba el bulto ES el costado del guante: no hay costura, la piel da la vuelta.
LOB_L = _mezcla(np.interp(_Y, _ly[_t], (_lob[_t, 1] - CX['palma']) / 100), SIL_L + .30, 11.4, 13.7)
LOB_R = _mezcla(np.interp(_Y, _ly[_t], (_lob[_t, 2] - CX['palma']) / 100), np.minimum(SIL_R - .25, 2.62), 13.0, 13.9)
LOB_L = np.where(_Y > 9.98, gaussian_filter1d(LOB_L, 16), LOB_L)
LOB_R = np.where(_Y > 9.98, gaussian_filter1d(LOB_R, 16), LOB_R)

_pl = [(5.2, 2.52), (6, 2.24), (7, 1.95), (8, 1.75), (9, 1.62), (10, 1.62), (10.6, 1.72), (11.2, 2.0), (12, 2.35), (12.6, 2.62), (12.9, 2.82), (13.07, 3.1)]
_pr = [(5.2, 2.60), (5.6, 2.72), (6.0, 2.86)]
PUL_L = perfil(_pl, 12.7)
_a = [float(np.interp(q, _Y, gaussian_filter1d(SIL_R, 20))) for q in (10.4, 10.8, 11.2)]     # la punta sigue la curva del costado, sin quiebre
_top = PchipInterpolator([10.4, 10.8, 11.2, 12.0, 12.4, 12.7, 12.9, 13.0, 13.07], [*_a, .45 * _a[2] + .55 * 3.80, 3.68, 3.52, 3.36, 3.24, 3.1])(np.clip(_Y, 10.4, 13.07))
_top = gaussian_filter1d(_top, 24) * np.clip((12.9 - _Y) / .4, 0, 1) + _top * (1 - np.clip((12.9 - _Y) / .4, 0, 1))
PUL_R = np.where(_Y < 6.0, np.interp(_Y, *np.array(_pr).T), _mezcla(SIL_R, _top, 10.6, 11.2))
PUL_R = gaussian_filter1d(PUL_R, 8)

# --- profundidades (inferidas) ------------------------------------------------
PERFIL_DORSO = perfil([(-.5, -1.92), (0, -1.93), (3, -1.96), (5, -1.98), (6, -2.06), (7.5, -2.34), (9, -2.68), (10.5, -2.94), (11.6, -3.0),
                       (12.5, -2.84), (13.1, -2.5), (13.6, -2.06), (14.0, -1.56), (14.25, -1.13), (14.4, -.76), (14.48, -.45), (14.53, 0.05)])
PERFIL_PALMA = perfil([(-.5, 1.92), (0, 1.93), (3, 1.92), (5, 1.88), (7, 1.74), (8.5, 1.58), (10, 1.45), (11.5, 1.42), (12.6, 1.5),
                       (13.3, 1.5), (13.9, 1.34), (14.25, 1.0), (14.4, .72), (14.48, .46), (14.53, .06)])
LOB_F = perfil([(9.86, 1.95), (9.92, 2.3), (10.05, 2.62), (10.3, 2.92), (10.7, 3.18), (11.3, 3.36), (12, 3.38), (12.7, 3.22), (13.2, 2.9), (13.7, 2.36), (14.05, 1.82), (14.27, 1.36), (14.4, .98), (14.48, .64), (14.53, .1)])
LOB_B = perfil([(9.86, 1.85), (9.92, 1.55), (10.05, 1.3), (10.3, 1.05), (10.7, .8), (11.3, .5), (12, .2), (13, -.1), (14, -.2), (14.4, -.1), (14.53, 0)])
PUL_F = perfil([(5.2, .45), (5.6, .95), (6.2, 1.42), (7, 1.80), (8, 2.07), (9, 2.26), (10, 2.40), (11, 2.46), (11.8, 2.40), (12.4, 2.24), (12.8, 1.98), (12.95, 1.78), (13.03, 1.58), (13.07, 1.32)], 12.7)
PUL_B = perfil([(5.2, -.12), (5.6, -.36), (6.2, -.5), (7, -.58), (8, -.68), (9, -.80), (10, -.88), (11, -.82), (11.8, -.46), (12.4, .08), (12.8, .56), (12.95, .8), (13.03, 1.02), (13.07, 1.26)], 12.7)


def _loft(x, y, z, L, R, B, F, p, y0, y1):
    l, r, b, f = en(L, y), en(R, y), en(B, y), en(F, y)
    hw = np.maximum((r - l) / 2, .02); hd = np.maximum((f - b) / 2, .02)
    u = np.abs(x - (l + r) / 2) / hw; w = np.abs(z - (b + f) / 2) / hd
    g = (u ** p + w ** p) ** (1 / p) - 1
    g = g * np.minimum(hw, hd)
    return np.maximum(g, np.maximum(y0 - y, y - y1))


def _dist(fn, x, y, z, e=.012):
    """Normaliza por el gradiente para que se comporte como distancia cerca de la superficie."""
    f = fn(x, y, z)
    gx = (fn(x + e, y, z) - f) / e; gy = (fn(x, y + e, z) - f) / e; gz = (fn(x, y, z + e) - f) / e
    return f / np.clip(np.sqrt(gx * gx + gy * gy + gz * gz), .25, 6)


def pe(y):
    """El puno es mas ovalado-cuadrado; arriba es mas redondo."""
    return np.interp(y, [0, 5, 9, 12, 14.5], [2.55, 2.5, 2.45, 2.5, 2.3]).astype(np.float32)


def cuerpo(x, y, z):
    return _dist(lambda a, b, c: _loft(a, b, c, CUERPO_L, CUERPO_R, PERFIL_DORSO, PERFIL_PALMA, pe(b), .02, ALTO), x, y, z)


def lobulo(x, y, z):
    return _dist(lambda a, b, c: _loft(a, b, c, LOB_L, LOB_R, LOB_B, LOB_F, 2.35, 9.86, ALTO), x, y, z)


def pulgar(x, y, z):
    return _dist(lambda a, b, c: _loft(a, b, c, PUL_L, PUL_R, PUL_B, PUL_F, 2.15, 5.2, 13.07), x, y, z)


def smin(a, b, k):
    h = np.maximum(k - np.abs(a - b), 0) / k
    return np.minimum(a, b) - h * h * k * .25


def union_guante(x, y, z):
    b, l, p = cuerpo(x, y, z), lobulo(x, y, z), pulgar(x, y, z)
    k = np.interp(y, [11.2, 12.8, 13.5, 14.1], [.08, .36, .26, .03]).astype(np.float32)
    return smin(smin(b, l, k), p, .1)
