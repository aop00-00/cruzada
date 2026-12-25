/** Cuentas sobre una mancha de puntos en una cuadrícula. No saben de WebGL: se prueban solas. */

export interface Punto { x: number; y: number }

/** ¿Es de la mancha el punto número `i` de la cuadrícula (fila por fila)? */
type EsDe = (i: number) => boolean;

export const medio = (c: Punto[]): Punto => ({ x: c.reduce((a, p) => a + p.x, 0) / c.length, y: c.reduce((a, p) => a + p.y, 0) / c.length });

/** Las mismas esquinas, unos `d` px más lejos del centro. */
export function ensanchar(c: Punto[], d: number): Punto[] {
  const m = medio(c);
  return c.map((p) => {
    const x = p.x - m.x, y = p.y - m.y, l = Math.hypot(x, y) || 1, k = (l + d * 1.3) / l;
    return { x: m.x + x * k, y: m.y + y * k };
  });
}

/** ¿El punto cae dentro del polígono? */
export function dentro(poligono: Punto[], x: number, y: number): boolean {
  let si = false;
  for (let i = 0, j = poligono.length - 1; i < poligono.length; j = i++) {
    const a = poligono[i]!, b = poligono[j]!;
    if (a.y > y !== b.y > y && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) si = !si;
  }
  return si;
}

/** Cuántos lugares se prueban antes de rendirse, y cuánto se aparta uno del que no sirvió. */
const BUSCAR = { intentos: 24, aparte: 4 };

/**
 * El punto más metido en la mancha, lejos de su orilla. `hondo`: a cuántos cuadros de ella; `n`: cuadros de toda la mancha.
 * `vale` descarta puntos (se busca otro lejos de ellos) y `estorba` marca los que no se pueden usar.
 */
export function adentro(w: number, h: number, es: EsDe, vale?: (x: number, y: number) => boolean, estorba?: Uint8Array, { intentos, aparte } = BUSCAR): { n: number; x: number; y: number; hondo: number } | null {
  // Distancia de cada cuadro a la orilla, en dos pasadas.
  const d = new Uint16Array(w * h);
  let n = 0;
  for (let i = 0; i < d.length; i++) {
    if (!es(i)) continue;
    n++;
    if (!estorba?.[i]) d[i] = 1 + Math.min(i % w ? d[i - 1]! : 0, i >= w ? d[i - w]! : 0);
  }
  for (let i = d.length - 1; i >= 0; i--) if (d[i]) d[i] = Math.min(d[i]!, 1 + Math.min(i % w < w - 1 ? d[i + 1]! : 0, i < w * (h - 1) ? d[i + w]! : 0));
  for (let k = 0; k < intentos; k++) {
    let m = 0;
    for (let i = 1; i < d.length; i++) if (d[i]! > d[m]!) m = i;
    if (!d[m]) return null;
    const x = m % w, y = (m / w) | 0;
    if (!vale || vale(x, y)) return { n, x, y, hondo: d[m]! };
    for (let j = Math.max(0, y - aparte); j <= Math.min(h - 1, y + aparte); j++) for (let i = Math.max(0, x - aparte); i <= Math.min(w - 1, x + aparte); i++) d[j * w + i] = 0;
  }
  return null;
}

/**
 * Un dedo que falla por poco: la mancha de las que valen que pasa más cerca de (x, y), a no más de `radio` cuadros. Null si no hay, o si es la que se tocó.
 * `de` dice de qué mancha es cada cuadro, 0 si de ninguna.
 */
export function manchaCerca(w: number, h: number, de: (i: number) => number, x: number, y: number, radio: number, vale: (n: number) => boolean): number | null {
  let cual: number | null = null, menos = radio;
  if (vale(de(Math.floor(y) * w + Math.floor(x)))) return null;
  for (let j = Math.max(0, Math.floor(y - radio)); j <= Math.min(h - 1, y + radio); j++)
    for (let i = Math.max(0, Math.floor(x - radio)); i <= Math.min(w - 1, x + radio); i++) {
      const n = de(j * w + i), d = Math.hypot(i + 0.5 - x, j + 0.5 - y);
      if (n && d <= menos && vale(n)) { cual = n; menos = d; }
    }
  return cual;
}

/** Las vueltas que da la orilla de una mancha, en esquinas de la cuadrícula. Sin los huecos de adentro ni las migajas. */
export function orillas(w: number, h: number, es: EsDe): Punto[][] {
  const en = (x: number, y: number) => x >= 0 && y >= 0 && x < w && y < h && es(y * w + x);
  // Cada lado de un cuadro que da hacia afuera, con dirección: encadenados dan vueltas completas.
  const sigue = new Map<number, number[]>(), k = (x: number, y: number) => y * (w + 1) + x;
  const une = (a: number, b: number) => { const l = sigue.get(a); if (l) l.push(b); else sigue.set(a, [b]); };
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      if (!en(x, y)) continue;
      if (!en(x, y - 1)) une(k(x, y), k(x + 1, y));
      if (!en(x + 1, y)) une(k(x + 1, y), k(x + 1, y + 1));
      if (!en(x, y + 1)) une(k(x + 1, y + 1), k(x, y + 1));
      if (!en(x - 1, y)) une(k(x, y + 1), k(x, y));
    }
  const vueltas: { p: Punto[]; area: number }[] = [];
  for (const [a, salidas] of sigue) {
    while (salidas.length) {
      const p: Punto[] = [];
      let v = a, area = 0;
      do {
        const b = sigue.get(v)!.pop()!, x0 = v % (w + 1), y0 = (v / (w + 1)) | 0, x1 = b % (w + 1), y1 = (b / (w + 1)) | 0;
        area += x0 * y1 - x1 * y0;
        p.push({ x: x0, y: y0 });
        v = b;
      } while (v !== a && sigue.get(v)?.length);
      vueltas.push({ p, area: area / 2 });
    }
  }
  // Los huecos dan vuelta al revés: su área sale negativa.
  const mayor = Math.max(0, ...vueltas.map((v) => v.area));
  return vueltas.filter((v) => v.area > Math.max(24, mayor * 0.02)).map((v) => v.p);
}

/** Una vuelta de esquinas, sin escalones, como trazo SVG. `a`: de la cuadrícula a la pantalla. */
export function enSuave(vuelta: Punto[], a: (x: number, y: number) => Punto): string {
  const R = 4, N = vuelta.length, q: Punto[] = [];
  for (let i = 0; i < N; i += 3) {
    let x = 0, y = 0;
    for (let j = -R; j <= R; j++) { const o = vuelta[(((i + j) % N) + N) % N]!; x += o.x; y += o.y; }
    q.push(a(x / (2 * R + 1), y / (2 * R + 1)));
  }
  const entre = (p: Punto, r: Punto) => `${((p.x + r.x) / 2).toFixed(1)} ${((p.y + r.y) / 2).toFixed(1)}`;
  return `M${entre(q.at(-1)!, q[0]!)}${q.map((p, i) => `Q${p.x.toFixed(1)} ${p.y.toFixed(1)} ${entre(p, q[(i + 1) % q.length]!)}`).join('')}Z`;
}
