import type { Dibujo } from '../engine3d/tipos';
import { ajustar, cercania } from './mapas';

/** Recorte de un rectángulo. Fuera de la imagen queda transparente. */
export function recortar(d: Dibujo, x0: number, y0: number, ancho: number, alto: number): Dibujo {
  const datos = new Uint8Array(ancho * alto * 4);
  const xa = Math.max(0, x0), xb = Math.min(d.ancho, x0 + ancho);
  if (xb > xa)
    for (let y = Math.max(0, y0); y < Math.min(d.alto, y0 + alto); y++)
      datos.set(d.datos.subarray((y * d.ancho + xa) * 4, (y * d.ancho + xb) * 4), ((y - y0) * ancho + xa - x0) * 4);
  return { ancho, alto, datos };
}

/** Rectángulo x, y, ancho, alto. */
export type Caja = [number, number, number, number];

/** Alfa (0-255) hasta el que un píxel cuenta como vacío. */
export const VISIBLE = 12;

/** Lo que ocupa lo que se ve; null si está vacía. `esFondo`: qué píxeles tampoco cuentan. */
export function cajaVisible(d: Dibujo, esFondo?: (p: number) => boolean): Caja | null {
  let x0 = d.ancho, y0 = d.alto, x1 = -1, y1 = -1;
  for (let y = 0, p = 3; y < d.alto; y++)
    for (let x = 0; x < d.ancho; x++, p += 4) {
      if (d.datos[p]! <= VISIBLE || esFondo?.(p - 3)) continue;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
    }
  return x1 < 0 ? null : [x0, y0, x1 - x0 + 1, y1 - y0 + 1];
}

/** Planos de color con el alfa ya multiplicado, para poder promediar píxeles sin ensuciar las orillas. */
export function planos(d: Dibujo): [Float32Array, Float32Array, Float32Array, Float32Array] {
  const n = d.ancho * d.alto, r = new Float32Array(n), g = new Float32Array(n), b = new Float32Array(n), a = new Float32Array(n);
  for (let i = 0, p = 0; i < n; i++, p += 4) {
    const k = d.datos[p + 3]! / 255;
    a[i] = k;
    r[i] = d.datos[p]! * k;
    g[i] = d.datos[p + 1]! * k;
    b[i] = d.datos[p + 2]! * k;
  }
  return [r, g, b, a];
}

export function redimensionar(d: Dibujo, ancho: number, alto: number): Dibujo {
  if (ancho === d.ancho && alto === d.alto) return d;
  const [r, g, b, a] = planos(d).map((q) => ajustar(q, d.ancho, d.alto, ancho, alto)) as ReturnType<typeof planos>;
  const datos = new Uint8Array(ancho * alto * 4);
  for (let i = 0, p = 0; i < a.length; i++, p += 4) {
    const k = a[i]!;
    datos[p + 3] = Math.round(k * 255);
    if (k <= 0) continue;
    datos[p] = Math.round(Math.min(255, r[i]! / k));
    datos[p + 1] = Math.round(Math.min(255, g[i]! / k));
    datos[p + 2] = Math.round(Math.min(255, b[i]! / k));
  }
  return { ancho, alto, datos };
}

/**
 * Pinta lo transparente con el color visible más cercano, sin cambiar su transparencia.
 * Si no, al reducir la textura las orillas se mezclarían con negro.
 */
export function extender(d: Dibujo): Dibujo {
  const n = d.ancho * d.alto, firme = new Uint8Array(n);
  for (let i = 0; i < n; i++) firme[i] = d.datos[i * 4 + 3]! > VISIBLE ? 1 : 0;
  const { i: cerca } = cercania(firme, d.ancho, d.alto), datos = Uint8Array.from(d.datos);
  for (let i = 0; i < n; i++) {
    const c = cerca[i]!;
    if (firme[i] || c < 0) continue;
    datos[i * 4] = d.datos[c * 4]!;
    datos[i * 4 + 1] = d.datos[c * 4 + 1]!;
    datos[i * 4 + 2] = d.datos[c * 4 + 2]!;
  }
  return { ancho: d.ancho, alto: d.alto, datos };
}
