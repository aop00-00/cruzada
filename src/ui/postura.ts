import { useEffect } from 'react';
import { create } from 'zustand';
import type { Visor3D } from '../engine3d';
import { marcarVista } from '../store/avance';
import { useUI } from '../store/ui';

/** Cómo está puesto el guante de verdad, lo haya movido un botón o el dedo. */
interface Postura {
  /** Cambia con cada postura; null mientras se mueve. Lo que se dibuja encima del guante espera a que se quede quieto. */
  quieto: string | null;
  /** La vista del molde en la que está, o a la que va. Null si se giró a otro lado. */
  vista: string | null;
}
export const usePostura = create<Postura>()(() => ({ quieto: null, vista: null }));

/** Lo que debe llevar sin moverse para darlo por quieto, y para dar una vista por revisada (ms). */
const QUIETO = 160, REVISADA = 260;

let clave: string | null = null, reloj: ReturnType<typeof setTimeout> | undefined;
/** Se llama después de cada cuadro del guante: si no se dibuja, no se movió. */
export function seguirPostura(visor: Visor3D) {
  const p = visor.postura(), a = usePostura.getState();
  if (p.clave !== clave) {
    clearTimeout(reloj);
    clave = p.clave;
    if (clave) reloj = setTimeout(() => usePostura.setState({ quieto: clave }), QUIETO);
    usePostura.setState({ quieto: null, vista: p.vista });
  } else if (p.vista !== a.vista) usePostura.setState({ vista: p.vista });
}

/** En la vista plana no hay nada que girar: cada lado es una postura. */
export const posturaPlana = (vista: string) => usePostura.setState({ quieto: vista, vista });

/** Mientras se revisa, cuenta un lado como visto sólo cuando el guante de verdad quedó así. */
export function useMarcarVistas() {
  const { quieto, vista } = usePostura(), revisa = useUI((s) => s.pantalla === 'revisar');
  useEffect(() => {
    if (!revisa || !quieto || !vista) return;
    const t = setTimeout(() => marcarVista(vista), REVISADA);
    return () => clearTimeout(t);
  }, [revisa, quieto, vista]);
}
