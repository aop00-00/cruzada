import type { ReactNode } from 'react';

/** Donde salen los avisos: arriba del guante, sin tapar la barra. */
export const Avisos = ({ children }: { children: ReactNode }) => (
  <div className="pt-seguro pointer-events-none fixed inset-x-3 top-14 z-40 flex flex-col items-center gap-2">{children}</div>
);
