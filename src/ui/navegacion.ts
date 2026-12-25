import { useUI, type Pantalla } from '../store/ui';

/** Lo que queda en el historial del navegador por cada pantalla abierta. `corrige`: se entró al editor desde la revisión, para cambiar algo. `completa`: el guante llena la pantalla. */
interface Paso { pantalla: Pantalla; corrige?: boolean; completa?: boolean }

/** Qué tan adentro está cada pantalla: «atrás» siempre regresa a la de menos. Lo que se corrige va un paso más adentro que revisar, y el guante en pantalla completa, uno más que lo que tapa. */
const NIVEL: Record<Pantalla, number> = { bienvenida: 0, disenos: 0, editor: 1, revisar: 2 };
const EN_NIVEL: Pantalla[] = ['disenos', 'editor', 'revisar'];
const nivelDe = ({ pantalla, corrige, completa }: Paso) => (corrige ? 3 : NIVEL[pantalla]) + (completa ? 1 : 0);
const nivelActual = () => nivelDe(useUI.getState());
const pasoActual = () => { const p = history.state as Partial<Paso> | null; return p?.pantalla ? (p as Paso) : null; };
const reemplazar = (pantalla: Pantalla) => history.replaceState({ pantalla } satisfies Paso, '');

/** El último toque que contó. */
let toque: { hora: number; x: number; y: number; en: Element } | null = null;

function poner({ pantalla, corrige = false, completa = false }: Paso) {
  useUI.getState().setPantalla(pantalla, corrige, completa);
  if (toque) toque.hora = performance.now(); // la pantalla pudo tardar en cambiar
}

/** Hace que el botón «atrás» del teléfono vaya de revisar al editor y de ahí a la lista, en vez de cerrar la app. */
export function iniciarNavegacion(pantalla: Pantalla): () => void {
  const antes = pasoActual(), adentro = antes ? nivelDe(antes) : 0;
  let paso: Paso = { pantalla };
  // Al recargar, lo de atrás ya está puesto, y si estaba revisando ahí sigue.
  if (pantalla === 'editor' && adentro) paso = antes!;
  else if (adentro) { // el diseño que estaba abierto ya no está: se regresa hasta el principio, para que «atrás» no lo abra vacío
    empezar = pantalla;
    history.go(-adentro);
    setTimeout(() => { if (empezar) reemplazar(empezar); empezar = null; }, 600); // por si no hubiera a dónde
  } else {
    reemplazar(pantalla === 'editor' ? 'disenos' : pantalla);
    if (pantalla === 'editor') history.pushState({ pantalla } satisfies Paso, '');
  }
  poner(paso);
  addEventListener('popstate', alVolver);
  for (const t of TOQUES) addEventListener(t, ignorarSegundo, true);
  return () => {
    removeEventListener('popstate', alVolver);
    for (const t of TOQUES) removeEventListener(t, ignorarSegundo, true);
  };
}

/** Con qué pantalla se empieza, mientras el navegador regresa al principio. */
let empezar: Pantalla | null = null;
/** Va en camino de regreso: el navegador tarda un momento en avisar, y un segundo toque se iría de más. */
let volviendo = false;
const alVolver = (e: PopStateEvent) => {
  const mio = volviendo, hojas = document.querySelectorAll<HTMLDialogElement>('dialog[open]'), a = (e.state as Paso | null) ?? { pantalla: 'disenos' };
  volviendo = false;
  if (empezar) {
    reemplazar(empezar);
    poner({ pantalla: empezar });
    empezar = null;
    return;
  }
  // Una hoja abierta en una pantalla escondida dejaría la app sin responder.
  hojas.forEach((d) => d.close());
  // «Atrás» con una hoja abierta sólo la cierra: la pantalla sigue siendo la misma, y el historial regresa a donde estaba.
  const de = nivelActual(), sale = nivelDe(a) - de;
  if (hojas.length && !mio && sale < 0) return history.go(-sale);
  poner(a);
};

/** Cambia de pantalla. Hacia adentro deja puesto el camino de regreso; hacia afuera, regresa por él. */
export function irA(pantalla: Pantalla) {
  const a = NIVEL[pantalla], de = nivelActual();
  if (pantalla === useUI.getState().pantalla || volviendo) return; // dos toques a lo mismo
  if (a < de) {
    volviendo = true;
    setTimeout(() => { volviendo = false; }, 600); // por si el navegador no tuviera a dónde regresar
    return history.go(a - de);
  }
  if (!de) reemplazar('disenos'); // quien ya empezó un diseño regresa a la lista, no a la bienvenida
  for (let n = de + 1; n <= a; n++) history.pushState({ pantalla: EN_NIVEL[n]! } satisfies Paso, '');
  poner({ pantalla });
}

/** De revisar al editor, a cambiar una cosa: «atrás» regresa a la revisión. */
export function irACorregir() {
  if (volviendo || useUI.getState().pantalla !== 'revisar') return;
  const paso: Paso = { pantalla: 'editor', corrige: true };
  history.pushState(paso, '');
  poner(paso);
}

/** Deja sólo el guante, a toda la pantalla. «Atrás» regresa a donde se estaba. */
export function ampliar() {
  const { pantalla, corrige, completa } = useUI.getState();
  if (volviendo || completa || !(pantalla === 'editor' || pantalla === 'revisar')) return;
  const paso: Paso = { pantalla, corrige, completa: true };
  history.pushState(paso, '');
  poner(paso);
}

/** Regresa de la pantalla completa, por el mismo camino que «atrás». */
export function reducir() {
  if (volviendo || !useUI.getState().completa) return;
  volviendo = true;
  setTimeout(() => { volviendo = false; }, 600);
  history.back();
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
