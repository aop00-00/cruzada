import type { Dibujo } from '../engine3d/tipos';
import { bordar } from './bordado';
import { ErrorDeImagen, preparar } from './preparar';
import { relieve } from './relieve';
import { pintarTono, type Tono } from './tono';

/** La misma operación, que con `tono` se hace sobre el dibujo calado. */
const calable = <R>(f: (d: Dibujo, medida: [number, number]) => R) => (d: Dibujo, medida: [number, number], tono?: Tono | null) => f(tono ? pintarTono(d, tono) : d, medida);

export const OPERACIONES = { preparar, pintarTono, relieve: calable(relieve), bordar: calable(bordar) };
export type Operaciones = typeof OPERACIONES;

export interface Pedido { n: number; op: keyof Operaciones; datos: unknown[] }
export type Entrega = { n: number; bien: true; r: unknown } | { n: number; bien: false; error: string; esperado: boolean };

/** Los arreglos de píxeles se entregan sin copiarlos. */
function buferes(v: unknown, s: Transferable[] = []): Transferable[] {
  if (ArrayBuffer.isView(v)) s.push(v.buffer as ArrayBuffer);
  else if (v && typeof v === 'object') for (const x of Object.values(v)) buferes(x, s);
  return s;
}

// Fuera del worker (pruebas, o un navegador que no lo permite) sólo se usan las operaciones.
if (typeof document === 'undefined' && typeof self !== 'undefined' && typeof self.postMessage === 'function') {
  self.onmessage = ({ data: { n, op, datos } }: MessageEvent<Pedido>) => {
    let e: Entrega;
    try {
      e = { n, bien: true, r: (OPERACIONES[op] as (...a: unknown[]) => unknown)(...datos) };
    } catch (x) {
      e = { n, bien: false, error: x instanceof Error ? x.message : String(x), esperado: x instanceof ErrorDeImagen };
    }
    self.postMessage(e, { transfer: buferes(e) });
  };
}
