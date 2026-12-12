import { create } from 'zustand';
import { useStore } from 'zustand';
import { temporal, type TemporalState } from 'zundo';
import type { Diseno, ZonaDiseno } from '../model/diseno';

/** Pasos de deshacer que se conservan (el mínimo pedido es 50). */
export const PASOS_HISTORIAL = 100;

interface EstadoDiseno {
  diseno: Diseno | null;
  /** Carga un diseño y limpia el historial. */
  cargar(d: Diseno): void;
  cambiarZona(zonaId: string, cambios: Partial<ZonaDiseno>): void;
  renombrar(nombre: string): void;
}

type Historico = Pick<EstadoDiseno, 'diseno'>;

export const useDiseno = create<EstadoDiseno>()(
  temporal(
    (set, get) => ({
      diseno: null,
      cargar(d) {
        set({ diseno: d });
        useDiseno.temporal.getState().clear();
      },
      cambiarZona(zonaId, cambios) {
        const d = get().diseno;
        const actual = d?.zonas[zonaId];
        if (!d || !actual) return;
        const nueva = { ...actual, ...cambios };
        if (nueva.colorId === actual.colorId && nueva.acabadoId === actual.acabadoId && nueva.materialId === actual.materialId) return;
        set({ diseno: { ...d, editado: new Date().toISOString(), zonas: { ...d.zonas, [zonaId]: nueva } } });
      },
      renombrar(nombre) {
        const d = get().diseno;
        const limpio = nombre.trim();
        if (!d || !limpio || limpio === d.nombre) return;
        set({ diseno: { ...d, nombre: limpio, editado: new Date().toISOString() } });
      },
    }),
    {
      limit: PASOS_HISTORIAL,
      partialize: (s): Historico => ({ diseno: s.diseno }),
      equality: (a, b) => a.diseno === b.diseno,
    },
  ),
);

export function useHistorial<T>(selector: (s: TemporalState<Historico>) => T): T {
  return useStore(useDiseno.temporal, selector);
}
