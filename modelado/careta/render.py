"""Render de control con materiales de piel (Cycles). uso: render.py carpeta salida.png modo vista...
modo: fabrica | blanco | negro | zonas | arcilla.  vista: nombre de referencia, o giro,inclinacion[,acercamiento[,x,y,z]]"""
import sys; sys.path[:0] = [__file__.rsplit('/', 1)[0], __file__.rsplit('/', 2)[0]]
import pickle, math, os, colorsys, tempfile, numpy as np, bpy
from mathutils import Vector, Matrix
from PIL import Image
import forma as F
from vista_rapida import mirar, malla
R = __file__.rsplit('/', 3)[0]; SAL, OUT, MODO = sys.argv[1:4]; LADO = int(os.environ.get('LADO', 900)); MUESTRAS = int(os.environ.get('MUESTRAS', 24)); MAPAS = R + '/public/moldes/careta/3d/'; TMP = tempfile.mkdtemp()
ln = lambda h: tuple(((v + .055) / 1.055) ** 2.4 if v > .04 else v / 12.92 for v in (int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)))
P = pickle.load(open(SAL + '/piezas.pkl', 'rb')); ROJO, NEGRO = '#C8102E', '#141414'; COLOR = dict(cintas=ROJO, ribete=ROJO, ojos=ROJO); COLOR['hilo-cintas'] = ROJO
bpy.ops.wm.read_factory_settings(use_empty=True); s = bpy.context.scene; s.render.engine = 'CYCLES'; s.cycles.samples = MUESTRAS; s.cycles.use_denoising = True; s.cycles.max_bounces = 5; s.render.threads_mode = 'FIXED'; s.render.threads = 2; s.view_settings.view_transform = 'Standard'
w = bpy.data.worlds.new('w'); s.world = w; w.use_nodes = True; bg = w.node_tree.nodes['Background']; bg.inputs[0].default_value = (1, 1, 1, 1); bg.inputs[1].default_value = .05
def piel(m, k):
    """Grano por triplanar y arrugas de las fotos proyectadas desde los cuatro lados, como el visor."""
    nt = m.node_tree; N = nt.nodes; L = nt.links; b = N['Principled BSDF']; b.inputs['Roughness'].default_value = .40; b.inputs['IOR'].default_value = 1.5
    geo = N.new('ShaderNodeNewGeometry'); im = N.new('ShaderNodeTexImage'); im.image = bpy.data.images.load(R + '/public/moldes/agujeta/3d/grano.webp', check_existing=True); im.image.colorspace_settings.name = 'Non-Color'; im.projection = 'BOX'; im.projection_blend = .3; mp = N.new('ShaderNodeVectorMath'); mp.operation = 'SCALE'; mp.inputs['Scale'].default_value = .62; L.new(geo.outputs['Position'], mp.inputs[0]); L.new(mp.outputs[0], im.inputs[0]); sp = N.new('ShaderNodeSeparateColor'); L.new(im.outputs[0], sp.inputs[0])
    bu = N.new('ShaderNodeBump'); bu.inputs['Strength'].default_value = .35; bu.inputs['Distance'].default_value = .03; L.new(sp.outputs[2], bu.inputs['Height']); L.new(bu.outputs[0], b.inputs['Normal'])
def textura(m, archivo, esc, canal=None, bump=.4):
    nt = m.node_tree; N = nt.nodes; L = nt.links; b = N['Principled BSDF']; uv = N.new('ShaderNodeUVMap'); uv.uv_map = 'uv'; mp = N.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = (*esc, 1); im = N.new('ShaderNodeTexImage'); im.image = bpy.data.images.load(archivo, check_existing=True); im.image.colorspace_settings.name = 'Non-Color'; L.new(uv.outputs[0], mp.inputs[0]); L.new(mp.outputs[0], im.inputs[0]); sp = N.new('ShaderNodeSeparateColor'); L.new(im.outputs[0], sp.inputs[0]); return N, L, b, sp
for i, (k, p) in enumerate(sorted(P.items())):
    c = ln(COLOR.get(k, NEGRO))
    if MODO == 'blanco': c = ln('#F4F4F1')
    if MODO == 'negro': c = ln(NEGRO)
    if MODO == 'arcilla': c = (.35, .35, .36)
    if MODO == 'zonas': c = colorsys.hsv_to_rgb((i * .381) % 1, .8, .75)
    o = malla(s, k, p['v'], p['f'], c, .42); me = o.data; me.normals_split_custom_set_from_vertices(p['n'].astype(float) / (np.linalg.norm(p['n'], axis=1, keepdims=True) + 1e-9)); m = me.materials[0]
    if p.get('uv') is not None: me.uv_layers.new(name='uv').data.foreach_set('uv', p['uv'][p['f'].ravel()].astype(np.float32).ravel())
    if k == 'ovalo': N, L, b, sp = textura(m, R + '/public/moldes/agujeta/3d/ovalo.webp', (1, 1)); L.new(sp.outputs[0], b.inputs['Base Color'])
    elif k == 'agujetas': N, L, b, sp = textura(m, R + '/public/moldes/agujeta/3d/trenza.webp', (1.35, 2)); b.inputs['Roughness'].default_value = .75; bu = N.new('ShaderNodeBump'); bu.inputs['Strength'].default_value = .8; bu.inputs['Distance'].default_value = .03; L.new(sp.outputs[2], bu.inputs['Height']); L.new(bu.outputs[0], b.inputs['Normal'])
    elif not k.startswith('hilo') and MODO not in ('arcilla', 'zonas'): piel(m, k)
FONDO = os.environ.get('FONDO', '#FFFFFF' if MODO != 'blanco' else '#6E747C')
def luces(az, c):
    for o in list(s.collection.objects):
        if o.type in ('CAMERA', 'LIGHT'): bpy.data.objects.remove(o)
    for la, le, en_, sz in ((-48, 48, 3400, 5), (52, 40, 1900, 5), (0, 78, 1100, 8), (-115, 20, 1700, 6), (115, 20, 1700, 6), (0, -8, 60, 12)):
        l = bpy.data.lights.new('l', 'AREA'); l.energy = en_; l.size = sz; lo = bpy.data.objects.new('l', l); s.collection.objects.link(lo); A, E = math.radians(az + la), math.radians(le); d = Vector((math.sin(A) * math.cos(E), math.sin(E), math.cos(A) * math.cos(E))); mirar(lo, Vector(c) + d * 24, d)
ims = []
for i, v in enumerate(a for a in sys.argv[4:] if not a.startswith('--')):
    cam = bpy.data.cameras.new('c'); o = bpy.data.objects.new('c', cam)
    if v in F.CAM:
        cx, cy, S_, D, yc, az = F.CAM[v]; luces(az, (0, 6, 0)); s.collection.objects.link(o); d = F.base_cam(v)[1]; mirar(o, Vector(d) * D + Vector((0, yc, 0)), Vector(d)); cam.sensor_width = 36; cam.lens = 36 * S_ * D / 1254; cam.shift_x = (627 - cx) / 1254; cam.shift_y = (cy - 627) / 1254
    else:
        q = [float(x) for x in v.split(',')]; az, el = q[:2]; z = q[2] if len(q) > 2 else 1; c = q[3:6] or [0, 6.2, -.8]; luces(az, c); s.collection.objects.link(o); a, e = math.radians(az), math.radians(el); d = Vector((math.sin(a) * math.cos(e), math.sin(e), math.cos(a) * math.cos(e))); D = 48; mirar(o, Vector(c) + d * D, d); cam.lens = 36 * D / 17. * z
    s.camera = o; s.render.film_transparent = True; s.render.resolution_x = s.render.resolution_y = LADO; s.render.filepath = f'{TMP}/{i}.png'
    bpy.ops.render.render(write_still=True); q = Image.open(s.render.filepath).convert('RGBA'); f_ = Image.new('RGBA', q.size, FONDO); f_.alpha_composite(q); ims.append(f_.convert('RGB'))
o = Image.new('RGB', (LADO * len(ims), LADO)); [o.paste(m, (LADO * i, 0)) for i, m in enumerate(ims)]; o.save(OUT)
