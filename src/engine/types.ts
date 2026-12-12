/**
 * Tipos del motor. El motor no conoce React, el store ni el catálogo:
 * recibe colores en hex y parámetros de acabado, y devuelve canvas.
 */

export type Ctx2D = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

/** Cualquier canvas 2D: HTMLCanvasElement, OffscreenCanvas o el de Node en pruebas. */
export interface Superficie {
  width: number;
  height: number;
  getContext(id: '2d', opciones?: CanvasRenderingContext2DSettings): Ctx2D | null;
}

export type ImagenFuente = CanvasImageSource;

/** Lo que el motor necesita del entorno. Se inyecta para poder correr en navegador, worker o Node. */
export interface Plataforma {
  crearCanvas(ancho: number, alto: number): Superficie;
  cargarImagen(url: string): Promise<ImagenFuente>;
  /** Libera la memoria de un canvas (importante en Safari iOS). */
  liberarCanvas?(c: Superficie): void;
  /** Libera una imagen (ImageBitmap.close). */
  liberarImagen?(img: ImagenFuente): void;
}

export interface ParametrosAcabado {
  brillo: number;
  contrasteSombra: number;
  tinteBrillo: number;
  gradiente: number;
}

export interface EstiloZona {
  /** Hex #RRGGBB */
  color: string;
  acabado: ParametrosAcabado;
}

export type EstilosZonas = Record<string, EstiloZona>;

export type Resolucion = 'preview' | 'completa';

export interface Caja {
  x: number;
  y: number;
  ancho: number;
  alto: number;
}

export function ctx2d(c: Superficie, opciones?: CanvasRenderingContext2DSettings): Ctx2D {
  const ctx = c.getContext('2d', opciones);
  if (!ctx) throw new Error('Canvas 2D no disponible');
  return ctx;
}
