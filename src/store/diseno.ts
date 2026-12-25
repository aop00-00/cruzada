import { create } from 'zustand';
import { useStore } from 'zustand';
import { temporal, type TemporalState } from 'zundo';
import { conLogo, logoDe, mismaPose, type Diseno, type ElementoGrafico, type ElementoImagen, type ElementoTexto, type LogoDiseno, type ZonaDiseno } from '../model/diseno';

/** Pasos de deshacer que se conservan (el mínimo pedido es 50). */
export const PASOS_HISTORIAL = 100;

interface EstadoDiseno {
  diseno: Diseno | null;
  /** Carga un diseño y limpia el historial. */
  cargar(d: Diseno): void;
  /** `gesto`: los cambios seguidos con el mismo gesto (deslizar en el selector de color) son un solo paso de historial. */
  cambiarZona(zonaId: string, cambios: Partial<ZonaDiseno>, gesto?: string): void;
  /** Mueve, escala, gira o cambia la aplicación de un logo, de la marca o propio. Un paso de historial. */
  cambiarLogo(logoId: string, cambios: Partial<LogoDiseno>): void;
  /** Regresa el logo a su lugar, tamaño y giro originales (los da el molde). Conserva la aplicación. */
  restablecerLogo(logoId: string, original: LogoDiseno): void;
  /** Logos y textos de quien diseña. Cada llamada es un paso de historial, salvo los cambios seguidos de un mismo `gesto`. */
  agregarElemento(e: ElementoGrafico): void;
  cambiarElemento(id: string, cambios: CambiosElemento, gesto?: string): void;
  eliminarElemento(id: string): void;
  /** No es un paso de historial. */
  renombrar(nombre: string): void;
  /** Notas para el proveedor. Tampoco. */
  anotar(notas: string): void;
}

/** Lo propio de un elemento; su lugar y aplicación van por `cambiarLogo`. */
export type CambiosElemento = Partial<Pick<ElementoImagen, 'nombre' | 'archivoId' | 'fondo' | 'colorId'> | Pick<ElementoTexto, 'texto' | 'tipografiaId' | 'colorId'>>;

type Historico = Pick<EstadoDiseno, 'diseno'>;

let ultimo: { gesto?: string; diseno: Diseno | null } = { diseno: null };

export const useDiseno = create<EstadoDiseno>()(
  temporal(
    (set, get) => {
      /** Guarda el diseño cambiado. Los cambios seguidos con el mismo gesto comparten un paso de historial. */
      const poner = (cambios: Partial<Diseno>, gesto?: string) => {
        const d = get().diseno!, historial = useDiseno.temporal.getState();
        // Sigue siendo el mismo gesto si nada más cambió el diseño desde la última vez.
        const sigue = !!gesto && gesto === ultimo.gesto && d === ultimo.diseno;
        if (sigue) historial.pause();
        set({ diseno: { ...d, ...cambios, editado: new Date().toISOString() } });
        if (sigue) historial.resume();
        ultimo = { gesto, diseno: get().diseno };
      };
      /** Fuera del historial: ↶ es para el guante, y deshacer un color no debe regresar el nombre o las notas de antes. */
      const ponerAparte = (cambios: Pick<Partial<Diseno>, 'nombre' | 'notas'>) => {
        const historial = useDiseno.temporal.getState();
        historial.pause();
        set({ diseno: { ...get().diseno!, ...cambios, editado: new Date().toISOString() } });
        historial.resume();
      };
      return {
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
          poner({ zonas: { ...d.zonas, [zonaId]: nueva } }, gesto);
        },
        cambiarLogo(logoId, cambios) {
          const d = get().diseno, actual = d && logoDe(d, logoId);
          if (!d || !actual) return;
          const nuevo = { ...actual, ...cambios };
          if (nuevo.aplicacionId === actual.aplicacionId && mismaPose(nuevo, actual)) return;
          const { logos, elementos } = conLogo(d, logoId, cambios);
          poner({ logos, elementos });
        },
        restablecerLogo(logoId, { centro, eje, escala, giro }) {
          get().cambiarLogo(logoId, { centro, eje, escala, giro });
        },
        agregarElemento(e) {
          const d = get().diseno;
          if (d) poner({ elementos: [...d.elementos, e] });
        },
        cambiarElemento(id, cambios, gesto) {
          const d = get().diseno, actual = d?.elementos.find((e) => e.id === id);
          if (!d || !actual || Object.entries(cambios).every(([k, v]) => actual[k as keyof ElementoGrafico] === v)) return;
          poner({ elementos: d.elementos.map((e) => (e === actual ? ({ ...e, ...cambios } as ElementoGrafico) : e)) }, gesto);
        },
        eliminarElemento(id) {
          const d = get().diseno;
          if (d?.elementos.some((e) => e.id === id)) poner({ elementos: d.elementos.filter((e) => e.id !== id) });
        },
        renombrar(nombre) {
          const limpio = nombre.trim(), d = get().diseno;
          if (d && limpio && limpio !== d.nombre) ponerAparte({ nombre: limpio });
        },
        anotar(notas) {
          const d = get().diseno;
          if (d && notas !== (d.notas ?? '')) ponerAparte({ notas: notas || undefined });
        },
      };
    },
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
