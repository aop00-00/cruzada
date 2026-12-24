import type { Modelo3D } from '../engine3d/tipos';

/**
 * Empieza a bajar el modelo y sus texturas mientras todavía llega el código del
 * visor. Usa <link rel="preload">, así el visor recibe esas mismas descargas.
 */
export function precargarModelo(modelo: Modelo3D, urlBase: string): void {
  const texturas = [modelo.pielFrente, modelo.pielAtras, modelo.grano, modelo.trenza, ...Object.values(modelo.piezas).flatMap((p) => (p.textura ? [p.textura] : []))];
  const pedir = (ruta: string, como: 'fetch' | 'image') => {
    const href = `${urlBase}/${ruta}`;
    if (document.head.querySelector(`link[rel="preload"][href="${href}"]`)) return;
    const l = document.createElement('link');
    l.rel = 'preload';
    l.as = como;
    l.crossOrigin = 'anonymous';
    l.href = href;
    document.head.append(l);
  };
  pedir(modelo.glb, 'fetch');
  for (const t of new Set(texturas)) pedir(t, 'image');
}
