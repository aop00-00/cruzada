import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { EstilosZonas, RenderizadorVista } from '../../engine';

interface Props {
  /** Qué dice mientras llega. */
  cargando: string;
  renderizador: RenderizadorVista | null;
  estilos: EstilosZonas;
  zonaSeleccionada: string | null;
  /** Cambia en cada selección para repetir la animación del contorno. */
  pulso: number;
  onTocarZona(zona: string | null): void;
  onDeslizar(direccion: 1 | -1): void;
  onTiempo?(ms: number): void;
  etiqueta: string;
}

const DURACION_CONTORNO = 1000;
const MARGEN = 0.94;

/**
 * Muestra el guante compuesto por el motor. Tocar selecciona la zona bajo el
 * dedo; deslizar horizontalmente cambia de vista.
 */
export function GuanteCanvas({ cargando, renderizador, estilos, zonaSeleccionada, pulso, onTocarZona, onDeslizar, onTiempo, etiqueta }: Props) {
  const caja = useRef<HTMLDivElement>(null);
  const lienzo = useRef<HTMLCanvasElement>(null);
  const capaContorno = useRef<HTMLCanvasElement>(null);
  const [tam, setTam] = useState({ w: 0, h: 0, dpr: 1 });
  const gesto = useRef<{ x: number; y: number; t: number; id: number } | null>(null);

  useLayoutEffect(() => {
    const el = caja.current;
    if (!el) return;
    const medir = () => setTam({ w: el.clientWidth, h: el.clientHeight, dpr: Math.min(window.devicePixelRatio || 1, 3) });
    medir();
    const ro = new ResizeObserver(medir);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  /** Posición del guante en px CSS dentro del contenedor. */
  const ajuste = () => {
    if (!renderizador || !tam.w) return null;
    const s = Math.min(tam.w / renderizador.ancho, tam.h / renderizador.alto) * MARGEN;
    return { s, x: (tam.w - renderizador.ancho * s) / 2, y: (tam.h - renderizador.alto * s) / 2 };
  };

  // Composición y dibujo.
  useEffect(() => {
    const c = lienzo.current;
    const a = ajuste();
    if (!c || !a || !renderizador) return;
    const t0 = performance.now();
    ajustarTamano(c, tam);
    const ctx = c.getContext('2d')!;
    const salida = renderizador.render(estilos);
    ctx.setTransform(tam.dpr, 0, 0, tam.dpr, 0, 0);
    ctx.imageSmoothingQuality = 'high';
    ctx.clearRect(0, 0, tam.w, tam.h);
    ctx.drawImage(salida as CanvasImageSource, a.x, a.y, renderizador.ancho * a.s, renderizador.alto * a.s);
    onTiempo?.(performance.now() - t0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [renderizador, estilos, tam]);

  // Contorno animado de la zona seleccionada (1 s).
  useEffect(() => {
    const c = capaContorno.current;
    const a = ajuste();
    if (!c || !a || !renderizador) return;
    ajustarTamano(c, tam);
    const ctx = c.getContext('2d')!;
    ctx.setTransform(tam.dpr, 0, 0, tam.dpr, 0, 0);
    const contorno = zonaSeleccionada ? renderizador.contorno(zonaSeleccionada) : null;
    if (!contorno || pulso === 0) return;
    const reducido = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const inicio = performance.now();
    let raf = 0;
    const dibujar = (t: number) => {
      const p = Math.min(1, (t - inicio) / DURACION_CONTORNO);
      ctx.clearRect(0, 0, tam.w, tam.h);
      if (p >= 1) return;
      ctx.globalAlpha = reducido ? 1 - p : (0.55 + 0.45 * Math.sin(p * Math.PI * 3)) * (1 - p * p);
      ctx.shadowColor = 'rgba(0,0,0,0.75)';
      ctx.shadowBlur = 6;
      const { caja: k, superficie } = contorno;
      ctx.drawImage(superficie as CanvasImageSource, a.x + k.x * a.s, a.y + k.y * a.s, k.ancho * a.s, k.alto * a.s);
      raf = requestAnimationFrame(dibujar);
    };
    raf = requestAnimationFrame(dibujar);
    return () => {
      cancelAnimationFrame(raf);
      ctx.clearRect(0, 0, tam.w, tam.h);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pulso, renderizador, tam]);

  const alSoltar = (e: React.PointerEvent) => {
    const g = gesto.current;
    gesto.current = null;
    if (!g || g.id !== e.pointerId) return;
    const dx = e.clientX - g.x, dy = e.clientY - g.y;
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) {
      onDeslizar(dx < 0 ? 1 : -1);
      return;
    }
    if (Math.hypot(dx, dy) < 12 && performance.now() - g.t < 500) {
      const a = ajuste();
      const rect = caja.current!.getBoundingClientRect();
      if (!a || !renderizador) return;
      const x = (e.clientX - rect.left - a.x) / a.s;
      const y = (e.clientY - rect.top - a.y) / a.s;
      onTocarZona(renderizador.zonaEn(x, y));
    }
  };

  return (
    <div
      ref={caja}
      className="relative h-full w-full touch-none select-none"
      role="img"
      aria-label={etiqueta}
      onPointerDown={(e) => {
        if (!e.isPrimary) { gesto.current = null; return; }
        gesto.current = { x: e.clientX, y: e.clientY, t: performance.now(), id: e.pointerId };
      }}
      onPointerUp={alSoltar}
      onPointerCancel={() => (gesto.current = null)}
    >
      <canvas ref={lienzo} className="absolute inset-0 h-full w-full" />
      <canvas ref={capaContorno} className="pointer-events-none absolute inset-0 h-full w-full" />
      {!renderizador && (
        <div className="absolute inset-0 grid place-items-center text-sm text-neutral-500" aria-live="polite">
          {cargando}
        </div>
      )}
    </div>
  );
}

/** Cambiar width/height borra y realoja el canvas: sólo hacerlo si cambió el tamaño. */
function ajustarTamano(c: HTMLCanvasElement, tam: { w: number; h: number; dpr: number }) {
  const w = Math.round(tam.w * tam.dpr), h = Math.round(tam.h * tam.dpr);
  if (c.width !== w) c.width = w;
  if (c.height !== h) c.height = h;
}
