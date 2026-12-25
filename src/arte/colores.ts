import type { Dibujo } from '../engine3d/tipos';
import type { Color } from './fondo';
import { abrir, cercania } from './mapas';

export const luz = (c: ArrayLike<number>) => (c[0]! * 0.299 + c[1]! * 0.587 + c[2]! * 0.114) / 255;

export const lejania = (a: ArrayLike<number>, b: ArrayLike<number>) => {
  // Distancia RGB con pesos parecidos a los del ojo.
  const r = a[0]! - b[0]!, g = a[1]! - b[1]!, z = a[2]! - b[2]!;
  return Math.sqrt(2 * r * r + 4 * g * g + 3 * z * z);
};

/** Dos colores más parecidos que esto llevan el mismo hilo. */
const MISMO = 70;

/** Los pocos colores con los que se puede decir la imagen, del que más ocupa al que menos. */
export function paleta(d: Dibujo, maximo = 8): Color[] {
  // Histograma con 5 bits por canal; cada cubo guarda su color medio.
  const cubos = new Map<number, [number, number, number, number]>();
  let total = 0;
  for (let p = 0; p < d.datos.length; p += 4) {
    if (d.datos[p + 3]! < 128) continue; // lo mismo que se va a coser
    const r = d.datos[p]!, g = d.datos[p + 1]!, b = d.datos[p + 2]!, k = ((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3);
    const c = cubos.get(k);
    if (c) {
      c[0] += r;
      c[1] += g;
      c[2] += b;
      c[3]++;
    } else cubos.set(k, [r, g, b, 1]);
    total++;
  }
  if (!total) return [];
  const puntos = [...cubos.values()].map(([r, g, b, n]) => ({ c: [r / n, g / n, b / n] as Color, n }));
  puntos.sort((a, b) => b.n - a.n);
  const centros: Color[] = [puntos[0]!.c];
  while (centros.length < maximo) {
    // El siguiente es el que más área tiene lejos de los que ya están.
    let mejor: Color | null = null, nota = total * 0.004 * MISMO;
    for (const { c, n } of puntos) {
      const lejos = Math.min(...centros.map((k) => lejania(c, k)));
      if (lejos > MISMO && n * lejos > nota) {
        nota = n * lejos;
        mejor = c;
      }
    }
    if (!mejor) break;
    centros.push(mejor);
  }
  const peso = new Float64Array(centros.length);
  for (let v = 0; v < 5; v++) {
    const suma = centros.map(() => [0, 0, 0, 0]);
    for (const { c, n } of puntos) {
      const s = suma[masCercano(c, centros)]!;
      s[0]! += c[0] * n;
      s[1]! += c[1] * n;
      s[2]! += c[2] * n;
      s[3]! += n;
    }
    suma.forEach((s, i) => {
      peso[i] = s[3]!;
      if (s[3]) centros[i] = [s[0]! / s[3]!, s[1]! / s[3]!, s[2]! / s[3]!];
    });
  }
  return centros
    .map((_, i) => ({ c: limpio(puntos.filter((q) => masCercano(q.c, centros) === i)), n: peso[i]! }))
    .filter((x) => x.n >= total * 0.004)
    .sort((a, b) => b.n - a.n)
    .map((x) => x.c);
}

/** El color de un grupo: el de su parte más poblada. El promedio de todo lo ensucian las orillas mezcladas, sobre todo en los detalles chicos. */
function limpio(grupo: { c: Color; n: number }[]): Color {
  let mejor: Color = [0, 0, 0], nota = 0;
  const varios = grupo.slice(0, 80); // los que más se repiten
  for (const a of varios) {
    const s = [0, 0, 0, 0];
    for (const { c, n } of varios) if (lejania(a.c, c) < MISMO / 2) [c[0], c[1], c[2], 1].forEach((v, i) => (s[i]! += v * n));
    if (s[3]! > nota) {
      nota = s[3]!;
      mejor = [s[0]! / nota, s[1]! / nota, s[2]! / nota];
    }
  }
  return mejor;
}

/** Lugar en la lista del color más parecido. */
export function masCercano(c: ArrayLike<number>, centros: Color[]): number {
  let mejor = 0, d = Infinity;
  for (let i = 0; i < centros.length; i++) {
    const l = lejania(c, centros[i]!);
    if (l < d) {
      d = l;
      mejor = i;
    }
  }
  return mejor;
}

/**
 * Qué color de la paleta le toca a cada píxel de `forma` (255 = afuera). Entre dos colores siempre hay píxeles
 * mezclados que se parecen a un tercero: las tiras más angostas que `fino` px se reparten entre sus vecinos.
 */
export function repartir(d: Dibujo, forma: Uint8Array, colores: Color[], fino = 1.2): Uint8Array {
  const { ancho: w, alto: h } = d, n = w * h, e = new Uint8Array(n).fill(255);
  const memoria = new Map<number, number>();
  for (let i = 0; i < n; i++) {
    if (!forma[i]) continue;
    const p = i * 4, k = (d.datos[p]! << 16) | (d.datos[p + 1]! << 8) | d.datos[p + 2]!;
    let m = memoria.get(k);
    if (m === undefined) memoria.set(k, (m = masCercano([d.datos[p]!, d.datos[p + 1]!, d.datos[p + 2]!], colores)));
    e[i] = m;
  }
  if (colores.length < 2) return e;
  const firme = new Uint8Array(n);
  colores.forEach((_, c) => {
    const m = new Uint8Array(n);
    for (let i = 0; i < n; i++) m[i] = e[i] === c ? 1 : 0;
    const a = abrir(m, w, h, fino);
    for (let i = 0; i < n; i++) if (a[i]) firme[i] = 1;
  });
  if (!firme.some((v) => v)) return e;
  const { i: cerca } = cercania(firme, w, h), s = e.slice();
  for (let i = 0; i < n; i++) if (forma[i] && !firme[i]) s[i] = e[cerca[i]!]!;
  return s;
}
