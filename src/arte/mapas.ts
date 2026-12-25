/**
 * Operaciones sobre mapas de píxeles (filas de arriba hacia abajo). Sin DOM ni dependencias:
 * corren igual en el navegador, en un worker y en las pruebas.
 */

export type Mascara = Uint8Array;

/** Distancia exacta (px) de cada punto al punto marcado más cercano, y cuál es. Sin marcas: Infinity y -1. */
export function cercania(marca: ArrayLike<number>, w: number, h: number): { d: Float32Array; i: Int32Array } {
  const LEJOS = 1e7, n = w * h;
  const g = new Float64Array(n), fila = new Int32Array(n).fill(-1);
  for (let x = 0; x < w; x++) {
    let ultima = -1;
    for (let y = 0, p = x; y < h; y++, p += w) {
      if (marca[p]) ultima = y;
      fila[p] = ultima;
      g[p] = ultima < 0 ? LEJOS : y - ultima;
    }
    ultima = -1;
    for (let y = h - 1, p = (h - 1) * w + x; y >= 0; y--, p -= w) {
      if (marca[p]) ultima = y;
      if (ultima >= 0 && ultima - y < g[p]!) {
        g[p] = ultima - y;
        fila[p] = ultima;
      }
    }
  }
  const d = new Float32Array(n), i = new Int32Array(n);
  const s = new Int32Array(w), t = new Int32Array(w);
  for (let y = 0; y < h; y++) {
    const b = y * w;
    let q = 0;
    s[0] = t[0] = 0;
    for (let u = 1; u < w; u++) {
      const gu = g[b + u]! * g[b + u]!;
      while (q >= 0) {
        const k = s[q]!, tq = t[q]!, gk = g[b + k]!;
        if ((tq - k) * (tq - k) + gk * gk > (tq - u) * (tq - u) + gu) q--;
        else break;
      }
      if (q < 0) {
        q = 0;
        s[0] = u;
        t[0] = 0;
      } else {
        const k = s[q]!, gk = g[b + k]!;
        const corte = 1 + Math.floor((u * u - k * k + gu - gk * gk) / (2 * (u - k)));
        if (corte < w) {
          q++;
          s[q] = u;
          t[q] = corte;
        }
      }
    }
    for (let u = w - 1; u >= 0; u--) {
      const k = s[q]!, gk = g[b + k]!, r = fila[b + k]!;
      if (r < 0) {
        d[b + u] = Infinity;
        i[b + u] = -1;
      } else {
        d[b + u] = Math.sqrt((u - k) * (u - k) + gk * gk);
        i[b + u] = r * w + k;
      }
      if (u === t[q]) q--;
    }
  }
  return { d, i };
}

/** Puntos a `r` píxeles o menos de la máscara. */
export function crecer(m: Mascara, w: number, h: number, r: number): Mascara {
  const { d } = cercania(m, w, h), s = new Uint8Array(m.length);
  for (let p = 0; p < s.length; p++) s[p] = d[p]! <= r ? 1 : 0;
  return s;
}

/** Distancia de cada punto marcado a la orilla de la máscara. El borde de la imagen también es orilla. */
export function adentro(m: Mascara, w: number, h: number): Float32Array {
  // Un marco vacío alrededor hace de orilla.
  const W = w + 2, H = h + 2, fuera = new Uint8Array(W * H).fill(1);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) fuera[(y + 1) * W + x + 1] = m[y * w + x] ? 0 : 1;
  const { d } = cercania(fuera, W, H), s = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) s[y * w + x] = d[(y + 1) * W + x + 1]!;
  return s;
}

/** Quita de la máscara todo lo más angosto que 2·r, sin mover el resto. */
export function abrir(m: Mascara, w: number, h: number, r: number): Mascara {
  const d = adentro(m, w, h), flaco = new Uint8Array(m.length);
  for (let p = 0; p < flaco.length; p++) flaco[p] = d[p]! > r ? 1 : 0;
  const s = crecer(flaco, w, h, r);
  for (let p = 0; p < s.length; p++) s[p] = s[p]! & m[p]!;
  return s;
}

/**
 * Lo que queda de cada color al quitarle todo lo más angosto que 2·r (1 = se queda), más lo suyo que esté a `holgura` de ahí.
 * Es `abrir` con todos los colores de una vez: con radios de pocos píxeles sólo hay que ver las orillas. 255 = afuera.
 */
export function abrirColores(e: Uint8Array, w: number, h: number, r: (color: number) => number, holgura = 0): Mascara {
  const radio = Array.from({ length: 256 }, (_, c) => (c === 255 ? 0 : r(c))), k = Math.ceil(Math.max(...e.reduce((s, c) => s.add(radio[c]!), new Set([0]))) + holgura) + 1;
  // Con un marco de afuera alrededor no hay que cuidar los bordes.
  const W = w + 2 * k, H = h + 2 * k, E = new Uint8Array(W * H).fill(255), nucleo = new Uint8Array(W * H), s = new Uint8Array(W * H), sale = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) E.set(e.subarray(y * w, (y + 1) * w), (y + k) * W + k);
  for (let p = 0; p < E.length; p++) nucleo[p] = E[p] === 255 ? 0 : 1;
  const disco: [salto: number, lejos: number][] = [];
  for (let y = 1 - k; y < k; y++) for (let x = 1 - k; x < k; x++) disco.push([y * W + x, Math.hypot(x, y)]);
  const enOrilla = (m: Uint8Array, p: number) => m[p - 1] !== m[p] || m[p + 1] !== m[p] || m[p - W] !== m[p] || m[p + W] !== m[p];
  for (let y = k - 1; y <= h + k; y++)
    for (let x = k - 1, p = y * W + x; x <= w + k; x++, p++)
      if (enOrilla(E, p)) for (const [o, l] of disco) if (E[p + o] !== E[p] && l <= radio[E[p + o]!]!) nucleo[p + o] = 0;
  for (let y = k; y < h + k; y++)
    for (let x = k, p = y * W + x; x < w + k; x++, p++) {
      if (!nucleo[p]) continue;
      s[p] = 1;
      if (enOrilla(nucleo, p)) for (const [o, l] of disco) if (E[p + o] === E[p] && l <= radio[E[p]!]! + holgura) s[p + o] = 1;
    }
  for (let y = 0; y < h; y++) sale.set(s.subarray((y + k) * W + k, (y + k) * W + k + w), y * w);
  return sale;
}

/** Adelgaza la máscara hasta dejar líneas de un píxel, sin romperlas (Guo y Hall, 1989). */
export function esqueleto(m: Mascara, w: number, h: number): Mascara {
  const s = m.slice();
  let vivos: number[] = [];
  for (let p = 0; p < s.length; p++) if (s[p]) vivos.push(p);
  for (let quitados = 1; quitados; vivos = vivos.filter((p) => s[p])) {
    quitados = 0;
    for (const vuelta of [0, 1]) {
      const fuera: number[] = [];
      for (const p of vivos) {
        if (!s[p]) continue;
        const [n, ne, e, se, a, so, o, no] = alrededor(p, w, h).map((q) => (q < 0 ? 0 : s[q]!)) as [number, number, number, number, number, number, number, number];
        const cruces = ((n ^ 1) & (ne | e)) + ((e ^ 1) & (se | a)) + ((a ^ 1) & (so | o)) + ((o ^ 1) & (no | n));
        const pares = Math.min((no | n) + (ne | e) + (se | a) + (so | o), (n | ne) + (e | se) + (a | so) + (o | no));
        if (cruces === 1 && pares >= 2 && pares <= 3 && !(vuelta ? (n | ne | (se ^ 1)) & e : (a | so | (no ^ 1)) & o)) fuera.push(p);
      }
      for (const p of fuera) s[p] = 0;
      quitados += fuera.length;
    }
  }
  return s;
}

/** Los ocho píxeles de alrededor, desde arriba y como las manecillas del reloj; -1 si se sale. */
function alrededor(p: number, w: number, h: number): number[] {
  const x = p % w, y = (p - x) / w, izq = x > 0, der = x < w - 1, arr = y > 0, aba = y < h - 1;
  return [
    arr ? p - w : -1, arr && der ? p - w + 1 : -1, der ? p + 1 : -1, aba && der ? p + w + 1 : -1,
    aba ? p + w : -1, aba && izq ? p + w - 1 : -1, izq ? p - 1 : -1, arr && izq ? p - w - 1 : -1,
  ];
}

/** Recorre las líneas de un esqueleto, punto por punto. En los cruces sigue derecho; una línea cerrada termina donde empezó. */
export function caminos(s: Mascara, w: number, h: number): [number, number][][] {
  const libre = s.slice(), puntas: number[] = [], otros: number[] = [], salida: [number, number][][] = [];
  for (let p = 0; p < s.length; p++) if (s[p]) (alrededor(p, w, h).filter((q) => s[q]).length < 2 ? puntas : otros).push(p);
  const seguir = (c: number[]) => {
    for (;;) {
      const p = c[c.length - 1]!, antes = c[Math.max(0, c.length - 6)]!, hx = (p % w) - (antes % w), hy = Math.floor(p / w) - Math.floor(antes / w);
      let mejor = -1, nota = -Infinity;
      for (const q of alrededor(p, w, h)) {
        if (q < 0 || !libre[q]) continue;
        const dx = (q % w) - (p % w), dy = Math.floor(q / w) - Math.floor(p / w), v = (dx * hx + dy * hy) / Math.hypot(dx, dy) - 0.01 * Math.hypot(dx, dy);
        if (v > nota) {
          nota = v;
          mejor = q;
        }
      }
      if (mejor < 0) return;
      libre[mejor] = 0;
      c.push(mejor);
    }
  };
  for (const p of [...puntas, ...otros]) {
    if (!libre[p]) continue;
    libre[p] = 0;
    const c = [p];
    seguir(c);
    if (c.length > 8 && alrededor(p, w, h).includes(c[c.length - 1]!)) c.push(p);
    else seguir(c.reverse()); // empezó a media línea: falta el otro lado
    salida.push(c.map((q) => [q % w, Math.floor(q / w)]));
  }
  return salida;
}

export interface Componentes {
  /** 0 = nada; 1… = número de pieza. */
  etiqueta: Int32Array;
  /** Por pieza (la 0 no se usa): área y caja x0, y0, x1, y1 (inclusive). */
  area: number[];
  caja: [number, number, number, number][];
}

/** Piezas separadas: píxeles juntos con el mismo número, 0 = nada. `diagonal`: dos que sólo se tocan en la esquina son de la misma. */
export function componentes(m: ArrayLike<number>, w: number, h: number, diagonal = false): Componentes {
  const etiqueta = new Int32Array(w * h), pila = new Int32Array(w * h);
  const area = [0], caja: Componentes['caja'] = [[0, 0, 0, 0]];
  for (let p0 = 0; p0 < etiqueta.length; p0++) {
    if (!m[p0] || etiqueta[p0]) continue;
    const n = area.length;
    let cuantos = 0, tope = 0, x0 = w, y0 = h, x1 = 0, y1 = 0;
    pila[tope++] = p0;
    etiqueta[p0] = n;
    while (tope) {
      const p = pila[--tope]!, x = p % w, y = (p - x) / w;
      cuantos++;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
      for (let oy = -1; oy <= 1; oy++)
        for (let ox = -1; ox <= 1; ox++) {
          if ((!ox && !oy) || (!diagonal && ox && oy)) continue;
          const X = x + ox, Y = y + oy;
          if (X < 0 || Y < 0 || X >= w || Y >= h) continue;
          const q = Y * w + X;
          if (m[q] === m[p0] && !etiqueta[q]) {
            etiqueta[q] = n;
            pila[tope++] = q;
          }
        }
    }
    area.push(cuantos);
    caja.push([x0, y0, x1, y1]);
  }
  return { etiqueta, area, caja };
}

const tope = (v: number, n: number) => (v < 0 ? 0 : v >= n ? n - 1 : v);

/** Desenfoque gaussiano. Las orillas repiten su último valor. */
export function desenfocar(a: Float32Array, w: number, h: number, sigma: number): Float32Array {
  if (!(sigma > 0.05)) return a.slice();
  if (sigma < 3) return gauss(a, w, h, sigma);
  // Tres promedios seguidos imitan una gaussiana y cuestan lo mismo con cualquier radio.
  let s = a;
  const r = Math.max(1, Math.round((Math.sqrt((12 * sigma * sigma) / 3 + 1) - 1) / 2));
  for (let k = 0; k < 3; k++) s = promedio(s, w, h, r);
  return s;
}

function gauss(a: Float32Array, w: number, h: number, sigma: number): Float32Array {
  const r = Math.ceil(sigma * 3), k = new Float32Array(2 * r + 1);
  let total = 0;
  for (let i = -r; i <= r; i++) total += k[i + r] = Math.exp((-i * i) / (2 * sigma * sigma));
  for (let i = 0; i < k.length; i++) k[i]! /= total;
  const m = new Float32Array(a.length), s = new Float32Array(a.length);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      let v = 0;
      if (x >= r && x < w - r) for (let i = -r, p = y * w + x - r; i <= r; i++, p++) v += a[p]! * k[i + r]!;
      else for (let i = -r; i <= r; i++) v += a[y * w + tope(x + i, w)]! * k[i + r]!;
      m[y * w + x] = v;
    }
  for (let y = 0; y < h; y++)
    for (let i = -r; i <= r; i++) {
      const f = tope(y + i, h) * w, o = y * w, c = k[i + r]!;
      for (let x = 0; x < w; x++) s[o + x]! += m[f + x]! * c;
    }
  return s;
}

function promedio(a: Float32Array, w: number, h: number, r: number): Float32Array {
  const m = new Float32Array(a.length), s = new Float32Array(a.length), n = 2 * r + 1;
  for (let y = 0; y < h; y++) {
    const b = y * w;
    let v = 0;
    for (let i = -r; i <= r; i++) v += a[b + tope(i, w)]!;
    for (let x = 0; x < w; x++) {
      m[b + x] = v / n;
      v += a[b + tope(x + r + 1, w)]! - a[b + tope(x - r, w)]!;
    }
  }
  const col = new Float64Array(w);
  for (let i = -r; i <= r; i++) for (let x = 0, f = tope(i, h) * w; x < w; x++) col[x]! += m[f + x]!;
  for (let y = 0; y < h; y++) {
    const b = y * w, mas = tope(y + r + 1, h) * w, menos = tope(y - r, h) * w;
    for (let x = 0; x < w; x++) {
      s[b + x] = col[x]! / n;
      col[x]! += m[mas + x]! - m[menos + x]!;
    }
  }
  return s;
}

/** Cambia de tamaño: promedia el área al reducir e interpola al ampliar. */
export function ajustar(a: Float32Array, w: number, h: number, W: number, H: number): Float32Array {
  if (w === W && h === H) return a.slice();
  const px = pesos(w, W), py = pesos(h, H);
  const m = new Float32Array(W * h), s = new Float32Array(W * H);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < W; x++) {
      let v = 0;
      for (let i = px.desde[x]!, k = px.inicio[x]!; k < px.inicio[x + 1]!; i++, k++) v += a[y * w + i]! * px.peso[k]!;
      m[y * W + x] = v;
    }
  for (let y = 0; y < H; y++)
    for (let i = py.desde[y]!, k = py.inicio[y]!; k < py.inicio[y + 1]!; i++, k++) {
      const c = py.peso[k]!, b = i * W, o = y * W;
      for (let x = 0; x < W; x++) s[o + x]! += m[b + x]! * c;
    }
  return s;
}

/** Qué muestras de un eje de `n` forman cada una de las `N` nuevas, y con qué peso. */
function pesos(n: number, N: number) {
  const paso = n / N, desde = new Int32Array(N), inicio = new Int32Array(N + 1), peso: number[] = [];
  for (let j = 0; j < N; j++) {
    inicio[j] = peso.length;
    if (paso > 1) {
      const a = j * paso, b = a + paso, i0 = Math.floor(a), i1 = Math.min(n, Math.ceil(b - 1e-9));
      desde[j] = i0;
      for (let i = i0; i < i1; i++) peso.push((Math.min(b, i + 1) - Math.max(a, i)) / paso);
    } else {
      const c = Math.max(0, Math.min(n - 1, (j + 0.5) * paso - 0.5)), i = Math.min(n - 1, Math.floor(c)), f = c - i;
      desde[j] = i;
      peso.push(1 - f);
      if (f > 0) peso.push(f);
    }
  }
  inicio[N] = peso.length;
  return { desde, inicio, peso };
}
