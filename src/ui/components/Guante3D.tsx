import { useEffect, useRef, useState } from 'react';
import { Visor3D, type EstilosZonas3D, type Modelo3D } from '../../engine3d';

interface Props {
  modelo: Modelo3D;
  urlBase: string;
  estilos: EstilosZonas3D;
  vista: string;
  pulsoVista: number;
  zonaSeleccionada: string | null;
  pulso: number;
  onTocarZona(zona: string | null): void;
  etiqueta: string;
}

/** Guante 3D: arrastrar gira, pellizcar acerca, tocar elige la zona. */
export default function Guante3D({ modelo, urlBase, estilos, vista, pulsoVista, zonaSeleccionada, pulso, onTocarZona, etiqueta }: Props) {
  const lienzo = useRef<HTMLCanvasElement>(null);
  const visor = useRef<Visor3D | null>(null);
  const [estado, setEstado] = useState<'cargando' | 'listo' | { error: string }>('cargando');
  const dedos = useRef(new Map<number, { x: number; y: number }>());
  const gesto = useRef({ x: 0, y: 0, t: 0, movio: false, distancia: 0 });

  useEffect(() => {
    const c = lienzo.current!;
    let vivo = true;
    let v: Visor3D;
    try {
      v = new Visor3D(c, modelo, urlBase);
    } catch (e) {
      setEstado({ error: e instanceof Error ? e.message : String(e) });
      return;
    }
    visor.current = v;
    const medir = () => v.redimensionar(c.clientWidth, c.clientHeight);
    const ro = new ResizeObserver(medir);
    ro.observe(c);
    v.cargar().then(
      () => {
        if (!vivo) return;
        medir();
        setEstado('listo');
        if (new URLSearchParams(location.search).has('debug')) (window as unknown as { visor?: Visor3D }).visor = v;
      },
      (e: unknown) => vivo && setEstado({ error: e instanceof Error ? e.message : String(e) }),
    );
    return () => {
      vivo = false;
      ro.disconnect();
      v.liberar();
      visor.current = null;
    };
  }, [modelo, urlBase]);

  const listo = estado === 'listo';
  useEffect(() => { if (listo) visor.current?.aplicar(estilos); }, [estilos, listo]);
  useEffect(() => {
    if (!listo) return;
    const quieto = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    visor.current?.irAVista(vista, pulsoVista === 0 || quieto ? 0 : 650);
  }, [vista, pulsoVista, listo]);
  useEffect(() => { if (listo && pulso > 0 && zonaSeleccionada) visor.current?.resaltar(zonaSeleccionada); }, [pulso, zonaSeleccionada, listo]);

  const abajo = (e: React.PointerEvent) => {
    lienzo.current?.setPointerCapture(e.pointerId);
    dedos.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const g = gesto.current;
    if (dedos.current.size === 1) Object.assign(g, { x: e.clientX, y: e.clientY, t: performance.now(), movio: false });
    else {
      g.movio = true;
      g.distancia = separacion(dedos.current);
    }
  };
  const mueve = (e: React.PointerEvent) => {
    const antes = dedos.current.get(e.pointerId);
    if (!antes) return;
    dedos.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const g = gesto.current;
    if (dedos.current.size >= 2) {
      const d = separacion(dedos.current);
      if (g.distancia > 0) visor.current?.acercar(d / g.distancia);
      g.distancia = d;
      return;
    }
    // Umbral para no girar al tocar.
    if (!g.movio && Math.hypot(e.clientX - g.x, e.clientY - g.y) < 8) return;
    g.movio = true;
    visor.current?.girar(e.clientX - antes.x, e.clientY - antes.y);
  };
  const arriba = (e: React.PointerEvent) => {
    const estaba = dedos.current.delete(e.pointerId);
    const g = gesto.current;
    if (!estaba || g.movio || performance.now() - g.t > 600) return;
    const r = lienzo.current!.getBoundingClientRect();
    onTocarZona(visor.current?.zonaEn(e.clientX - r.left, e.clientY - r.top) ?? null);
  };

  return (
    <div className="relative h-full w-full select-none">
      <canvas
        ref={lienzo}
        className="absolute inset-0 h-full w-full touch-none cursor-grab active:cursor-grabbing"
        role="img"
        aria-label={etiqueta}
        onPointerDown={abajo}
        onPointerMove={mueve}
        onPointerUp={arriba}
        onPointerCancel={(e) => dedos.current.delete(e.pointerId)}
        onWheel={(e) => visor.current?.acercar(Math.exp(-e.deltaY * 0.0012))}
      />
      {!listo && (
        <div className="absolute inset-0 grid place-items-center p-6 text-center text-sm text-neutral-300" aria-live="polite">
          {estado === 'cargando' ? 'Cargando guante…' : `No se pudo mostrar el guante 3D: ${(estado as { error: string }).error}`}
        </div>
      )}
    </div>
  );
}

function separacion(m: Map<number, { x: number; y: number }>): number {
  const [a, b] = [...m.values()];
  return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
}
