import { registerSW } from 'virtual:pwa-register';

/** Instala la versión que ya llegó. */
let instalar: (() => void) | null = null, avisar: (actualizar: () => void) => void = () => undefined;

/** Registra el service worker. Si hay versión nueva, avisa con la función que la instala. */
export function registrarPWA(alHaberNueva: (actualizar: () => void) => void): void {
  if (!('serviceWorker' in navigator) || import.meta.env.DEV) return;
  avisar = alHaberNueva;
  const actualizarSW = registerSW({ onNeedRefresh: () => avisar((instalar = () => {
    // El complemento sólo recarga si al abrir ya había una versión instalada: en la primera visita el botón no haría nada.
    navigator.serviceWorker.addEventListener('controllerchange', () => location.reload(), { once: true });
    void actualizarSW(true);
  })) });
}

/** Algo de esta versión ya no está en el servidor: puede ser que haya salido otra. Si la hay, vuelve a avisar, aunque se haya dejado para después. */
export function buscarNueva(): void {
  if (instalar) avisar(instalar);
  else navigator.serviceWorker?.getRegistration().then((r) => r?.update()).catch(() => undefined);
}
