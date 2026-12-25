"""Construye las piezas del protector y las guarda en carpeta/piezas.pkl. uso: construir.py carpeta [paso]"""
import sys; sys.path.insert(0, __file__.rsplit('/', 1)[0])
from taller import *
import silueta as F
SAL = sys.argv[1]; PASO = float(sys.argv[2]) if len(sys.argv) > 2 else .16; piezas = {}; HILO = {}
def cose(zona, ps): HILO.setdefault(zona, []).extend(ps)

# ---------- cuerpo ----------
PI = F.sobre_pierna(.05); PI3 = F.superficie(*PI.T)
_f = lambda a: np.stack([np.interp(np.linspace(0, len(a) - 1, len(a) * 12), np.arange(len(a)), a[:, k]) for k in range(3)], 1); BORDES = _f(PI3); BORDES = np.r_[BORDES, BORDES * [-1, 1, 1]]; ARB = cKDTree(BORDES)
redondo = lambda d, D: np.sqrt(1 - (1 - np.clip(d / D, 0, 1)) ** 2)
ruido_ = np.random.default_rng(11); _q = gaussian_filter(ruido_.normal(size=(90, 160)), (2.2, 2.6)); _q /= _q.std()
def ruido(t, h): return map_coordinates(_q, [t / .25 + 2, h / .22 + 80], order=3, mode='nearest')
TE = .34      # grueso del borde, ya cosido
def perfil(t, h, S):
    """Cuanto se hunde la cara de afuera cerca de los bordes y donde queda la de adentro."""
    dl = ARB.query(S)[0]; da = np.clip(t - F.T_ALTO, 0, None); dr = np.clip(S[:, 2] - F.Z_FIN, 0, None) + 9 * (t > F.TC); fin = np.clip((F.TMAX - t) / 3.2, 0, 1); chico = np.interp(t, [15, 18.2, 20.2], [1, .62, .2])
    rl, ra, rr = redondo(dl, 1.05 * chico), redondo(da, .75), redondo(dr, .65); hund = ((np.interp(t, [6.8, 9.5], [.20, .16]) * chico * (1 - rl)) ** 2 + (.15 * (1 - ra)) ** 2 + (.20 * (1 - rr)) ** 2) ** .5
    te = np.interp(t, [16, 19.5], [TE, .24]); grueso = np.interp(t, [0, 9, 12, 15.5, 18, 19.5], [1.0, 1.05, 1.08, .92, .56, .26]); r = np.minimum(np.minimum(redondo(dl, 1.25 * chico), redondo(da, 1.0)), redondo(dr, .9)); return hund, (hund + te) * (1 - r) + np.maximum(grueso, te + hund) * r, rl
def costura(h): a = np.abs(h); return -.075 * np.exp(-(h / .024) ** 2) + .026 * np.exp(-((a - .075) / .034) ** 2) - .030 * np.exp(-((a - .155) / .028) ** 2) + .026 * np.exp(-((a - .235) / .045) ** 2)      # surco fino, dos lomos, y las puntadas hundidas en su canal
def cara(t, h, lado):
    S = F.superficie(t, h); N = F.normal(t, h); hund, hondo, rl = perfil(t, h, S)
    if lado > 0:
        return S + N * (-hund + costura(h) * (1 - .6 * np.exp(-((t - F.T_BASE) / 1.1) ** 2)) + (.006 * ruido(t, h)) * np.clip(rl, 0, 1))[:, None]
    return S - N * (hondo + .8 * costura(h) - .012 * ruido(t + 3, h * .9 + 1))[:, None]
def malla(paso, finas):
    ts = np.r_[np.arange(F.T_ALTO, F.T_FIN, paso), F.T_FIN]; w = np.arange(finas[-1] + paso * .7, F.HMAX, paso * 1.05); hs = np.r_[-w[::-1], -np.array(finas[::-1]), 0, finas, w]; T, H_ = np.meshgrid(ts, hs, indexing='ij'); v = np.stack([T.ravel(), H_.ravel()], 1); f = rejilla(len(ts), len(hs))
    m, _ = divide((v, f), lambda p: np.abs(p[:, 1]) - F.h_lim(p[:, 0]) + .02); m, _ = divide(m, lambda p: F.g_pierna(F.superficie(*p.T))); m, _ = divide(m, lambda p: F.Z_FIN - F.superficie(*p.T)[:, 2] - 9 * (p[:, 0] > F.TC)); return m
def limpia_mallas(v, f):      # quita triangulos sin area que deja el corte
    a = np.linalg.norm(np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]]), axis=1); return f[a > 1e-7]
def sin_dobleces(p, v, f):
    """Quita las astillas del corte que quedaron volteadas; las tapa el ribete."""
    for _ in range(3): n = normales(v, f); g = U(np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]])); f = f[((g[:, None] * n[f]).sum(2).min(1) > .1) | (np.abs(p[f][:, :, 1]).max(1) < .3)]
    return f
p, f = malla(PASO, [.016, .038, .072, .108, .135, .155, .175, .205, .245, .32, .42]); v = cara(*p.T, 1); f = limpia_mallas(v, f); f = sin_dobleces(p, v, orienta(v, f, F.normal(*p.T))); n = normales(v, f); denso = lambda v, n, f: (np.r_[v, v[f].mean(1), (v[f] + v[np.roll(f, 1, 1)]).reshape(-1, 3) / 2], U(np.r_[n, n[f].mean(1), (n[f] + n[np.roll(f, 1, 1)]).reshape(-1, 3) / 2])); PIEL = denso(v, n, f); log('piel', len(f))
der = p[f][:, :, 1].mean(1) < 0
for k, m in (('z01', der), ('z02', ~der)): u, i = np.unique(f[m], return_inverse=True); piezas[k] = dict(v=v[u], f=i.reshape(-1, 3), n=n[u])
p, f = malla(PASO * 1.72, [.03, .085, .165, .28]); v = cara(*p.T, -1); f = limpia_mallas(v, f); f = sin_dobleces(p, v, orienta(v, f, -F.normal(*p.T))); u, f = np.unique(f, return_inverse=True); v, f = v[u], f.reshape(-1, 3); piezas['z09'] = pieza(v, f); PIEL = [(cKDTree(a), a, b) for a, b in (PIEL, denso(v, piezas['z09']['n'], piezas['z09']['f']))]; log('forro', len(f))

# ---------- vivos ----------
def borde(t, h):
    """Centro del canto cosido, y normal de la piel."""
    S = F.superficie(t, h); N = F.normal(t, h); hund, hondo, _ = perfil(t, h, S); return S - N * ((hund + hondo) / 2)[:, None], N, (hondo - hund) / 2
def seccion_vivo(a0, a1, half):
    """Ribete doblado: labio junto a la piel, surco de la costura y rollo."""
    w = a1 - a0; lab, r = a0 + .30 * w, .70 * w; q = [(a0, half - .05), (a0 + .02, half + .022), (a0 + .15 * w, half + .042), (lab - .03, half + .022), (lab, half - .022), (lab + .04, half + .028), (lab + .33 * r, half + .066), (lab + .66 * r, half * .9 + .03), (lab + .92 * r, half * .5), (a1, 0)]
    q = np.array(q); return np.r_[q, (q * [1, -1])[::-1][1:]], np.array([lab, half - .012])
ROJAS = []
def vivo(c, E, N, half, a0, a1, tapa=3, paso_=.2, pts=True):
    secs = np.stack([seccion_vivo(a0, a1, h)[0] for h in half]); surco = np.stack([seccion_vivo(a0, a1, h)[1] for h in half])
    # el labio se asienta sobre la piel (y sobre el forro): sin asomarse a ratos ni flotar
    for lado, (ar, pv, pn) in zip((1, -1), PIEL):
        dl = []
        for i, meta in ((0, -.03), (1, .016), (2, .042), (3, .036), (4, .020)) if lado > 0 else ((0, -.05), (1, .052), (2, .074), (3, .080), (4, .072)):      # el forro es mas ralo: ahi va un poco mas alto
            j = i if lado > 0 else 18 - i; x = c + E * secs[:, j, :1] + N * secs[:, j, 1:]; k = ar.query(x)[1]; d = np.clip(meta - ((x - pv[k]) * pn[k]).sum(1), -.12, .16); d = gaussian_filter1d(np.maximum(d, gaussian_filter1d(d, 1.5)), 1); secs[:, j, 1] += lado * d; dl.append(d)
        for i, w in ((5, .6), (6, .25)): secs[:, i if lado > 0 else 18 - i, 1] += lado * w * dl[-1]
        if lado > 0: surco[:, 1] += dl[-1]
    e = redondea(len(c), tapa) if tapa else None; piezas.setdefault('_vivo', []).append(barre(c, E, N, secs, esc=e))
    if pts:
        g = surco; cs = c + E * g[:, :1] + N * g[:, 1:]; k = max(tapa, 2); ROJAS.extend(puntadas(cs[k:-k], N[k:-k], paso_, .105, .0145))
def remues(c, N, h, paso): l = largo(c); u = np.linspace(0, l[-1], int(l[-1] / paso) + 1); g = lambda a: np.stack([np.interp(u, l, a[:, k]) for k in range(a.shape[1])], 1); return g(c), U(g(N)), g(h[:, None])[:, 0]
# arriba
lim = F.HMAX; hh = np.linspace(0, lim, 1500); z_ = F.superficie(np.full(1500, F.T_ALTO), hh)[:, 2]; HR = float(np.interp(-F.Z_FIN - .0, -z_[600:], hh[600:])); hh = np.linspace(-HR - .17, HR + .17, 1200); tt = np.full(1200, F.T_ALTO); c, N, half = borde(tt, hh); c, N, half = remues(c, N, half, .16); E = U(np.cross(N, np.gradient(c, axis=0))); E *= np.sign(E[:, 1:2]); vivo(c, E, N, half, -.14, .27, tapa=1); 
# caderas, por atras: baja recto y se redondea arriba y abajo
for s in (1, -1):
    ts = np.linspace(F.T_ALTO - .02, PI[0, 0] + .02, 200); hs = np.array([np.interp(-F.Z_FIN, -F.superficie(np.full(400, t), np.linspace(11, F.HMAX, 400))[:, 2], np.linspace(11, F.HMAX, 400)) for t in ts]); c, N, half = borde(ts, s * hs); c[:, 1] = np.interp(np.arange(200), [0, 199], [c[0, 1] + .15, c[-1, 1] - .16]); c, N, half = remues(c, N, half, .16); E = U(np.cross(N, np.gradient(c, axis=0))); E *= np.sign(-E[:, 2:3]); vivo(c, E, N, half + .01, -.13, .25, tapa=1)
    # dobleces de piel que rematan las dos esquinas
    for i, up in ((0, -.14), (-1, .21)):
        th, ph = [a.ravel() for a in np.meshgrid(np.linspace(0, np.pi, 11), np.linspace(0, 2 * np.pi, 17), indexing='ij')]; sg = lambda x, e: np.sign(x) * np.abs(x) ** e; d = np.stack([sg(np.sin(th), .5) * sg(np.cos(ph), .6), sg(np.cos(th), .55), sg(np.sin(th), .5) * sg(np.sin(ph), .6)], 1); T = np.array([0, 1., 0]); n_ = U(N[i] - T * (N[i] @ T)); e_ = np.cross(n_, T); cen = c[i] + E[i] * .075 + T * up; v = cen + T * d[:, 1:2] * .21 + n_ * d[:, :1] * (half[i] + .082) + e_ * d[:, 2:] * .19; f = limpia_mallas(v, rejilla(11, 17)); f = orienta(v, f, v - cen); piezas['_vivo'].append(dict(pieza(v, f), uv=np.zeros((len(v), 2))))
# piernas: una sola tira, de una cadera a la otra pasando por la punta
_hf = PI[-1, 1]; lazo = np.r_[PI, np.stack([np.full(24, F.T_FIN), np.linspace(_hf, -_hf, 26)[1:-1]], 1), PI[::-1] * [1, -1]]
c, N, half = borde(*lazo.T); c, N, half = remues(c, N, half, .13); k = np.abs(c[:, 0]) < 2.2; q = gaussian_filter1d(c, 2, axis=0); c[k] = q[k]; T = U(np.gradient(c, axis=0)); E = U(np.cross(N, T)); m = len(c) // 6; E *= 1 if F.g_pierna(c[m:m + 1] + E[m] * .1)[0] > F.g_pierna(c[m:m + 1])[0] else -1; vivo(c, E, N, half, -.12, .175, tapa=1)
piezas['z03'] = une(piezas.pop('_vivo')); log('vivos', len(piezas['z03']['f']))

# ---------- costura del centro ----------
def sobre_piel(t, h, lado=1): v = cara(t, h, lado); return v, F.normal(t, h) * lado
for s in (1, -1):
    t = np.linspace(F.T_ALTO + .18, F.T_FIN - .25, 700); cose('frente-izquierdo' if s > 0 else 'frente-derecho', puntadas(*sobre_piel(t, np.full(700, s * .155)), .155, .112, .036)); cose('forro', puntadas(*sobre_piel(t, np.full(700, s * .165), -1), .20, .11, .0145))

# ---------- ovalo de hule ----------
from scipy.interpolate import LinearNDInterpolator
OV, OA, OB = np.array([0, 11.42]), 2.275, 1.095
_t, _h = [a.ravel() for a in np.meshgrid(np.linspace(F.T_Y(13.4), F.T_Y(9.4), 70), np.linspace(-3.4, 3.4, 110), indexing='ij')]; _S = F.superficie(_t, _h); _S = _S - F.normal(_t, _h) * perfil(_t, _h, _S)[0][:, None]; ZF = LinearNDInterpolator(_S[:, :2], _S[:, 2])
def frente(p): e = .02; z = lambda dx, dy: ZF(p[:, 0] + dx, p[:, 1] + dy); return np.c_[p, z(0, 0)], U(np.stack([-(z(e, 0) - z(-e, 0)) / (2 * e), -(z(0, e) - z(0, -e)) / (2 * e), np.ones(len(p))], 1))
rr = np.r_[np.linspace(0, .93, 11), .955, .975, .99, 1.0, 1.0]; hz = np.r_[np.full(11, .085), .083, .074, .056, .03, -.05]; na = 96; th = np.linspace(0, 2 * np.pi, na + 1); q = np.stack([OV[0] + OA * rr[:, None] * np.cos(th), OV[1] + OB * rr[:, None] * np.sin(th)], 2); v, n = frente(q.reshape(-1, 2)); v = v + n * np.repeat(hz, na + 1)[:, None]
g = v.reshape(len(rr), na + 1, 3); n = np.cross(np.gradient(g, axis=0), np.gradient(g, axis=1)); n[:2] = n[2:3]; n = U(n).reshape(-1, 3); n *= np.sign(n[:, 2:] + 1e-6); f = limpia_mallas(v, rejilla(len(rr), na + 1)); piezas['ovalo'] = dict(v=v, f=orienta(v, f, n), n=n, uv=np.stack([.5 + (q[..., 0].ravel() - OV[0]) / (2 * OA), .5 + (q[..., 1].ravel() - OV[1]) / (2 * OB)], 1)); log('ovalo')

# ---------- correas de las piernas (lado izquierdo, +x; el otro es su espejo) ----------
EJE = curva([(0, .06, -3.46), (.80, .15, -3.44), (1.50, .48, -3.36), (2.27, .97, -3.2), (2.99, 1.52, -3.05), (3.62, 2.10, -2.94), (4.42, 3.0, -2.80), (5.07, 3.98, -2.80), (5.72, 5.0, -2.80), (6.13, 5.72, -2.80), (6.36, 6.35, -2.80), (6.26, 6.85, -2.80), (5.76, 7.35, -2.80), (5.38, 8.1, -2.80)], 900, .002)[::-1]; EJE = remuestrea(EJE, .02); LS = largo(EJE); LT = LS[-1]
def marco(s, w):
    """(s hacia abajo por la correa, w a lo ancho hacia atras) -> punto, normal hacia afuera. La cara de afuera mira al costado y un poco atras:
    de frente solo se ve el reves, liso, como en las fotos; la hebilla y los remates quedan para el costado."""
    p = np.stack([np.interp(s, LS, EJE[:, k]) for k in range(3)], 1); T = np.stack([np.interp(s, LS, _TE[:, k]) for k in range(3)], 1); W = np.stack([np.interp(s, LS, _WE[:, k]) for k in range(3)], 1); T, W = U(T), U(W); return p + W * np.asarray(w)[:, None], U(np.cross(T, W))
# arriba la correa entra derecha, por dentro del panel
_TE = U(np.gradient(EJE, axis=0)); _TE[-1] = [-1, 0, 0]; _TE = U(gaussian_filter1d(_TE, 6, axis=0, mode='nearest')); _fu = np.cross(_TE, [0, 0, -1.]); _fu[:, 2] = 0; _fu = U(_fu); _be = np.radians(gaussian_filter1d(np.interp(EJE[:, 0] * (LS > LT * .3) + 9 * (LS <= LT * .3) - np.clip(LS / LT - .3, None, 0), [0, .8, 1.9, 4.6, 5.9, 9], [0, -4, -27, -25, -13, -13]), 25, mode='nearest') + 13 * np.clip((EJE[:, 1] - 6.7) / .9, 0, 1)); _WE = np.array([0, 0, -1.]) * np.cos(_be)[:, None] + _fu * np.sin(_be)[:, None]
en_y = lambda y: float(np.interp(-y, -EJE[:, 1], LS))
ANCHO = .78; s_ = np.linspace(0, LT, int(LT / .16)); c, N = marco(s_, 0 * s_); W = np.stack([np.interp(s_, LS, _WE[:, k]) for k in range(3)], 1); sec = np.array([(-ANCHO, 0), (-ANCHO + .012, .035), (-ANCHO + .05, .05), (-.35, .052), (0, .052), (.35, .052), (ANCHO - .05, .05), (ANCHO - .012, .035)]); sec = np.r_[sec, -sec]
correa = barre(c, U(W), N, sec, tapas=False); correa['uv'][:, 1] -= ANCHO; piezas['z05'] = une([correa, espejo(correa)])

capa = lambda d: lambda s, w: (lambda p, n: (p + n * np.broadcast_to(d(s, w) if callable(d) else d, s.shape)[:, None], n))(*marco(s, w))
def contorno(q, d, mapa, sube, paso=.15, abierto=None, **k):
    """Puntadas a la distancia d de la orilla de una placa."""
    l = mete(q, d); l = np.r_[l, l[:1]]
    if abierto is not None: ok = abierto(l); i = np.argmax(~ok) if (~ok).any() else 0; l = np.roll(l[:-1], -i, 0); ok = np.roll(ok[:-1], -i); l = l[ok]
    p, n = mapa(*remuestrea(l, .03).T); return puntadas(p + n * sube, n, paso, **k)
P04 = []; hundida = lambda d0, a=.022, s=.035: lambda s_, w, d: -a * np.exp(-((d - d0) / s) ** 2)
# lengueta redonda de afuera, con un alma roja en el canto
SB = en_y(3.66); QT = suaviza_poligono([(-.15, -1.40), (-.15, 1.12), (SB, 1.66), (SB, -.52)], [.05, .05, 1.0, 1.0], .12); TAB = capa(lambda s, w: .11 + .165 * np.clip(s / 1.1, 0, 1) ** .8 - .03 * w * w * np.clip(s / 1.1, 0, 1)); P04.append(placa(QT, TAB, .05, bulto=lambda s, w, d: .03 * redondo(d - .16, .5) - .02 * np.exp(-((d - .15) / .035) ** 2), celda=.34))
cose('r_', contorno(QT, .15, TAB, .025 - .012, .16, lambda l: l[:, 0] > .12, r=.016, lar=.105))
l = mete(QT, .065); SR_ = en_y(5.75); alma = []      # por detras de la piel y solo hasta media lengueta: de lado no asoma, de frente es la orilla roja
for m, SR_ in ((l[:, 1] < 0, SR_), (l[:, 1] > 0, en_y(6.2))):
    q = l[m & (l[:, 0] > .02)]; q = q[np.argsort(q[:, 0])]; q = q[q[:, 0] < SR_ + .3]; u = np.linspace(.03, SR_, int(SR_ / .12)); p, n = TAB(u, np.interp(u, q[:, 0], q[:, 1])); alma.append(barre(p - n * .108, U(np.cross(n, np.gradient(p, axis=0))), n, anillo(.07, .088, 2.6, 8), esc=redondea(len(u), 2, .5)))
alma = une(alma)
# piel de adentro, donde nace la correa
SI = en_y(6.12); QI = suaviza_poligono([(-.1, -.98), (-.1, 1.16), (SI, 1.22), (SI, -.98)], [.05, .05, .16, .16], .06); INT = lambda s, w: (lambda p, n: (p - n * .21, -n))(*marco(s, w)); P04.append(placa(QI, INT, .24, perfil=((0, 0), (.012, .4), (.04, .72), (.09, 1.)), bulto=hundida(.18), celda=.34)); cose('l_', contorno(QI, .18, INT, .12 - .014, .15, lambda l: l[:, 0] > .1))
# remate cosido de la correa
S0, S1 = SB + .56, SB + 3.10; QR = suaviza_poligono([(S0, -.90), (S0, .90), (S1, .86), (S1, -.86)], .10, .08); P04.append(placa(QR, marco, .25, perfil=((0, 0), (.012, .4), (.04, .72), (.09, 1.)), bulto=lambda s, w, d: .022 * redondo(d - .15, .4) - .022 * np.exp(-((d - .14) / .035) ** 2), celda=.34))
cose('r_', contorno(QR, .14, marco, .125 - .012, .165, r=.016, lar=.11)); ATR = lambda s, w: (lambda p, n: (p, -n))(*marco(s, w)); cose('l_', contorno(QR, .14, ATR, .125 - .006, .15)); e = mete(QR, .20)
a0, a1, b0, b1 = S0 + .16, S1 - .16, -.75, .75
for u, w in (((a0, b0), (a1, b1)), ((a0, b1), (a1, b0))): cose('l_', puntadas(*(lambda p, n: (p + n * .123, n))(*ATR(*np.linspace(u, w, 90).T)), .15))
# hebilla: marco de plastico por donde pasa la correa
def aro_hebilla():
    q = suaviza_poligono([(-.56, -.86), (-.56, .86), (.56, .86), (.56, -.86)], .20, .08, .2); a = np.radians(-20); x = q @ np.array([[np.cos(a), np.sin(a)], [-np.sin(a), np.cos(a)]]); s = SB + .28 + x[:, 0]; w = .20 + x[:, 1]; p, n = marco(s, w); p = p + n * np.interp(q[:, 0], [-.52, .5], [.11, .17])[:, None]; T = np.roll(p, -1, 0) - np.roll(p, 1, 0); n = U(gaussian_filter1d(n, 2, axis=0, mode='wrap')); return barre(p, U(np.cross(n, T)), n, anillo(.115, .062, 4, 10), cerrado=True)
heb = aro_hebilla(); piezas['hebillas'] = une([heb, espejo(heb)])
piezas['z03'] = une([dict(piezas['z03'], uv=None), alma, espejo(alma)])

# trabilla de la punta: abraza la correa y la punta de la copa
ce, _n = marco(np.array([LT]), np.zeros(1)); W0 = U(_WE[-1]); N0 = _n[0]; a = .78
from scipy.spatial import ConvexHull
q = np.concatenate([piezas[k]['v'] for k in ('z05', 'z03')]); q = q[np.abs(q[:, 0]) < a - .04] - ce; q = np.stack([q @ W0, q @ N0], 1); q = q[(np.abs(q[:, 1]) < 1.4) & (np.abs(q[:, 0]) < 1.9)]; q = q[ConvexHull(q).vertices]; q = suaviza_poligono(mete(q, -.05), .09, .10, .2); p = ce + W0 * q[:, :1] + N0 * q[:, 1:]; T = np.roll(p, -1, 0) - np.roll(p, 1, 0); X = np.tile([1., 0, 0], (len(p), 1)); fu = U(np.cross(X, T)); fu *= np.sign((fu * (p - p.mean(0))).sum(1).mean())
sec = np.array([(-a, 0), (-a + .02, .04), (-a + .06, .052), (-a + .12, .032), (-a + .17, .05), (-a + .23, .034), (-a + .30, .056), (-.2, .062)]); sec = np.r_[sec, (sec * [-1, 1])[::-1], [(a - .03, -.045), (.2, -.05), (-.2, -.05), (-a + .03, -.045)]]; P04c = barre(p, X, fu, sec, cerrado=True)
TRA = [P04c]
for x in (-a + .12, -a + .23, a - .12, a - .23): cl = np.r_[p, p[:1]]; fl = np.r_[fu, fu[:1]]; cose('_tra', puntadas(cl + X[:1] * x + fl * .030, fl, .14, .09, .0145))
piezas['z04'] = une([m for p_ in P04 for m in (p_, espejo(p_))] + TRA); log('correas')

# ---------- espalda: resorte ----------
YB0, YB1 = 7.625, 14.45; zb = lambda x: -4.95 - .05 * (1 - (np.asarray(x) / 6.6) ** 2); XB = 6.72
# costillas de verdad por fuera, en fase con las de resorte.webp (una cada 0.125); por dentro va lisa
yy = np.arange(np.ceil((YB0 + .26) / .125), np.floor((YB1 - .32) / .125) + 1) * .125; costillas = [(y + q * .125, .034 + .034 * a) for y in yy[:-1] for q, a in ((0, 0), (.22, .85), (.5, 1), (.78, .85))]; hem = lambda y0, sg, w: [(y0, 0), (y0 + sg * .012, .05), (y0 + sg * .05, .078), (y0 + sg * w * .6, .088), (y0 + sg * (w - .03), .076), (y0 + sg * w, .046)]
cara_ = np.array(hem(YB0, 1, .22) + costillas + hem(YB1, -1, .28)[::-1]); dentro = np.array(hem(YB0, 1, .22) + [(y, .056) for y in np.linspace(YB0 + .3, YB1 - .36, 5)] + hem(YB1, -1, .28)[::-1]); sec = np.r_[cara_, (dentro * [1, -1])[::-1][1:-1]]
def resorte(s):
    x = np.r_[np.linspace(.13, XB - .75, 7), XB - .5, XB - .28, XB - .1, XB]; c = np.stack([s * x, 0 * x, zb(x) + np.interp(x, [XB - .75, XB - .28, XB], [0, .02, .035])], 1); N = U(np.stack([s * 2 * .05 * x / 6.6 ** 2 * -1, 0 * x, -np.ones(len(x))], 1)); e = np.ones((len(x), 2)); e[-4:, 1] = [.85, .55, .3, .15]; m = barre(c, np.tile([0, 1., 0], (len(x), 1)), N, sec, esc=e); return m
RE = [resorte(s) for s in (1, -1)]
for m in RE: m['uv'] = m['v'][:, :2].copy()
piezas['z06'] = une(RE); ATRAS = lambda d: lambda x, y: (np.stack([x, y, zb(x) - d], 1), np.tile([0, 0, -1.], (len(x), 1)))
for s in (1, -1):
    for y in (YB1 - .40, YB1 - .54, YB0 + .30): x = s * np.linspace(1.05, XB - .80, 300); p, n = ATRAS(.066)(x, np.full(300, y)); k = (np.abs(x) < 1.56) | (np.abs(x) > 2.49); [cose('resorte', puntadas(p[j], n[j], .16, .10, .0145)) for j in (k & (np.abs(x) < 2), k & (np.abs(x) > 2))]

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
def agujeta(p, ra, rb, lados=9, fuera=None, tapas=True, paso=.10, p_=2.6):
    c = remuestrea(curva(p, 300), paso); u = largo(c) / largo(c)[-1]; ra = np.interp(u, np.linspace(0, 1, len(ra)), ra) if np.ndim(ra) else ra; fu = np.tile([0, 0, -1.], (len(c), 1)) if fuera is None else np.stack([np.interp(u, np.linspace(0, 1, len(fuera)), np.asarray(fuera)[:, k]) for k in range(3)], 1); m = tubo(c, ra, rb, lados=lados, p=p_, fuera=U(fu), tapas=tapas); LZ.append(dict(v=m[0], f=m[1], n=m[2], uv=m[3]))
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
    for dx, dz, fin in ((-.085, .0, 2.62), (.085, .015, 2.62)): agujeta(np.array([(.02 * s, 8.02, z0 - .04), (.10 * s + dx * .4, 7.75, z0 - .03), (.24 * s + dx * .9, 6.9, z0 - .0), (.35 * s + dx, 5.4, z0 + .02 + dz), (.41 * s + dx, 3.9, z0 + .02 + dz), (.42 * s + dx * .7, 3.0, z0 + .02 + dz), (.42 * s + dx * .1, 2.55, z0 + .02)]), .088, .066, lados=9, p_=2.2)
th = np.linspace(0, 2 * np.pi, 20); 
for y, r in ((8.20, .125), (8.11, .145), (8.01, .13)): p = np.stack([KN[0] + (r + .035) * np.cos(th), y + .02 * np.sin(th), KN[2] - .055 + (r * .72) * np.sin(th)], 1)[:-1]; m = tubo(p, .062, .05, lados=8, cerrado=True, fuera=p - KN - [0, y - KN[1], -.055]); LZ.append(dict(v=m[0], f=m[1], n=m[2], uv=m[3]))
piezas['z08'] = une(LZ)
PU = []
for s in (1, -1): y = np.array([2.72, 2.70, 2.3, 1.80, 1.76, 1.75]); c = np.stack([np.full(6, .42 * s), y, np.full(6, z0 + .02)], 1); PU.append(barre(c, np.tile([1., 0, 0], (6, 1)), np.tile([0, 0, -1.], (6, 1)), anillo(.075, .068, 2, 14), esc=np.array([.9, 1, 1, 1, .85, .5])))
piezas['puntas'] = une(PU); log('espalda')

for a, b in (('r_', 'ribete'), ('l_', 'lenguetas')): l = HILO.pop(a); cose(b, l + [espejo(p) for p in l])
cose('lenguetas', HILO.pop('_tra')); cose('ribete', ROJAS)
for z, ps in HILO.items(): piezas['hilo-' + z] = une(ps)
guarda(piezas, SAL)
