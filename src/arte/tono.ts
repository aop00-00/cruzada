import type { Dibujo } from '../engine3d/tipos';
import { lejania, masCercano, paleta, repartir } from './colores';
import { redimensionar } from './dibujo';
import type { Color } from './fondo';
import { cercania, desenfocar } from './mapas';

/** Cómo se pinta con una sola tinta una imagen de varios colores: cuáles la llevan. Los demás dejan ver la piel. */
export interface Tono {
  colores: Color[];
  tinta: boolean[];
}

/** Tope del lado mayor de la imagen que se pinta. */
const LADO = 800;
const AFUERA = 255;

const firmes = ({ datos }: Dibujo) => {
  const f = new Uint8Array(datos.length / 4);
  for (let i = 0; i < f.length; i++) f[i] = datos[i * 4 + 3]! >= 128 ? 1 : 0;
  return f;
};

/** ¿Es la mezcla de otros dos? Pasa en las orillas suavizadas. */
const esMezcla = (c: Color, otros: Color[]) => otros.some((a) => otros.some((b) => {
  const l = [b[0] - a[0], b[1] - a[1], b[2] - a[2]] as const, k = ((c[0] - a[0]) * l[0] + (c[1] - a[1]) * l[1] + (c[2] - a[2]) * l[2]) / (l[0] ** 2 + l[1] ** 2 + l[2] ** 2);
  return k > 0.05 && k < 0.95 && lejania(c, [a[0] + k * l[0], a[1] + k * l[1], a[2] + k * l[2]]) < 60;
}));

/** Los colores del dibujo, sin los que sólo están en la rayita donde dos se mezclan. */
function propios(d: Dibujo, forma: Uint8Array): Color[] {
  const todos = paleta(d), { ancho: w, alto: h, datos } = d, e = new Uint8Array(w * h).fill(AFUERA);
  if (todos.length < 3) return todos;
  for (let i = 0; i < e.length; i++) if (forma[i]) e[i] = masCercano(datos.subarray(i * 4, i * 4 + 3), todos);
  const area = new Float64Array(AFUERA + 1), hondo = new Float64Array(AFUERA + 1);
  for (let y = 1, i = w + 1; y < h - 1; y++, i += 2)
    for (let x = 1; x < w - 1; x++, i++) {
      const c = e[i]!;
      area[c]!++;
      if (e[i - 1] === c && e[i + 1] === c && e[i - w] === c && e[i + w] === c && e[i - w - 1] === c && e[i - w + 1] === c && e[i + w - 1] === c && e[i + w + 1] === c) hondo[c]!++;
    }
  return todos.filter((c, i) => hondo[i]! > area[i]! * 0.15 || !esMezcla(c, todos.filter((_, j) => area[j]! > area[i]!)));
}

/**
 * Elige los colores que llevan tinta para que el dibujo se siga leyendo: la llevan los que dan a la piel y, donde
 * dos se tocan, uno sí y el otro no. Sin esto un escudo saldría como una mancha. Null si es de un solo color.
 */
export function elegirTinta(d: Dibujo): Tono | null {
  const { ancho: w, alto: h, datos } = d, forma = firmes(d), colores = propios(d, forma), n = colores.length;
  if (n < 2) return null;
  const e = repartir(d, forma, colores), afuera = new Float64Array(n), entre = new Float64Array(n * n);
  const mirar = (p: number, q: number, paso: number, orilla: boolean) => {
    const a = e[p]!, b = orilla ? AFUERA : e[q]!;
    if (a === b) return;
    if (a === AFUERA) afuera[b]!++;
    else if (b === AFUERA) afuera[a]!++;
    else {
      // El cambio real de color, dos píxeles a cada lado: en un degradado es poco y ahí no conviene cortar.
      const P = (p - 2 * paso) * 4, Q = (q + 2 * paso) * 4, hay = datos[P + 3]! >= 128 && datos[Q + 3]! >= 128;
      const cambio = hay ? lejania(datos.subarray(P, P + 3), datos.subarray(Q, Q + 3)) : lejania(colores[a]!, colores[b]!);
      entre[a * n + b]! += Math.min(1, (cambio - 60) / 100);
    }
  };
  for (let y = 0, p = 0; y < h; y++)
    for (let x = 0; x < w; x++, p++) {
      mirar(p, p + 1, 1, x === w - 1);
      mirar(p, p + w, w, y === h - 1);
      if (x === 0) mirar(p, p, 1, true);
      if (y === 0) mirar(p, p, w, true);
    }
  // Son ocho colores a lo más: se prueban todas las combinaciones. En un empate gana la que lleva más tinta.
  let mejor = 0, nota = -Infinity;
  for (let s = (1 << n) - 1; s > 0; s--) {
    let v = 0;
    for (let a = 0; a < n; a++) {
      const con = (s >> a) & 1;
      if (con) v += afuera[a]!;
      for (let b = 0; b < n; b++) if (con !== ((s >> b) & 1)) v += entre[a * n + b]!;
    }
    if (v > nota + 1e-6) {
      nota = v;
      mejor = s;
    }
  }
  return { colores, tinta: colores.map((_, a) => ((mejor >> a) & 1) === 1) };
}

/** El mismo dibujo en sus colores limpios, transparente donde no lleva tinta. `fino`: ver `repartir`. */
export function pintarTono(d: Dibujo, { colores, tinta }: Tono, fino = 1.2): Dibujo {
  const k = Math.min(1, LADO / Math.max(d.ancho, d.alto)), c = redimensionar(d, Math.max(4, Math.round(d.ancho * k)), Math.max(4, Math.round(d.alto * k)));
  const { ancho, alto } = c, forma = firmes(c), e = repartir(c, forma, colores, fino), { i: cerca } = cercania(forma, ancho, alto);
  const con = new Float32Array(ancho * alto), datos = Uint8Array.from(c.datos);
  for (let i = 0; i < con.length; i++) {
    if (cerca[i]! < 0) continue;
    // La orilla a medias sigue al color que tiene junto. Si se quedara mezclada con uno que ya no está, parecería una línea de otro color.
    const cual = e[cerca[i]!]!;
    con[i] = tinta[cual] ? 1 : 0;
    datos.set(colores[cual]!, i * 4);
  }
  const suave = desenfocar(con, ancho, alto, 0.6);
  for (let i = 0; i < con.length; i++) datos[i * 4 + 3] = Math.round(datos[i * 4 + 3]! * suave[i]!);
  return { ancho, alto, datos };
}
