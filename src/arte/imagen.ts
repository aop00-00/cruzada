import type { Dibujo } from '../engine3d/tipos';
import { cajaVisible, type Caja } from './dibujo';
import { cajaSinFondo } from './fondo';
import { decidirFondo, ErrorDeImagen, opaca, type Fondo } from './preparar';
import { textoDeSvg, tipoDeImagen } from './tipos';

/** Lado mayor con el que se lee una imagen. Más que esto no se nota en el guante. */
const LADO = 1600;
/** Puntos que se intentan abrir. Cada uno ocupa 4 bytes: con más, un celular se queda sin memoria. */
const TOPE = 64e6;

/** Píxeles de cada unidad en la que un SVG puede dar su tamaño. */
const PIXELES: Record<string, number> = { '': 1, px: 1, pt: 96 / 72, pc: 16, mm: 96 / 25.4, cm: 96 / 2.54, in: 96, em: 16, rem: 16 };

export interface Lectura {
  dibujo: Dibujo;
  /** Qué hacer con el fondo, decidido con la imagen completa a la vista. */
  fondo: Fondo | null;
  /** Lo que no se va a ver como en la computadora donde se hizo. */
  aviso: string | null;
}

/** Hoja de un SVG (x, y, ancho, alto), de su viewBox o de sus medidas. */
export function hojaDeSvg(viewBox: string | null, ancho: string | null, alto: string | null): Caja | null {
  const v = (viewBox ?? '').trim().split(/[\s,]+/).map(Number);
  if (v.length === 4 && v.every(Number.isFinite) && v[2]! > 0 && v[3]! > 0) return v as Caja;
  const n = (t: string | null) => {
    const [, numero, unidad] = /^\s*([\d.]+(?:e[+-]?\d+)?)\s*([a-z]*)\s*$/i.exec(t ?? '') ?? [];
    return Number(numero) * (PIXELES[(unidad ?? '').toLowerCase()] ?? NaN);
  };
  const w = n(ancho), h = n(alto);
  return w > 0 && h > 0 ? [0, 0, w, h] : null;
}

/** La parte de la hoja que ocupa el dibujo, con un margen para que se siga viendo cuál es el fondo. Null si casi la llena. */
export function acercar([x, y, w, h]: Caja, ancho: number, alto: number): Caja | null {
  const m = Math.ceil(Math.max(8, Math.max(w, h) * 0.05)), cabe = x >= m && y >= m && x + w + m <= ancho && y + h + m <= alto;
  return cabe && Math.max(w, h) + 2 * m < Math.max(ancho, alto) * 0.7 ? [x - m, y - m, w + 2 * m, h + 2 * m] : null;
}

/** Lee la hoja completa y, si el dibujo ocupa poco de ella, otra vez sólo esa parte: así llega con todo su detalle. */
async function leerDeCerca(hoja: Caja, hayMas: boolean, leer: (c: Caja) => Dibujo | Promise<Dibujo>, pedido?: Fondo): Promise<Omit<Lectura, 'aviso'>> {
  const dibujo = await leer(hoja), d = opaca(dibujo), { liso, fondo } = decidirFondo(d, pedido);
  // Si el fondo se queda, la hoja completa es parte del dibujo.
  const caja = !hayMas || fondo === 'dejar' ? null : liso ? cajaSinFondo(d, liso) : cajaVisible(d), area = caja && acercar(caja, d.ancho, d.alto);
  if (!area) return { dibujo, fondo };
  const [x, y, w, h] = hoja, kx = w / d.ancho, ky = h / d.alto;
  return { dibujo: await leer([x + area[0] * kx, y + area[1] * ky, area[2] * kx, area[3] * ky]), fondo };
}

/** Abre el archivo, hace algo con la imagen y la suelta. */
async function conImagen<T>(datos: BlobPart, type: string, usar: (img: HTMLImageElement) => T | Promise<T>): Promise<T> {
  const url = URL.createObjectURL(new Blob([datos], { type }));
  try {
    const img = await new Promise<HTMLImageElement>((bien, mal) => {
      const i = new Image();
      i.onload = () => bien(i);
      i.onerror = () => mal(new ErrorDeImagen('La imagen está dañada y no se puede abrir.'));
      i.src = url;
    });
    return await usar(img);
  } finally {
    URL.revokeObjectURL(url);
  }
}

/**
 * Lee los píxeles de una imagen. Siempre pasa por un <img>, nunca por la página: ahí un SVG no puede
 * ejecutar código ni pedir nada a internet. `pedido`: lo que ya se decidió hacer con su fondo.
 */
export async function leerImagen(datos: ArrayBuffer, pedido?: Fondo): Promise<Lectura> {
  const tipo = tipoDeImagen(new Uint8Array(datos));
  if (!tipo) throw new ErrorDeImagen('Ese archivo no es una imagen PNG, JPG o SVG.');
  if (tipo === 'image/svg+xml') return leerSvg(datos, pedido);
  return conImagen(datos, tipo, async (img) => {
    const W = img.naturalWidth, H = img.naturalHeight;
    if (!W || !H) throw new ErrorDeImagen('La imagen está dañada y no se puede abrir.');
    if (W * H > TOPE) throw new ErrorDeImagen(`La imagen mide ${W} × ${H} puntos, demasiado para un celular. Súbela más chica.`);
    const leer = ([x, y, w, h]: Caja) => pintar(w, h, Math.min(1, LADO / Math.max(w, h)), (c) => c.drawImage(img, -x, -y));
    return { ...(await leerDeCerca([0, 0, W, H], Math.max(W, H) > LADO, leer, pedido)), aviso: null };
  });
}

async function leerSvg(datos: ArrayBuffer, pedido?: Fondo): Promise<Lectura> {
  const doc = new DOMParser().parseFromString(textoDeSvg(new Uint8Array(datos)), 'image/svg+xml'), raiz = doc.documentElement;
  if (raiz.localName !== 'svg' || doc.querySelector('parsererror')) throw new ErrorDeImagen('El archivo SVG está dañado.');
  const hoja = hojaDeSvg(raiz.getAttribute('viewBox'), raiz.getAttribute('width'), raiz.getAttribute('height'));
  if (!hoja) throw new ErrorDeImagen('El SVG no dice su tamaño. Expórtalo otra vez o súbelo como PNG.');
  // Con pedazos en HTML el navegador no deja leer el dibujo. Casi siempre son los datos con los que Illustrator lo vuelve a editar, dentro de un <switch>.
  const html = [...doc.querySelectorAll('foreignObject')], sueltos = html.filter((e) => !e.closest('switch'));
  const imagenes = [...doc.querySelectorAll('image')], ligadas = imagenes.filter(ligada), hayFotos = imagenes.length > ligadas.length;
  const aviso = loQueFalta(ligadas, [...doc.querySelectorAll('text'), ...sueltos], [...doc.querySelectorAll('style')]);
  for (const e of [...html, ...ligadas]) e.remove();
  const leer = async ([x, y, w, h]: Caja) => {
    // Con medidas en píxeles: sin ellas, cada navegador lo dibuja de otro tamaño o no lo dibuja.
    const k = LADO / Math.max(w, h), W = Math.max(1, Math.round(w * k)), H = Math.max(1, Math.round(h * k));
    // El original va adentro con su hoja completa: sus porcentajes se miden sobre ella, no sobre lo que se está leyendo.
    const marco = doc.implementation.createDocument(raiz.namespaceURI, 'svg').documentElement, original = raiz.cloneNode(true) as Element;
    const poner = (e: Element, a: Record<string, unknown>) => { for (const [n, v] of Object.entries(a)) e.setAttribute(n, String(v)); };
    poner(marco, { viewBox: `${x} ${y} ${w} ${h}`, width: W, height: H, preserveAspectRatio: 'none' });
    poner(original, { viewBox: hoja.join(' '), x: hoja[0], y: hoja[1], width: hoja[2], height: hoja[3], preserveAspectRatio: 'none' });
    marco.append(original);
    return conImagen(new XMLSerializer().serializeToString(marco), 'image/svg+xml', async (img) => {
      const dibujar = () => pintar(W, H, 1, (c) => c.drawImage(img, 0, 0, W, H));
      if (hayFotos) {
        // Safari abre las fotos de un SVG hasta que se dibuja por primera vez, y esa vez salen vacías.
        dibujar();
        await new Promise((r) => setTimeout(r, 150));
      }
      return dibujar();
    });
  };
  const l = await leerDeCerca(hoja, true, leer, pedido);
  if (aviso && !cajaVisible(l.dibujo)) throw new ErrorDeImagen(aviso);
  return { ...l, aviso };
}

/** ¿La imagen está fuera del archivo? */
const ligada = (e: Element) => !/^\s*(data:|#|$)/i.test(e.getAttribute('href') ?? e.getAttributeNS('http://www.w3.org/1999/xlink', 'href') ?? '');

/** Un SVG no puede traer nada de afuera: lo que no venga dentro del archivo se ve distinto o no se ve. */
function loQueFalta(ligadas: Element[], textos: Element[], estilos: Element[]): string | null {
  if (ligadas.length) return 'Este SVG usa una imagen que no viene dentro del archivo y no se puede ver. Súbelo como PNG.';
  const conLetra = estilos.some((e) => /@font-face[^}]*data:/i.test(e.textContent ?? ''));
  if (!conLetra && textos.some((e) => e.textContent?.trim())) return 'Este SVG trae texto sin convertir a curvas y puede salir con otra letra. Conviértelo a curvas o súbelo como PNG.';
  return null;
}

/** Píxeles de lo que dibuje `f` en un lienzo transparente que mide `w` × `h` a escala `k`. */
export function pintar(w: number, h: number, k: number, f: (x: CanvasRenderingContext2D) => void): Dibujo {
  const c = document.createElement('canvas'), ancho = Math.max(1, Math.round(w * k)), alto = Math.max(1, Math.round(h * k));
  c.width = ancho;
  c.height = alto;
  try {
    const x = c.getContext('2d', { willReadFrequently: true });
    if (!x) throw new ErrorDeImagen('El equipo se quedó sin memoria para abrir la imagen.');
    x.imageSmoothingQuality = 'high';
    x.scale(ancho / w, alto / h); // exacto: una orilla a medias parecería transparente
    f(x);
    const { data } = x.getImageData(0, 0, ancho, alto);
    return { ancho, alto, datos: new Uint8Array(data.buffer, data.byteOffset, data.byteLength) };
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
