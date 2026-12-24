import type { Logo3D } from '../../engine3d/tipos';

/** Logo en chico, con sus mismas texturas. El gris medio deja ver tanto logos blancos como negros. */
export function MiniaturaLogo({ logo, urlBase, colores }: { logo: Logo3D; urlBase: string; colores: (string | null)[] }) {
  const acostado = logo.medida[1] > logo.medida[0] * 2; // la espada parada quedaría como un hilo
  return (
    <span className="grid h-14 w-full place-items-center rounded-xl bg-[#77797f]" aria-hidden>
      <span className={`relative ${acostado ? 'h-[4.5rem] w-11 -rotate-90' : 'h-11 w-[4.5rem]'}`}>
        {logo.capas.map((c, i) => {
          const imagen = `url("${urlBase}/${c.textura}")`;
          const color = colores[i];
          return (
            <span
              key={c.textura}
              className="absolute inset-0"
              style={
                color
                  ? { background: color, mask: `${imagen} center / contain no-repeat`, WebkitMask: `${imagen} center / contain no-repeat` }
                  : { background: `${imagen} center / contain no-repeat` }
              }
            />
          );
        })}
      </span>
    </span>
  );
}
