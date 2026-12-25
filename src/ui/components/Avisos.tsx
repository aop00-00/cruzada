import type { ReactNode } from 'react';

/** Donde salen los avisos: debajo de la barra de arriba, sin taparla, o encima de la de abajo (`alPie`). */
export const Avisos = ({ donde = 'top-14', alPie = false, children }: { donde?: string; alPie?: boolean; children: ReactNode }) => (
  <div className={`pointer-events-none fixed inset-x-3 z-40 flex flex-col items-center gap-2 ${alPie ? 'pb-seguro' : 'pt-seguro'} ${donde}`}>{children}</div>
);
