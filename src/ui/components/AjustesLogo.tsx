import { RotateCcw } from 'lucide-react';
import type { PoseLogo } from '../../engine3d/tipos';
import { envolver, iman } from '../gestos';
import { Deslizador } from './Deslizador';
import { Ficha } from './Ficha';

interface Props {
  pose: PoseLogo;
  /** Escala mínima y máxima del logo. */
  limites: [number, number];
  /** -1 si el guante en pantalla es el espejo: deslizar a la derecha siempre gira a la derecha. */
  sentido: 1 | -1;
  /** Ya está así: el botón se apaga. */
  alInicio: boolean;
  textoInicio: string;
  onVer(cambios: Partial<PoseLogo>): void;
  onGuardar(): void;
  onInicio(): void;
}

/** Tamaño y giro con controles deslizables, y un botón para quitarle los cambios. */
export function AjustesLogo({ pose, limites, sentido, alInicio, textoInicio, onVer, onGuardar, onInicio }: Props) {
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
      <Ficha icono={<RotateCcw />} apagada={alInicio} onClick={onInicio}>{textoInicio}</Ficha>
    </div>
  );
}
