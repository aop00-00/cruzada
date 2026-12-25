import { afterEach, expect, it, vi } from 'vitest';
import { entregar } from '../../src/ui/entregar';

const archivo = new File(['x'], 'ficha.png', { type: 'image/png' }), clic = vi.fn();
/** Un celular que sabe compartir; `share` dice cómo termina. */
function celular(share: () => Promise<void>, tactil = true) {
  vi.stubGlobal('matchMedia', () => ({ matches: tactil }));
  vi.stubGlobal('navigator', { canShare: () => true, share });
  vi.stubGlobal('document', { createElement: () => ({ click: clic, remove: () => undefined }), body: { append: () => undefined } });
}
afterEach(() => { vi.unstubAllGlobals(); clic.mockClear(); });
const falla = (nombre: string) => () => Promise.reject(new DOMException('no', nombre));

it('comparte el archivo y nada más: con texto, WhatsApp manda dos mensajes', async () => {
  const share = vi.fn(async () => undefined);
  celular(share);
  expect(await entregar(archivo)).toBe('compartido');
  expect(share).toHaveBeenCalledWith({ files: [archivo] });
  expect(clic).not.toHaveBeenCalled();
});

it('si se arrepintió, o el menú ya estaba abierto, no la descarga', async () => {
  for (const n of ['AbortError', 'InvalidStateError']) {
    celular(falla(n));
    expect(await entregar(archivo), n).toBe('cancelado');
  }
  expect(clic).not.toHaveBeenCalled();
});

it('si no se puede compartir, o se pidió descargar, la descarga', async () => {
  celular(falla('NotAllowedError'));
  expect(await entregar(archivo)).toBe('descargado');
  expect(await entregar(archivo, true)).toBe('descargado');
  celular(async () => undefined, false); // computadora
  expect(await entregar(archivo)).toBe('descargado');
  expect(clic).toHaveBeenCalledTimes(3);
});
