import { cargarJson } from '../model/cargar';
import { conRutas, IndiceSchema, MoldeSchema, type Molde, type VistaId } from '../model/molde';
import { RenderizadorVista } from './compose';
import type { ImagenFuente, Plataforma, Resolucion } from './types';
import { ctx2d } from './types';
import { construirMapaZonas } from './zoneMasks';

export type CapaArchivo = 'base' | 'shading' | 'highlights' | 'zones' | 'fixed';

/** Carga y valida public/moldes/{id}/molde.json. */
export function cargarMolde(urlBase: string, fetchFn?: typeof fetch): Promise<Molde> {
  return cargarJson(`${sinBarra(urlBase)}/molde.json`, MoldeSchema, fetchFn);
}

/** La huella de los archivos 3D de los productos que no van en lo que se guarda al abrir la app (vite.config.ts). */
declare const __VERSIONES__: Record<string, string>;
const VERSIONES: Record<string, string> = typeof __VERSIONES__ === 'undefined' ? {} : __VERSIONES__;

export interface ProductoCargado { molde: Molde; urlMolde: string; foto: string | null }

/** Todo lo que se puede diseñar, según `moldes/index.json`. Uno que no se pueda leer no impide usar los demás: queda en `faltan`. */
export async function cargarProductos(base: string, fetchFn?: typeof fetch): Promise<{ productos: ProductoCargado[]; faltan: string[] }> {
  const { moldes } = await cargarJson(`${base}moldes/index.json`, IndiceSchema, fetchFn);
  const leidos = await Promise.allSettled(moldes.map(async ({ id, ruta, foto }): Promise<ProductoCargado> => {
    const urlMolde = `${base}${ruta}`, molde = await cargarMolde(urlMolde, fetchFn), v = VERSIONES[id];
    // Con su versión en la carpeta, al publicar un modelo nuevo nadie recibe archivos de uno con el molde.json de otro: están completos o no están.
    if (v && molde.modelo3d) molde.modelo3d = conRutas(molde.modelo3d, (r) => r.replace(/^3d\//, `3d-${v}/`));
    return { molde, urlMolde, foto: foto ? `${base}${foto}` : null };
  }));
  for (const r of leidos) if (r.status === 'rejected') console.error(r.reason);
  const productos = leidos.flatMap((r) => (r.status === 'fulfilled' ? [r.value] : []));
  if (!productos.length) throw (leidos[0] as PromiseRejectedResult).reason;
  return { productos, faltan: moldes.flatMap(({ id }, i) => (leidos[i]!.status === 'rejected' ? [id] : [])) };
}

/**
 * Ruta de una capa. Convención de carpetas:
 *   {molde}/{vista}/{capa}.png        → resolución completa (exportar)
 *   {molde}/{vista}/1024/{capa}.png   → vista previa (pantalla)
 */
export function rutaCapa(urlBase: string, vista: VistaId, capa: CapaArchivo, resolucion: Resolucion): string {
  return `${sinBarra(urlBase)}/${vista}/${resolucion === 'preview' ? '1024/' : ''}${capa}.png`;
}

function sinBarra(u: string): string {
  return u.endsWith('/') ? u.slice(0, -1) : u;
}

function dimensiones(img: ImagenFuente): { ancho: number; alto: number } {
  const i = img as { width: number; height: number; naturalWidth?: number; naturalHeight?: number };
  return { ancho: i.naturalWidth || i.width, alto: i.naturalHeight || i.height };
}

/** Lee los píxeles de una imagen (una sola vez, al cargar). */
function pixeles(plataforma: Plataforma, img: ImagenFuente, ancho: number, alto: number): Uint8ClampedArray {
  const c = plataforma.crearCanvas(ancho, alto);
  const ctx = ctx2d(c, { willReadFrequently: true });
  ctx.drawImage(img, 0, 0, ancho, alto);
  const datos = ctx.getImageData(0, 0, ancho, alto).data;
  if (plataforma.liberarCanvas) plataforma.liberarCanvas(c);
  else { c.width = 0; c.height = 0; }
  return datos;
}

/** Carga las capas de una vista y prepara su renderizador (máscaras en caché). */
export async function crearRenderizador(
  plataforma: Plataforma,
  molde: Molde,
  urlBase: string,
  vista: VistaId,
  resolucion: Resolucion = 'preview',
): Promise<RenderizadorVista> {
  const def = molde.vistas.find((v) => v.id === vista);
  if (!def) throw new Error(`El molde ${molde.id} no tiene la vista ${vista}`);
  const [zones, shading, highlights, fixed] = await Promise.all(
    (['zones', 'shading', 'highlights', 'fixed'] as const).map((c) => plataforma.cargarImagen(rutaCapa(urlBase, vista, c, resolucion))),
  );
  // El tamaño real de zones.png manda (por si el JSON quedó desactualizado).
  const { ancho, alto } = dimensiones(zones!);
  const mapa = construirMapaZonas(pixeles(plataforma, zones!, ancho, alto), ancho, alto, molde.zonas);
  plataforma.liberarImagen?.(zones!);
  const sh = pixeles(plataforma, shading!, ancho, alto);
  const exterior = new Uint8Array(ancho * alto);
  for (let p = 0; p < exterior.length; p++) exterior[p] = sh[p * 4 + 3]! < 128 ? 1 : 0;
  return new RenderizadorVista(plataforma, { shading: shading!, highlights: highlights!, fixed: fixed! }, mapa, exterior);
}
