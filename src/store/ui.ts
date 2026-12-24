import { create } from 'zustand';
import type { VistaId } from '../model/molde';

export type Pestana = 'color' | 'acabado' | 'logos';

interface EstadoUI {
  vista: VistaId;
  /** Vista del modelo 3D (ids en molde.modelo3d.vistas). */
  vista3d: string;
  /** Sube en cada petición de vista, para regresar aunque sea la misma. */
  pulsoVista: number;
  zonaSeleccionada: string | null;
  /** Se incrementa en cada selección para reiniciar la animación del contorno. */
  pulsoSeleccion: number;
  pestana: Pestana;
  setVista(v: VistaId): void;
  setVista3d(v: string): void;
  seleccionarZona(id: string | null): void;
  setPestana(p: Pestana): void;
}

export const useUI = create<EstadoUI>()((set) => ({
  vista: 'dorso',
  vista3d: 'dorso',
  pulsoVista: 0,
  zonaSeleccionada: 'dorso',
  pulsoSeleccion: 0,
  pestana: 'color',
  setVista: (vista) => set({ vista }),
  setVista3d: (vista3d) => set((s) => ({ vista3d, pulsoVista: s.pulsoVista + 1 })),
  seleccionarZona: (zonaSeleccionada) => set((s) => ({ zonaSeleccionada, pulsoSeleccion: s.pulsoSeleccion + 1 })),
  setPestana: (pestana) => set({ pestana }),
}));
