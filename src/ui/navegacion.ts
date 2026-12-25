import { useUI, type Pantalla } from '../store/ui';

interface Paso {
  pantalla: Pantalla;
  /** Tiene la lista detrás: «atrás» regresa a ella. */
  desdeLista?: boolean;
}

/** El último toque que contó. */
let toque: { hora: number; x: number; y: number; en: Element } | null = null;

function poner(pantalla: Pantalla) {
  useUI.getState().setPantalla(pantalla);
  if (toque) toque.hora = performance.now(); // la pantalla pudo tardar en cambiar
}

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
  for (const t of TOQUES) addEventListener(t, ignorarSegundo, true);
  return () => {
    removeEventListener('popstate', alVolver);
    for (const t of TOQUES) removeEventListener(t, ignorarSegundo, true);
  };
}

export function irAlEditor() {
  if (useUI.getState().pantalla === 'editor') return; // dos toques a la misma tarjeta
  history.pushState({ pantalla: 'editor', desdeLista: true } satisfies Paso, '');
  poner('editor');
}

const TOQUES = ['pointerdown', 'pointerup', 'click'] as const;
let ignorando = false;

/**
 * Quien toca dos veces seguidas le daría a lo que quedó debajo del dedo: pintaría una zona al abrir un diseño, o confirmaría «Eliminar».
 * Ese segundo toque no cuenta, salvo que siga ahí lo mismo (deshacer varias veces), aunque el panel lo haya vuelto a dibujar.
 */
function ignorarSegundo(e: MouseEvent) {
  if (e.type === 'click' && !e.detail) return; // del teclado o de un lector de pantalla
  const t = e.target as Element, en = t.closest('button') ?? t;
  // `timeStamp` es la hora del toque, no la de cuando se atiende: en un equipo lento el aviso llega tarde.
  if (e.type === 'pointerdown') ignorando = !!toque && !esElMismo(en, toque.en) && e.timeStamp - toque.hora < 350 && Math.hypot(e.clientX - toque.x, e.clientY - toque.y) < 24;
  if (ignorando) {
    e.stopPropagation();
    e.preventDefault();
  } else if (e.type === 'click') toque = { hora: e.timeStamp, x: e.clientX, y: e.clientY, en };
}

const nombre = (e: Element) => e.getAttribute('aria-label');
const esElMismo = (a: Element, b: Element) => a === b || (!!nombre(a) && nombre(a) === nombre(b));

export function irAMisDisenos() {
  if ((history.state as Paso | null)?.desdeLista) return history.back();
  history.replaceState({ pantalla: 'disenos' } satisfies Paso, '');
  poner('disenos');
}
