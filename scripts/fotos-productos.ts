/**
 * Fotografía cada producto como viene de fábrica, con el mismo motor de la app, para elegirlo al empezar un diseño: `public/productos/{id}.webp`.
 * Hay que repetirla si cambia un modelo. Uso: con la app servida (`npm run preview`), npm run fotos -- http://localhost:4173 [carpeta]
 * Necesita Playwright con Chromium, instalado aparte (no es dependencia de la app).
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const [url = 'http://localhost:4173', carpeta = 'public/productos'] = process.argv.slice(2);
const SALIDA = resolve(dirname(fileURLToPath(import.meta.url)), '..', carpeta);
/** Alto de la foto: se ve de 80 px, en pantallas de hasta 3×. */
const ALTO = 264;
const { chromium } = createRequire(import.meta.url)('playwright');

const navegador = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
mkdirSync(SALIDA, { recursive: true });
const { moldes } = (await (await fetch(`${url}/moldes/index.json`)).json()) as { moldes: { id: string }[] };
for (const { id } of moldes) {
  const contexto = await navegador.newContext({ viewport: { width: 700, height: 900 }, reducedMotion: 'reduce', serviceWorkers: 'block' }), p = await contexto.newPage();
  await p.goto(`${url}/?debug`);
  const boton = p.locator(`[data-producto="${id}"]`);
  await p.locator('[data-producto]').first().waitFor();
  if (await boton.count()) {
    await boton.click();
    await p.waitForFunction('window.visor?.zonasActuales && window.visor.logosActuales', null, { timeout: 120_000 });
    await p.waitForTimeout(1500);
    const foto: string = await p.evaluate(`(async () => {
      const v = window.visor, vistas = v.modelo.vistas, vista = vistas.find((x) => x.guante === 'par') ?? vistas.find((x) => x.id === 'tres-cuartos') ?? vistas[0];
      const { lienzo: c } = await v.retratar(v.zonasActuales, v.logosActuales, { vista, alto: 1200, suelto: true });
      const { data } = c.getContext('2d').getImageData(0, 0, c.width, c.height);
      let x0 = c.width, y0 = c.height, x1 = 0, y1 = 0;
      for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) if (data[(y * c.width + x) * 4 + 3] > 8) { x0 = Math.min(x0, x); x1 = Math.max(x1, x + 1); y0 = Math.min(y0, y); y1 = Math.max(y1, y + 1); }
      const s = document.createElement('canvas'), k = ${ALTO} / (y1 - y0);
      s.width = Math.round((x1 - x0) * k); s.height = ${ALTO};
      const g = s.getContext('2d'); g.imageSmoothingQuality = 'high';
      g.drawImage(c, x0, y0, x1 - x0, y1 - y0, 0, 0, s.width, s.height);
      return s.toDataURL('image/webp', 0.9);
    })()`);
    const bytes = Buffer.from(foto.split(',')[1]!, 'base64');
    writeFileSync(join(SALIDA, `${id}.webp`), bytes);
    console.log(`${id}: ${(bytes.length / 1024).toFixed(1)} kB`);
  } else console.log(`${id}: todavía no está`);
  await contexto.close();
}
await navegador.close();
