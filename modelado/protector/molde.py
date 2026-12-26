"""Escribe public/moldes/protector/molde.json. Los lugares de los logos salen de la superficie del modelo. uso: molde.py"""
import sys, json, numpy as np
sys.path.insert(0, __file__.rsplit('/', 1)[0]); import silueta as F
R = __file__.rsplit('/', 3)[0]; r3 = lambda a: [round(float(x), 3) for x in a]
def punto(t, h): return F.superficie(np.array([t]), np.array([h]))[0], F.normal(np.array([t]), np.array([h]))[0]
def busca(y, z, lado):      # punto de la piel a la altura y y profundidad z
    h = np.linspace(2, 14, 1200); t = float(F.T_Y(y)); S = F.superficie(np.full(1200, t), lado * h); return punto(t, lado * h[np.argmin(np.abs(S[:, 2] - z))])
_o, _n = punto(float(F.T_Y(11.42)), 0.); _e, _ne = busca(11.2, 1.4, -1); K = 4.43 / 4.7775      # la espada mide 404 px de 91.2 por unidad
OVALO = dict(centro=r3(_o), eje=r3(_n), medida=[4.55, 2.19]); ESPADA = dict(centro=r3(_e), eje=r3(_ne), medida=r3([1.12 * K, 4.96 * K]))
def zona(id, num, nombre, colorId, vistas, color, material, acabados=True): return dict(id=id, numero=num, nombre=nombre, colorId=colorId, vistas=vistas, acabadosPermitidos=['mate', 'regular', 'satinado', 'brillante', 'metalico'] if acabados else ['regular'], colorPorDefecto=color, materialPorDefecto=material, acabadoPorDefecto='regular')
if __name__ == '__main__':
    G = json.load(open(R + '/public/moldes/agujeta/molde.json')); fr, de, iz, at, tc = 'frente', 'lado-derecho', 'lado-izquierdo', 'atras', 'tres-cuartos'; A = '../agujeta/3d/'
    logo = lambda id, nombre, datos, ap, zona=None, **k: dict(nombre=nombre, capas=[dict(textura=f'{A}logo-{id}.webp', **(dict(zona=zona) if zona else {}))], relieve=f'{A}logo-{id}-relieve.webp', puntadas=f'{A}logo-{id}-puntadas.webp', **datos, aplicacion=ap, **k)
    AC = json.loads(json.dumps(G['acabados'])); next(a for a in AC if a['id'] == 'regular')['superficie'].update(rugosidad=.6, relieve=.5); next(a for a in AC if a['id'] == 'mate')['superficie'].update(rugosidad=.85, lustre=.02, relieve=.6)      # en las fotos la piel es satinada y pareja: brillo ancho y grano fino
    M = dict(id='protector', nombre='Protector', producto=dict(nombre='protector', genero='m'), provisional=True, notaProvisional='La parte de adentro y el fondo de la copa son inferidos: las referencias sólo muestran frente, lados y espalda. Las fotos no coinciden en las hebillas; va una de cada lado.',
        zonas=[zona('frente-derecho', 1, 'Frente derecho', '#FF0000', [fr, de, tc], 'negro', 'piel'), zona('frente-izquierdo', 2, 'Frente izquierdo', '#00FF00', [fr, iz, tc], 'negro', 'piel'), zona('ribete', 3, 'Ribetes', '#0000FF', [fr, de, iz, at, tc], 'rojo-ferrari', 'piel'),
            zona('lenguetas', 4, 'Lengüetas y remates de las correas', '#FFFF00', [fr, de, iz, at, tc], 'negro', 'piel'), zona('correas', 5, 'Correas de las piernas', '#FF00FF', [fr, de, iz, at, tc], 'negro', 'sintetico', False), zona('resorte', 6, 'Resorte de la espalda', '#00FFFF', [at], 'negro', 'sintetico', False),
            zona('tiras', 7, 'Tiras de la espalda', '#800000', [at], 'negro', 'piel'), zona('agujetas', 8, 'Agujetas', '#008000', [at], 'negro', 'agujeta', False), zona('forro', 9, 'Forro', '#FF8000', [at], 'negro', 'piel'), zona('espada', 10, 'Espada y «HECHO EN MÉXICO»', '#808000', [de], 'rojo-ferrari', 'hilo-bordado', False)],
        acabados=AC, areasLogo=[])
    hilo = lambda z: dict(zona=z, tipo='hilo')
    M['modelo3d'] = dict(glb='3d/protector.glb', ventana=list(F.VENTANA), pielFrente='3d/piel-frente.webp', pielAtras='3d/piel-atras.webp', ventanaLados=list(F.LADOS), pielDerecha='3d/piel-derecha.webp', pielIzquierda='3d/piel-izquierda.webp', grano=A + 'grano.webp', trenza=A + 'trenza.webp', encuadre=dict(centro=[0, 7.48], alto=17.1, ancho=17.4),
        piezas=dict(z01=dict(zona='frente-derecho', tipo='piel'), z02=dict(zona='frente-izquierdo', tipo='piel'), z03=dict(zona='ribete', tipo='vivo', pulido=1), z04=dict(zona='lenguetas', tipo='piel'), z05=dict(zona='correas', tipo='tela', textura='3d/correa.webp', escalaTextura=.625), z06=dict(zona='resorte', tipo='tela', textura='3d/resorte.webp', escalaTextura=round(1 / (8 * .19), 4)),
            z07=dict(zona='tiras', tipo='piel'), z08=dict(zona='agujetas', tipo='agujeta'), z09=dict(zona='forro', tipo='vivo'), ovalo=dict(tipo='hule', textura=A + 'ovalo.webp'), hebillas=dict(tipo='herraje', color='#17171A'), puntas=dict(tipo='herraje', color='#5A5A60'), orificios=dict(tipo='orificio', color='#070707'),
            **{'hilo-' + z: hilo(z) for z in ('frente-derecho', 'frente-izquierdo', 'ribete', 'lenguetas', 'resorte', 'tiras', 'forro')}),
        logos=dict(ovalo=logo('ovalo', 'Óvalo Cruzada', OVALO, 'hule', escala=[.3, 1.3], malla='ovalo'), espada=logo('espada', 'Espada «Hecho en México»', ESPADA, 'impreso', 'espada', escala=[.35, 1.5])),
        aplicaciones=G['modelo3d']['aplicaciones'], propios=G['modelo3d']['propios'], vistas=[dict(id=i, nombre=n, guante='unico', giro=g, inclinacion=e) for i, n, g, e in ((fr, 'Frente', 0, 3), (de, 'Derecha', 81, 1), (iz, 'Izquierda', -81, 1), (at, 'Atrás', 180, 0), (tc, '3/4', 35, 12))], ficha=dict(vistas=[fr, de, iz, at]))
    # Luz propia, ajustada contra las fotos (cada valor se explica en Estudio3D, src/engine3d/tipos.ts): mucho más pareja que la de la careta.
    # Dos cajas angostas a los lados dibujan el brillo suave de las esquinas de arriba; la de abajo entra a la copa, para que el doblez de la cadera no la parta.
    caja = lambda nombre, lugar, medida, intensidad: dict(nombre=nombre, lugar=lugar, medida=medida, intensidad=intensidad)
    M['modelo3d']['estudio'] = dict(fondo=[.33, .17, .33], cajas=[caja('lateral izquierda', [-25, 3, 15], [9, 30], 7.6), caja('lateral derecha', [25, 3, 15], [9, 30], 5), caja('frontal baja', [0, -16, 26], [28, 20], 1), caja('alta', [0, 24, 20], [30, 10], 1.5), caja('contraluz izquierdo', [-15, 2, -28], [14, 40], 1.2), caja('contraluz derecho', [15, 2, -28], [14, 40], 1.2)], orilla=.6, clave=.5, difusa=1.68, claros=1.02, sombra=.5, metalNegro=.07)
    json.dump(M, open(R + '/public/moldes/protector/molde.json', 'w'), indent=2, ensure_ascii=False); print('molde.json', OVALO, ESPADA)
