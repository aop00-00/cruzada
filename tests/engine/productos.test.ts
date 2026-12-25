import { afterEach, describe, expect, it, vi } from 'vitest';
import { cargarProductos } from '../../src/engine/loadMolde';
import { archivosAparte } from '../../src/pwa/sinConexion';
import { crudoDeCareta, leer } from '../helpers/datos';

const INDICE = { moldes: [{ id: 'agujeta', nombre: 'Guante', ruta: 'moldes/agujeta' }, { id: 'careta', nombre: 'Careta', ruta: 'moldes/careta' }] };
const red = (falla?: RegExp) => (async (url: string) => {
  if (falla?.test(url)) throw new TypeError('sin red');
  return new Response(JSON.stringify(/index/.test(url) ? INDICE : /careta/.test(url) ? crudoDeCareta : leer('moldes/agujeta/molde.json')));
}) as typeof fetch;

describe('qué se puede diseñar', () => {
  afterEach(() => { vi.unstubAllGlobals(); vi.resetModules(); vi.restoreAllMocks(); });

  it('dice cuál no se pudo bajar, y sigue con los demás', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const r = await cargarProductos('/', red(/careta/));
    expect([r.productos.map((p) => p.molde.id), r.faltan]).toEqual([['agujeta'], ['careta']]);
    await expect(cargarProductos('/', red(/moldes\/(agujeta|careta)/))).rejects.toThrow();
  });

  it('la versión de sus archivos va en la carpeta, y sólo ésos se guardan aparte', async () => {
    vi.stubGlobal('__VERSIONES__', { careta: 'abcd1234' });
    vi.resetModules();
    const { cargarProductos: otra } = await import('../../src/engine/loadMolde');
    const [guante, careta] = (await otra('/', red())).productos;
    expect([guante!.molde.modelo3d!.glb, careta!.molde.modelo3d!.glb, careta!.molde.modelo3d!.grano]).toEqual(['3d/guante.glb', '3d-abcd1234/careta.glb', '../agujeta/3d/grano.webp']);
    expect(archivosAparte(guante!.molde, guante!.urlMolde)).toEqual([]);
    const suyos = archivosAparte(careta!.molde, careta!.urlMolde);
    expect(suyos).toContain('/moldes/careta/3d-abcd1234/tejido.webp');
    expect(suyos.every((a) => a.startsWith('/moldes/careta/3d-abcd1234/'))).toBe(true);
  });
});
