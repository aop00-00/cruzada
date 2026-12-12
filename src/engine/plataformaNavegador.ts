import type { Plataforma, Superficie } from './types';

/** Plataforma del navegador (también sirve dentro de un Web Worker con OffscreenCanvas). */
export const plataformaNavegador: Plataforma = {
  crearCanvas(ancho, alto): Superficie {
    if (typeof document !== 'undefined') {
      const c = document.createElement('canvas');
      c.width = ancho;
      c.height = alto;
      return c;
    }
    return new OffscreenCanvas(ancho, alto);
  },
  async cargarImagen(url) {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`No se pudo cargar ${url} (${res.status})`);
    const blob = await res.blob();
    // premultiplyAlpha 'none' y colorSpaceConversion 'none' para no alterar los colores de zones.png
    return createImageBitmap(blob, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
  },
  liberarCanvas(c) {
    c.width = 0;
    c.height = 0;
  },
  liberarImagen(img) {
    if (typeof ImageBitmap !== 'undefined' && img instanceof ImageBitmap) img.close();
  },
};
