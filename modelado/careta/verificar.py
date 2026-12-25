"""Mide la silueta de la careta contra las 4 referencias. uso: verificar.py carpeta [ajusta]
Cada foto se interpreta con su propia camara (forma.CAM): centro, escala, distancia y altura del ojo. 'ajusta' busca la camara que mejor casa y la imprime."""
import sys; sys.path[:0] = [__file__.rsplit('/', 1)[0], __file__.rsplit('/', 2)[0]]
import pickle, json, numpy as np, cv2, forma as F
from PIL import Image
R = __file__.rsplit('/', 3)[0]; SAL = sys.argv[1]; P = pickle.load(open(SAL + '/piezas.pkl', 'rb')); LADO = 1254
def llena(m): n, l, s, _ = cv2.connectedComponentsWithStats(1 - m.astype(np.uint8), connectivity=4); return ~((l == l[0, 0]))
def foto(v):
    """Silueta de la foto: lo negro y lo rojo, mas lo blanco encerrado (ovalo). El reflejo del piso es gris claro y queda fuera."""
    a = np.array(Image.open(R + f'/referencia/v3/careta-{v}.webp').convert('RGB')).astype(int); m = ((a.max(2) < 150) | (a.max(2) - a.min(2) > 70)).astype(np.uint8); n, l, s, _ = cv2.connectedComponentsWithStats(m); m = (l == 1 + np.argmax(s[1:, 4])).astype(np.uint8)
    if v.startswith('lado'):      # el ovalo blanco toca la orilla del frente: se cierra con la curva del frente
        p = np.array([(1055, 281), (1066, 303), (1078, 340), (1083, 380), (1082, 420), (1072, 455), (1040, 470), (1000, 470), (1000, 281)]); p = p if v == 'lado-derecho' else np.array([(1254 - x_, y_) for x_, y_ in p]); cv2.fillPoly(m, [p], 1)
    return llena(m)
def modelo(v, piezas, esc=1., cam=None):
    q = F.CAM[v]; F.CAM[v] = tuple(cam) + (q[5],) if cam is not None else q; m = np.zeros((int(LADO * esc),) * 2, np.uint8)
    for k in piezas:
        p = P[k]; f = p['f']; f = f[f.max(1) < p['orilla']] if v == 'frente' and 'orilla' in p else f; t = np.round(F.proyecta(v, p['v']) * esc * 16).astype(np.int32)[f]; [cv2.fillConvexPoly(m, x, 1, cv2.LINE_8, 4) for x in t]
    F.CAM[v] = q; return llena(m)
iou = lambda a, b: float((a & b).sum() / (a | b).sum())
def bordes(a, b):
    c = lambda m: cv2.Canny(m.astype(np.uint8) * 255, 50, 150); d = cv2.distanceTransform((c(b) == 0).astype(np.uint8), cv2.DIST_L2, 5)[c(a) > 0]; return round(float(d.mean()), 2), round(float(np.percentile(d, 95)), 2)
TODO = [k for k in P if not k.startswith('hilo')]
if __name__ == '__main__':
    res = {}; vis = []
    for v in F.CAM:
        r = foto(v); ks = [k for k in TODO if not (v == 'frente' and k in ('correas', 'agujetas'))]
        if 'ajusta' in sys.argv:
            from scipy.optimize import minimize
            e = .25; r_ = cv2.resize(r.astype(np.uint8), (int(LADO * e),) * 2, interpolation=cv2.INTER_AREA) > 0; c0 = np.array(F.CAM[v][:5]); u = np.array([10, 10, 2, 12, 1.]); f = lambda x: -iou(modelo(v, ['frente', 'ladoder', 'ladoizq', 'atras', 'tiras', 'ribete', 'cintas', 'orejas', 'ovalo'] + (['correas', 'agujetas'] if v != 'frente' else []), e, c0 + x * u), r_) + .0004 * (x * x).sum()
            x = minimize(f, np.zeros(5), method='Powell', options=dict(maxiter=4, xtol=.05, ftol=1e-4)).x; print(v, 'camara', (c0 + x * u).round(2).tolist(), 'antes', round(iou(modelo(v, ks), r), 4), 'despues', round(iou(modelo(v, ks, 1., c0 + x * u), r), 4), flush=True); continue
        m = modelo(v, ks); d = bordes(m, r); res[v] = dict(silueta_iou=round(iou(m, r), 4), desvio_medio_px=d[0], p95_px=d[1], alto_px=int(np.ptp(np.where(r)[0]) + 1), camara=dict(zip(('centro_x', 'centro_y', 'px_por_unidad', 'distancia', 'altura'), F.CAM[v][:5])))
        if v == 'frente': res[v]['silueta_iou_con_correas'] = round(iou(modelo(v, TODO), r), 4); res[v]['nota'] = 'La foto de frente no ensena las correas de arriba ni el cordon, que si salen en las otras tres: no cuentan en silueta_iou.'
        o = np.full((LADO, LADO, 3), 255, np.uint8); o[r & m] = (205, 205, 205); o[r & ~m] = (220, 40, 40); o[m & ~r] = (40, 80, 220); vis.append(o)
    if res:
        print(json.dumps(res, indent=1, ensure_ascii=False)); json.dump(res, open(R + '/modelado/careta/fidelidad.json', 'w'), indent=1, ensure_ascii=False); Image.fromarray(np.vstack([np.hstack(vis[:2]), np.hstack(vis[2:])])).resize((1600, 1600)).save(SAL + '/comparacion.png')
