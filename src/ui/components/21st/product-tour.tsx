/* 21st.dev · Product Tour · id 26918 · laziekiki/product-tour */
// Adaptado para Cruzada: se queda el foco (lo de afuera se atenúa con una sombra enorme) y la tarjeta, con su resorte.
// Se quitaron los pasos, «Siguiente», «Atrás», el teclado y el bloqueo: no detiene nada, y avanza con lo que se hace en
// la app. El foco es una luz redonda que viaja sólo con transform, para no recalcular la página en cada cuadro. Cuando se
// señala un control, el guante también queda iluminado: lo que baja son las franjas que no importan en ese momento.
import { useReducedMotion } from 'motion/react';
import * as m from 'motion/react-m';
import { forwardRef, type ReactNode } from 'react';

const SPRING = { type: 'spring' as const, stiffness: 320, damping: 32, mass: 0.7 };

/** Centro y medio ancho/alto de la luz, en px de la ventana. */
export interface Luz { x: number; y: number; rx: number; ry: number }
/** Dónde estaba la luz: la siguiente señal sale de ahí aunque la anterior ya no esté. */
let ultima: Luz | null = null;

interface TourProps {
  /** Una luz redonda sobre el guante, o las franjas (de y a, en px desde arriba) que quedan iluminadas. */
  luz: Luz | [number, number][];
  /** 0 a 1: cuánto se apaga lo de afuera. En 0 no se apaga nada: quedan la flecha y la frase. */
  sombra: number;
  /** Contorno exacto de lo señalado, si es un control. */
  aro: { x: number; y: number; w: number; h: number; radio: number } | null;
  children?: ReactNode;
}

/** Lo que el aro se separa de lo señalado, y lo más que se acerca a la orilla de la pantalla. */
const AIRE = 5, ORILLA = 6;

export function Tour({ luz, sombra, aro, children }: TourProps) {
  const reduce = useReducedMotion(), franjas = Array.isArray(luz);
  const desde = franjas ? null : (ultima ?? { ...luz, rx: luz.rx * 1.8, ry: luz.ry * 1.8 });
  if (!franjas) ultima = luz;
  const a = (l: Luz) => ({ x: l.x, y: l.y, scaleX: l.rx / 100, scaleY: l.ry / 100 });
  const x0 = aro && Math.max(ORILLA, aro.x - AIRE), x1 = aro && Math.min(innerWidth - ORILLA, aro.x + aro.w + AIRE);
  return (
    <div className="absolute inset-0">
      {sombra > 0 && (franjas ? (
        <div className="aparece absolute inset-0" style={{ background: enFranjas(luz) }} />
      ) : (
        <div className="absolute inset-0 overflow-hidden" style={{ opacity: sombra }}>
          <m.span className="foco" initial={reduce ? false : a(desde!)} animate={a(luz)} transition={reduce ? { duration: 0 } : SPRING} />
        </div>
      ))}
      {aro && <span key={`${aro.x} ${aro.y} ${aro.w}`} className="aro" style={{ left: x0!, top: aro.y - AIRE, width: x1! - x0!, height: aro.h + AIRE * 2, borderRadius: aro.radio + AIRE }} />}
      {children}
    </div>
  );

  function enFranjas(l: [number, number][]) {
    const negro = `rgb(5 6 8 / ${sombra})`, nada = 'rgb(5 6 8 / 0)', juntas: [number, number][] = [];
    for (const [d, h] of [...l].sort((p, q) => p[0] - q[0])) { const u = juntas.at(-1); if (u && d - u[1] < 24) u[1] = Math.max(u[1], h); else juntas.push([d, h]); }
    return `linear-gradient(${[`${negro} 0`, ...juntas.flatMap(([d, h]) => [`${negro} ${d - 12}px`, `${nada} ${d + 4}px`, `${nada} ${h - 4}px`, `${negro} ${h + 12}px`]), negro].join(', ')})`;
  }
}

interface TarjetaProps { left: number; top: number; /** Lo más que puede medir, en px. */ ancho?: number; discreta: boolean; /** De qué se habla: un renglón chico arriba de la frase. */ de?: string; /** Sin ella no lleva botón de cerrar. */ onSkip?: () => void; children: ReactNode }

/** La tarjeta del recorrido: la frase y el botón de cerrarla. */
export const Tarjeta = forwardRef<HTMLDivElement, TarjetaProps>(function Tarjeta({ left, top, ancho, discreta, de, onSkip, children }, ref) {
  const reduce = useReducedMotion();
  return (
    <m.div
      ref={ref} role="status" data-discreta={discreta || undefined} data-fija={!onSkip || undefined} className="tarjeta" style={ancho ? { maxWidth: ancho } : undefined}
      initial={reduce ? false : { opacity: 0, scale: 0.96, x: left, y: top }} animate={{ opacity: 1, scale: 1, x: left, y: top }} transition={reduce ? { duration: 0 } : SPRING}
    >
      <span className="frase">{de && <span className="de">{de}</span>}<span className="dice">{children}</span></span>
      {onSkip && (
        <button type="button" onClick={onSkip} aria-label="Cerrar esta señal">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" width="16" height="16" aria-hidden><path d="M6 6l12 12M18 6L6 18" /></svg>
        </button>
      )}
    </m.div>
  );
});

export default Tour;
