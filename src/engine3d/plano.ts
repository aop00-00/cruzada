import type { Punto } from './manchas';

/** Qué hay en cada parte de una foto del guante, para saber dónde poner los números. Puntos en px de la foto. */
export interface Plano {
  /** Cuadrícula sobre la foto, fila por fila desde arriba: 0 afuera del guante, 1 una pieza sin zona, 2 en adelante la zona `zonas[n - 2]`. */
  ancho: number;
  alto: number;
  cuadros: Uint8Array;
  zonas: string[];
  /** Los cuadros con un dibujo impreso que no se debe tapar, si no viene en `logos`. */
  impreso?: Uint8Array;
  /** Los logos que se ven: sus esquinas, un punto que sí cae sobre el dibujo, no en un hueco, y varios repartidos por todo el dibujo. */
  logos: { id: string; esquinas: Punto[]; punto: Punto; trazos: Punto[] }[];
  /** Las zonas que son un dibujo dentro de un logo. */
  dibujos: { zona: string; punto: Punto; trazos: Punto[] }[];
}
