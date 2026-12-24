import { create } from 'zustand';
import { useStore } from 'zustand';
import { temporal, type TemporalState } from 'zundo';
import type { Diseno, LogoDiseno, ZonaDiseno } from '../model/diseno';

/** Pasos de deshacer que se conservan (el mínimo pedido es 50). */
export const PASOS_HISTORIAL = 100;

interface EstadoDiseno {
  diseno: Diseno | null;
  /** Carga un diseño y limpia el historial. */
  cargar(d: Diseno): void;
  /** `gesto`: los cambios seguidos con el mismo gesto (deslizar en el selector de color) son un solo paso de historial. */
  cambiarZona(zonaId: string, cambios: Partial<ZonaDiseno>, gesto?: string): void;
  /** Mueve, escala, gira o cambia la aplicación de un logo. Un paso de historial. */
  cambiarLogo(logoId: string, cambios: Partial<LogoDiseno>): void;
  /** Regresa el logo a su lugar, tamaño y giro originales (los da el molde). Conserva la aplicación. */
  restablecerLogo(logoId: string, original: LogoDiseno): void;
  renombrar(nombre: string): void;
}

type Historico = Pick<EstadoDiseno, 'diseno'>;

/** Mismo lugar, tamaño y giro. La aplicación no cuenta. */
export function mismaPose(a: LogoDiseno, b: LogoDiseno): boolean {
  return a.escala === b.escala && a.giro === b.giro && a.centro.every((v, i) => v === b.centro[i]) && a.eje.every((v, i) => v === b.eje[i]);
}

let ultimo: { gesto?: string; diseno: Diseno | null } = { diseno: null };

export const useDiseno = create<EstadoDiseno>()(
  temporal(
    (set, get) => ({
      diseno: null,
      cargar(d) {
        set({ diseno: d });
        useDiseno.temporal.getState().clear();
      },
      cambiarZona(zonaId, cambios, gesto) {
        const d = get().diseno;
        const actual = d?.zonas[zonaId];
        if (!d || !actual) return;
        const nueva = { ...actual, ...cambios };
        if (nueva.colorId === actual.colorId && nueva.acabadoId === actual.acabadoId && nueva.materialId === actual.materialId) return;
        const historial = useDiseno.temporal.getState();
        // Sigue siendo el mismo gesto si nada más cambió el diseño desde la última vez.
        const sigue = !!gesto && gesto === ultimo.gesto && d === ultimo.diseno;
        if (sigue) historial.pause();
        set({ diseno: { ...d, editado: new Date().toISOString(), zonas: { ...d.zonas, [zonaId]: nueva } } });
        if (sigue) historial.resume();
        ultimo = { gesto, diseno: get().diseno };
      },
      cambiarLogo(logoId, cambios) {
        const d = get().diseno;
        const actual = d?.logos[logoId];
        if (!d || !actual) return;
        const nuevo = { ...actual, ...cambios };
        if (nuevo.aplicacionId === actual.aplicacionId && mismaPose(nuevo, actual)) return;
        set({ diseno: { ...d, editado: new Date().toISOString(), logos: { ...d.logos, [logoId]: nuevo } } });
      },
      restablecerLogo(logoId, { centro, eje, escala, giro }) {
        get().cambiarLogo(logoId, { centro, eje, escala, giro });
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
