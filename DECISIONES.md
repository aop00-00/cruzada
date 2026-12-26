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
| motion | 15.0.3 | Resortes del cajón y de la guía. Sólo se carga lo que se usa (`LazyMotion`). |
| lucide-react | 1.96.0 | Íconos. Entran sólo los que se usan. |
| @fontsource-variable/hanken-grotesk | 6.0.0 | La letra de los textos, incluida en la app: 33 KB para todos los gruesos. |
| @fontsource-variable/fraunces | 6.0.0 | De aquí se saca la letra de los títulos con `scripts/letra-titulos.py`. A la app sólo va `src/marca/letras/fraunces-titulos.woff2` (17 KB). |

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
- **«Traer aquí» busca lugar igual que un logo nuevo** (ver «Logos y textos propios»), pero
  nunca lo deja a menos de la mitad del tamaño que tenía.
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

## Guardado de diseños (diciembre)

- **Un segundo después del último cambio**, y de inmediato al salir de la app o cambiar
  de diseño. Un diseño nuevo se guarda hasta su primer cambio, para no llenar la lista de
  guantes en blanco.
- **Cada escritura se cierra al momento** (`transaction.commit()`). Si no, el navegador tira
  la que siga abierta al recargar o cerrar la página, y se perdía el último cambio.
- **Qué se guarda:** el diseño en JSON, una miniatura y los archivos originales de los
  logos. La imagen del guante, el relieve y los hilos se vuelven a calcular.
- **Los archivos se guardan una sola vez** aunque se usen en varios diseños (su id es el
  SHA-256 del contenido). Se borran un día después de que ningún diseño los usa: en otra
  ventana todavía se puede deshacer.
- **La fecha `editado` distingue versiones.** Al importar, el mismo diseño con la misma
  fecha se salta; con otra fecha entra como diseño aparte, «(2) …» si el nombre ya existe.
  Importar nunca encima ni borra.
- **Lo que no se puede leer no se borra:** se avisa que hay diseños de una versión más
  nueva.
- **Sin espacio o sin permiso para guardar,** la app avisa, lo intenta otra vez cada 5
  segundos y deja exportar. Lo que no se pudo guardar sigue en la lista mientras la app esté
  abierta. El aviso nombra las dos causas porque un iPhone lleno no dice cuál es.
- **Dos ventanas de la app se ponen al día entre ellas.** Manda el último cambio; si las dos
  cambian el mismo diseño en el mismo segundo, el de la última que guarda. Un diseño que se
  eliminó en la otra ventana sigue a la vista en ésta y sólo regresa si aquí se cambia.
- **Al navegador se le pide conservar los datos** una vez por sesión, después de guardar.
  Al principio suele decir que no.
- **Cada dirección web guarda los suyos.** Los diseños de la vista previa no aparecen en la
  página final: se pasan con un respaldo.
- **iPhone:** Safari borra lo guardado por un sitio si pasan siete días sin usarlo, y la
  app instalada en la pantalla de inicio no comparte sus datos con Safari. Por eso la
  lista recomienda instalarla y pasar los diseños con un respaldo.
- **Android no comparte archivos `.json`** desde la web: ahí el respaldo se descarga.
- **Un duplicado se llama «Copia de …».** Con «(copia)» al final, un nombre largo se cortaba
  y los dos se veían iguales.
- **Un segundo toque seguido no cuenta si debajo del dedo ya hay otra cosa.** Abría o cerraba
  lo que acababa de aparecer. Repetir el mismo botón, como deshacer, sí cuenta.
- **La app abre en el último diseño, pero «atrás» lleva primero a la lista** y después sale.
- **La app funciona sin internet desde la primera visita** (`clientsClaim`). Una versión nueva
  se ofrece con un aviso; con «Después» entra sola la próxima vez que se abra.
- **Si algo no se descarga, hay un botón para volver a intentar** en lugar de la pantalla en
  blanco: instalada, la app no tiene otra forma de recargarse.

## Logos y textos propios (diciembre)

- **El área de logo es toda la piel.** El documento pedía polígonos por vista; con el
  modelo 3D el logo se apoya en el cuero y no puede salirse de él. Tampoco se queda en la
  abertura de las agujetas.
- **Se comportan como los de la marca:** mismos gestos, mismas seis aplicaciones y también
  salen en los dos guantes. Van encima de los de la marca, en el orden en que se agregan.
- **PNG, JPG, WebP o SVG de hasta 8 MB** y 64 millones de puntos: con más, un celular se
  queda sin memoria. Se revisa el contenido, no el nombre. Un SVG se abre como imagen: no
  puede ejecutar código ni pedir nada a internet. Si trae texto sin convertir a curvas o una
  imagen ligada, la app lo avisa, porque se vería distinto que en la computadora. Los datos
  propios de Illustrator (`foreignObject`) se quitan al leerlo: con ellos el navegador no deja
  usar la imagen.
- **La imagen se lee a 1600 puntos.** Si el dibujo ocupa poco de una hoja grande, se lee otra
  vez sólo esa parte, para que no llegue borroso.
- **Un fondo blanco se quita solo** si rodea casi todo el dibujo u ocupa las cuatro esquinas,
  aunque sea la foto de una hoja con luz dispareja o algo oscura. No si las esquinas son cuadros completos:
  puede ser una bandera o una etiqueta. Ése, uno de otro color o el de una foto lo decide quien
  diseña con un botón. «Quitar huecos» quita también el que quedó encerrado, como el centro de
  una «O». No usa IA: compara colores.
- **Una imagen llega con sus colores** y se puede hacer de uno solo. Entonces cada color del
  dibujo lleva tinta o deja ver la piel, según lo que mejor se lea: un escudo no queda como
  una mancha. Así calado se imprime, se borda y se moldea. El grabado no lleva color y marca
  el dibujo completo. Un texto llega en el color del catálogo que más se nota sobre su zona.
- **Una imagen toda translúcida** (marca de agua) se vuelve opaca: no hay hilo ni tinta a medias.
- **Ocho letras** con licencia libre (OFL), incluidas en la app para que funcionen sin
  internet. Un renglón de hasta 32 caracteres y sólo signos que traen todas; un emoji lo
  dibujaría distinto cada celular.
- **El bordado es una simulación,** no un archivo para la máquina: puntada satinada en los
  trazos angostos, relleno en lo ancho y un solo hilo a lo largo en las líneas más finas, como
  el contorno de una calavera; hasta 8 colores de hilo. Lo más grande se cose primero y lo
  chico encima. Cada trazo termina donde se junta con otro, para que no queden hilos
  atravesados. Un filo de un píxel alrededor del dibujo no se cose: es resto del fondo que
  tenía. El proveedor hace su propio ponchado a partir del archivo original.
- **Un logo nuevo llega al mejor espacio libre de lo que se está viendo,** también con
  acercamiento. Prefiere llegar más chico que cortado, encimado o sobre una costura, y no tapa a
  ninguno de los que ya están, por chicos que sean; el hilo y los orificios los lee del modelo.
  Si no pierde tamaño, queda alineado con los logos de la marca. En el par usa el guante que más
  se ve y, si ahí no hay lugar, el otro.
- **«Al 100 %, sin giro» no lo mueve:** un logo propio no tiene un lugar original.
- **Los dibujos se preparan de uno en uno,** fuera de la pantalla (Web Worker). Los que se están
  agregando van antes que los de las miniaturas, y cancelar un texto deja pasar al siguiente.
  El diseño cambia hasta que el dibujo está listo: nunca se ve a medias.
- **Hasta ocho por diseño** (`maximo` en `molde.json`), por la memoria de los celulares.
- **Falta probar en un iPhone** los SVG que traen una foto adentro. Safari la abre hasta que se
  dibuja por primera vez; por eso se dibujan dos veces.

## Rediseño «El guante manda» (diciembre)

Opción B de las tres que se presentaron. El guante llena la pantalla y los controles se
apartan.

- **Un solo guante para toda la app,** siempre montado. Cambiar de pantalla no lo vuelve a
  cargar, y desde la lista sigue sacando las fotos de cada diseño.
- **El escenario toma el color del guante,** muy oscurecido, y un guante oscuro lleva más luz
  detrás para que no se pierda su orilla. El color sale de la zona que más se ve, medida en el
  modelo: no hay una tabla de zonas en el código.
- **Tocar pinta lo que se ve.** En un logo de la marca se elige la piel de abajo, salvo en los
  dibujos que tienen su propio color, como el interior de la cruz. Para mover un logo se abre
  «Logos» o se deja el dedo sobre él.
- **El cajón se jala con el dedo** y tiene hasta cuatro alturas: el guante solo, una fila, todo lo
  de esa parte y la lista completa. Mientras se mueve sólo se estira la imagen; el guante se vuelve
  a dibujar una vez, al soltarlo.
- **«Alejar»** aparece al acercarse, para regresar de un toque.
- **En pantallas anchas o con el celular acostado** los mismos controles van en una columna.
- **Componentes de 21st.dev** adaptados: el selector de color, el cajón magnético, la barra de
  herramientas y el foco del recorrido. Están copiados en `src/ui/components/21st/` con su origen
  anotado: la app no depende de ese servicio ni se conecta a él.

### Guía de flechas

- **Señala sobre la pantalla real y avanza cuando la persona hace la cosa.** No hay láminas ni
  «Siguiente», y no bloquea nada: si alguien se va por otro lado, la guía lo sigue. La primera vez
  explica; después sólo recuerda qué falta.
- **Se fija en lo que se hace, no en lo que pidió.** Elegir el color que ya tenía también cuenta.
- **La × quita esa señal; dos seguidas apagan la guía** y le enseñan a la persona dónde se prende
  («Guíame»).
- **Qué señalar se decide en una función sin pantalla** (`src/ui/guia/senal.ts`), con sus pruebas.
- **Si algo de la guía falla, se quita sola** y la app sigue: nunca debe impedir usarla.
- **Qué control está a la vista se calcula en la app** (`src/ui/seVe.ts`): la función del navegador
  que lo dice no existe en los iPhone anteriores a iOS 17.4.
- **Dónde está cada parte se lee del guante:** se dibuja en chico con cada zona de un color liso y se
  busca el punto más despejado. No hay coordenadas escritas, así que sirve para otro molde.

### Los cuatro pasos: Colores, Logos, Revisar, Mandar

- **Un paso está listo cuando se decidió, no cuando se visitó.** Una parte cuenta si se le eligió
  color o acabado, o si se dijo «Así van bien». Entrar a revisar no da nada por hecho.
- **Lo revisado vale para el guante que se vio.** Si después cambia algo, hay que verlo otra vez;
  si se deshace el cambio, vuelve a valer.
- **En qué va cada diseño se guarda aparte** (`localStorage`) y no le cambia la fecha al diseño. Sí
  viaja en los respaldos, para no volver a empezar en otro equipo. Un respaldo de antes, o con ese
  dato dañado, entra igual.
- **Un diseño nuevo se guarda desde la primera decisión,** aunque sea «Así van bien» y no cambie nada.
- **Deshacer también regresa el paso:** la parte que se despinta vuelve a contar como pendiente. Si lo
  que cambió no se está viendo, el guante gira para enseñarlo. Cambiar el nombre no es un paso.
- **Desde Revisar se corrige y se regresa.** Tocar una parte, un renglón o un logo abre sus controles, y
  la flecha o «atrás» vuelven a Revisar, no a la lista.
- **«Atrás» con una hoja abierta sólo cierra la hoja.**
- **Mandar está hecho cuando se compartió o se descargó la ficha completa,** no una vista suelta. La app
  no puede saber si el mensaje llegó, así que dice «Ya tienes la ficha», no «enviada». Si después cambia
  el guante, el nombre o las notas, avisa que hay que sacarla otra vez.

### Portada y velocidad

- **La portada sale sólo cuando no hay nada guardado.** Su guante es el de fábrica fotografiado con el
  mismo motor, no una imagen aparte ni hecha con IA.
- **El guante 3D se empieza a cargar después de la portada o de la lista,** para no hacerlas esperar.
- **Sin WebGL** la app usa el guante plano: se pintan y se revisan sus dos lados, y no se ofrecen
  logos. La guía se adapta.

## Ficha para el proveedor (H5)

- **Las fotos de la ficha salen del mismo guante 3D que se ve en pantalla,** tomadas aparte a su
  tamaño final: la hoja se arma a 2480 × 3508 px y no se agranda nada. Lleva dorso, palma y 3/4; si un
  logo o una parte no se alcanza a ver en esas tres, se agrega sola la vista donde sí se ve.
- **Qué vistas lleva** se dice en `molde.json` (`modelo3d.ficha`). El logotipo del encabezado es siempre el oficial,
  `src/marca/cruzada-boxing.svg`.
- **Los números se acomodan solos.** Se mide en cada foto qué parte del guante está en cada punto. Si la
  parte tiene lugar, su número va encima; si es angosta, va afuera con una línea. No hay coordenadas
  escritas, así que sirve para otro molde y no tapa los logos que la persona movió.
- **Los logos se buscan por letra** (A, B, C…), para no confundirlos con las partes. Los de la marca que son
  una parte completa, como el arco, usan el número de esa parte.
- **El tamaño de cada logo va en % del largo del guante.** La app no sabe cuántos centímetros mide el
  guante real. Con ese dato se puede cambiar a centímetros.
- **Lo que escribió el cliente nunca se corta:** si no cabe, baja a otro renglón o la letra se hace un poco más
  chica. Con muchos logos la tabla crece y el guante sale un poco más chico. Cada logo dice técnica, color, medida, lugar
  y giro; sin 3D la medida y el lugar no se saben, y la hoja dice que faltan.
- **El giro se dice como se ve en la foto de cerca de cada logo,** que se toma en el mismo guante donde lo señala su
  letra. Un guante es el espejo del otro: ahí va al revés, y la hoja lo aclara.
- **La hoja dice que los dos guantes van iguales, en espejo,** con los logos derechos. Es lo que la app
  enseña; falta que Iván lo confirme.
- **Los nombres de color son provisionales** hasta tener la carta del proveedor, y la hoja lo dice.
- **Antes de mandar avisa qué falta** (partes como venían, lados sin ver, sin logo del cliente), pero no
  lo impide: puede ser a propósito.
- **Las notas se guardan con el diseño** y viajan en su respaldo. No son un paso de «Deshacer».
- **La vista previa es la imagen que se manda,** no una parecida. No se guarda: se vuelve a hacer cada vez.
- **«Enviar por WhatsApp» abre el menú de compartir del celular;** una página no puede elegir la app por la
  persona. Donde no existe ese menú sólo aparece «Descargar».
- **Las vistas sueltas van sobre un gris claro,** de 2048 px de alto: con fondo transparente, un guante negro
  desaparece en el modo oscuro de WhatsApp.
- **Sin WebGL la ficha usa el guante plano,** y la misma hoja dice qué logos y qué partes no se ven ahí. Si el equipo sí
  puede pero el guante no terminó de cargar, no se hace una ficha plana: se pide volver a intentar.
- **Si algo cambia después de sacar la ficha, la app lo dice** en Revisar, en la hoja y en Mis diseños: la que tiene el
  proveedor ya no es la buena.

## Pantalla completa

- **Mientras el guante llena la pantalla no se puede cambiar nada:** se quitan todos los controles menos girar,
  acercar y elegir vista. Al tocar una parte sale «Para cambiar algo, reduce la pantalla».
- **Se sale con «Reducir», con «atrás» o con Escape,** y todo queda como estaba: el logo elegido y el alto del
  cajón. Si se amplía con un logo a medio mover, el logo se queda donde iba.
- **Los avisos esperan.** Lo que la app tenga que decir sale al reducir, para no tapar el guante.
- **Donde el navegador lo permite también se esconden sus barras.** En iPhone no se puede: el guante llena lo
  que deja la página. Con la app instalada no hay barras.

## Marca (diciembre)

- **Fuente:** manual de marca de Cruzada. Los cuatro logotipos en vector están en `src/marca/` (principal, óvalo,
  arco y caballero), en un solo color y sin fondo.
- **Logotipo principal** en la carga, la portada, Mis diseños, el error general y el encabezado de la ficha: nunca a
  menos de 120 px de ancho, sin deformar y con su área de seguridad (13 px a ese ancho). En la barra del editor no
  cabe a 120 px, así que ahí no va. En la portada va debajo del guante, que es blanco: encima no se leería. Donde no
  caben los dos se queda el guante, que también trae la marca.
- **Colores:** negro `#000002`, blanco y rojo `#901226`. El rojo sobre los fondos oscuros da un contraste de 2:1, así
  que sólo se usa de fondo con texto blanco («Listo» y «Actualizar»). El botón principal sigue blanco. Los grises de
  los paneles son neutros de la interfaz.
- **Tipografías libres.** El manual pide Exposure -20 y Apercu, que son comerciales y no hay licencia web comprobada.
  El repositorio es público: no deben subirse aquí. En su lugar van Fraunces (títulos) y Hanken Grotesk (textos),
  ambas OFL. Para cambiarlas: los `@font-face` y `--font-titulo` / `--font-sans` en `src/index.css`, y para la ficha
  `LETRA` y `TITULOS` en `src/engine/exportFicha.ts` y `LETRAS` en `src/ui/ficha.ts`.
- **De Fraunces sólo va la variante que se usa** (seminegrita y suave), sacada con `scripts/letra-titulos.py`: pesa
  17 KB en vez de 59, y en el lienzo de la ficha no se puede pedir el eje «suave».
- **Las comillas « »** de los textos también son de Fraunces: las de Hanken Grotesk se enciman con la última letra.
- **Texto en peso normal y no Light:** casi todo mide de 13 a 16 px sobre fondo oscuro.
- **El óvalo ya no está deformado.** La pieza de hule conserva su tamaño y el dibujo su proporción oficial; lo que
  sobra es el filo blanco que se ve en la foto real. La foto de la portada se volvió a tomar, y las miniaturas ya
  guardadas se vuelven a sacar solas (`ASPECTO` en `src/store/biblioteca.ts`). En el guante plano de respaldo (sin
  3D) sigue el óvalo de la imagen de referencia.
- **El arco se queda como está:** el arco suelto del manual y el que lleva el caballero no son iguales. La app usa el
  segundo, que es también el de la foto del guante.
- **Favicon:** el óvalo no llega a 120 px en la pestaña del navegador. No se recortó la cruz ni la C, porque el manual
  prohíbe separar los elementos.

## Careta y protector (diciembre)

El plan y el contrato entre los modelos y la app están en [docs/PLAN-CARETA-Y-PROTECTOR.md](docs/PLAN-CARETA-Y-PROTECTOR.md).

- **Un producto es una carpeta de `public/moldes/`.** La app no sabe cuál es cuál: nombre, género, partes, logos y
  vistas salen de su `molde.json`, y las frases se arman en un solo lugar (`src/model/producto.ts`).
- **Se elige con una foto,** en la portada o en «Nuevo diseño»: un toque más que antes, y sólo si hay varios productos.
  Las fotos son de cada uno como viene de fábrica y salen del motor de la app, no de una imagen aparte ni hecha con IA.
- **Mis diseños junta los tres.** Las fotos que falten se sacan solas, de un producto a la vez y con la lista ya en
  pantalla; si una no se puede, no se reintenta sin fin. Sacarlas no toca el diseño abierto.
- **Un solo lienzo 3D vivo.** Al cambiar de producto se suelta la memoria de video del anterior: los celulares cierran
  la página si se juntan varios.
- **Un producto que esta versión no conoce no se borra:** el diseño se conserva y la lista avisa que no se puede abrir.
  Si sólo falló la descarga, dice eso. Los dos casos entran al respaldo de «Exportar todos». Los diseños de careta y
  protector llevan `schemaVersion` 2, para que la versión publicada antes, que sólo sabe de guantes, no los pise.
- **El guante no cambió.** Se comparó punto por punto con la versión anterior: vistas, logos, miniatura y ficha.
- **Un logo llega hasta donde hay piel, por los cuatro lados.** Al arrastrarlo a la orilla, el producto gira con él. Al
  traerlo se busca un lugar de frente donde no lo crucen correas, ribetes ni agujetas, y que no quede mitad en una pieza
  y mitad en la de abajo. Si de ese lado no hay piel, como atrás del protector, la app lo dice. En las orillas se recorre
  hasta quedar completo sobre la piel, y en una tira angosta sólo entra si cabe. Junto a las agujetas manda quien diseña, como en el guante.
- **El encuadre se comprueba con el modelo:** si el de `molde.json` queda corto, se usa el que hace falta para que nada
  se corte al girar.
- **En la ficha las medidas son un porcentaje del alto del producto,** como en el guante, porque todavía no hay medidas
  reales. Derecha e izquierda son las de quien lo usa, y la ficha lo dice. Las vistas van en las columnas en que salen
  más grandes.
- **La primera carga no trae el 3D de los otros.** Se guardan con calma cuando ya se ve el primero, para usarlos sin
  internet; con ahorro de datos, sólo al abrirlos. La versión va en el nombre de la carpeta (`3d-<huella>/`), así que una
  app vieja nunca mezcla su `molde.json` con modelos nuevos. Si ya no encuentra los suyos, ofrece «Actualizar».
- **Lo que sólo vale para una pieza suelta** (`visor.unico`, o `par` en la ficha). El guante no pasa por nada de esto:
  - A los costados hay un piso de luz, para que el blanco no se vea gris de un lado. En la tela negra el brillo baja con
    el color: se lee negra y conserva el tejido.
  - Un logo nuevo no cae en tiras angostas ni donde va un grabado de la marca, salvo que quien diseña lo arrastre ahí.
    «Traer aquí» parte del último tamaño elegido, así que no se encoge cada vez; al recargar la página eso se olvida.
  - Si el dedo falla por 5 px o menos a un ribete, una correa o una agujeta, y tocó un panel grande, se elige la parte
    delgada. Entre dos partes medianas se le cree al dedo.
  - La guía no señala un panel que se ve de canto: señala otro pendiente o dice que está del otro lado.
  - En la ficha, el punto de cada línea se queda fuera del logo, las puntas se apartan entre sí y lo que apenas asoma en
    una vista se numera sólo en la otra.
  - Los nombres largos van en dos renglones, porque el final dice de qué lado es la parte.
- **La careta y el protector llevan su propia luz de estudio,** medida contra las fotos: con la del guante el negro salía
  plano. El negro no se aclaró; lo que cambia son los reflejos.
- **Los ribetes brillan, las cintas de las orejas casi no.** Con el mismo brillo la cinta parecía ampollada y su cara de
  adentro se veía rosa.
- **El rojo es el del catálogo** (`#C8102E`), aunque el de las fotos se ve más vivo. Falta que Iván diga cuál es.
- **El resorte del protector va cosido sobre el ribete de atrás,** como en la foto de la espalda. De lado asoma de él una
  línea negra delgada que la foto no enseña.
- **La silueta de los costados del protector pasa apenas** (0.951 con mínimo de 0.95): si se mueven las correas o el corte
  de la pierna, hay que volver a correr `verificar.py`.
- **Con menos de 360 px de ancho,** «Guíame» queda sólo con su ícono, para que quepa el nombre del diseño. Vale para los tres.
- **Sin WebGL sólo se diseña el guante.** La careta y el protector no tienen respaldo plano: se ven apagados, con la
  razón escrita, y sus diseños guardados no se pierden.
