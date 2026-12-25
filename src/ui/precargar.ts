import type { Modelo3D } from '../engine3d/tipos';

/**
 * Empieza a bajar el modelo y sus texturas mientras todavía llega el código del
 * visor. Usa <link rel="preload">, así el visor recibe esas mismas descargas.
 * Sólo lo que sale en el primer cuadro: los demás relieves y puntadas de los
 * logos se bajan cuando una aplicación los pide.
 */
export function precargarModelo(modelo: Modelo3D, urlBase: string): void {
  const texturas = [
    modelo.pielFrente, modelo.pielAtras, ...(modelo.pielDerecha && modelo.pielIzquierda ? [modelo.pielDerecha, modelo.pielIzquierda] : []), modelo.grano, modelo.trenza,
    ...Object.values(modelo.piezas).flatMap((p) => (p.textura ? [p.textura] : [])),
    ...Object.values(modelo.logos).flatMap((l) => {
      const tecnica = modelo.aplicaciones.find((a) => a.id === l.aplicacion)?.tecnica;
      return [...l.capas.map((c) => c.textura), ...(tecnica === 'plano' ? [] : [l.relieve]), ...(tecnica === 'bordado' ? [l.puntadas] : [])];
    }),
  ];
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
