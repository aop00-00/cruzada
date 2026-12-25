/* 21st.dev · Toolbar Dock · id 14092 · ruixen.ui/toolbar-dock */
// Adaptado para Cruzada: el riel que se recorre y se recorta para enseñar sólo la etiqueta activa ya no flota arriba
// (en un celular no hay cursor): va encima de la barra, en blanco, y marca lo elegido. Los botones llevan nombre, iconos
// de lucide-react y 44 px o más; los que siempre están a la vista van fijos a la derecha, como el botón fijo del original.
import * as m from 'motion/react-m';
import { useReducedMotion } from 'motion/react';
import { useCallback, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { cn } from './cn';

export interface ToolbarDockItem {
  id: string;
  /** Nombre, debajo del icono. */
  label: string;
  icon: ReactNode;
  onClick: () => void;
  disabled?: boolean;
  /** Marca para la guía. */
  guia?: string;
}

/* El recorte casi no rebota: es el resorte del original. */
const SPRING_CLIP = { type: 'spring' as const, stiffness: 720, damping: 52, mass: 0.7 };

/* Los botones y el riel se reparten igual, para que coincidan. En lo más angosto, según su nombre: por igual, los largos no caben. */
const LUGAR = 'flex h-14 min-w-0 flex-1 flex-col items-center justify-center gap-1 max-[359px]:min-w-[min(44px,25%)] max-[359px]:flex-[1_0_auto]';

interface ToolbarDockProps {
  items: ToolbarDockItem[];
  /** El que está abierto; null si ninguno. */
  active: string | null;
  /** Siempre a la vista, a la derecha. Sin nombre visible: su `label` lo lee el lector de pantalla. */
  pinned: ToolbarDockItem[];
  label: string;
  className?: string;
}

export function ToolbarDock({ items, active, pinned, label, className }: ToolbarDockProps) {
  const strip = useRef<HTMLDivElement>(null), btns = useRef<(HTMLButtonElement | null)[]>([]), reduce = useReducedMotion();
  const indice = items.findIndex((i) => i.id === active), visible = indice >= 0;
  const [clip, setClip] = useState('inset(0px 100% 0px 0px round 16px)'), antes = useRef(false);

  /* Se lee del acomodo (offsetLeft / offsetWidth), que no depende de las animaciones en curso. */
  const medir = useCallback(() => {
    const s = strip.current, b = btns.current[indice];
    if (!s || !b) return;
    const w = s.offsetWidth || 1;
    setClip(`inset(0px ${(((w - b.offsetLeft - b.offsetWidth) / w) * 100).toFixed(2)}% 0px ${((b.offsetLeft / w) * 100).toFixed(2)}% round 16px)`);
  }, [indice]);
  useLayoutEffect(() => {
    medir();
    const ro = new ResizeObserver(medir);
    for (const e of [strip.current, ...btns.current]) if (e) ro.observe(e);
    return () => ro.disconnect();
  }, [medir, items.length]);
  const aparece = visible && !antes.current;
  useLayoutEffect(() => { antes.current = visible; }, [visible]);

  const cara = (i: ToolbarDockItem) => <><span className="block h-[22px] w-[22px] [&>svg]:h-full [&>svg]:w-full">{i.icon}</span><span className="whitespace-nowrap text-[13px] font-medium leading-4">{i.label}</span></>;

  return (
    <div role="toolbar" aria-label={label} className={cn('flex items-stretch', className)}>
      <div ref={strip} className="relative flex min-w-0 flex-1">
        {items.map((i, n) => (
          <button
            key={i.id} ref={(e) => { btns.current[n] = e; }} type="button" aria-pressed={i.id === active} data-guia={i.guia} onClick={i.onClick}
            className={`${LUGAR} rounded-2xl text-white/85 transition-[background-color] duration-150 active:bg-white/10`}
          >
            {cara(i)}
          </button>
        ))}
        {/* ── Riel: una sola pieza que se recorre y se recorta sobre lo elegido ── */}
        <m.div
          aria-hidden initial={false} animate={{ clipPath: clip, opacity: visible ? 1 : 0 }}
          transition={{ opacity: { duration: 0.16 }, clipPath: reduce || aparece ? { duration: 0 } : SPRING_CLIP }}
          className="pointer-events-none absolute inset-0 flex bg-white text-tinta"
        >
          {items.map((i) => <span key={i.id} className={LUGAR}>{cara(i)}</span>)}
        </m.div>
      </div>
      <span className="mx-1.5 my-3 w-px bg-white/15" aria-hidden />
      {pinned.map((i) => (
        <button key={i.id} type="button" aria-label={i.label} aria-disabled={i.disabled} onClick={() => i.disabled || i.onClick()} className="grid h-14 w-11 shrink-0 place-items-center rounded-2xl max-[359px]:w-[44px] transition-[background-color,opacity] duration-150 active:bg-white/10 aria-disabled:opacity-35 aria-disabled:active:bg-transparent">
          <span className="block h-[22px] w-[22px] [&>svg]:h-full [&>svg]:w-full">{i.icon}</span>
        </button>
      ))}
    </div>
  );
}

export default ToolbarDock;
