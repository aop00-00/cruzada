import { unitario } from './colocacion';
import type { Vec3 } from './tipos';

/** Triángulos de toda la piel en una sola malla, en el espacio del guante. Antihorarios vistos desde afuera. */
export interface DatosPiel { pos: Float32Array; nor: Float32Array; idx: Uint32Array }

/** Punto encontrado sobre la piel. `normal` es la de los vértices, interpolada y unitaria; `tri` es el número de triángulo. */
export interface Golpe { punto: Vec3; normal: Vec3; t: number; tri: number }

/** Tope de celdas de la rejilla: con mallas raras se agranda la celda en vez de gastar memoria. */
const MAX_CELDAS = 1 << 20;
/** Holgura en las orillas de un triángulo, para que un rayo no se cuele entre dos vecinos. */
const ORILLA = 1e-6;

/**
 * Búsquedas sobre la piel del guante a ritmo de arrastre (60 cuadros por segundo en un teléfono).
 * Rejilla uniforme: cada celda guarda qué triángulos la tocan, todo en arreglos planos y sin crear
 * objetos dentro de los ciclos. No es reentrante: las marcas y la lista de candidatos se reutilizan.
 */
export class SuperficiePiel {
  /** nx, ny, nz, área de cada triángulo. Área 0 = degenerado: no entra a la rejilla ni aparece en ningún resultado. */
  private readonly caras: Float32Array;
  private readonly min: Vec3 = [0, 0, 0];
  private readonly celda: number;
  private readonly n: Vec3 = [1, 1, 1];
  /** Los triángulos de la celda c están en lista[inicio[c]] … lista[inicio[c + 1] - 1]. */
  private readonly inicio: Uint32Array;
  private readonly lista: Uint32Array;
  /** Última búsqueda que revisó cada triángulo, para no probarlo dos veces. */
  private readonly sello: Uint32Array;
  private turno = 0;
  private readonly cerca: Uint32Array;

  constructor(readonly datos: DatosPiel, celda?: number) {
    const { pos, idx } = datos;
    const total = Math.floor(idx.length / 3);
    const caras = (this.caras = new Float32Array(total * 4));
    this.sello = new Uint32Array(total);
    this.cerca = new Uint32Array(total);
    const max: Vec3 = [-Infinity, -Infinity, -Infinity], min: Vec3 = [Infinity, Infinity, Infinity];
    let area = 0, validos = 0;
    for (let t = 0; t < total; t++) {
      const a = idx[t * 3]! * 3, b = idx[t * 3 + 1]! * 3, c = idx[t * 3 + 2]! * 3;
      const ax = pos[a]!, ay = pos[a + 1]!, az = pos[a + 2]!, bx = pos[b]!, by = pos[b + 1]!, bz = pos[b + 2]!, cx = pos[c]!, cy = pos[c + 1]!, cz = pos[c + 2]!;
      const ux = bx - ax, uy = by - ay, uz = bz - az, vx = cx - ax, vy = cy - ay, vz = cz - az;
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      const l = Math.sqrt(nx * nx + ny * ny + nz * nz);
      // Más delgado que el redondeo de los vértices: su normal sería ruido. También descarta NaN e infinitos.
      if (!(l > 1e-5 * Math.max(ux * ux + uy * uy + uz * uz, vx * vx + vy * vy + vz * vz))) continue;
      caras[t * 4] = nx / l;
      caras[t * 4 + 1] = ny / l;
      caras[t * 4 + 2] = nz / l;
      caras[t * 4 + 3] = l / 2;
      area += l / 2;
      validos++;
      min[0] = Math.min(min[0], ax, bx, cx); max[0] = Math.max(max[0], ax, bx, cx);
      min[1] = Math.min(min[1], ay, by, cy); max[1] = Math.max(max[1], ay, by, cy);
      min[2] = Math.min(min[2], az, bz, cz); max[2] = Math.max(max[2], az, bz, cz);
    }
    // Celda de unas 4 veces el lado de un triángulo medio: pocas repeticiones y pocos triángulos de sobra.
    let lado = celda && celda > 0 && celda < Infinity ? celda : validos ? 4 * Math.sqrt((2 * area) / validos) : 1;
    if (validos) {
      const cuantas = (e: number) => Math.floor((max[e]! - min[e]!) / lado + 0.01) + 1;
      while (cuantas(0) * cuantas(1) * cuantas(2) > MAX_CELDAS) lado *= 1.25;
      for (let e = 0; e < 3; e++) {
        this.n[e] = cuantas(e);
        this.min[e] = min[e]! - lado * 0.001;
      }
    }
    this.celda = lado;

    // Dos pasadas: contar por celda y luego repartir de atrás para adelante, así `inicio` termina en su lugar.
    const [nx, ny, nz] = this.n;
    const inicio = (this.inicio = new Uint32Array(nx * ny * nz + 1));
    const r = new Int32Array(6);
    for (let t = 0; t < total; t++) {
      if (!this.rangoDe(t, r)) continue;
      for (let z = r[4]!; z <= r[5]!; z++) for (let y = r[2]!; y <= r[3]!; y++) for (let x = r[0]!, f = nx * (y + ny * z); x <= r[1]!; x++) inicio[f + x]!++;
    }
    let s = 0;
    for (let c = 0; c < inicio.length; c++) inicio[c] = s += inicio[c]!;
    const lista = (this.lista = new Uint32Array(s));
    for (let t = total - 1; t >= 0; t--) {
      if (!this.rangoDe(t, r)) continue;
      for (let z = r[4]!; z <= r[5]!; z++) for (let y = r[2]!; y <= r[3]!; y++) for (let x = r[0]!, f = nx * (y + ny * z); x <= r[1]!; x++) lista[--inicio[f + x]!] = t;
    }
  }

  /** Primer punto de la piel que toca el rayo, sólo por fuera. `dir` no tiene que ser unitaria; `t` se mide en veces `dir`. */
  rayo(origen: Vec3, dir: Vec3): Golpe | null {
    const { datos: { pos, idx }, caras, inicio, lista, sello, celda, min, n } = this;
    const [ox, oy, oz] = origen, escala = Math.hypot(dir[0], dir[1], dir[2]);
    if (!(escala > 0 && escala < Infinity)) return null;
    const d: Vec3 = [dir[0] / escala, dir[1] / escala, dir[2] / escala];
    const [dx, dy, dz] = d;
    // Tramo del rayo dentro de la rejilla.
    let t0 = 0, t1 = Infinity;
    for (let e = 0; e < 3; e++) {
      const a = min[e]! - origen[e]!, b = a + n[e]! * celda;
      if (d[e] === 0) {
        if (!(a <= 0 && b >= 0)) return null;
        continue;
      }
      const p = a / d[e]!, q = b / d[e]!;
      t0 = Math.max(t0, Math.min(p, q));
      t1 = Math.min(t1, Math.max(p, q));
    }
    if (!(t0 <= t1)) return null;
    const turno = this.nuevoTurno();
    const [nx, ny, nz] = n;
    let ix = limitar(Math.floor((ox + dx * t0 - min[0]) / celda), nx), iy = limitar(Math.floor((oy + dy * t0 - min[1]) / celda), ny), iz = limitar(Math.floor((oz + dz * t0 - min[2]) / celda), nz);
    const px = dx > 0 ? 1 : -1, py = dy > 0 ? 1 : -1, pz = dz > 0 ? 1 : -1;
    const ex = Math.abs(celda / dx), ey = Math.abs(celda / dy), ez = Math.abs(celda / dz);
    // Distancia a la siguiente pared de cada eje. Un eje sin movimiento nunca cruza.
    let tx = dx === 0 ? Infinity : (min[0] + (ix + (dx > 0 ? 1 : 0)) * celda - ox) / dx;
    let ty = dy === 0 ? Infinity : (min[1] + (iy + (dy > 0 ? 1 : 0)) * celda - oy) / dy;
    let tz = dz === 0 ? Infinity : (min[2] + (iz + (dz > 0 ? 1 : 0)) * celda - oz) / dz;
    let mejor = Infinity, tri = -1, mu = 0, mv = 0;
    for (;;) {
      const c = ix + nx * (iy + ny * iz);
      for (let k = inicio[c]!, fin = inicio[c + 1]!; k < fin; k++) {
        const t = lista[k]!;
        if (sello[t] === turno) continue;
        sello[t] = turno;
        if (dx * caras[t * 4]! + dy * caras[t * 4 + 1]! + dz * caras[t * 4 + 2]! >= 0) continue;
        // Möller-Trumbore.
        const a = idx[t * 3]! * 3, b = idx[t * 3 + 1]! * 3, q = idx[t * 3 + 2]! * 3;
        const ax = pos[a]!, ay = pos[a + 1]!, az = pos[a + 2]!;
        const ux = pos[b]! - ax, uy = pos[b + 1]! - ay, uz = pos[b + 2]! - az, vx = pos[q]! - ax, vy = pos[q + 1]! - ay, vz = pos[q + 2]! - az;
        const hx = dy * vz - dz * vy, hy = dz * vx - dx * vz, hz = dx * vy - dy * vx;
        const det = ux * hx + uy * hy + uz * hz;
        if (!(det > 0)) continue;
        const sx = ox - ax, sy = oy - ay, sz = oz - az;
        const u = (sx * hx + sy * hy + sz * hz) / det;
        if (!(u >= -ORILLA && u <= 1 + ORILLA)) continue;
        const gx = sy * uz - sz * uy, gy = sz * ux - sx * uz, gz = sx * uy - sy * ux;
        const v = (dx * gx + dy * gy + dz * gz) / det;
        if (!(v >= -ORILLA && u + v <= 1 + ORILLA)) continue;
        const dist = (vx * gx + vy * gy + vz * gz) / det;
        if (dist >= 0 && dist < mejor) { mejor = dist; tri = t; mu = u; mv = v; }
      }
      const pared = Math.min(tx, ty, tz);
      // Lo que falta por recorrer está detrás de esta pared.
      if (mejor <= pared || pared > t1) break;
      if (tx === pared) { ix += px; if (ix < 0 || ix >= nx) break; tx += ex; }
      else if (ty === pared) { iy += py; if (iy < 0 || iy >= ny) break; ty += ey; }
      else { iz += pz; if (iz < 0 || iz >= nz) break; tz += ez; }
    }
    return tri < 0 ? null : this.golpe(tri, mu, mv, mejor / escala);
  }

  /**
   * Hacia dónde mira la piel alrededor de un punto, sin que influyan arrugas ni costuras: promedio por área,
   * con peso que baja a 0 en `radio`. Con `ref` ignora lo que mira al lado contrario (la otra cara de una pared delgada).
   */
  normalSuave(p: Vec3, radio: number, ref?: Vec3): Vec3 {
    const { datos: { pos, idx }, caras, cerca } = this;
    const [px, py, pz] = p, r2 = radio * radio;
    let x = 0, y = 0, z = 0, peso = 0;
    for (let k = 0, m = this.candidatos(p, radio); k < m; k++) {
      const t = cerca[k]!, nx = caras[t * 4]!, ny = caras[t * 4 + 1]!, nz = caras[t * 4 + 2]!;
      if (ref && !(nx * ref[0] + ny * ref[1] + nz * ref[2] > 0)) continue;
      const a = idx[t * 3]! * 3, b = idx[t * 3 + 1]! * 3, c = idx[t * 3 + 2]! * 3;
      const dx = (pos[a]! + pos[b]! + pos[c]!) / 3 - px, dy = (pos[a + 1]! + pos[b + 1]! + pos[c + 1]!) / 3 - py, dz = (pos[a + 2]! + pos[b + 2]! + pos[c + 2]!) / 3 - pz;
      const q = 1 - (dx * dx + dy * dy + dz * dz) / r2;
      if (!(q > 0)) continue;
      const w = q * q * caras[t * 4 + 3]!;
      x += nx * w; y += ny * w; z += nz * w;
      peso += w;
    }
    const l = Math.sqrt(x * x + y * y + z * z);
    if (peso > 0 && l > 1e-6 * peso) return [x / l, y / l, z / l];
    return this.cercano(p, ref, Infinity)?.normal ?? unitario(ref ?? [0, 0, 1]);
  }

  /** Punto de la piel más cercano (`t` = distancia). Con `ref`, sólo entre los triángulos que miran hacia ese lado. */
  cercano(p: Vec3, ref?: Vec3, radioMax = 3): Golpe | null {
    const { datos: { pos, idx }, caras, inicio, lista, sello, celda, min, n } = this;
    const [px, py, pz] = p;
    if (!Number.isFinite(px + py + pz) || !(radioMax >= 0)) return null;
    const fx = (px - min[0]) / celda, fy = (py - min[1]) / celda, fz = (pz - min[2]) / celda;
    const cx = Math.floor(fx), cy = Math.floor(fy), cz = Math.floor(fz);
    const [nx, ny, nz] = n;
    // Anillos de celdas alrededor del punto, desde el primero que toca la rejilla hasta el que la cubre toda.
    const primero = Math.max(0, -cx, cx - nx + 1, -cy, cy - ny + 1, -cz, cz - nz + 1);
    const ultimo = Math.min(Math.max(cx, nx - 1 - cx, cy, ny - 1 - cy, cz, nz - 1 - cz), Math.floor(radioMax / celda) + 1);
    const margen = Math.min(fx - cx, cx + 1 - fx, fy - cy, cy + 1 - fy, fz - cz, cz + 1 - fz);
    const turno = this.nuevoTurno();
    let mejor = radioMax * radioMax, tri = -1, mu = 0, mv = 0;
    for (let k = primero; k <= ultimo; k++) {
      const piso = k ? (k - 1 + margen) * celda : 0;
      if (piso * piso > mejor) break;
      for (let z = Math.max(0, cz - k), z1 = Math.min(nz - 1, cz + k); z <= z1; z++)
        for (let y = Math.max(0, cy - k), y1 = Math.min(ny - 1, cy + k); y <= y1; y++) {
          // En las caras del anillo va la fila completa; en medio, sólo sus dos extremos.
          const entera = k === 0 || Math.abs(z - cz) === k || Math.abs(y - cy) === k;
          const x1 = entera ? Math.min(nx - 1, cx + k) : cx + k;
          for (let x = entera ? Math.max(0, cx - k) : cx - k; x <= x1; x += entera ? 1 : 2 * k) {
            if (x < 0 || x >= nx) continue;
            const c = x + nx * (y + ny * z);
            for (let j = inicio[c]!, fin = inicio[c + 1]!; j < fin; j++) {
              const t = lista[j]!;
              if (sello[t] === turno) continue;
              sello[t] = turno;
              if (ref && !(caras[t * 4]! * ref[0] + caras[t * 4 + 1]! * ref[1] + caras[t * 4 + 2]! * ref[2] > 0)) continue;
              const d2 = alTriangulo(px, py, pz, pos, idx[t * 3]! * 3, idx[t * 3 + 1]! * 3, idx[t * 3 + 2]! * 3);
              if (d2 < mejor || (d2 === mejor && tri < 0)) { mejor = d2; tri = t; mu = bari[0]!; mv = bari[1]!; }
            }
          }
        }
    }
    return tri < 0 ? null : this.golpe(tri, mu, mv, Math.sqrt(mejor));
  }

  /**
   * Índices de vértice (3 por triángulo) de la piel que toca una esfera y mira hacia `n` (unitaria): normal·n > minCos.
   * Puede incluir algún triángulo que sólo la roza. Devuelve cuántos índices escribió en `salida`.
   */
  indicesCerca(c: Vec3, radio: number, n: Vec3, minCos: number, salida: Uint32Array): number {
    const { datos: { pos, idx }, caras, cerca } = this;
    const [cx, cy, cz] = c, [nx, ny, nz] = n, r2 = radio * radio, tope = salida.length - 2;
    let e = 0;
    for (let k = 0, m = this.candidatos(c, radio); k < m && e < tope; k++) {
      const t = cerca[k]!;
      if (!(caras[t * 4]! * nx + caras[t * 4 + 1]! * ny + caras[t * 4 + 2]! * nz > minCos)) continue;
      const ia = idx[t * 3]!, ib = idx[t * 3 + 1]!, ic = idx[t * 3 + 2]!, a = ia * 3, b = ib * 3, d = ic * 3;
      const dx = alTramo(cx, pos[a]!, pos[b]!, pos[d]!), dy = alTramo(cy, pos[a + 1]!, pos[b + 1]!, pos[d + 1]!), dz = alTramo(cz, pos[a + 2]!, pos[b + 2]!, pos[d + 2]!);
      if (dx * dx + dy * dy + dz * dz > r2) continue;
      salida[e] = ia;
      salida[e + 1] = ib;
      salida[e + 2] = ic;
      e += 3;
    }
    return e;
  }

  /** Deja en `cerca`, sin repetir, los triángulos de las celdas que toca una esfera. */
  private candidatos(c: Vec3, radio: number): number {
    const { inicio, lista, sello, cerca, celda, min, n: [nx, ny, nz] } = this;
    if (!(radio >= 0) || !Number.isFinite(c[0] + c[1] + c[2])) return 0;
    const turno = this.nuevoTurno(), r2 = radio * radio;
    const x = c[0] - min[0], y = c[1] - min[1], z = c[2] - min[2];
    let m = 0;
    for (let iz = Math.max(0, Math.floor((z - radio) / celda)), z1 = Math.min(nz - 1, Math.floor((z + radio) / celda)); iz <= z1; iz++) {
      const dz = Math.max(0, iz * celda - z, z - (iz + 1) * celda);
      for (let iy = Math.max(0, Math.floor((y - radio) / celda)), y1 = Math.min(ny - 1, Math.floor((y + radio) / celda)); iy <= y1; iy++) {
        const dy = Math.max(0, iy * celda - y, y - (iy + 1) * celda);
        const resto = r2 - dz * dz - dy * dy;
        if (resto < 0) continue;
        const medio = Math.sqrt(resto), fila = nx * (iy + ny * iz);
        const x0 = Math.max(0, Math.floor((x - medio) / celda)), x1 = Math.min(nx - 1, Math.floor((x + medio) / celda));
        if (x0 > x1) continue;
        // Las celdas de una fila son vecinas en `lista`: se recorren de corrido.
        for (let k = inicio[fila + x0]!, fin = inicio[fila + x1 + 1]!; k < fin; k++) {
          const t = lista[k]!;
          if (sello[t] === turno) continue;
          sello[t] = turno;
          cerca[m++] = t;
        }
      }
    }
    return m;
  }

  /** Celdas que toca la caja de un triángulo, con un poco de holgura contra el redondeo. */
  private rangoDe(t: number, r: Int32Array): boolean {
    if (!this.caras[t * 4 + 3]!) return false;
    const { datos: { pos, idx }, celda, min, n } = this;
    const a = idx[t * 3]! * 3, b = idx[t * 3 + 1]! * 3, c = idx[t * 3 + 2]! * 3;
    for (let e = 0; e < 3; e++) {
      const p = pos[a + e]!, q = pos[b + e]!, s = pos[c + e]!, m = min[e]!;
      r[e * 2] = limitar(Math.floor((Math.min(p, q, s) - m) / celda - 0.0005), n[e]!);
      r[e * 2 + 1] = limitar(Math.floor((Math.max(p, q, s) - m) / celda + 0.0005), n[e]!);
    }
    return true;
  }

  private golpe(tri: number, u: number, v: number, t: number): Golpe {
    const { datos: { pos, nor, idx }, caras } = this;
    const a = idx[tri * 3]! * 3, b = idx[tri * 3 + 1]! * 3, c = idx[tri * 3 + 2]! * 3, w = 1 - u - v;
    const mezcla = (d: Float32Array): Vec3 => [d[a]! * w + d[b]! * u + d[c]! * v, d[a + 1]! * w + d[b + 1]! * u + d[c + 1]! * v, d[a + 2]! * w + d[b + 2]! * u + d[c + 2]! * v];
    // En un doblez cerrado las normales de los vértices se pueden cancelar: queda la del triángulo.
    return { punto: mezcla(pos), normal: unitario(mezcla(nor), unitario([caras[tri * 4]!, caras[tri * 4 + 1]!, caras[tri * 4 + 2]!])), t, tri };
  }

  private nuevoTurno(): number {
    if (this.turno === 0xffffffff) {
      this.sello.fill(0);
      this.turno = 0;
    }
    return ++this.turno;
  }
}

const limitar = (i: number, n: number) => (i < 0 ? 0 : i >= n ? n - 1 : i);

/** Distancia de x al tramo que cubren tres valores. */
function alTramo(x: number, a: number, b: number, c: number): number {
  const lo = a < b ? (a < c ? a : c) : b < c ? b : c;
  if (x < lo) return lo - x;
  const hi = a > b ? (a > c ? a : c) : b > c ? b : c;
  return x > hi ? x - hi : 0;
}

/** Pesos de B y C del último resultado de alTriangulo. */
const bari = new Float64Array(2);

/** Distancia² de un punto a un triángulo (Ericson, Real-Time Collision Detection 5.1.5). a, b, c son posiciones en `pos`. */
function alTriangulo(px: number, py: number, pz: number, pos: Float32Array, a: number, b: number, c: number): number {
  const x = px - pos[a]!, y = py - pos[a + 1]!, z = pz - pos[a + 2]!;
  const ux = pos[b]! - pos[a]!, uy = pos[b + 1]! - pos[a + 1]!, uz = pos[b + 2]! - pos[a + 2]!;
  const vx = pos[c]! - pos[a]!, vy = pos[c + 1]! - pos[a + 1]!, vz = pos[c + 2]! - pos[a + 2]!;
  const uu = ux * ux + uy * uy + uz * uz, uv = ux * vx + uy * vy + uz * vz, vv = vx * vx + vy * vy + vz * vz;
  const d1 = ux * x + uy * y + uz * z, d2 = vx * x + vy * y + vz * z;
  const d3 = d1 - uu, d4 = d2 - uv, d5 = d1 - uv, d6 = d2 - vv;
  const va = d3 * d6 - d5 * d4, vb = d5 * d2 - d1 * d6, vc = d1 * d4 - d3 * d2;
  let u: number, v: number;
  if (d1 <= 0 && d2 <= 0) u = v = 0; // vértice A
  else if (d3 >= 0 && d4 <= d3) { u = 1; v = 0; } // vértice B
  else if (vc <= 0 && d1 >= 0 && d3 <= 0) { u = d1 / (d1 - d3); v = 0; } // orilla AB
  else if (d6 >= 0 && d5 <= d6) { u = 0; v = 1; } // vértice C
  else if (vb <= 0 && d2 >= 0 && d6 <= 0) { u = 0; v = d2 / (d2 - d6); } // orilla AC
  else if (va <= 0 && d4 >= d3 && d5 >= d6) { v = (d4 - d3) / (d4 - d3 + (d5 - d6)); u = 1 - v; } // orilla BC
  else { const s = va + vb + vc; u = vb / s; v = vc / s; }
  bari[0] = u;
  bari[1] = v;
  const ex = x - ux * u - vx * v, ey = y - uy * u - vy * v, ez = z - uz * u - vz * v;
  return ex * ex + ey * ey + ez * ez;
}
