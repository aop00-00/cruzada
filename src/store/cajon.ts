import { create } from 'zustand';
import { useUI, type Pestana } from './ui';

/** Dónde se detiene el cajón: escondido, una fila, todo lo de esa parte, la lista completa. */
export type Parada = 'cerrado' | 'asomado' | 'medio' | 'completo';
/** Qué enseña. */
export type Modo = Pestana | 'vistas' | 'logo' | 'revisar';

interface EstadoCajon {
  parada: Parada;
  /** Enseña las vistas en lugar de color, acabado o logos. */
  vistas: boolean;
  /** Los pasos, abiertos desde la píldora de arriba. */
  pasos: boolean;
  /** Mientras se mueve, la guía se esconde: lo que señala también se está moviendo. */
  moviendo: boolean;
  /** Celular acostado o computadora: en vez de cajón hay una columna al lado del guante, siempre abierta. */
  alLado: boolean;
}
export const useCajon = create<EstadoCajon>()(() => ({ parada: 'cerrado', vistas: false, pasos: false, moviendo: false, alLado: false }));

export const pararEn = (parada: Parada) => useCajon.setState({ parada });
/** Por lo menos una fila a la vista; si estaba la lista completa, regresa a la fila para que se vea el guante. */
export const asomar = () => useCajon.setState((s) => (s.parada === 'cerrado' || s.parada === 'completo' ? { parada: 'asomado' } : {}));
export const cerrarPasos = () => useCajon.setState({ pasos: false });
export const useAbierto = () => useCajon((s) => s.alLado || s.parada !== 'cerrado');

export function useModo(hayLogo: boolean): Modo {
  const revisa = useUI((s) => s.pantalla === 'revisar'), pestana = useUI((s) => s.pestana), vistas = useCajon((s) => s.vistas);
  return revisa ? 'revisar' : hayLogo ? 'logo' : vistas ? 'vistas' : pestana;
}

/** Botones de la barra: abren su parte del cajón y, si ya estaba abierta, lo esconden. Desde la lista completa regresan a su fila. */
export function abrirModo(modo: Pestana | 'vistas') {
  const ui = useUI.getState(), c = useCajon.getState(), actual = c.vistas ? 'vistas' : ui.pestana;
  if ((c.alLado || c.parada !== 'cerrado') && modo === actual) return pararEn(c.alLado || (c.parada === 'completo' && modo !== 'logos') ? 'asomado' : 'cerrado');
  useCajon.setState({ vistas: modo === 'vistas', pasos: false });
  if (modo !== 'vistas') ui.setPestana(modo);
  asomar();
}
