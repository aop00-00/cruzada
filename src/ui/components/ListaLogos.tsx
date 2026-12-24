import type { EstilosLogos3D, Modelo3D } from '../../engine3d/tipos';
import { nombreCorto } from '../logos';
import { MiniaturaLogo } from './MiniaturaLogo';

interface Props {
  modelo: Modelo3D;
  urlBase: string;
  estilos: EstilosLogos3D;
  onElegir(id: string): void;
}

/** Los logos del guante, para encontrarlos sin buscarlos en el modelo. */
export function ListaLogos({ modelo, urlBase, estilos, onElegir }: Props) {
  return (
    <ul className="sin-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 py-1" aria-label="Logos del guante">
      {Object.entries(modelo.logos).map(([id, logo]) => (
        <li key={id} className="min-w-[4.75rem] max-w-24 shrink-0 basis-[calc((100%-1.5rem)/4)]">
          <button onClick={() => onElegir(id)} className="flex w-full flex-col items-center gap-1 rounded-xl">
            <MiniaturaLogo logo={logo} urlBase={urlBase} colores={estilos[id]?.colores ?? []} />
            <span className="w-full truncate text-center text-[11px] leading-4 tracking-tight min-[380px]:text-xs text-neutral-200">{nombreCorto(logo.nombre)}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}
