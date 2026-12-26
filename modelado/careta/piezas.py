"""Piezas de la careta a partir del cuerpo: zonas cortadas en la costura, dona de la oreja, cintas, vivos, agujetas, correas, puntadas y ovalo."""
import numpy as np, construir as C, forma as F
from construir import lee, g, paso, UF, RV, E as EC
from comun import *
from scipy.ndimage import gaussian_filter, gaussian_filter1d
from scipy.spatial import ConvexHull
suma = lambda *m: junta([k if len(k) == 4 else (*k, np.zeros((len(k[0]), 2))) for k in m])
espejo = lambda m: (m[0] * [-1, 1, 1], m[1][:, ::-1], m[2] * [-1, 1, 1], m[3]) if len(m) == 4 else (m[0] * [-1, 1, 1], m[1][:, ::-1], m[2] * [-1, 1, 1])
suave = lambda c, s: gaussian_filter1d(c, s, axis=0, mode='nearest')
uni = lambda v: v / (np.linalg.norm(v, axis=-1, keepdims=True) + 1e-9)
def sabana(G, cerrada=False, hacia=None):
    """Superficie de una rejilla de puntos (n, m, 3), con normales por diferencias. cerrada: la segunda direccion da la vuelta."""
    n, m = G.shape[:2]
    if cerrada: a = np.gradient(G, axis=0); b = np.roll(G, -1, 1) - np.roll(G, 1, 1)
    else: a, b = np.gradient(G, axis=0), np.gradient(G, axis=1)
    N = uni(np.cross(a, b)); I, J = np.meshgrid(np.arange(n - 1), np.arange(m if cerrada else m - 1), indexing='ij'); q = lambda i, j: (i * m + j % m).ravel(); f = np.r_[np.c_[q(I, J), q(I + 1, J), q(I + 1, J + 1)], np.c_[q(I, J), q(I + 1, J + 1), q(I, J + 1)]]
    v = G.reshape(-1, 3); N = N.reshape(-1, 3)
    if hacia is not None and (N * hacia.reshape(-1, 3)).sum() < 0: N = -N
    f = f[np.linalg.norm(np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]]), axis=1) > 1e-7]; l1 = np.r_[0, np.cumsum(np.linalg.norm(np.diff(G, axis=0), axis=2).mean(1))]; l2 = np.r_[0, np.cumsum(np.linalg.norm(np.diff(G, axis=1), axis=2).mean(0))]
    return v, orienta(v, f, N), N, np.stack(np.meshgrid(l1, l2, indexing='ij'), -1).reshape(-1, 2)
def puntadas(c, n, paso_=.165, lar=.12, r=.022, alza=0.):
    """Hilera de puntadas; cada una es un huso de 12 triangulos sin fondo."""
    l = largo(c); k = int(l[-1] // paso_); out = []
    if k < 1: return out
    a = (np.arange(k) + .5) * l[-1] / k; en_ = lambda q, t: np.stack([np.interp(t, l, q[:, i]) for i in range(3)], -1)
    tr = np.array([(q, q + 3, q + 4, q + 1) for i in range(3) for q in (3 * i, 3 * i + 1)]); tr = np.r_[tr[:, [0, 1, 2]], tr[:, [0, 2, 3]]]
    for t in a:
        m = uni(en_(n, t)); x = np.linspace(-.5, .5, 4) * lar; e = en_(c, t + x); d = uni(e[-1] - e[0]); w = np.cross(m, d); an = r * np.array([.5, 1, 1, .5]); al_ = np.array([.002, alza + r * .75, alza + r * .75, .002])
        v = np.stack([e - w * an[:, None] + m * .002, e + m * al_[:, None], e + w * an[:, None] + m * .002], 1).reshape(-1, 3); no = np.stack([uni(m * .5 - w)] + [m] + [uni(m * .5 + w)]); no = np.tile(no, (4, 1)); no[:3] -= d * .8; no[9:] += d * .8; out.append((v, orienta(v, tr, no), uni(no)))
    return out

def todas(S, malla_):
    P = {}
    # ---------- zonas del cuerpo ----------
    def lug(v): d, th = F.d_ext(*v.astype(np.float32).T); return d, F.u_de_th(th), v[:, 1]
    fn = lambda M: (lambda v: lee(M, *lug(v)[1:]))
    piel, dentro = divide(malla_, lambda v: (lambda d, u, y: -(d + lee(C.LIM, u, y)))(*lug(v)))
    forro = dentro
    delante, detras = divide(piel, lambda v: -lee(C.S_LADO, *lug(v)[1:])); tiras, atras = divide(detras, fn(C.S_TIRA))
    frente, lados = divide(delante, lambda v: np.maximum(-lee(C.S_FRENTE, *lug(v)[1:]), 5.2 - v[:, 1])); der, izq = divide(lados, lambda v: v[:, 0])
    for k, m in dict(frente=frente, ladoder=der, ladoizq=izq, atras=atras, tiras=tiras, forro=forro).items(): P[k] = S.pieza(fina(S, m, .8 if k == 'forro' else .40))
    # rollo rojo de la ventana: un lazo completo, asi no tiene puntas; bajo la frente queda escondido detras de la piel
    v = remuestrea(F.VENT, .03); hr, ar, br, pr = F.rollo_ojos(*v.T); e = desplaza(v, 1.) - v; e[[0, -1], 0] = 0; e *= -np.sign(lee(C.C_VENT, *(v + e * .1).T))[:, None]
    q = [F.fondo(*(v + e * (pr - br + k)[:, None]).T, -(hr + ar)) for k in (0., .05)]; fu = uni(q[1] - q[0]); lz = lambda a, s_=(-1, 1, 1): np.r_[a, (a * list(s_))[::-1][1:-1]]
    q = np.c_[lz(q[0]), lz(fu), lz(ar[:, None], (1,)), lz(br[:, None], (1,))]; q = gaussian_filter1d(q, 5, axis=0, mode='wrap'); q = np.r_[q, q[:1]]; l = largo(q[:, :3]); k = int(l[-1] / .16); u_ = np.linspace(0, l[-1], k + 1)[:-1]; q = np.stack([np.interp(u_, l, q[:, i]) for i in range(8)], 1)
    ojos = tubo(q[:, :3], q[:, 6], q[:, 7], lados=14, cerrado=True, p=2.2, fuera=q[:, 3:6]); log('zonas')

    # ---------- vivo de toda la orilla: un solo lazo ----------
    b = F.BORDE; rad = np.interp(b[:, 0], [.5, 1.6], [.138, .195]); med = np.interp(b[:, 0], [1., 2.4], [.135, .17]); med = gaussian_filter1d(med, 12); d3 = F.fondo(b[:, 0], b[:, 1], -med); nr = F.sup(b[:, 0], b[:, 1])[1]
    lz = np.r_[d3, (d3 * [-1, 1, 1])[::-1][1:-1]]; nz = np.r_[nr, (nr * [-1, 1, 1])[::-1][1:-1]]; rz = np.r_[rad, rad[::-1][1:-1]]
    q = np.c_[lz, nz, rz]; q = np.r_[q, q[:1]]; l = largo(q[:, :3]); k = int(l[-1] / .185); u_ = np.linspace(0, l[-1], k + 1)[:-1]; q = np.stack([np.interp(u_, l, q[:, i]) for i in range(7)], 1); q[:, :3] = gaussian_filter1d(q[:, :3], .8, axis=0, mode='wrap')
    vivos = [tubo(q[:, :3], q[:, 6], q[:, 6], lados=12, cerrado=True, fuera=q[:, 3:6])]; VIVO = (lz, rz)

    # ---------- oreja: dona, almendra y cinta ----------
    (cu, cy), RA, RB = F.DONA; nt = 200; t = np.linspace(0, 2 * np.pi, nt, endpoint=False); A, NA = F.sup(cu + RA * np.cos(t), cy + RB * np.sin(t), -.24)
    H = C.HOYO; ac, yc = 0., 6.62; ang = np.unwrap(np.arctan2((H[:, 1] - yc) / 2.72, (H[:, 0] - ac) / .56)); ang -= 2 * np.pi * np.round(ang[0] / 2 / np.pi)
    if ang[-1] < ang[0]: H = H[::-1]; ang = np.unwrap(np.arctan2((H[:, 1] - yc) / 2.72, (H[:, 0] - ac) / .56))
    i = np.argsort(ang % (2 * np.pi)); al = np.stack([np.interp(t, (ang % (2 * np.pi))[i], H[i, j], period=2 * np.pi) for j in (0, 1)], 1); al = gaussian_filter1d(al, 1.0, axis=0, mode='wrap')
    tg = np.roll(al, -1, 0) - np.roll(al, 1, 0); nh = uni(np.stack([tg[:, 1], -tg[:, 0]], 1)); nh = nh if ((al - [ac, yc]) * nh).sum() > 0 else -nh       # hacia afuera del hoyo
    def en3(a, s): return C.OC + a[..., :1] * C.LAT + a[..., 1:] * np.array([0, 1., 0]) + np.asarray(s)[..., None] * C.EJE
    def cruza(a, h):
        """s sobre el eje del hoyo donde se llega a la altura h de la superficie lisa."""
        s = np.linspace(-3, 3, 241); d = np.stack([F.d_ext(*en3(a, np.full(len(a), k)).T)[0] for k in s]) - h; j = np.argmax(d > 0, 0); n = np.arange(len(a)); return s[j - 1] + (s[j] - s[j - 1]) * (-d[j - 1, n]) / (d[j, n] - d[j - 1, n] + 1e-9)
    s0 = gaussian_filter1d(cruza(al, .30), 9, mode='wrap'); B = en3(al + nh * .02, s0); NB = F.sup(*(lambda d, th: (F.u_de_th(th), B[:, 1]))(*F.d_ext(*B.T)))[1]; nm = uni(gaussian_filter1d(uni(NA + NB), 14, axis=0, mode='wrap'))
    ct = np.cos(t); nm = uni(nm + (.85 * np.clip(ct, 0, 1) ** 1.5)[:, None] * np.array([1., 0, .30]))      # adelante la dona sube derecho hacia afuera: asi la cinta queda plana, viendo hacia atras, como en la foto de atras
    ph = np.r_[np.linspace(0, np.pi, 17), [np.pi] * 2]; alto = .71 + .06 * ct - .20 * np.clip(-ct, 0, 1) ** 2; fr = gaussian_filter1d(rng_(3).normal(size=(nt * 3, 4)), 1., axis=0, mode='wrap')
    w = (1 - np.cos(ph)) / 2; w = w ** .92; hh = np.sin(ph) ** .67; ba = np.linspace(0, 1, 19)
    # frunces: la piel se junta hacia el hoyo; mas marcados en la mitad de adentro
    fase = np.cumsum(1 + .55 * gaussian_filter1d(rng_(5).normal(size=nt), 5, mode='wrap') / .35); fase *= 2 * np.pi * 58 / fase[-1]; fru = (1 - 2 * np.abs(np.sin(fase / 2)) ** .7) * (.7 + .5 * gaussian_filter1d(rng_(6).normal(size=nt), 3, mode='wrap') / .3)
    G = np.zeros((nt, len(ph), 3))
    for j in range(len(ph)):
        e = alto * hh[j]; amp = .005 * paso((w[j] - .25) / .45) * (1 if j < 17 else 0); G[:, j] = A + (B - A) * w[j] + nm * (e + fru * amp)[:, None]
    G[:, 17] = B - C.EJE * .16; G[:, 18] = B - C.EJE * .40 + (en3(al + nh * .10, s0) - B) * 1.
    G = np.r_[G, G[:1]]; ARO = G; dona = sabana(G, hacia=np.r_[np.repeat(nm[:, None], len(ph), 1), np.repeat(nm[:1, None], len(ph), 1)]); dona[2][:] = igual(dona[2], nt + 1, len(ph)); dona = suelda(dona, slice(nt * len(ph), None), slice(0, len(ph)))
    s1 = gaussian_filter1d(np.array([cruza1(S, en3(al[[k]], [0.])[0], C.EJE) for k in range(nt)]), 4, mode='wrap')      # donde el eje sale por el forro
    pf = [(.10, -.10, 0), (.085, .03, 0), (.045, .085, 0), (-.01, .085, 0), (-.05, .04, 0), (-.06, -.03, 0), (-.055, -.25, 0), (-.05, -.48, 0), (-.03, -.56, 0), (.10, .22, 1), (.22, .04, 1), (.30, -.05, 1), (.38, -.075, 1), (.46, -.05, 1), (.50, .06, 1)]
    G = np.stack([en3(al + nh * o, (s0 if q == 0 else s1) + s_) for o, s_, q in pf], 1)[::2]; nr_ = nt // 2 + 1; G = np.r_[G, G[:1]]; tun = sabana(G);
    if (tun[2].reshape(G.shape)[:, 6] * (G - en3(np.r_[al[::2], al[:1]] * [0, 1] + [ac, 0], np.zeros(nr_))[:, None])[:, 6]).sum() > 0: tun = (tun[0], tun[1][:, ::-1], -tun[2], tun[3])
    tun[2][:] = igual(tun[2], nr_, len(pf)); ult = (nr_ - 1) * len(pf); corte = np.where(np.cos(t[::2]) > .12, 5, 8)      # rojo hasta el filo de adentro; adelante solo el labio: por atras el hoyo se ve negro, como en la foto
    def tira_(roja): fi = (tun[1] // len(pf)).min(1); fi = np.where((tun[1] // len(pf)).max(1) - fi > 1, nr_ - 2, fi); k = ((tun[1] % len(pf)).min(1) < corte[fi]) == roja; t_ = np.where(tun[1][k] >= ult, tun[1][k] - ult, tun[1][k]); u, i = np.unique(t_, return_inverse=True); return tun[0][u], i.reshape(-1, 3), tun[2][u], tun[3][u]
    rojo, negro = tira_(True), tira_(False); P['ojos'] = deTubo(suma(ojos, rojo, espejo(rojo))); k_ = P['forro']; P['forro'] = deTubo(suma((k_['v'], k_['f'], k_['n']), negro, espejo(negro)))
    # cinta: pasa por encima de la dona siguiendo su envolvente
    ymed = F.CINTA_Y; D = dona[0]; D = D[np.abs(D[:, 1] - ymed) < 1.0]; ue = np.array([cu - RA + .06, cu + RA + .02]); ext = S.ajusta(F.sup(ue, np.full(2, ymed), .0)[0], 6); ext = ext + S.normal(ext) * .01; q = np.r_[D[:, [0, 2]], ext[:, [0, 2]]]
    h = q[ConvexHull(q).vertices]; k0, k1 = [np.argmin(np.hypot(*(h - e[[0, 2]]).T)) for e in ext]; c1, c2 = [np.roll(h, -a, 0)[:(b_ - a) % len(h) + 1] for a, b_ in ((k0, k1), (k1, k0))]; no = F.sup(np.array([cu]), np.array([cy]))[1][0][[0, 2]]; ch = c1 if (c1 @ no).max() > (c2 @ no).max() else c2[::-1]; ch = ch if ch[0, 1] < ch[-1, 1] else ch[::-1]
    ch = remuestrea(ch, .02); ch = np.r_[ch[:1], suave(ch, 9)[1:-1], ch[-1:]]; ch = remuestrea(ch, .17); tc = uni(np.gradient(ch, axis=0)); nc = np.stack([tc[:, 1], -tc[:, 0]], 1); nc *= np.sign(nc[:, :1].mean()); a_, b_ = ch + nc * .045, ch
    comba = np.sin(np.linspace(0, np.pi, len(ch))); perf = [(-1.05, -.02), (-1.063, .012), (-1.055, .040), (-1.03, .056), (-.98, .062), (-.93, .050), (-.88, .044), (-.83, .050), (-.76, .062), (-.6, .072), (-.4, .078), (-.2, .08), (0, .08)]; perf = perf + [(-x, z) for x, z in perf[-2::-1]] + [(.6, -.022), (.2, -.022), (-.2, -.022), (-.6, -.022)]
    G = np.stack([np.stack([ch[:, 0] + nc[:, 0] * z, np.full(len(ch), ymed + x), ch[:, 1] + nc[:, 1] * z], 1) for x, z in perf], 1); fu = np.repeat(np.stack([nc[:, 0], 0 * nc[:, 0], nc[:, 1]], 1)[:, None], len(perf), 1); fu[:, 25:] *= -1
    ci = sabana(G, True); ci = ci if (ci[2] * fu.reshape(-1, 3)).sum() > 0 else (ci[0], ci[1][:, ::-1], -ci[2], ci[3]); caps = []
    for r_, d_ in ((0, -tc[0]), (len(ch) - 1, tc[-1])):
        v = G[r_]; v = np.r_[v, [v.mean(0)]]; m = len(perf); f = np.c_[np.arange(m), (np.arange(m) + 1) % m, np.full(m, m)]; n = np.tile([d_[0], 0, d_[1]], (m + 1, 1)); caps.append((v, orienta(v, f, n), n, v[:, :2]))
    ci = suma(ci, *caps); P['cintas'] = dict(deTubo(suma(ci, espejo(ci))), eje=ch)      # eje: el largo de la cinta, para su cuarteado en texturas.py
    # la dona va aparte donde la cinta la tapa: el logo de la cinta no debe confundirla con otra capa de piel
    q = dona[0][dona[1]].mean(1); i = np.argmin(np.hypot(q[:, None, 0] - ch[None, :, 0], q[:, None, 2] - ch[None, :, 1]), 1); d = ((q[:, [0, 2]] - ch[i]) * nc[i]).sum(1); k = ~((np.abs(q[:, 1] - ymed) < .84) & (d > -.5) & (np.hypot(*(q[:, [0, 2]] - ch[i]).T) < .5)); 
    for z, k_ in (('orejas', k), ('orejas-tapada', ~k)): u, i = np.unique(dona[1][k_], return_inverse=True); q = (dona[0][u], i.reshape(-1, 3), dona[2][u], dona[3][u]); P[z] = deTubo(suma(q, espejo(q)))
    P['orejas']['aro'] = ARO      # rejilla del aro: de ahi salen sus frunces en texturas.py
    CINTA = (ch, nc, ymed); log('orejas')

    # ---------- agujetas ----------
    ra = .180; ojs = F.toca('atras', [(546, y) for y in (227, 350, 470, 585, 705)]); lz, orif = [], []
    borde_x = lambda y: np.interp(y, *(lambda q: (q[:, 1], q[:, 0]))(np.sort(d3[(b[:, 0] < .6) & (b[:, 1] > 4.7) & (b[:, 1] < 11.2)][::3], axis=0)[:, [0, 1]]))
    zb = float(np.median(d3[(b[:, 0] < .5) & (b[:, 1] > 5.2) & (b[:, 1] < 10.3), 2])); xb = float(np.median(d3[(b[:, 0] < .5) & (b[:, 1] > 5.2) & (b[:, 1] < 10.3), 0]))
    def ojal(k, s): p, n = F.sup(ojs[[k], 0], ojs[[k], 1], -.03, s); return p[0], n[0]
    for k in range(5):
        for s, arriba in ((1, True), (-1, False)):
            p, n = ojal(k, s); alt = ra + .035
            if k < 4:
                q, nq = ojal(k + 1, -s); y = lambda x: p[1] + (q[1] - p[1]) * (p[0] - x) / (p[0] - q[0]); sg = np.sign(p[0]); ov = -.17 if arriba else .13
                c = [p - n * .42, p - n * .12, p + (n * .55 + uni(q - p) * .45) * .20, p + uni(q - p) * .42 + n * (alt - .02), [xb * sg * 1.0, y(xb * sg) + .15, zb - .15 - ra * .85], [.0, y(0), zb + ov + (-.02 if arriba else .05)], [-xb * sg * .72, y(-xb * sg * .72), zb + .155 + ra * .55], [-xb * sg * 1.75, y(-xb * sg * 1.75), zb + .62], q - nq * .66 + [0, .10, 0], q - nq * .42]
            else: c = [p - n * .42, p - n * .12, p + (n * .55 + np.array([-s, -.1, -.3]) * .45) * .20, p + np.array([-s, -.08, -.55]) * .40 + n * (alt - .06), [xb * s, p[1] - .22, zb - .15 - ra * .9], [.10 * s, 4.80, zb - .34]]
            c = remuestrea(curva(np.array(c), 160), .10); lz.append(tubo(c, ra, ra, lados=9, fuera=np.tile([0, .3, -1.], (len(c), 1))))
    p, n = ojal(0, 1); c = np.array([p - n * .42, p - n * .62 + [0, .05, .05], [.55, p[1] - .05, zb + .75], [0, p[1] - .12, zb + .72]]); c = curva(np.r_[c, (c * [-1, 1, 1])[::-1][1:]], 80); lz.append(tubo(remuestrea(c, .1), ra, ra, lados=9, fuera=np.tile([0, 1., 0], (len(remuestrea(c, .1)), 1))))
    # mono: nudo y dos lazos que cuelgan hacia atras hasta la mesa
    zk = zb - .42; zn = zk - .42; yk = 4.86; r2 = .155; cuerda = lambda c, r=r2, paso_=.10: tubo(*(lambda c: (c, r, r))(remuestrea(curva(np.array(c, float), 260), paso_)), lados=9, fuera=np.tile([.15, .1, -1.], (len(remuestrea(curva(np.array(c, float), 260), paso_)), 1)), tapas=True)
    for s, dz, dy in ((1, 0, 0), (-1, .30, .16)):
        lz.append(cuerda([[.05 * s, yk + .10, zn + .10], [.13 * s, yk - .10, zn - .20], [.30 * s, yk - .42, zn - .34], [.50 * s, yk - 1.2, zn - .48 + dz * .5], [.82 * s, yk - 2.6, zn - .93 + dz], [1.06 * s, 1.0 + dy, zn - 1.10 + dz], [1.04 * s, .42 + dy, zn - .90 + dz], [.72 * s, .165 + dy, zn - .50 + dz], [.38 * s, .42 + dy, zn - .16 + dz], [.25 * s, 1.0 + dy, zn + .02 + dz], [.25 * s, yk - 2.6, zn + .12 + dz * .7], [.24 * s, yk - 1.2, zn + .02 + dz * .3], [.17 * s, yk - .45, zn - .06], [.06 * s, yk - .10, zn + .08]]))
    lz.append(cuerda([[-.30, yk - .02, zn + .30], [-.42, yk + .12, zn + .02], [-.22, yk + .20, zn - .22], [.10, yk + .10, zn - .27], [.38, yk - .06, zn - .10], [.40, yk - .12, zn + .20]], .165))
    lz.append(cuerda([[.30, yk + .22, zn + .28], [.38, yk + .28, zn - .02], [.10, yk + .26, zn - .30], [-.10, yk - .06, zn - .42], [-.12, yk - .30, zn - .28], [-.04, yk - .32, zn + .05]], .165))
    for s in (1, -1): lz.append(cuerda([[xb * s * 1.05, yk + .02 - .10, zb - .30], [.30 * s, yk + .02, zb - .45], [.12 * s, yk + .02, zn + .16], [-.05 * s, yk, zn]], .17))
    # ---------- correas de arriba: cinco presillas y el cordon que las une ----------
    cor, cen = [], []; ZT = lambda u: np.interp(u, *(lambda q: (q[:, 0], q[:, 1]))(F.BORDE[F.BORDE[:, 1] > 10.8][np.argsort(F.BORDE[F.BORDE[:, 1] > 10.8][:, 0])]))
    ue = lambda px_: float(F.de_lado([(px_, 180)])[0, 0]); hil = []
    def presilla(u, d, largo_, alto_, ancho=1.50, lado=1):
        y = float(ZT(u)); p = F.fondo(np.array([u]), np.array([y]), np.array([-.42]), lado)[0]; d = np.array([d[0] * lado, 0, d[1]]); d /= np.linalg.norm(d); w = np.array([d[2], 0, -d[0]]); up = np.array([0, 1., 0]); L_ = largo_
        c = np.array([[.02, -.40], [.0, -.08], [.06, .32 * alto_], [.34, .76 * alto_], [.84, alto_], [max(L_ - 1.05, 1.02), alto_ * 1.03], [L_ - .34, alto_ * .90], [L_, alto_ * .50], [L_ - .34, alto_ * .10], [L_ - 1.05, -.03], [L_ * .30, -.05], [.17, -.11], [.04, -.42]]); c = curva(c, 600); l = largo(c) + .16 * np.r_[0, np.cumsum(np.abs(np.diff(np.unwrap(np.arctan2(*np.gradient(c, axis=0).T[::-1])))))]; q = np.linspace(0, l[-1], int(l[-1] / .155) + 1); c = np.stack([np.interp(q, l, c[:, k]) for k in (0, 1)], 1)      # mas puntos donde dobla
        # los pies siguen la orilla de la careta a todo lo ancho: asi las puntas de los vivos quedan metidas en el acolchado, sin munones a la vista
        cae = 1 - paso(c[:, :1] / (.8 * L_)); s = np.linspace(-1.6, 1.6, 321)
        def en_(a):
            h_, th = F.d_ext(*(p + w * a + d * s[:, None]).T); i = np.argmin(np.abs(h_ + .42) + .02 * np.abs(s)); return p + w * a + (c[:, :1] + s[i] * cae) * d + (c[:, 1:] + (float(ZT(F.u_de_th(th[i]))) - y) * cae) * up
        C3 = en_(0.); tt = uni(np.gradient(C3, axis=0)); nn = uni(np.cross(tt, w)); nn = nn if (nn[len(nn) // 4] @ up) > 0 else -nn; m = ancho / 2
        pf = [(-m, 0), (-m, .045), (-m * .8, .062), (-m * .4, .08), (0, .085), (m * .4, .08), (m * .8, .062), (m, .045), (m, 0), (m, -.035), (m * .4, -.035), (-m * .4, -.035), (-m, -.035)]
        G = np.stack([en_(a) + nn * h_ for a, h_ in pf], 1); s_ = sabana(G, True); ref = np.stack([nn * np.sign(h_ + 1e-6) for a, h_ in pf], 1); cor.append(s_ if (s_[2] * ref.reshape(-1, 3)).sum() > 0 else (s_[0], s_[1][:, ::-1], -s_[2], s_[3]))
        for sg in (-1, 1):
            q = en_(sg * (m + .02)); vivos.append(tubo(q, .095, .095, lados=8, fuera=nn)); k = slice(4, len(C3) * 45 // 100); hil.append((en_(sg * (m - .15))[k] + nn[k] * .072, nn[k])); assert S.sdf(q[[0, -1]]).max() < -.09, 'punta de vivo a la vista'
        cen.append((p + d * (L_ - .62) + up * (alto_ - .30), w * (1 if w[2] >= 0 else -1), ancho))
    ub, uf = ue(378), ue(745)
    for s in (1, -1): presilla(ub, (-.72, .69), 2.25, 12.76 - float(ZT(ub)), lado=s); presilla(uf, (-.94, -.34), 1.95, 12.76 - float(ZT(uf)), lado=s)
    presilla(UF, (0, -1.), 2.75, .92, 1.60)
    # el cordon: un solo lazo redondo que cruza las cinco presillas por dentro, a lo largo de cada una, y no tiene puntas
    BL, FL, BR, FR, FC = cen; q = []
    for (o, w, an), sg in ((BL, 1), (FL, 1), (FC, 0), (FR, -1), (BR, -1)):
        w = w * sg if sg else np.array([-1., 0, 0]); q += [o - w * an * .2, o, o + w * an * .2]
    q = np.array(q); c = curva(np.r_[q, q[:1]], 600, s=.05, cerrada=True); c = remuestrea(c, .13)[:-1]
    from scipy.spatial import cKDTree      # donde roza una correa o su vivo se hace a un lado, y se vuelve a emparejar
    a = np.concatenate([np.r_[m[0], m[0][m[1]].mean(1), (m[0][m[1][:, 0]] + m[0][m[1][:, 1]]) / 2] for m in cor + vivos[1:]]); a = cKDTree(a)
    for _ in range(80): d, i = a.query(c); h = (c - a.data[i]) / (d[:, None] + 1e-6) * np.clip(.21 - d, 0, None)[:, None]; c = gaussian_filter1d(c + h, .9, axis=0, mode='wrap')
    c = remuestrea(np.r_[c, c[:1]], .13)[:-1]; CORDON = c; lz.append(tubo(c, .175, .175, lados=12, cerrado=True, fuera=np.tile([0, 1., 0], (len(c), 1)))); P['correas'] = deTubo(suma(*cor))
    P['agujetas'] = dict(deTubo(suma(*lz)), cordon=CORDON); log('agujetas y correas')
    # solapa de adentro en las esquinas de atras; termina bajo el pie de la correa, que le tapa la punta
    us = np.linspace(.44, 4.15, 56); yt = np.interp(us, [.44, .62, .95, 1.5, 2.3, 3.1, 3.6, 4.15], [11.45, 11.88, 12.12, 12.18, 11.98, 11.52, 11.40, 11.36]); yt = gaussian_filter1d(yt, 2, mode='nearest'); sol = []
    G = []
    for k_, hh_ in ((0, -.62), (1, -.76)): G.append(np.stack([F.fondo(us, np.full(56, 9.6) + (yt - 9.6) * f_, hh_ + .42 * (1 - f_) ** 2) for f_ in (0, .4, .8, 1)] if k_ == 0 else [F.fondo(us, np.full(56, 9.6) + (yt - 9.6) * f_, hh_ + .42 * (1 - f_) ** 2) for f_ in (1, .8, .4, 0)], 1))
    G = np.concatenate(G, 1); s_ = sabana(G, True); nf = F.sup(us, yt)[1]; s_ = s_ if (s_[2].reshape(G.shape)[:, 1] * nf).sum() > 0 else (s_[0], s_[1][:, ::-1], -s_[2], s_[3]); k_ = P['forro']; P['forro'] = deTubo(suma((k_['v'], k_['f'], k_['n']), s_, espejo(s_)))
    c = np.r_[F.fondo(us[:1], np.linspace(9.6, yt[0], 8)[:-1], -.69 + .42 * np.linspace(1, 0, 8)[:-1] ** 2), F.fondo(us, yt, -.69), F.fondo(us[-1:], yt[-1] - np.linspace(0, .75, 9)[1:], -.69 + .42 * paso(np.linspace(0, 1, 9)[1:]))]; c = remuestrea(suave(c, 1), .12); t_ = tubo(c, .12, .12, lados=8, fuera=np.tile([.4, .3, -1.], (len(c), 1))); vivos += [t_, espejo(t_)]
    P['ribete'] = deTubo(suma(*vivos)); P['ribete']['orilla'] = len(vivos[0][0])      # vertices del lazo de la orilla; lo demas es de las correas

    # ---------- puntadas, del color de la zona donde van ----------
    H_ = {k: [] for k in ('frente', 'ladoder', 'ladoizq', 'atras', 'tiras', 'cintas', 'correas')}
    def cose(c, cond=None, h=None, **k):
        """Puntadas sobre la piel en la curva (u, y), repartidas por zona."""
        c = remuestrea(c, .05); p = F.fondo(c[:, 0], c[:, 1], -lee(C.REC, *c.T) - lee(C.OJO, *c.T)) if h is None else F.fondo(c[:, 0], c[:, 1], h); p = S.ajusta(p, 4); n = S.normal(p); ok = np.ones(len(c), bool) if cond is None else cond(c)
        for i in np.split(np.arange(len(c)), np.where(np.diff(ok.astype(int)))[0] + 1):
            if len(i) < 5 or not ok[i[0]]: continue
            for m in puntadas(p[i], n[i], **k):
                q = m[0].mean(0); d, th = F.d_ext(*q[:, None]); u = F.u_de_th(th); y = q[1:2]; sl, st, sf = [lee(M, u, y)[0] for M in (C.S_LADO, C.S_TIRA, C.S_FRENTE)]; atr = sl < 0
                H_['tiras' if atr and st < 0 else 'atras' if atr else 'frente' if sf > 0 and y[0] > 5.2 else 'ladoizq'].append(m); e = espejo(m); H_['tiras' if atr and st < 0 else 'atras' if atr else 'frente' if sf > 0 and y[0] > 5.2 else 'ladoder'].append(e)
    lejos = lambda M, d: (lambda c: lee(M, c[:, 0], c[:, 1]) < -d); fuera_dona = lambda c: lee(C.C_DONA, c[:, 0], c[:, 1]) > .16
    s_ = 1 if lee(C.C_BORDE, *desplaza(F.BORDE, .2)[len(F.BORDE) // 2][:, None])[0] < 0 else -1; cose(desplaza(F.BORDE, s_ * .285))
    y_ = lambda c: lejos(C.C_BORDE, .30)(c) & fuera_dona(c)
    for d in (-.10, .10): cose(desplaza(F.C_LADO, d), y_); cose(desplaza(F.C_TIRA, d), y_)
    cose(desplaza(F.C_CORTA, .07), y_)
    q = desplaza(F.C_FRENTE, .085); q = q if lee(C.S_FRENTE, *q[len(q) // 2][:, None])[0] > 0 else desplaza(F.C_FRENTE, -.085); cose(q, lambda c: lejos(C.C_BORDE, .30)(c) & (lee(C.C_VENT, *c.T) > .30))
    for k in (.12, .25): cose(np.r_[C.elipse(k), C.elipse(k)[:1]], lambda c: (lee(C.S_LADO, *c.T) < -.12) & lejos(C.C_BORDE, .3)(c), paso_=.15, lar=.10)
    yy = np.linspace(.8, 3.05, 40); cose(np.c_[np.full(40, UF - .09), yy], lar=.10, paso_=.15)
    v = F.VENT; k = (v[:, 0] < UF - .02); cose(v[k], h=-.78, paso_=.15, lar=.10, r=.019, alza=-.004)      # casi al ras: en el labio se ven de perfil
    ch, nc, ym = CINTA
    for w_ in (-.93, -.81, .81, .93):
        p = np.stack([ch[:, 0] + nc[:, 0] * .052, np.full(len(ch), ym + w_), ch[:, 1] + nc[:, 1] * .052], 1)[1:-1]; n = np.stack([nc[:, 0], 0 * nc[:, 0], nc[:, 1]], 1)[1:-1]; m = puntadas(p, n, paso_=.15, lar=.10, r=.019); H_['cintas'] += m + [espejo(k) for k in m]
    for c, n in hil: H_['correas'] += puntadas(c, n, paso_=.2, lar=.13, r=.018)
    for k, m in H_.items(): m = suma(*m); P['hilo-' + k] = dict(v=m[0], f=m[1], n=m[2])
    # ---------- ovalo de hule ----------
    P['ovalo'] = ovalo(S); return P

def fina(S, m, L):
    for _ in range(5): m = parte(*m, L)
    v, f = S.ajusta(m[0], 2), m[1]; e = np.sort(np.r_[f[:, :2], f[:, 1:], f[:, ::2]], 1); e, c = np.unique(e, axis=0, return_counts=True); libre = np.ones(len(v), bool); libre[e[c == 1]] = False
    for _ in range(12):      # triangulos volteados: sus vertices van al promedio de los vecinos
        n = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]]); a = (uni(n) * S.normal(v[f].mean(1))).sum(1); mal = a * np.sign(np.median(a)) < .55
        if not mal.any(): break
        q = np.zeros(len(v), bool); q[f[mal]] = True; q &= libre; s, k = np.zeros_like(v), np.zeros(len(v)); np.add.at(s, e[:, 0], v[e[:, 1]]); np.add.at(s, e[:, 1], v[e[:, 0]]); np.add.at(k, e.ravel(), 1); v[q] = s[q] / k[q, None]; v[q] = S.ajusta(v[q], 2)
    log(f'volteados {mal.sum()} de {len(f)}'); return v, f
def suelda(m, de, a):
    """Une los vertices repetidos donde cierra un lazo: sin eso, la sombra horneada deja una raya."""
    i = np.arange(len(m[0])); i[de] = i[a]; u, f = np.unique(i[m[1]], return_inverse=True); f = f.reshape(-1, 3); f = f[(f[:, 0] != f[:, 1]) & (f[:, 1] != f[:, 2]) & (f[:, 0] != f[:, 2])]; return (m[0][u], f, m[2][u], *(q[u] for q in m[3:]))
def rng_(s): return np.random.default_rng(s)
def igual(N, n, m):
    """Junta las normales de la primera y la ultima fila de un lazo cerrado."""
    N = N.reshape(n, m, 3).copy(); a = uni(N[0] + N[-1]); N[0] = N[-1] = a; return N.reshape(-1, 3)
def cruza1(S, p, e):
    """s donde el rayo p + s e pasa de fuera al interior de la careta, del lado del forro."""
    s = np.linspace(.6, -2.6, 321); q = p + s[:, None] * e; d, th = F.d_ext(*q.T); g_ = -(d + lee(C.GRUESO, F.u_de_th(th), q[:, 1])); return s[np.argmax(g_ > 0)]
OV = F.OVALO
def ovalo(S):
    """Hule con volumen, igual al del guante, pegado a la curva del frente."""
    ax, bx = OV['ax'], OV['bx']; rr = np.r_[np.linspace(0, .93, 9), .955, .975, .99, 1.0, 1.0]; hz = np.r_[np.full(9, .085), .083, .074, .056, .03, -.05]; na = 96; th = np.linspace(0, 2 * np.pi, na + 1); X, Y = ax * rr[:, None] * np.cos(th), bx * rr[:, None] * np.sin(th)
    # largo medido sobre la piel: a lo ancho por la planta
    u = UF - X; p, n = F.sup(np.abs(u), OV['y'] + Y, 0.); p[..., 0] *= np.where(u > UF, 1, 1); p, n = sobre_frente(S, X, OV['y'] + Y); gv = p + n * hz[:, None, None]; m = sabana(gv, hacia=n); N = m[2].reshape(gv.shape); N[:2] = uni(n[:2]); N[:, 0] = N[:, -1] = uni(N[:, 0] + N[:, -1])
    i = np.arange(gv.shape[0]) * gv.shape[1]; m = suelda((m[0], m[1], N.reshape(-1, 3), np.stack([.5 + X.ravel() / (2 * ax), .5 + Y.ravel() / (2 * bx)], 1)), i + na, i); return dict(v=m[0], f=m[1], n=m[2], uv=m[3])
def sobre_frente(S, s, y):
    """Punto de la piel del frente a s unidades del centro medidas sobre la curva, a la altura y."""
    x = np.linspace(-3, 3, 241); c = np.stack([x, np.full(241, OV['y']), np.full(241, 5.6)], 1)
    for _ in range(14): d = S.sdf(c); c[:, 2] -= d
    x = np.interp(s, largo(c) - np.interp(0, x, largo(c)), x); p = np.stack([x, y, np.full(x.shape, 5.6)], -1).reshape(-1, 3)
    for _ in range(14): p[:, 2] -= S.sdf(p)
    n = S.normal(p); n = n.reshape(*x.shape, 3); return p.reshape(*x.shape, 3), uni(gaussian_filter(n, (1, 1, 0), mode='nearest'))
