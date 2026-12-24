interface Props {
  vistas: { id: string; nombre: string }[];
  actual: string;
  onCambiar(v: string): void;
}

/** Vistas del guante. También son botones. */
export function IndicadorVistas({ vistas, actual, onCambiar }: Props) {
  return (
    <div className="sin-scrollbar flex items-center justify-center-safe gap-1 overflow-x-auto" role="tablist" aria-label="Vista del guante">
      {vistas.map((v) => {
        const activa = v.id === actual;
        return (
          <button
            key={v.id}
            role="tab"
            aria-selected={activa}
            onClick={() => onCambiar(v.id)}
            className={`flex min-h-11 shrink-0 items-center rounded-full px-3 text-[13px] transition-colors ${
              activa ? 'bg-white/12 font-semibold text-white' : 'text-neutral-400'
            }`}
          >
            {v.nombre}
          </button>
        );
      })}
    </div>
  );
}
