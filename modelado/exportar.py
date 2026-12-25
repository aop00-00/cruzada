"""Hornea la oclusion ambiental por vertice (Cycles) y escribe guante.glb. uso: exportar.py carpeta [archivo.glb] [piezas movibles, separadas por coma]"""
import sys, pickle, json, struct, numpy as np, bpy, time
sys.path.insert(0, __file__.rsplit('/', 1)[0]); R = __file__.rsplit('/', 2)[0]; SAL = sys.argv[1]; t0 = time.time()
from vista_rapida import escena, malla
P = pickle.load(open(SAL + '/piezas.pkl', 'rb'))
ARCHIVO = sys.argv[2] if len(sys.argv) > 2 else 'guante.glb'; MOVIBLES = set((sys.argv[3] if len(sys.argv) > 3 else 'ovalo').split(','))   # piezas que el usuario cambia de lugar
s = escena(samples=128); s.cycles.use_denoising = False; w = s.world; w.light_settings.distance = 4.5
obs = {k: malla(s, k, p['v'], p['f'], (.8, .8, .8)) for k, p in P.items()}
for o in obs.values(): o.data.color_attributes.active_color = o.data.color_attributes.new('ao', 'FLOAT_COLOR', 'POINT')
def hornea(ks):
    for k, o in obs.items(): o.select_set(k in ks)
    bpy.context.view_layer.objects.active = obs[min(ks)]; bpy.ops.object.bake(type='AO')
s.render.bake.target = 'VERTEX_COLORS'
# La piel se hornea sin las piezas movibles: al moverlas no debe quedar su sombra en el lugar viejo. Ellas si reciben la del guante.
for k in MOVIBLES: obs[k].hide_render = True
hornea(obs.keys() - MOVIBLES)
for k in MOVIBLES: obs[k].hide_render = False
hornea(MOVIBLES); print('AO', round(time.time() - t0, 1), 's')
AO = {}
from scipy.sparse import coo_matrix
for k, o in obs.items():
    n = len(o.data.vertices); b = np.empty(n * 4, np.float32); o.data.color_attributes['ao'].data.foreach_get('color', b); a = b.reshape(-1, 4)[:, 0]
    f = P[k]['f']; e = np.r_[f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]]; e = np.r_[e, e[:, ::-1]]; A = coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), (n, n)).tocsr(); g = np.asarray(A.sum(1)).ravel() + 1e-9
    for _ in range(4): a = .5 * a + .5 * (A @ a) / g          # quita el ruido del muestreo
    AO[k] = np.clip(a, 0, 1)
buf = bytearray(); acc, views, meshes, nodes = [], [], [], []
def agrega(a, tipo, comp, target, norm=False, mm=False):
    while len(buf) % 4: buf.append(0)
    off = len(buf); buf.extend(a.tobytes()); views.append(dict(buffer=0, byteOffset=off, byteLength=a.nbytes, target=target)); d = dict(bufferView=len(views) - 1, componentType=comp, count=len(a), type=tipo)
    if norm: d['normalized'] = True
    if mm: d['min'] = a.min(0).tolist(); d['max'] = a.max(0).tolist()
    acc.append(d); return len(acc) - 1
for k, p in sorted(P.items()):
    at = dict(POSITION=agrega(p['v'].astype('<f4'), 'VEC3', 5126, 34962, mm=True), NORMAL=agrega((p['n'] / (np.linalg.norm(p['n'], axis=1, keepdims=True) + 1e-9)).astype('<f4'), 'VEC3', 5126, 34962))
    if p.get('uv') is not None: at['TEXCOORD_0'] = agrega(p['uv'].astype('<f4'), 'VEC2', 5126, 34962)
    c = np.repeat((AO[k] * 255 + .5).astype(np.uint8)[:, None], 4, 1); c[:, 3] = 255; at['COLOR_0'] = agrega(c, 'VEC4', 5121, 34962, norm=True)
    meshes.append(dict(name=k, primitives=[dict(attributes=at, indices=agrega(p['f'].astype('<u4').ravel(), 'SCALAR', 5125, 34963))])); nodes.append(dict(name=k, mesh=len(meshes) - 1))
g = dict(asset=dict(version='2.0', generator='modelado/exportar.py'), scene=0, scenes=[dict(nodes=list(range(len(nodes))))], nodes=nodes, meshes=meshes, accessors=acc, bufferViews=views, buffers=[dict(byteLength=len(buf))])
j = json.dumps(g, separators=(',', ':')).encode(); j += b' ' * (-len(j) % 4); buf.extend(b'\0' * (-len(buf) % 4))
open(SAL + '/' + ARCHIVO, 'wb').write(struct.pack('<4sII', b'glTF', 2, 28 + len(j) + len(buf)) + struct.pack('<I4s', len(j), b'JSON') + j + struct.pack('<I4s', len(buf), b'BIN\0') + buf); print('glb', len(buf) // 1024, 'KB', {k: round(float(a.mean()), 2) for k, a in AO.items()})
