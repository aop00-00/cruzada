/* 21st.dev · Magnetic Drawer · id 19360 · animbits/specials-magnetic-drawer */
// Adaptado para Cruzada: las paradas van en píxeles y pueden cambiar en vivo, no tapa ni bloquea lo de atrás, se jala
// de la agarradera o de donde no haya nada que deslizar, y avisa por dónde va y cuándo se detiene.
import { animate, useDragControls, useMotionValue, useReducedMotion, type PanInfo } from 'motion/react';
import * as m from 'motion/react-m';
import { useEffect, useRef, useState, type PointerEvent, type ReactNode } from 'react';
import { cn } from './cn';

/** El resorte del original. */
const SPRING = { type: 'spring', damping: 30, stiffness: 300 } as const;

interface MagneticDrawerProps {
  children: ReactNode;
  /** Alto visible (px) de cada parada, de menor a mayor. La primera puede ser 0: escondido. */
  snapPoints: number[];
  snap: number;
  onSnap: (indice: number) => void;
  /** Alto visible, en cada cuadro del movimiento. */
  onMove: (visible: number) => void;
  /** Ya se detuvo. */
  onRest: (visible: number) => void;
  /** Alto de la ventana: la hoja mide eso y se asoma lo que toque. */
  drawerHeight: number;
  etiqueta: string;
  /** Lo que dice la agarradera a quien usa teclado o lector de pantalla. */
  accion: string;
  className?: string;
}

export function MagneticDrawer({ children, snapPoints, snap, onSnap, onMove, onRest, drawerHeight, etiqueta, accion, className }: MagneticDrawerProps) {
  const reduce = useReducedMotion(), controls = useDragControls();
  const y = useMotionValue(drawerHeight), avisos = useRef({ onMove, onRest });
  avisos.current = { onMove, onRest };
  const visible = snapPoints[snap]!, alto = useRef(drawerHeight);
  // Escondida del todo no cuenta: ni el teclado entra en ella ni la guía señala algo que no se ve.
  const [escondida, setEscondida] = useState(visible === 0);

  const curso = useRef<{ stop: () => void } | null>(null);
  const irA = (px: number, brusco = false) => {
    curso.current?.stop(); // si venía moviéndose, ya no va a donde iba
    if (px > 0) setEscondida(false);
    const listo = () => { setEscondida(px === 0); avisos.current.onRest(px); };
    if (Math.abs(alto.current - y.get() - px) < 0.5) { y.set(alto.current - px); return listo(); }
    if (reduce || brusco) { y.set(alto.current - px); return listo(); }
    curso.current = animate(y, alto.current - px, { ...SPRING, restDelta: 0.5, restSpeed: 8, onComplete: listo });
  };

  useEffect(() => y.on('change', (v) => avisos.current.onMove(alto.current - v)), [y]);
  useEffect(() => {
    // Si cambió la ventana, la hoja sigue pegada abajo sin animarse.
    const cambio = alto.current !== drawerHeight;
    if (cambio) { y.set(drawerHeight - (alto.current - y.get())); alto.current = drawerHeight; }
    irA(visible, cambio);
    // También con otra parada del mismo alto: no se mueve, pero hay que avisar que ahí se quedó.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, snap, drawerHeight]);

  const handleDragEnd = (_: unknown, info: PanInfo) => {
    const velocity = info.velocity.y, current = alto.current - y.get();
    let best = 0, minDiff = Infinity;
    snapPoints.forEach((p, i) => { const diff = Math.abs(current - p); if (diff < minDiff) { minDiff = diff; best = i; } });
    if (velocity < -500) { const next = snapPoints.findIndex((p) => p > current); if (next >= 0) best = next; }
    else if (velocity > 500) { const prev = snapPoints.findLastIndex((p) => p < current); if (prev >= 0) best = prev; }
    if (Math.abs(snapPoints[best]! - visible) < 1) irA(visible); // regresa a donde estaba
    else onSnap(best);
  };

  // Lo que se desliza por dentro se queda con el dedo; lo demás jala la hoja.
  const jalar = (e: PointerEvent) => { if (!(e.target as Element).closest('[data-desliza], input[type=range]')) controls.start(e); };

  return (
    <m.section
      aria-label={etiqueta}
      data-cajon
      className={cn('absolute inset-x-0 bottom-0 flex flex-col', className)}
      style={{ y, height: drawerHeight, visibility: escondida ? 'hidden' : undefined }}
      drag="y"
      dragListener={false}
      dragControls={controls}
      dragConstraints={{ top: drawerHeight - snapPoints.at(-1)!, bottom: drawerHeight - snapPoints[0]! }}
      dragElastic={0.05}
      dragMomentum={false}
      onDragEnd={handleDragEnd}
      onPointerDown={jalar}
    >
      <button type="button" aria-label={accion} onClick={() => onSnap(snap === snapPoints.length - 1 ? Math.min(1, snap) : snap + 1)} className="agarradera absolute left-1/2 top-[-10px] z-10 grid h-11 w-28 -translate-x-1/2 touch-none place-items-end justify-center pb-[20px]">
        <span className="block h-1 w-10 rounded-full bg-white/30" />
      </button>
      {children}
    </m.section>
  );
}

export default MagneticDrawer;
