interface Props<T extends string> {
  opciones: { id: T; nombre: string }[];
  activa: T;
  onCambiar(id: T): void;
  etiqueta: string;
}

export function Pestanas<T extends string>({ opciones, activa, onCambiar, etiqueta }: Props<T>) {
  return (
    <div className="sin-scrollbar mt-3 flex gap-1 overflow-x-auto rounded-xl bg-panel-2 p-0.5" role="tablist" aria-label={etiqueta}>
      {opciones.map((p) => (
        <button
          key={p.id}
          role="tab"
          aria-selected={activa === p.id}
          onClick={() => onCambiar(p.id)}
          className={`min-h-11 flex-1 rounded-[0.625rem] px-1 text-sm font-medium ${activa === p.id ? 'bg-white text-neutral-900' : 'text-neutral-300'}`}
        >
          {p.nombre}
        </button>
      ))}
    </div>
  );
}
