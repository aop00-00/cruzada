interface Props {
  /** Dibujos del de abajo al de encima. Con `color`, la imagen sólo da la silueta. */
  capas: { imagen: string; color: string | null }[];
  medida: [number, number];
}

/** Logo en chico. El gris medio deja ver tanto logos blancos como negros. */
export function MiniaturaLogo({ capas, medida }: Props) {
  const acostado = medida[1] > medida[0] * 2; // la espada parada quedaría como un hilo
  return (
    <span className="grid h-14 w-full place-items-center rounded-xl bg-[#77797f]" aria-hidden>
      <span className={`relative ${acostado ? 'h-[4.5rem] w-11 -rotate-90' : 'h-11 w-[4.5rem]'}`}>
        {capas.map(({ imagen, color }) => {
          const url = `url("${imagen}") center / contain no-repeat`;
          return <span key={imagen} className="absolute inset-0" style={color ? { background: color, mask: url, WebkitMask: url } : { background: url }} />;
        })}
      </span>
    </span>
  );
}
