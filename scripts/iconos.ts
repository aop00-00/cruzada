/**
 * Genera los íconos de la PWA a partir de referencia/logos/logo-ovalo.png
 * (óvalo blanco sobre negro). Uso: npm run iconos
 */
import { createCanvas, loadImage } from '@napi-rs/canvas';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SALIDA = join(ROOT, 'public/icons');
const FONDO = '#0b0b0c';

async function main() {
  const logo = await loadImage(readFileSync(join(ROOT, 'referencia/logos/logo-ovalo.png')));
  const c = createCanvas(logo.width, logo.height);
  const ctx = c.getContext('2d');
  ctx.drawImage(logo, 0, 0);
  const d = ctx.getImageData(0, 0, logo.width, logo.height).data;
  // Caja de los píxeles claros (el óvalo).
  let x0 = Infinity, y0 = Infinity, x1 = -1, y1 = -1;
  for (let y = 0; y < logo.height; y++) for (let x = 0; x < logo.width; x++) {
    if (d[(y * logo.width + x) * 4]! > 128) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  }
  const w = x1 - x0 + 1, h = y1 - y0 + 1;
  mkdirSync(SALIDA, { recursive: true });
  const icono = (lado: number, ocupa: number, archivo: string) => {
    const out = createCanvas(lado, lado);
    const o = out.getContext('2d');
    o.fillStyle = FONDO;
    o.fillRect(0, 0, lado, lado);
    const esc = (lado * ocupa) / w;
    o.imageSmoothingQuality = 'high';
    o.drawImage(logo, x0, y0, w, h, (lado - w * esc) / 2, (lado - h * esc) / 2, w * esc, h * esc);
    writeFileSync(join(SALIDA, archivo), out.toBuffer('image/png'));
  };
  icono(192, 0.86, 'icon-192.png');
  icono(512, 0.86, 'icon-512.png');
  icono(512, 0.66, 'maskable-512.png'); // dentro de la zona segura
  icono(180, 0.8, 'apple-touch-icon.png');
  icono(64, 0.92, 'favicon.png');
  console.log('Íconos generados en', SALIDA);
}
main().catch((e) => { console.error(e); process.exit(1); });
