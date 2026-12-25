import type { Modelo3D, PoseLogo, Vec3 } from './tipos';

/**
 * Matemáticas de un logo puesto sobre la piel: hacia dónde queda su «derecha» y su «arriba»,
 * de qué lado se proyecta y cómo se dobla. Sin three ni DOM; el sombreador repite estas fórmulas.
 */

const RAD = Math.PI / 180;

export const suma = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const resta = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const por = (a: Vec3, k: number): Vec3 => [a[0] * k, a[1] * k, a[2] * k];
export const dot = (a: Vec3, b: Vec3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cruz = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const largo = (a: Vec3): number => Math.hypot(a[0], a[1], a[2]);

/** Vector de largo 1. Si no tiene dirección (cero, NaN o infinito) devuelve `si`. */
export function unitario(a: Vec3, si: Vec3 = [0, 0, 1]): Vec3 {
  const l = largo(a);
  return l > 1e-12 && l < Infinity ? [a[0] / l, a[1] / l, a[2] / l] : [...si];
}

/** smoothstep de GLSL: 0 hasta `a`, 1 desde `b`. */
export function suave(a: number, b: number, x: number): number {
  const k = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return k * k * (3 - 2 * k);
}

/** Ángulo entre dos vectores en grados. Con atan2 no pierde precisión cerca de 0° ni de 180°. */
export const anguloEntre = (a: Vec3, b: Vec3): number => Math.atan2(largo(cruz(a, b)), dot(a, b)) / RAD;

/** Ejes de un logo: t = su derecha al leerlo, b = arriba, n = hacia afuera de la piel. Ortonormales, t = b × n. */
export interface Marco { c: Vec3; t: Vec3; b: Vec3; n: Vec3 }

/** A menos de ~1° de la vertical ya no hay un «arriba» confiable. */
const POLO = 0.02;

/** Ejes de una pose: el logo queda derecho (arriba = +y) y luego gira en sentido horario visto de frente. */
export function marcoDe(pose: PoseLogo): Marco {
  const n = unitario(pose.eje);
  // Mirando a ±y, «arriba» es el de un logo que llegó ahí subiendo o bajando desde la palma.
  const arriba: Vec3 = Math.hypot(n[0], n[2]) < POLO ? [0, 0, n[1] > 0 ? -1 : 1] : [0, 1, 0];
  const b0 = unitario(resta(arriba, por(n, dot(arriba, n))));
  const t0 = cruz(b0, n);
  const g = Number.isFinite(pose.giro) ? pose.giro * RAD : 0;
  const cos = Math.cos(g), sen = Math.sin(g);
  return { c: [...pose.centro], t: resta(por(t0, cos), por(b0, sen)), b: suma(por(t0, sen), por(b0, cos)), n };
}

/**
 * Eje de proyección mientras se arrastra. De frente a la palma o al dorso es exactamente ±z, para que
 * las arrugas de la piel no hagan temblar el logo; hacia los costados sigue a la normal.
 * `lados`: el producto también se ve de lado (no es un par), y ahí lo mismo vale para ±x.
 */
export function ejeEstable(n: Vec3, lados = false): Vec3 {
  const u = unitario(n);
  if (lados && Math.abs(u[0]) > Math.abs(u[2])) {
    const [z, y, x] = ejeEstable([u[2], u[1], u[0]]);
    return [x, y, z];
  }
  const s = u[2] < 0 ? -1 : 1;
  const k = suave(12, 40, Math.atan2(Math.hypot(u[0], u[1]), Math.abs(u[2])) / RAD);
  return k === 0 ? [0, 0, s] : unitario([u[0] * k, u[1] * k, s + (u[2] - s) * k]);
}

/** Cuánto se amolda el logo a la piel: 0 en su lugar original (proyección plana, calca la foto) y 1 ya movido. */
export function curvaturaDe(pose: PoseLogo, base: { centro: Vec3; eje: Vec3 }): number {
  return Math.max(suave(0, 1.5, largo(resta(pose.centro, base.centro))), suave(0, 25, anguloEntre(pose.eje, base.eje)));
}

/**
 * Punto de la piel → coordenadas del logo (x a la derecha, y arriba, origen en su centro).
 * Con curva = 1 mide sobre la piel: es el arco de círculo que nace tangente al logo y pasa por el punto
 * (cuerda L, medio ángulo asin(s)), así el dibujo no se estira en las curvas. Misma fórmula que el sombreador.
 */
export function aLogo(p: Vec3, m: Marco, curva: number): [number, number] {
  const d = resta(p, m.c);
  const x = dot(d, m.t), y = dot(d, m.b);
  const L = largo(d);
  if (L < 1e-9) return [x, y];
  const s = Math.min(0.9999, Math.abs(dot(d, m.n)) / L);
  const arco = s < 1e-4 ? L : (L * Math.asin(s)) / s;
  const q = Math.hypot(x, y);
  // Justo encima del centro no hay dirección: se manda a la derecha, lejos del dibujo.
  const wx = q < 1e-9 ? arco : (x / q) * arco, wy = q < 1e-9 ? 0 : (y / q) * arco;
  return [x + (wx - x) * curva, y + (wy - y) * curva];
}

/** Giro equivalente en (-180, 180]. */
export function normalizarGiro(g: number): number {
  if (!Number.isFinite(g)) return 0;
  if (g > -180 && g <= 180) return g;
  const r = ((g % 360) + 360) % 360;
  return r > 180 ? r - 360 : r;
}

/** El logo de la marca, y cuál de sus capas, que toma su color de esta zona. */
export function logoDeZona(modelo: Pick<Modelo3D, 'logos'>, zona: string): { id: string; capa: number } | null {
  for (const [id, l] of Object.entries(modelo.logos)) {
    const capa = l.capas.findIndex((c) => c.zona === zona);
    if (capa >= 0) return { id, capa };
  }
  return null;
}
