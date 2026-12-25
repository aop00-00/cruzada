import type { Dibujo } from '../engine3d/tipos';
import { paleta, repartir } from './colores';
import { extender, redimensionar } from './dibujo';
import type { Color } from './fondo';
import { abrir, abrirColores, adentro, ajustar, caminos, cercania, componentes, crecer, desenfocar, esqueleto, type Mascara } from './mapas';

/** Ancho del hilo, separación entre hilos y largo de puntada, en unidades del modelo. Los mismos del bordado de la marca. */
const HILO = 0.037, SEPARACION = 0.031, LARGO = 0.3;
/** Lo más angosto que se puede satinar. Las líneas más finas van con puntada corrida: ancho de su hilo y largo de cada puntada. */
const FINITO = 0.022, LINEA = 0.026, PASO = 0.11;
/** Un trazo más ancho que esto va de relleno; los angostos van satinados, de orilla a orilla. */
const ANCHO_SATIN = 0.45;
/** Qué tan de acuerdo deben estar las orillas (0 a 1) para saber hacia dónde cruza el hilo; si no, cuánto puede girar respecto al anterior. */
const CLARO = 0.5, GIRO = Math.sin((8 * Math.PI) / 180);
/** Detalle: píxeles por unidad, tope de píxeles y de lado. */
const PX_UNIDAD = 290, AREA = 620_000, LADO = 1400;
/** Los hilos se trazan al doble de tamaño y luego se promedian. */
const FINO = 2;
/** Inclinación del relleno de cada color, en grados: vecinos con hilos en distinta dirección se distinguen aunque se parezcan. */
const ANGULOS = [12, 65, 100, 38, 150, 82, 125, 20];

/** Azar repetible: el mismo logo da siempre el mismo bordado, en cualquier equipo. */
function azarDe(semilla: number) {
  let s = semilla >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface Bordado {
  /** RG: hacia dónde se inclina el hilo (0.5 = plano). B: altura del hilo. */
  puntadas: Dibujo;
  /** El dibujo con el color de cada hilo. */
  color: Dibujo;
}

/** Borda el dibujo hilo por hilo. `medida`: ancho y alto en unidades del modelo. */
export function bordar(d: Dibujo, medida: [number, number]): Bordado {
  const u = Math.min(PX_UNIDAD, LADO / Math.max(...medida), Math.sqrt(AREA / (medida[0] * medida[1])));
  const w = Math.max(8, Math.round(medida[0] * u)), h = Math.max(8, Math.round(medida[1] * u));
  const chico = redimensionar(d, w, h), forma = new Uint8Array(w * h);
  for (let i = 0; i < forma.length; i++) forma[i] = chico.datos[i * 4 + 3]! > 127 ? 1 : 0;
  const colores = paleta(chico);
  if (!colores.length) colores.push([255, 255, 255]);
  const cual = repartir(chico, forma, colores, 0.005 * u, w / d.ancho);

  const b = new Bordadora(w, h, u), fina = lineas(cual, w, h, u), cuanta = colores.map(() => 0);
  for (const v of fina) if (v) cuanta[v - 1]!++;
  // Primero lo más grande: lo chico se borda encima, y lo de abajo se mete un poco para que no asome la piel.
  colores.forEach((_, c) => {
    const suyo = new Uint8Array(w * h), cubierto = new Uint8Array(w * h);
    let hay = false;
    for (let i = 0; i < suyo.length; i++) {
      if (cual[i] === 255) continue;
      if (cual[i]! > c || fina[i]) cubierto[i] = 1;
      else if (cual[i] === c) hay = !!(suyo[i] = 1);
    }
    if (!hay) return;
    const m = cubierto.some((v) => v) ? crecer(suyo, w, h, 0.022 * u) : suyo;
    if (m !== suyo) for (let i = 0; i < m.length; i++) m[i] = suyo[i]! | (m[i]! & cubierto[i]!);
    const ancha = partesAnchas(sinFiguras(m, suyo, cual, w, h), w, h, u), angosta = new Uint8Array(w * h);
    for (let i = 0; i < m.length; i++) {
      ancha[i] = ancha[i]! & m[i]!;
      angosta[i] = m[i]! & (ancha[i]! ^ 1);
    }
    b.cambiar(c, suyo);
    b.relleno(ancha, ANGULOS[c % ANGULOS.length]!, 0);
    b.satin(angosta, 0.008);
  });
  // Al final el color que más líneas trae: es el que dibuja, y los otros son los resquicios que quedan entre ellas.
  for (const c of colores.map((_, c) => c).filter((c) => cuanta[c]).sort((p, q) => cuanta[p]! - cuanta[q]!)) {
    const m = fina.map((v) => (v === c + 1 ? 1 : 0));
    b.cambiar(c, m, (LINEA * u) / 2);
    b.corrida(m, 0.006);
  }
  return b.terminar(forma, chico, colores);
}

/** Las líneas más finas que el satinado más angosto: el número de su color más uno, o 0. */
function lineas(cual: Uint8Array, w: number, h: number, u: number): Uint8Array {
  const gruesa = abrirColores(cual, w, h, () => (FINITO * u) / 2, 1), s = cual.map((c, i) => (c === 255 || gruesa[i] ? 0 : c + 1));
  // Las puntas y las esquinas de lo grueso también quedan aparte, pero no son líneas.
  const { etiqueta, caja } = componentes(s, w, h, true), larga = caja.map((q) => Math.max(q[2] - q[0], q[3] - q[1]) > 0.1 * u);
  return s.map((v, i) => (larga[etiqueta[i]!] ? v : 0));
}

/**
 * Un fondo con figuras encima se cose de corrido, como si no estuvieran: a la mancha `m` se le tapan los hoyos
 * que ocupan otros colores. No si la figura es casi todo: entonces lo de alrededor es un marco, y va satinado.
 */
function sinFiguras(m: Mascara, suyo: Mascara, cual: Uint8Array, w: number, h: number): Mascara {
  const hoyo = new Uint8Array(m.length);
  for (let i = 0; i < hoyo.length; i++) hoyo[i] = suyo[i] ? 0 : 1;
  const { etiqueta, area, caja } = componentes(hoyo, w, h), manchas = componentes(suyo, w, h, true);
  const cuenta = area.map((_, e) => e > 0), s = m.slice();
  for (let i = 0; i < hoyo.length; i++) if (cual[i] === 255) cuenta[etiqueta[i]!] = false; // ahí se ve la piel
  for (let e = 1; e < area.length; e++) {
    const [x0, y0, x1, y1] = caja[e]!;
    if (!x0 || !y0 || x1 === w - 1 || y1 === h - 1) cuenta[e] = false;
    if (!cuenta[e]) continue;
    let p = y0 * w + x0;
    while (etiqueta[p] !== e) p++;
    cuenta[e] = area[e]! < 0.4 * manchas.area[manchas.etiqueta[p - 1]!]!;
  }
  for (let i = 0; i < s.length; i++) if (hoyo[i] && cuenta[etiqueta[i]!]) s[i] = 1;
  return s;
}

/** Lo que es más ancho que el satinado, con todo y sus esquinas; las motas que sobran se van con ello. */
function partesAnchas(m: Mascara, w: number, h: number, u: number): Mascara {
  const g = abrir(m, w, h, (ANCHO_SATIN * u) / 2);
  if (!g.some((v) => v)) return g;
  const s = crecer(g, w, h, 0.09 * u), resto = new Uint8Array(m.length);
  for (let i = 0; i < s.length; i++) {
    s[i] = s[i]! & m[i]!;
    resto[i] = m[i]! & (s[i]! ^ 1);
  }
  const { etiqueta, area } = componentes(resto, w, h, true);
  for (let i = 0; i < s.length; i++) if (etiqueta[i] && area[etiqueta[i]!]! < (0.12 * u) ** 2) s[i] = 1;
  return s;
}

/** Recorta un tramo de línea a lo que cae en el rango y llama a `pinta` por cada píxel de una cápsula de radio r. */
function capsula(ax: number, ay: number, bx: number, by: number, r: number, W: number, H: number, pinta: (x: number, y: number) => void) {
  const L = Math.hypot(bx - ax, by - ay), ex = L ? (bx - ax) / L : 1, ey = L ? (by - ay) / L : 0;
  const y0 = Math.max(0, Math.ceil(Math.min(ay, by) - r)), y1 = Math.min(H - 1, Math.floor(Math.max(ay, by) + r));
  for (let y = y0; y <= y1; y++) {
    const Y = y - ay;
    let a = Math.min(ax, bx) - r, b = Math.max(ax, bx) + r;
    if (Math.abs(ey) > 1e-6) {
      const p = ax + (Y * ex - r) / ey, q = ax + (Y * ex + r) / ey;
      a = Math.max(a, Math.min(p, q));
      b = Math.min(b, Math.max(p, q));
    }
    for (let x = Math.max(0, Math.ceil(a)), fin = Math.min(W - 1, Math.floor(b)); x <= fin; x++) pinta(x, y);
  }
}

class Bordadora {
  /** Color de los hilos que se están poniendo. */
  private hilo = 0;
  private W: number;
  private H: number;
  private U: number;
  /** Altura de la tela, brillo del lomo, color y tono de cada hilo, a doble tamaño. */
  private Z: Float32Array;
  /** Altura de lo que ya estaba cosido al empezar con este color, y distancia (px) a su figura. A tamaño normal. */
  private piso: Float32Array;
  private lejos: Float32Array | null = null;
  private lomo: Float32Array;
  private de: Uint8Array;
  private tono: Uint8Array;
  /** Por dónde pasa una puntada corrida: su hilo es más ancho que la línea y se sale del dibujo. A doble tamaño. */
  private corrido: Uint8Array;
  private azar = azarDe(4);

  constructor(private w: number, private h: number, private u: number) {
    this.W = w * FINO;
    this.H = h * FINO;
    this.U = u * FINO;
    const n = this.W * this.H;
    this.Z = new Float32Array(n).fill(-1);
    this.piso = new Float32Array(w * h);
    this.corrido = new Uint8Array(n);
    this.lomo = new Float32Array(n);
    this.de = new Uint8Array(n).fill(255);
    this.tono = new Uint8Array(n);
  }

  /** Empieza con otro hilo, que va encima de lo ya cosido y ahí no se sale más de `margen` px de su figura `m`. */
  cambiar(hilo: number, m: Mascara, margen = 0) {
    this.hilo = hilo;
    if (!hilo && !this.lejos) return; // todavía no hay nada de otro color
    const { w, h, W, Z } = this, alto = new Float32Array(w * h);
    for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) alto[i] = Math.max(0, Z[y * FINO * W + x * FINO]!);
    this.piso = desenfocar(alto, w, h, 0.03 * this.u);
    this.lejos = cercania(m, w, h).d.map((d) => d - margen);
  }

  private entre(a: number, b: number) { return a + (b - a) * this.azar(); }
  private normal() { return Math.sqrt(-2 * Math.log(1 - this.azar())) * Math.cos(2 * Math.PI * this.azar()); }

  /** Un hilo recto de a hasta b (px finos): lomo redondo y torcido, puntas que se hunden en la aguja y comba al centro. */
  private puntada(ax: number, ay: number, bx: number, by: number, base: number, comba: number, hunde: number, ancho = HILO) {
    const L = Math.hypot(bx - ax, by - ay);
    if (L < 1) return;
    const { W, w, Z, piso, lejos, lomo, de, tono, hilo } = this, orilla = this.entre(0.002, 0.012) * this.u;
    const r = ((ancho * this.U) / 2) * this.entre(0.92, 1.08), ex = (bx - ax) / L, ey = (by - ay) / L;
    const grueso = 0.017 * this.entre(0.9, 1.1), alto = base + this.entre(-0.0015, 0.0015), fase = this.entre(0, 6.28), vuelta = (2 * Math.PI) / (0.052 * this.U), luz = Math.round(this.entre(116, 140));
    capsula(ax, ay, bx, by, r, W, this.H, (px, py) => {
      const X = px - ax, Y = py - ay, t = X * ex + Y * ey, q = (Y * ex - X * ey) / r, o = Math.max(-t, t - L, 0) / r, k = q * q + o * o;
      if (k >= 1) return;
      const l = Math.sqrt(1 - k);
      let f = Math.max(0, Math.min(1, Math.min(t, L - t) / (1.3 * r)));
      f = 1 - hunde * (1 - f * f * (3 - 2 * f));
      const T = Math.max(0, Math.min(1, t / L)), arco = 4 * T * (1 - T);
      const p = py * W + px, i = (py >> 1) * w + (px >> 1), abajo = de[p]!;
      if (abajo !== hilo && abajo !== 255 && lejos![i]! > orilla) return;
      const z = piso[i]! + alto + (comba > 0.0045 ? comba * Math.pow(arco, 0.8) : comba * arco) + grueso * (l + Math.sin(t * vuelta + q * 3.456 + fase) * 0.04 * Math.sqrt(1 - q * q)) * f;
      if (abajo === hilo && z <= Z[p]!) return;
      Z[p] = z;
      lomo[p] = l * f;
      de[p] = hilo;
      tono[p] = luz;
    });
  }

  /** De orilla a orilla; si es largo se reparte en varias puntadas. */
  private tramo(ax: number, ay: number, bx: number, by: number, base: number, comba: number, corrida: number, hunde = 0.65) {
    const L = Math.hypot(bx - ax, by - ay), l = LARGO * this.U;
    if (L < 1.5 * l) return this.puntada(ax, ay, bx, by, base, comba, hunde);
    const ex = (bx - ax) / L, ey = (by - ay) / L;
    let antes = 0;
    const cose = (hasta: number) => {
      this.puntada(ax + ex * antes, ay + ey * antes, ax + ex * hasta, ay + ey * hasta, base, Math.min(comba, 0.004), Math.min(hunde, 0.4));
      antes = hasta;
    };
    for (let c = corrida * l - l; c < L; c += l) if (c > 0.3 * l && c < L - 0.3 * l) cose(c + this.normal() * 0.02 * l);
    cose(L);
  }

  /** Relleno de hileras paralelas, con las agujas corridas de una hilera a otra. */
  relleno(m: Mascara, grados: number, base: number) {
    const { w, h, U } = this, a = (grados * Math.PI) / 180, ex = Math.cos(a), ey = -Math.sin(a), nx = -ey, ny = ex;
    let n0 = Infinity, n1 = -Infinity, t0 = Infinity, t1 = -Infinity;
    for (let y = 0, p = 0; y < h; y++)
      for (let x = 0; x < w; x++, p++) {
        if (!m[p]) continue;
        const X = (x + 0.5) * FINO, Y = (y + 0.5) * FINO, n = X * nx + Y * ny, t = X * ex + Y * ey;
        if (n < n0) n0 = n;
        if (n > n1) n1 = n;
        if (t < t0) t0 = t;
        if (t > t1) t1 = t;
      }
    if (n0 > n1) return;
    const sep = SEPARACION * U, en = (x: number, y: number) => {
      const i = Math.floor(x / FINO), j = Math.floor(y / FINO);
      return i >= 0 && j >= 0 && i < w && j < h && m[j * w + i] === 1;
    };
    for (let k = 0, o = n0 - FINO + sep * 0.4; o < n1 + FINO; k++, o += sep) {
      const f = o + this.normal() * 0.05 * sep;
      let desde = NaN;
      for (let t = t0 - 3; t <= t1 + 3; t++) {
        const dentro = t < t1 + 2 && en(nx * f + ex * t, ny * f + ey * t);
        if (dentro && Number.isNaN(desde)) desde = t;
        else if (!dentro && !Number.isNaN(desde)) {
          if (t - desde > 0.02 * U) {
            const c = k * 0.382 - desde / (LARGO * U);
            this.tramo(nx * f + ex * desde, ny * f + ey * desde, nx * f + ex * t, ny * f + ey * t, base, 0.003, c - Math.floor(c), 0.38);
          }
          desde = NaN;
        }
      }
    }
  }

  /** Satinado: los hilos cruzan el trazo de orilla a orilla y giran con él. */
  satin(m: Mascara, base: number) {
    const { etiqueta, area, caja } = componentes(m, this.w, this.h);
    for (let e = 1; e < area.length; e++) {
      if (area[e]! <= (0.03 * this.u) ** 2) continue;
      const [x0, y0, x1, y1] = caja[e]!, w = x1 - x0 + 7, h = y1 - y0 + 7, c = new Uint8Array(w * h);
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (etiqueta[y * this.w + x] === e) c[(y - y0 + 3) * w + x - x0 + 3] = 1;
      this.columna(c, w, h, x0 - 3, y0 - 3, base);
    }
  }

  /** Puntada corrida: un solo hilo a lo largo de la línea, con puntadas más cortas en las curvas. */
  corrida(m: Mascara, base: number) {
    const { u, W } = this;
    for (const c of caminos(esqueleto(m, this.w, this.h), this.w, this.h)) {
      if (c.length < 0.02 * u) continue;
      const cerrada = Math.hypot(c[0]![0] - c[c.length - 1]![0], c[0]![1] - c[c.length - 1]![1]) < 1, n = c.length - (cerrada ? 1 : 0);
      // El esqueleto va en escalones de un píxel: cada punto se promedia con los de junto.
      const q = c.map((_, i): [number, number] => {
        const k = cerrada ? 3 : Math.min(3, i, c.length - 1 - i);
        let x = 0, y = 0;
        for (let j = i - k; j <= i + k; j++) {
          const v = c[cerrada ? (j + n) % n : j]!;
          x += v[0];
          y += v[1];
        }
        return [(x / (2 * k + 1) + 0.5) * FINO, (y / (2 * k + 1) + 0.5) * FINO];
      });
      const derecho = (i: number, j: number) => {
        const [ax, ay] = q[i]!, [bx, by] = q[j]!, L = Math.hypot(bx - ax, by - ay) || 1;
        for (let k = i + 1; k < j; k++) if (Math.abs((q[k]![0] - ax) * (by - ay) - (q[k]![1] - ay) * (bx - ax)) / L > 0.005 * this.U) return false;
        return true;
      };
      for (let i = 0; i < q.length - 1;) {
        let j = i + Math.round(PASO * u * this.entre(0.85, 1.1));
        if (j > q.length - 1 - 0.03 * u) j = q.length - 1;
        while (j > i + 4 && !derecho(i, j)) j--;
        this.puntada(q[i]![0], q[i]![1], q[j]![0], q[j]![1], base, 0.003, 0.4, LINEA);
        capsula(q[i]![0], q[i]![1], q[j]![0], q[j]![1], 0.45 * LINEA * this.U, W, this.H, (x, y) => { this.corrido[y * W + x] = 1; });
        i = j;
      }
    }
  }

  private columna(M: Mascara, w: number, h: number, ox: number, oy: number, base: number) {
    const { u } = this, n = w * h, D = adentro(M, w, h), sep = SEPARACION * u;
    // Hacia dónde cruza el hilo: la dirección a la orilla más cercana, promediada con el ángulo doble para que los dos lados del trazo coincidan.
    const d = desenfocar(D, w, h, 1.2), cs = new Float32Array(n), sn = new Float32Array(n), g = new Float32Array(n);
    for (let y = 1; y < h - 1; y++)
      for (let x = 1; x < w - 1; x++) {
        const p = y * w + x;
        if (!M[p]) continue;
        const gx = d[p - w + 1]! + 2 * d[p + 1]! + d[p + w + 1]! - d[p - w - 1]! - 2 * d[p - 1]! - d[p + w - 1]!;
        const gy = d[p + w - 1]! + 2 * d[p + w]! + d[p + w + 1]! - d[p - w - 1]! - 2 * d[p - w]! - d[p - w + 1]!;
        const a = 2 * Math.atan2(gy, gx), k = Math.hypot(gx, gy);
        g[p] = k;
        cs[p] = k * Math.cos(a);
        sn[p] = k * Math.sin(a);
      }
    const suave = 0.07 * u, C = desenfocar(cs, w, h, suave), S = desenfocar(sn, w, h, suave), G = desenfocar(g, w, h, suave);
    const angulo = (p: number) => 0.5 * Math.atan2(S[p]!, C[p]!), claro = (p: number) => Math.hypot(C[p]!, S[p]!) / (G[p]! + 1e-6);
    const hecho = new Uint8Array(n);
    for (let p = 0; p < n; p++) hecho[p] = M[p] ? 0 : 1;
    const alcance = 0.55 * u, grueso = Math.max(1, Math.round(sep * 0.72)) / 2;
    const en = (x: number, y: number) => {
      const X = Math.round(x), Y = Math.round(y);
      return X < 0 || Y < 0 || X >= w || Y >= h ? -1 : Y * w + X;
    };

    /** Un punto por el que pasa el hilo, y el ángulo del hilo de junto (NaN si es el primero). */
    type Paso = [x: number, y: number, antes: number];
    /** Cose un hilo que pasa por ahí sin salir de K. Devuelve por dónde sigue la columna, de los dos lados. */
    const cose = ([x, y, antes]: Paso, K: Mascara, tapa: boolean): [Paso, Paso] | null => {
      const aqui = en(x, y), a = angulo(aqui), ex = Math.cos(a), ey = Math.sin(a);
      // Donde se junta con otro trazo, éste termina: el hilo quedaría atravesado, a medio girar. En una punta no gira, y sigue hasta el final.
      if (!tapa && claro(aqui) < CLARO && !(Math.abs(Math.sin(a - antes)) < GIRO)) return null;
      const largo = (s: number) => {
        let r = 0;
        for (; r < alcance; r += 0.5) {
          const p = en(x + s * r * ex, y + s * r * ey);
          if (p < 0 || !K[p]) break;
        }
        return r;
      };
      let l0 = largo(-1), l1 = largo(1), ancho = 0;
      const recorre = (f: (p: number) => void) => {
        const pasos = Math.max(3, Math.floor(l0 + l1));
        for (let i = 0; i < pasos; i++) {
          const r = -l0 + ((l0 + l1) * i) / (pasos - 1), p = en(x + r * ex, y + r * ey);
          if (p >= 0) f(p);
        }
        return pasos;
      };
      recorre((p) => { if (D[p]! > ancho) ancho = D[p]!; });
      const tope = 1.2 * ancho;
      // En los cruces el hilo no se mete por el otro trazo.
      if (l0 + l1 > 2 * tope) [l0, l1] = [Math.min(l0, Math.max(tope, 2 * tope - l1)), Math.min(l1, Math.max(tope, 2 * tope - l0))];
      if (l0 + l1 < FINITO * u) {
        if (tapa || ancho < 1) return null;
        l0 = l1 = (FINITO * u) / 2; // un trazo más fino que el hilo se cose del ancho del hilo
      }
      if (!tapa) {
        let ya = 0;
        const pasos = recorre((p) => { ya += hecho[p]!; });
        if (ya > pasos * 0.3) return null;
      }
      const ax = x - ex * l0, ay = y - ey * l0, bx = x + ex * l1, by = y + ey * l1;
      capsula(ax, ay, bx, by, grueso, w, h, (px, py) => { hecho[py * w + px] = 1; });
      const z0 = (0.006 + Math.abs(this.normal()) * 0.004) * u, z1 = (0.006 + Math.abs(this.normal()) * 0.004) * u;
      this.tramo(
        (ax - ex * z0 + ox + 0.5) * FINO, (ay - ey * z0 + oy + 0.5) * FINO, (bx + ex * z1 + ox + 0.5) * FINO, (by + ey * z1 + oy + 0.5) * FINO,
        base - (tapa ? 0.007 : 0), Math.min((0.16 * (l0 + l1)) / u, 0.03), this.azar(),
      );
      const mx = (ax + bx) / 2, my = (ay + by) / 2;
      return [[mx - ey * sep, my + ex * sep, a], [mx + ey * sep, my - ex * sep, a]];
    };
    const seguir = (desde: number, K: Mascara, tapa: boolean) => {
      const cola: Paso[] = [[desde % w, Math.floor(desde / w), NaN]];
      for (const paso of cola) {
        const p = en(paso[0], paso[1]);
        if (p < 0 || hecho[p]) continue;
        const s = cose(paso, K, tapa);
        if (s) cola.push(...s);
        else hecho[p] = 1;
      }
    };

    // Cada trazo empieza donde su dirección es más clara y avanza hilo junto a hilo. El siguiente, lejos de lo ya cosido.
    const nota = new Float32Array(n), inicios: number[] = [], R = Math.ceil(1.6 * sep);
    for (let p = 0; p < n; p++) {
      if (!M[p] || !esCresta(D, p, w, h)) continue;
      nota[p] = claro(p) * Math.min(D[p]!, 0.1 * u);
      inicios.push(p);
    }
    inicios.sort((a, b) => nota[b]! - nota[a]!);
    const libre = (p: number) => {
      const x = p % w, y = (p - x) / w;
      for (let Y = Math.max(0, y - R); Y <= Math.min(h - 1, y + R); Y++)
        for (let X = Math.max(0, x - R); X <= Math.min(w - 1, x + R); X++) if (M[Y * w + X] && hecho[Y * w + X]) return false;
      return true;
    };
    for (const p of inicios) if (libre(p)) seguir(p, M, false);
    // Luego, por debajo, lo que quedó sin cubrir en esquinas y cruces.
    for (let vuelta = 0; vuelta < 14; vuelta++) {
      const falta = new Uint8Array(n);
      for (let p = 0; p < n; p++) falta[p] = hecho[p] ? 0 : 1;
      const f = cercania(hecho, w, h).d, huecos: number[] = [];
      for (let p = 0; p < n; p++) if (f[p]! >= 0.3 * sep && falta[p] && esCresta(f, p, w, h)) huecos.push(p);
      if (!huecos.length) break;
      huecos.sort((a, b) => f[b]! - f[a]!);
      const K = crecer(falta, w, h, 2.5);
      for (let p = 0; p < n; p++) K[p] = K[p]! & M[p]!;
      for (const p of huecos) if (!hecho[p]) seguir(p, K, true);
    }
  }

  /** Inclinación, altura y color de lo bordado, al tamaño normal. */
  terminar(forma: Mascara, original: Dibujo, colores: Color[]): Bordado {
    const { w, h, W, H, U } = this, N = W * H, Z = new Float32Array(N);
    for (let p = 0; p < N; p++) Z[p] = this.Z[p]! < -0.5 ? -0.006 : this.Z[p]!;
    const liso = desenfocar(Z, W, H, 0.8), hondo = desenfocar(liso, W, H, 0.03 * U);
    const r = new Float32Array(N), g = new Float32Array(N), b = new Float32Array(N), k = U / 8;
    for (let y = 0; y < H; y++) {
      const a = (y > 0 ? y - 1 : 0) * W, c = y * W, e = (y < H - 1 ? y + 1 : y) * W;
      for (let x = 0; x < W; x++) {
        const i = x > 0 ? x - 1 : 0, j = x < W - 1 ? x + 1 : x, p = c + x;
        if (!forma[(y >> 1) * w + (x >> 1)] && !this.corrido[p]) continue;
        const gx = (liso[a + j]! + 2 * liso[c + j]! + liso[e + j]! - liso[a + i]! - 2 * liso[c + i]! - liso[e + i]!) * k;
        const gy = -(liso[e + i]! + 2 * liso[e + x]! + liso[e + j]! - liso[a + i]! - 2 * liso[a + x]! - liso[a + j]!) * k;
        const l = 1 / Math.sqrt(1 + gx * gx + gy * gy);
        r[p] = gx * l;
        g[p] = gy * l;
        b[p] = this.lomo[p]! * (1 - 0.5 * Math.max(0, Math.min(1, (hondo[p]! - liso[p]!) / 0.02)));
      }
    }
    const [R, G, B] = [r, g, b].map((q) => ajustar(q, W, H, w, h)) as [Float32Array, Float32Array, Float32Array];
    const puntadas = new Uint8Array(w * h * 4), color = new Uint8Array(w * h * 4), opaco = new Uint8Array(w * h);
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const i = y * w + x, p = i * 4;
        puntadas[p] = Math.round((0.5 - 0.5 * R[i]!) * 255);
        puntadas[p + 1] = Math.round((0.5 - 0.5 * G[i]!) * 255);
        puntadas[p + 2] = Math.round(Math.max(0, Math.min(1, B[i]!)) * 255);
        puntadas[p + 3] = 255;
        // El color del píxel es el de los hilos que caen en él.
        let cr = 0, cg = 0, cb = 0, n = 0, tapa = 0;
        for (let j = 0; j < FINO * FINO; j++) {
          const q = (y * FINO + (j >> 1)) * W + x * FINO + (j & 1), hilo = this.de[q]!;
          tapa += this.corrido[q]!;
          if (hilo === 255) continue;
          const c = colores[hilo]!, t = this.tono[q]! / 128;
          cr += c[0] * t;
          cg += c[1] * t;
          cb += c[2] * t;
          n++;
        }
        if (n) color.set([Math.min(255, cr / n), Math.min(255, cg / n), Math.min(255, cb / n), 255], p);
        else if (original.datos[p + 3]) color.set(original.datos.subarray(p, p + 3), p);
        opaco[i] = Math.max(original.datos[p + 3]!, (255 * tapa) / (FINO * FINO));
      }
    const pintado = extender({ ancho: w, alto: h, datos: color });
    for (let i = 0; i < w * h; i++) pintado.datos[i * 4 + 3] = opaco[i]!;
    return { puntadas: { ancho: w, alto: h, datos: puntadas }, color: pintado };
  }
}

/** ¿Es de los puntos más metidos de su vecindad? */
function esCresta(d: Float32Array, p: number, w: number, h: number): boolean {
  const x = p % w, y = (p - x) / w, v = d[p]! + 0.3;
  for (let Y = Math.max(0, y - 2); Y <= Math.min(h - 1, y + 2); Y++)
    for (let X = Math.max(0, x - 2); X <= Math.min(w - 1, x + 2); X++) if (d[Y * w + X]! > v) return false;
  return true;
}
