import type { ArteLogo, Dibujo } from '../engine3d/tipos';
import { aUrl } from './imagen';
import type { Fondo, Preparado, ReglasDeTamano } from './preparar';
import { enTaller } from './taller';

export { leerImagen } from './imagen';
export { PESO_MAXIMO, tipoDeImagen, type TipoDeImagen } from './tipos';
export { ErrorDeImagen, type Fondo, type ReglasDeTamano } from './preparar';
export { cargarLetra, dibujarTexto, fuenteCss, LARGO_MAXIMO, limpiarTexto } from './texto';

export interface Arte extends ArteLogo {
  /** Imagen chica para las listas (data: URL). */
  vista: string;
  /** Qué se hizo con el fondo; null si la imagen no trae uno que se pueda quitar. */
  fondo: Fondo | null;
  /** Píxeles del original en cada unidad del guante, ya recortado. */
  detalle: number;
}

/** Convierte un dibujo en un logo que se puede poner en el guante. El relieve y el bordado se calculan al pedirlos; el motor los conserva. */
export async function crearArte(clave: string, d: Dibujo, reglas: ReglasDeTamano & { escala: [number, number] }, fondo?: Fondo | null): Promise<Arte> {
  const p: Preparado = await enTaller('preparar', d, { tamano: reglas.tamano, largo: reglas.largo }, fondo);
  const { color, medida } = p;
  return {
    clave, medida, color, escala: reglas.escala, vista: aUrl(p.chico), fondo: p.fondo, detalle: color.ancho / medida[0],
    relieve: () => enTaller('relieve', color, medida),
    bordado: () => enTaller('bordar', color, medida),
  };
}
