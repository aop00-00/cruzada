"""Herramientas propias del protector: cintas con seccion, placas de piel cosidas y mapeo de tiras."""
import sys, numpy as np
sys.path.insert(0, __file__.rsplit('/', 2)[0])
from comun import *
from scipy.ndimage import gaussian_filter1d, gaussian_filter
from scipy.spatial import cKDTree, Delaunay
U = lambda a: a / (np.linalg.norm(a, axis=-1, keepdims=True) + 1e-12)

def normales(v, f):
    """Normal por vertice, pesada por el area de sus caras."""
    c = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]]); n = np.zeros_like(v)
    for k in range(3): np.add.at(n, f[:, k], c)
    return U(n)
def pieza(v, f, n=None, uv=None): return dict(v=v, f=f, n=normales(v, f) if n is None else n, uv=uv)
def une(ps):
    """Junta piezas (con uv solo si todas lo traen)."""
    k = np.cumsum([0] + [len(p['v']) for p in ps]); con = all(p.get('uv') is not None for p in ps)
    return dict(v=np.concatenate([p['v'] for p in ps]), f=np.concatenate([p['f'] + a for p, a in zip(ps, k)]), n=np.concatenate([p['n'] for p in ps]), uv=np.concatenate([p['uv'] for p in ps]) if con else None)
def espejo(p): s = np.array([-1, 1, 1.]); return dict(v=p['v'] * s, f=p['f'][:, ::-1], n=p['n'] * s, uv=p.get('uv'))

def barre(c, E, N, sec, esc=None, cerrado=False, tapas=True, suave=True):
    """Barre la seccion cerrada sec (m, 2) = (a, b): a sobre E, b sobre N. esc: escala por anillo (n,) o (n, 2)."""
    n, m = len(c), len(sec); esc = np.ones((n, 2)) if esc is None else np.asarray(esc, float); esc = np.stack([esc, esc], 1) if esc.ndim == 1 else esc
    s = np.broadcast_to(sec, (n, m, 2)) if sec.ndim == 2 else sec; m = s.shape[1]; v = (c[:, None] + E[:, None] * (s[..., 0] * esc[:, :1])[..., None] + N[:, None] * (s[..., 1] * esc[:, 1:])[..., None]).reshape(-1, 3)
    i, j = [a.ravel() for a in np.meshgrid(np.arange(n if cerrado else n - 1), np.arange(m), indexing='ij')]; q = lambda a, b: (a % n) * m + b % m; f = np.r_[np.stack([q(i, j), q(i + 1, j), q(i + 1, j + 1)], 1), np.stack([q(i, j), q(i + 1, j + 1), q(i, j + 1)], 1)]
    # hacia afuera: segun el giro de la seccion respecto al avance
    t = np.gradient(c, axis=0); area = np.sum(s[0, :, 0] * np.roll(s[0, :, 1], -1) - np.roll(s[0, :, 0], -1) * s[0, :, 1]); giro = np.sign(np.median((np.cross(E, N) * t).sum(1))) * np.sign(area)
    if giro < 0: pass
    else: f = f[:, ::-1]
    l = largo(c); per = np.r_[0, np.cumsum(np.hypot(*np.diff(np.r_[s[0], s[0][:1]], axis=0).T))]; uv = np.stack([np.repeat(l, m), np.tile(per[:-1], n)], 1)
    if tapas and not cerrado:
        for r, d in ((0, -1), (n - 1, 1)):
            k = len(v); v = np.r_[v, [v[r * m:(r + 1) * m].mean(0)]]; uv = np.r_[uv, [uv[r * m]]]; j = np.arange(m); g = np.c_[r * m + j, r * m + (j + 1) % m, np.full(m, k)]; w = np.cross(v[g[:, 1]] - v[g[:, 0]], v[g[:, 2]] - v[g[:, 0]]).sum(0); f = np.r_[f, g if (w * t[r]).sum() * d > 0 else g[:, ::-1]]
    return pieza(v, f, uv=uv)
def redondea(n, k=4, chico=.15):
    """Escala de los anillos para que las puntas de una cinta queden redondas."""
    e = np.ones(n); a = np.sin(np.linspace(np.arcsin(chico), np.pi / 2, k + 1))[:-1]; e[:k] = a; e[-k:] = a[::-1]; return e
def anillo(a, b, p=2.6, m=16): th = np.linspace(0, 2 * np.pi, m, endpoint=False); c, s = np.cos(th), np.sin(th); return np.stack([a * np.sign(c) * np.abs(c) ** (2 / p), b * np.sign(s) * np.abs(s) ** (2 / p)], 1)

def suaviza_poligono(q, r, paso=.05, recto=.3):
    """Poligono convexo con esquinas de radio r (r: numero o uno por esquina), puntos cada 'paso' en las curvas y cada 'recto' en las rectas, en sentido antihorario."""
    q = np.asarray(q, float); r = np.broadcast_to(r, len(q)); out = []
    if np.sum(q[:, 0] * np.roll(q[:, 1], -1) - np.roll(q[:, 0], -1) * q[:, 1]) < 0: q, r = q[::-1], r[::-1]
    for k in range(len(q)):
        a, b, c = q[k - 1], q[k], q[(k + 1) % len(q)]; u, w = U(a - b), U(c - b); t = np.arccos(np.clip(u @ w, -1, 1)); L = r[k] / np.tan(t / 2); ce = b + U(u + w) * r[k] / np.sin(t / 2); p0, p1 = b + u * L - ce, b + w * L - ce; g = np.pi - t; m = max(3, int(g * r[k] / paso) + 1)
        a0 = np.arctan2(p0[1], p0[0]); out += [ce + r[k] * np.array([np.cos(a0 + g * s), np.sin(a0 + g * s)]) for s in np.linspace(0, 1, m)]
    q = np.array(out); q = q[np.linalg.norm(q - np.roll(q, 1, 0), axis=1) > 1e-6]; o = []
    for a, b in zip(q, np.roll(q, -1, 0)): k = max(1, int(np.ceil(np.linalg.norm(b - a) / recto))); o += [a + (b - a) * i / k for i in range(k)]
    return np.array(o)
def mete(q, d):
    """Poligono convexo desplazado d hacia adentro."""
    a, b = U(q - np.roll(q, 1, 0)), U(np.roll(q, -1, 0) - q); na, nb = [np.stack([-t[:, 1], t[:, 0]], 1) for t in (a, b)]; m = U(na + nb); return q + m * (d / np.clip((m * na).sum(1), .5, None))[:, None]
def orilla(q, p):
    """Distancia de cada punto a la orilla del poligono."""
    a, b = q[None], np.roll(q, -1, 0)[None]; t = np.clip(((p[:, None] - a) * (b - a)).sum(2) / ((b - a) ** 2).sum(2), 0, 1); return np.linalg.norm(p[:, None] - a - (b - a) * t[..., None], axis=2).min(1)
def placa(q, mapa, grueso, perfil=((0, 0), (.012, .55), (.035, .86), (.07, 1.)), bulto=None, celda=.2, extra=None, atras=True, uv0=(0, 0)):
    """Placa de piel de contorno convexo q (s, w) con el canto redondo. mapa(s, w) -> punto, normal. bulto(s, w, d) suma altura a la cara de afuera. grueso: numero o funcion de (s, w)."""
    P, H_ = [], []
    for d, h in perfil: P.append(mete(q, d)); H_.append(np.full(len(q), h))
    dl = perfil[-1][0]; ex = [mete(q, d) for d in (dl + .045, dl + .1)]; P += ex; H_ += [np.ones(len(q))] * 2; borde = mete(q, dl + .1); n = len(q)
    x, y = [np.arange(a.min() + celda / 2, a.max(), celda) for a in borde.T]; g = np.stack(np.meshgrid(x, y, indexing='ij'), -1).reshape(-1, 2); from matplotlib.path import Path; g = g[Path(borde).contains_points(g)]
    if len(g): g = g[cKDTree(borde).query(g)[0] > celda * .5]
    if extra is not None: g = np.r_[g[cKDTree(extra).query(g)[0] > .07], extra]
    pl = np.concatenate(P + ([g] if len(g) else [])); hh = np.concatenate(H_ + ([np.ones(len(g))] if len(g) else [])); tri = Delaunay(pl).simplices; a = np.cross(np.c_[pl[tri[:, 1]] - pl[tri[:, 0]], np.zeros(len(tri))], np.c_[pl[tri[:, 2]] - pl[tri[:, 0]], np.zeros(len(tri))])[:, 2]; tri = tri[np.abs(a) > 1e-9]; a = a[np.abs(a) > 1e-9]; tri = np.where(a[:, None] > 0, tri, tri[:, ::-1])
    c, nn = mapa(pl[:, 0], pl[:, 1]); d = orilla(q, pl); grueso = grueso(pl[:, 0], pl[:, 1]) if callable(grueso) else grueso; ex = bulto(pl[:, 0], pl[:, 1], d) if bulto else 0; up = c + nn * (hh * grueso / 2 + ex * (hh > .99))[:, None]
    v = up; f = tri; uv = pl + uv0
    if atras:      # la cara de adentro comparte el canto
        dn = c - nn * (hh * grueso / 2)[:, None]; m = len(pl); idx = np.r_[np.arange(n), np.arange(m, 2 * m - n)]; v = np.r_[up, dn[n:]]; f = np.r_[tri, idx[tri][:, ::-1]]; uv = np.r_[uv, uv[n:]]
    # que el lado de afuera sea el de la normal del mapa
    w = np.cross(v[f[:len(tri), 1]] - v[f[:len(tri), 0]], v[f[:len(tri), 2]] - v[f[:len(tri), 0]])
    if (w * nn[tri[:, 0]]).sum() < 0: f = f[:, ::-1]
    return pieza(v, f, uv=uv)
def puntadas(c, N, paso=.15, lar=.095, r=.0155):
    """Costura visible: cada puntada es un lomo de hilo que sale y entra en la piel (sin la cara de abajo, que no se ve)."""
    l = largo(c); k = int(l[-1] // paso)
    if k < 1: return []
    paso = l[-1] / k; a = (np.arange(k) + .5) * paso; lee = lambda A, x: np.stack([np.interp(x, l, A[:, j]) for j in range(3)], -1); u = np.array([-.5, -.27, .27, .5]) * lar; p = lee(c, a[:, None] + u); n = U(lee(N, a[:, None] + u)); T = U(p[:, 3] - p[:, 0])[:, None]; w = U(np.cross(T, n)); th = np.radians([-25, 60, 120, 205]); e = np.array([.45, 1, 1, .45])[None, :, None]; h = np.array([-.012, .004, .004, -.012])[None, :, None]
    d = w[:, :, None] * np.cos(th)[:, None] + n[:, :, None] * np.sin(th)[:, None]; v = (p + n * h)[:, :, None] + d * (r * e)[..., None]; i, j = [x.ravel() for x in np.meshgrid(np.arange(3), np.arange(3), indexing='ij')]; q = i * 4 + j; f = np.r_[np.c_[q, q + 4, q + 5], np.c_[q, q + 5, q + 1]]; f = (f[None] + 16 * np.arange(k)[:, None, None]).reshape(-1, 3); v, d = v.reshape(-1, 3), d.reshape(-1, 3)
    return [dict(v=v, f=orienta(v, f, d), n=d, uv=None)]
