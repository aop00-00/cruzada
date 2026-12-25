"""Herramientas compartidas para construir un producto en 3D (careta, protector). Sacadas de construir.py, el del guante."""
import json, pickle, time, numpy as np, bpy
from concurrent.futures import ThreadPoolExecutor
from scipy.interpolate import splprep, splev
from scipy.ndimage import map_coordinates
from skimage.measure import marching_cubes

t0 = time.time()
def log(*a): print(f'{time.time()-t0:6.1f}s', *a, flush=True)

# ---------- curvas ----------
def curva(p, n=300, s=0, cerrada=False):
    p = np.asarray(p, float); tck, _ = splprep(p.T, s=s, per=cerrada, k=min(3, len(p) - 1)); return np.stack(splev(np.linspace(0, 1, n), tck), 1)
def largo(c): return np.r_[0, np.cumsum(np.linalg.norm(np.diff(c, axis=0), axis=1))]
def remuestrea(c, paso):
    l = largo(c); n = max(2, int(round(l[-1] / paso)) + 1); u = np.linspace(0, l[-1], n); return np.stack([np.interp(u, l, c[:, i]) for i in range(c.shape[1])], 1)
def desplaza(c, d):
    t = np.gradient(c, axis=0); t /= np.linalg.norm(t, axis=1, keepdims=True) + 1e-9; return c + d * np.stack([-t[:, 1], t[:, 0]], 1)

# ---------- mallas (v, f) ----------
def decima(V, Fc, n):
    bpy.ops.wm.read_factory_settings(use_empty=True); me = bpy.data.meshes.new('m')
    me.vertices.add(len(V)); me.vertices.foreach_set('co', V.astype(np.float32).ravel()); k = len(Fc); me.loops.add(k * 3); me.loops.foreach_set('vertex_index', Fc.astype(np.int32).ravel())
    me.polygons.add(k); me.polygons.foreach_set('loop_start', np.arange(0, k * 3, 3, dtype=np.int32)); me.update(calc_edges=True)
    o = bpy.data.objects.new('m', me); bpy.context.scene.collection.objects.link(o); m = o.modifiers.new('d', 'DECIMATE'); m.ratio = n / k
    e = o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh(); e.calc_loop_triangles()
    v = np.empty(len(e.vertices) * 3, np.float32); e.vertices.foreach_get('co', v); f = np.empty(len(e.loop_triangles) * 3, np.int32); e.loop_triangles.foreach_get('vertices', f)
    return v.reshape(-1, 3).astype(float), f.reshape(-1, 3)
def parte(v, f, L):
    """Divide las aristas mas largas que L para que la sombra por vertice no deje vetas en las zonas planas."""
    e = np.sort(np.r_[f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]], 1); u, inv = np.unique(e, axis=0, return_inverse=True); inv = inv.ravel().reshape(3, -1).T
    lg = np.linalg.norm(v[u[:, 0]] - v[u[:, 1]], axis=1) > L; idx = np.full(len(u), -1); idx[lg] = len(v) + np.arange(lg.sum()); v2 = np.r_[v, (v[u[lg, 0]] + v[u[lg, 1]]) / 2]; m = idx[inv]; n = (m >= 0).sum(1); out = [f[n == 0]]
    for k in range(3):
        a, b, c = f[:, k], f[:, (k + 1) % 3], f[:, (k + 2) % 3]; ab, bc, ca = m[:, k], m[:, (k + 1) % 3], m[:, (k + 2) % 3]
        q = (n == 1) & (ab >= 0); out += [np.c_[a, ab, c][q], np.c_[ab, b, c][q]]
        q = (n == 2) & (ca < 0); out += [np.c_[ab, b, bc][q], np.c_[a, ab, bc][q], np.c_[a, bc, c][q]]
    q = n == 3; a, b, c = f[q].T; ab, bc, ca = m[q].T; out += [np.c_[a, ab, ca], np.c_[ab, b, bc], np.c_[ca, bc, c], np.c_[ab, bc, ca]]; return v2, np.concatenate(out)
def corta(v, f, s):
    """Divide triangulos donde s=0. Devuelve (v, f, negativo_por_cara)."""
    s = np.where(np.abs(s) < 1e-6, 1e-6, s); neg = s < 0; k = neg[f].sum(1)
    ent = f[(k == 0) | (k == 3)]; en = neg[ent[:, 0]]; mix = f[(k == 1) | (k == 2)]
    if len(mix) == 0: return v, ent, en
    sn = neg[mix]; solo = np.where(sn.sum(1) == 1, sn.argmax(1), (~sn).argmax(1))
    a = mix[np.arange(len(mix)), solo]; b = mix[np.arange(len(mix)), (solo + 1) % 3]; c = mix[np.arange(len(mix)), (solo + 2) % 3]
    e = np.sort(np.concatenate([np.stack([a, b], 1), np.stack([a, c], 1)]), 1); u, inv = np.unique(e, axis=0, return_inverse=True); inv = inv.ravel()
    t = s[u[:, 0]] / (s[u[:, 0]] - s[u[:, 1]]); nv = v[u[:, 0]] + t[:, None] * (v[u[:, 1]] - v[u[:, 0]])
    ab, ac = inv[:len(a)] + len(v), inv[len(a):] + len(v)
    nf = np.concatenate([np.stack([a, ab, ac], 1), np.stack([ab, b, c], 1), np.stack([ab, c, ac], 1)]); na = neg[a]
    return np.concatenate([v, nv]), np.concatenate([ent, nf]), np.concatenate([en, na, ~na, ~na])
def compacta(v, f): u, i = np.unique(f, return_inverse=True); return v[u], i.reshape(-1, 3)
def divide(m, fn):
    v, f, n = corta(*m, fn(m[0])); return compacta(v, f[n]), compacta(v, f[~n])

# ---------- barridos (v, f, n, uv) ----------
def tubo(c, ra, rb, nn=None, lados=10, cerrado=False, p=2.0, fuera=None, tapas=False):
    """Barre una seccion superelipse (ra a lo ancho, rb hacia 'fuera') por la curva c."""
    n = len(c); t = (np.roll(c, -1, 0) - np.roll(c, 1, 0)) if cerrado else np.gradient(c, axis=0); t /= np.linalg.norm(t, axis=1, keepdims=True)
    o = fuera - (fuera * t).sum(1, keepdims=True) * t; o /= np.linalg.norm(o, axis=1, keepdims=True); w = np.cross(t, o)
    th = np.linspace(0, 2 * np.pi, lados, endpoint=False); cs, sn = np.cos(th), np.sin(th); e = 2 / p
    a, b = np.sign(cs) * np.abs(cs) ** e, np.sign(sn) * np.abs(sn) ** e; ra = np.broadcast_to(ra, n); rb = np.broadcast_to(rb, n)
    P = c[:, None] + w[:, None] * (a[None] * ra[:, None])[..., None] + o[:, None] * (b[None] * rb[:, None])[..., None]
    na, nb = np.sign(cs) * np.abs(cs) ** (2 - e), np.sign(sn) * np.abs(sn) ** (2 - e)
    N = w[:, None] * (na[None] / ra[:, None])[..., None] + o[:, None] * (nb[None] / rb[:, None])[..., None]; N /= np.linalg.norm(N, axis=2, keepdims=True) + 1e-9
    i = np.arange(n if cerrado else n - 1); j = np.arange(lados); I_, J_ = np.meshgrid(i, j, indexing='ij'); q = lambda a_, b_: ((a_ % n) * lados + b_ % lados).ravel()
    f = np.concatenate([np.stack([q(I_, J_), q(I_ + 1, J_), q(I_ + 1, J_ + 1)], 1), np.stack([q(I_, J_), q(I_ + 1, J_ + 1), q(I_, J_ + 1)], 1)])
    l = largo(c); uv = np.stack([np.repeat(l, lados), np.tile(np.arange(lados) / lados, n)], 1); v = P.reshape(-1, 3); N = N.reshape(-1, 3)
    fn = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]])
    if (fn * N[f[:, 0]]).sum() < 0: f = f[:, ::-1]
    if tapas:
        for ring, d in ((np.arange(lados), -t[0]), (np.arange((n - 1) * lados, n * lados), t[-1])):
            k = len(v); v = np.r_[v, v[ring], [v[ring].mean(0)]]; N = np.r_[N, np.tile(d, (lados + 1, 1))]; uv = np.r_[uv, uv[ring], [uv[ring].mean(0)]]; j = np.arange(lados)
            g_ = np.c_[k + j, k + (j + 1) % lados, np.full(lados, k + lados)]; f = np.r_[f, g_ if np.dot(np.cross(v[g_[0, 1]] - v[g_[0, 0]], v[g_[0, 2]] - v[g_[0, 0]]), d) > 0 else g_[:, ::-1]]
    return v, f, N, uv
def junta(ms):
    v, f, n, uv, k = [], [], [], [], 0
    for m in ms: v.append(m[0]); f.append(m[1] + k); n.append(m[2]); uv.append(m[3]); k += len(m[0])
    return [np.concatenate(a) for a in (v, f, n, uv)]
def rejilla(a, b): i, j = np.meshgrid(np.arange(a - 1), np.arange(b - 1), indexing='ij'); q = lambda x, y: (x * b + y).ravel(); return np.concatenate([np.stack([q(i, j), q(i + 1, j), q(i + 1, j + 1)], 1), np.stack([q(i, j), q(i + 1, j + 1), q(i, j + 1)], 1)])
def orienta(v, f, n): return f if (np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]]) * n[f[:, 0]]).sum() > 0 else f[:, ::-1]
def capsulas(c3, n3, paso=.118, lar=.078, r=.0165):
    l = largo(c3); out = []; ks = int(l[-1] // paso)
    for k in range(ks):
        a = (k + .5) * paso; p, q = [np.array([np.interp(a + s * lar / 2, l, c3[:, i]) for i in range(3)]) for s in (-1, 1)]; n = np.array([np.interp(a, l, n3[:, i]) for i in range(3)]); s = np.array([0, .12, .5, .88, 1.]); c = p + (q - p) * s[:, None] + n * (np.array([-.014, .003, .009, .003, -.014]))[:, None]
        out.append(tubo(c, r * np.array([.45, 1, 1.05, 1, .45]), r * np.array([.45, 1, 1.05, 1, .45]), lados=5, fuera=np.tile(n, (5, 1))))
    return out

class Solido:
    """Solido dado por una funcion f(x, y, z) < 0 adentro, muestreada en una rejilla de paso H. rangos: ((x0, x1), (y0, y1), (z0, z1))."""
    def __init__(s, fn, rangos, H=.05, hilos=3):
        s.H = H; s.ejes = [np.arange(a, b, H, dtype=np.float32) for a, b in rangos]; X, Y, Z = s.ejes; s.S = np.empty((len(X), len(Y), len(Z)), np.float32); s.org = np.array([X[0], Y[0], Z[0]], float)
        def tramo(i): s.S[:, i, :] = fn(*np.meshgrid(X, Y[i], Z, indexing='ij'))
        with ThreadPoolExecutor(hilos) as ex: list(ex.map(tramo, np.array_split(np.arange(len(Y)), 24)))
        s.G = [np.gradient(s.S, H, axis=k).astype(np.float32) for k in range(3)]
    def _lee(s, q, p): return map_coordinates(q, ((p - s.org) / s.H).T, order=1, mode='nearest')
    def sdf(s, p): return s._lee(s.S, p)
    def grad(s, p): return np.stack([s._lee(q, p) for q in s.G], 1)
    def normal(s, p): g = s.grad(p); return g / (np.linalg.norm(g, axis=1, keepdims=True) + 1e-9)
    def ajusta(s, p, n=3):
        """Lleva cada punto a la superficie."""
        for _ in range(n): g = s.grad(p); p = p - (s.sdf(p) / np.clip((g * g).sum(1), .1, None))[:, None] * g
        return p
    def malla(s, tris, arista=.24):
        v, f, _, _ = marching_cubes(s.S, 0, spacing=(s.H,) * 3); v, f = decima(v + s.org, f[:, ::-1], tris)
        for _ in range(4): v, f = parte(v, f, arista)
        return s.ajusta(v, 2), f
    def pieza(s, m, **k):
        """Pieza de piel (v, f) con las normales del solido."""
        v, f = m; n = s.normal(v); return dict(v=v, f=orienta(v, f, n), n=n, **k)

def deTubo(m): return dict(v=m[0], f=m[1], n=m[2], uv=m[3])
def guarda(piezas, sal):
    pickle.dump(piezas, open(sal + '/piezas.pkl', 'wb')); log('total triangulos', sum(len(p['f']) for p in piezas.values()), {k: len(p['f']) for k, p in piezas.items()})
