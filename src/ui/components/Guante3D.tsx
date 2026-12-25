import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Visor3D, type EstilosLogos3D, type EstilosZonas3D, type Modelo3D, type PoseLogo } from '../../engine3d';
import type { Palabras } from '../../model/producto';
import { duracionCamara } from '../guante';
import { Gestos, type Toque } from '../gestos';
import { seguirPostura } from '../postura';
import { NoSePudo } from './NoSePudo';

interface Props {
  /** Cómo se llama lo que se enseña. */
  nombre: Palabras;
  modelo: Modelo3D;
  urlBase: string;
  estilos: EstilosZonas3D;
  logos: EstilosLogos3D;
  vista: string;
  /** Sólo un cambio de este número mueve la cámara a `vista`. */
  pulsoVista: number;
  zonaSeleccionada: string | null;
  pulso: number;
  logoSeleccionado: string | null;
  /** Un cambio de este número gira el guante hasta mostrar el logo elegido. */
  pulsoEnfocar: number;
  onTocar(que: Toque): void;
  /** Se dejó el dedo sobre un logo: queda elegido y ya se está moviendo. Con false no se mueve. */
  onLevantarLogo(id: string): boolean;
  /** Termina un gesto que movió, escaló o giró un logo. */
  onMoverLogo(id: string, pose: PoseLogo): void;
  /** «Traer aquí» puso el logo en lo que se está viendo; null si de ese lado no hay dónde. */
  onTraerLogo(id: string, pose: PoseLogo | null): void;
  /** El guante giró solo a esta vista. */
  onVista(id: string): void;
  /** El visor ya cargó, no se pudo (null) o dejó de existir. */
  onVisor(v: Visor3D | null | undefined): void;
  /** Sólo se puede ver: lo que se estuviera moviendo se queda donde iba. */
  soloVer: boolean;
  etiqueta: string;
}

/** Lo que tarda en ofrecerse «Traer aquí»: más que la animación de cambio de vista. */
const ESPERA_TRAER = 700;
/** Guante 3D: arrastrar gira, pellizcar acerca, tocar elige zona o logo; el logo elegido se mueve con el dedo. */
export default function Guante3D(props: Props) {
  const { nombre, modelo, urlBase, estilos, logos, vista, pulsoVista, pulso, logoSeleccionado, pulsoEnfocar, soloVer, etiqueta } = props;
  const lienzo = useRef<HTMLCanvasElement>(null);
  const visor = useRef<Visor3D | null>(null);
  const gestos = useRef<Gestos | null>(null);
  const ultimo = useRef(props);
  ultimo.current = props;
  const [estado, setEstado] = useState<'cargando' | 'listo' | { error: unknown }>('cargando');
  const [moviendo, setMoviendo] = useState(false);
  const [oculto, setOculto] = useState(false);
  const colocada = useRef(false);
  const enfocado = useRef(0);

  useEffect(() => {
    const c = lienzo.current!;
    let vivo = true;
    let v: Visor3D;
    const alFallar = (e: unknown) => {
      setEstado({ error: e });
      ultimo.current.onVisor(null);
    };
    colocada.current = false;
    setEstado('cargando');
    try {
      v = new Visor3D(c, modelo, urlBase);
    } catch (e) {
      alFallar(e);
      return;
    }
    visor.current = v;
    const g = new Gestos(v, {
      logoSeleccionado: () => ultimo.current.logoSeleccionado,
      tocar: (que) => ultimo.current.onTocar(que),
      levantar: (id) => {
        const si = ultimo.current.onLevantarLogo(id);
        if (si) v.seleccionarLogo(id);
        return si;
      },
      moviendo: setMoviendo,
      soltar: (id, pose) => pose && ultimo.current.onMoverLogo(id, pose),
    });
    gestos.current = g;

    // Se revisa en cada cuadro, pero React sólo se entera cuando cambia.
    let antes = false;
    v.alDibujar = () => {
      const id = ultimo.current.logoSeleccionado, ahora = !!id && !v.logoALaVista(id);
      if (ahora !== antes) setOculto((antes = ahora));
      seguirPostura(v);
    };

    const medir = () => v.redimensionar(c.clientWidth, c.clientHeight);
    const ro = new ResizeObserver(medir);
    ro.observe(c);
    // React registra la rueda como pasiva y no deja evitar el zoom de la página.
    const rueda = (e: WheelEvent) => {
      e.preventDefault();
      g.rueda(enLienzo(c, e), e.deltaY * (e.deltaMode === 1 ? 16 : 1));
    };
    c.addEventListener('wheel', rueda, { passive: false });
    v.cargar().then(
      () => {
        if (!vivo) return;
        medir();
        setEstado('listo');
        ultimo.current.onVisor(v);
        if (new URLSearchParams(location.search).has('debug')) (window as unknown as { visor?: Visor3D }).visor = v;
      },
      (e: unknown) => vivo && alFallar(e),
    );
    return () => {
      vivo = false;
      ultimo.current.onVisor(undefined);
      g.terminar();
      gestos.current = null;
      c.removeEventListener('wheel', rueda);
      ro.disconnect();
      v.alDibujar = null;
      v.liberar();
      visor.current = null;
    };
  }, [modelo, urlBase]);

  const listo = estado === 'listo';
  useEffect(() => { if (listo) visor.current?.aplicar(estilos); }, [estilos, listo]);
  useEffect(() => { if (listo) visor.current?.aplicarLogos(logos); }, [logos, listo]);
  useEffect(() => { if (listo) visor.current?.seleccionarLogo(logoSeleccionado); }, [logoSeleccionado, listo]);
  useLayoutEffect(() => { if (soloVer) gestos.current?.terminar(); }, [soloVer]);
  // La vista puede cambiar sin petición (el guante ya giró solo hacia un logo): eso no vuelve a mover la cámara.
  useEffect(() => {
    if (!listo) return;
    visor.current?.irAVista(ultimo.current.vista, colocada.current ? duracionCamara() : 0);
    colocada.current = true;
  }, [pulsoVista, listo]);
  useEffect(() => {
    // La petición puede llegar antes que el logo: al elegirlo en Revisar, todavía no se puede mover y aquí no hay ninguno elegido.
    if (!listo || !logoSeleccionado || pulsoEnfocar === enfocado.current) return;
    enfocado.current = pulsoEnfocar;
    const ida = visor.current?.enfocarLogo(logoSeleccionado, duracionCamara());
    if (ida) ultimo.current.onVista(ida);
  }, [pulsoEnfocar, logoSeleccionado, listo]);
  useEffect(() => {
    const zona = ultimo.current.zonaSeleccionada;
    if (listo && pulso > 0 && zona) visor.current?.resaltar(zona);
  }, [pulso, listo]);

  const fuera = oculto && !!logoSeleccionado && !moviendo;
  const [ofrecerTraer, setOfrecerTraer] = useState(false);
  useEffect(() => {
    if (!fuera) return setOfrecerTraer(false);
    const t = setTimeout(() => setOfrecerTraer(true), ESPERA_TRAER);
    return () => clearTimeout(t);
  }, [fuera, vista, logoSeleccionado]);

  const traer = () => {
    if (!logoSeleccionado || !visor.current) return;
    const pose = visor.current.traerLogo(logoSeleccionado);
    props.onTraerLogo(logoSeleccionado, pose);
    if (!pose) return;
    lienzo.current?.focus({ preventScroll: true }); // el botón desaparece: con teclado se sigue moviendo desde aquí
  };

  return (
    <div className="relative h-full w-full select-none">
      <canvas
        ref={lienzo}
        className="lienzo absolute inset-0 h-full w-full touch-none cursor-grab active:cursor-grabbing"
        role="application"
        aria-label={etiqueta}
        tabIndex={0}
        onKeyDown={(e) => {
          const paso = FLECHAS[e.key];
          if (!paso || e.ctrlKey || e.metaKey || e.altKey) return;
          e.preventDefault();
          const k = e.shiftKey ? 3 : 1;
          gestos.current?.empujar(paso[0] * k, paso[1] * k);
        }}
        onKeyUp={(e) => e.key in FLECHAS && gestos.current?.soltarTeclas()}
        onBlur={() => gestos.current?.soltarTeclas()}
        onPointerDown={(e) => {
          if (e.pointerType === 'mouse' && e.button !== 0) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          gestos.current?.abajo(e.pointerId, enLienzo(e.currentTarget, e), e.pointerType === 'mouse');
        }}
        onPointerMove={(e) => gestos.current?.mover(e.pointerId, enLienzo(e.currentTarget, e))}
        onPointerUp={(e) => gestos.current?.arriba(e.pointerId, enLienzo(e.currentTarget, e))}
        onPointerCancel={(e) => gestos.current?.cancelar(e.pointerId)}
        onLostPointerCapture={(e) => gestos.current?.cancelar(e.pointerId)}
        // El toque ya se atendió. Si al elegir un logo crece el panel, el clic que manda después
        // el navegador caería en lo que quedó debajo del dedo (las pestañas de vista).
        onTouchEnd={(e) => e.cancelable && e.preventDefault()}
        onContextMenu={(e) => e.preventDefault()}
      />
      {fuera && ofrecerTraer && (
        <button onClick={traer} className="aparece absolute bottom-2 left-1/2 flex min-h-12 -translate-x-1/2 items-center gap-2 whitespace-nowrap rounded-full bg-white px-5 text-sm font-semibold text-tinta shadow-lg">
          <svg viewBox="0 0 20 20" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="M10 2.5v3M10 14.5v3M2.5 10h3M14.5 10h3" />
            <circle cx="10" cy="10" r="4.5" />
          </svg>
          Traer aquí
        </button>
      )}
      {!listo && (
        <div className="absolute inset-0" aria-live="polite">
          {typeof estado === 'object' ? <NoSePudo titulo={`No se pudo mostrar ${nombre.el}`} error={estado.error} /> : <p className="grid h-full place-items-center text-[15px] text-white/80">Cargando {nombre.nombre}…</p>}
        </div>
      )}
    </div>
  );
}

/** Px que avanza cada flecha del teclado. */
const FLECHAS: Record<string, [number, number]> = { ArrowLeft: [-8, 0], ArrowRight: [8, 0], ArrowUp: [0, -8], ArrowDown: [0, 8] };

function enLienzo(c: HTMLCanvasElement, e: { clientX: number; clientY: number }) {
  const r = c.getBoundingClientRect();
  return { x: e.clientX - r.left, y: e.clientY - r.top };
}
