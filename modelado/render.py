"""Render de control con los colores de la guia. uso: render.py piezas.pkl salida.png [vista...]"""
import sys, pickle, numpy as np
sys.path.insert(0, __file__.rsplit('/',1)[0])
from vista_rapida import *
P=pickle.load(open(sys.argv[1],'rb')); out=sys.argv[2]; vs=sys.argv[3:] or ['0,0','35,10','90,0','180,0','-145,10','-60,15']
def h(x): c=[int(x[i:i+2],16)/255 for i in(0,2,4)]; return tuple(((v+.055)/1.055)**2.4 if v>.04 else v/12.92 for v in c)
COL=dict(z01='1b45a8',z02='c8641a',z03='1a1a1c',z04='c01822',z05='e87fa0',z06='86c4ee',z07='1a6b2a',z08='6e1428',z09='ecebe6',z13='5a1a96',orificios='050505',aros='222222',hilo='d8c9a0',ovalo='f2f2f0')
s=escena(res=(600,960),samples=16)
for k,p in P.items():
  if k in COL: malla(s,k,p['v'],p['f'],h(COL[k]),.42)
tira(s,[tuple(map(float,v.split(','))) for v in vs],out)
