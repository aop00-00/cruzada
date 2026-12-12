/**
 * Genera las capas PROVISIONALES del molde de agujeta a partir de
 * referencia/mapa-zonas.webp (el mapa técnico de color con las 12 zonas).
 *
 * Por qué del mapa y no del render blanco: son dos renders distintos y no
 * coinciden píxel a píxel. Sacando zonas, sombras y brillos de la misma imagen
 * todo queda alineado. El volumen de cada zona se obtiene normalizando el
 * brillo de su color original (ver DECISIONES.md).
 *
 * Uso:  npm run molde:provisional
 * Salida: public/moldes/agujeta/{dorso,palma}/{base,shading,highlights,zones,fixed}.png
 *         (2048 px de alto) y la misma estructura en {vista}/1024/ (vista previa).
 *
 * Este script es una herramienta de taller: las coordenadas de abajo describen
 * la imagen de referencia, no el guante. La app nunca las usa.
 */
import { createCanvas, loadImage, type Canvas } from '@napi-rs/canvas';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const MAPA = join(ROOT, 'referencia/mapa-zonas.webp');
const MOLDE_DIR = join(ROOT, 'public/moldes/agujeta');

type Zid =
  | 'dorso' | 'muneca' | 'ribete' | 'pulgar-exterior' | 'pulgar-interior' | 'ribete-pulgar'
  | 'palma-izquierda' | 'palma-derecha' | 'agujetas' | 'espada' | 'logo-curvatura' | 'cruz-logo-dorso';

/** Tono (0-1) y saturación típicos de cada zona cromática en el mapa. */
const REF: Partial<Record<Zid, [number, number]>> = {
  dorso: [0.99, 0.82],
  muneca: [0.54, 0.94],
  'pulgar-exterior': [0.79, 0.9],
  'pulgar-interior': [0.93, 0.54],
  'ribete-pulgar': [0.34, 0.99],
  'palma-izquierda': [0.08, 0.55],
  'palma-derecha': [0.49, 0.97],
  espada: [0.08, 0.95],
  'logo-curvatura': [0.13, 0.95],
  'cruz-logo-dorso': [0.6, 0.9],
};

interface Circulo { x: number; y: number }
interface Linea { x1: number; y1: number; x2: number; y2: number }
interface VistaCfg {
  id: 'dorso' | 'palma';
  recorte: { x: number; y: number; w: number; h: number };
  cromaticas: Zid[];
  oscura: Zid | null; // zona para píxeles negros
  clara: Zid | null; // zona para píxeles blancos (null = se funden con el vecino)
  /** Zonas donde lo blanco/negro es impresión fija (logo, etiqueta de goma). */
  exclusiones: { cx: number; cy: number; rx: number; ry: number; rect?: boolean }[];
  etiquetas: Circulo[];
  lineas: Linea[];
  /**
   * Rectángulos (coordenadas del mapa) donde sólo se permiten ciertas zonas.
   * Fuera de ellos, las zonas gráficas (logo, espada, cruz) no existen. Evita
   * que el antialias de un logo amarillo sobre rojo se lea como "naranja".
   */
  regiones: { x1: number; y1: number; x2: number; y2: number; zonas: Zid[] }[];
}

/** Elementos de marca: sus letras son piezas pequeñas que no hay que limpiar. */
const GRAFICAS = new Set<Zid>(['espada', 'logo-curvatura', 'cruz-logo-dorso']);

/** Brillo medio de la sombra de cada zona tras igualar. */
const BRILLO_MEDIO = 0.86;

const PANEL_Y = 178;
const CORTE_PISO = 1090; // debajo de esto sólo hay reflejo del piso

const VISTAS: VistaCfg[] = [
  {
    id: 'dorso',
    recorte: { x: 34, y: PANEL_Y, w: 508, h: 970 },
    cromaticas: ['dorso', 'muneca', 'pulgar-exterior', 'cruz-logo-dorso'],
    oscura: 'ribete',
    clara: null,
    exclusiones: [
      { cx: 281, cy: 492, rx: 132, ry: 132, rect: true }, // logo del caballero
      { cx: 279, cy: 932, rx: 138, ry: 72 }, // etiqueta ovalada de goma
    ],
    etiquetas: [
      { x: 281, y: 278 }, { x: 502, y: 498 }, { x: 368, y: 665 }, { x: 279, y: 826 }, { x: 279, y: 1113 },
    ],
    regiones: [{ x1: 149, y1: 360, x2: 413, y2: 624, zonas: ['cruz-logo-dorso', 'dorso'] }],
    lineas: [
      { x1: 281, y1: 590, x2: 368, y2: 665 },
      { x1: 280, y1: 1072, x2: 279, y2: 1113 },
    ],
  },
  {
    id: 'palma',
    recorte: { x: 542, y: PANEL_Y, w: 476, h: 970 },
    cromaticas: ['dorso', 'pulgar-exterior', 'pulgar-interior', 'ribete-pulgar', 'palma-izquierda', 'palma-derecha', 'espada', 'logo-curvatura'],
    oscura: 'ribete',
    clara: 'agujetas',
    exclusiones: [],
    etiquetas: [
      { x: 722, y: 277 }, { x: 826, y: 325 }, { x: 721, y: 572 }, { x: 948, y: 488 }, { x: 868, y: 567 },
      { x: 804, y: 689 }, { x: 614, y: 717 }, { x: 960, y: 757 }, { x: 625, y: 917 }, { x: 950, y: 916 },
      { x: 790, y: 1113 },
    ],
    regiones: [
      { x1: 640, y1: 335, x2: 805, y2: 425, zonas: ['logo-curvatura', 'dorso'] },
      { x1: 805, y1: 740, x2: 870, y2: 1040, zonas: ['espada', 'palma-derecha'] },
    ],
    lineas: [
      { x1: 787, y1: 365, x2: 826, y2: 325 },
      { x1: 885, y1: 728, x2: 960, y2: 757 },
      { x1: 625, y1: 917, x2: 730, y2: 919 },
      { x1: 836, y1: 916, x2: 950, y2: 916 },
      { x1: 790, y1: 1072, x2: 790, y2: 1113 },
    ],
  },
];

// Clases de píxel
const FONDO = -1;
const FIJO = -2;
const DESCONOCIDO = -3;

function hsv(r: number, g: number, b: number): [number, number, number] {
  const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
  let h = 0;
  if (d > 0) {
    if (max === r) h = ((g - b) / d) % 6;
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h /= 6;
    if (h < 0) h += 1;
  }
  return [h, max === 0 ? 0 : d / max, max / 255];
}

function percentil(vals: number[], p: number): number {
  if (vals.length === 0) return 1;
  const s = [...vals].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.floor(p * s.length))]!;
}

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);

async function procesarVista(cfg: VistaCfg, mapa: Awaited<ReturnType<typeof loadImage>>, zonas: { id: Zid; colorId: string }[]) {
  const { x: ox, y: oy, w, h } = cfg.recorte;
  const src = createCanvas(w, h);
  const sctx = src.getContext('2d');
  sctx.drawImage(mapa, -ox, -oy);
  const px = sctx.getImageData(0, 0, w, h).data;
  const N = w * h;
  const zIdx = new Map<Zid, number>(zonas.map((z, i) => [z.id, i]));
  const cls = new Int16Array(N); // >=0 índice de zona; <0 clases especiales
  const H = new Float32Array(N), S = new Float32Array(N), V = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    const [hh, ss, vv] = hsv(px[i * 4]!, px[i * 4 + 1]!, px[i * 4 + 2]!);
    H[i] = hh; S[i] = ss; V[i] = vv;
  }

  // 1. Fondo: relleno desde el borde sobre píxeles gris claro poco saturados.
  const esFondo = (i: number) => S[i]! < 0.09 && V[i]! > 0.8;
  const visit = new Uint8Array(N);
  const pila: number[] = [];
  for (let x = 0; x < w; x++) { pila.push(x, (h - 1) * w + x); }
  for (let y = 0; y < h; y++) { pila.push(y * w, y * w + w - 1); }
  for (let y = CORTE_PISO - oy; y < h; y++) for (let x = 0; x < w; x++) { visit[y * w + x] = 1; cls[y * w + x] = FONDO; }
  while (pila.length) {
    const i = pila.pop()!;
    if (visit[i]) continue;
    if (!esFondo(i)) continue;
    visit[i] = 1; cls[i] = FONDO;
    const x = i % w, y = (i / w) | 0;
    if (x > 0) pila.push(i - 1);
    if (x < w - 1) pila.push(i + 1);
    if (y > 0) pila.push(i - w);
    if (y < h - 1) pila.push(i + w);
  }
  // Quita el halo claro del contorno (3 pasadas).
  for (let pass = 0; pass < 3; pass++) {
    const quitar: number[] = [];
    for (let i = 0; i < N; i++) {
      if (cls[i] === FONDO) continue;
      if (!(S[i]! < 0.2 && V[i]! > 0.55)) continue;
      const x = i % w, y = (i / w) | 0;
      if ((x > 0 && cls[i - 1] === FONDO) || (x < w - 1 && cls[i + 1] === FONDO) || (y > 0 && cls[i - w] === FONDO) || (y < h - 1 && cls[i + w] === FONDO)) quitar.push(i);
    }
    for (const i of quitar) cls[i] = FONDO;
  }

  // 2. Etiquetas numeradas y líneas guía → desconocido (se rellenan después).
  const marca = (cx: number, cy: number, r: number) => {
    for (let y = Math.floor(cy - r); y <= cy + r; y++) for (let x = Math.floor(cx - r); x <= cx + r; x++) {
      if (x < 0 || y < 0 || x >= w || y >= h) continue;
      if ((x - cx) ** 2 + (y - cy) ** 2 <= r * r) cls[y * w + x] = DESCONOCIDO;
    }
  };
  for (const c of cfg.etiquetas) marca(c.x - ox, c.y - oy, 21);
  for (const l of cfg.lineas) {
    const pasos = Math.ceil(Math.hypot(l.x2 - l.x1, l.y2 - l.y1));
    for (let s = 0; s <= pasos; s++) {
      const t = s / pasos;
      marca(l.x1 - ox + (l.x2 - l.x1) * t, l.y1 - oy + (l.y2 - l.y1) * t, 5);
    }
    marca(l.x1 - ox, l.y1 - oy, 7); // punto donde termina la línea guía
  }

  const enExclusion = (x: number, y: number) => cfg.exclusiones.some((e) => {
    const dx = (x + ox - e.cx) / e.rx, dy = (y + oy - e.cy) / e.ry;
    return e.rect ? Math.abs(dx) <= 1 && Math.abs(dy) <= 1 : dx * dx + dy * dy <= 1;
  });

  // 3. Clasificación.
  const SIN_ZONA = -4; // claro sin zona (se funde con el vecino)
  for (let i = 0; i < N; i++) {
    if (cls[i] === FONDO || cls[i] === DESCONOCIDO) continue;
    const x = i % w, y = (i / w) | 0;
    const acrom = S[i]! < 0.2 || V[i]! < 0.1;
    if (acrom) {
      if (enExclusion(x, y)) { cls[i] = FIJO; continue; }
      const oscuro = V[i]! < 0.45;
      const z = oscuro ? cfg.oscura : cfg.clara;
      cls[i] = z ? zIdx.get(z)! : SIN_ZONA;
      continue;
    }
    const region = cfg.regiones.find((r) => x + ox >= r.x1 && x + ox <= r.x2 && y + oy >= r.y1 && y + oy <= r.y2);
    const candidatas = region ? region.zonas : cfg.cromaticas.filter((z) => !GRAFICAS.has(z));
    let mejor = -1, md = Infinity;
    for (const z of candidatas) {
      const [rh, rs] = REF[z]!;
      let dh = Math.abs(H[i]! - rh); if (dh > 0.5) dh = 1 - dh;
      const d = (dh * 8) ** 2 + (S[i]! - rs) ** 2;
      if (d < md) { md = d; mejor = zIdx.get(z)!; }
    }
    cls[i] = mejor;
  }

  // 4. Limpieza de componentes pequeñas.
  const comp = new Int32Array(N).fill(-1);
  const comps: { clase: number; px: number[] }[] = [];
  for (let i = 0; i < N; i++) {
    if (comp[i] !== -1 || cls[i]! < 0 && cls[i] !== SIN_ZONA) continue;
    const c = cls[i]!; const lista: number[] = []; const st = [i]; comp[i] = comps.length;
    while (st.length) {
      const j = st.pop()!; lista.push(j);
      const x = j % w, y = (j / w) | 0;
      for (const k of [x > 0 ? j - 1 : -1, x < w - 1 ? j + 1 : -1, y > 0 ? j - w : -1, y < h - 1 ? j + w : -1]) {
        if (k >= 0 && comp[k] === -1 && cls[k] === c) { comp[k] = comps.length; st.push(k); }
      }
    }
    comps.push({ clase: c, px: lista });
  }
  const oscuraIdx = cfg.oscura ? zIdx.get(cfg.oscura)! : -99;
  for (const c of comps) {
    const n = c.px.length;
    if (c.clase === SIN_ZONA || n < 400) {
      if (c.clase === oscuraIdx && n >= 18 && n < 400) {
        // Ojillos de ventilación: impresión fija.
        for (const j of c.px) cls[j] = FIJO;
      } else if (c.clase === SIN_ZONA || n < (GRAFICAS.has(zonas[c.clase]?.id as Zid) ? 6 : 40) || (c.clase === oscuraIdx && n < 18)) {
        for (const j of c.px) cls[j] = DESCONOCIDO;
      }
    }
  }

  // 5. Relleno de lo desconocido: BFS multi-origen desde los píxeles conocidos.
  const R = new Float32Array(N), G = new Float32Array(N), B = new Float32Array(N);
  for (let i = 0; i < N; i++) { R[i] = px[i * 4]!; G[i] = px[i * 4 + 1]!; B[i] = px[i * 4 + 2]!; }
  let frente: number[] = [];
  for (let i = 0; i < N; i++) if (cls[i] !== DESCONOCIDO) frente.push(i);
  const hecho = new Uint8Array(N);
  for (const i of frente) hecho[i] = 1;
  while (frente.length) {
    const nuevo: number[] = [];
    const asignar: [number, number, number, number, number][] = [];
    const vistos = new Set<number>();
    for (const i of frente) {
      const x = i % w, y = (i / w) | 0;
      for (const k of [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, y > 0 ? i - w : -1, y < h - 1 ? i + w : -1]) {
        if (k < 0 || hecho[k] || vistos.has(k)) continue;
        vistos.add(k);
        // Clase mayoritaria y color promedio de los vecinos ya resueltos.
        const kx = k % w, ky = (k / w) | 0;
        const cuenta = new Map<number, number>();
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
          const nx = kx + dx, ny = ky + dy; if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
          const n = ny * w + nx; if (!hecho[n]) continue;
          cuenta.set(cls[n]!, (cuenta.get(cls[n]!) ?? 0) + 1);
        }
        let clase = cls[i]!, mx = 0;
        for (const [c, v] of cuenta) if (v > mx) { mx = v; clase = c; }
        let r = 0, g = 0, b = 0, m = 0;
        for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
          const nx = kx + dx, ny = ky + dy; if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
          const n = ny * w + nx; if (!hecho[n] || cls[n] !== clase) continue;
          r += R[n]!; g += G[n]!; b += B[n]!; m++;
        }
        asignar.push([k, clase, r / m, g / m, b / m]);
      }
    }
    for (const [k, c, r, g, b] of asignar) {
      cls[k] = c; R[k] = r; G[k] = g; B[k] = b; hecho[k] = 1; nuevo.push(k);
    }
    frente = nuevo;
  }

  // 6. Sombras y brillos por zona.
  for (let i = 0; i < N; i++) {
    const [hh, ss, vv] = hsv(R[i]!, G[i]!, B[i]!); H[i] = hh; S[i] = ss; V[i] = vv;
  }
  const porZona = zonas.map(() => [] as number[]);
  for (let i = 0; i < N; i++) if (cls[i]! >= 0) porZona[cls[i]!]!.push(i);
  const sh = new Float32Array(N).fill(1), hl = new Float32Array(N);
  porZona.forEach((lista, zi) => {
    if (!lista.length) return;
    const vs = lista.map((i) => V[i]!);
    const mins = lista.map((i) => Math.min(R[i]!, G[i]!, B[i]!) / 255);
    const acrom = percentil(lista.map((i) => S[i]!), 0.5) < 0.25;
    const refV = percentil(vs, acrom ? 0.75 : 0.88);
    const refMin = percentil(mins, 0.5);
    const oscura = refV < 0.3;
    for (const i of lista) {
      let s = clamp01(V[i]! / refV);
      if (oscura) s = 0.3 + 0.7 * s;
      sh[i] = s;
      hl[i] = acrom
        ? clamp01((V[i]! - refV) / Math.max(0.05, 1 - refV)) * (oscura ? 0.5 : 1)
        : clamp01(((Math.min(R[i]!, G[i]!, B[i]!) / 255 - refMin - 0.03) / Math.max(0.05, 1 - refMin)) * 1.6);
    }
    if (!oscura) {
      // Cada zona del mapa venía de un color distinto (el morado es mucho más
      // oscuro que el rojo). Igualamos el brillo medio para que un mismo color
      // se vea igual en todas las zonas.
      const med = percentil(lista.map((i) => sh[i]!), 0.5);
      const exp = Math.min(1.3, Math.max(0.35, Math.log(BRILLO_MEDIO) / Math.log(Math.min(0.99, Math.max(0.05, med)))));
      for (const i of lista) sh[i] = sh[i]! ** exp;
      console.log(`    ${zonas[zi]!.id}: mediana sombra ${med.toFixed(2)} → exponente ${exp.toFixed(2)}`);
    }
    if (oscura) {
      // Suaviza el ruido de compresión de las zonas negras.
      const copia = Float32Array.from(sh);
      for (const i of lista) {
        const x = i % w, y = (i / w) | 0; let s = 0, m = 0;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
          const n = (y + dy) * w + (x + dx); if (x + dx < 0 || y + dy < 0 || x + dx >= w || y + dy >= h || cls[n] !== zi) continue;
          s += copia[n]!; m++;
        }
        sh[i] = s / m;
      }
    }
  });

  // 7. Capas nativas.
  const capa = () => { const c = createCanvas(w, h); return { c, ctx: c.getContext('2d'), img: c.getContext('2d').createImageData(w, h) }; };
  const base = capa(), shading = capa(), highlights = capa(), zones = capa(), fixed = capa();
  const colores = zonas.map((z) => [parseInt(z.colorId.slice(1, 3), 16), parseInt(z.colorId.slice(3, 5), 16), parseInt(z.colorId.slice(5, 7), 16)]);
  for (let i = 0; i < N; i++) {
    const o = i * 4; const c = cls[i]!;
    highlights.img.data[o + 3] = 255;
    if (c === FONDO) continue;
    // sombra/base también bajo lo fijo, para que el contorno no quede hueco
    const s = c >= 0 ? sh[i]! : clamp01(V[i]! / 0.92);
    const hv = c >= 0 ? hl[i]! : 0;
    const g = Math.round(255 * s);
    shading.img.data.set([g, g, g, 255], o);
    const bv = Math.round(g + (255 - g) * hv * 0.6);
    base.img.data.set([bv, bv, bv, 255], o);
    const hh = Math.round(255 * hv);
    highlights.img.data.set([hh, hh, hh, 255], o);
    if (c >= 0) zones.img.data.set([...colores[c]!, 255], o);
    else if (c === FIJO) {
      // Lo fijo (caballero, etiqueta, ojillos) es blanco y negro: en gris se
      // elimina el borde de color que dejaba el fondo rojo/azul del mapa.
      const y = Math.round(0.299 * R[i]! + 0.587 * G[i]! + 0.114 * B[i]!);
      fixed.img.data.set([y, y, y, 255], o);
    }
  }
  for (const l of [base, shading, highlights, zones, fixed]) l.ctx.putImageData(l.img, 0, 0);

  // 8. Escalado y escritura.
  const escribir = (nombre: string, c: Canvas, alto: number, suave: boolean, carpeta: string) => {
    const ancho = Math.round((w * alto) / h);
    const out = createCanvas(ancho, alto);
    const octx = out.getContext('2d');
    octx.imageSmoothingEnabled = suave;
    if (suave) octx.imageSmoothingQuality = 'high';
    octx.drawImage(c, 0, 0, ancho, alto);
    if (!suave) {
      // garantiza colores planos sin antialias en zones.png
      const d = octx.getImageData(0, 0, ancho, alto);
      for (let i = 3; i < d.data.length; i += 4) d.data[i] = d.data[i]! >= 128 ? 255 : 0;
      octx.putImageData(d, 0, 0);
    }
    mkdirSync(carpeta, { recursive: true });
    writeFileSync(join(carpeta, `${nombre}.png`), out.toBuffer('image/png'));
    return { ancho, alto };
  };
  let dims = { completa: { ancho: 0, alto: 0 }, preview: { ancho: 0, alto: 0 } };
  for (const [alto, carpeta, clave] of [[2048, join(MOLDE_DIR, cfg.id), 'completa'], [1024, join(MOLDE_DIR, cfg.id, '1024'), 'preview']] as const) {
    escribir('base', base.c, alto, true, carpeta);
    escribir('shading', shading.c, alto, true, carpeta);
    escribir('highlights', highlights.c, alto, true, carpeta);
    escribir('fixed', fixed.c, alto, true, carpeta);
    dims[clave] = escribir('zones', zones.c, alto, false, carpeta);
  }
  writeFileSync(join(MOLDE_DIR, cfg.id, 'logo-areas.json'), JSON.stringify({ areas: [] }, null, 2) + '\n');
  const conteo = Object.fromEntries(zonas.map((z, i) => [z.id, porZona[i]!.length]).filter(([, n]) => (n as number) > 0));
  console.log(`  ${cfg.id}: ${w}×${h} nativo →`, dims, conteo);
  return dims;
}

async function main() {
  const moldePath = join(MOLDE_DIR, 'molde.json');
  const molde = JSON.parse(readFileSync(moldePath, 'utf8'));
  const mapa = await loadImage(readFileSync(MAPA));
  console.log('Generando molde provisional desde', MAPA);
  for (const cfg of VISTAS) {
    const dims = await procesarVista(cfg, mapa, molde.zonas);
    const v = molde.vistas.find((x: { id: string }) => x.id === cfg.id);
    if (v) Object.assign(v, dims);
  }
  molde.provisional = true;
  writeFileSync(moldePath, JSON.stringify(molde, null, 2) + '\n');
  console.log('Listo.');
}

main().catch((e) => { console.error(e); process.exit(1); });
