# Configurador de equipo Cruzada

App web instalable (PWA) para diseñar el guante, la careta y el protector Cruzada
zona por zona desde el celular y mandar al proveedor una ficha exacta del diseño. Sitio 100 %
estático: sin backend ni servicios de pago.

## Uso

```bash
npm install
npm run dev          # servidor de desarrollo (también en la red local)
npm test             # pruebas del motor y del modelo
npm run build        # compila a dist/
npm run preview      # sirve dist/ (con service worker)
```

Agrega `?debug` a la URL para tener el visor en `window.visor` desde la consola.
La foto de la portada (`public/portada.webp`) sale de ahí: `await visor.capturar('dorso', 2400, 3000)`,
recortada a 1100 px de alto.

### Scripts

- `npm run molde:provisional`: regenera `public/moldes/agujeta/` a partir de
  `referencia/mapa-zonas.webp`.
- `npm run iconos`: regenera los íconos de la app desde `src/marca/ovalo.svg`.
- `npm run fotos -- http://localhost:4173`: con la app servida por `npm run preview`, vuelve a tomar las fotos con las
  que se elige el producto (`public/productos/`). Hay que correrlo si cambia un modelo 3D. Necesita Playwright con
  Chromium, que se instala aparte.

## Estructura

```
src/engine3d/  visor 3D (sin React): modelo, materiales, luces, cámara, logos movibles
src/engine/    motor 2D por capas (respaldo sin WebGL 2) y la ficha A4 del proveedor (exportFicha.ts y ficha/)
src/arte/      convierte una imagen o un texto en logo: fondo, relieve y bordado (en un Web Worker)
src/model/     tipos, esquemas zod, diseños y migraciones
src/storage/   IndexedDB, guardado automático y respaldos .cruzada.json
src/store/     Zustand (diseño con historial, biblioteca, dibujos listos, avance de cada diseño; estado de la interfaz)
src/ui/        pantallas y componentes; components/21st/ son de 21st.dev, adaptados
src/ui/ficha.ts fotografía el producto, arma la ficha y la deja lista para compartir
src/ui/guia/   la guía de flechas: qué señalar (senal.ts), dónde (Guia.tsx) y cómo se ve (Reflector.tsx)
src/marca/     logotipos oficiales en vector (un color, sin fondo) y la letra de los títulos
src/pwa/       registro del service worker y los productos que se guardan para usarse sin internet
public/moldes/ un producto = una carpeta con molde.json, su 3D y, si tiene respaldo plano, sus capas por vista
public/productos/ la foto de cada producto para elegirlo
public/catalogo/ colores y materiales del proveedor; letras para los textos
modelado/      genera los modelos 3D a partir de las referencias (Python + Blender)
docs/          plan del guante 3D y plan de la careta y el protector
scripts/       herramientas de taller (molde provisional, íconos, fotos de los productos)
referencia/    imágenes originales de Iván (no se publican)
```

## Regenerar el guante 3D

Sólo hace falta si cambia la forma, una costura o un logo. No se usa al compilar.

```bash
python3 -m venv .venv3d
.venv3d/bin/pip install -r modelado/requirements.txt
PY=.venv3d/bin/python ./modelado/todo.sh /tmp/guante3d .04 80000
.venv3d/bin/python modelado/verificar.py /tmp/guante3d
```

El último comando mide la coincidencia con las referencias. El plan, las
medidas y lo que falta están en [docs/PLAN-3D.md](docs/PLAN-3D.md).

## Agregar un producto

1. Crea `public/moldes/<id>/molde.json` (mismo formato que `careta` si es una sola pieza, o que `agujeta` si es un par).
2. `producto` dice cómo se llama, en minúsculas y singular, y su género: `{ "nombre": "careta", "genero": "f" }`. De ahí
   salen todos los textos.
3. En `3d/`, el `.glb` con una malla por pieza (hasta 1.3 MB y 150 mil triángulos). `modelo3d.piezas` dice a qué zona
   pertenece cada una y su `tipo`: sólo `piel` recibe logos; `vivo` es piel que no los recibe, `tela` lleva una textura
   que se repite y `herraje` es de color fijo.
4. Si no es un par: `"guante": "unico"` en cada vista, y `modelo3d.encuadre` con lo que debe caber en pantalla en
   cualquier giro, agujetas y correas incluidas. `pielDerecha` y `pielIzquierda` son el relieve visto de lado.
5. Los logos van en `modelo3d.logos`: `medida`, `centro` y `eje` originales, `aplicacion` original, límites de `escala` y
   una o dos `capas`. Una capa con `zona` toma el color de esa zona. `relieve` y `puntadas` son dos mapas que genera
   `modelado/texturas.py` a partir del dibujo.
6. `modelo3d.ficha` dice qué vistas lleva siempre la ficha. Los números se acomodan solos.
7. El respaldo plano es opcional. Por cada vista: `<vista>/{base,shading,highlights,zones,fixed}.png` a 2048 px, las
   mismas en `<vista>/1024/` y `<vista>/logo-areas.json`. Sin él, el producto pide gráficos 3D.
8. Agrégalo a `public/moldes/index.json`, tómale su foto con `npm run fotos` y corre `npm test`, que lo revisa.

No hay que tocar código.

## Cambiar las aplicaciones de los logos

La lista (impreso, vinil, metálico, bordado, hule 3D, grabado) está en
`modelo3d.aplicaciones` de `molde.json`. Cada una usa una `tecnica` del visor
(`plano`, `bordado`, `hule` o `grabado`) y sus valores de brillo. Para quitar,
renombrar o agregar una basta con editar ese archivo. No borres el `id` de una que
ya se usó: los diseños guardados regresarían a la aplicación original.

## Logos y textos propios

`modelo3d.propios` de `molde.json` dice con qué aplicación llegan, su tamaño inicial
(`tamano` es la raíz del área y `largo` lo más largo que pueden ser), sus límites de
`escala` y cuántos caben en un diseño (`maximo`). Sin ese bloque la app no los ofrece.

Para agregar una letra: pon su `.woff2` en `public/catalogo/letras/`, agrégala a
`public/catalogo/tipografias.json` y su licencia a `LICENCIAS.txt`. No borres el `id` de
una que ya se usó.

## Dónde quedan los diseños

En IndexedDB, en el navegador de cada equipo: no hay servidor. Para pasarlos de un
equipo a otro, o tener una copia, está «Exportar» (un archivo `.cruzada.json` con los
diseños y las imágenes originales de sus logos). Borrar los datos del navegador borra
los diseños.

Cada dirección web guarda los suyos: los que se hagan en una vista previa no aparecen en la
página final. Conviene tener el dominio definitivo antes de diseñar en serio.

## Despliegue (Cloudflare Pages)

- Comando de compilación: `npm run build`
- Carpeta de salida: `dist`
- Variable `NODE_VERSION`: `22`

Las decisiones de diseño están en [DECISIONES.md](DECISIONES.md).
