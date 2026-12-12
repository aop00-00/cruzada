import { create } from 'zustand';
import type { VistaId } from '../model/molde';

export type Pestana = 'color' | 'acabado' | 'logos';

interface EstadoUI {
  vista: VistaId;
  zonaSeleccionada: string | null;
  /** Se incrementa en cada selección para reiniciar la animación del contorno. */
  pulsoSeleccion: number;
  pestana: Pestana;
  setVista(v: VistaId): void;
  seleccionarZona(id: string | null): void;
  setPestana(p: Pestana): void;
}

export const useUI = create<EstadoUI>()((set) => ({
  vista: 'dorso',
  zonaSeleccionada: 'dorso',
  pulsoSeleccion: 0,
  pestana: 'color',
  setVista: (vista) => set({ vista }),
  seleccionarZona: (zonaSeleccionada) => set((s) => ({ zonaSeleccionada, pulsoSeleccion: s.pulsoSeleccion + 1 })),
  setPestana: (pestana) => set({ pestana }),
}));
