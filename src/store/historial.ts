import type { Diseno } from '../model/diseno';
import { avanceDe, ponerDecididas } from './avance';
import { useDiseno } from './diseno';

/** Qué partes estaban decididas al dejar atrás cada diseño del historial: volver a él también regresa eso. */
const decididas = new WeakMap<Diseno, string[]>();
useDiseno.subscribe((s, { diseno: a }) => { if (a && s.diseno !== a) decididas.set(a, avanceDe(a.id).zonas); });

/** Lo que cambió con un paso del historial. */
export interface Cambio { zonas: string[]; logos: string[] }

/** Deshace o rehace, y dice qué cambió. El nombre y las notas no son parte del historial: se quedan los de ahora. */
export function andar(paso: 'undo' | 'redo'): Cambio | null {
  const { diseno: a } = useDiseno.getState(), h = useDiseno.temporal.getState();
  h[paso]();
  const { diseno: d } = useDiseno.getState();
  if (!a || !d || d === a) return null;
  const zonas = Object.keys(d.zonas).filter((z) => d.zonas[z] !== a.zonas[z]), antes = decididas.get(d) ?? [];
  const marca = Object.keys(d.logos).filter((l) => d.logos[l] !== a.logos[l]);
  const propios = [...new Set([...d.elementos, ...a.elementos].map((e) => e.id))].filter((id) => d.elementos.find((e) => e.id === id) !== a.elementos.find((e) => e.id === id));
  // Un guante distinto lleva su propia fecha, aunque ya haya estado así antes: con ella se sabe si su foto y su respaldo están al día.
  h.pause();
  useDiseno.setState({ diseno: { ...d, nombre: a.nombre, notas: a.notas, editado: new Date().toISOString() } });
  h.resume();
  if (zonas.length) ponerDecididas((ya) => [...ya.filter((z) => !zonas.includes(z)), ...zonas.filter((z) => antes.includes(z))]);
  return { zonas, logos: [...marca, ...propios] };
}
