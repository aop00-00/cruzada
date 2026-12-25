import { useUI, type Pantalla } from '../store/ui';

interface Paso {
  pantalla: Pantalla;
  /** Tiene la lista detrás: «atrás» regresa a ella. */
  desdeLista?: boolean;
}

const poner = (pantalla: Pantalla) => useUI.getState().setPantalla(pantalla);

/** Hace que el botón «atrás» del teléfono regrese del editor a la lista, en vez de cerrar la app. */
export function iniciarNavegacion(pantalla: Pantalla): () => void {
  const paso = history.state as Paso | null;
  // La app abre en el último diseño, pero «atrás» lleva primero a la lista. Al recargar ya está puesta.
  if (pantalla !== 'editor' || !paso?.desdeLista) history.replaceState({ pantalla: 'disenos' } satisfies Paso, '');
  if (pantalla === 'editor' && !paso?.desdeLista) history.pushState({ pantalla, desdeLista: true } satisfies Paso, '');
  poner(pantalla);
  const alVolver = (e: PopStateEvent) => {
    // Una hoja abierta en una pantalla escondida dejaría la app sin responder.
    document.querySelectorAll('dialog[open]').forEach((d) => (d as HTMLDialogElement).close());
    poner((e.state as Paso | null)?.pantalla ?? 'disenos');
  };
  addEventListener('popstate', alVolver);
  return () => removeEventListener('popstate', alVolver);
}

export function irAlEditor() {
  history.pushState({ pantalla: 'editor', desdeLista: true } satisfies Paso, '');
  poner('editor');
  ignorarSegundoToque();
}

/** Quien toca dos veces en la lista pintaría lo que quedó debajo del dedo en el editor: ese segundo toque no cuenta. */
function ignorarSegundoToque() {
  const hasta = performance.now() + 350, tipos = ['pointerdown', 'pointerup', 'click'];
  const filtro = (e: Event) => {
    // La hora del toque, no la de cuando se atiende: en un equipo lento el aviso llega tarde.
    if (e.timeStamp < hasta) e.stopPropagation();
    else for (const t of tipos) removeEventListener(t, filtro, true);
  };
  for (const t of tipos) addEventListener(t, filtro, true);
}

export function irAMisDisenos() {
  if ((history.state as Paso | null)?.desdeLista) return history.back();
  history.replaceState({ pantalla: 'disenos' } satisfies Paso, '');
  poner('disenos');
}
