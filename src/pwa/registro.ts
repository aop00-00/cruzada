import { registerSW } from 'virtual:pwa-register';

/** Registra el service worker. Si hay versión nueva, avisa con la función que la instala. */
export function registrarPWA(alHaberNueva: (actualizar: () => void) => void): void {
  if (!('serviceWorker' in navigator) || import.meta.env.DEV) return;
  const actualizarSW = registerSW({ onNeedRefresh: () => alHaberNueva(() => void actualizarSW(true)) });
}
