"""Construye las piezas del protector y las guarda en carpeta/piezas.pkl. uso: construir.py carpeta [paso]"""
import sys; sys.path.insert(0, __file__.rsplit('/', 1)[0])
from taller import *
from scipy.interpolate import PchipInterpolator
import silueta as F
SAL = sys.argv[1]; PASO = float(sys.argv[2]) if len(sys.argv) > 2 else .165; piezas = {}; HILO = {}
def cose(zona, ps): HILO.setdefault(zona, []).extend(ps)

# ---------- cuerpo ----------
PI = F.sobre_pierna(.05); PI3 = F.superficie(*PI.T)
_f = lambda a: np.stack([np.interp(np.linspace(0, len(a) - 1, len(a) * 12), np.arange(len(a)), a[:, k]) for k in range(3)], 1); BORDES = _f(PI3); BORDES = np.r_[BORDES, BORDES * [-1, 1, 1]]; ARB = cKDTree(BORDES)
suave_ = lambda t: np.clip(t, 0, 1) ** 2 * (3 - 2 * np.clip(t, 0, 1)); redondo = lambda d, D: np.sqrt(1 - (1 - np.clip(d / D, 0, 1)) ** 2)
ruido_ = np.random.default_rng(11); _q = gaussian_filter(ruido_.normal(size=(90, 160)), (2.2, 2.6)); _q /= _q.std()
def ruido(t, h): return map_coordinates(_q, [t / .25 + 2, h / .22 + 80], order=3, mode='nearest')
TE = .08      # grueso del borde, ya cosido: por atras el ribete es una linea delgada
def perfil(t, h, S):
    """Cuanto se hunde la cara de afuera cerca de los bordes y donde queda la de adentro."""
    dl = ARB.query(S)[0]; da = np.clip(t - F.T_ALTO, 0, None); dr = np.clip(S[:, 2] - F.Z_FIN, 0, None) + 9 * (t > F.TC); fin = np.clip((F.TMAX - t) / 3.2, 0, 1); chico = np.interp(t, [15, 18.2, 20.2], [1, .62, .2])
    rl, ra, rr = redondo(dl, 1.05 * chico), redondo(da, .75), redondo(dr, .65); hund = ((np.interp(t, [6.8, 9.5], [.14, .11]) * chico * (1 - rl)) ** 2 + (.15 * (1 - ra)) ** 2 + (.07 * (1 - rr)) ** 2) ** .5
    te = TE + .10 * np.exp(-(da / .5) ** 2); grueso = np.interp(t, [0, 9, 12, 15.5, 18, 19.5], [1.0, 1.05, 1.08, .92, .56, .26]); r = np.minimum(np.minimum(redondo(dl, 1.25 * chico), redondo(da, 1.0)), redondo(dr, .9)); return hund, (hund + te) * (1 - r) + np.maximum(grueso, te + hund) * r, rl
def costura(h): a = np.abs(h); return -.075 * np.exp(-(h / .024) ** 2) + .026 * np.exp(-((a - .075) / .034) ** 2) - .030 * np.exp(-((a - .155) / .028) ** 2) + .026 * np.exp(-((a - .235) / .045) ** 2)      # surco fino, dos lomos, y las puntadas hundidas en su canal
fuera_punta = lambda t: (1 - np.exp(-((t - F.T_BASE) / 1.3) ** 4)) * np.clip((t - F.T_ALTO - .165) / .165, 0, 1)      # en la punta y bajo el ribete de arriba la costura se empareja con la piel: hacia muescas en la orilla y asomaba entre lo rojo
def cara(t, h, lado):
    S = F.superficie(t, h); N = F.normal(t, h); hund, hondo, rl = perfil(t, h, S)
    if lado > 0:
        return S + N * (-hund + costura(h) * fuera_punta(t) + (.006 * ruido(t, h)) * np.clip(rl, 0, 1))[:, None]
    return S - N * (hondo + .8 * costura(h) * np.clip((t - F.T_ALTO - .165) / .165, 0, 1) - .012 * ruido(t + 3, h * .9 + 1))[:, None]
def malla(paso, finas):
    ts = np.r_[np.arange(F.T_ALTO, F.T_FIN, paso), F.T_FIN]; w = np.arange(finas[-1] + paso * .7, F.HMAX, paso * 1.05); hs = np.r_[-w[::-1], -np.array(finas[::-1]), 0, finas, w]; T, H_ = np.meshgrid(ts, hs, indexing='ij'); v = np.stack([T.ravel(), H_.ravel()], 1); f = rejilla(len(ts), len(hs))
    m, _ = divide((v, f), lambda p: np.abs(p[:, 1]) - F.h_lim(p[:, 0]) + .02); m, _ = divide(m, lambda p: F.g_pierna(F.superficie(*p.T))); m, _ = divide(m, lambda p: F.Z_FIN - F.superficie(*p.T)[:, 2] - 9 * (p[:, 0] > F.TC)); return m
def limpia_mallas(v, f):      # quita triangulos sin area que deja el corte
    a = np.linalg.norm(np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]]), axis=1); return f[a > 1e-7]
def relaja(v, f, n=8):
    """Alisa la malla sin mover su orilla: donde la curva cierra mas que el grueso, la cara de adentro se doblaba sobre si misma y abria rendijas."""
    from scipy.sparse import coo_matrix
    e = np.r_[f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]]; A = coo_matrix((np.ones(2 * len(e)), (np.r_[e[:, 0], e[:, 1]], np.r_[e[:, 1], e[:, 0]])), (len(v), len(v))).tocsr(); r, q = A.nonzero(); w = np.asarray(A[r, q]).ravel(); fijo = np.zeros(len(v), bool); fijo[r[w < 1.5]] = True; fijo |= ARB.query(v)[0] < .25; g = np.asarray(A.sum(1)).ravel() + 1e-9; v = v.copy()
    for _ in range(n): m = (A @ v) / g[:, None]; v[~fijo] = .5 * v[~fijo] + .5 * m[~fijo]
    return v
def sin_dobleces(p, v, f):
    """Quita las astillas del corte que quedaron volteadas junto a la orilla; las tapa el ribete."""
    orilla_ = ARB.query(v)[0] < .35
    for _ in range(3): n = normales(v, f); g = U(np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]])); f = f[((g[:, None] * n[f]).sum(2).min(1) > .1) | (np.abs(p[f][:, :, 1]).max(1) < .3) | ~orilla_[f].all(1)]
    return f
p, f = malla(PASO, [.016, .038, .072, .108, .135, .155, .175, .205, .245, .32, .42]); v = cara(*p.T, 1); f = limpia_mallas(v, f); f = sin_dobleces(p, v, orienta(v, f, F.normal(*p.T))); n = normales(v, f); denso = lambda v, n, f: (np.r_[v, v[f].mean(1), (v[f] + v[np.roll(f, 1, 1)]).reshape(-1, 3) / 2], U(np.r_[n, n[f].mean(1), (n[f] + n[np.roll(f, 1, 1)]).reshape(-1, 3) / 2])); PIEL = denso(v, n, f); log('piel', len(f))
der = p[f][:, :, 1].mean(1) < 0
for k, m in (('z01', der), ('z02', ~der)): u, i = np.unique(f[m], return_inverse=True); piezas[k] = dict(v=v[u], f=i.reshape(-1, 3), n=n[u])
p, f = malla(PASO * 1.6, [.03, .085, .165, .28]); v = cara(*p.T, -1); f = limpia_mallas(v, f); v = relaja(v, f); f = sin_dobleces(p, v, orienta(v, f, -F.normal(*p.T))); u, f = np.unique(f, return_inverse=True); v, f = v[u], f.reshape(-1, 3); piezas['z09'] = pieza(v, f); PIEL = [(cKDTree(a), a, b) for a, b in (PIEL, denso(v, piezas['z09']['n'], piezas['z09']['f']))]; log('forro', len(f))

# ---------- vivos ----------
def borde(t, h):
    """Centro del canto cosido, y normal de la piel."""
    S = F.superficie(t, h); N = F.normal(t, h); hund, hondo, _ = perfil(t, h, S); return S - N * ((hund + hondo) / 2)[:, None], N, (hondo - hund) / 2
def seccion_vivo(a0, a1, half, por_dentro=.45):
    """Ribete doblado: labio junto a la piel, surco de la costura y rollo. Por dentro casi no lleva labio: visto por atras es un cordon parejo."""
    w = a1 - a0; lab, r = a0 + .30 * w, .70 * w; q = [(a0, half - .05), (a0 + .02, half + .022), (a0 + .15 * w, half + .042), (lab - .03, half + .022), (lab, half - .022), (lab + .04, half + .026), (lab + .33 * r, half + .050), (lab + .66 * r, half * .9 + .026), (lab + .92 * r, half * .5), (a1, 0)]
    q = np.array(q); d = q * [1, -1]; d[:, 0] = np.where(d[:, 0] < .02, .02 + (d[:, 0] - .02) * por_dentro, d[:, 0]); return np.r_[q, d[::-1][1:]], np.array([lab, half - .012])
ROJAS = []
def vivo(c, E, N, half, a0, a1, tapa=3, paso_=.2, pts=True, chico=.15, por_dentro=.45, fin=0):
    """fin: largo en el que la punta se redondea, si no va escondida bajo otro ribete."""
    secs = np.stack([seccion_vivo(a0, a1, h, por_dentro)[0] for h in half]); surco = np.stack([seccion_vivo(a0, a1, h)[1] for h in half])
    # el labio se asienta sobre la piel (y sobre el forro): sin asomarse a ratos ni flotar
    alza = .035 * np.clip((2.4 - np.abs(c[:, 0])) / .8, 0, 1) * (c[:, 1] < 3)      # cerca de la trabilla la piel es delgada y se asomaba por el surco
    for lado, (ar, pv, pn) in zip((1, -1), PIEL):
        dl = []
        for i, meta in ((0, -.03), (1, .016), (2, .042), (3, .036), (4, .020)) if lado > 0 else ((0, -.05), (1, .028), (2, .046), (3, .050), (4, .044)):
            j = i if lado > 0 else 18 - i; x = c + E * secs[:, j, :1] + N * secs[:, j, 1:]; k = ar.query(x)[1]; d = np.clip(meta + alza - ((x - pv[k]) * pn[k]).sum(1), -.12, .16); d = gaussian_filter1d(np.maximum(d, gaussian_filter1d(d, 1.5)), 1); secs[:, j, 1] += lado * d; dl.append(d)
        for i, w in ((5, .6), (6, .25)): secs[:, i if lado > 0 else 18 - i, 1] += lado * w * dl[-1]
        if lado > 0: surco[:, 1] += dl[-1]
    if fin: l = largo(c); w = 1 - np.clip(np.minimum(l, l[-1] - l) / fin, 0, 1); w = 1 - np.sqrt(1 - w * w); secs[..., 1] *= (1 - .72 * w)[:, None]; secs[..., 0] = np.minimum(secs[..., 0], (a1 - .55 * fin * w)[:, None])
    e = redondea(len(c), tapa, chico) if tapa and not fin else None; piezas.setdefault('_vivo', []).append(barre(c, E, N, secs, esc=e))
    if pts:
        g = surco; cs = c + E * g[:, :1] + N * g[:, 1:]; k = 6 if fin else max(tapa, 2); ROJAS.extend(puntadas(cs[k:-k], N[k:-k], paso_, .105, .0145))
def remues(c, N, h, paso, fin=0):
    l = largo(c); u = np.linspace(0, l[-1], int(l[-1] / paso) + 1); p = fin * np.array([0, .06, .22, .48, 1]); u = np.r_[p, u[(u > fin * 1.3) & (u < l[-1] - fin * 1.3)], l[-1] - p[::-1]] if fin else u; g = lambda a: np.stack([np.interp(u, l, a[:, k]) for k in range(a.shape[1])], 1); return g(c), U(g(N)), g(h[:, None])[:, 0]
# arriba
lim = F.HMAX; hh = np.linspace(0, lim, 1500); z_ = F.superficie(np.full(1500, F.T_ALTO), hh)[:, 2]; HR = float(np.interp(-F.Z_FIN - .0, -z_[600:], hh[600:])); hh = np.linspace(-HR - .25, HR + .25, 1200); tt = np.full(1200, F.T_ALTO); c, N, half = borde(tt, hh); c, N, half = remues(c, N, half, .16, .14); E = U(np.cross(N, np.gradient(c, axis=0))); E *= np.sign(E[:, 1:2]); vivo(c, E, N, half, -.14, .27, fin=.14)
# caderas, por atras: baja recto, de abajo del ribete de arriba al de la pierna
for s in (1, -1):
    ts = np.linspace(F.T_ALTO - .02, PI[0, 0] + .02, 200); hs = np.array([np.interp(-F.Z_FIN, -F.superficie(np.full(400, t), np.linspace(11, F.HMAX, 400))[:, 2], np.linspace(11, F.HMAX, 400)) for t in ts]); c, N, half = borde(ts, s * hs); c[:, 1] = np.interp(np.arange(200), [0, 199], [F.Y_ALTO - .11, c[-1, 1] - .07]); c, N, half = remues(c, N, half, .13, .13); E = U(np.cross(N, np.gradient(c, axis=0))); E *= np.sign(-E[:, 2:3]); vivo(c, E, N, half + .016, -.13, .25, fin=.13)
# piernas: una tira por lado, de la cadera a la punta; sigue derecho y se acaba dentro de la trabilla
for s in (1, -1):
    c, N, half = borde(*(PI * [1, s]).T); T = U(c[-1] - c[-8]); k = np.linspace(.03, .5, 16)[:, None]; c, N, half = np.r_[c, c[-1] + T * k], np.r_[N, np.repeat(N[-1:], 16, 0)], np.r_[half, np.repeat(half[-1:], 16)]
    c, N, half = remues(c, N, half, .13, .10); k = np.abs(c[:, 0]) < 2.2; q = gaussian_filter1d(c, 2, axis=0, mode='nearest'); c[k] = q[k]; T = U(np.gradient(c, axis=0)); E = U(np.cross(N, T)); m = len(c) // 3; E *= 1 if F.g_pierna(c[m:m + 1] + E[m] * .1)[0] > F.g_pierna(c[m:m + 1])[0] else -1; vivo(c, E, N, half, -.21, .075, por_dentro=.24, fin=.10)
piezas['z03'] = une(piezas.pop('_vivo'))
for k in ('z01', 'z02'): q = piezas[k]; d = ARB.query(q['v'])[0]; q['v'] = q['v'] - q['n'] * (.06 * np.clip(1 - d / .30, 0, 1) * np.clip((2.6 - np.abs(q['v'][:, 0])) / .8, 0, 1) * (q['v'][:, 1] < 3))[:, None]      # junto a la trabilla la piel se mete bajo el ribete
q = piezas['z09']; d = ARB.query(q['v'])[0]; q['v'] = q['v'] - q['n'] * (.075 * np.clip(1 - d / .34, 0, 1))[:, None]      # la orilla del forro se mete bajo el ribete
log('vivos', len(piezas['z03']['f']))

# ---------- costura del centro ----------
def sobre_piel(t, h, lado=1): v = cara(t, h, lado); return v, F.normal(t, h) * lado
for s in (1, -1):
    t = np.linspace(F.T_ALTO + .24, F.T_FIN - .25, 700); cose('frente-izquierdo' if s > 0 else 'frente-derecho', puntadas(*(lambda p, n: (p - n * (.004 + .016 * (1 - fuera_punta(t)))[:, None], n))(*sobre_piel(t, np.full(700, s * .155))), .155, .112, .026)); cose('forro', puntadas(*sobre_piel(t, np.full(700, s * .165), -1), .23, .11, .0145))

# ---------- ovalo de hule ----------
from scipy.interpolate import LinearNDInterpolator
OV, OA, OB = np.array([0, 11.42]), 2.275, 1.095
_t, _h = [a.ravel() for a in np.meshgrid(np.linspace(F.T_Y(13.4), F.T_Y(9.4), 70), np.linspace(-3.4, 3.4, 110), indexing='ij')]; _S = F.superficie(_t, _h); _S = _S - F.normal(_t, _h) * perfil(_t, _h, _S)[0][:, None]; ZF = LinearNDInterpolator(_S[:, :2], _S[:, 2])
def frente(p): e = .02; z = lambda dx, dy: ZF(p[:, 0] + dx, p[:, 1] + dy); return np.c_[p, z(0, 0)], U(np.stack([-(z(e, 0) - z(-e, 0)) / (2 * e), -(z(0, e) - z(0, -e)) / (2 * e), np.ones(len(p))], 1))
rr = np.r_[np.linspace(0, .93, 11), .955, .975, .99, 1.0, 1.0]; hz = np.r_[np.full(11, .085), .083, .074, .056, .03, -.05]; na = 96; th = np.linspace(0, 2 * np.pi, na + 1); q = np.stack([OV[0] + OA * rr[:, None] * np.cos(th), OV[1] + OB * rr[:, None] * np.sin(th)], 2); v, n = frente(q.reshape(-1, 2)); v = v + n * np.repeat(hz, na + 1)[:, None]
g = v.reshape(len(rr), na + 1, 3); n = np.cross(np.gradient(g, axis=0), np.gradient(g, axis=1)); n[:2] = n[2:3]; n = U(n).reshape(-1, 3); n *= np.sign(n[:, 2:] + 1e-6); f = limpia_mallas(v, rejilla(len(rr), na + 1)); piezas['ovalo'] = dict(v=v, f=orienta(v, f, n), n=n, uv=np.stack([.5 + (q[..., 0].ravel() - OV[0]) / (2 * OA), .5 + (q[..., 1].ravel() - OV[1]) / (2 * OB)], 1)); log('ovalo')

# ---------- correas de las piernas (lado izquierdo, +x; el otro es su espejo) ----------
# De frente la correa se ve de la mitad de su ancho porque esta girada: su orilla de adelante queda hacia afuera y se le ve la cara de adentro, lisa.
# La hebilla y el remate van por la cara de afuera, a la sombra de la correa: de frente no se ven, de lado y por atras si.
EJE = curva([(0, -.13, -3.53), (.80, .05, -3.47), (1.50, .58, -3.22), (2.20, 1.23, -2.97), (2.75, 1.66, -2.86), (3.45, 2.27, -2.82), (4.05, 2.90, -2.83), (4.55, 3.52, -2.85), (5.00, 4.20, -2.88), (5.42, 4.95, -2.91), (5.78, 5.70, -2.94), (6.02, 6.35, -2.96), (6.14, 7.0, -2.98), (6.18, 7.78, -3.0)], 900, .001)[::-1]
_ab = np.interp(EJE[:, 1], [2.9, 4, 5, 5.4, 6, 6.4, 7, 7.3], [0, .02, .07, .11, .08, .09, .12, .13]); EJE = np.c_[EJE[:, 0] - _ab, EJE[:, 1:]]      # bajo la lengueta la correa se mete lo que ella abulta: de frente la orilla es una sola curva
EJE = remuestrea(EJE, .02); LS = largo(EJE); LT = LS[-1]
GIRO = 37.; _TE = U(np.gradient(EJE, axis=0)); _TE[-1] = [-1, 0, 0]; _TE = U(gaussian_filter1d(_TE, 6, axis=0, mode='nearest')); _fu = np.cross(_TE, [0, 0, -1.]); _fu[:, 2] = 0; _fu = U(_fu); _be = -np.radians(gaussian_filter1d(np.interp(EJE[:, 0], [0, .8, 2.0, 3.0], [0, 5, GIRO - 1, GIRO]) * np.interp(EJE[:, 1], [6.5, 7.7], [1, .4]), 20, mode='nearest')); _WE = np.array([0, 0, -1.]) * np.cos(_be)[:, None] + _fu * np.sin(_be)[:, None]      # arriba, donde va cosida, se acuesta contra el costado
_lee = lambda A, s: np.stack([np.interp(s, LS, A[:, k]) for k in range(3)], 1)
def marco(s, w):
    """(s hacia abajo por la correa, w a lo ancho hacia atras) -> punto, normal hacia afuera."""
    T, W = U(_lee(_TE, s)), U(_lee(_WE, s)); return _lee(EJE, s) + W * np.asarray(w)[:, None], U(np.cross(T, W))
_gi = np.tan(-_be) / np.tan(np.radians(GIRO)); en_y = lambda y: np.interp(-np.asarray(y, float), -EJE[:, 1], LS)
ANCHO = .64; TEJ, _k = 1.6, int(round(LT / .16)); s_ = np.arange(_k + 1) * .16; s_[-1] = LT; c, N = marco(s_, 0 * s_); W = _lee(_WE, s_); sec = np.array([(-ANCHO, 0), (-ANCHO + .012, .035), (-ANCHO + .05, .05), (-.35, .052), (0, .052), (.35, .052), (ANCHO - .05, .05), (ANCHO - .012, .035)]); sec = np.r_[sec, -sec]
correa = barre(c, U(W), N, sec, tapas=False); dobla = lambda x, L: L - np.abs(np.mod(x, 2 * L) - L)      # el mapeo va y viene: la textura nunca se sale de su cuadro
correa['uv'] = np.stack([dobla(correa['uv'][:, 0], TEJ), np.tile(sec[:, 0] + ANCHO, len(s_))], 1)

# Placas dibujadas como se ven de lado: (y, q), con q hacia atras desde el centro de la correa. Fuera del ancho de la correa la placa deja de girar y sigue
# paralela al costado: asi de frente solo enseña su canto.
_q = np.linspace(-3, 3, 1201); _pend = -np.tan(np.radians(GIRO)) * (1 - suave_((np.abs(_q) - np.where(_q > 0, .47, .54)) / np.where(_q > 0, .22, .28))); _pend = _pend + .34 * np.clip((_q - .56) / .3, 0, 1) - .07 * np.clip((-_q - .62) / .3, 0, 1); _X = np.cumsum(_pend) * (_q[1] - _q[0]); _X -= np.interp(0, _q, _X)
def plano(d):
    """mapa(y negativa, q) -> punto y normal, separado d (numero o funcion de y, q) hacia afuera de la correa."""
    def m(v, q):
        y = -np.asarray(v, float); s = en_y(y); nu = _lee(_fu, s)
        for _ in range(4): g = np.interp(s, LS, _gi); X = np.interp(q, _q, _X) * g; s = en_y(y - nu[:, 1] * X); nu = U(_lee(_fu, s))
        n = U(nu + np.array([0, 0, 1.]) * (np.interp(q, _q, _pend) * g)[:, None]); return _lee(EJE, s) + nu * X[:, None] + np.array([0, 0, -1.]) * np.asarray(q)[:, None] + n * np.broadcast_to(d(y, q) if callable(d) else d, y.shape)[:, None], n
    return m
def contorno(q, d, mapa, sube, paso=.15, abierto=None, **k):
    """Puntadas a la distancia d de la orilla de una placa."""
    l = mete(q, d); l = np.r_[l, l[:1]]
    if abierto is not None: ok = abierto(l); i = np.argmax(~ok) if (~ok).any() else 0; l = np.roll(l[:-1], -i, 0); ok = np.roll(ok[:-1], -i); l = l[ok]
    p, n = mapa(*remuestrea(l, .03).T); return puntadas(p + n * sube, n, paso, **k)
P04, alma = [], []; FINO = ((0, 0), (.008, .6), (.022, 1.)); CANTO = ((0, 0), (.012, .4), (.04, .72), (.09, 1.))
# lengueta: piel por fuera, alma roja en medio hasta Y_ROJO (de frente es la orilla roja y recta) y piel por dentro. Es una hoja lisa propia, sin la vuelta
# de la correa: sale de en medio del ribete, de frente sigue la misma curva que la correa y hacia atras se recuesta sobre ella. Se dibuja en (-y, -z).
Y_L, Y_ROJO, Y_PUNTA = 8.12, 5.95, 3.45; zf = lambda y: -1.36 - .43 * (7.2 - y); zr = lambda y: -3.70 - .30 * (7.2 - y)
_of = PchipInterpolator([3.0, 3.6, 4.2, 4.8, 5.4, 6.0, 6.4, 6.7, 7.0, 7.3, 8.2], [4.73, 5.17, 5.57, 5.95, 6.28, 6.51, 6.59, 6.61, 6.61, 6.59, 6.58])      # su orilla de afuera, vista de frente
alto_t = lambda y: .055 + .145 * (.15 + .85 * suave_((y - 4.0) / 1.5)); recuesta = lambda y: np.interp(y, [3.5, 6.8], [.40, .02])
def hoja(d):
    def pt(y, z): return np.stack([_of(y) - alto_t(y) - recuesta(y) * np.clip(zf(np.maximum(y, 4.6)) - z, -.2, None), y, z], 1)
    def m(v, w):
        y, z, e = -np.asarray(v, float), -np.asarray(w, float), .02; n = U(np.cross(pt(y + e, z) - pt(y - e, z), pt(y, z + e) - pt(y, z - e))); n *= np.sign(n[:, :1]); return pt(y, z) + n * np.broadcast_to(d(y, z) if callable(d) else d, y.shape)[:, None], n
    return m
forma = lambda y0, y1, r: suaviza_poligono([(-y0, -zf(y0)), (-y0, -zr(y0)), (-y1, -zr(y1)), (-y1, -zf(y1))], [.05, .05, r, r], .1)
QT = forma(Y_L, Y_PUNTA, .86); TAB = hoja(lambda y, z: alto_t(y) - .013); P04.append(placa(QT, TAB, .026, perfil=((0, 0), (.03, .3), (.08, .7), (.15, 1.)), bulto=lambda v, q, d: .016 * redondo(d - .17, .8) - .02 * np.exp(-((d - .16) / .035) ** 2), celda=.3)); cose('r_', contorno(QT, .16, TAB, .005, .165, lambda l: l[:, 0] > -7.9, r=.017, lar=.11))
QJ = mete(forma(Y_L, Y_ROJO, .05), .012); alma.append(placa(QJ, hoja(.102), .14, perfil=((0, 0), (.01, .5), (.03, .82), (.06, 1.)), celda=.45)); QB = mete(forma(Y_ROJO - .01, Y_PUNTA + .02, .84), .02); P04.append(placa(QB, hoja(lambda y, z: alto_t(y) / 2), lambda v, q: alto_t(-v) - .03, perfil=FINO, celda=.3))
P04.append(placa(mete(forma(Y_L, Y_ROJO - .25, .3), .002), hoja(.015), .03, perfil=FINO, celda=.6))
# parche liso de adentro, donde nace la correa: tapa su punta, a escuadra
q_ = lambda y, z: (-y, float(np.interp(-y, -EJE[:, 1], EJE[:, 2])) - z)
QI = suaviza_poligono([q_(7.95, -1.47), q_(7.95, -3.58), q_(6.05, -3.54), q_(6.05, -1.62)], [.12, .16, .10, .10], .05); INT = lambda v, q: (lambda p, n: (p, -n))(*plano(lambda y, q: np.interp(q, [-1.05, -.66], [-.005, -.085]))(v, q)); P04.append(placa(QI, INT, .10, perfil=CANTO, bulto=lambda v, q, d: -.02 * np.exp(-((d - .16) / .035) ** 2), celda=.34)); cose('l_', contorno(QI, .16, INT, .05 - .008, .15))
# remate cosido de la correa, a escuadra
QR = suaviza_poligono([(-3.12, -.48), (-3.12, 1.42), (-.86, 1.40), (-.86, -.48)], .07, .05); REM = plano(lambda y, q: .050 + .028 * suave_((q + .45) / .35)); P04.append(placa(QR, REM, .055, perfil=CANTO, bulto=lambda v, q, d: .022 * redondo(d - .15, .4) - .022 * np.exp(-((d - .14) / .035) ** 2), celda=.3)); cose('r_', contorno(QR, .14, REM, .0275 + .004, .165, r=.017, lar=.11))
# hebilla: marco de plastico acostado sobre la correa, con la cinta que sale de la lengueta y llena su hueco
gira = lambda q, a, cen: q @ np.array([[np.cos(a), np.sin(a)], [-np.sin(a), np.cos(a)]]) + cen; CH, AH = np.array([-3.34, .72]), np.radians(15)
def aro_hebilla(): q = gira(suaviza_poligono([(-.38, -.56), (-.38, .56), (.38, .56), (.38, -.56)], .10, .05, .2), AH, CH); p, n = plano(.175)(*q.T); T = np.roll(p, -1, 0) - np.roll(p, 1, 0); return barre(p, U(np.cross(n, T)), n, anillo(.088, .05, 5, 12), cerrado=True)
heb = aro_hebilla(); piezas['hebillas'] = une([heb, espejo(heb)])
cinta = placa(gira(suaviza_poligono([(-.62, -.50), (-.62, .50), (.36, .50), (.36, -.50)], .04, .04), AH, CH), plano(.115), .06, perfil=FINO, celda=.3); cinta['uv'] = cinta['uv'] - cinta['uv'].min(0); piezas['z05'] = une([m for p_ in (correa, cinta) for m in (p_, espejo(p_))])
alma = une(alma); piezas['z03'] = une([dict(piezas['z03'], uv=None), alma, espejo(alma)])

# trabilla de la punta: abraza la correa y la punta de la copa
ce, _n = marco(np.array([LT]), np.zeros(1)); W0 = U(_WE[-1]); N0 = _n[0]; a = .78
from scipy.spatial import ConvexHull
q = np.concatenate([piezas[k]['v'] for k in ('z05', 'z03')]); q = q[(np.abs(q[:, 0]) < a - .04) & (q[:, 2] < -2.05)] - ce; q = np.stack([q @ W0, q @ N0], 1); q = q[(np.abs(q[:, 1]) < 1.85) & (np.abs(q[:, 0]) < 1.9)]; q = q[ConvexHull(q).vertices]; q = suaviza_poligono(mete(q, -.05), .09, .10, .2); p = ce + W0 * q[:, :1] + N0 * q[:, 1:]; T = np.roll(p, -1, 0) - np.roll(p, 1, 0); X = np.tile([1., 0, 0], (len(p), 1)); fu = U(np.cross(X, T)); fu *= np.sign((fu * (p - p.mean(0))).sum(1).mean())
sec = np.array([(-a, 0), (-a + .02, .04), (-a + .06, .052), (-a + .12, .032), (-a + .17, .05), (-a + .23, .034), (-a + .30, .056), (-.2, .062)]); sec = np.r_[sec, (sec * [-1, 1])[::-1], [(a - .03, -.045), (.2, -.05), (-.2, -.05), (-a + .03, -.045)]]; P04c = barre(p, X, fu, sec, cerrado=True)
TRA = [P04c]
for x in (-a + .12, -a + .23, a - .12, a - .23): cl = np.r_[p, p[:1]]; fl = np.r_[fu, fu[:1]]; cose('_tra', puntadas(cl + X[:1] * x + fl * .030, fl, .14, .09, .0145))
piezas['z04'] = une([m for p_ in P04 for m in (p_, espejo(p_))] + TRA); log('correas')

# ---------- espalda: resorte ----------
# Va cosido por encima del ribete de atras y llega hasta su orilla: visto justo por atras lo tapa, y de lado el ribete se ve completo.
YB0, YB1, XB = 7.625, 14.49, 6.90; zb = lambda x: -5.13 + .265 * (np.abs(np.asarray(x, float)) / XB) ** 2.2; dzb = lambda x: .265 * 2.2 / XB * (np.abs(x) / XB) ** 1.2 * np.sign(x)
_yp = np.linspace(YB0, YB1, 30); _xp = np.array([np.interp(-F.Z_FIN, -S[:, 2], S[:, 0]) for S in (F.superficie(np.full(500, float(F.T_Y(y))), np.linspace(10, F.HMAX, 500)) for y in np.clip(_yp, 7.5, 14.2))]) - .055; tira_ = lambda x, y: x * (1 + (np.interp(y, _yp, _xp) / XB - 1) * np.clip((np.abs(x) - 3) / 3, 0, 1))      # hasta donde llega
# costillas de verdad por fuera, en fase con las de resorte.webp (una cada COS); por dentro va lisa
COS = .19; LR = 8 * COS; yy = np.arange(np.ceil((YB0 + .26) / COS), np.floor((YB1 - .32) / COS) + 1) * COS; costillas = [(y + q * COS, .012 + .088 * a) for y in yy[:-1] for q, a in ((0, 0), (.14, .8), (.4, 1), (.86, .8))]; hem = lambda y0, sg, w: [(y0, 0), (y0 + sg * .012, .05), (y0 + sg * .05, .078), (y0 + sg * w * .6, .088), (y0 + sg * (w - .03), .076), (y0 + sg * w, .046)]
cara_ = np.array(hem(YB0, 1, .22) + costillas + hem(YB1, -1, .28)[::-1]); dentro = np.array(hem(YB0, 1, .22) + [(y, .056) for y in np.arange(np.ceil((YB0 + .3) / LR), (YB1 - .36) / LR) * LR] + hem(YB1, -1, .28)[::-1]); sec = np.r_[cara_, (dentro * [1, -1])[::-1][1:-1]]
def resorte(s):
    x = np.r_[.13, .8, LR, 2.3, 2 * LR, 3.8, 3 * LR, 5.3, 4 * LR, XB - np.array([.58, .34, .11, .055, .015, 0])]; c = np.stack([s * x, 0 * x, zb(x)], 1); N = U(np.stack([s * dzb(x), 0 * x, -np.ones(len(x))], 1)); e = np.ones((len(x), 2)); e[-6:, 1] = [.5, .42, .34, .32, .30, .25]; e[:4, 1] = .85
    baja = .10 * (1 - np.sqrt(1 - np.clip((x - XB + .11) / .11, 0, 1) ** 2)); k = np.stack([np.stack([np.clip(sec[:, 0], YB0 + b, YB1 - b), sec[:, 1]], 1) for b in baja]); m = barre(c, np.tile([0, 1., 0], (len(x), 1)), N, k, esc=e); m['uv'] = dobla(np.abs(m['v'][:, :2]), LR)
    m['v'][:, 0] = tira_(m['v'][:, 0], m['v'][:, 1]); return m
piezas['z06'] = une([resorte(s) for s in (1, -1)]); ATRAS = lambda d: lambda x, y: (lambda n: (np.stack([x, y, zb(x)], 1) + n * d, n))(U(np.stack([dzb(x), 0 * x, -np.ones(len(x))], 1)))
for s in (1, -1):
    for y, d in ((YB1 - .40, .098), (YB1 - .54, .098), (YB0 + .30, .092)): x = s * np.linspace(1.05, XB - .55, 300); p, n = ATRAS(d)(x, np.full(300, y)); p[:, 0] = tira_(x, y); k = (np.abs(x) < 1.56) | (np.abs(x) > 2.49); [cose('resorte', puntadas(p[j], n[j], .16, .10, .0145)) for j in (k & (np.abs(x) < 2), k & (np.abs(x) > 2))]

# tiras de piel con perforaciones
FILAS = [13.34, 12.04, 10.74, 9.44, 8.18]; P07 = []; HOYOS = []
def tira(x0, x1, hoyos, largo_):
    q = suaviza_poligono([(x0, YB0 - .05), (x1, YB0 - .05), (x1, YB1 + .03), (x0, YB1 + .03)], .12, .05, .36); cx = (x0 + x1) / 2
    def bulto(x, y, d):
        z = -.020 * np.exp(-((d - .11) / .032) ** 2) + .012 * redondo(d - .15, .25)
        for hx, hy in hoyos: z = z - (.075 * np.exp(-(((x - hx) ** 2 + (y - hy) ** 2) / .085 ** 2) ** 1.3))
        return z
    return q, bulto
def pon_tira(x0, x1, hoyos):
    q, bulto = tira(x0, x1, hoyos, 0); th = np.linspace(0, 2 * np.pi, 14, endpoint=False); ex = np.concatenate([np.stack([hx + r * np.cos(th + r * 9), hy + r * np.sin(th + r * 9)], 1) for hx, hy in hoyos for r in (.03, .06, .09, .125, .17)]); P07.append(placa(q, ATRAS(0), .25, perfil=((0, 0), (.01, .6), (.03, .9), (.06, 1.)), bulto=bulto, celda=.42, extra=ex)); cose('tiras', contorno(q, .11, ATRAS(0), .125 - .008, .15))
for s in (1, -1):
    pon_tira(*sorted((s * .055, s * 1.0)), [(s * .49, y) for y in FILAS]); hs = [(s * 2.03, y) for y in (13.42, 12.13, 10.83, 9.54, 8.26)]; pon_tira(*sorted((s * 1.58, s * 2.47)), hs); HOYOS += hs
    HOYOS += [(s * .49, y) for y in FILAS]
# por dentro, una tira angosta tapa la rendija: sin ella se veia pasar la orilla roja del frente
P07.append(placa(suaviza_poligono([(-.40, YB0 + .15), (.40, YB0 + .15), (.40, YB1 - .04), (-.40, YB1 - .04)], .08, .06, .6), ATRAS(-.34), .06, celda=.6))
piezas['z07'] = une(P07)
def disco(x, y, r, d): th = np.linspace(0, 2 * np.pi, 16, endpoint=False); p = np.r_[[[x, y]], np.stack([x + r * np.cos(th), y + r * np.sin(th)], 1)]; v, n = ATRAS(d)(*p.T); f = np.array([[0, 1 + i, 1 + (i + 1) % 16] for i in range(16)]); return dict(v=v, f=orienta(v, f, n), n=n, uv=None)
piezas['orificios'] = une([disco(x, y, .066, .088) for x, y in HOYOS])

# ---------- agujetas ----------
LZ = []; Zc = lambda x: zb(x) - .125      # cara de las tiras
cae = lambda p: p + np.array([0, 0, 1.]) * (.80 * suave_((7.62 - p[:, 1:2]) / .45) + .11 * np.clip(6.4 - p[:, 1:2], 0, None))      # el moño cuelga hacia adentro, detras de las correas: de lado no asoma
def agujeta(p, ra, rb, lados=8, fuera=None, tapas=True, paso=.10, p_=2.6):
    c = remuestrea(curva(cae(p), 300), paso); u = largo(c) / largo(c)[-1]; ra = np.interp(u, np.linspace(0, 1, len(ra)), ra) if np.ndim(ra) else ra; fu = np.tile([0, 0, -1.], (len(c), 1)) if fuera is None else np.stack([np.interp(u, np.linspace(0, 1, len(fuera)), np.asarray(fuera)[:, k]) for k in range(3)], 1); m = tubo(c, ra, rb, lados=lados, p=p_, fuera=U(fu), tapas=tapas); LZ.append(dict(v=m[0], f=m[1], n=m[2], uv=m[3]))
for k, y in enumerate(FILAS[:-1]):
    for s in (1, -1):
        al = .05 * (s < 0); xs = np.array([.50, .455, .36, .20, .06, -.02, -.05]) * s; ys = y - np.array([-.03, .03, .14, .36, .57, .70, .80]); zs = Zc(0) + np.array([.10, -.012, -.052, -.055, -.05, .02, .16]) - al * np.array([0, 0, .1, .6, 1, 1, .4]); agujeta(np.stack([xs, ys, zs], 1), [.07, .11, .118, .118, .10, .07], .036)
        # por dentro: del centro al ojillo de abajo
        y2 = FILAS[k + 1]; zi = zb(0) + .125; agujeta(np.array([(-.02 * s, y - .66, zi - .13), (.08 * s, y - .76, zi + .04), (.25 * s, y - .95, zi + .05 + al), (.42 * s, y2 + .12, zi + .04), (.49 * s, y2 + .02, zi - .10)]), .10, .035, fuera=[(0, 0, 1.)] * 2)
z0 = float(Zc(0)); KN = np.array([0, 8.10, z0 - .10])
for s in (1, -1):
    agujeta(np.array([(.50 * s, 8.21, z0 + .10), (.45 * s, 8.17, z0 - .02), (.32 * s, 8.17, z0 - .07), (.12 * s, 8.14, z0 - .10), (-.04 * s, 8.10, z0 - .10)]), [.07, .11, .11, .09], .045)
    # moño: lazada y cabo
    agujeta(np.array([(-.02 * s, 8.14, z0 - .12), (.17 * s, 8.08, z0 - .16), (.42 * s, 7.70, z0 - .19), (.72 * s, 6.80, z0 - .19), (.93 * s, 5.60, z0 - .16), (1.00 * s, 4.60, z0 - .13), (.90 * s, 4.06, z0 - .11), (.72 * s, 3.95, z0 - .10), (.56 * s, 4.18, z0 - .09), (.53 * s, 5.0, z0 - .08), (.46 * s, 6.4, z0 - .07), (.30 * s, 7.5, z0 - .07), (.05 * s, 8.02, z0 - .07)]), .105, .078, p_=2.2)
    for dx, dz, fin in ((-.085, .0, 2.62), (.085, .015, 2.62)): agujeta(np.array([(.02 * s, 8.02, z0 - .04), (.10 * s + dx * .4, 7.75, z0 - .03), (.24 * s + dx * .9, 6.9, z0 - .0), (.35 * s + dx, 5.4, z0 + .02 + dz), (.41 * s + dx, 3.9, z0 + .02 + dz), (.42 * s + dx * .7, 3.0, z0 + .02 + dz), (.42 * s + dx * .1, 2.55, z0 + .02)]), .088, .066, p_=2.2)
th = np.linspace(0, 2 * np.pi, 20); 
for y, r in ((8.20, .125), (8.11, .145), (8.01, .13)): p = np.stack([KN[0] + (r + .035) * np.cos(th), y + .02 * np.sin(th), KN[2] - .055 + (r * .72) * np.sin(th)], 1)[:-1]; m = tubo(p, .062, .05, lados=8, cerrado=True, fuera=p - KN - [0, y - KN[1], -.055]); LZ.append(dict(v=m[0], f=m[1], n=m[2], uv=m[3]))
piezas['z08'] = une(LZ)
PU = []
for s in (1, -1): y = np.array([2.72, 2.70, 2.3, 1.80, 1.76, 1.75]); c = np.stack([np.full(6, .42 * s), y, np.full(6, z0 + .02)], 1); PU.append(barre(cae(c), np.tile([1., 0, 0], (6, 1)), np.tile([0, 0, -1.], (6, 1)), anillo(.075, .068, 2, 14), esc=np.array([.9, 1, 1, 1, .85, .5])))
piezas['puntas'] = une(PU); log('espalda')

for a, b in (('r_', 'ribete'), ('l_', 'lenguetas')): l = HILO.pop(a); cose(b, l + [espejo(p) for p in l])
cose('lenguetas', HILO.pop('_tra')); cose('ribete', ROJAS)
for z, ps in HILO.items(): piezas['hilo-' + z] = une(ps)
guarda(piezas, SAL)
