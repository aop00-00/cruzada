import type { Caja } from './types';

/**
 * Mapa de zonas leído UNA sola vez desde zones.png.
 * indice[p] = 0 si el píxel no pertenece a ninguna zona; k+1 para la zona k.
 */
export interface MapaZonas {
  ancho: number;
  alto: number;
  indice: Uint8Array;
  /** ids de zona en el orden de `indice` (zonas[k] ↔ valor k+1). */
  zonas: string[];
  /** Caja envolvente de cada zona (null si no aparece en esta vista). */
  cajas: (Caja | null)[];
  /** Píxeles de cada zona. */
  areas: number[];
}

export interface ZonaColor {
  id: string;
  colorId: string;
}

function hexARgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/**
 * Convierte los píxeles RGBA de zones.png en un índice por píxel.
 * Tolera pequeñas variaciones de color (compresión, perfiles de color):
 * un píxel pertenece a la zona más cercana si está a menos de `tolerancia`
 * (distancia euclidiana en RGB). Los píxeles con alfa < 128 no son zona.
 */
export function construirMapaZonas(
  rgba: Uint8ClampedArray | Uint8Array,
  ancho: number,
  alto: number,
  zonas: ZonaColor[],
  tolerancia = 48,
): MapaZonas {
  if (zonas.length > 254) throw new Error('Máximo 254 zonas por molde');
  const refs = zonas.map((z) => hexARgb(z.colorId));
  const tol2 = tolerancia * tolerancia;
  const n = ancho * alto;
  const indice = new Uint8Array(n);
  const cache = new Map<number, number>();
  const minX = new Array<number>(zonas.length).fill(Infinity);
  const minY = new Array<number>(zonas.length).fill(Infinity);
  const maxX = new Array<number>(zonas.length).fill(-1);
  const maxY = new Array<number>(zonas.length).fill(-1);
  const areas = new Array<number>(zonas.length).fill(0);

  for (let p = 0, o = 0; p < n; p++, o += 4) {
    if (rgba[o + 3]! < 128) continue;
    const r = rgba[o]!, g = rgba[o + 1]!, b = rgba[o + 2]!;
    const clave = (r << 16) | (g << 8) | b;
    let k = cache.get(clave);
    if (k === undefined) {
      k = 0;
      let mejor = tol2 + 1;
      for (let z = 0; z < refs.length; z++) {
        const [rr, gg, bb] = refs[z]!;
        const d = (r - rr) ** 2 + (g - gg) ** 2 + (b - bb) ** 2;
        if (d < mejor) {
          mejor = d;
          k = z + 1;
        }
      }
      cache.set(clave, k);
    }
    if (k === 0) continue;
    indice[p] = k;
    const z = k - 1;
    const x = p % ancho, y = (p / ancho) | 0;
    if (x < minX[z]!) minX[z] = x;
    if (x > maxX[z]!) maxX[z] = x;
    if (y < minY[z]!) minY[z] = y;
    if (y > maxY[z]!) maxY[z] = y;
    areas[z]!++;
  }

  const cajas = zonas.map((_, z) =>
    areas[z]! > 0 ? { x: minX[z]!, y: minY[z]!, ancho: maxX[z]! - minX[z]! + 1, alto: maxY[z]! - minY[z]! + 1 } : null,
  );
  return { ancho, alto, indice, zonas: zonas.map((z) => z.id), cajas, areas };
}

export interface MascaraZona {
  zona: string;
  /** Caja (ya ampliada 1 px para el suavizado). */
  caja: Caja;
  /** Alfa 0-255 del tamaño de la caja. */
  alfa: Uint8ClampedArray;
}

/**
 * Máscaras suaves (borde de 1 px) por zona, recortadas a su caja.
 *
 * alfa_z(p) = vecinos 3×3 de la zona z / vecinos que son "zona o exterior".
 * Así las máscaras de zonas vecinas suman exactamente 1 en la costura (sin
 * líneas claras ni oscuras), y el contorno exterior del guante se difumina.
 * `exterior[p]` = true si el píxel está fuera del guante (alfa del shading 0);
 * los píxeles dentro del guante sin zona (impresión fija) no cuentan.
 */
export function mascarasSuaves(mapa: MapaZonas, exterior?: Uint8Array): MascaraZona[] {
  const { ancho, alto, indice } = mapa;
  const res: MascaraZona[] = [];
  mapa.zonas.forEach((id, z) => {
    const c = mapa.cajas[z];
    if (!c) return;
    const k = z + 1;
    const x0 = Math.max(0, c.x - 1), y0 = Math.max(0, c.y - 1);
    const x1 = Math.min(ancho - 1, c.x + c.ancho), y1 = Math.min(alto - 1, c.y + c.alto);
    const w = x1 - x0 + 1, h = y1 - y0 + 1;
    const alfa = new Uint8ClampedArray(w * h);
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        let propios = 0, total = 0;
        for (let dy = -1; dy <= 1; dy++) {
          const yy = y + dy;
          if (yy < 0 || yy >= alto) { total++; continue; }
          for (let dx = -1; dx <= 1; dx++) {
            const xx = x + dx;
            if (xx < 0 || xx >= ancho) { total++; continue; }
            const p = yy * ancho + xx;
            const v = indice[p]!;
            if (v === k) { propios++; total++; }
            else if (v !== 0 || !exterior || exterior[p]) total++;
          }
        }
        if (propios > 0) alfa[(y - y0) * w + (x - x0)] = Math.round((255 * propios) / total);
      }
    }
    res.push({ zona: id, caja: { x: x0, y: y0, ancho: w, alto: h }, alfa });
  });
  return res;
}

/** Píxeles del borde de una zona (para el contorno de selección), con grosor en px. */
export function bordeDeZona(mapa: MapaZonas, zona: string, grosor = 2): { caja: Caja; alfa: Uint8ClampedArray } | null {
  const z = mapa.zonas.indexOf(zona);
  const c = z >= 0 ? mapa.cajas[z] : null;
  if (!c) return null;
  const { ancho, alto, indice } = mapa;
  const k = z + 1;
  const m = grosor + 1;
  const x0 = Math.max(0, c.x - m), y0 = Math.max(0, c.y - m);
  const x1 = Math.min(ancho - 1, c.x + c.ancho - 1 + m), y1 = Math.min(alto - 1, c.y + c.alto - 1 + m);
  const w = x1 - x0 + 1, h = y1 - y0 + 1;
  const borde = new Uint8Array(w * h);
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      if (indice[y * ancho + x] !== k) continue;
      const fuera =
        x === 0 || y === 0 || x === ancho - 1 || y === alto - 1 ||
        indice[y * ancho + x - 1] !== k || indice[y * ancho + x + 1] !== k ||
        indice[(y - 1) * ancho + x] !== k || indice[(y + 1) * ancho + x] !== k;
      if (fuera) borde[(y - y0) * w + (x - x0)] = 1;
    }
  }
  // Engrosa el borde.
  const alfa = new Uint8ClampedArray(w * h);
  const r2 = grosor * grosor;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (!borde[y * w + x]) continue;
      for (let dy = -grosor; dy <= grosor; dy++) {
        for (let dx = -grosor; dx <= grosor; dx++) {
          if (dx * dx + dy * dy > r2) continue;
          const xx = x + dx, yy = y + dy;
          if (xx >= 0 && yy >= 0 && xx < w && yy < h) alfa[yy * w + xx] = 255;
        }
      }
    }
  }
  return { caja: { x: x0, y: y0, ancho: w, alto: h }, alfa };
}
