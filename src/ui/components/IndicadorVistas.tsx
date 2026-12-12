import type { Vista, VistaId } from '../../model/molde';

interface Props {
  vistas: Vista[];
  actual: VistaId;
  onCambiar(v: VistaId): void;
}

/** Puntos de vista (dorso · palma · 3/4). También son botones. */
export function IndicadorVistas({ vistas, actual, onCambiar }: Props) {
  return (
    <div className="flex items-center justify-center gap-1" role="tablist" aria-label="Vista del guante">
      {vistas.map((v) => {
        const activa = v.id === actual;
        return (
          <button
            key={v.id}
            role="tab"
            aria-selected={activa}
            onClick={() => onCambiar(v.id)}
            className={`flex min-h-11 items-center gap-1.5 rounded-full px-3 text-sm transition-colors ${
              activa ? 'font-semibold text-neutral-900' : 'text-neutral-500'
            }`}
          >
            <span className={`inline-block h-2 w-2 rounded-full ${activa ? 'bg-neutral-900' : 'border border-neutral-500'}`} />
            {v.nombre}
          </button>
        );
      })}
    </div>
  );
}
