import type { Dibujo } from '../engine3d/tipos';
import { cercania, componentes } from './mapas';

export type Color = [number, number, number];

/** Diferencia de color (0-255 en el canal que más cambia) que todavía cuenta como fondo. Un JPG nunca trae el blanco parejo. */
const TOLERANCIA = 26;
/** Ancho en píxeles de la orilla donde el dibujo y el fondo vienen mezclados. */
const ORILLA = 3;

const distinto = (d: ArrayLike<number>, p: number, c: Color) => Math.max(Math.abs(d[p]! - c[0]), Math.abs(d[p + 1]! - c[1]), Math.abs(d[p + 2]! - c[2]));

/** Color liso que rodea al dibujo. Null si la imagen ya viene recortada o el contorno no es parejo. */
export function fondoLiso({ ancho: w, alto: h, datos }: Dibujo): Color | null {
  if (w < 8 || h < 8) return null;
  const orilla: number[] = [];
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      if (y >= 2 && y < h - 2 && x === 2) x = w - 2; // sólo un marco de dos píxeles
      orilla.push((y * w + x) * 4);
    }
  if (orilla.filter((p) => datos[p + 3]! < 245).length > orilla.length * 0.02) return null;
  const mediana = (c: number) => orilla.map((p) => datos[p + c]!).sort((a, b) => a - b)[orilla.length >> 1]!;
  const color: Color = [mediana(0), mediana(1), mediana(2)];
  return orilla.filter((p) => distinto(datos, p, color) <= TOLERANCIA).length >= orilla.length * 0.92 ? color : null;
}

/**
 * Vuelve transparente el fondo liso. `huecos`: también lo que quedó encerrado (el blanco dentro de una «O»).
 * En la orilla, donde el dibujo viene mezclado con el fondo, separa uno del otro para que no quede un filo claro.
 */
export function quitarFondo(d: Dibujo, color: Color, huecos: boolean): Dibujo {
  const { ancho: w, alto: h, datos } = d, n = w * h;
  const igual = new Uint8Array(n);
  for (let i = 0; i < n; i++) igual[i] = datos[i * 4 + 3]! < 12 || distinto(datos, i * 4, color) <= TOLERANCIA ? 1 : 0;
  const fondo = new Uint8Array(n);
  const { etiqueta, area, caja } = componentes(igual, w, h);
  const minimo = Math.max(6, n * 0.00002); // un hueco de unos cuantos píxeles es ruido del JPG
  for (let i = 0; i < n; i++) {
    const e = etiqueta[i]!;
    if (!e) continue;
    const [x0, y0, x1, y1] = caja[e]!;
    if (x0 === 0 || y0 === 0 || x1 === w - 1 || y1 === h - 1 || (huecos && area[e]! >= minimo)) fondo[i] = 1;
  }
  borrarManchas(d, fondo, color);

  const { d: lejos } = cercania(fondo, w, h), s = Uint8Array.from(datos);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = y * w + x, p = i * 4;
      if (fondo[i]) {
        s[p + 3] = 0;
        continue;
      }
      if (lejos[i]! > ORILLA) continue;
      // El color limpio del dibujo es el del vecino que está más metido en él.
      let q = i, hondo = lejos[i]!, contraste = distinto(datos, p, color);
      for (let oy = -2; oy <= 2; oy++)
        for (let ox = -2; ox <= 2; ox++) {
          const X = x + ox, Y = y + oy;
          if (X < 0 || Y < 0 || X >= w || Y >= h) continue;
          const j = Y * w + X;
          if (fondo[j]) continue;
          const c = distinto(datos, j * 4, color);
          if (lejos[j]! > hondo + 0.01 || (lejos[j]! > hondo - 0.01 && c > contraste)) {
            q = j;
            hondo = lejos[j]!;
            contraste = c;
          }
        }
      let arriba = 0, abajo = 0;
      for (let c = 0; c < 3; c++) {
        const f = datos[q * 4 + c]! - color[c]!;
        arriba += (datos[p + c]! - color[c]!) * f;
        abajo += f * f;
      }
      const a = abajo > 0 ? Math.max(0, Math.min(1, arriba / abajo)) : 1;
      if (a > 0.92) continue;
      s[p] = datos[q * 4]!;
      s[p + 1] = datos[q * 4 + 1]!;
      s[p + 2] = datos[q * 4 + 2]!;
      s[p + 3] = Math.round(a * datos[p + 3]!);
    }
  return { ancho: w, alto: h, datos: s };
}

/** Motas sueltas, chicas y casi del color del fondo: ruido de compresión alrededor del dibujo. */
function borrarManchas(d: Dibujo, fondo: Uint8Array, color: Color) {
  const { ancho: w, alto: h, datos } = d, n = w * h, dibujo = new Uint8Array(n);
  for (let i = 0; i < n; i++) dibujo[i] = fondo[i] ? 0 : 1;
  const { etiqueta, area } = componentes(dibujo, w, h, true);
  const contraste = new Uint8Array(area.length), chica = Math.max(4, n * 0.00003);
  for (let i = 0; i < n; i++) {
    const e = etiqueta[i]!;
    if (e && area[e]! <= chica) contraste[e] = Math.max(contraste[e]!, distinto(datos, i * 4, color));
  }
  for (let i = 0; i < n; i++) {
    const e = etiqueta[i]!;
    if (e && area[e]! <= chica && contraste[e]! < 80) fondo[i] = 1;
  }
}
