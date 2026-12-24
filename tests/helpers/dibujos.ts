import type { Dibujo } from '../../src/engine3d/tipos';

export type RGBA = [number, number, number, number];

/** Imagen hecha punto por punto. */
export function pinta(ancho: number, alto: number, f: (x: number, y: number) => RGBA): Dibujo {
  const datos = new Uint8Array(ancho * alto * 4);
  for (let y = 0; y < alto; y++) for (let x = 0; x < ancho; x++) datos.set(f(x, y), (y * ancho + x) * 4);
  return { ancho, alto, datos };
}

export const pixel = ({ ancho, datos }: Dibujo, x: number, y: number) => [...datos.subarray((y * ancho + x) * 4, (y * ancho + x) * 4 + 4)] as RGBA;
