# Plan del guante 3D

Objetivo: que el configurador muestre el guante de Cruzada en 3D real, girable
con el dedo, con las 13 zonas de la guía de Iván y sin que cambie la forma, los
logos ni las costuras. Sin mensualidades y sin IA dentro de la app.

## Qué lo hace distinto de un configurador 2D

| | 2D por capas | Este modelo |
|---|---|---|
| Vistas | Las fotos que existan | Cualquier ángulo |
| Acabados | Un filtro sobre la foto | La luz responde distinto en mate, satinado, brillante y metálico |
| Fronteras de zona | Máscara de píxeles | Corte de la malla en la costura: nítido a cualquier acercamiento |
| Imagen para el proveedor | Tamaño de la foto | Se dibuja al tamaño que se pida |
| Página web de Cruzada | Otra integración | El mismo motor (`src/engine3d`, sin React) |

## Etapas

| # | Etapa | Estado | Criterio |
|---|---|---|---|
| 1 | Medir las 4 referencias (silueta, costuras, logos) | Hecho | Coordenadas en píxeles de la referencia |
| 2 | Volumen: cuerpo, bulto de los dedos y pulgar | Hecho | Silueta ≥ 96 % en ambas vistas |
| 3 | Corte en 13 zonas por la costura | Hecho | Una pieza por zona, prueba automática |
| 4 | Piezas sueltas: vivos, agujetas, puntadas, óvalo, ventilación | Hecho | Geometría, no dibujo |
| 5 | Piel: arrugas de la foto, grano y sombra horneada | Hecho | Sin manchas en blanco ni en negro |
| 6 | Logos desde los archivos originales | Hecho | Nítidos a 2000 px de alto |
| 7 | 5 acabados | Hecho | Distinguibles con el mismo color |
| 8 | Visor en la app: girar, acercar, tocar zona | Hecho | 13 de 13 zonas responden al toque |
| 9 | **Validar la forma de perfil con fotos reales** | Falta Iván | Mismo criterio que la etapa 2 |
| 10 | **Medir en celulares reales** | Pendiente | ≥ 30 cuadros por segundo |
| 11 | Lista de zonas y panel de varias alturas (H3) | Hecho | |
| 11b | Comparar dos diseños (H3) | Pendiente | |
| 12 | Mover los logos de Cruzada, con tamaño, giro y 6 aplicaciones | Hecho | Arrastrar con el dedo a cualquier parte de la piel |
| 13 | Logos y texto del cliente sobre el 3D (H4) | Hecho | Imagen o texto con las 6 aplicaciones, sin salirse de la piel |
| 14 | Ficha A4 con renders del 3D y envío por WhatsApp (H5) | Hecha. Falta probarla en el celular de Iván | `src/engine/exportFicha.ts`, `src/ui/ficha.ts` |

## Cómo está hecho

1. **Las dos fotos son un par.** En ambas el pulgar queda a la derecha: el dorso
   es el guante izquierdo y la palma el derecho. Se modela un guante y el otro es
   su espejo, con los logos sin invertir.
2. **Volumen por funciones** (`modelado/forma.py`): a cada altura, el ancho sale
   de la silueta medida y la profundidad de un perfil. No es una malla estirada a
   mano, así que la forma no se deforma al cambiar de detalle.
3. **Zonas** (`modelado/construir.py`): la malla se corta exactamente en cada
   costura. Dos zonas vecinas comparten los mismos puntos, sin huecos.
4. **Piel** (`modelado/texturas.py`): las arrugas salen de la foto blanca, sin
   su luz ni sus logos. El grano fino es calculado.
5. **Sombras** (`modelado/exportar.py`): Blender calcula la sombra de contacto y
   se guarda en el modelo.
6. **Visor** (`src/engine3d`): Three.js con materiales físicos y luces de
   estudio calculadas. Sólo dibuja cuando algo cambia, para cuidar la batería.
7. **Logos** (`src/engine3d/logos.ts`): se proyectan sobre los mismos triángulos de
   la piel, midiendo sobre la superficie. Por eso siguen la curva del pulgar sin
   flotar ni estirarse, y se mueven con el dedo sin recalcular el modelo.

## Fidelidad medida

`modelado/verificar.py` proyecta el modelo sobre la referencia y compara
(`modelado/fidelidad.json`):

| Medida | Dorso | Palma |
|---|---|---|
| Coincidencia de silueta | 97.4 % | 96.8 % |
| Desvío medio del contorno (de 1456 px de alto) | 5.86 px | 6.84 px |
| Zona 01 Dorso | 95.8 % | 94.0 % |
| Zona 02 Muñeca | 94.4 % | — |
| Zona 04 Pulgar exterior | 72.7 % | — |
| Zona 05 Pulgar interior | — | 86.9 % |
| Zona 06 Ribete | — | 81.1 % |
| Zona 07 Palma izquierda | — | 91.3 % |

El límite lo ponen las propias referencias: la silueta del dorso y la de la palma
sólo coinciden entre sí al 94.6 %, y un guante real tiene una sola forma. El modelo
queda entre las dos.

Las zonas 03 y 08 a 13 no se miden solas: en la foto comparten tono con sus
vecinas o son muy delgadas. Se revisaron a ojo sobre la superposición.

## Lo que no se puede afirmar todavía

- **El perfil es inferido.** Las referencias sólo muestran dorso y palma. El
  grosor del guante, el costado del meñique y la punta vista desde arriba son
  una estimación. Ahí no hay fidelidad comprobada.
- **El pulgar exterior por el dorso** es la zona con menor coincidencia: en la
  foto del dorso asoma más angosto que en la de la palma.
- **Rendimiento:** con un iPhone 13 emulado y red 4G simulada (9 Mbps) la
  interfaz aparece en 1.0 s y el guante en 2.7 s; con 4G lento (1.6 Mbps) el
  guante tarda 12 s la primera vez. Después abre sin conexión. Los cuadros por
  segundo hay que medirlos en teléfonos reales.

## Qué se necesita de Iván

1. Video de 20 s girando el guante sobre una mesa, o 8 fotos alrededor, con luz
   pareja y sin gran angular.
2. Fotos de perfil por el lado del pulgar, por el lado del meñique y desde arriba.
3. Medidas: largo total, ancho del puño, ancho y grosor máximos.
4. Una foto de cada acabado en piel real, sobre todo satinado y metálico.
5. Lista de colores del proveedor con código.
6. Modelo de su celular.
7. Qué aplicaciones de logo hace el proveedor (impreso, vinil, metálico, bordado,
   hule, grabado), en qué zonas y si un logo puede cruzar una costura.

Con 1 a 3 se ajustan los perfiles de profundidad en `forma.py` y se vuelve a
generar el modelo. Las zonas, los logos y los diseños guardados no cambian.

## Riesgos

| Riesgo | Qué se hace |
|---|---|
| El perfil real difiere del inferido | Etapa 9 antes de dar por buena la ficha |
| Celular lento | Menos triángulos con `todo.sh`, menor densidad de píxeles, o 2D sin WebGL |
| El color en pantalla no es el de la piel | La ficha lleva nombre y código del color, no sólo la imagen |
| Otro molde | Nueva carpeta con su GLB y su `molde.json`; el visor no cambia |
