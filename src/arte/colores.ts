import type { Dibujo } from '../engine3d/tipos';
import type { Color } from './fondo';
import { abrirColores, cercania, componentes } from './mapas';

export const luz = (c: ArrayLike<number>) => (c[0]! * 0.299 + c[1]! * 0.587 + c[2]! * 0.114) / 255;

/** Cuánto cuenta cada canal para el ojo, más o menos. */
const PESO = [2, 4, 3];

/** Qué tan distintos se ven dos colores. */
export const lejania = (a: ArrayLike<number>, b: ArrayLike<number>) => {
  const r = a[0]! - b[0]!, g = a[1]! - b[1]!, z = a[2]! - b[2]!;
  return Math.sqrt(PESO[0]! * r * r + PESO[1]! * g * g + PESO[2]! * z * z);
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
    .filter((x) => x.n >= total * 0.001)
    .sort((a, b) => b.n - a.n)
    .map((x) => x.c);
}

/**
 * El color de un grupo: el de su parte más poblada. El promedio de todo lo ensucian las orillas mezcladas, sobre todo en los
 * detalles chicos. Por lo mismo cuenta más un color que se repite mucho que muchos que se repiten poco.
 */
function limpio(grupo: { c: Color; n: number }[]): Color {
  let mejor: Color = [0, 0, 0], nota = 0;
  const varios = grupo.slice(0, 80); // los que más se repiten
  for (const a of varios) {
    const s = [0, 0, 0, 0];
    let peso = 0;
    for (const { c, n } of varios) {
      if (lejania(a.c, c) > MISMO / 2) continue;
      [c[0], c[1], c[2], 1].forEach((v, i) => (s[i]! += v * n));
      peso += n * n;
    }
    if (peso > nota) {
      nota = peso;
      mejor = [s[0]! / s[3]!, s[1]! / s[3]!, s[2]! / s[3]!];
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
 * mezclados que se parecen a un tercero: las tiras más angostas que 2·`fino` px se reparten entre sus vecinos,
 * salvo las líneas que sí son de ese color. `pixel`: cuánto mide aquí un píxel de la imagen original, si se agrandó.
 */
export function repartir(d: Dibujo, forma: Uint8Array, colores: Color[], fino = 1.2, pixel = 1): Uint8Array {
  const { ancho: w, alto: h, datos } = d, n = w * h, e = new Uint8Array(n).fill(255), r = Math.max(fino, 0.75 * pixel);
  /** `f` del color de cada píxel; los colores repetidos se calculan una vez. */
  const segun = <T,>(f: (c: Color) => T) => {
    const memoria = new Map<number, T>();
    return (i: number): T => {
      const c: Color = [datos[i * 4]!, datos[i * 4 + 1]!, datos[i * 4 + 2]!], k = (c[0] << 16) | (c[1] << 8) | c[2];
      if (!memoria.has(k)) memoria.set(k, f(c));
      return memoria.get(k)!;
    };
  };
  const parecido = segun((c) => masCercano(c, colores));
  for (let i = 0; i < n; i++) if (forma[i]) e[i] = parecido(i);
  if (colores.length < 2) return e;

  // Una línea delgada casi no tiene píxeles de su color completo: se busca con los colores que no salen de mezclar otros dos.
  const puro = colores.map((c) => !esMezcla(c, c, colores)), puros = colores.filter((_, c) => puro[c]);
  const firme = abrirColores(e, w, h, (c) => (puro[c] ? r : 1.8 * r));
  if (puros.length) {
    const suPuro = segun((c) => colores.indexOf(puros[masCercano(c, puros)]!)), mezcla = segun((c) => esMezcla(c, puros[masCercano(c, puros)]!, puros));
    const linea = new Uint8Array(n);
    for (let i = 0; i < n; i++) {
      if (e[i] === 255) continue;
      if (!firme[i]) e[i] = suPuro(i);
      if (puro[e[i]!] && (firme[i] || !mezcla(i))) linea[i] = e[i]! + 1;
    }
    const { etiqueta, area, caja } = componentes(linea, w, h, true), orilla = area.map(() => 0);
    for (let i = 0; i < n; i++) if (etiqueta[i] && (e[i - 1] === 255 || e[i + 1] === 255 || e[i - w] === 255 || e[i + w] === 255)) orilla[etiqueta[i]!]!++;
    // Una mota suelta es ruido, y un filo de un píxel alrededor del dibujo es lo que le quedó del fondo que tenía.
    const es = area.map((a, k) => k > 0 && Math.max(caja[k]![2] - caja[k]![0], caja[k]![3] - caja[k]![1]) > 10 * r && a > 1.5 * pixel * orilla[k]!);
    for (let i = 0; i < n; i++) if (es[etiqueta[i]!]) firme[i] = 1;
  }
  if (!firme.some((v) => v)) return e;
  const { i: cerca } = cercania(firme, w, h), s = e.slice();
  for (let i = 0; i < n; i++) if (forma[i] && !firme[i]) s[i] = e[cerca[i]!]!;
  return s;
}

/** ¿El color `p`, que se parece a `c`, puede ser más bien la mezcla de otros dos de la lista? */
function esMezcla(p: Color, c: Color, lista: Color[]): boolean {
  const lejos = lejania(p, c) + MISMO / 2, otros = lista.filter((x) => x !== c);
  return otros.some((x, j) => otros.slice(j + 1).some((y) => {
    let k = 0, l = 0;
    for (let i = 0; i < 3; i++) {
      const v = PESO[i]! * (y[i]! - x[i]!);
      k += v * (p[i]! - x[i]!);
      l += v * (y[i]! - x[i]!);
    }
    k = Math.max(0, Math.min(1, k / l));
    return lejania(p, [x[0] + k * (y[0] - x[0]), x[1] + k * (y[1] - x[1]), x[2] + k * (y[2] - x[2])]) < lejos;
  }));
}
