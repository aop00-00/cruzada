import type { ReactNode } from 'react';

/** Alto fijo: si el panel creciera al cambiar de pestaña o tocar un logo, el guante brincaría bajo el dedo. */
export function ContenidoPanel({ children }: { children: ReactNode }) {
  return <div className="flex min-h-28 flex-col justify-center py-3" role="tabpanel">{children}</div>;
}
