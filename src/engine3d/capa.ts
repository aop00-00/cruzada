import { dot, resta, type Marco } from './colocacion';
import type { DatosPiel } from './superficie';
import type { Vec3 } from './tipos';

/** Lado de cada cuadrito del logo, en unidades. */
const CELDA = 0.15;
/** Grosor de cada escalón de profundidad: 32 por cuadrito, uno por bit. */
const ESCALON = 0.1;
/** Escalones vacíos seguidos que separan una capa de piel de la que queda detrás. */
const HUECO = 3;
/** Capas que se distinguen en un cuadrito. Lo que haya más abajo no lleva dibujo. */
const CAPAS = 3;
/** Mismo límite que el sombreador: la piel que mira hacia el otro lado no lleva dibujo. */
const DE_FRENTE = -0.2;
/** Piel casi de canto: de frente no se ve (coseno contra el eje del logo). */
const PARED = 0.15;
/** Piel que claramente mira hacia donde mira el logo. */
const FRENTE = 0.5;
/** Altura de una pared (unidades) desde la que lo que hay del otro lado ya es otra pieza. Las costuras andan por 0.15. */
const ALTURA = 0.24;
/** Lo más ancho, en cuadritos, que puede ser un hueco sin piel (la abertura de la agujeta) para seguir del otro lado. */
const HOYO = 14;

/**
 * Qué parte de la piel lleva el logo. La piel del guante se dobla sobre sí misma (el cojín de la palma encima
 * de la base del pulgar), y proyectar sin más imprimiría pedazos del logo en la piel de atrás.
 *
 * Divide el logo en cuadritos y anota a qué profundidades hay piel en cada uno. Luego avanza desde el centro,
 * de cuadrito en cuadrito, por piel que sigue a la misma altura. Las costuras se cruzan; en un pliegue hondo el logo
 * se mete por la pared, que de frente no se ve, y ahí se acaba.
 * Cada cuadrito se queda con una sola capa: el dibujo nunca sale repetido.
 */
export class CapaDelLogo {
  private marco: Marco | null = null;
  private curva = 0;
  private medio = 0;
  private lado = 0;
  /** Por cuadrito: profundidad de la piel más alta, y escalones donde hay piel. */
  private tope = new Float32Array(0);
  private niveles = new Int32Array(0);
  /** Por cuadrito: escalones de la capa que lleva el dibujo; -1 si ninguna. */
  private desde = new Int8Array(0);
  private hasta = new Int8Array(0);
  /** Por cuadrito y capa: altura y coseno medios, coseno mínimo, y cuántos triángulos. */
  private medias = new Float32Array(0);
  /** Por cuadrito: a qué altura estaba la piel antes de la pared en curso, y cuánto ha bajado o subido esa pared. */
  private piso = new Float32Array(0);
  private pared = new Float32Array(0);
  private cola = new Int32Array(0);
  private origen = new Int32Array(0);
  /** Por cuadrito: pasos desde el centro (0 = no visitado) y cuántos seguidos sin piel. */
  private pasos = new Int16Array(0);
  private sinPiel = new Int8Array(0);
  /** Por triángulo: cuadrito, coseno contra el eje del logo y profundidades. */
  private cuadro = new Int32Array(0);
  private coseno = new Float32Array(0);
  private alto = new Float32Array(0);
  private bajo = new Float32Array(0);

  /** Quita de `idx` (n índices) los triángulos que no llevan el logo. Devuelve cuántos índices quedan. */
  filtrar(datos: DatosPiel, idx: Uint32Array, n: number, marco: Marco, curva: number, radio: number): number {
    this.marco = marco;
    this.curva = curva;
    this.medio = Math.ceil(radio / CELDA);
    this.lado = this.medio * 2;
    const total = n / 3;
    this.apartar(total);
    this.medir(datos, idx, total);
    this.promediar(total);
    this.recorrer();
    const { cuadro, tope, alto, bajo, desde, hasta } = this;
    let m = 0;
    for (let k = 0; k < total; k++) {
      const c = cuadro[k]!, i = c < -1 ? -2 - c : c;
      if (i >= 0 && (escalon(tope[i]! - bajo[k]!) < desde[i]! || escalon(tope[i]! - alto[k]!) > hasta[i]!)) continue;
      if (m !== k) idx.copyWithin(m * 3, k * 3, k * 3 + 3);
      m++;
    }
    return m * 3;
  }

  /** ¿A este punto de la piel le toca llevar el dibujo? */
  lleva(p: Vec3): boolean {
    if (!this.marco) return true;
    const i = this.cuadrito(p[0], p[1], p[2]);
    if (i < 0) return true;
    const e = escalon(this.tope[i]! - dot(resta(p, this.marco.c), this.marco.n));
    return e >= this.desde[i]! && e <= this.hasta[i]!;
  }

  private apartar(total: number) {
    const celdas = this.lado * this.lado;
    if (this.tope.length < celdas) {
      this.tope = new Float32Array(celdas);
      this.niveles = new Int32Array(celdas);
      this.desde = new Int8Array(celdas);
      this.hasta = new Int8Array(celdas);
      this.medias = new Float32Array(celdas * CAPAS * 4);
      this.cola = new Int32Array(celdas);
      this.origen = new Int32Array(celdas);
      this.pasos = new Int16Array(celdas);
      this.sinPiel = new Int8Array(celdas);
      this.piso = new Float32Array(celdas);
      this.pared = new Float32Array(celdas);
    }
    if (this.cuadro.length < total) {
      this.cuadro = new Int32Array(Math.ceil(total * 1.3));
      this.coseno = new Float32Array(this.cuadro.length);
      this.alto = new Float32Array(this.cuadro.length);
      this.bajo = new Float32Array(this.cuadro.length);
    }
    this.tope.fill(-Infinity, 0, celdas);
    this.niveles.fill(0, 0, celdas);
    this.medias.fill(0, 0, celdas * CAPAS * 4);
    this.desde.fill(1, 0, celdas);
    this.hasta.fill(-1, 0, celdas);
    this.pasos.fill(0, 0, celdas);
  }

  /** Cuadrito y profundidad de cada triángulo, y los escalones con piel de cada cuadrito. */
  private medir({ pos }: DatosPiel, idx: Uint32Array, total: number) {
    const { tope, niveles, cuadro, coseno, alto, bajo } = this;
    const [cx, cy, cz] = this.marco!.c, [nx, ny, nz] = this.marco!.n;
    for (let k = 0; k < total; k++) {
      const a = idx[k * 3]! * 3, b = idx[k * 3 + 1]! * 3, c = idx[k * 3 + 2]! * 3;
      const ax = pos[a]!, ay = pos[a + 1]!, az = pos[a + 2]!, bx = pos[b]!, by = pos[b + 1]!, bz = pos[b + 2]!, qx = pos[c]!, qy = pos[c + 1]!, qz = pos[c + 2]!;
      const i = this.cuadrito((ax + bx + qx) / 3, (ay + by + qy) / 3, (az + bz + qz) / 3);
      const da = (ax - cx) * nx + (ay - cy) * ny + (az - cz) * nz, db = (bx - cx) * nx + (by - cy) * ny + (bz - cz) * nz, dc = (qx - cx) * nx + (qy - cy) * ny + (qz - cz) * nz;
      cuadro[k] = i;
      alto[k] = Math.max(da, db, dc);
      bajo[k] = Math.min(da, db, dc);
      if (i < 0) continue;
      const ux = bx - ax, uy = by - ay, uz = bz - az, vx = qx - ax, vy = qy - ay, vz = qz - az;
      const fx = uy * vz - uz * vy, fy = uz * vx - ux * vz, fz = ux * vy - uy * vx;
      coseno[k] = (fx * nx + fy * ny + fz * nz) / (Math.sqrt(fx * fx + fy * fy + fz * fz) || 1);
      if (coseno[k]! < DE_FRENTE) cuadro[k] = -2 - i;
      else if (alto[k]! > tope[i]!) tope[i] = alto[k]!;
    }
    for (let k = 0; k < total; k++) {
      const i = cuadro[k]!;
      if (i < 0) continue;
      for (let e = escalon(tope[i]! - alto[k]!), fin = escalon(tope[i]! - bajo[k]!); e <= fin; e++) niveles[i]! |= 1 << e;
    }
  }

  private promediar(total: number) {
    const { tope, niveles, cuadro, coseno, alto, medias } = this;
    for (let k = 0; k < total; k++) {
      const i = cuadro[k]!;
      if (i < 0) continue;
      const capa = capaDe(niveles[i]!, escalon(tope[i]! - alto[k]!));
      if (capa >= CAPAS) continue;
      const m = (i * CAPAS + capa) * 4;
      medias[m]! += alto[k]!;
      medias[m + 1]! += coseno[k]!;
      medias[m + 2] = Math.min(medias[m + 2]!, coseno[k]! - 1); // guarda el mínimo menos 1: así el 0 inicial es «de frente»
      medias[m + 3]!++;
    }
    for (let m = 0, fin = this.lado * this.lado * CAPAS * 4; m < fin; m += 4) {
      if (!medias[m + 3]) continue;
      medias[m]! /= medias[m + 3]!;
      medias[m + 1]! /= medias[m + 3]!;
      medias[m + 2]! += 1;
    }
  }

  /** Del centro hacia afuera, por piel continua. */
  private recorrer() {
    const { lado, medio, tope, niveles, desde, hasta, cola, origen, pasos, sinPiel, medias, piso, pared } = this;
    const centro = medio + lado * medio;
    let fin = 0;
    const poner = (i: number, capa: number, paso: number, antes: number, altura: number) => {
      const r = rangoDe(niveles[i]!, capa);
      desde[i] = r[0];
      hasta[i] = r[1];
      pasos[i] = paso;
      sinPiel[i] = 0;
      piso[i] = antes;
      pared[i] = altura;
      cola[fin++] = i * CAPAS + capa;
    };
    // El centro está en el cruce de cuatro cuadritos.
    for (const i of [centro, centro - 1, centro - lado, centro - lado - 1]) if (niveles[i]) poner(i, Math.min(CAPAS - 1, capaCercana(niveles[i]!, tope[i]! / ESCALON)), 1, 0, 0);
    for (let k = 0; k < fin; k++) {
      const nodo = cola[k]!, i = Math.floor(nodo / CAPAS), x = i % lado, y = (i - x) / lado;
      // Sobre un hueco se recuerda la última piel que se pisó.
      const vacio = sinPiel[i]!, pie = vacio ? origen[i]! : nodo, pi = Math.floor(pie / CAPAS);
      const alto = tope[pi]! - desde[pi]! * ESCALON, bajo = tope[pi]! - (hasta[pi]! + 1) * ESCALON;
      for (let d = 0; d < 4; d++) {
        const u = x + (d === 0 ? 1 : d === 1 ? -1 : 0), v = y + (d === 2 ? 1 : d === 3 ? -1 : 0);
        if (u < 0 || v < 0 || u >= lado || v >= lado) continue;
        const j = u + lado * v, paso = pasos[i]! + 1;
        if (pasos[j]) continue;
        // Rodear un pliegue para llegar al otro lado no cuenta.
        if (paso > 5 + 1.3 * (Math.abs(u - medio + 0.5) + Math.abs(v - medio + 0.5))) continue;
        if (!niveles[j]) {
          if (vacio >= HOYO) continue;
          pasos[j] = paso;
          sinPiel[j] = vacio + 1;
          origen[j] = pie;
          cola[fin++] = j * CAPAS;
          continue;
        }
        for (let capa = 0; capa < CAPAS; capa++) {
          const r = rangoDe(niveles[j]!, capa);
          if (r[0] < 0) break;
          if (tope[j]! - r[0] * ESCALON < bajo - HUECO * ESCALON || tope[j]! - (r[1] + 1) * ESCALON > alto + HUECO * ESCALON) continue;
          const b = j * CAPAS + capa;
          const m = b * 4, h = medias[m]!, canto = medias[m + 2]! < PARED;
          const altura = canto ? Math.max(pared[pi]!, Math.abs(h - piso[pi]!)) : pared[pi]!;
          if (altura > ALTURA && medias[m + 1]! > FRENTE) continue;
          if (canto || altura > ALTURA) poner(j, capa, paso, piso[pi]!, altura);
          else poner(j, capa, paso, h, 0);
          break;
        }
      }
    }
  }

  /** Las mismas cuentas de aLogo(), sin crear objetos: se hacen decenas de miles de veces por movimiento. */
  private cuadrito(px: number, py: number, pz: number): number {
    const { c, t, b, n } = this.marco!;
    const dx = px - c[0], dy = py - c[1], dz = pz - c[2];
    let x = dx * t[0] + dy * t[1] + dz * t[2], y = dx * b[0] + dy * b[1] + dz * b[2];
    const q = Math.sqrt(x * x + y * y), L = Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (this.curva > 0 && q > 1e-9) {
      const s = Math.min(0.9999, Math.abs(dx * n[0] + dy * n[1] + dz * n[2]) / L);
      const k = 1 + ((s < 1e-4 ? L : (L * Math.asin(s)) / s) / q - 1) * this.curva;
      x *= k;
      y *= k;
    }
    const i = Math.floor(x / CELDA) + this.medio, j = Math.floor(y / CELDA) + this.medio;
    return i < 0 || j < 0 || i >= this.lado || j >= this.lado ? -1 : i + this.lado * j;
  }
}

const escalon = (d: number) => Math.min(31, Math.max(0, Math.floor(d / ESCALON)));

const rango: [number, number] = [0, 0];
/** Primer y último escalón de una capa de un cuadrito; [-1, -1] si no tiene tantas. Reutiliza el resultado. */
function rangoDe(bits: number, capa: number): [number, number] {
  let ini = -1, ult = -1, van = 0;
  for (let e = 0; e < 32; e++) {
    if (!(bits & (1 << e))) continue;
    if (ini >= 0 && e - ult > HUECO) {
      if (van === capa) break;
      van++;
      ini = -1;
    }
    if (ini < 0) ini = e;
    ult = e;
  }
  const hay = ini >= 0 && van === capa;
  rango[0] = hay ? ini : -1;
  rango[1] = hay ? ult : -1;
  return rango;
}

/** Capa a la que pertenece un escalón. */
function capaDe(bits: number, escalon: number): number {
  let capa = 0, ult = -1;
  if (escalon <= HUECO) return 0; // casi siempre: la piel de encima
  for (let e = 0; e <= escalon; e++) {
    if (!(bits & (1 << e))) continue;
    if (ult >= 0 && e - ult > HUECO) capa++;
    ult = e;
  }
  return capa;
}

/** Capa con piel más cerca de un escalón. */
function capaCercana(bits: number, escalon: number): number {
  let mejor = 0, cerca = Infinity;
  for (let e = 0; e < 32; e++) if (bits & (1 << e) && Math.abs(e - escalon) < cerca) { cerca = Math.abs(e - escalon); mejor = e; }
  return capaDe(bits, mejor);
}
