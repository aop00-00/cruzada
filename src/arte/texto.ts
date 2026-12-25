import type { Dibujo } from '../engine3d/tipos';
import { pintar } from './imagen';
import { ErrorDeImagen } from './preparar';

export const LARGO_MAXIMO = 32;
/** Signos que traen todas las letras del catálogo. Cualquier otro lo pondría cada celular con su propia letra. */
const FUERA = /[^ -~¡-¬®-öø-ÿŒœ–—‘’“”•…€™]/g;

/** Deja sólo lo que se puede dibujar igual en cualquier equipo. */
export const limpiarTexto = (t: string) => [...t.normalize('NFC').replace(/\s/g, ' ').replace(FUERA, '')].slice(0, LARGO_MAXIMO).join('');

const familia = (id: string) => `Cruzada ${id}`;
const cargadas = new Map<string, Promise<void>>();

/** Baja una letra del catálogo y la deja lista para usarse también en la página. */
export function cargarLetra(id: string, url: string): Promise<void> {
  let p = cargadas.get(id);
  if (!p) {
    p = new FontFace(familia(id), `url("${url}")`).load().then((f) => { document.fonts.add(f); });
    cargadas.set(id, p);
    p.catch(() => cargadas.delete(id)); // sin conexión: se vuelve a intentar
  }
  return p.catch(() => { throw new ErrorDeImagen('No se pudo cargar esa letra. Revisa tu conexión.'); });
}

/** Valor de font-family para enseñar la letra en la página. */
export const fuenteCss = (id: string) => `"${familia(id)}", sans-serif`;

/** Dibuja el texto en blanco sobre transparente; el color se pone después. */
export async function dibujarTexto(texto: string, id: string, url: string): Promise<Dibujo> {
  await cargarLetra(id, url);
  const PRUEBA = 200, m = pintarMedida(texto, id, PRUEBA);
  // El tamaño más grande que cabe en 2000 px de lado y un millón de píxeles.
  const px = PRUEBA * Math.min(2000 / Math.max(m.w, m.h), Math.sqrt(1_000_000 / (m.w * m.h)));
  const f = px / PRUEBA, orilla = 4;
  return pintar(Math.ceil(m.w * f) + 2 * orilla, Math.ceil(m.h * f) + 2 * orilla, 1, (x) => {
    x.font = `${px}px ${fuenteCss(id)}`;
    x.fillStyle = '#fff';
    x.fillText(texto, m.izq * f + orilla, m.arriba * f + orilla);
  });
}

function pintarMedida(texto: string, id: string, px: number) {
  const x = document.createElement('canvas').getContext('2d')!;
  x.font = `${px}px ${fuenteCss(id)}`;
  const m = x.measureText(texto), izq = m.actualBoundingBoxLeft, arriba = m.actualBoundingBoxAscent;
  const w = izq + m.actualBoundingBoxRight, h = arriba + m.actualBoundingBoxDescent;
  if (!(w > 0 && h > 0)) throw new ErrorDeImagen('Escribe al menos una letra.');
  return { izq, arriba, w, h };
}
