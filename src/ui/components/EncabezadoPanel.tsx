import type { ReactNode } from 'react';
import { logoDe } from '../../model/diseno';
import { mismaPose, useDiseno, useHistorial } from '../../store/diseno';
import { useUI } from '../../store/ui';

/** Deshace o rehace y, si eso cambió de lugar al logo elegido, gira el guante para que se vea a dónde se fue. */
function conLogoALaVista(paso: () => void) {
  const { logoSeleccionado: id, enfocarLogo } = useUI.getState();
  const lugar = () => {
    const d = useDiseno.getState().diseno;
    return id && d ? logoDe(d, id) : null;
  };
  const antes = lugar();
  paso();
  const ahora = lugar();
  if (antes && ahora && !mismaPose(antes, ahora)) enfocarLogo();
}

/** Qué se está editando, un botón propio del panel si hace falta, y deshacer/rehacer siempre en el mismo lugar. */
export function EncabezadoPanel({ titulo, detalle, children }: { titulo: ReactNode; detalle?: ReactNode; children?: ReactNode }) {
  const { undo, redo } = useDiseno.temporal.getState();
  const puedeDeshacer = useHistorial((s) => s.pastStates.length > 0);
  const puedeRehacer = useHistorial((s) => s.futureStates.length > 0);
  return (
    <div className="flex min-h-11 flex-wrap items-center gap-2">
      <div className="min-w-0 flex-1 basis-24">
        <p className="truncate text-base font-semibold">{titulo}</p>
        {detalle && <p className="truncate text-xs text-texto-2">{detalle}</p>}
      </div>
      {children}
      <button aria-label="Deshacer" disabled={!puedeDeshacer} onClick={() => conLogoALaVista(undo)} className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-panel-2 text-xl disabled:opacity-30">
        ↶
      </button>
      <button aria-label="Rehacer" disabled={!puedeRehacer} onClick={() => conLogoALaVista(redo)} className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-panel-2 text-xl disabled:opacity-30">
        ↷
      </button>
    </div>
  );
}
