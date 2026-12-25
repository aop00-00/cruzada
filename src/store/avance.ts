import { create } from 'zustand';
import { huella, loQueSeManda, SIN_AVANCE, type Avance } from '../model/ruta';
import { useDiseno } from './diseno';

/** En qué va cada diseño se guarda aparte: no le cambia la fecha al diseño. En los respaldos viaja junto a él. */
const LLAVE = 'cruzada:avance';
type Avances = Record<string, Avance>;
const leer = (): Avances => {
  try {
    const de = JSON.parse(localStorage.getItem(LLAVE) ?? '{}') as Record<string, Partial<Avance>> | null;
    return Object.fromEntries(Object.entries(de ?? {}).map(([id, a]) => [id, { ...SIN_AVANCE, ...a }]));
  } catch {
    return {};
  }
};

export const useAvance = create<{ de: Avances }>()(() => ({ de: leer() }));
useAvance.subscribe(({ de }) => { try { localStorage.setItem(LLAVE, JSON.stringify(de)); } catch { /* sin permiso para guardar: dura lo que la app siga abierta */ } });
// Otra ventana avanzó.
globalThis.addEventListener?.('storage', (e) => { if ((e as StorageEvent).key === LLAVE) useAvance.setState({ de: leer() }); });

/** Siempre el mismo objeto si no ha cambiado: uno nuevo en cada lectura haría dibujar sin parar. */
export const avanceDe = (id: string, { de } = useAvance.getState()): Avance => de[id] ?? SIN_AVANCE;

const cambiar = (f: (a: Avance) => Partial<Avance>) => {
  const id = useDiseno.getState().diseno?.id;
  if (id) useAvance.setState((s) => ({ de: { ...s.de, [id]: { ...avanceDe(id, s), ...f(avanceDe(id, s)) } } }));
};

/** Esta parte ya se decidió, aunque se quede como estaba. */
export function marcarZona(zona: string) {
  cambiar(({ zonas }) => (zonas.includes(zona) ? {} : { zonas: [...zonas, zona] }));
  if (useTurno.getState().zona === zona) useTurno.setState({ zona: null });
}
/** Al deshacer también se regresa lo que estaba decidido. */
export const ponerDecididas = (f: (zonas: string[]) => string[]) => cambiar(({ zonas }) => ({ zonas: f(zonas) }));
/** El guante de ahorita ya se vio por ese lado. */
export function marcarVista(vista: string) {
  const { diseno } = useDiseno.getState();
  if (!diseno) return;
  const de = huella(diseno), a = avanceDe(diseno.id), vistas = a.de === de ? a.vistas : [];
  if (!vistas.includes(vista)) cambiar(() => ({ de, vistas: [...vistas, vista] }));
}
/** Las partes que faltan van como venían. */
export const asiVan = () => cambiar(() => ({ asiVan: true }));
export const sinLogo = (si: boolean) => cambiar(() => ({ sinLogo: si }));
/** Ya se compartió o se descargó la ficha del diseño abierto. */
export function marcarMandado() {
  const { diseno } = useDiseno.getState();
  if (diseno) cambiar(() => ({ mandado: loQueSeManda(diseno) }));
}

export const ponerAvance = (id: string, avance: Avance) => useAvance.setState((s) => ({ de: { ...s.de, [id]: avance } }));
/** Una copia va donde iba el original, pero ella no se ha mandado. */
export function copiarAvance(de: string, a: string) {
  const avance = useAvance.getState().de[de];
  if (avance) ponerAvance(a, { ...avance, mandado: '' });
}
/** Olvida el de los diseños que ya no existen. */
export function limpiarAvance(existe: (id: string) => boolean) {
  const todos = Object.entries(useAvance.getState().de), quedan = todos.filter(([id]) => existe(id));
  if (quedan.length < todos.length) useAvance.setState({ de: Object.fromEntries(quedan) });
}

/** La parte que se acaba de elegir y a la que todavía no se le decide nada: es lo primero que atiende la guía. */
export const useTurno = create<{ zona: string | null }>()(() => ({ zona: null }));
useDiseno.subscribe((s, a) => { if (s.diseno?.id !== a.diseno?.id) useTurno.setState({ zona: null }); });
