import type { Dibujo } from '../engine3d/tipos';
import { luz, paleta, repartir } from './colores';
import { planos } from './dibujo';
import { ajustar, cercania, desenfocar } from './mapas';

/** Unidades del modelo que abarca el relieve a cada lado del borde. El sombreador usa el mismo número. */
export const ALCANCE = 0.25;
/** Detalle del relieve y tope de píxeles de su lado mayor. */
const PX_UNIDAD = 220, LADO = 640;

/**
 * Mapa de volumen: R = distancia al borde (0.5 = borde, 1 = `ALCANCE` adentro, 0 = afuera).
 * G = altura interior: en un dibujo de varios colores, lo claro sobresale de lo oscuro.
 */
export function relieve(d: Dibujo, medida: [number, number]): Dibujo {
  const u = Math.min(PX_UNIDAD, LADO / Math.max(...medida));
  const W = Math.max(8, Math.round(medida[0] * u)), H = Math.max(8, Math.round(medida[1] * u));
  // Se mide al doble de tamaño y luego se promedia: el borde queda liso.
  const w = W * 2, h = H * 2, m = Math.ceil(ALCANCE * u * 2) + 2, WM = w + 2 * m, HM = h + 2 * m;
  const [r, g, b, a] = planos(d).map((q) => ajustar(q, d.ancho, d.alto, w, h)) as ReturnType<typeof planos>;
  const dentro = new Uint8Array(WM * HM), fuera = new Uint8Array(WM * HM).fill(1);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      if (a[y * w + x]! <= 0.5) continue;
      const p = (y + m) * WM + x + m;
      dentro[p] = 1;
      fuera[p] = 0;
    }
  const haciaAfuera = cercania(fuera, WM, HM).d, haciaDentro = cercania(dentro, WM, HM).d;
  const dist = new Float32Array(w * h), paso = 1 / (u * 2);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const p = (y + m) * WM + x + m, v = dentro[p] ? haciaAfuera[p]! - 0.5 : 0.5 - haciaDentro[p]!;
      dist[y * w + x] = Math.max(0, Math.min(1, 0.5 + (0.5 * v * paso) / ALCANCE));
    }
  const chicaD = ajustar(dist, w, h, W, H);

  // Altura interior, con los colores ya reducidos: un degradado no tiene por qué volverse una rampa.
  const media: Dibujo = { ancho: W, alto: H, datos: new Uint8Array(W * H * 4) }, forma = new Uint8Array(W * H);
  const [R, G, B, A] = [r, g, b, a].map((q) => ajustar(q, w, h, W, H)) as ReturnType<typeof planos>;
  for (let i = 0; i < forma.length; i++) {
    const k = A[i]!;
    if (k <= 0.02) continue;
    forma[i] = k > 0.5 ? 1 : 0;
    media.datos.set([R[i]! / k, G[i]! / k, B[i]! / k, k * 255], i * 4);
  }
  const colores = paleta(media), luces = colores.map(luz), min = Math.min(...luces), max = Math.max(...luces);
  let alto: Float32Array | null = null;
  if (colores.length > 1 && max - min > 0.15) {
    const e = repartir(media, forma, colores, 0.8, W / d.ancho), v = new Float32Array(W * H).fill(1);
    for (let i = 0; i < v.length; i++) if (e[i] !== 255) v[i] = (luces[e[i]!]! - min) / (max - min);
    alto = desenfocar(v, W, H, 0.012 * u);
  }
  const datos = new Uint8Array(W * H * 4);
  for (let i = 0; i < W * H; i++) {
    datos[i * 4] = Math.round(chicaD[i]! * 255);
    datos[i * 4 + 1] = alto ? Math.round(alto[i]! * 255) : 255;
    datos[i * 4 + 3] = 255;
  }
  return { ancho: W, alto: H, datos };
}
