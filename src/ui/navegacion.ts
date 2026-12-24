import { useUI, type Pantalla } from '../store/ui';

interface Paso {
  pantalla: Pantalla;
  /** Se abrió desde la lista: «atrás» regresa a ella. */
  desdeLista?: boolean;
}

const poner = (pantalla: Pantalla) => useUI.getState().setPantalla(pantalla);

/** Hace que el botón «atrás» del teléfono regrese del editor a la lista, en vez de cerrar la app. */
export function iniciarNavegacion(pantalla: Pantalla): () => void {
  history.replaceState({ pantalla } satisfies Paso, '');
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
}

export function irAMisDisenos() {
  if ((history.state as Paso | null)?.desdeLista) return history.back();
  history.replaceState({ pantalla: 'disenos' } satisfies Paso, '');
  poner('disenos');
}
