"""Render rapido de control (arcilla) en varias vistas: python vista_rapida.py m.npz salida.png"""
import bpy, sys, tempfile, numpy as np, math
TMP = tempfile.mkdtemp()
from mathutils import Vector, Matrix
def mirar(o,pos,d):
  z=d.normalized(); x=Vector((0,1,0)).cross(z)
  x=x.normalized() if x.length>1e-4 else Vector((1,0,0)); y=z.cross(x)
  o.matrix_world=Matrix(((x.x,y.x,z.x,pos.x),(x.y,y.y,z.y,pos.y),(x.z,y.z,z.z,pos.z),(0,0,0,1)))
def escena(res=(430,690),samples=10):
  bpy.ops.wm.read_factory_settings(use_empty=True); s=bpy.context.scene
  s.render.engine='CYCLES'; s.cycles.samples=samples; s.cycles.use_denoising=True; s.cycles.max_bounces=4
  s.render.resolution_x,s.render.resolution_y=res; s.view_settings.view_transform='Standard'
  w=bpy.data.worlds.new('w'); s.world=w; w.use_nodes=True; w.node_tree.nodes['Background'].inputs[0].default_value=(.25,.27,.3,1); w.node_tree.nodes['Background'].inputs[1].default_value=.5
  return s
def camara(s,az,el=0,dist=60,c=(.5,7.2,0),alto=15.6):
  cam=bpy.data.cameras.new('c'); cam.type='ORTHO'; cam.ortho_scale=alto; o=bpy.data.objects.new('c',cam); s.collection.objects.link(o)
  a,e=math.radians(az),math.radians(el); d=Vector((math.sin(a)*math.cos(e),math.sin(e),math.cos(a)*math.cos(e)))
  mirar(o,Vector(c)+d*dist,d); s.camera=o
  for (la,le,en_,sz) in((-40,35,9000,9),(55,20,3500,8),(0,80,4000,10)):
    l=bpy.data.lights.new('l','AREA'); l.energy=en_; l.size=sz; lo=bpy.data.objects.new('l',l); s.collection.objects.link(lo)
    A,E=a+math.radians(la),e+math.radians(le); dd=Vector((math.sin(A)*math.cos(E),math.sin(E),math.cos(A)*math.cos(E))); mirar(lo,Vector(c)+dd*22,dd)
def limpiar(s):
  for o in list(s.collection.objects):
    if o.type in('CAMERA','LIGHT'): bpy.data.objects.remove(o)
def malla(s,name,v,f,color,rough=.4,smooth=True):
  me=bpy.data.meshes.new(name); me.from_pydata([],[],[]); 
  me.vertices.add(len(v)); me.vertices.foreach_set('co',np.asarray(v,np.float32).ravel()); n=len(f)
  me.loops.add(n*3); me.loops.foreach_set('vertex_index',np.asarray(f,np.int32).ravel()); me.polygons.add(n)
  me.polygons.foreach_set('loop_start',np.arange(0,n*3,3,dtype=np.int32)); me.update(calc_edges=True)
  if smooth: me.shade_smooth()
  m=bpy.data.materials.new(name); m.use_nodes=True; b=m.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value=(*color,1); b.inputs['Roughness'].default_value=rough
  me.materials.append(m); o=bpy.data.objects.new(name,me); s.collection.objects.link(o); return o
def tira(s,vistas,out,**k):
  from PIL import Image; ims=[]
  for i,(az,el) in enumerate(vistas):
    limpiar(s); camara(s,az,el,**k); s.render.filepath=f'{TMP}/_t{i}.png'; bpy.ops.render.render(write_still=True); ims.append(Image.open(s.render.filepath).convert('RGB'))
  W=sum(i.width for i in ims); o=Image.new('RGB',(W,ims[0].height)); x=0
  for i in ims: o.paste(i,(x,0)); x+=i.width
  o.save(out)
if __name__=='__main__':
  d=np.load(sys.argv[1]); s=escena(); v,f,own=d['v'],d['f'],d['own']; f=f[:,::-1]
  col=[(.05,.12,.6),(.05,.25,.75),(.6,.03,.05)]; fo=own[f[:,0]]
  for k in range(3): malla(s,str(k),v,f[fo==k],col[k])
  tira(s,[(0,0),(40,8),(90,0),(180,0),(-90,0),(-40,15)],sys.argv[2])
