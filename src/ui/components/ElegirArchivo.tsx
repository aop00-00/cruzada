import { useRef, type ReactNode } from 'react';

export const IMAGENES = 'image/png,image/jpeg,image/webp,image/svg+xml,.svg';

interface Props {
  /** Tipos que ofrece el selector. Sin este dato, cualquiera. */
  acepta?: string;
  onArchivo(f: File): void;
  /** Dibuja el botón; recibe la función que abre el selector. */
  children(abrir: () => void): ReactNode;
}

/** Selector de archivos del equipo con un botón propio. */
export function ElegirArchivo({ acepta, onArchivo, children }: Props) {
  const campo = useRef<HTMLInputElement>(null);
  return (
    <>
      {children(() => campo.current!.click())}
      <input
        ref={campo}
        type="file"
        hidden
        accept={acepta}
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) onArchivo(f);
          e.target.value = ''; // para poder elegir otra vez el mismo
        }}
      />
    </>
  );
}
