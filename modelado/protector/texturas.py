"""Texturas del protector: relieve de la piel sacado de las fotos (sin su luz, sin logos ni costuras), costillas del resorte y tejido de las correas.
Todo se calcula de las referencias o con formulas. uso: texturas.py [carpeta para vistas de control]"""
import sys, numpy as np, cv2
from PIL import Image
from scipy.ndimage import gaussian_filter
R = __file__.rsplit('/', 3)[0]; OUT = R + '/public/moldes/protector/3d/'; CTRL = sys.argv[1] if len(sys.argv) > 1 else None
sys.path.insert(0, __file__.rsplit('/', 1)[0]); import silueta as F
G = lambda a, s: cv2.GaussianBlur(a.astype(np.float32), (0, 0), s); foto = lambda n: np.array(Image.open(f'{R}/referencia/v3/protector-{n}.webp').convert('RGB')).astype(np.float32); suave = lambda t: np.clip(t, 0, 1) ** 2 * (3 - 2 * np.clip(t, 0, 1))
PX = 80; VENTANA, LADOS = F.VENTANA, F.LADOS          # pixeles por unidad de los mapas
def rel(L, m, s1, s2):
    """Contraste relativo de banda, ignorando lo enmascarado."""
    m = m.astype(np.float32); base = G(L * m, s2) / (G(m, s2) + 1e-3); f = np.where(m > 0, L, base); return (G(f, s1) - base) / (base + 9) * G(m, 2)
def lleva(a, M, tam, orden=cv2.INTER_CUBIC): return cv2.warpAffine(a.astype(np.float32), M, tam, flags=orden, borderValue=0)
def teje(real, listo, fuente, rng, lado=60, borde=18):
    """Continua la piel donde la foto no sirve, con parches de piel lisa de la misma foto que casan con lo que ya hay."""
    h = lado // 2; cy, cx = [t.ravel() for t in np.mgrid[h:fuente.shape[0] - h:5, h:fuente.shape[1] - h:5]]; C = np.stack([fuente[y - h:y + h, x - h:x + h].ravel() for y, x in zip(cy, cx)]).astype(np.float32); r = np.sqrt((C ** 2).mean(1)); k = (r > .8 * np.median(r)) & (r < 1.4 * np.median(r)); C, cy, cx = C[k], cy[k], cx[k]; C2 = C * C; uso = np.ones(len(C))
    p = lado; s = np.pad(real * listo, p).astype(np.float32); listo = np.pad(listo, p); dentro = np.zeros(s.shape, bool); dentro[p:-p, p:-p] = True; falta = ~listo & dentro; media = lambda t: cv2.blur(t.astype(np.float32), (lado, lado), borderType=cv2.BORDER_CONSTANT)
    while falta.any():
        t = media(listo); t[~falta] = -1; y, x = np.unravel_index(np.argmax(t), t.shape); q = (slice(y - h, y + h), slice(x - h, x + h)); m = listo[q].astype(np.float32); t = s[q] * m
        e = np.maximum(C2 @ m.ravel() - 2 * C @ t.ravel() + (t * t).sum(), 1e-4) * uso; j = rng.choice(np.where(e <= e.min() * 1.05)[0]); uso[np.hypot(cy - cy[j], cx - cx[j]) < 18] *= 1.35
        f = suave(1 - cv2.distanceTransform(m.astype(np.uint8), cv2.DIST_L2, 5) / borde) if m.any() else np.ones((lado, lado)); s[q] = t * (1 - f) + C[j].reshape(lado, lado) * f; listo[q] = True; falta &= ~listo
    return s[p:-p, p:-p]
def mapa(n, origen, esc, ventana, voltea, tapas, fuente, fuerza):
    """De la foto al mapa: origen = pixel de (0, 0) del modelo, esc = px por unidad en la foto."""
    a = foto(n); L = a.max(2); rojo = (a[..., 0] - a[..., 1:].max(2)) > 25; malo = rojo | (a.min(2) > 70)
    for t in tapas:
        if t[0] == 'e': m = np.zeros(malo.shape, np.uint8); cv2.ellipse(m, t[1], t[2], 0, 0, 360, 1, -1)
        else: m = np.zeros(malo.shape, np.uint8); cv2.fillPoly(m, [np.array(t[1], np.int32)], 1)
        malo |= m > 0
    malo = cv2.dilate(malo.astype(np.uint8), np.ones((9, 9), np.uint8)) > 0; nn, lab, st, _ = cv2.connectedComponentsWithStats((~malo).astype(np.uint8)); ok = np.isin(lab, [i for i in range(1, nn) if st[i, 4] > 3000]); alto = rel(L, ok, .6, 5) * ok
    d = cv2.distanceTransform(ok.astype(np.uint8), cv2.DIST_L2, 5); m = ok.astype(np.float32); alto = alto - G(alto, 6) / (G(m, 6) + 1e-3) * m * (1 - suave(d / 40)); w = suave((d - 3) / 16)
    # donde la foto es mas oscura la arruga se marca menos: se empareja la fuerza por regiones
    fz = np.sqrt(G(alto ** 2 * m, 45) / (G(m, 45) + 1e-3)) + 1e-4; meta = np.median(fz[ok]); alto = alto * np.clip(meta / fz, .6, 2.2) ** .7
    (x0, x1, y0, y1) = ventana; W, H = int((x1 - x0) * PX), int((y1 - y0) * PX); s = PX / esc; sx = -s if voltea else s; M = np.float32([[sx, 0, -x0 * PX - origen[0] * sx], [0, s, y1 * PX - origen[1] * s]]); A = lleva(alto, M, (W, H)); w = np.clip(lleva(w, M, (W, H), cv2.INTER_LINEAR), 0, 1)
    fx0, fy0, fx1, fy1 = fuente; q = alto[fy0:fy1, fx0:fx1]; q = cv2.resize(q - G(q, 9), None, fx=s, fy=s, interpolation=cv2.INTER_CUBIC); q = q[:, ::-1] if voltea else q; listo = w > .995
    chico = teje(A, listo, q, np.random.default_rng(5)); A = A * w + chico * np.sqrt(np.clip(1 - w ** 2, 0, 1)); return A / np.sqrt((A ** 2).mean()) * fuerza, q / np.sqrt((q ** 2).mean()) * fuerza
def costura(A, paso=.155):
    """Costura del centro: canal fino con sus dos orillas, y a cada lado una hilera donde cada puntada jala la piel. Las puntadas de hilo van en construir.py con la misma cuenta."""
    H, W = A.shape; x = np.abs(VENTANA[0] + (np.arange(W) + .5) / PX)[None]; t = F.T_Y(VENTANA[3] - (np.arange(H) + .5) / PX)[:, None]; t0, L = F.T_ALTO + .18, F.T_FIN - .25 - F.T_ALTO - .18; f = 2 * np.pi * (t - t0) / (L / (L // paso)); b = lambda c, s: np.exp(-((x - c) / s) ** 2); viva = (t > t0) & (t < F.T_BASE)
    entre = np.clip(np.cos(f), 0, 1) ** 2; h = -.20 * b(0, .016) + .13 * b(.058, .022) - .10 * b(.112, .016) + (-.12 + .26 * entre) * b(.155, .024) + .12 * b(.200, .020) * (.45 + .55 * np.cos(f)) + .03 * b(.26, .04) * np.cos(f); return np.where(viva, A * (1 - .75 * (1 - suave((x - .22) / .2))) + h, A)
def guarda(A, n, k=5.0, q=80):
    A = .17 * np.tanh(A / .17); dx, dy = cv2.Sobel(A.astype(np.float32), cv2.CV_32F, 1, 0, ksize=3) / 8, -cv2.Sobel(A.astype(np.float32), cv2.CV_32F, 0, 1, ksize=3) / 8; o = np.stack([np.clip(-dx * k, -.5, .5) + .5, np.clip(-dy * k, -.5, .5) + .5, np.clip(A * 1.4, -.5, .5) + .5], 2)
    Image.fromarray((o * 255 + .5).astype(np.uint8)).save(OUT + n, quality=q, method=6); import os; print(n, A.shape[::-1], os.path.getsize(OUT + n) // 1024, 'KB', 'p99', round(float(np.percentile(np.hypot(dx, dy) * k, 99)), 3)); return A
if __name__ == '__main__':
    FZ = .017
    frente, liso = mapa('frente-negro', (616, 1270), 86.9, VENTANA, False, [('e', (626, 277), (232, 122)), ('p', [(592, 0), (646, 0), (646, 1277), (592, 1277)])], (90, 330, 400, 640), FZ); frente = costura(frente); guarda(frente, 'piel-frente.webp')
    izq, _ = mapa('lado-izquierdo', (558, 1321), 88.9, LADOS, True, [('p', [(590, 650), (1122, 650), (1122, 1402), (690, 1402), (690, 1215), (400, 740)])], (420, 200, 960, 560), FZ); guarda(izq, 'piel-izquierda.webp')
    der, _ = mapa('lado-derecho', (553.6, 1345), 91.2, LADOS, False, [('p', [(520, 690), (0, 690), (0, 1412), (400, 1412), (400, 1230), (720, 790)]), ('p', [(636, 150), (764, 150), (764, 600), (636, 600)])], (140, 200, 620, 560), FZ); guarda(der, 'piel-derecha.webp')
    # atras y por dentro: piel lisa de la misma foto, tejida, mas tranquila
    W, H = int((VENTANA[1] - VENTANA[0]) * PX), int((VENTANA[3] - VENTANA[2]) * PX); at = teje(np.zeros((H, W), np.float32), np.zeros((H, W), bool), liso, np.random.default_rng(8)); at = at / np.sqrt((at ** 2).mean()) * FZ * .8; guarda(at, 'piel-atras.webp')
    # ---------- telas (RG normal, B altura), repetibles ----------
    def tela(h, n, k, fondo=0.):
        h = (h - h.min()) / (h.max() - h.min()); dx, dy = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) / 2, -(np.roll(h, -1, 0) - np.roll(h, 1, 0)) / 2; Image.fromarray((np.stack([np.clip(-dx * k, -.5, .5) + .5, np.clip(-dy * k, -.5, .5) + .5, fondo + (1 - fondo) * h], 2) * 255 + .5).astype(np.uint8)).save(OUT + n, quality=88, method=6)
    N = 256; V, U_ = np.meshgrid(np.arange(N) / N, np.arange(N) / N, indexing='ij'); rng = np.random.default_rng(2); ru = lambda s: (lambda q: q / q.std())(gaussian_filter(rng.normal(size=(N, N)), s, mode='wrap'))
    # resorte: 8 costillas por cuadro (1.52 u), cada una con sus hilos atravesados
    c = (V * 8) % 1; costilla = np.sin(np.pi * c) ** .42; hilo = .5 + .5 * np.cos(2 * np.pi * (U_ * 32 + .5 * (np.floor(V * 8) % 2) + .10 * np.sin(2 * np.pi * c))); tela(costilla * (.80 + .20 * hilo ** .7) + .018 * ru((1.2, 5)), 'resorte.webp', 11)
    # correa: tejido cerrado; trama fina a lo ancho y urdimbre a lo largo
    a = np.abs(np.sin(np.pi * U_ * 28)) ** .6; b = np.abs(np.sin(np.pi * V * 22)) ** .6; t = (np.floor(U_ * 28) + np.floor(V * 22)) % 2; tela(np.where(t > 0, a * (.62 + .38 * b), b * (.45 + .4 * a)) + .02 * ru(1), 'correa.webp', 6.0)
    if CTRL:
        for n in ('frente', 'izquierda', 'derecha', 'atras'): Image.open(OUT + f'piel-{n}.webp').save(f'{CTRL}/piel-{n}.png')
