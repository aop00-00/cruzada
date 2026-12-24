import type { PoseLogo } from '../../engine3d/tipos';
import { envolver, iman } from '../gestos';
import { Deslizador } from './Deslizador';

interface Props {
  pose: PoseLogo;
  /** Escala mínima y máxima del logo. */
  limites: [number, number];
  /** -1 si el guante en pantalla es el espejo: deslizar a la derecha siempre gira a la derecha. */
  sentido: 1 | -1;
  enSuLugar: boolean;
  onVer(cambios: Partial<PoseLogo>): void;
  onGuardar(): void;
  onVolver(): void;
}

/** Tamaño y giro con controles deslizables, y regreso al lugar original. */
export function AjustesLogo({ pose, limites, sentido, enSuLugar, onVer, onGuardar, onVolver }: Props) {
  return (
    <div className="flex h-full items-stretch gap-3">
      <div className="min-w-0 flex-1">
        <Deslizador
          etiqueta="Tamaño" unidad=" %" min={Math.round(limites[0] * 100)} max={Math.round(limites[1] * 100)} origen={100}
          valor={Math.round(pose.escala * 100)} ajustar={(v) => iman(v, 100, 2)}
          onVer={(v) => onVer({ escala: v / 100 })} onGuardar={onGuardar}
        />
        <Deslizador
          etiqueta="Giro" unidad="°" min={-180} max={180} origen={0}
          valor={Math.round(envolver(sentido * pose.giro)) || 0} ajustar={(v) => iman(v, 45, 4)}
          onVer={(v) => onVer({ giro: sentido * v || 0 })} onGuardar={onGuardar}
        />
      </div>
      <button onClick={() => enSuLugar || onVolver()} aria-disabled={enSuLugar} className="flex w-[4.75rem] shrink-0 flex-col items-center justify-center gap-1 rounded-xl border border-borde bg-panel-2 px-2 text-xs font-medium leading-tight text-neutral-200 aria-disabled:opacity-40">
        <svg viewBox="0 0 20 20" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M4 4v4h4" />
          <path d="M4.4 8A6.5 6.5 0 1 1 3.6 11.5" />
        </svg>
        Volver a su lugar
      </button>
    </div>
  );
}
