/* 21st.dev · Animated Color Selector · id 33373 · starc007/color-selector */
// Adaptado para Cruzada: la muestra llena todo el botón (44 px o más), el aro que viaja de un color a otro es blanco,
// y la lista puede ir en una fila que se desliza o en una rejilla. Tocar el que ya estaba también avisa: es decir «así está bien».
import { LayoutGroup, useReducedMotion } from 'motion/react';
import * as m from 'motion/react-m';
import { createContext, useContext, useEffect, useId, useRef, type ReactNode } from 'react';
import { cn } from './cn';

const SPRING_LAYOUT = { type: 'spring', stiffness: 520, damping: 40, mass: 0.7 } as const;
const SPRING_PRESS = { type: 'spring', stiffness: 600, damping: 30 } as const;

type ColorSelectorContextValue = { value: string; select: (value: string) => void; name: string };
const ColorSelectorContext = createContext<ColorSelectorContextValue | null>(null);

export interface ColorSelectorProps { value: string; onValueChange: (value: string) => void; label: string; children: ReactNode; className?: string }

/** Un grupo de colores: de los que se elige uno. */
export function ColorSelector({ value, onValueChange, label, className, children }: ColorSelectorProps) {
  const id = useId();
  return (
    <ColorSelectorContext.Provider value={{ value, select: onValueChange, name: id }}>
      <fieldset className={cn('m-0 min-w-0 border-0 p-0', className)}>
        <legend className="sr-only">{label}</legend>
        <LayoutGroup id={id}>{children}</LayoutGroup>
      </fieldset>
    </ColorSelectorContext.Provider>
  );
}

/** `row`: una fila que se desliza y abre con el elegido a la vista. `grid`: todos juntos. */
export function ColorSelectorList({ layout, children, guia }: { layout: 'row' | 'grid'; children: ReactNode; guia?: string }) {
  const caja = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const f = caja.current, a = layout === 'row' && f?.querySelector('input:checked')?.closest('label');
    if (!f || !a) return;
    const r = a.getBoundingClientRect(), c = f.getBoundingClientRect();
    if (r.right > c.right - 24) f.scrollLeft += r.left + r.width / 2 - (c.left + c.width / 2);
  }, [layout]);
  return (
    <m.div ref={caja} layoutScroll data-guia={guia} data-paleta className={layout === 'row' ? 'pan-x sin-scrollbar orilla-libre flex items-center gap-3 overflow-x-auto px-4 py-1.5' : 'grid grid-cols-7 place-items-center gap-y-1 px-2.5 pt-1'}>
      {children}
    </m.div>
  );
}

export interface ColorSelectorItemProps { value: string; /** Color CSS. */ color: string; /** Nombre: lo elegido nunca depende sólo del color. */ label: string; className?: string }

export function ColorSelectorItem({ value, color, label, className }: ColorSelectorItemProps) {
  const context = useContext(ColorSelectorContext)!, reduce = useReducedMotion(), selected = context.value === value;
  return (
    <m.label tabIndex={-1} title={label} whileTap={reduce ? undefined : { scale: 0.9 }} transition={SPRING_PRESS} className={cn('relative grid shrink-0 cursor-pointer place-items-center rounded-full', className)}>
      <input type="radio" name={context.name} value={value} checked={selected} aria-label={label} onChange={() => context.select(value)} onClick={() => { if (selected) context.select(value); }} className="peer sr-only" />
      <span aria-hidden className="relative block h-10 w-10 rounded-full shadow-[inset_0_0_0_1px_rgb(255_255_255/0.22)] peer-focus-visible:outline-2 peer-focus-visible:outline-offset-4 peer-focus-visible:outline-white" style={{ backgroundColor: color }}>
        {selected && <m.span layoutId={reduce ? undefined : 'color-selection'} initial={false} transition={SPRING_LAYOUT} className="pointer-events-none absolute -inset-[5px] rounded-full border-[2.5px] border-white" />}
      </span>
    </m.label>
  );
}

export default ColorSelector;
