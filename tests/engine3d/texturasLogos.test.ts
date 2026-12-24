import { createCanvas, loadImage } from '@napi-rs/canvas';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { MoldeSchema } from '../../src/model/molde';
import { RAIZ } from '../helpers/plataformaNode';

const carpeta = join(RAIZ, 'public/moldes/agujeta');
const modelo = MoldeSchema.parse(JSON.parse(readFileSync(join(carpeta, 'molde.json'), 'utf8'))).modelo3d!;

/** Unidades del modelo que abarca el relieve a cada lado del borde (modelado/texturas.py). */
const ALCANCE = 0.25;

interface Pixeles { ancho: number; alto: number; datos: Uint8ClampedArray }
async function leer(ruta: string): Promise<Pixeles> {
  const img = await loadImage(readFileSync(join(carpeta, ruta)));
  const ctx = createCanvas(img.width, img.height).getContext('2d');
  ctx.drawImage(img, 0, 0);
  return { ancho: img.width, alto: img.height, datos: ctx.getImageData(0, 0, img.width, img.height).data as unknown as Uint8ClampedArray };
}
/** Canal c (0-3) en la posición relativa u, v (v hacia abajo), de 0 a 1. */
const canal = (p: Pixeles, u: number, v: number, c: number) =>
  p.datos[(Math.min(p.alto - 1, Math.floor(v * p.alto)) * p.ancho + Math.min(p.ancho - 1, Math.floor(u * p.ancho))) * 4 + c]! / 255;

/** Puntos de muestra repartidos en toda la imagen. */
const N = 160;
const rejilla = Array.from({ length: N * N }, (_, i) => [((i % N) + 0.5) / N, (Math.floor(i / N) + 0.5) / N] as const);

describe.each(Object.entries(modelo.logos))('texturas del logo %s', async (_id, logo) => {
  const [capas, relieve, puntadas] = await Promise.all([Promise.all(logo.capas.map((c) => leer(c.textura))), leer(logo.relieve), leer(logo.puntadas)]);
  /** Opacidad del logo completo: la capa más opaca. */
  const alfa = (u: number, v: number) => Math.max(...capas.map((c) => canal(c, u, v, 3)));

  it('todas comparten el encuadre de su medida', () => {
    const esperado = logo.medida[0] / logo.medida[1];
    for (const t of [...capas, relieve, puntadas]) expect(Math.abs(t.ancho / t.alto / esperado - 1)).toBeLessThan(0.02);
  });
  it('el relieve marca el borde donde el logo se vuelve transparente', () => {
    let distintos = 0;
    let total = 0;
    for (const [u, v] of rejilla) {
      const a = alfa(u, v);
      if (a > 0.1 && a < 0.9) continue; // justo en el borde no se compara
      total++;
      if (canal(relieve, u, v, 0) > 0.5 !== a > 0.5) distintos++;
    }
    expect(distintos / total).toBeLessThan(0.01);
  });
  it('la distancia del relieve es continua: nunca cambia más rápido que la medida real', () => {
    const paso = logo.medida[0] / relieve.ancho; // unidades por píxel
    const maximo = (paso / (2 * ALCANCE)) * 255 + 2; // más el redondeo a 8 bits
    let peor = 0;
    for (let y = 0; y < relieve.alto; y++)
      for (let x = 1; x < relieve.ancho; x++) {
        const i = (y * relieve.ancho + x) * 4;
        peor = Math.max(peor, Math.abs(relieve.datos[i]! - relieve.datos[i - 4]!));
      }
    expect(peor).toBeLessThanOrEqual(maximo);
  });
  it('las puntadas son planas fuera del logo y tienen hilos con volumen adentro', () => {
    let fuera = 0;
    let adentro = 0;
    let altura = 0;
    let inclinacion = 0;
    for (const [u, v] of rejilla) {
      const d = canal(relieve, u, v, 0);
      const [r, g, b] = [0, 1, 2].map((c) => canal(puntadas, u, v, c)) as [number, number, number];
      if (d < 0.47) fuera = Math.max(fuera, Math.abs(r - 0.5), Math.abs(g - 0.5), b);
      if (d > 0.53) {
        adentro++;
        altura += b;
        inclinacion += Math.hypot(r - 0.5, g - 0.5) * 2;
      }
    }
    expect(fuera).toBeLessThan(0.01);
    expect(adentro).toBeGreaterThan(500);
    expect(altura / adentro).toBeGreaterThan(0.6);
    expect(inclinacion / adentro).toBeGreaterThan(0.2);
  });
});
