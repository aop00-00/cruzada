import type { Entrega, Operaciones, Pedido } from './taller.worker';
import { ErrorDeImagen } from './preparar';

/** Los cálculos pesados (fondo, relieve, bordado) corren aparte para que el guante no se trabe mientras tanto. */
let taller: Worker | null | undefined;
let n = 0;
const esperan = new Map<number, { bien(r: unknown): void; mal(e: Error): void; pedido: Pedido }>();

function abrir(): Worker | null {
  if (taller !== undefined) return taller;
  try {
    const w = new Worker(new URL('./taller.worker.ts', import.meta.url), { type: 'module' });
    w.onmessage = ({ data }: MessageEvent<Entrega>) => {
      const e = esperan.get(data.n);
      esperan.delete(data.n);
      if (data.bien) e?.bien(data.r);
      else e?.mal(data.esperado ? new ErrorDeImagen(data.error) : new Error(data.error));
    };
    // No arrancó (o se cayó): lo pendiente y lo que siga se hace aquí mismo.
    w.onerror = () => {
      taller = null;
      w.terminate();
      const pendientes = [...esperan.values()];
      esperan.clear();
      for (const p of pendientes) aqui(p.pedido).then(p.bien, p.mal);
    };
    taller = w;
  } catch {
    taller = null;
  }
  return taller;
}

async function aqui({ op, datos }: Pedido): Promise<unknown> {
  const { OPERACIONES } = await import('./taller.worker');
  return (OPERACIONES[op] as (...a: unknown[]) => unknown)(...datos);
}

export function enTaller<K extends keyof Operaciones>(op: K, ...datos: Parameters<Operaciones[K]>): Promise<ReturnType<Operaciones[K]>> {
  const pedido: Pedido = { n: ++n, op, datos }, w = abrir();
  if (!w) return aqui(pedido) as Promise<ReturnType<Operaciones[K]>>;
  return new Promise((bien, mal) => {
    esperan.set(pedido.n, { bien: bien as (r: unknown) => void, mal, pedido });
    w.postMessage(pedido);
  });
}
