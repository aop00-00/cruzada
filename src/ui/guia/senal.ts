import type { Palabras } from '../../model/producto';
import type { Ruta } from '../../model/ruta';
import type { Pestana } from '../../store/ui';
import type { Leccion } from './estado';

/** Lo que se señala: un control marcado con `data-guia="nombre"`, una zona o un logo sobre el guante, o el guante completo. */
export type Blanco = { control: string; dice?: string } | { zona: string } | { logo: string } | { guante: true };

export interface Senal {
  id: Leccion | 'sigue' | 'vistas' | 'faltan' | 'listo' | 'adios';
  /** Se señala el primero que esté a la vista. */
  blancos: Blanco[];
  gesto: 'tocar' | 'arrastrar' | 'girar';
  /** De qué se está hablando (la parte o el logo), en un renglón chico arriba de la frase. */
  de?: string;
  dice: string;
  /** Ya sabe usarla: sólo se le recuerda qué sigue. */
  discreta?: boolean;
  /** Sin ×: es la única señal, o se quita sola. */
  fija?: boolean;
}

/** Todo lo que la guía mira para decidir. */
export interface Situacion {
  activa: boolean; pausa: boolean; despedida: boolean;
  sabe: readonly Leccion[];
  pantalla: 'bienvenida' | 'disenos' | 'editor' | 'revisar';
  ruta: Ruta;
  /** Sin guante 3D no se gira ni se ponen logos. */
  con3D: boolean;
  /** Su nombre, para las frases. */
  t: Pick<Palabras, 'el' | 'lo' | 'o'>;
  vistas: { id: string; nombre: string }[];
  /** La vista que se está viendo ahora. */
  vista: string | null;
  pestana: Pestana;
  /** El cajón enseña las vistas, o la lista de todas las partes. */
  viendoVistas: boolean; enLista: boolean;
  /** La parte elegida, y cuántos acabados admite. */
  zona: { id: string; nombre: string; acabados: number } | null;
  /** Acaba de elegir esa parte y todavía no le decide nada. */
  turno: boolean;
  logo: { id: string; nombre: string; propio: boolean } | null;
}

/**
 * Qué señalar ahora, o null si no hay nada que pedir. La guía no bloquea ni trae «Siguiente»: avanza cuando la persona HACE la cosa y, si
 * se va por otro lado, la sigue. La primera vez explica (lecciones); después sólo recuerda qué falta (discreta).
 */
export function senalDe(s: Situacion): Senal | null {
  const { ruta, zona, logo } = s, no = (l: Leccion) => !s.sabe.includes(l), enEditor = s.pantalla === 'editor';
  if (s.despedida && (enEditor || s.pantalla === 'revisar')) return { id: 'adios', blancos: [{ control: 'guiame' }], gesto: 'tocar', dice: 'Aquí la vuelves a prender', discreta: true, fija: true };
  if (!s.activa || s.pausa) return null;
  if (s.pantalla === 'bienvenida') return { id: 'empezar', blancos: [{ control: 'nuevo' }], gesto: 'tocar', dice: 'Empieza por aquí', fija: true };
  if (s.pantalla === 'disenos') return no('empezar') ? { id: 'empezar', blancos: [{ control: 'nuevo' }], gesto: 'tocar', dice: 'Toca aquí para hacer un diseño' } : null;

  if (!enEditor) {
    const falta = s.vistas.find((v) => !ruta.vistasVistas.includes(v.id));
    if (falta) return falta.id === s.vista ? null : { id: 'vistas', blancos: [{ control: `vista:${falta.id}` }], gesto: 'tocar', dice: `Ahora toca «${falta.nombre}»`, discreta: true };
    if (ruta.faltan.length) return { id: 'faltan', blancos: [{ control: 'asi-van' }], gesto: 'tocar', dice: ruta.faltan.length === 1 ? '¿Así va bien? Toca aquí' : '¿Así van bien? Toca aquí', discreta: true };
    if (ruta.faltaLogo) return { id: 'faltan', blancos: [{ control: 'sin-logo' }], gesto: 'tocar', dice: '¿No lleva logo? Toca aquí', discreta: true };
    return no('mandar') ? { id: 'mandar', blancos: [{ control: 'mandar' }], gesto: 'tocar', dice: `Ya ${s.t.lo} viste complet${s.t.o}. Mánda${s.t.lo}` } : null;
  }

  // Con un logo en la mano
  if (logo) {
    if (logo.propio && no('mover')) return { id: 'mover', blancos: [{ logo: logo.id }], gesto: 'arrastrar', dice: 'Arrástralo a su lugar' };
    if (no('aplicacion')) return { id: 'aplicacion', blancos: [{ control: 'aplicaciones' }, { control: 'abrir-aplicaciones', dice: 'Aquí eliges cómo va' }], gesto: 'tocar', de: logo.nombre, dice: `Elige cómo va en ${s.t.el}` };
    return { id: 'listo', blancos: [{ control: 'listo' }], gesto: 'tocar', dice: 'Cuando quede, toca Listo', discreta: true };
  }
  if (s.pestana === 'logos' && !s.viendoVistas) {
    if (ruta.faltaLogo) return { id: 'logo', blancos: [{ control: 'agregar-logo' }, { control: 'paso-logos', dice: 'Aquí van los logos' }], gesto: 'tocar', dice: 'Sube el logo de tu cliente o escribe su nombre', discreta: !no('logo') };
    if (ruta.faltan.length) return { id: 'faltan', blancos: [{ control: 'abrir-colores' }], gesto: 'tocar', dice: ruta.faltan.length === 1 ? 'Te falta pintar 1 parte' : `Te faltan ${ruta.faltan.length} partes por pintar`, discreta: true };
  } else {
    // Acaba de elegir una parte
    if (!s.viendoVistas && zona && s.turno) {
      if (s.pestana === 'acabado' && zona.acabados > 1) return { id: 'acabado', blancos: [{ control: 'acabados' }, { control: 'abrir-acabados' }], gesto: 'tocar', de: zona.nombre, dice: 'Elige su acabado', discreta: !no('acabado') };
      return { id: 'color', blancos: [{ control: 'colores' }, { control: 'abrir-colores' }], gesto: 'tocar', de: zona.nombre, dice: 'Elige su color', discreta: !no('color') };
    }
    const sigue = ruta.faltan[0], primera = sigue ?? zona ?? ruta.zonas[0];
    if ((no('zona') || no('color')) && primera) return { id: 'zona', blancos: [{ zona: primera.id }, { guante: true }], gesto: 'tocar', dice: 'Toca la parte que quieras pintar' };
    if (no('girar') && s.con3D) return { id: 'girar', blancos: [{ guante: true }], gesto: 'girar', dice: 'Desliza el dedo para darle la vuelta' };
    if (no('acabado') && zona && zona.acabados > 1) return { id: 'acabado', blancos: [{ control: 'acabados' }, { control: 'abrir-acabados', dice: 'Aquí eliges su acabado' }], gesto: 'tocar', de: zona.nombre, dice: 'Elige cómo se ve la piel' };
    if (sigue) return { id: 'sigue', blancos: [...(s.enLista ? [{ control: `parte:${sigue.id}` }] : []), s.con3D ? { zona: sigue.id } : { control: 'siguiente' }], gesto: 'tocar', de: 'Sigue', dice: sigue.nombre, discreta: true };
    if (ruta.faltaLogo) return { id: 'logo', blancos: [{ control: 'paso-logos' }], gesto: 'tocar', dice: 'Ya está pintado. Siguen los logos', discreta: true };
  }
  if (ruta.actual === 'revisar') return { id: 'revisar', blancos: [{ control: 'paso-revisar' }], gesto: 'tocar', dice: ruta.cambio ? `Cambiaste algo. Vuelve a revisar${s.t.lo}` : `${s.con3D ? 'Ya tiene colores y logos' : 'Ya tiene sus colores'}. Revísa${s.t.lo}`, discreta: true };
  return null; // revisado y sin cambios: no hay nada que pedir
}
