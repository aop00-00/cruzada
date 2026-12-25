import { create } from 'zustand';

/** Lo que la guía enseña a hacer. Cada cosa se señala hasta que se hace una vez. */
const LECCIONES = ['empezar', 'zona', 'color', 'acabado', 'girar', 'logo', 'mover', 'aplicacion', 'revisar', 'mandar'] as const;
export type Leccion = (typeof LECCIONES)[number];
const esLeccion = (id: string): id is Leccion => (LECCIONES as readonly string[]).includes(id);

interface EstadoGuia {
  activa: boolean;
  /** Lo que ya sabe hacer. */
  sabe: readonly Leccion[];
  /** Cerró una señal: la guía calla hasta que haga algo. */
  pausa: boolean;
  /** Señales cerradas seguidas, sin haberles hecho caso. A la segunda se apaga. */
  cerradas: number;
  /** Se acaba de apagar: enseña un momento dónde se vuelve a prender. */
  despedida: boolean;
  /** Cuántas veces se ha tocado «Guíame». */
  encendida: number;
  /** La zona que se está señalando sobre el guante. */
  senalada: string | null;
}

const LLAVE = 'cruzada:guia';
function leer(): Pick<EstadoGuia, 'activa' | 'sabe'> {
  try {
    const { activa, sabe } = JSON.parse(localStorage.getItem(LLAVE) ?? '{}') as { activa?: unknown; sabe?: unknown };
    return { activa: activa !== false, sabe: Array.isArray(sabe) ? sabe.filter(esLeccion) : [] };
  } catch {
    return { activa: true, sabe: [] };
  }
}

export const useGuia = create<EstadoGuia>()(() => ({ ...leer(), pausa: false, cerradas: 0, despedida: false, encendida: 0, senalada: null }));
useGuia.subscribe(({ activa, sabe }, a) => {
  if (activa !== a.activa || sabe !== a.sabe) try { localStorage.setItem(LLAVE, JSON.stringify({ activa, sabe })); } catch { /* sin permiso para guardar */ }
});

export const aprendio = (l: Leccion) => useGuia.setState((s) => (s.sabe.includes(l) ? s : { sabe: [...s.sabe, l], cerradas: 0 }));

/** Quita una señal. Quien quita dos seguidas no quiere guía: se apaga y enseña dónde se prende. */
export const cerrarSenal = (id: string) => useGuia.setState((s) => (s.cerradas
  ? { activa: false, cerradas: 0, pausa: false, despedida: true }
  : { cerradas: 1, pausa: true, sabe: esLeccion(id) && !s.sabe.includes(id) ? [...s.sabe, id] : s.sabe }));

/** «Guíame»: vuelve a empezar desde lo que se tiene enfrente. */
export const encenderGuia = () => useGuia.setState((s) => ({ activa: true, sabe: [], pausa: false, cerradas: 0, despedida: false, encendida: s.encendida + 1 }));
