import type { Acabado } from '../../model/molde';

interface Props {
  acabados: Acabado[];
  permitidos: string[];
  actual: string;
  onElegir(id: string): void;
}

export function SelectorAcabado({ acabados, permitidos, actual, onElegir }: Props) {
  return (
    <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Acabado">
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
              className={`min-h-12 rounded-xl border px-3 text-sm font-medium transition-colors ${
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
