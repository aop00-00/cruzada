"""Mide la fidelidad contra las referencias: silueta y zonas, en proyeccion ortografica.
uso: verificar.py carpeta  -> imprime metricas y guarda comparacion.png"""
import sys, pickle, json, numpy as np, cv2
from PIL import Image
R = __file__.rsplit('/', 2)[0]; SAL = sys.argv[1]; CX = {'dorso': 397.5, 'palma': 1167.5}
P = pickle.load(open(SAL + '/piezas.pkl', 'rb')); W = np.array(Image.open(R + '/referencia/v2/guante-blanco.jpg').convert('RGB')); C = np.array(Image.open(R + '/referencia/v2/guante-color.jpg').convert('RGB').resize((1664, 2080), Image.LANCZOS))
sil = cv2.GaussianBlur(W.max(2), (0, 0), 1.2) > 26; hsv = cv2.cvtColor(cv2.bilateralFilter(C, 9, 40, 7), cv2.COLOR_RGB2HSV).astype(int); H, S, V = hsv[..., 0] * 2, hsv[..., 1], hsv[..., 2]
def mapa(v):
    """Pinta cada triangulo de atras hacia adelante con el numero de su pieza (4x submuestreo por coordenadas fraccionarias)."""
    sg = 1 if v == 'palma' else -1; T, Zm, Id = [], [], []
    for i, (k, p) in enumerate(sorted(P.items())):
        if k in ('z10', 'z11', 'z12', 'caballero', 'hilo', 'aros', 'orificios'): continue
        t = p['v'][p['f']]; n = np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0])[:, 2] * sg; t = t[n > 0]; T.append(t); Zm.append(t[..., 2].mean(1) * sg); Id.append(np.full(len(t), i + 1))
    T, Zm, Id = map(np.concatenate, (T, Zm, Id)); o = np.argsort(Zm); m = np.zeros((2080, 1664), np.uint8); q = np.round(np.stack([T[..., 0] * 100 + CX[v], 1735 - T[..., 1] * 100], -1) * 16).astype(np.int32)
    for j in o: cv2.fillConvexPoly(m, q[j], int(Id[j]), cv2.LINE_8, 4)
    return m
N = {k: i + 1 for i, k in enumerate(sorted(P))}; res = {}; vis = []; SILS = {}
for v, (a, b) in {'dorso': (0, 845), 'palma': (845, 1664)}.items():
    m = mapa(v)[:, a:b]; r = sil[:, a:b].copy(); r[1728:] = False; mm = m > 0; mm[1728:] = False; n, lab, st, _ = cv2.connectedComponentsWithStats(r.astype(np.uint8)); r = lab == 1 + np.argmax(st[1:, 4]); r = cv2.morphologyEx(r.astype(np.uint8), cv2.MORPH_CLOSE, np.ones((9, 9))) > 0
    q = cv2.copyMakeBorder(r.astype(np.uint8), 1, 1, 1, 1, cv2.BORDER_CONSTANT); ff = q.copy(); cv2.floodFill(ff, None, (0, 0), 1); r = r | (ff[1:-1, 1:-1] == 0)
    iou = (mm & r).sum() / (mm | r).sum(); c1 = cv2.Canny(mm.astype(np.uint8) * 255, 50, 150) > 0; d = cv2.distanceTransform((cv2.Canny(r.astype(np.uint8) * 255, 50, 150) == 0).astype(np.uint8), cv2.DIST_L2, 5)[c1]
    res[v] = dict(silueta_iou=round(float(iou), 4), desvio_medio_px=round(float(d.mean()), 2), p95_px=round(float(np.percentile(d, 95)), 2), alto_px=1456)
    h, s_, vv = H[:, a:b], S[:, a:b], V[:, a:b]; X = np.arange(a, b)[None]; Y = np.arange(2080)[:, None]; cr = (s_ > 70) & r
    ref = {'dorso': dict(z01=cr & (h > 195) & (h < 250), z02=cr & (h > 12) & (h < 40) & (Y > 1200), z04=cr & ((h < 12) | (h > 340))),
           'palma': dict(z01=cr & (h > 198) & (h < 250) & (Y < 760) & ~((X > 1280) & (Y > 640)), z05=cr & ((h < 12) | (h > 325)) & (vv > 150) & (s_ < 165) & (X > 1300) & (X < 1475) & (Y > 540), z06=cr & (h > 195) & (h < 215) & (vv > 120) & (Y > 660) & (X > 1270), z07=cr & (h > 85) & (h < 165))}[v]
    def llena(k):
        cs, _ = cv2.findContours(cv2.morphologyEx(k.astype(np.uint8), cv2.MORPH_CLOSE, np.ones((13, 13))), cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE); o = np.zeros(k.shape, np.uint8); cv2.drawContours(o, [c for c in cs if cv2.contourArea(c) > 400], -1, 1, -1); return o > 0
    SILS[v] = np.roll(r, -int(round(CX[v] - a)) + 420, 1)[:, :819]
    for z, k in ref.items():      # los logos y puntadas que van encima no cuentan como huecos
        g = llena(m == N[z]); k = llena(k); e = cv2.Canny(g.astype(np.uint8) * 255, 50, 150) > 0; res[v][z + '_iou'] = round(float((g & k).sum() / ((g | k).sum() + 1)), 3)
    o = np.array(C[:, a:b]); cs, _ = cv2.findContours(mm.astype(np.uint8), cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE); cv2.drawContours(o, cs, -1, (255, 255, 255), 2)
    for z in ('z01', 'z02', 'z04', 'z05', 'z06', 'z07', 'z08', 'z03'): cs, _ = cv2.findContours((m == N[z]).astype(np.uint8), cv2.RETR_LIST, cv2.CHAIN_APPROX_NONE); cv2.drawContours(o, [c for c in cs if len(c) > 60], -1, (255, 255, 0), 1)
    vis.append(o[260:1760])
a_, b_ = SILS['dorso'], SILS['palma']; mejor = max(((a_ & np.roll(b_, (dy, dx), (0, 1))).sum() / (a_ | np.roll(b_, (dy, dx), (0, 1))).sum() for dy in range(-10, 11, 2) for dx in range(-24, 25, 4))); res['referencia_dorso_vs_palma_iou'] = round(float(mejor), 4)
print(json.dumps(res, indent=1)); Image.fromarray(np.hstack(vis)).save(SAL + '/comparacion.png'); json.dump(res, open(R + '/modelado/fidelidad.json', 'w'), indent=1)
