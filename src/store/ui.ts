import { create } from 'zustand';
import { conLogo, type LogoDiseno, type Diseno } from '../model/diseno';
import type { VistaId } from '../model/molde';
import { useDiseno } from './diseno';

export type Pestana = 'color' | 'acabado' | 'logos';
/** `propio`: lo que sólo tienen los logos de quien diseña (cambiar la imagen o el texto, quitar el fondo). */
export type PestanaLogo = 'propio' | 'aplicacion' | 'color' | 'tamano';
export type Pantalla = 'bienvenida' | 'disenos' | 'editor' | 'revisar';

/** Mensaje breve que se quita solo. */
export interface Aviso {
  texto: string;
  tono: 'bien' | 'mal';
}

/** Cambio de un logo que se ve en el guante pero todavía no se guarda (dedo sobre un control). */
export interface LogoEnVivo {
  id: string;
  cambios: Partial<LogoDiseno>;
}

interface EstadoUI {
  pantalla: Pantalla;
  /** En el editor: se llegó desde la revisión a cambiar algo, y ahí se regresa. */
  corrige: boolean;
  /** El guante llena la pantalla y sólo se puede ver: para editar hay que reducirlo. */
  completa: boolean;
  aviso: Aviso | null;
  /** Hay una versión nueva de la app: esto la instala. */
  actualizar: (() => void) | null;
  /** En la lista: el producto que se carga por detrás para sacar las fotos que faltan. El diseño abierto sigue siendo el mismo. */
  retratandoDe: string | null;
  /** Se está escribiendo un texto: el elemento que se cambia, o null si es nuevo. */
  escribiendo: { id: string | null } | null;
  /** Se está preparando un logo propio. */
  preparando: boolean;
  /** Está abierta la ficha para el proveedor. */
  mandando: boolean;
  vista: VistaId;
  /** Vista del modelo 3D (ids en molde.modelo3d.vistas). */
  vista3d: string;
  /** Sube en cada petición de vista, para regresar aunque sea la misma. Sólo esto mueve la cámara. */
  pulsoVista: number;
  zonaSeleccionada: string | null;
  /** Se incrementa en cada selección para reiniciar la animación del contorno. */
  pulsoSeleccion: number;
  logoSeleccionado: string | null;
  /** Sube al elegir un logo de la lista: el guante gira hasta mostrarlo. */
  pulsoEnfocar: number;
  logoEnVivo: LogoEnVivo | null;
  /** Ya movió un logo con el dedo: sobra la indicación de arrastrar. */
  yaArrastro: boolean;
  pestana: Pestana;
  pestanaLogo: PestanaLogo;
  setPantalla(p: Pantalla, corrige?: boolean, completa?: boolean): void;
  avisar(texto: string, tono?: Aviso['tono']): void;
  quitarAviso(): void;
  setEscribiendo(e: EstadoUI['escribiendo']): void;
  setPreparando(si: boolean): void;
  setMandando(si: boolean): void;
  setVista(v: VistaId): void;
  setVista3d(v: string): void;
  /** La cámara ya está en esa vista: sólo cambia la pestaña activa. */
  marcarVista3d(v: string): void;
  /** Elige una zona y suelta el logo. */
  seleccionarZona(id: string | null): void;
  /** Elige un logo, o ninguno con null. `zonaId`: zona que queda elegida (la que da color al logo). */
  seleccionarLogo(id: string | null, zonaId: string | null): void;
  enfocarLogo(): void;
  /** Muestra un cambio sin guardarlo. */
  previsualizarLogo(id: string, cambios: Partial<LogoDiseno>): void;
  /** Guarda lo que se estaba mostrando, en un solo paso de deshacer. */
  confirmarLogo(): void;
  marcarArrastre(): void;
  setPestana(p: Pestana): void;
  setPestanaLogo(p: PestanaLogo): void;
}

export const useUI = create<EstadoUI>()((set, get) => ({
  pantalla: 'editor',
  corrige: false,
  completa: false,
  aviso: null,
  actualizar: null,
  retratandoDe: null,
  escribiendo: null,
  preparando: false,
  mandando: false,
  vista: '',
  vista3d: '',
  pulsoVista: 0,
  zonaSeleccionada: null,
  pulsoSeleccion: 0,
  logoSeleccionado: null,
  pulsoEnfocar: 0,
  logoEnVivo: null,
  yaArrastro: false,
  pestana: 'color',
  pestanaLogo: 'aplicacion',
  setPantalla: (pantalla, corrige = false, completa = false) => set((s) => (s.pantalla === pantalla ? { corrige, completa } : { pantalla, corrige, completa, mandando: false, aviso: null })), // el aviso hablaba de la otra pantalla
  avisar: (texto, tono = 'bien') => set({ aviso: { texto, tono } }),
  quitarAviso: () => set({ aviso: null }),
  setEscribiendo: (escribiendo) => set({ escribiendo, aviso: null }),
  setPreparando: (preparando) => set({ preparando }),
  setMandando: (mandando) => set({ mandando }),
  setVista: (vista) => set({ vista }),
  setVista3d: (vista3d) => set((s) => ({ vista3d, pulsoVista: s.pulsoVista + 1 })),
  marcarVista3d: (vista3d) => set({ vista3d }),
  seleccionarZona: (zonaSeleccionada) => set((s) => ({ zonaSeleccionada, logoSeleccionado: null, logoEnVivo: null, pulsoSeleccion: s.pulsoSeleccion + 1 })),
  seleccionarLogo: (logoSeleccionado, zonaSeleccionada) => set({ logoSeleccionado, zonaSeleccionada, logoEnVivo: null }),
  enfocarLogo: () => set((s) => ({ pulsoEnfocar: s.pulsoEnfocar + 1 })),
  previsualizarLogo: (id, cambios) => set({ logoEnVivo: { id, cambios } }),
  confirmarLogo: () => {
    const v = get().logoEnVivo;
    if (!v) return;
    set({ logoEnVivo: null });
    useDiseno.getState().cambiarLogo(v.id, v.cambios);
  },
  marcarArrastre: () => set({ yaArrastro: true }),
  setPestana: (pestana) => set({ pestana }),
  setPestanaLogo: (pestanaLogo) => set({ pestanaLogo }),
}));

// Deshacer, rehacer o cargar otro diseño descarta lo que no se había guardado.
useDiseno.subscribe((s, antes) => {
  if (s.diseno !== antes.diseno && useUI.getState().logoEnVivo) useUI.setState({ logoEnVivo: null });
});

/** El diseño con el cambio en vivo encima. */
export function conLogoEnVivo(diseno: Diseno, vivo: LogoEnVivo | null): Diseno {
  return vivo ? conLogo(diseno, vivo.id, vivo.cambios) : diseno;
}
