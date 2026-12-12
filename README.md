# Configurador de guantes Cruzada

App web instalable (PWA) para diseñar el guante Cruzada zona por zona desde el
celular y mandar al proveedor una ficha exacta del diseño. Sitio 100 %
estático: sin backend ni servicios de pago.

## Uso

```bash
npm install
npm run dev          # servidor de desarrollo (también en la red local)
npm test             # pruebas del motor y del modelo
npm run build        # compila a dist/
npm run preview      # sirve dist/ (con service worker)
```

Agrega `?debug` a la URL para ver cuánto tarda cada composición.

### Scripts

- `npm run molde:provisional`: regenera `public/moldes/agujeta/` a partir de
  `referencia/mapa-zonas.webp`.
- `npm run iconos`: regenera los íconos de la app desde `referencia/logos/logo-ovalo.png`.

## Estructura

```
src/engine/    motor de composición (sin React): máscaras, hit test, composición
src/model/     tipos, esquemas zod, diseños y migraciones
src/store/     Zustand (diseño con historial; estado de la interfaz)
src/ui/        pantallas y componentes
src/pwa/       registro del service worker
public/moldes/ un molde = una carpeta con molde.json y sus capas por vista
public/catalogo/ colores y materiales del proveedor
scripts/       herramientas de taller (molde provisional, íconos)
referencia/    imágenes originales de Iván (no se publican)
```

## Agregar un molde

1. Crea `public/moldes/<id>/molde.json` (mismo formato que `agujeta`).
2. Por cada vista: `<vista>/{base,shading,highlights,zones,fixed}.png` a 2048 px,
   las mismas en `<vista>/1024/` y `<vista>/logo-areas.json`.
3. Agrégalo a `public/moldes/index.json`.

No hay que tocar código.

## Despliegue (Cloudflare Pages)

- Comando de compilación: `npm run build`
- Carpeta de salida: `dist`
- Variable `NODE_VERSION`: `22`

Las decisiones de diseño están en [DECISIONES.md](DECISIONES.md).
