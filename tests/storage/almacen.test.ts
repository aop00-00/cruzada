import 'fake-indexeddb/auto';
import { createStore, set } from 'idb-keyval';
import { beforeEach, describe, expect, it } from 'vitest';
import { crearDiseno } from '../../src/model/diseno';
import { Almacen } from '../../src/storage/almacen';
import { catalogo, molde } from '../helpers/datos';
import { imagen, PNG, SVG } from '../helpers/elementos';

let n = 0, prefijo: string, almacen: Almacen;
beforeEach(() => { almacen = new Almacen((prefijo = `t${n++}`)); });

describe('almacén del equipo', () => {
  it('un diseño guardado se lee igual, también desde otra sesión', async () => {
    const d = { ...crearDiseno(molde, catalogo, 'Rojo campeón'), elementos: [imagen('e1')] };
    await almacen.guardarDiseno(d);
    expect((await new Almacen(prefijo).leerDisenos()).disenos).toEqual([d]);
    await almacen.eliminarDiseno(d.id);
    expect((await almacen.leerDisenos()).disenos).toEqual([]);
  });

  it('lo que no se puede leer se cuenta y no se borra', async () => {
    await almacen.guardarDiseno(crearDiseno(molde, catalogo));
    const crudo = createStore(`${prefijo}-disenos`, 'datos');
    await set('futuro', { schemaVersion: 99, id: 'futuro' }, crudo);
    await set('roto', 'nada', crudo);
    const r = await almacen.leerDisenos();
    expect([r.disenos.length, r.ilegibles]).toEqual([1, 2]);
    expect((await almacen.leerDisenos()).ilegibles).toBe(2);
  });

  it('el mismo archivo se guarda una sola vez', async () => {
    const a = await almacen.guardarArchivo({ tipo: 'image/png', nombre: 'a.png', datos: PNG });
    expect(await almacen.guardarArchivo({ tipo: 'image/png', nombre: 'b.png', datos: PNG.slice(0) })).toBe(a);
    expect(await almacen.guardarArchivo({ tipo: 'image/svg+xml', nombre: 'a.svg', datos: SVG })).not.toBe(a);
    const leido = (await almacen.leerArchivo(a))!;
    expect([...new Uint8Array(leido.datos)]).toEqual([...new Uint8Array(PNG)]);
    expect(await almacen.leerArchivo('no-existe')).toBeNull();
  });

  it('borra los archivos que nadie usa, pero no los de hoy', async () => {
    const hoy = Date.parse('2027-01-10T12:00:00Z'), hace = (h: number) => new Date(hoy - h * 3_600_000);
    const usado = await almacen.guardarArchivo({ tipo: 'image/png', nombre: 'usado', datos: PNG }, hace(900));
    const viejo = await almacen.guardarArchivo({ tipo: 'image/svg+xml', nombre: 'viejo', datos: SVG }, hace(25));
    const nuevo = await almacen.guardarArchivo({ tipo: 'image/png', nombre: 'nuevo', datos: new Uint8Array([1]).buffer }, hace(2));
    await almacen.limpiarArchivos(new Set([usado]), hoy);
    expect(await almacen.leerArchivo(usado)).not.toBeNull();
    expect(await almacen.leerArchivo(nuevo)).not.toBeNull();
    expect(await almacen.leerArchivo(viejo)).toBeNull();
  });

  it('recuerda el último diseño abierto y las miniaturas', async () => {
    expect(await almacen.leerUltimo()).toBeNull();
    await almacen.guardarUltimo('d1');
    expect(await almacen.leerUltimo()).toBe('d1');
    await almacen.guardarUltimo(null);
    expect(await almacen.leerUltimo()).toBeNull();
    await almacen.guardarMiniatura('d1', { editado: 'hoy', imagen: 'data:,x' });
    expect(await almacen.leerMiniaturas()).toEqual({ d1: { editado: 'hoy', imagen: 'data:,x' } });
    await almacen.eliminarDiseno('d1');
    expect(await almacen.leerMiniaturas()).toEqual({});
  });
});
