/**
 * Genera los íconos de la PWA a partir del óvalo oficial (variante A del manual),
 * blanco sobre el negro de marca. Uso: npm run iconos
 */
import { createCanvas, loadImage } from '@napi-rs/canvas';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SALIDA = join(ROOT, 'public/icons');
const FONDO = '#000002';

async function main() {
  const svg = readFileSync(join(ROOT, 'src/marca/ovalo.svg'), 'utf8');
  const [, w, h] = svg.match(/viewBox="[\d.]+ [\d.]+ ([\d.]+) ([\d.]+)"/)!.map(Number) as [number, number, number];
  mkdirSync(SALIDA, { recursive: true });
  const icono = async (lado: number, ocupa: number, archivo: string) => {
    const ancho = lado * ocupa, alto = (ancho * h) / w;
    // El dibujo se rasteriza al doble y se reduce, para que las letras queden limpias en chico.
    const logo = await loadImage(Buffer.from(svg.replace('currentColor', '#fff').replace('<svg ', `<svg width="${ancho * 2}" height="${alto * 2}" `)));
    const out = createCanvas(lado, lado);
    const o = out.getContext('2d');
    o.fillStyle = FONDO;
    o.fillRect(0, 0, lado, lado);
    o.imageSmoothingQuality = 'high';
    o.drawImage(logo, (lado - ancho) / 2, (lado - alto) / 2, ancho, alto);
    writeFileSync(join(SALIDA, archivo), out.toBuffer('image/png'));
  };
  await icono(192, 0.86, 'icon-192.png');
  await icono(512, 0.86, 'icon-512.png');
  await icono(512, 0.66, 'maskable-512.png'); // dentro de la zona segura
  await icono(180, 0.8, 'apple-touch-icon.png');
  await icono(64, 0.96, 'favicon.png');
  console.log('Íconos generados en', SALIDA);
}
main().catch((e) => { console.error(e); process.exit(1); });
