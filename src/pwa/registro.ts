import { registerSW } from 'virtual:pwa-register';

type Oyente = (actualizar: () => void) => void;
let oyente: Oyente | null = null;
let pendiente: (() => void) | null = null;

/** Registra el service worker. Si hay versión nueva, avisa a la interfaz. */
export function registrarPWA(): void {
  if (!('serviceWorker' in navigator) || import.meta.env.DEV) return;
  const actualizarSW = registerSW({
    onNeedRefresh() {
      pendiente = () => void actualizarSW(true);
      oyente?.(pendiente);
    },
  });
}

export function alHaberActualizacion(fn: Oyente): void {
  oyente = fn;
  if (pendiente) fn(pendiente);
}
