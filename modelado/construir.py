"""Construye todas las piezas del guante derecho y las guarda en piezas.npz."""
import sys, time, numpy as np, cv2, pickle
sys.path.insert(0, __file__.rsplit('/', 1)[0])
import forma as F
from forma import px
from scipy.interpolate import splprep, splev, RegularGridInterpolator
from scipy.ndimage import gaussian_filter, map_coordinates, gaussian_filter1d
from skimage.measure import marching_cubes

SAL = sys.argv[1]; H = float(sys.argv[2]) if len(sys.argv) > 2 else .04; TRIS = int(sys.argv[3]) if len(sys.argv) > 3 else 130000
t0 = time.time()
def log(*a): print(f'{time.time()-t0:6.1f}s', *a, flush=True)

# ---------- curvas medidas (pixeles de la referencia) ----------
def curva(p, n=300, s=0, cerrada=False):
    p = np.asarray(p, float); tck, _ = splprep(p.T, s=s, per=cerrada, k=min(3, len(p) - 1)); return np.stack(splev(np.linspace(0, 1, n), tck), 1)
def largo(c): return np.r_[0, np.cumsum(np.linalg.norm(np.diff(c, axis=0), axis=1))]
def remuestrea(c, paso):
    l = largo(c); n = max(2, int(round(l[-1] / paso)) + 1); u = np.linspace(0, l[-1], n); return np.stack([np.interp(u, l, c[:, i]) for i in range(c.shape[1])], 1)
def desplaza(c, d):
    t = np.gradient(c, axis=0); t /= np.linalg.norm(t, axis=1, keepdims=True) + 1e-9; return c + d * np.stack([-t[:, 1], t[:, 0]], 1)

ABER_IZQ = [(1100, 1760), (1100, 1640), (1100, 1500), (1099, 1300), (1098, 1100), (1097, 1010), (1090, 965), (1078, 930), (1068, 895), (1066, 865), (1078, 826), (1106, 797), (1148, 785)]
ABER_DER = [(1190, 797), (1218, 826), (1230, 865), (1228, 895), (1218, 930), (1209, 965), (1206, 1010), (1206, 1100), (1207, 1300), (1208, 1500), (1208, 1640), (1208, 1760)]
ABER = curva(px('palma', ABER_IZQ + ABER_DER), 900, s=.004)
def arco(a, ytop, cx=1147.5, y0=905, abajo=1700):
    izq = [(cx - a, y) for y in np.linspace(abajo, y0, 30)]; th = np.linspace(np.pi, 0, 60)[1:-1]
    return px('palma', izq + [(cx + a * np.cos(t), y0 - (y0 - ytop) * np.sin(t)) for t in th] + [(cx + a, y) for y in np.linspace(y0, abajo, 30)])
ARCO1, ARCO2 = arco(96, 772), arco(117, 755)
DIAG = curva(px('palma', [(1040, 722), (1010, 734), (968, 760), (930, 800), (906, 850), (893, 905)]), 120)
DIAG_D = curva(px('palma', [(1225, 722), (1250, 736), (1288, 764)]), 40)
BANDA1, BANDA2 = px('palma', [(868, 637), (960, 637)]), px('palma', [(868, 670), (985, 671)])
MEDIO = px('palma', [(1147.5, 700), (1147.5, 790)])
RIB_I = curva(px('palma', [(1362, 655), (1343, 682), (1302, 722), (1286, 773), (1287, 832), (1297, 890), (1314, 962), (1346, 1060), (1385, 1137), (1416, 1186), (1450, 1210), (1490, 1220)]), 260)
RIB_D = curva(px('palma', [(1380, 640), (1358, 676), (1338, 728), (1333, 780), (1337, 845), (1350, 929), (1373, 1014), (1405, 1085), (1433, 1132), (1462, 1166), (1490, 1190)]), 260)
C0405 = curva(px('palma', [(1405, 535), (1411, 556), (1421, 598), (1438, 650), (1454, 728), (1465, 813), (1469, 897), (1466, 962), (1453, 1040), (1436, 1125), (1428, 1160)]), 300)
DORSO_PUL = curva(px('dorso', [(712, 640), (718, 690), (722, 760), (720, 850), (712, 950), (700, 1040), (684, 1130), (664, 1208)]), 300)
MUNECA = 5.02

# ---------- campos 2D de distancia ----------
E = 100; OX, OY, WW, HH = 4.0, 14.9, 900, 1510
def campo(*cs):
    m = np.full((HH * 2, WW * 2), 255, np.uint8)
    for c in cs:
        q = np.stack([(c[:, 0] + OX) * E * 2, (OY - c[:, 1]) * E * 2], 1); cv2.polylines(m, [np.round(q * 16).astype(np.int32)], False, 0, 1, cv2.LINE_8, 4)
    return cv2.GaussianBlur(cv2.distanceTransform(m, cv2.DIST_L2, 5) / (2 * E), (0, 0), 1.5)
def lee(c, x, y): return map_coordinates(c, [(OY - y) * E * 2, (x + OX) * E * 2], order=1, mode='nearest').astype(np.float32)
C_SEAM = campo(DIAG, desplaza(ARCO1, 0) * .5 + ARCO2 * .5, DIAG_D, BANDA1, BANDA2, MEDIO)
C_0405 = campo(C0405)
_pol = np.r_[RIB_I, RIB_D[::-1]]; _m = np.zeros((HH * 2, WW * 2), np.uint8); cv2.fillPoly(_m, [np.round(np.stack([(_pol[:, 0] + OX) * E * 2, (OY - _pol[:, 1]) * E * 2], 1)).astype(np.int32)], 1)
C_RIB = campo(np.r_[_pol, _pol[:1]]); C_RIB = np.where(_m > 0, -C_RIB, C_RIB)     # negativo dentro del ribete

_zm = (F.PERFIL_DORSO + F.PERFIL_PALMA) / 2     # la costura lateral va en el punto mas ancho de la seccion
_zs = np.where(F._Y < 10.5, _zm, np.interp(F._Y, [10.5, 12.8], [float(np.interp(10.5, F._Y, _zm)), .1]))
_zs = gaussian_filter1d(_zs, 40)
def zs(y): return np.interp(y, F._Y, _zs).astype(np.float32)
def x0405(y): i = np.argsort(C0405[:, 1]); return np.interp(y, C0405[i, 1], C0405[i, 0]).astype(np.float32)

def sig(t): return 1 / (1 + np.exp(np.clip(t, -40, 40)))
def solido(x, y, z):
    g = lambda d, w: np.exp(-(d / w) ** 2)
    b, l, p = F.cuerpo(x, y, z), F.lobulo(x, y, z), F.pulgar(x, y, z)
    b = b + .035 * g(lee(C_SEAM, x, y), .055) * np.clip((z - .5) / .5, 0, 1) * (y > .4)
    lado = ((x < -1.5) & (y < 12.75)) | ((x > 1.5) & (y < 5.4))
    b = b + .045 * g(z - zs(y), .07) * lado
    atras = np.clip((zs(y) - z) / .12, 0, 1)
    suave = np.clip((zs(y) - z) / 1.1, 0, 1)
    b = b - suave * .05 * sig((y - MUNECA) / .015) - np.clip((zs(y) - z - .22) / .8, 0, 1) * (.065 * g(y - 5.11, .085)) + atras * .05 * g(y - 4.93, .05)
    b = b + .11 * sig((y - .31) / .035)      # el borde de abajo se mete dentro del vivo
    p = p + .055 * g(lee(C_0405, x, y), .07) * np.clip((z - .9) / .4, 0, 1)
    s = F.smin(F.smin(b, l, np.interp(y, [11.2, 12.8, 13.5, 14.1], [.08, .36, .26, .03]).astype(np.float32)), p, (.1 + .42 * sig(lee(C_RIB, x, y) / .05) * np.interp(z, [.5, 1.3], [0, 1])).astype(np.float32))
    rb = lee(C_RIB, x, y); fr = np.clip((z - zs(y)) / .25, 0, 1)
    alto = .075 * np.interp(z, [.1, 1.2], [.12, 1]) * np.interp(F.lobulo(x, y, z), [.05, .4], [.3, 1])
    s = s - alto * sig(rb / .016) * fr + .03 * g(rb - .045, .035) * fr * (F.lobulo(x, y, z) > .15)
    # Pliegues reales de la piel: estrella donde nace el pulgar y frunces en el costado de los dedos.
    r = np.sqrt((x - 3.2) ** 2 + (y - 11.0) ** 2); a = np.arctan2(y - 11.0, x - 3.2)
    s = s + atras * .10 * g(r, .30)
    s = s + atras * .013 * np.cos(a * 15 + 1.2 * np.sin(3 * a)) * np.exp(-((r - .5) / .38) ** 2) * (r > .1)
    d = x - np.interp(y, F._Y, F.SIL_L)
    s = s + .010 * np.cos(2 * np.pi * (y + .10 * d + .06 * np.sin(5 * y)) / .235) * np.exp(-(d / .55) ** 2) * g(y - 12.35, .62) * (1 - sig((z + 1.9) / .12)) * (1 - sig((1.7 - z) / .15))
    return s

X, Y, Z = [np.arange(a, b, H, dtype=np.float32) for a, b in ((-3.7, 4.8), (.02, 14.86), (-3.4, 3.8))]
S = np.empty((len(X), len(Y), len(Z)), np.float32)
from concurrent.futures import ThreadPoolExecutor
def tramo(i):
    g = np.meshgrid(X, Y[i], Z, indexing='ij'); S[:, i, :] = solido(*g)
idx = np.array_split(np.arange(len(Y)), 24)
with ThreadPoolExecutor(4) as ex: list(ex.map(tramo, idx))
log('campo', S.shape)

V, Fc, _, _ = marching_cubes(S, 0, spacing=(H,) * 3); V = V + [X[0], Y[0], Z[0]]; Fc = Fc[:, ::-1]
log('marching', len(Fc))
esc = np.array([1 / H] * 3); org = np.array([X[0], Y[0], Z[0]])
G = [np.gradient(S, H, axis=k).astype(np.float32) for k in range(3)]
def sdf(p): return map_coordinates(S, ((p - org) * esc).T, order=1, mode='nearest')
def grad(p): g = np.stack([map_coordinates(q, ((p - org) * esc).T, order=1, mode='nearest') for q in G], 1); return g
def normal(p): g = grad(p); return g / (np.linalg.norm(g, axis=1, keepdims=True) + 1e-9)
def ajusta(p, n=3):
    for _ in range(n): g = grad(p); p = p - (sdf(p) / np.clip((g * g).sum(1), .1, None))[:, None] * g
    return p

import bpy
from scipy.spatial import ConvexHull
def decima(V, Fc, n):
    bpy.ops.wm.read_factory_settings(use_empty=True); me = bpy.data.meshes.new('m')
    me.vertices.add(len(V)); me.vertices.foreach_set('co', V.astype(np.float32).ravel()); k = len(Fc); me.loops.add(k * 3); me.loops.foreach_set('vertex_index', Fc.astype(np.int32).ravel())
    me.polygons.add(k); me.polygons.foreach_set('loop_start', np.arange(0, k * 3, 3, dtype=np.int32)); me.update(calc_edges=True)
    o = bpy.data.objects.new('m', me); bpy.context.scene.collection.objects.link(o); m = o.modifiers.new('d', 'DECIMATE'); m.ratio = n / k
    e = o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh(); e.calc_loop_triangles()
    v = np.empty(len(e.vertices) * 3, np.float32); e.vertices.foreach_get('co', v); f = np.empty(len(e.loop_triangles) * 3, np.int32); e.loop_triangles.foreach_get('vertices', f)
    return v.reshape(-1, 3).astype(float), f.reshape(-1, 3)
v, f = decima(V, Fc, TRIS); 
def parte(v, f, L):
    """Divide las aristas mas largas que L para que la sombra por vertice no deje vetas en las zonas planas."""
    e = np.sort(np.r_[f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]], 1); u, inv = np.unique(e, axis=0, return_inverse=True); inv = inv.ravel().reshape(3, -1).T
    lg = np.linalg.norm(v[u[:, 0]] - v[u[:, 1]], axis=1) > L; idx = np.full(len(u), -1); idx[lg] = len(v) + np.arange(lg.sum()); v2 = np.r_[v, (v[u[lg, 0]] + v[u[lg, 1]]) / 2]; m = idx[inv]; n = (m >= 0).sum(1); out = [f[n == 0]]
    for k in range(3):
        a, b, c = f[:, k], f[:, (k + 1) % 3], f[:, (k + 2) % 3]; ab, bc, ca = m[:, k], m[:, (k + 1) % 3], m[:, (k + 2) % 3]
        q = (n == 1) & (ab >= 0); out += [np.c_[a, ab, c][q], np.c_[ab, b, c][q]]
        q = (n == 2) & (ca < 0); out += [np.c_[ab, b, bc][q], np.c_[a, ab, bc][q], np.c_[a, bc, c][q]]
    q = n == 3; a, b, c = f[q].T; ab, bc, ca = m[q].T; out += [np.c_[a, ab, ca], np.c_[ab, b, bc], np.c_[ca, bc, c], np.c_[ab, bc, ca]]; return v2, np.concatenate(out)
for _ in range(4): v, f = parte(v, f, .24)
v = ajusta(v, 2); log('decimado', len(f))

# ---------- corte por funcion escalar ----------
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
c32 = lambda p: p.astype(np.float32).T
def lob(p): return np.maximum(F.lobulo(*c32(p)), (9.90 - p[:, 1]) * 4)     # debajo de la punta no hay bulto
piezas = {}; CURVAS = {}
def pon(nombre, m, n=None, **k):
    v, f = m; n = normal(v) if n is None else n
    if (np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]]) * n[f[:, 0]]).sum() < 0: f = f[:, ::-1]
    piezas[nombre] = dict(v=v, f=f, n=n, **k)

_, m = divide((v, f), lambda p: p[:, 1] - .2)
rib, m = divide(m, lambda p: np.maximum(np.maximum(lee(C_RIB, p[:, 0], p[:, 1]), zs(p[:, 1]) - p[:, 2]), (.02 - (lob(p) - np.minimum(F.pulgar(*c32(p)), F.cuerpo(*c32(p)))))))
pul, resto = divide(m, lambda p: F.pulgar(*c32(p)) - np.minimum(F.cuerpo(*c32(p)), lob(p)))
z05, z04 = divide(pul, lambda p: np.maximum(np.maximum(p[:, 0] - x0405(p[:, 1]), 1.0 - p[:, 2]), p[:, 1] - 11.98))
def f_palma(p):
    ytop = np.interp(p[:, 0], [-1, 2], [12.45, 11.9]); sl = lob(p) - F.cuerpo(*c32(p))
    return np.maximum(np.maximum(zs(p[:, 1]) - p[:, 2], p[:, 1] - ytop), -sl)
palma, dorso = divide(resto, f_palma)
from matplotlib.path import Path
C_AB = campo(ABER); DENTRO = np.zeros((HH * 2, WW * 2), np.uint8)
cv2.fillPoly(DENTRO, [np.round(np.stack([(ABER[:, 0] + OX) * E * 2, (OY - ABER[:, 1]) * E * 2], 1)).astype(np.int32)], 1)
C_AB = np.where(DENTRO > 0, -C_AB, C_AB) + .10     # la piel entra .10 debajo del vivo
_, palma = divide(palma, lambda p: lee(C_AB, p[:, 0], p[:, 1]))
XM = (1147.5 - F.CX['palma']) / 100
z07, z08 = divide(palma, lambda p: p[:, 0] - XM)
z02, z01 = divide(dorso, lambda p: p[:, 1] - MUNECA)
for k, q in dict(z01=z01, z02=z02, z06=rib, z04=z04, z05=z05, z07=z07, z08=z08).items(): pon(k, q); log(k, len(q[1]))

# ---------- mapas de altura frente / atras ----------
neg = S < 0; hay = neg.any(2); nz = len(Z)
k1 = nz - 1 - neg[:, :, ::-1].argmax(2); k0 = neg.argmax(2); I, J = np.indices(hay.shape)
def cruce(a, b): s0, s1 = S[I, J, a], S[I, J, np.clip(b, 0, nz - 1)]; return Z[a] + (Z[np.clip(b, 0, nz - 1)] - Z[a]) * (s0 / (s0 - s1 + 1e-9))
ZF = np.where(hay, cruce(k1, k1 + 1), np.nan); ZB = np.where(hay, cruce(k0, k0 - 1), np.nan)
def llena(z):
    from scipy.ndimage import distance_transform_edt
    i = distance_transform_edt(np.isnan(z), return_distances=False, return_indices=True); return z[tuple(i)]
ZF, ZB = llena(ZF), llena(ZB)
def alt(M, x, y): return map_coordinates(M, [(np.asarray(x) - X[0]) / H, (np.asarray(y) - Y[0]) / H], order=1, mode='nearest')
np.savez(SAL + '/alturas.npz', X=X, Y=Y, ZF=ZF, ZB=ZB)

# ---------- barridos ----------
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
def seccion(y, th, inf=0.):
    """Punto de la seccion del cuerpo a la altura y; th=0 derecha, 90 palma."""
    l, r, b, a = [float(F.en(q, y)) for q in (F.CUERPO_L, F.CUERPO_R, F.PERFIL_DORSO, F.PERFIL_PALMA)]; p = 2 / float(F.pe(y)); c, s = np.cos(th), np.sin(th)
    return np.stack([(l + r) / 2 + ((r - l) / 2 + inf) * np.sign(c) * np.abs(c) ** p, np.full_like(th, y), (a + b) / 2 + ((a - b) / 2 + inf) * np.sign(s) * np.abs(s) ** p], 1)

# 03 vivo: un solo lazo continuo (abertura + base)
ab = desplaza(ABER, -.165); ab = ab[ab[:, 1] > .75]
abz = np.stack([ab[:, 0], ab[:, 1], gaussian_filter1d(alt(ZF, ab[:, 0], ab[:, 1]), 6) - .03], 1)
xi, xd = ab[0, 0], ab[-1, 0]
bas = seccion(.2, np.linspace(0, 2 * np.pi, 1601)[:-1], -.10); fr = bas[:, 2] > 1.0
th = np.linspace(0, 2 * np.pi, 1601)[:-1]
cand = np.where(fr & (bas[:, 0] < xi - .42))[0]; ini_i = cand[np.argmax(bas[cand, 0])]; cand = np.where(fr & (bas[:, 0] > xd + .42))[0]; ini_d = cand[np.argmin(bas[cand, 0])]
# derecha -> alrededor por atras -> izquierda (th decrece desde ini_d hasta ini_i)
rec = [(ini_d - k) % 1600 for k in range(((ini_d - ini_i) % 1600) + 1)]
lazo = np.concatenate([abz, bas[rec]]); lazo = remuestrea(np.r_[lazo, lazo[:1]], .02)[:-1]
for _ in range(3): lazo = gaussian_filter1d(lazo, 5, axis=0, mode='wrap')
lazo = remuestrea(np.r_[lazo, lazo[:1]], .09)[:-1]
rad = np.interp(lazo[:, 1], [.2, .8], [.195, .165]); cen = np.stack([np.zeros(len(lazo)), lazo[:, 1] * 0 + .2, np.zeros(len(lazo))], 1)
fuera = np.where((lazo[:, 1] > .5)[:, None], [[0, 0, 1.]], lazo - cen); fuera = gaussian_filter1d(fuera, 3, axis=0, mode='wrap'); fuera[:, 1] *= 0; fuera[:, 2] += 1e-3
m = tubo(lazo, rad, rad, lados=14, cerrado=True, fuera=fuera); piezas['z03'] = dict(v=m[0], f=m[1], n=m[2], uv=m[3]); log('z03', len(m[1]))

def rejilla(a, b): i, j = np.meshgrid(np.arange(a - 1), np.arange(b - 1), indexing='ij'); q = lambda x, y: (x * b + y).ravel(); return np.concatenate([np.stack([q(i, j), q(i + 1, j), q(i + 1, j + 1)], 1), np.stack([q(i, j), q(i + 1, j + 1), q(i, j + 1)], 1)])
def orienta(v, f, n): return f if (np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]]) * n[f[:, 0]]).sum() > 0 else f[:, ::-1]

# 13 forro satinado: lengueta con pliegues + interior de la boca
gx, gy = np.linspace(-1.12, .82, 30), np.linspace(.22, 9.6, 110); GX, GY = np.meshgrid(gx, gy, indexing='ij'); zz = gaussian_filter(alt(ZF, GX, GY), 3)
rng = np.random.default_rng(7); ruido = gaussian_filter(rng.normal(size=GX.shape), (2.1, 9)); ruido /= ruido.std(); ruido2 = gaussian_filter(rng.normal(size=GX.shape), (1.4, 3)); ruido2 /= ruido2.std()
eje = XM + np.interp(GY, [.2, 7.3, 8.1, 8.7, 9.6], [.03, .02, -.14, .16, .45])
zz = zz - .47 + .13 * np.exp(-((GX - eje) / .11) ** 2) + .035 * ruido + .012 * ruido2 - .05 * np.clip((GY - 7.6) / 1, 0, 1)
gv = np.stack([GX, GY, zz], 2); N = np.cross(np.gradient(gv, axis=0), np.gradient(gv, axis=1)); N /= np.linalg.norm(N, axis=2, keepdims=True); N *= np.sign(N[..., 2:]); vv, nn = gv.reshape(-1, 3), N.reshape(-1, 3)
leng = (vv, orienta(vv, rejilla(*GX.shape), nn), nn, np.stack([GX.ravel(), GY.ravel()], 1))
ys_, th = np.linspace(.12, 4.2, 14), np.linspace(0, 2 * np.pi, 97); R_ = np.stack([seccion(y, th, -.13 - .0 * y) for y in ys_]); Ni = np.cross(np.gradient(R_, axis=0), np.gradient(R_, axis=1)); Ni /= np.linalg.norm(Ni, axis=2, keepdims=True) + 1e-9
c_ = R_.mean((0, 1)); Ni *= np.sign(((c_ - R_) * [1, 0, 1] * Ni).sum(2, keepdims=True)); vv, nn = R_.reshape(-1, 3), Ni.reshape(-1, 3); fi = orienta(vv, rejilla(*R_.shape[:2]), nn)
cc = vv[fi].mean(1); fi = fi[~((cc[:, 2] > .8) & (cc[:, 0] > -1.1) & (cc[:, 0] < .8))]
tapa = np.r_[[[0, 4.2, 0]], R_[-1]]; ft = np.stack([np.zeros(96, int), np.arange(1, 97), np.arange(2, 98)], 1); nt_ = np.tile([0, -1., 0], (98, 1))
m = junta([leng, (vv, fi, nn, vv[:, :2]), (tapa, orienta(tapa, ft, nt_), nt_, tapa[:, [0, 2]])]); piezas['z13'] = dict(v=m[0], f=m[1], n=m[2], uv=m[3])

# 09 agujetas
filas = [983, 1105, 1217, 1330, 1440, 1550, 1658]; lz, oj = [], []
def zviv(x, y):  # altura de la cara superior del vivo en la abertura
    d = np.min(np.hypot(lazo[None, :, 0] - np.atleast_1d(x)[:, None], (lazo[None, :, 1] - np.atleast_1d(y)[:, None])) + 9 * (lazo[None, :, 2] < 1), axis=1)
    i = np.argmin(np.hypot(lazo[None, :, 0] - np.atleast_1d(x)[:, None], (lazo[None, :, 1] - np.atleast_1d(y)[:, None])) + 9 * (lazo[None, :, 2] < 1), axis=1)
    return lazo[i, 2] + np.sqrt(np.clip(.165 ** 2 - d ** 2, 0, None)) - (d > .165) * .3
for k, fy in enumerate(filas):
    dy = 97 if k < 6 else 74; ex = 0 if k < 6 else 22
    for lado in (0, 1):
        a = (1083, fy) if lado == 0 else (1226, fy); b = (1178 + ex, fy + dy) if lado == 0 else (1124 - ex, fy + dy + 3)
        a, b = px('palma', [a, b]); s_ = np.linspace(0, 1, 60); xy = a + (b - a) * s_[:, None]; zp = alt(ZF, xy[:, 0], xy[:, 1]); zl = zp.copy()
        dentro = lee(C_AB, xy[:, 0], xy[:, 1]) < .0; zl[dentro] = zp[dentro] - .1
        z_ = np.maximum(zl, zviv(xy[:, 0], xy[:, 1])) + .045
        # La agujeta va tensa: sale del ojillo, se apoya en el vivo y se mete bajo el vivo de enfrente.
        z_fin = zviv(b[:1] + (.10 if lado == 0 else -.10), b[1:])[0] - .165 - (.02 if k < 6 else -.17); z_[s_ > .5] = -9; z_[-1] = z_fin
        pts = np.stack([s_, z_], 1); h_ = ConvexHull(np.r_[pts, [[0, -99], [1, -99]]]).vertices; h_ = np.sort(h_[h_ < len(pts)]); z_ = np.interp(s_, s_[h_], z_[h_])
        cru = .045 * np.exp(-((s_ - .75) / .22) ** 2); z_ = z_ + (cru if lado == 1 else -cru * .8)
        z_[0] -= .05; z_ = gaussian_filter1d(z_, 1.6, mode='nearest'); c = np.c_[xy, z_]
        w = .128 * np.interp(s_, [0, .06, .14, 1], [.55, .85, 1, 1]); lz.append(tubo(c[::2], w[::2], .038, lados=14, p=2.7, tapas=True, fuera=np.tile([0, 0, 1.], (30, 1))))
        # tapa de los extremos
    for ox in (1084, 1225): oj.append(px('palma', [(ox, fy - 2)])[0])
m = junta(lz); piezas['z09'] = dict(v=m[0], f=m[1], n=m[2], uv=m[3])

# fijo: orificios (ojillos de agujeta y ventilacion del pulgar)
def disco(c, r, M=ZF, sube=.008, na=24):
    th = np.linspace(0, 2 * np.pi, na, endpoint=False); rr = [0, .55, 1.]; p = [[c[0], c[1]]] + [[c[0] + r * q * np.cos(t), c[1] + r * q * np.sin(t)] for q in rr[1:] for t in th]; p = np.array(p); v = np.c_[p, alt(M, p[:, 0], p[:, 1]) + sube]
    f = [[0, 1 + i, 1 + (i + 1) % na] for i in range(na)] + sum([[[1 + i, 1 + na + i, 1 + na + (i + 1) % na], [1 + i, 1 + na + (i + 1) % na, 1 + (i + 1) % na]] for i in range(na)], []); n = normal(v); return v, orienta(v, np.array(f), n), n, p
VENT = px('palma', [(1390, 686), (1383, 769)]); m = junta([disco(c, .082) for c in oj] + [disco(c, .088) for c in VENT]); piezas['orificios'] = dict(v=m[0], f=m[1], n=m[2])
def aro(c, R, r): th = np.linspace(0, 2 * np.pi, 29)[:-1]; p = np.stack([c[0] + R * np.cos(th), c[1] + R * np.sin(th)], 1); q = np.c_[p, alt(ZF, p[:, 0], p[:, 1])]; return tubo(q, r, r, lados=8, cerrado=True, fuera=normal(q))
m = junta([aro(c, .098, .022) for c in VENT]); piezas['aros'] = dict(v=m[0], f=m[1], n=m[2])

# fijo: hilo (cada puntada es geometria)
def capsulas(c3, n3, paso=.118, lar=.078, r=.0165):
    l = largo(c3); out = []; ks = int(l[-1] // paso)
    for k in range(ks):
        a = (k + .5) * paso; p, q = [np.array([np.interp(a + s * lar / 2, l, c3[:, i]) for i in range(3)]) for s in (-1, 1)]; n = np.array([np.interp(a, l, n3[:, i]) for i in range(3)]); s = np.array([0, .12, .5, .88, 1.]); c = p + (q - p) * s[:, None] + n * (np.array([-.014, .003, .009, .003, -.014]))[:, None]
        out.append(tubo(c, r * np.array([.45, 1, 1.05, 1, .45]), r * np.array([.45, 1, 1.05, 1, .45]), lados=5, fuera=np.tile(n, (5, 1))))
    return out
def sobre(c, M): c = remuestrea(c, .03); p = np.c_[c, alt(M, c[:, 0], c[:, 1])]; return p, normal(p)
OCULTO = lambda c: c[alt(ZF, c[:, 0], c[:, 1]) < 2.02]
hs = []
for c in (ARCO1, ARCO2, desplaza(DIAG, .07), desplaza(DIAG, -.07), desplaza(DIAG_D, .07), desplaza(DIAG_D, -.07), *[desplaza(remuestrea(b, .05), s) for b in (BANDA1, BANDA2) for s in (.07, -.07)]):
    c = remuestrea(np.asarray(c), .03); L_ = F.lobulo(*c32(np.c_[c, alt(ZF, c[:, 0], c[:, 1])])); c = c[(L_ > .06) & (c[:, 1] > .42) & (c[:, 0] > np.interp(c[:, 1], F._Y, F.SIL_L) + .06)]
    if len(c) > 5:
        cort = np.where(np.linalg.norm(np.diff(c, axis=0), axis=1) > .1)[0] + 1
        for t in np.split(c, cort):
            if len(t) > 5: hs += capsulas(*sobre(t, ZF))
c = desplaza(C0405, 0); c = c[c[:, 1] < 11.7]; hs += capsulas(*sobre(desplaza(c, .045), ZF), paso=.1, lar=.062, r=.014)
c = desplaza(RIB_D, .0)[12:-18]; k_ = desplaza(RIB_I, 0)[12:-18]; hs += capsulas(*sobre(c * .80 + k_ * .20, ZF), paso=.108, lar=.068, r=.014)
q = piezas['z04']['v'].astype(np.float32); dif = np.abs(F.pulgar(*q.T) - F.cuerpo(*q.T)); q = q[(dif < .05) & (q[:, 2] < .35) & (q[:, 1] < 10.75) & (q[:, 1] > 5.45)]
yb = np.arange(5.45, 10.75, .1); q = np.array([np.r_[np.median(q[np.abs(q[:, 1] - y) < .09], 0)[[0]], y, np.median(q[np.abs(q[:, 1] - y) < .09], 0)[2]] for y in yb if (np.abs(q[:, 1] - y) < .09).any()]); q = gaussian_filter1d(q, 2.5, axis=0, mode='nearest')
n_ = normal(ajusta(q)); t_ = np.gradient(q, axis=0); t_ /= np.linalg.norm(t_, axis=1, keepdims=True); lat = np.cross(t_, n_); lat *= np.sign(-lat[:, 2:]); q = ajusta(q + lat * .10, 4); q = remuestrea(gaussian_filter1d(q, 1.5, axis=0, mode='nearest'), .05); hs += capsulas(ajusta(q), normal(q))
th = np.linspace(np.pi * 1.0, 2 * np.pi, 500); c3 = ajusta(seccion(4.93, th, .05), 4); c3 = c3[c3[:, 2] < -.08]; hs += capsulas(c3, normal(c3))
m = junta(hs); piezas['hilo'] = dict(v=m[0], f=m[1], n=m[2]); log('hilo', len(hs), 'puntadas', len(m[1]))

# fijo: ovalo de hule
ce, ax, bx = np.array([-.025, 2.60]), 2.15, 1.035; rr = np.r_[np.linspace(0, .93, 16), .955, .975, .99, 1.0, 1.0]; hz = np.r_[np.full(16, .085), .083, .074, .056, .03, -.05]; na = 120; th = np.linspace(0, 2 * np.pi, na, endpoint=False)
p = np.stack([ce[0] + ax * rr[:, None] * np.cos(th), ce[1] + bx * rr[:, None] * np.sin(th)], 2); zb = alt(gaussian_filter(ZB, 2), p[..., 0], p[..., 1]) - hz[:, None]; gv = np.concatenate([p, zb[..., None]], 2)
gv = np.concatenate([gv, gv[:, :1]], 1); N = np.cross(np.gradient(gv, axis=0), np.gradient(gv, axis=1)); N[:2] = N[2:3]; N /= np.linalg.norm(N, axis=2, keepdims=True) + 1e-9; N *= np.sign(-N[..., 2:] + 1e-6); vv, nn = gv.reshape(-1, 3), N.reshape(-1, 3)
fo = rejilla(*gv.shape[:2]); fo = fo[np.linalg.norm(np.cross(vv[fo[:, 1]] - vv[fo[:, 0]], vv[fo[:, 2]] - vv[fo[:, 0]]), axis=1) > 1e-7]
piezas['ovalo'] = dict(v=vv, f=orienta(vv, fo, nn), n=nn, uv=np.stack([.5 - (vv[:, 0] - ce[0]) / (2 * ax), .5 + (vv[:, 1] - ce[1]) / (2 * bx)], 1))

# calcomanias: parches que siguen la piel; el recorte lo da la mascara
def parche(v, x0, y0, x1, y1, M, sig, sube=.014, paso=.15):
    (a, d), (b, c) = px(v, [(x0, y0), (x1, y1)]); nx, ny = int((b - a) / paso) + 2, int((d - c) / paso) + 2; GX, GY = np.meshgrid(np.linspace(a, b, nx), np.linspace(c, d, ny), indexing='ij')
    vv = np.c_[GX.ravel(), GY.ravel(), alt(gaussian_filter(M, 1), GX, GY).ravel()]; nn = normal(vv); vv = vv + nn * sube; u = (GX.ravel() - a) / (b - a); return dict(v=vv, f=orienta(vv, rejilla(nx, ny), nn), n=nn, uv=np.stack([u if sig > 0 else 1 - u, (GY.ravel() - c) / (d - c)], 1))
CAJAS = dict(z11=('palma', 1010, 478, 1290, 622), z10=('palma', 1282, 1168, 1394, 1664), caballero=('dorso', 176, 516, 624, 980), z12=('dorso', 176, 516, 624, 980))
for k, c in CAJAS.items(): piezas[k] = parche(*c, ZF if c[0] == 'palma' else ZB, 1 if c[0] == 'palma' else -1, sube=.014 if k != 'z12' else .017)
pickle.dump(piezas, open(SAL + '/piezas.pkl', 'wb')); log('total triangulos', sum(len(p['f']) for p in piezas.values()), {k: len(p['f']) for k, p in piezas.items()})
