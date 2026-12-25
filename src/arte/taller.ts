import type { Entrega, Operaciones, Pedido } from './taller.worker';
import { ErrorDeImagen } from './preparar';

interface Trabajo {
  pedido: Pedido;
  bien(r: unknown): void;
  mal(e: Error): void;
}

/**
 * Los cálculos pesados (fondo, relieve, bordado) corren aparte para que el guante no se trabe mientras tanto.
 * Al worker se le da uno a la vez; los demás esperan aquí, donde todavía se puede adelantar lo que urge.
 */
let taller: Worker | null | undefined;
let enCurso: Trabajo | null = null;
let n = 0;
const fila: Trabajo[] = [];

function abrir(): Worker | null {
  if (taller !== undefined) return taller;
  try {
    const w = new Worker(new URL('./taller.worker.ts', import.meta.url), { type: 'module' });
    w.onmessage = ({ data }: MessageEvent<Entrega>) => {
      const t = enCurso;
      if (t?.pedido.n !== data.n) return;
      if (data.bien) t.bien(data.r);
      else t.mal(data.esperado ? new ErrorDeImagen(data.error) : new Error(data.error));
      siguiente();
    };
    // No arrancó (o se cayó): lo pendiente y lo que siga se hace aquí mismo.
    w.onerror = () => {
      taller = null;
      w.terminate();
      if (enCurso) void aqui(enCurso);
    };
    taller = w;
  } catch {
    taller = null;
  }
  return taller;
}

function siguiente() {
  // Primero los dibujos que se están agregando. De lo demás, lo último que se pidió: es lo que se está viendo.
  const i = fila.findIndex((t) => t.pedido.op === 'preparar');
  enCurso = (i < 0 ? fila.pop() : fila.splice(i, 1)[0]) ?? null;
  if (!enCurso) return;
  const w = abrir();
  if (w) w.postMessage(enCurso.pedido);
  else void aqui(enCurso);
}

async function aqui({ pedido: { op, datos }, bien, mal }: Trabajo) {
  try {
    const { OPERACIONES } = await import('./taller.worker');
    bien((OPERACIONES[op] as (...a: unknown[]) => unknown)(...datos));
  } catch (e) {
    mal(e as Error);
  }
  setTimeout(siguiente); // entre uno y otro la pantalla puede responder
}

export function enTaller<K extends keyof Operaciones>(op: K, ...datos: Parameters<Operaciones[K]>): Promise<ReturnType<Operaciones[K]>> {
  return new Promise((bien, mal) => {
    fila.push({ pedido: { n: ++n, op, datos }, bien: bien as (r: unknown) => void, mal });
    if (!enCurso) siguiente();
  });
}
