import 'fake-indexeddb/auto';
import { createStore, set } from 'idb-keyval';
import { beforeEach, describe, expect, it, vi } from 'vitest';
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

  it('borra un archivo cuando lleva un día sin que nadie lo use, no antes', async () => {
    const limpiar = (horas: number, ...enUso: string[]) => almacen.limpiarArchivos(new Set(enUso), Date.parse('2027-01-10T12:00:00Z') + horas * 3_600_000);
    const suelto = await almacen.guardarArchivo({ tipo: 'image/png', nombre: 'suelto', datos: PNG }, new Date('2026-01-01'));
    const vuelve = await almacen.guardarArchivo({ tipo: 'image/svg+xml', nombre: 'vuelve', datos: SVG }, new Date('2026-01-01'));
    await limpiar(0, vuelve);
    await limpiar(23);
    expect(await almacen.leerArchivo(suelto)).not.toBeNull();
    await limpiar(24, vuelve);
    expect(await almacen.leerArchivo(suelto)).toBeNull();
    // Se usó otra vez: la cuenta empieza de nuevo.
    await limpiar(48);
    expect(await almacen.leerArchivo(vuelve)).not.toBeNull();
    await limpiar(72);
    expect(await almacen.leerArchivo(vuelve)).toBeNull();
  });

  it('si un archivo sin uso se vuelve a subir, su día empieza de nuevo', async () => {
    const dia = (n: number) => new Date(Date.UTC(2027, 0, n)), subir = (n: number) => almacen.guardarArchivo({ tipo: 'image/png', nombre: 'logo', datos: PNG }, dia(n));
    const id = await subir(1);
    await almacen.limpiarArchivos(new Set(), +dia(2));
    await subir(5); // se subió y se quitó sin que nadie revisara en medio
    await almacen.limpiarArchivos(new Set(), +dia(5) + 60_000);
    expect(await almacen.leerArchivo(id)).not.toBeNull();
    await almacen.limpiarArchivos(new Set(), +dia(6));
    expect(await almacen.leerArchivo(id)).toBeNull();
  });

  it('dice por qué no se pudo guardar, aunque el navegador lo diga sólo en lo que se pidió', async () => {
    const d = crearDiseno(molde, catalogo);
    await almacen.guardarDiseno(d);
    const falla = vi.spyOn(IDBObjectStore.prototype, 'put').mockImplementation(function (this: IDBObjectStore, v, k) { return this.add(v, k); }); // ya existe
    await expect(almacen.guardarDiseno(d)).rejects.toMatchObject({ name: 'ConstraintError' });
    falla.mockRestore();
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
