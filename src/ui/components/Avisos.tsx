import type { ReactNode } from 'react';

/** Donde salen los avisos: debajo de la barra, sin taparla. */
export const Avisos = ({ donde = 'top-14', children }: { donde?: string; children: ReactNode }) => (
  <div className={`pt-seguro pointer-events-none fixed inset-x-3 z-40 flex flex-col items-center gap-2 ${donde}`}>{children}</div>
);
