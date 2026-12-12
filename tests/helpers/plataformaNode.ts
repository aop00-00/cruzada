import { createCanvas, loadImage } from '@napi-rs/canvas';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Plataforma, Superficie } from '../../src/engine/types';

export const RAIZ = join(import.meta.dirname, '../..');

/** Plataforma de pruebas: canvas de Skia en Node. Las URL "/x" se leen de public/. */
export const plataformaNode: Plataforma = {
  crearCanvas: (w, h) => createCanvas(w, h) as unknown as Superficie,
  cargarImagen: async (url) => {
    const ruta = url.startsWith('/') ? join(RAIZ, 'public', url) : url;
    return (await loadImage(readFileSync(ruta))) as unknown as CanvasImageSource;
  },
};

/** fetch mínimo que lee de public/ para las pruebas. */
export const fetchLocal: typeof fetch = async (input) => {
  const url = String(input);
  try {
    const datos = readFileSync(join(RAIZ, 'public', url));
    return new Response(datos, { status: 200 });
  } catch {
    return new Response('no encontrado', { status: 404 });
  }
};
