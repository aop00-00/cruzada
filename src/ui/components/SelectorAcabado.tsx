import type { Acabado } from '../../model/molde';

interface Props {
  acabados: Acabado[];
  permitidos: string[];
  actual: string;
  onElegir(id: string): void;
}

export function SelectorAcabado({ acabados, permitidos, actual, onElegir }: Props) {
  return (
    <div className="sin-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4" role="radiogroup" aria-label="Acabado">
      {acabados
        .filter((a) => permitidos.includes(a.id))
        .map((a) => {
          const activo = a.id === actual;
          return (
            <button
              key={a.id}
              role="radio"
              aria-checked={activo}
              onClick={() => onElegir(a.id)}
              className={`min-h-12 shrink-0 rounded-xl border px-4 text-sm font-medium transition-colors ${
                activo ? 'border-white bg-white text-neutral-900' : 'border-borde bg-panel-2 text-neutral-200'
              }`}
            >
              {a.nombre}
            </button>
          );
        })}
    </div>
  );
}
