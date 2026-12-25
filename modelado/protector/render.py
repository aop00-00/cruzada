"""Render de control con piel, telas y logos (los mismos mapas que usa la app).
uso: render.py carpeta salida modo vista...   modo: fabrica | blanco | negro | zonas | dos ; vista = nombre:giro,inclinacion[,alto,x,y,z]   Variables: R (px), SP (muestras), G (giro de la luz)"""
import sys, os, math, pickle, numpy as np, bpy
sys.path.insert(0, __file__.rsplit('/', 2)[0]); from vista_rapida import escena, malla, mirar, limpiar
from mathutils import Vector
from PIL import Image
RZ = __file__.rsplit('/', 3)[0]; T3 = RZ + '/public/moldes/protector/3d/'; TG = RZ + '/public/moldes/agujeta/3d/'; SAL, OUT, MODO = sys.argv[1:4]; P = pickle.load(open(SAL + '/piezas.pkl', 'rb')); TMP = SAL + '/tex'; os.makedirs(TMP, exist_ok=True); PX = int(os.environ.get('R', 900))
sys.path.insert(0, __file__.rsplit('/', 1)[0]); from texturas import VENTANA, LADOS
from molde import ESPADA
def png(r):
    d = TMP + '/' + r.rsplit('/', 1)[1].replace('.webp', '.png'); Image.open(r).save(d); return d
s = escena(res=(PX, PX), samples=int(os.environ.get('SP', 48))); s.cycles.max_bounces = 6; w = s.world.node_tree.nodes['Background']; w.inputs[0].default_value = (.86, .87, .89, 1); w.inputs[1].default_value = .42; s.render.film_transparent = True
lin = lambda h: tuple(((int(h[i:i + 2], 16) / 255 + .055) / 1.055) ** 2.4 if int(h[i:i + 2], 16) > 10 else int(h[i:i + 2], 16) / 255 / 12.92 for i in (1, 3, 5)); N, B_, RO = lin('#0F0F10'), lin('#F4F4F1'), lin('#C8102E')
Z = dict(z01='frente-derecho', z02='frente-izquierdo', z03='ribete', z04='lenguetas', z05='correas', z06='resorte', z07='tiras', z08='agujetas', z09='forro'); FAB = {v: N for v in Z.values()} | {'ribete': RO}
VIVOS = dict(zip(Z.values(), [lin(c) for c in ('#2E6BD6', '#F2C21A', '#C8102E', '#1E9E5A', '#8E44AD', '#1CA7B8', '#E67E22', '#F4F4F1', '#9AA0A6')]))
def color(k): z = Z.get(k, k.replace('hilo-', '')); return dict(blanco=B_, negro=N).get(MODO) or (VIVOS if MODO == 'zonas' else FAB | ({'frente-izquierdo': B_} if MODO == 'dos' else {})).get(z, N)
TIPO = dict(z05='correa', z06='resorte', z08='trenza', ovalo='hule', hebillas='plastico', puntas='metal', orificios='hoyo')
def material(o, k):
    m = o.data.materials[0]; nt = m.node_tree; n = nt.nodes; b = n['Principled BSDF']; L = nt.links.new; t = TIPO.get(k, 'hilo' if k.startswith('hilo') else 'piel'); c = color(k); b.inputs['Base Color'].default_value = (*c, 1)
    def nodo(tipo, **e):
        x = n.new(tipo)
        for a, v in e.items(): setattr(x, a, v)
        return x
    def img(r, repite=False): x = nodo('ShaderNodeTexImage'); x.image = bpy.data.images.load(png(r), check_existing=True); x.image.colorspace_settings.name = 'Non-Color'; x.extension = 'REPEAT' if repite else 'EXTEND'; return x
    if t == 'piel':
        g = nodo('ShaderNodeNewGeometry'); p = nodo('ShaderNodeSeparateXYZ'); q = nodo('ShaderNodeSeparateXYZ'); L(g.outputs['Position'], p.inputs[0]); L(g.outputs['Normal'], q.inputs[0])
        def mat(op, a, b=None, c_=None):
            x = nodo('ShaderNodeMath', operation=op)
            for i, v in enumerate((a, b, c_)):
                if v is None: continue
                if isinstance(v, (int, float)): x.inputs[i].default_value = v
                else: L(v, x.inputs[i])
            return x.outputs[0]
        def uv(a, b, v): u = nodo('ShaderNodeCombineXYZ'); L(mat('DIVIDE', mat('SUBTRACT', a, v[0]), v[1] - v[0]), u.inputs[0]); L(mat('DIVIDE', mat('SUBTRACT', b, v[2]), v[3] - v[2]), u.inputs[1]); return u.outputs[0]
        def cara(eje, sg): r = nodo('ShaderNodeMapRange', interpolation_type='SMOOTHSTEP'); r.inputs[1].default_value = .10; r.inputs[2].default_value = .55; L(mat('MULTIPLY', eje, sg), r.inputs[0]); return r.outputs[0]
        X, Y, ZZ = p.outputs; nx, ny, nz = q.outputs; tot = None
        for r, u, w_, ejes in (('piel-frente', uv(X, Y, VENTANA), cara(nz, 1), (0, 1)), ('piel-atras', uv(X, Y, VENTANA), cara(nz, -1), (0, 1)), ('piel-izquierda', uv(ZZ, Y, LADOS), cara(nx, 1), (2, 1)), ('piel-derecha', uv(ZZ, Y, LADOS), cara(nx, -1), (2, 1))):
            i = img(T3 + r + '.webp'); L(u, i.inputs[0]); sp = nodo('ShaderNodeSeparateColor'); L(i.outputs[0], sp.inputs[0]); co = nodo('ShaderNodeCombineXYZ'); L(mat('SUBTRACT', sp.outputs[0], .5), co.inputs[ejes[0]]); L(mat('SUBTRACT', sp.outputs[1], .5), co.inputs[ejes[1]]); e = nodo('ShaderNodeVectorMath', operation='SCALE'); L(co.outputs[0], e.inputs[0]); L(mat('MULTIPLY', w_, 1.24), e.inputs['Scale'])
            if tot is None: tot = e.outputs[0]
            else: a = nodo('ShaderNodeVectorMath', operation='ADD'); L(tot, a.inputs[0]); L(e.outputs[0], a.inputs[1]); tot = a.outputs[0]
        a = nodo('ShaderNodeVectorMath', operation='ADD'); L(g.outputs['Normal'], a.inputs[0]); L(tot, a.inputs[1]); a2 = nodo('ShaderNodeVectorMath', operation='NORMALIZE'); L(a.outputs[0], a2.inputs[0]); no = nodo('ShaderNodeTexNoise'); no.inputs['Scale'].default_value = 14; L(g.outputs['Position'], no.inputs[0]); bu = nodo('ShaderNodeBump'); bu.inputs['Strength'].default_value = .10; bu.inputs['Distance'].default_value = .02; L(no.outputs[0], bu.inputs['Height']); L(a2.outputs[0], bu.inputs['Normal']); L(bu.outputs[0], b.inputs['Normal']); b.inputs['Roughness'].default_value = .5
        if k == 'z01':
            ce, me = ESPADA['centro'], ESPADA['medida']; i = img(TG + 'logo-espada.webp'); i.extension = 'CLIP'; L(uv(ZZ, Y, (ce[2] - me[0] / 2, ce[2] + me[0] / 2, ce[1] - me[1] / 2, ce[1] + me[1] / 2)), i.inputs[0]); mx = nodo('ShaderNodeMix', data_type='RGBA'); mx.inputs[6].default_value = (*c, 1); mx.inputs[7].default_value = (*(N if MODO == 'blanco' else RO), 1); L(mat('MULTIPLY', i.outputs[1], mat('LESS_THAN', X, -3)), mx.inputs[0]); L(mx.outputs[2], b.inputs['Base Color'])
    elif t in ('correa', 'resorte', 'trenza', 'hule'):
        r, e, d, f = dict(correa=(T3 + 'correa.webp', 2., .02, .8), resorte=(T3 + 'resorte.webp', 2., .05, .8), trenza=(TG + 'trenza.webp', 1.35, .02, .8), hule=(TG + 'ovalo.webp', 1, .02, .42))[t]; i = img(r, t != 'hule'); u = nodo('ShaderNodeUVMap'); mp = nodo('ShaderNodeMapping'); mp.inputs['Scale'].default_value = (e, 2 if t == 'trenza' else e, 1); L(u.outputs[0], mp.inputs[0]); L(mp.outputs[0], i.inputs[0]); sp = nodo('ShaderNodeSeparateColor'); L(i.outputs[0], sp.inputs[0]); bu = nodo('ShaderNodeBump'); bu.inputs['Distance'].default_value = d; L(sp.outputs[1 if t == 'hule' else 2], bu.inputs['Height']); L(bu.outputs[0], b.inputs['Normal']); b.inputs['Roughness'].default_value = f
        if t == 'hule': co = nodo('ShaderNodeCombineColor'); [L(sp.outputs[0], co.inputs[j]) for j in range(3)]; L(co.outputs[0], b.inputs['Base Color'])
    elif t == 'hilo': b.inputs['Roughness'].default_value = .65
    elif t == 'plastico': b.inputs['Base Color'].default_value = (.012, .012, .013, 1); b.inputs['Roughness'].default_value = .38
    elif t == 'metal': b.inputs['Base Color'].default_value = (.10, .10, .105, 1); b.inputs['Metallic'].default_value = 1; b.inputs['Roughness'].default_value = .3
    else: b.inputs['Base Color'].default_value = (.002, .002, .002, 1); b.inputs['Roughness'].default_value = .95
for k, p in P.items():
    o = malla(s, k, p['v'], p['f'], (.5, .5, .5))
    if p.get('uv') is not None: u = o.data.uv_layers.new(name='uv'); u.data.foreach_set('uv', p['uv'][p['f'].ravel()].astype(np.float32).ravel())
    material(o, k)
def toma(az, el, alto=15.8, c=(0, 7.2, 0)):
    limpiar(s); cam = bpy.data.cameras.new('c'); cam.lens = 420; cam.sensor_width = 36; o = bpy.data.objects.new('c', cam); s.collection.objects.link(o); a, e = math.radians(az), math.radians(el); d = Vector((math.sin(a) * math.cos(e), math.sin(e), math.cos(a) * math.cos(e))); mirar(o, Vector(c) + d * (alto * 420 / 36), d); s.camera = o
    for la, le, en, tam in ((-48, 38, 4200, 9), (58, 15, 1300, 9), (0, 78, 1700, 9), (165, 35, 2200, 6)):
        l = bpy.data.lights.new('l', 'AREA'); l.energy = en; l.size = tam; lo = bpy.data.objects.new('l', l); s.collection.objects.link(lo); A, E = a + math.radians(la), e + math.radians(le); dd = Vector((math.sin(A) * math.cos(E), math.sin(E), math.cos(A) * math.cos(E))); mirar(lo, Vector((0, 7.2, 0)) + dd * 21, dd)
for v in sys.argv[4:]:
    n, q = v.split(':'); q = list(map(float, q.split(','))); toma(*q[:2], **(dict(alto=q[2], c=tuple(q[3:6])) if len(q) > 3 else {})); f = f'{OUT}{n}.png'; s.render.filepath = f; bpy.ops.render.render(write_still=True); i = Image.open(f).convert('RGBA'); fo = Image.new('RGBA', i.size, (246, 246, 246, 255)); fo.alpha_composite(i); fo.convert('RGB').save(f)
