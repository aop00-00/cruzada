import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Dibujo } from '../../src/engine3d/tipos';

/** Un worker que contesta cuando se le dice. */
class Falso {
  static ultimo: Falso;
  onmessage: ((e: { data: unknown }) => void) | null = null;
  onerror: (() => void) | null = null;
  pedidos: { n: number; op: string; datos: unknown[] }[] = [];
  terminado = false;
  constructor() { Falso.ultimo = this; }
  postMessage(p: Falso['pedidos'][number]) { this.pedidos.push(p); }
  terminate() { this.terminado = true; }
  contestar(r: unknown) { this.onmessage!({ data: { n: this.pedidos.at(-1)!.n, bien: true, r } }); }
}

const cuadro = (): Dibujo => {
  const datos = new Uint8Array(20 * 20 * 4);
  for (let y = 5; y < 15; y++) for (let x = 5; x < 15; x++) datos.set([200, 0, 0, 255], (y * 20 + x) * 4);
  return { ancho: 20, alto: 20, datos };
};
const REGLAS = { tamano: 1.9, largo: 5 };

describe('taller', () => {
  let enTaller: typeof import('../../src/arte/taller').enTaller;
  beforeEach(async () => {
    vi.resetModules();
    vi.stubGlobal('Worker', Falso);
    ({ enTaller } = await import('../../src/arte/taller'));
  });
  afterEach(() => void vi.unstubAllGlobals());

  it('lo que se está agregando no espera a los bordados pendientes, y de ésos va antes el último que se pidió', async () => {
    const orden: string[] = [], d = cuadro();
    const pedir = (nombre: string, p: Promise<unknown>) => p.then((r) => orden.push(`${nombre}=${r}`));
    const todos = [
      pedir('a', enTaller('bordar', d, [1, 1])), pedir('b', enTaller('bordar', d, [1, 1])), pedir('c', enTaller('relieve', d, [1, 1])),
      pedir('nuevo', enTaller('preparar', d, REGLAS)),
    ];
    const w = Falso.ultimo;
    for (let i = 1; i <= 4; i++) {
      expect(w.pedidos).toHaveLength(i); // de uno en uno
      w.contestar(i);
    }
    await Promise.all(todos);
    expect(orden).toEqual(['a=1', 'nuevo=2', 'c=3', 'b=4']);
  });

  it('si el worker no arranca, todo se hace en la misma página', async () => {
    const pedidos = [enTaller('preparar', cuadro(), REGLAS), enTaller('preparar', cuadro(), REGLAS)];
    Falso.ultimo.onerror!();
    const [a, b] = await Promise.all(pedidos);
    expect(Falso.ultimo.terminado).toBe(true);
    expect(a!.medida[0]).toBeCloseTo(b!.medida[0]);
    await expect(enTaller('preparar', { ancho: 20, alto: 20, datos: new Uint8Array(1600) }, REGLAS)).rejects.toThrow(/vacía/);
    // Un error no detiene la fila.
    expect((await enTaller('preparar', cuadro(), REGLAS)).medida).toHaveLength(2);
  });
});
