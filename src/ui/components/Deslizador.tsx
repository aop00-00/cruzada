import { useEffect, useRef, type CSSProperties } from 'react';

interface Props {
  etiqueta: string;
  unidad: string;
  min: number;
  max: number;
  /** Valor original, marcado con una rayita. */
  origen: number;
  valor: number;
  /** Imán hacia valores redondos. Sólo con el dedo: con teclado no dejaría salir de ahí. */
  ajustar(v: number): number;
  onVer(v: number): void;
  /** Al soltar. */
  onGuardar(): void;
}

/** Control deslizable: enseña el cambio mientras se mueve y lo guarda una sola vez al soltar. */
export function Deslizador({ etiqueta, unidad, min, max, origen, valor, ajustar, onVer, onGuardar }: Props) {
  const control = useRef<HTMLInputElement>(null);
  const con = useRef<'dedo' | 'teclado' | null>(null);
  const guardar = useRef(onGuardar);
  guardar.current = onGuardar;

  useEffect(() => {
    const c = control.current!;
    // «change» nativo: el navegador lo manda al soltar. El onChange de React es otro, avisa en cada movimiento.
    // Con teclado llega uno por tecla: se espera a soltarla para no llenar el historial.
    const alCambiar = () => {
      if (con.current === 'teclado') return;
      con.current = null;
      guardar.current();
    };
    c.addEventListener('change', alCambiar);
    return () => {
      c.removeEventListener('change', alCambiar);
      guardar.current(); // si el panel se cierra a medio movimiento
    };
  }, []);

  const parte = (v: number) => (v - min) / (max - min);
  const soltarTecla = () => {
    if (con.current !== 'teclado') return;
    con.current = null;
    onGuardar();
  };

  return (
    <div className="relative h-11">
      <div className="pointer-events-none absolute inset-x-0 top-0 z-10 flex justify-between text-[13px] leading-4" aria-hidden>
        <span className="font-medium">{etiqueta}</span>
        <span className="tabular-nums text-texto-2">{valor}{unidad}</span>
      </div>
      <span className="pointer-events-none absolute bottom-[0.4rem] h-3 w-0.5 -translate-x-1/2 rounded bg-neutral-400" style={{ left: `calc(0.75rem + (100% - 1.5rem) * ${parte(origen)})` }} aria-hidden />
      <input
        ref={control}
        type="range"
        className="deslizador absolute inset-0"
        style={{ '--x': `calc(1.375rem + (100% - 2.75rem) * ${parte(valor)})` } as CSSProperties}
        aria-label={etiqueta}
        aria-valuetext={`${valor}${unidad}`}
        min={min}
        max={max}
        step={1}
        value={valor}
        onPointerDown={() => { con.current = 'dedo'; }}
        onKeyDown={() => { con.current = 'teclado'; }}
        onKeyUp={soltarTecla}
        onBlur={soltarTecla}
        onClick={() => { con.current = null; onGuardar(); }} // un toque en el riel no siempre manda «change»
        onChange={(e) => onVer(con.current === 'dedo' ? ajustar(Number(e.target.value)) : Number(e.target.value))}
      />
    </div>
  );
}
