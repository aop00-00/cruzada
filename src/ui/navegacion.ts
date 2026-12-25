import { useUI, type Pantalla } from '../store/ui';

/** Lo que queda en el historial del navegador por cada pantalla abierta. */
interface Paso { pantalla: Pantalla }

/** Qué tan adentro está cada pantalla: «atrás» siempre regresa a la de menos. */
const NIVEL: Record<Pantalla, number> = { bienvenida: 0, disenos: 0, editor: 1, revisar: 2 };
const EN_NIVEL: Pantalla[] = ['disenos', 'editor', 'revisar'];
const pasoActual = () => (history.state as Partial<Paso> | null)?.pantalla;
const reemplazar = (pantalla: Pantalla) => history.replaceState({ pantalla } satisfies Paso, '');

/** El último toque que contó. */
let toque: { hora: number; x: number; y: number; en: Element } | null = null;

function poner(pantalla: Pantalla) {
  useUI.getState().setPantalla(pantalla);
  if (toque) toque.hora = performance.now(); // la pantalla pudo tardar en cambiar
}

/** Hace que el botón «atrás» del teléfono vaya de revisar al editor y de ahí a la lista, en vez de cerrar la app. */
export function iniciarNavegacion(pantalla: Pantalla): () => void {
  const antes = pasoActual();
  // Al recargar, lo de atrás ya está puesto, y si estaba revisando ahí sigue.
  if (pantalla === 'editor' && antes && NIVEL[antes] >= 1) pantalla = antes;
  else {
    reemplazar(pantalla === 'editor' ? 'disenos' : pantalla);
    if (pantalla === 'editor') history.pushState({ pantalla } satisfies Paso, '');
  }
  poner(pantalla);
  addEventListener('popstate', alVolver);
  for (const t of TOQUES) addEventListener(t, ignorarSegundo, true);
  return () => {
    removeEventListener('popstate', alVolver);
    for (const t of TOQUES) removeEventListener(t, ignorarSegundo, true);
  };
}

/** Va en camino de regreso: el navegador tarda un momento en avisar, y un segundo toque se iría de más. */
let volviendo = false;
const alVolver = (e: PopStateEvent) => {
  volviendo = false;
  // Una hoja abierta en una pantalla escondida dejaría la app sin responder.
  document.querySelectorAll('dialog[open]').forEach((d) => (d as HTMLDialogElement).close());
  poner((e.state as Paso | null)?.pantalla ?? 'disenos');
};

/** Cambia de pantalla. Hacia adentro deja puesto el camino de regreso; hacia afuera, regresa por él. */
export function irA(pantalla: Pantalla) {
  const actual = useUI.getState().pantalla, a = NIVEL[pantalla], de = NIVEL[actual];
  if (pantalla === actual || volviendo) return; // dos toques a lo mismo
  if (a < de) {
    volviendo = true;
    setTimeout(() => { volviendo = false; }, 600); // por si el navegador no tuviera a dónde regresar
    return history.go(a - de);
  }
  if (!de) reemplazar('disenos'); // quien ya empezó un diseño regresa a la lista, no a la bienvenida
  for (let n = de + 1; n <= a; n++) history.pushState({ pantalla: EN_NIVEL[n]! } satisfies Paso, '');
  poner(pantalla);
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
