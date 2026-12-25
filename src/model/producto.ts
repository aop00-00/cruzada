import type { Molde, Producto } from './molde';

const mayuscula = (t: string) => t[0]!.toUpperCase() + t.slice(1);

/**
 * El nombre de lo que se diseña, listo para meterlo en una frase: «tu guante», «la careta», «del protector». Los textos de la app salen de
 * aquí, así un producto nuevo no obliga a revisar pantallas.
 */
export function palabras({ nombre, genero }: Producto) {
  const f = genero === 'f', el = `${f ? 'la' : 'el'} ${nombre}`;
  return {
    nombre, genero, Nombre: mayuscula(nombre),
    el, El: mayuscula(el), del: f ? `de ${el}` : `del ${nombre}`, al: f ? `a ${el}` : `al ${nombre}`,
    un: `${f ? 'una' : 'un'} ${nombre}`, tu: `tu ${nombre}`,
    /** Lo que concuerda con él: «ya lo viste completo», «gírala». */
    lo: f ? ('la' as const) : ('lo' as const), o: f ? 'a' : 'o',
  };
}
export type Palabras = ReturnType<typeof palabras>;

/** Va en dos piezas, una espejo de la otra. */
export const esPar = (molde: Molde) => molde.modelo3d?.vistas[0]?.guante !== 'unico';
