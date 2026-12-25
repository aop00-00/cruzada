"""Mide la silueta del protector contra las cinco referencias.
Cada foto se interpreta con su propia escala y una camara cercana a su angulo nominal; se reporta tambien sin perspectiva y en el angulo exacto.
uso: verificar.py carpeta [vista]  -> imprime, guarda fidelidad.json y carpeta/comparacion-<vista>.png"""
import sys, pickle, json, numpy as np, cv2
from PIL import Image
from scipy.optimize import minimize
from concurrent.futures import ProcessPoolExecutor
R = __file__.rsplit('/', 3)[0]; AQ = __file__.rsplit('/', 1)[0]; SAL = sys.argv[1]; P = pickle.load(open(SAL + '/piezas.pkl', 'rb'))
VISTAS = {'frente-negro': 0, 'frente-dos-colores': 0, 'lado-izquierdo': 90, 'lado-derecho': -90, 'atras': 180}
triangulos = lambda con_mono: np.concatenate([p['v'][p['f']] for k, p in P.items() if not k.startswith('hilo') and k != 'orificios' and (con_mono or k not in ('z08', 'puntas'))]) - [0, 7.2, 0]
TR = triangulos(True); SM = triangulos(False)      # las fotos de lado no enseñan el moño: ahi no se cuenta
MARGEN = 90
def ralo(TR, paso=.16):
    """Malla gruesa para buscar la camara mas rapido: un punto por cubito."""
    q = TR.reshape(-1, 3); _, i, inv = np.unique(np.round(q / paso).astype(int), axis=0, return_index=True, return_inverse=True); f = inv.reshape(-1, 3); f = f[(f[:, 0] != f[:, 1]) & (f[:, 1] != f[:, 2]) & (f[:, 0] != f[:, 2])]; return q[i][f]
def mascara(n):
    a = np.array(Image.open(f'{R}/referencia/v3/protector-{n}.webp').convert('RGB')).astype(int); rojo = (a[..., 0] - a[..., 1:].max(2)) > 45
    if n == 'lado-izquierdo':      # fondo gris y piso con reflejo: solo cuentan la piel negra y lo rojo
        m = rojo | (a.max(2) < 82); m[1345:] = False; n_, lab, st, _ = cv2.connectedComponentsWithStats(m.astype(np.uint8)); m = lab == 1 + np.argmax(st[1:, 4]); m = cv2.morphologyEx(m.astype(np.uint8), cv2.MORPH_OPEN, np.ones((5, 5))) > 0
    elif n == 'frente-dos-colores': m = a.min(2) < 249; m = cv2.morphologyEx(m.astype(np.uint8), cv2.MORPH_CLOSE, np.ones((5, 5))) > 0
    else: m = a.min(2) < 200
    m = np.pad(m, MARGEN)      # si el modelo se sale de la foto tambien cuenta
    # huecos reales: sin contar el fondo, solo los de las piernas (y el que queda junto a la hebilla); el ovalo, la espada y la piel blanca se rellenan
    q = np.pad(m.astype(np.uint8), 1); n_, lab, st, ce = cv2.connectedComponentsWithStats((q == 0).astype(np.uint8), connectivity=4); W = m.shape[1]; hueco = [i for i in range(1, n_) if i == lab[0, 0] or (st[i, 4] > 900 and ce[i][1] > .42 * m.shape[0] and (VISTAS[n] in (90, -90) or abs(ce[i][0] - W / 2) > .16 * W))]
    return ~np.isin(lab, hueco)[1:-1, 1:-1]
def dibuja(x, W, H, k, TR=TR):
    """x: giro, inclinacion, 1/distancia, escala, cx, cy, aspecto vertical"""
    az, el, inv, s, cx, cy, asp = x; a, e = np.radians(az), np.radians(el); d = np.array([np.sin(a) * np.cos(e), np.sin(e), np.cos(a) * np.cos(e)]); r = np.array([np.cos(a), 0, -np.sin(a)]); u = np.cross(d, r); t = TR.reshape(-1, 3); f = 1 / (1 - (t @ d) * inv); q = np.stack([cx + (t @ r) * f * s, cy - (t @ u) * f * s * asp], 1) / k; q = q.reshape(-1, 3, 2); v = q[:, 1] - q[:, 0]; w = q[:, 2] - q[:, 0]; q = np.round(q[v[:, 0] * w[:, 1] - v[:, 1] * w[:, 0] < 0] * 16).astype(np.int32); m = np.zeros((H // k, W // k), np.uint8)
    for j in q: cv2.fillConvexPoly(m, j, 1, cv2.LINE_8, 4)
    return m > 0
iou = lambda a, b: float((a & b).sum() / (a | b).sum())
def vista(n):
    T0 = SM if abs(VISTAS[n]) == 90 else TR; T1 = ralo(T0); m = mascara(n); H, W = m.shape; k = 4; mk = m[:H // k * k:k, :W // k * k:k]; ys, xs = np.where(m); az = VISTAS[n]; s0 = (ys.max() - ys.min()) / 14.6 if n != 'atras' else (xs.max() - xs.min()) / 14.1; base = np.array([az, 0, 0, s0, (xs.max() + xs.min()) / 2, (ys.max() + ys.min()) / 2, 1.])
    es = np.array([4, 3, .006, s0 * .02, 10, 10, .04]); lim = np.array([12, 9 if n != 'atras' else 12, .040 if n == 'atras' else .022, 1e9, 1e9, 1e9, .30 if n == 'atras' else .06])
    def ajusta(libres, x0, it):
        def f(z):
            x = x0.copy(); x[libres] += z * es[libres]; fuera = np.clip(np.abs(x - base) - lim, 0, None)[[0, 1, 2, 6]].sum() + max(0, -x[2]) * 100 + (max(0, abs(x[0]) - 90) if abs(az) == 90 else 0); x[2] = np.clip(x[2], 0, .04); return 1 - iou(dibuja(x, W, H, k, T1), mk) + fuera
        z = minimize(f, np.zeros(len(libres)), method='Nelder-Mead', options=dict(maxfev=it, xatol=.01, fatol=2e-5, initial_simplex=np.r_[[np.zeros(len(libres))], np.eye(len(libres))])).x; x = x0.copy(); x[libres] += z * es[libres]; x[2] = np.clip(x[2], 0, .04); return x
    o = ajusta([3, 4, 5], base, 45); mejor = lambda l: min(l, key=lambda x: 1 - iou(dibuja(x, W, H, k, T1), mk)); p = []
    for dg, el in (((0, 2),) if az == 0 else ((np.sign(az) * -6, 1), (np.sign(az) * -9, 3)) if abs(az) == 90      # la correa cercana sale mas atras: la camara esta hacia el frente
                    else ((0, 8), (0, 3))): x = o.copy(); x[0] += dg; x[1] = el; x[2] = .006 if n != 'atras' else .025; p.append(ajusta([0, 1, 2, 3, 4, 5], ajusta([3, 4, 5], x, 40), 130))
    p = mejor(p); q = [ajusta([0, 1, 2, 3, 4, 5, 6], ajusta([0, 1, 2, 3, 4, 5, 6], p, 200), 160)]
    if n == 'atras': x = p.copy(); x[6] = .82; q.append(ajusta([0, 1, 2, 3, 4, 5, 6], ajusta([3, 4, 5], x, 40), 260))
    q = mejor(q); g = dibuja(q, W, H, 1, T0)
    a = np.array(Image.open(f'{R}/referencia/v3/protector-{n}.webp').convert('RGB')); a = np.pad(a, ((MARGEN, MARGEN), (MARGEN, MARGEN), (0, 0)), mode='edge'); v = (a * .5 + 110).astype(np.uint8); v[g & ~m] = [40, 120, 255]; v[m & ~g] = [255, 60, 40]; Image.fromarray(np.hstack([a, v])).save(f'{SAL}/comparacion-{n}.png')
    return n, dict(iou=round(iou(g, m), 4), iou_sin_aspecto=round(iou(dibuja(p, W, H, 1, T0), m), 4), iou_ortografica_exacta=round(iou(dibuja(o, W, H, 1, T0), m), 4), camara=dict(giro=round(q[0], 1), inclinacion=round(q[1], 1), distancia=round(1 / max(q[2], 1e-4)), px_por_unidad=round(q[3], 1), alto_entre_ancho=round(q[6], 3)))
if __name__ == '__main__':
    vs = sys.argv[2:] or list(VISTAS)
    with ProcessPoolExecutor(2) as ex: res = dict(ex.map(vista, vs))
    print(json.dumps(res, indent=1, ensure_ascii=False))
    if len(vs) == len(VISTAS): json.dump(dict(supuestos='1 unidad = 2 cm. Cada foto con su propia escala; ovalo, espada y ranura de la espalda cuentan como llenos. iou: camara con perspectiva suave cerca del angulo nominal y proporcion alto/ancho libre (hasta 6 %; atras hasta 30 %, porque esa foto esta achatada). De lado la camara puede girar hasta 12 grados hacia el frente (en las fotos la correa cercana sale mas atras que la lejana) y no se cuentan el moño ni las agujetas, que esas fotos no enseñan. iou_sin_aspecto: misma escala en los dos ejes. iou_ortografica_exacta: angulo exacto y sin perspectiva.', **res), open(AQ + '/fidelidad.json', 'w'), indent=1, ensure_ascii=False)
