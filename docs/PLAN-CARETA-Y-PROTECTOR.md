# Plan: careta y protector en 3D

Objetivo: que la careta y el protector se diseñen igual que el guante. Mismo realismo, mismas
funciones (zonas, colores, acabados, logos movibles con 6 aplicaciones, logos y textos propios,
pantalla completa, guía, ficha para el proveedor) y la misma app. Sin mensualidades y sin IA: la
forma se calcula con código a partir de medidas de las 9 imágenes de `referencia/v3`.

## Etapas

| # | Etapa | Criterio para darla por hecha |
|---|---|---|
| 1 | Medir las referencias: silueta, costuras, vivos, logos, agujetas | Coordenadas en píxeles de cada imagen |
| 2 | Volumen de la careta y del protector | Silueta ≥ 95 % en cada vista con referencia |
| 3 | Corte en zonas por la costura | Una pieza por zona, sin huecos |
| 4 | Piezas sueltas: vivos, agujetas, puntadas, orejas, correas, hebillas, resorte | Geometría, no dibujo |
| 5 | Piel, resorte y tela; sombras horneadas | Sin manchas en blanco, en negro ni en rojo |
| 6 | Logos: óvalo, espada y «Cruzada Boxing» de las orejas | Desde los archivos originales |
| 7 | App con tres productos | El guante funciona exactamente igual que antes |
| 8 | Ficha del proveedor para cada producto | Nombres, vistas y zonas correctos |
| 9 | Revisión independiente, pruebas y vista previa | Como en las entregas anteriores |
| 10 | Producción | Sólo con el visto bueno del cliente |

## Medidas y ejes

- 1 unidad ≈ 2 cm, como el guante. `y` hacia arriba con la base en 0; `z` hacia el frente; `x` hacia la
  derecha de quien lo ve de frente. El lado derecho de quien lo usa queda en `-x`: ahí va la espada en
  los dos productos.
- El eje de giro (`x = 0, z = 0`) pasa por el centro del producto.
- Careta: 13 de alto, 13.8 de ancho y 11.7 de fondo. Protector: 14.5 de alto, 14.1 de ancho, 11.6 de fondo.
- Son piezas únicas: no hay par ni espejo.

## Zonas de la careta (`careta`)

| # | id | Nombre | Pieza | De fábrica |
|---|---|---|---|---|
| 1 | `frente` | Frente | piel | negro |
| 2 | `lado-derecho` | Pómulo y mentón derecho | piel | negro |
| 3 | `lado-izquierdo` | Pómulo y mentón izquierdo | piel | negro |
| 4 | `atras` | Panel de la oreja y nuca | piel | negro |
| 5 | `orejas` | Aros de las orejas | piel | negro |
| 6 | `cintas` | Cintas de las orejas | piel | rojo |
| 7 | `tiras` | Tiras de la agujeta | piel | negro |
| 8 | `correas` | Correas de arriba | piel | negro |
| 9 | `ribete` | Ribetes | vivo | rojo |
| 10 | `ojos` | Borde de los ojos y las orejas por dentro | vivo | rojo |
| 11 | `forro` | Forro | vivo (piel sin logos) | negro |
| 12 | `agujetas` | Agujetas | agujeta | negro |
| 13 | `espada` | Espada y «HECHO EN MÉXICO» | capa del logo | rojo |

Logos: `ovalo` (frente, hule con volumen), `espada` (pómulo derecho), `boxing-derecha` y
`boxing-izquierda` (cintas, grabado).

## Zonas del protector (`protector`)

| # | id | Nombre | Pieza | De fábrica |
|---|---|---|---|---|
| 1 | `frente-derecho` | Frente derecho | piel | negro |
| 2 | `frente-izquierdo` | Frente izquierdo | piel | negro |
| 3 | `ribete` | Ribetes | vivo | rojo |
| 4 | `lenguetas` | Lengüetas y remates de las correas | piel | negro |
| 5 | `correas` | Correas de las piernas | tela | negro |
| 6 | `resorte` | Resorte de la espalda | tela | negro |
| 7 | `tiras` | Tiras de la espalda | piel | negro |
| 8 | `agujetas` | Agujetas | agujeta | negro |
| 9 | `forro` | Forro | vivo (piel sin logos) | negro |
| 10 | `espada` | Espada y «HECHO EN MÉXICO» | capa del logo | rojo |

Logos: `ovalo` (frente, hule con volumen) y `espada` (costado derecho). La costura del centro separa los
dos frentes: así se puede hacer de dos colores, como la imagen blanca y negra.

## Contrato entre el modelo y la app

Cada producto es una carpeta `public/moldes/<id>/` con `molde.json` y `3d/`. El formato es el del guante
(`src/model/molde.ts`) con estos cambios:

- `producto` (nuevo, en la raíz): `{ "nombre": "careta", "genero": "f" }`. De ahí salen los textos de la app.
- `vistas` (las capas 2D) es opcional: careta y protector no llevan respaldo plano.
- `zonas[].vistas` acepta cualquier id de `modelo3d.vistas`.
- `modelo3d.vistas[].guante` es `"unico"` cuando el producto no es un par. `giro` va de -180 a 180: positivo
  gira el producto como en el guante, 0 = de frente, 180 = por atrás.
- `modelo3d.encuadre` (nuevo): `{ "centro": [x, y], "alto": n, "ancho": n }`, en unidades: lo que debe caber en
  pantalla en cualquier giro. Sin él valen las medidas del guante.
- `modelo3d.pielDerecha` y `pielIzquierda` (nuevos, opcionales) con `ventanaLados: [z0, z1, y0, y1]`: relieve de
  la piel vista desde `-x` y desde `+x`, igual que `pielFrente` y `pielAtras` vistos desde `±z`.
- Los mapas de piel: RG = pendiente en los ejes del modelo (x, y para frente y atrás; z, y para los lados;
  0.5 = plano, sin voltear) y B = cavidad (0.5 = neutro).
- `piezas[].tipo` agrega `tela` (resorte y correas: lleva UV en unidades y `textura` repetible, RG normal y B
  altura; `escalaTextura` = repeticiones por unidad) y `herraje` (hebillas: plástico o metal liso, color fijo).
- `vivo` es piel que no recibe logos; `piel` sí los recibe.
- `modelo3d.estudio` (nuevo, opcional): la luz propia del producto, medida contra sus fotos. Lleva `fondo`, `cajas`
  (lámparas), `orilla`, `clave`, `difusa`, `claros`, `sombra` y `metalNegro`. Sin él, el producto se ve con la luz del
  guante, que no cambió. Con él, las agujetas enseñan su trenza y el óvalo de hule lleva su costura alrededor.
- `piezas[].pulido` (nuevo, opcional, 0 a 1): cuánto brilla un ribete, como el cuero rojo de las fotos. No cambia su
  color, no actúa en mate y en negro va a la cuarta parte para que no se vea gris. Sólo cuenta si hay `estudio`.
- Las rutas pueden apuntar a otro molde (`../agujeta/3d/grano.webp`) para no duplicar archivos.
- Peso por producto: GLB ≤ 1.3 MB con meshopt y ≤ 150 mil triángulos.

## Lo que hay que confirmar con Iván

1. Las zonas de las dos tablas: si alguna debe separarse o juntarse.
2. Las hebillas del protector: la imagen de atrás enseña una y las de los lados enseñan una en cada lado.
3. Medidas reales de los dos productos.
4. Una foto de la careta desde arriba y de los dos productos por dentro: esas partes son inferidas.
