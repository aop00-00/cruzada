import { conRutas, type Molde } from '../model/molde';

/** El mismo nombre que en vite.config.ts. */
const CAJA = 'productos-3d';
const espera = (ms: number) => new Promise<void>((ok) => setTimeout(ok, ms));

/** Los archivos 3D de un producto que no se guardan al abrir la app: los que llevan versión en su dirección. */
export function archivosAparte({ modelo3d }: Molde, urlMolde: string): string[] {
  const hay = new Set<string>();
  if (modelo3d) conRutas(modelo3d, (r) => { if (/\?v=/.test(r)) hay.add(`${urlMolde}/${r}`); return r; });
  return [...hay];
}

/**
 * Baja con calma el 3D de los demás productos, para que también sirvan sin internet. Se llama cuando ya se ve el primero: no compite con él.
 * Quien pidió ahorrar datos los baja sólo al abrirlos.
 */
export async function guardarProductos(productos: { molde: Molde; urlMolde: string }[], sigue: () => boolean): Promise<void> {
  const archivos = productos.flatMap((p) => archivosAparte(p.molde, p.urlMolde)), { connection: red } = navigator as { connection?: { saveData?: boolean; effectiveType?: string } };
  if (!archivos.length || !('serviceWorker' in navigator) || !globalThis.caches) return;
  await navigator.serviceWorker.ready;
  while (!navigator.serviceWorker.controller) { // la primera vez tarda un momento en hacerse cargo
    if (!sigue()) return;
    await espera(500);
  }
  const caja = await caches.open(CAJA), vale = new Set(archivos.map((a) => new URL(a, location.href).href));
  for (const { url } of await caja.keys()) if (!vale.has(url)) await caja.delete(url); // de una versión anterior
  if (red?.saveData || /2g/.test(red?.effectiveType ?? '')) return;
  for (const a of archivos) {
    if (!sigue()) return;
    if (await caja.match(a, { ignoreVary: true })) continue;
    await (await fetch(a, { priority: 'low' } as RequestInit)).arrayBuffer(); // el service worker lo guarda al pasar
    await espera(150);
  }
}
