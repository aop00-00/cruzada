import type { ReactNode } from 'react';
import { Icono, type NombreIcono } from './Icono';

interface Props {
  icono: NombreIcono;
  children: ReactNode;
  /** Se ve apagada, pero se puede enfocar y leer. */
  apagada?: boolean;
  /** Para las que se prenden y apagan. */
  prendida?: boolean;
  onClick(): void;
}

/** Botón de icono y texto del panel. */
export function Ficha({ icono, children, apagada = false, prendida, onClick }: Props) {
  return (
    <button
      onClick={() => apagada || onClick()}
      aria-disabled={apagada}
      aria-pressed={prendida}
      className={`flex min-h-[4.75rem] w-[4.75rem] shrink-0 flex-col items-center justify-center gap-1 rounded-xl border px-1.5 text-xs font-medium leading-tight aria-disabled:opacity-40 ${
        prendida ? 'border-white bg-white text-neutral-900' : 'border-borde bg-panel-2 text-neutral-200'
      }`}
    >
      <Icono nombre={icono} />
      {children}
    </button>
  );
}
