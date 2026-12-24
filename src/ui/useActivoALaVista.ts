import { useEffect, useRef } from 'react';

/** En una fila deslizable, abre con la opción activa a la vista. Después no se mueve sola bajo el dedo. */
export function useActivoALaVista<T extends HTMLElement>() {
  const fila = useRef<T>(null);
  useEffect(() => {
    const f = fila.current;
    const activo = f?.querySelector<HTMLElement>('[aria-checked=true]');
    if (!f || !activo) return;
    const a = activo.getBoundingClientRect(), r = f.getBoundingClientRect();
    if (a.right > r.right) f.scrollLeft += a.left + a.width / 2 - (r.left + r.width / 2);
  }, []);
  return fila;
}
