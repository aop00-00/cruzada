import { useRef } from 'react';
import { colorPersonalizado, esColorPersonalizado, hexDeColor, type Catalogo } from '../../model/catalogo';
import { useActivoALaVista } from '../useActivoALaVista';

interface Props {
  catalogo: Catalogo;
  materialId: string;
  colorId: string;
  /** `gesto` es el mismo mientras el selector de color libre siga abierto. */
  onElegir(colorId: string, gesto?: string): void;
}

let aperturas = 0;

/** Fila deslizable de colores del catálogo + selector de color libre. */
export function ColorGrid({ catalogo, materialId, colorId, onElegir }: Props) {
  const libre = useRef<HTMLInputElement>(null);
  const gesto = useRef('');
  const fila = useActivoALaVista<HTMLDivElement>();
  const colores = catalogo.colores.colores.filter((c) => c.materiales.includes(materialId));
  const personalizado = esColorPersonalizado(colorId);
  const hexActual = hexDeColor(catalogo, colorId) ?? '#FFFFFF';

  return (
    <div>
      <div ref={fila} className="sin-scrollbar -mx-4 flex snap-x scroll-px-4 gap-2 overflow-x-auto px-4 py-1.5" role="radiogroup" aria-label="Color">
        {colores.map((c) => {
          const activo = c.id === colorId;
          return (
            <button
              key={c.id}
              role="radio"
              aria-checked={activo}
              aria-label={c.nombre}
              title={c.nombre}
              onClick={() => onElegir(c.id)}
              className={`h-12 w-12 shrink-0 snap-start rounded-full border transition-transform ${
                activo ? 'scale-105 border-white ring-2 ring-white ring-offset-2 ring-offset-panel' : 'border-white/15'
              }`}
              style={{ background: c.hex }}
            />
          );
        })}
        <button
          role="radio"
          aria-checked={personalizado}
          aria-label="Color personalizado"
          onClick={() => {
            gesto.current = `libre-${++aperturas}`;
            libre.current?.click();
          }}
          className={`relative grid h-12 w-12 shrink-0 snap-start place-items-center rounded-full border text-xl ${
            personalizado ? 'border-white ring-2 ring-white ring-offset-2 ring-offset-panel' : 'border-white/30'
          }`}
          style={{
            background: personalizado
              ? hexActual
              : 'conic-gradient(from 0deg, #f00, #ff0, #0f0, #0ff, #00f, #f0f, #f00)',
          }}
        >
          <span className="rounded-full bg-black/50 px-1.5 text-sm leading-6 text-white">+</span>
        </button>
        <input
          ref={libre}
          type="color"
          className="sr-only"
          tabIndex={-1}
          aria-hidden
          value={hexActual.toLowerCase()}
          onChange={(e) => onElegir(colorPersonalizado(e.target.value), gesto.current)}
        />
      </div>
    </div>
  );
}
