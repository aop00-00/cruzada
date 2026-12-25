# Decisiones

Registro de decisiones tomadas donde el documento de arranque era ambiguo o
donde hubo que elegir entre opciones. La más reciente va al final.

## Stack y dependencias

| Paquete | Versión | Nota |
|---|---|---|
| react / react-dom | 18.3.1 | El documento pide React 18 (ya existe la 19). |
| zustand + zundo | 5.1.0 / 2.3.0 | zundo da deshacer/rehacer. Límite: 100 pasos (mínimo pedido: 50). |
| zod | 4.6.7 | Valida molde.json, catálogos y diseños importados. |
| idb-keyval | 6.3.0 | Guardado en IndexedDB (se usa en H4). |
| vite / @vitejs/plugin-react | 8.4.2 / 6.3.1 | |
| typescript | 7.0.2 | `strict` + `noUncheckedIndexedAccess`. |
| tailwindcss + @tailwindcss/vite | 4.3.5 | Tailwind 4, sin `tailwind.config`; los colores viven en `src/index.css` (`@theme`). |
| vite-plugin-pwa | 2.0.0 | `npm audit` marca 4 avisos moderados en `glob`/`minimatch` de workbox-build. Sólo se usan al compilar, no llegan al celular. |
| vitest | 5.1.2 | |
| @napi-rs/canvas | 1.2.1 | Canvas en Node para pruebas y scripts (binario precompilado, sin compilar nada). |
| tsx | 4.23.15 | Ejecuta los scripts en TypeScript. |

Sin librería de gestos: tocar y deslizar se manejan con Pointer Events.
El pellizco para zoom queda para H3.

## Molde provisional

- **Fuente única: el mapa de zonas.** `referencia/guante-blanco.webp` y
  `referencia/mapa-zonas.webp` son renders distintos y no coinciden píxel a
  píxel (proporciones diferentes). Si las zonas salieran del mapa y la base del
  render blanco, quedarían desfasadas. Por eso `scripts/placeholder-molde.ts`
  saca **todo** del mapa:
  - `zones.png`: clasifica cada píxel por tono y saturación entre las zonas
    que existen en esa vista. Los logos de marca (10, 11, 12) sólo se permiten
    dentro de su rectángulo, para que el antialias no se lea como otra zona.
  - `shading.png`: el brillo (máx. de R, G, B) de cada píxel dividido entre el
    brillo típico de su zona. Así el volumen y el grano del cuero salen del
    color original sin importar si era rojo o morado. Después se iguala el
    brillo medio de todas las zonas (exponente por zona) para que un mismo
    color se vea igual en cualquier zona.
  - `highlights.png`: cuánto se acerca cada píxel al blanco respecto al color
    de su zona (el brillo especular desatura).
  - `fixed.png`: logo del caballero, etiqueta ovalada de goma y ojillos de
    ventilación, tal cual vienen en el mapa.
  - `base.png`: guante blanco = shading + brillo.
  - Las etiquetas numeradas y sus líneas guía se borran y se rellenan con los
    vecinos.
- Las coordenadas del script describen la imagen de referencia, no el guante:
  la app nunca las usa. Con los renders de Blender el script deja de usarse.
- El molde provisional sólo tiene **dorso y palma**: no hay referencia de la
  vista 3/4. Cuando llegue el render final basta con agregar la carpeta
  `tres-cuartos/` y su entrada en `vistas` de `molde.json`.
- Las imágenes de referencia llegaron en WebP, no JPG. Se guardan en
  `referencia/` con su formato original.
- Resolución: el mapa da ~500×970 px por vista; se escala a 2048 px de alto
  (completa) y 1024 (vista previa) como pide el documento. La nitidez real
  llegará con los renders de Blender.

## Convenciones del molde

- Archivos por resolución: `{vista}/{capa}.png` es la resolución completa
  (exportar) y `{vista}/1024/{capa}.png` la vista previa (pantalla).
- `molde.json` lleva, además de lo pedido: `provisional`, `notaProvisional`,
  tamaños por vista (`completa`, `preview`) y en cada zona `materialPorDefecto`
  y `acabadoPorDefecto` opcionales.
- Parámetros de acabado en `molde.json`: `brillo` (opacidad de highlights en
  screen), `contrasteSombra` (pasada extra de shading en multiply, charol),
  `tinteBrillo` (brillo teñido con el color de la zona, metálico) y
  `gradiente` (degradado en overlay, metálico).
- `colorId` de `zones.png`: colores planos arbitrarios y muy distintos entre
  sí. El motor tolera desviaciones de hasta 48 (distancia RGB) por compresión.
- `public/moldes/index.json` lista los moldes disponibles (en un sitio
  estático no se puede listar una carpeta).
- Colores personalizados en un diseño: `colorId = "custom:#RRGGBB"`.

## Motor

- El motor recibe una `Plataforma` (crear canvas, cargar imagen). Así corre
  igual en el navegador, en un Web Worker (exportación, H5) y en Node (pruebas).
- `zones.png` se lee una vez al cargar la vista y se convierte en un índice de
  zona por píxel (`Uint8Array`). El hit test es una lectura en ese arreglo. Si
  el dedo cae en un hueco (logo fijo, costura), busca la zona más cercana en un
  radio de ~1.2 % del alto.
- Máscaras suaves de 1 px: alfa = vecinos 3×3 de la zona / vecinos que son zona
  o exterior. Las máscaras de zonas vecinas suman exactamente 1, y se componen
  con `lighter` (suma): la costura no se aclara ni se oscurece. No se usa
  `ctx.filter` porque Safari no lo soporta.
- Caché por zona, recortada a su caja: máscara, color teñido y brillo
  recortado. Cambiar un color sólo vuelve a teñir esa zona.
- Máximo 3 vistas compuestas en memoria; las demás se precargan en tiempo
  libre y se liberan (`width = 0`, `ImageBitmap.close()`).
- Imágenes cargadas con `createImageBitmap(..., { premultiplyAlpha: 'none',
  colorSpaceConversion: 'none' })` para no alterar los colores de `zones.png`.

## Pruebas

- `tests/fixtures/referencia-{dorso,palma}.png` son las imágenes de referencia
  de la composición. Si no existen, la prueba las genera. Para aceptar un
  cambio visual intencional, bórralas y vuelve a correr `npm test`.

## Repositorio

- El repositorio estaba vacío; H1 se publica directamente en `main` como
  commit inicial.

## Vista previa en Vercel

- Además de Cloudflare Pages (hosting final), el proyecto se despliega en
  Vercel (plan gratuito) para poder revisarlo desde el celular. `vercel.json`
  fija Vite, `dist/` y `no-cache` para `sw.js`. `public/_headers` es el
  equivalente para Cloudflare Pages.

## Guante 3D (diciembre)

- **Cambio de alcance.** El documento de arranque decía no usar Three.js ni 3D
  en tiempo real en esta fase. Se cambió a petición expresa del cliente para
  diferenciar el producto. Lo demás sigue igual: sitio estático, sin backend,
  sin servicios de terceros, sin mensualidades y sin IA en la app.
- **Sin IA generativa para el guante.** El modelo se calcula con código a partir
  de medidas de las referencias. Los logos salen de los archivos originales.
- **13 zonas** según la guía nueva de Iván (`referencia/v2`). Reemplazan a las 12
  anteriores. 01 a 08 llevan color y acabado; 09 a 13 sólo color.
- **5 acabados:** mate, regular, satinado, brillante y metálico. «Brillante»
  reemplaza a «charol». Un diseño con un acabado que ya no existe o no permitido
  en la zona usa el acabado por defecto.
- **Un guante y su espejo.** El dorso de la referencia es el guante izquierdo y
  la palma el derecho. Un diseño aplica igual a los dos.
- **El hilo y los orificios son fijos**, como en la guía. El óvalo y el caballero
  conservan sus colores, pero ya se pueden mover (ver «Logos movibles»).
- **Perfil inferido.** Ver `docs/PLAN-3D.md`.
- **El 2D queda de respaldo** para equipos sin WebGL 2. Su mapa de zonas viene
  del molde provisional y no se rehízo.
- **three 0.188.0** se descarga aparte (171 KB comprimido) para que la interfaz
  abra antes. El modelo y las texturas se precargan en paralelo.
- **Escenario oscuro**, como la guía de Iván: el guante blanco se perdía sobre gris claro.
- Las imágenes de prueba del 2D se regeneraron por los colores y acabados
  nuevos. Con el molde anterior las pruebas pasan sin cambios en el motor.

## Logos movibles (diciembre)

- **Cuatro logos:** caballero, óvalo, arco y espada. La espada incluye «HECHO EN
  MÉXICO» porque el texto es la hoja de la espada en el archivo original.
- **Un cambio aplica a los dos guantes.** El izquierdo es el espejo y el dibujo se
  voltea para que se lea derecho. Se guardan las coordenadas del guante derecho.
- **Se proyectan sobre los triángulos de la piel**, en vez de pegar una lámina
  encima: siguen la curva sin flotar y moverlos sólo cambia unos números. En su
  lugar original la proyección es plana, idéntica a la foto. Al moverlos pasa poco
  a poco a medir sobre la superficie, como una calcomanía real.
- **El óvalo de hule es una pieza con grosor** que se vuelve a doblar sobre la piel
  donde quede. Con otra aplicación se dibuja plano, como los demás.
- **Seis aplicaciones provisionales:** impreso, vinil, metálico, bordado, hule 3D y
  grabado. Viven en `molde.json` (`aplicaciones`): agregar, quitar o renombrar una
  con la lista del proveedor no toca el código si usa una técnica existente.
- **Grabado no lleva color:** es la misma piel de la zona, hundida.
- **Sólo sobre piel.** Un logo no se queda en agujetas, forro ni abertura: si el dedo
  pasa por ahí, el logo se acomoda en el lado más cercano. Sí puede cruzar una
  costura; hay que confirmar con el proveedor si eso se puede fabricar.
- **En un pliegue hondo el logo se corta.** El dibujo avanza por la piel desde el centro
  del logo y se detiene en las paredes escondidas (`src/engine3d/capa.ts`). Sin esto,
  un logo grande también se imprimía en la piel que queda detrás. Donde el cojín y el
  pulgar se tocan sí sigue de uno al otro.
- **Un toque elige, arrastrar un logo elegido lo mueve, y arrastrar lo demás gira el
  guante.** Dejar el dedo quieto 450 ms también levanta un logo sin elegirlo antes; con
  menos tiempo, quien quería girar el guante movía el logo sin querer.
- **Dos dedos sobre el logo elegido** cambian su tamaño y giro; fuera de él acercan la
  vista hacia donde están los dedos.
- **«Traer aquí» puede achicar el logo** para que quepa completo en la parte que se ve.
- **Encimar logos se permite.** Manda el orden del molde, salvo la pieza de hule, que
  siempre queda arriba. Si un logo queda escondido debajo, la app ofrece «Traer aquí».
- **Un logo no baja de la orilla del puño:** el hule colgaría en el aire.
- **Los nombres de las zonas 11 y 12** ya no dicen «palma» ni «dorso», porque esos
  logos se pueden mover.
- **El metálico lleva lámparas propias** en el material: el estudio deja el frente a
  oscuras para dar contraste a la piel y un metal plano se veía negro. El negro
  metálico se aclara un poco, porque un negro puro no refleja nada.
- **La sombra bajo el óvalo ya no está horneada en la piel**; se dibuja con el logo.
- **Diseños anteriores** sin este dato abren con los logos en su lugar original.

## Marca (diciembre)

- **Fuente:** manual de marca de Cruzada. Los cuatro logotipos en vector están en
  `src/marca/` (principal, óvalo, arco y caballero), en un solo color y sin fondo.
- **Logotipo principal** en el encabezado, la carga y el error general, a 120 px o más
  y con su área de seguridad. Por eso el encabezado subió de 48 a 74 px de alto.
- **Colores:** negro `#000002`, blanco y rojo `#901226`. El rojo sobre los fondos oscuros
  da un contraste de 2:1, así que sólo se usa de fondo con texto blanco («Listo» y
  «Actualizar»). Los grises de los paneles son neutros de interfaz.
- **Tipografías libres.** El manual pide Exposure -20 y Apercu, que son comerciales y no
  hay licencia web comprobada. El repositorio es público: no deben subirse aquí. En su
  lugar van Fraunces (títulos) y Hanken Grotesk (textos), ambas OFL. Para cambiarlas
  basta editar los `@font-face` y `--font-titulo` / `--font-sans` en `src/index.css`.
- **Texto en peso normal y no Light:** casi todo mide de 11 a 14 px sobre fondo oscuro.
- **El óvalo ya no está deformado.** La pieza de hule conserva su tamaño y el dibujo su
  proporción oficial; lo que sobra es el filo blanco que se ve en la foto real.
- **El arco se queda como está:** el arco suelto del manual y el que lleva el caballero
  no son iguales. La app usa el segundo, que es también el de la foto del guante.
- **Favicon:** el óvalo no llega a 120 px en la pestaña del navegador. No se recortó la
  cruz ni la C, porque el manual prohíbe separar los elementos.
