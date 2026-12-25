"""Construye todas las piezas de la careta y las guarda en piezas.pkl. uso: construir.py carpeta [paso] [triangulos de la piel]"""
import sys; sys.path[:0] = [__file__.rsplit('/', 1)[0], __file__.rsplit('/', 2)[0]]
import numpy as np, cv2, forma as F
from comun import *
from scipy.ndimage import gaussian_filter, gaussian_filter1d, distance_transform_edt
from scipy.spatial import ConvexHull
SAL = sys.argv[1]; H = float(sys.argv[2]) if len(sys.argv) > 2 else .05; TRIS = int(sys.argv[3]) if len(sys.argv) > 3 else 28500
UF, RV = F.UF, F.RV; rng = np.random.default_rng(7); g = lambda d, w: np.exp(-(d / w) ** 2); paso = lambda t: np.clip(t, 0, 1) ** 2 * (3 - 2 * np.clip(t, 0, 1))
def smax(a, b, k): h = np.clip(.5 + .5 * (a - b) / k, 0, 1); return b + (a - b) * h + k * h * (1 - h)

# ---------- campos 2D en (u, y) ----------
E = 60; U0, V0 = -1., -1.; NU, NV = int((UF + 2) * E), int(15 * E)
def px(c): c = np.asarray(c, float); return np.stack([(c[:, 0] - U0) * E, (c[:, 1] - V0) * E], 1)
def campo(*cs, s=.8):
    """Distancia a las curvas."""
    m = np.full((NV * 2, NU * 2), 255, np.uint8)
    for c in cs: cv2.polylines(m, [np.round(px(c) * 32).astype(np.int32)], False, 0, 1, cv2.LINE_8, 4)
    return cv2.GaussianBlur(cv2.distanceTransform(m, cv2.DIST_L2, 5) / (2 * E), (0, 0), s)[::2, ::2]
def region(c, s=.8):
    """Distancia con signo a un contorno cerrado: negativa adentro."""
    m = np.zeros((NV * 2, NU * 2), np.uint8); cv2.fillPoly(m, [np.round(px(c) * 32).astype(np.int32)], 1, cv2.LINE_8, 4); d = np.where(m > 0, -cv2.distanceTransform(m, cv2.DIST_L2, 5), cv2.distanceTransform(1 - m, cv2.DIST_L2, 5)); return cv2.GaussianBlur(d.astype(np.float32) / (2 * E), (0, 0), s)[::2, ::2]
def lee(c, u, y): return map_coordinates(c, [(np.asarray(y) - V0) * E, (np.asarray(u) - U0) * E], order=1, mode='nearest').astype(np.float32)
VV, UU = np.mgrid[0:NV, 0:NU].astype(np.float32); UU = UU / E + U0; VV = VV / E + V0
esp = lambda c: np.r_[c, np.c_[2 * UF - c[::-1, 0], c[::-1, 1]]]      # contorno completo, con el reflejo del centro del frente
C_BORDE = region(np.r_[F.BORDE, [[UF + 3, F.BORDE[-1, 1]], [UF + 3, F.BORDE[0, 1]]]]); _v = F.VENT; C_VENT = region(np.r_[_v, np.c_[2 * UF - _v[::-1, 0], _v[::-1, 1]]], 5.)
C_LADO, C_FRENTE, C_TIRA, C_CORTA = [campo(c) for c in (F.C_LADO, F.C_FRENTE, F.C_TIRA, F.C_CORTA)]; C_MENTON = np.abs(UU - UF)
def a_un_lado(c, s=.6):
    """Distancia a una costura casi vertical: negativa hacia el centro de atras."""
    i = np.argsort(c[:, 1]); q = np.r_[[[c[i[0], 0], -2]], c[i], [[c[i[-1], 0], 15]]]; return region(np.r_[q, [[-3, 15], [-3, -2]]], s)
S_LADO, S_TIRA, S_FRENTE = a_un_lado(F.C_LADO), a_un_lado(F.C_TIRA), a_un_lado(F.C_FRENTE)
(cu, cv_), RA, RB = F.DONA
def elipse(k=0., n=400): t = np.linspace(0, 2 * np.pi, n, endpoint=False); return np.stack([cu + (RA + k) * np.cos(t), cv_ + (RB + k) * np.sin(t)], 1)
C_DONA = region(elipse())      # negativo bajo la dona

# hundimiento de la piel: orillas redondas de los ojos, costuras y acolchado
def orilla(w, ancho, hondo): return hondo * (1 - np.sqrt(np.clip(1 - (1 - np.clip((w + .06) / (ancho + .06), .02, 1)) ** 2, 0, 1)))
_arr = paso((VV - 6.2) / 1.2); _med = paso((UU - 13.) / 4.5)      # arriba (frente) y centro
_arr = gaussian_filter(_arr, 14); _lad = gaussian_filter(1 - _med, 10); HOJ = 1.05 - .05 * _arr + .38 * _lad; FIL = .88 - .27 * _lad; AOJ = gaussian_filter(1.05 - .10 * _arr, 12) + .35 * _lad
_hondo = 1 - .35 * paso((VV - 9.8) / 1.6); rollo = lambda d, w, h: h * (1 - np.sqrt(1 - (1 - np.clip(d / w, 0, 1)) ** 2)); P_LADO = _hondo * np.where(S_LADO > 0, rollo(C_LADO, .95, .17), rollo(C_LADO, .60, .10))      # rollo: la piel baja redonda y se junta en la costura, sin valle
P_FRENTE = rollo(C_FRENTE, .60, .07) * paso((VV - 6.9) / 1.6) * paso((C_VENT - .35) / .9)
P_TIRA = rollo(C_TIRA, .45, .05); P_DONA = np.where(C_DONA < .34, .15 + .07 * (1 - paso(C_DONA / .16)), rollo(C_DONA - .34, .62, .15)); P_BORDE = .16 * (1 - paso(-C_BORDE / .55)) ** 1.6
_mm = paso((3.9 - VV) / .3); P_MENTON = rollo(C_MENTON, .45, .10) * _mm
_fin = .25 + .75 * paso((-C_BORDE - .2) / .55)      # las costuras se aplanan al llegar al ribete
REC = np.minimum((P_LADO + P_FRENTE + P_TIRA + P_MENTON) * _fin + P_BORDE, .42) + np.maximum(P_DONA - .5 * P_LADO, 0)
# pliegues suaves del panel de la nuca y del pomulo bajo la oreja
_f = np.sin(((UU - 2.2) * .8 + (VV - 9) * .95) * 2 * np.pi / .95 + .6 * np.sin(VV * 1.7)); REC += .022 * _f * g(np.hypot((UU - 3.3) / 1.2, (VV - 9.4) / 1.5), 1.) * (S_TIRA > 0)
_f = campo(curva(F.de_lado([(412, 950), (440, 918), (478, 898)]), 40)); REC += .05 * g(_f, .10)
REC = gaussian_filter(REC, .8).astype(np.float32); OJO = orilla(C_VENT, AOJ, HOJ).astype(np.float32)
# grosor del acolchado
_g = np.interp(UU, [0, 1.2, 2.4, 6.8, 8.6, 10.5, 13.5, UF], [.42, .46, .72, .86, 1.45, 1.62, 1.50, 1.42]); _o = np.clip(-C_BORDE, 0, None)
_b = np.interp(UU, [1., 2.4], [.27, .34]); GRUESO = _b + (_g - _b) * np.sqrt(np.clip(1 - (1 - np.clip(_o / 1.3, 0, 1)) ** 2, 0, 1)); GRUESO = GRUESO + .10 * REC + .42 * _lad * paso((UU - 11.) / 2.2) * (1 - paso(C_VENT / 1.8))
# el forro tambien va acolchado: canales verticales
for q in (3.0, 5.2, 7.9, 9.3): GRUESO -= .16 * g(UU - q, .16) * paso((_o - .3) / .8)
for q in (4.1, 7.0, 8.6): GRUESO += .05 * g(UU - q, .5) * paso((_o - .3) / .8)
GRUESO = gaussian_filter(GRUESO, 2).astype(np.float32)
C_BORDE, C_VENT = C_BORDE.astype(np.float32), C_VENT.astype(np.float32)

# ---------- hoyo de la oreja: prisma de almendra que entra casi derecho ----------
BETA = np.radians(11); EJE = np.array([np.cos(BETA), 0, -np.sin(BETA)]); LAT = np.array([np.sin(BETA), 0, np.cos(BETA)])      # hacia afuera y hacia el frente
_q = np.array(F.HOYO_PX, float); _q = np.stack([F.Zd(_q[:, 0]), F.Yd(_q[:, 1])], 1); _c = F.sup(F.DONA[0][:1], F.DONA[0][1:])[0][0]
HOYO = curva(np.r_[_q, _q[:1]], 241, s=.004, cerrada=True)[:-1]; HOYO[:, 0] = (HOYO[:, 0] - _c[2]) * np.cos(BETA) * 1.02       # a lo largo de LAT, desde el centro
OC = np.array([_c[0], 0, _c[2]])
_m = np.zeros((1200, 600), np.uint8); cv2.fillPoly(_m, [np.round(np.stack([(HOYO[:, 0] + 3) * 100, HOYO[:, 1] * 100], 1) * 16).astype(np.int32)], 1, cv2.LINE_8, 4)
C_HOYO = np.where(_m > 0, -distance_transform_edt(_m), distance_transform_edt(1 - _m)).astype(np.float32) / 100; C_HOYO = cv2.GaussianBlur(C_HOYO, (0, 0), 2)
def d_hoyo(x, y, z): a = (x - OC[0]) * LAT[0] + (z - OC[2]) * LAT[2]; return map_coordinates(C_HOYO, [np.clip(y, 0, 11.9) * 100, np.clip(a + 3, 0, 5.99) * 100], order=1, mode='nearest')

LIM = np.minimum((OJO + REC + GRUESO) / 2, FIL * HOJ); _u = F.toca('frente', [(300, 490)], F.HV)[0, 0]; NEGRO = paso((VV - 6.96 + .36 * paso((UU - _u + .30) / .5)) / .12) * paso((1.5 - C_VENT) / .4) * paso((UU - _u + 1.2) / .3)      # arriba el frente da la vuelta entero: el rojo de los lados topa con el, como en la foto de frente
LIM = LIM + .28 * paso((UU - F.UF + 4.2) / 3.4) * paso((5.4 - VV) / 1.2); LIM0 = LIM.astype(np.float32); LIM = (LIM + (GRUESO + .3 - LIM) * NEGRO).astype(np.float32)      # hasta donde llega la piel; de ahi en adelante, borde rojo o forro
def solido(x, y, z):
    x = np.abs(x); d, th = F.d_ext(x, y, z); s = np.maximum(d, .5).astype(np.float32); k = (d < .45) & (d > -2.3); d = d[k].astype(np.float32); u = F.u_de_th(th[k]).astype(np.float32); y_ = y[k]
    ov = lee(OJO, u, y_); a = d + lee(REC, u, y_) + ov; cv = lee(C_VENT, u, y_); b = -(d + lee(GRUESO, u, y_))
    w = smax(a, b, .10); e = lee(C_BORDE, u, y_); w = smax(w, e - .02, .08); lb, gr = lee(LIM0, u, y_), lee(GRUESO, u, y_); t = (-d - lb) / np.maximum(gr - lb, .2)
    w = smax(w, -(cv + .20 * np.sin(np.pi * np.clip(t, 0, 1)) - .035 * g(t, .10)), .08 + .42 * paso((t - .5) / .4)); q = (u > 3) & (u < 10); w[q] = smax(w[q], -(d_hoyo(x[k][q], y_[q], z[k][q]) - .12 - .30 * np.clip((-d[q] - .15) / .55, 0, 1)), .06); s[k] = w; s[(~k) & (F.d_ext(x, y, z)[0] < -2)] = .5; return s
class Espejo(Solido):
    """Solo calcula x >= 0 y refleja."""
    def __init__(s, fn, xm, ry, rz, H):
        super().__init__(fn, ((0, xm), ry, rz), H); s.S = np.concatenate([s.S[:0:-1], s.S]); s.org[0] = -(len(s.ejes[0]) - 1) * H; s.G = [np.gradient(s.S, H, axis=k).astype(np.float32) for k in range(3)]
if __name__ == '__main__':
    S = Espejo(solido, 7.3, (-.25, 12.6), (-6.7, 6.7), H); log('campo', S.S.shape); m = S.malla(TRIS, 99); log('malla', len(m[1]))
    sys.modules['construir'] = sys.modules['__main__']; import piezas; guarda(piezas.todas(S, m), SAL)
