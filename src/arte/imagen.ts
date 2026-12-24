import type { Dibujo } from '../engine3d/tipos';
import { ErrorDeImagen } from './preparar';
import { tipoDeImagen } from './tipos';

/** Lado mayor con el que se lee una imagen. Más que esto no se nota en el guante. */
const LADO = 1600;

/** Ancho y alto propios de un SVG, de su viewBox o de sus medidas. */
export function medidaDeSvg(viewBox: string | null, ancho: string | null, alto: string | null): [number, number] | null {
  const v = (viewBox ?? '').trim().split(/[\s,]+/).map(Number);
  if (v.length === 4 && v[2]! > 0 && v[3]! > 0) return [v[2]!, v[3]!];
  const n = (t: string | null) => (t && !t.includes('%') ? parseFloat(t) : NaN), w = n(ancho), h = n(alto);
  return w > 0 && h > 0 ? [w, h] : null;
}

/** El mismo SVG con medidas en píxeles: sin ellas, cada navegador lo dibuja de otro tamaño o no lo dibuja. */
function conMedidas(datos: ArrayBuffer): { svg: string; w: number; h: number } {
  const doc = new DOMParser().parseFromString(new TextDecoder().decode(datos), 'image/svg+xml'), raiz = doc.documentElement;
  if (raiz.localName !== 'svg' || doc.querySelector('parsererror')) throw new ErrorDeImagen('El archivo SVG está dañado.');
  const m = medidaDeSvg(raiz.getAttribute('viewBox'), raiz.getAttribute('width'), raiz.getAttribute('height'));
  if (!m) throw new ErrorDeImagen('El SVG no dice su tamaño. Expórtalo otra vez o súbelo como PNG.');
  if (!raiz.getAttribute('viewBox')) raiz.setAttribute('viewBox', `0 0 ${m[0]} ${m[1]}`);
  const k = LADO / Math.max(...m), w = Math.max(1, Math.round(m[0] * k)), h = Math.max(1, Math.round(m[1] * k));
  raiz.setAttribute('width', String(w));
  raiz.setAttribute('height', String(h));
  return { svg: new XMLSerializer().serializeToString(raiz), w, h };
}

/**
 * Lee los píxeles de una imagen. Siempre pasa por un <img>, nunca por la página: ahí un SVG no puede
 * ejecutar código ni pedir nada a internet.
 */
export async function leerImagen(datos: ArrayBuffer): Promise<Dibujo> {
  const tipo = tipoDeImagen(new Uint8Array(datos));
  if (!tipo) throw new ErrorDeImagen('Ese archivo no es una imagen PNG, JPG o SVG.');
  const svg = tipo === 'image/svg+xml' ? conMedidas(datos) : null;
  const url = URL.createObjectURL(new Blob([svg?.svg ?? datos], { type: tipo }));
  try {
    const img = await new Promise<HTMLImageElement>((bien, mal) => {
      const i = new Image();
      i.onload = () => bien(i);
      i.onerror = () => mal(new ErrorDeImagen('La imagen está dañada y no se puede abrir.'));
      i.src = url;
    });
    const W = svg?.w ?? img.naturalWidth, H = svg?.h ?? img.naturalHeight;
    if (!W || !H) throw new ErrorDeImagen('La imagen está dañada y no se puede abrir.');
    const k = Math.min(1, LADO / Math.max(W, H));
    return pintar(Math.max(1, Math.round(W * k)), Math.max(1, Math.round(H * k)), (x, w, h) => x.drawImage(img, 0, 0, w, h));
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Píxeles de lo que dibuje `f` en un lienzo transparente. */
export function pintar(w: number, h: number, f: (x: CanvasRenderingContext2D, w: number, h: number) => void): Dibujo {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  try {
    const x = c.getContext('2d', { willReadFrequently: true });
    if (!x) throw new ErrorDeImagen('El equipo se quedó sin memoria para abrir la imagen.');
    x.imageSmoothingQuality = 'high';
    f(x, w, h);
    const { data } = x.getImageData(0, 0, w, h);
    return { ancho: w, alto: h, datos: new Uint8Array(data.buffer, data.byteOffset, data.byteLength) };
  } catch (e) {
    if (e instanceof ErrorDeImagen) throw e;
    throw new ErrorDeImagen('El navegador no permite leer esta imagen. Súbela como PNG.');
  } finally {
    c.width = c.height = 0; // Safari no suelta la memoria del lienzo hasta que se vacía
  }
}

/** Imagen en memoria → data: URL. */
export function aUrl(d: Dibujo): string {
  const c = document.createElement('canvas');
  c.width = d.ancho;
  c.height = d.alto;
  c.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(d.datos), d.ancho, d.alto), 0, 0);
  return c.toDataURL();
}
