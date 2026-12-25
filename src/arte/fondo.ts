import type { Dibujo } from '../engine3d/tipos';
import { cajaVisible } from './dibujo';
import { cercania, componentes } from './mapas';

export type Color = [number, number, number];

/** Diferencia de color (0-255 en el canal que más cambia) que todavía cuenta como fondo. Un JPG nunca trae el blanco parejo. */
const TOLERANCIA = 26;
/** Ancho en píxeles de la orilla donde el dibujo y el fondo vienen mezclados. */
const ORILLA = 3;

const distinto = (d: ArrayLike<number>, p: number, c: Color) => Math.max(Math.abs(d[p]! - c[0]), Math.abs(d[p + 1]! - c[1]), Math.abs(d[p + 2]! - c[2]));

export interface FondoLiso {
  color: Color;
  /** Rodea casi todo el dibujo: es un fondo. Si no, puede ser parte de una foto y lo decide quien diseña. */
  seguro: boolean;
}

/** Color liso alrededor del dibujo, aunque llegue a tocar las orillas. Null si la imagen ya viene recortada o el contorno no tiene uno. */
export function fondoLiso({ ancho: w, alto: h, datos }: Dibujo): FondoLiso | null {
  if (w < 8 || h < 8) return null;
  const orilla: number[] = [];
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      if (y >= 2 && y < h - 2 && x === 2) x = w - 2; // sólo un marco de dos píxeles
      orilla.push((y * w + x) * 4);
    }
  if (orilla.filter((p) => datos[p + 3]! < 245).length > orilla.length * 0.02) return null;
  const esquinas = [0, w - 1, (h - 1) * w, h * w - 1].map((i) => i * 4);
  /** El papel que rodea un dibujo toma la forma que éste le deja. Si las cuatro esquinas son rectángulos, es una bandera o una etiqueta: ese blanco es suyo. */
  const enCuadros = (color: Color) => {
    const m = new Uint8Array(w * h);
    for (let i = 0; i < m.length; i++) m[i] = distinto(datos, i * 4, color) <= TOLERANCIA ? 1 : 0;
    const { etiqueta, area, caja } = componentes(m, w, h);
    return esquinas.every((p) => {
      const e = etiqueta[p / 4]!, [x0, y0, x1, y1] = caja[e]!;
      return area[e]! >= 0.95 * (x1 - x0 + 1) * (y1 - y0 + 1);
    });
  };
  /** `pide`: cuántas esquinas tiene que ocupar, por lo menos, el color de ese grupo de píxeles. */
  const probar = (grupo: number[], pide: number): FondoLiso | null => {
    if (!grupo.length) return null;
    const mediana = (c: number) => grupo.map((p) => datos[p + c]!).sort((a, b) => a - b)[grupo.length >> 1]!;
    const color: Color = [mediana(0), mediana(1), mediana(2)], igual = (p: number) => distinto(datos, p, color) <= TOLERANCIA;
    const parte = orilla.filter(igual).length / orilla.length, cuantas = esquinas.filter(igual).length;
    if (cuantas < pide) return null;
    // Un escudo recortado al ras puede tapar casi todo el contorno, pero nunca las cuatro esquinas del papel.
    if (cuantas && parte >= 0.92) return { color, seguro: true };
    if (cuantas === 4 && (parte >= 0.75 || esClaro(color))) return { color, seguro: !enCuadros(color) };
    return cuantas === 4 || (parte >= 0.3 && esClaro(color)) ? { color, seguro: false } : null;
  };
  // El de en medio de todo el contorno: en la foto de una hoja la luz nunca es pareja, y así caben el lado claro y el oscuro.
  const hoja = probar(orilla, 1);
  if (hoja?.seguro) return hoja;
  // Si no, el que más se repite, contando juntos los que casi no se distinguen. Si no llega a ninguna esquina
  // es del dibujo (una insignia que llena su cuadro): se prueba el de las esquinas, y al final el blanco.
  const cubo = (p: number) => ((datos[p]! >> 4) << 8) | ((datos[p + 1]! >> 4) << 4) | (datos[p + 2]! >> 4), cuantos = new Map<number, number>();
  for (const p of orilla) cuantos.set(cubo(p), (cuantos.get(cubo(p)) ?? 0) + 1);
  const comun = [...cuantos].reduce((a, b) => (b[1] > a[1] ? b : a))[0];
  return probar(orilla.filter((p) => cubo(p) === comun), 1) ?? probar(esquinas, 4) ?? probar(orilla.filter((p) => esClaro(datos.subarray(p, p + 3))), 0);
}

/** Lo que ocupa el dibujo sin contar un fondo de ese color. */
export const cajaSinFondo = (d: Dibujo, color: Color) => cajaVisible(d, (p) => distinto(d.datos, p, color) <= TOLERANCIA);

/** Blanco, o casi. */
export const esClaro = (c: ArrayLike<number>) => Math.min(c[0]!, c[1]!, c[2]!) >= 224;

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
      // El color limpio del dibujo es el del vecino más metido en él que, mezclado con el fondo, da este píxel.
      // Si ninguno lo explica es que ya está limpio: un contorno fino de otro color.
      let q = i, hondo = lejos[i]!, contraste = distinto(datos, p, color), a = 1;
      for (let oy = -2; oy <= 2; oy++)
        for (let ox = -2; ox <= 2; ox++) {
          const X = x + ox, Y = y + oy;
          if (X < 0 || Y < 0 || X >= w || Y >= h) continue;
          const j = Y * w + X;
          if (fondo[j]) continue;
          const c = distinto(datos, j * 4, color);
          if (lejos[j]! < hondo - 0.01 || (lejos[j]! < hondo + 0.01 && c <= contraste)) continue;
          const parte = mezcla(datos, p, j * 4, color);
          if (parte === null) continue;
          q = j;
          hondo = lejos[j]!;
          contraste = c;
          a = parte;
        }
      if (a > 0.92) continue;
      s[p] = datos[q * 4]!;
      s[p + 1] = datos[q * 4 + 1]!;
      s[p + 2] = datos[q * 4 + 2]!;
      s[p + 3] = Math.round(a * datos[p + 3]!);
    }
  return { ancho: w, alto: h, datos: s };
}

/** Cuánto lleva el píxel `p` del color del píxel `q`, si es una mezcla de ése con el fondo. Null si no lo es. */
function mezcla(datos: Uint8Array, p: number, q: number, fondo: Color): number | null {
  let arriba = 0, abajo = 0;
  for (let c = 0; c < 3; c++) {
    const f = datos[q + c]! - fondo[c]!;
    arriba += (datos[p + c]! - fondo[c]!) * f;
    abajo += f * f;
  }
  const a = abajo > 0 ? Math.max(0, Math.min(1, arriba / abajo)) : 1;
  for (let c = 0; c < 3; c++) if (Math.abs(datos[p + c]! - fondo[c]! - a * (datos[q + c]! - fondo[c]!)) > 40) return null;
  return a;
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
