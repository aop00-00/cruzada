import type { ReactNode } from 'react';

interface Props {
  icono: ReactNode;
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
      className={`flex min-h-[4.75rem] w-[5.25rem] shrink-0 flex-col items-center justify-center gap-1 rounded-2xl px-1.5 text-[13px] font-medium leading-tight aria-disabled:opacity-40 ${
        prendida ? 'bg-white text-tinta' : 'bg-panel-2'
      }`}
    >
      <span aria-hidden className="[&>svg]:h-[22px] [&>svg]:w-[22px] [&>svg]:stroke-[1.9]">{icono}</span>
      {children}
    </button>
  );
}
