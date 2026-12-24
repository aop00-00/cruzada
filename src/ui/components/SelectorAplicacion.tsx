import type { Aplicacion3D } from '../../engine3d/tipos';
import { useActivoALaVista } from '../useActivoALaVista';

interface Props {
  aplicaciones: Aplicacion3D[];
  actual: string;
  onElegir(id: string): void;
}

/** Con qué técnica va el logo: impreso, bordado, hule… */
export function SelectorAplicacion({ aplicaciones, actual, onElegir }: Props) {
  const fila = useActivoALaVista<HTMLDivElement>();
  return (
    <div ref={fila} className="sin-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 py-1" role="radiogroup" aria-label="Aplicación del logo">
      {aplicaciones.map((a) => {
        const activo = a.id === actual;
        return (
          <button
            key={a.id}
            role="radio"
            aria-checked={activo}
            onClick={() => onElegir(a.id)}
            className={`min-h-14 shrink-0 rounded-xl border px-4 text-left transition-colors ${activo ? 'border-white bg-white text-neutral-900' : 'border-borde bg-panel-2 text-neutral-200'}`}
          >
            <span className="block text-sm font-medium">{a.nombre}</span>
            <span className={`block text-xs ${activo ? 'text-neutral-600' : 'text-texto-2'}`}>{a.detalle}</span>
          </button>
        );
      })}
    </div>
  );
}
