import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { crearDiseno, type Diseno } from '../../src/model/diseno';
import { Almacen } from '../../src/storage/almacen';
import { crearRespaldo } from '../../src/storage/respaldo';
import { crearBiblioteca, type Biblioteca } from '../../src/store/biblioteca';
import { useDiseno } from '../../src/store/diseno';
import { catalogo, molde } from '../helpers/datos';
import { imagen, PNG } from '../helpers/elementos';

let n = 0, prefijo: string, almacen: Almacen, b: Biblioteca;
const alFallar = vi.fn(), retratar = vi.fn(async (d: Diseno): Promise<string | null> => `data:,${d.nombre}`);
const abierto = () => useDiseno.getState().diseno!;
const nombres = () => b.estado.getState().disenos.map((d) => d.nombre);
const pintar = (colorId: string) => useDiseno.getState().cambiarZona('dorso', { colorId });
/** Otra vez la app, con lo que haya guardado en el equipo. */
const abrirApp = () => {
  b?.liberar();
  useDiseno.setState({ diseno: null });
  almacen = new Almacen(prefijo);
  b = crearBiblioteca({ almacen, molde, catalogo, retratar, alFallar, espera: 5 });
  return b.iniciar();
};
/** Las fechas distinguen versiones: que dos cambios no caigan en el mismo milisegundo. */
const tic = () => new Promise((r) => setTimeout(r, 3));

beforeEach(async () => {
  prefijo = `b${n++}`;
  alFallar.mockClear();
  retratar.mockClear();
  await abrirApp();
});
afterEach(() => { b.liberar(); });

describe('biblioteca de diseños', () => {
  it('la primera vez abre un diseño nuevo, que no se guarda hasta que cambia', async () => {
    expect(abierto().nombre).toBe('Diseño 1');
    await b.vaciar();
    expect(nombres()).toEqual([]);
    pintar('rojo-ferrari');
    await b.vaciar();
    expect(nombres()).toEqual(['Diseño 1']);
    expect((await almacen.leerDisenos()).disenos[0]!.zonas['dorso']!.colorId).toBe('rojo-ferrari');
  });

  it('se guarda solo y al volver a abrir la app sigue donde se quedó', async () => {
    pintar('negro');
    await vi.waitFor(() => expect(b.estado.getState().guardado).toBe('guardado'));
    const { id } = abierto();
    expect(await abrirApp()).toBe('editor');
    expect([abierto().id, abierto().zonas['dorso']!.colorId]).toEqual([id, 'negro']);
    expect(useDiseno.temporal.getState().pastStates).toHaveLength(0);
    // Si la cerró en la lista, abre en la lista.
    await b.cerrar();
    expect(await abrirApp()).toBe('disenos');
  });

  it('abrir otro guarda antes lo pendiente del primero', async () => {
    pintar('negro');
    await b.vaciar();
    const uno = abierto().id;
    b.nuevo();
    expect(abierto().nombre).toBe('Diseño 2');
    pintar('oro');
    expect(await b.abrir(uno)).toBe(true);
    expect(abierto().zonas['dorso']!.colorId).toBe('negro');
    expect(nombres()).toEqual(['Diseño 2', 'Diseño 1']);
    expect(await b.abrir('no-existe')).toBe(false);
  });

  it('la copia es independiente y conserva la miniatura', async () => {
    pintar('negro');
    await b.vaciar();
    await b.retratos();
    const copia = (await b.duplicar(abierto().id))!, otra = (await b.duplicar(copia.id))!;
    expect([copia.nombre, otra.nombre]).toEqual(['Diseño 1 (copia)', 'Diseño 1 (copia 2)']);
    expect(b.estado.getState().miniaturas[otra.id]).toEqual({ editado: otra.editado, imagen: 'data:,Diseño 1' });
    pintar('oro');
    await b.vaciar();
    expect(b.estado.getState().disenos.find((d) => d.id === copia.id)!.zonas['dorso']!.colorId).toBe('negro');
  });

  it('renombra el abierto y los demás', async () => {
    pintar('negro');
    const copia = (await b.duplicar(abierto().id))!;
    await b.renombrar(abierto().id, '  Rojo campeón ');
    await b.renombrar(copia.id, 'Azul');
    await b.renombrar(copia.id, '   ');
    expect(abierto().nombre).toBe('Rojo campeón');
    expect(nombres().sort()).toEqual(['Azul', 'Rojo campeón']);
    expect((await almacen.leerDisenos()).disenos.map((d) => d.nombre).sort()).toEqual(['Azul', 'Rojo campeón']);
  });

  it('eliminar el abierto deja uno nuevo y no revive', async () => {
    pintar('negro');
    const { id } = abierto();
    await b.eliminar(id);
    await tic();
    await b.vaciar();
    expect(nombres()).toEqual([]);
    expect((await almacen.leerDisenos()).disenos).toEqual([]);
    expect(abierto().id).not.toBe(id);
    expect(await abrirApp()).toBe('editor');
  });

  it('sólo retrata lo que cambió, y lo deja para después si no se puede', async () => {
    pintar('negro');
    await b.vaciar();
    retratar.mockResolvedValueOnce(null);
    await b.retratos();
    expect(b.estado.getState().miniaturas).toEqual({});
    await b.retratos();
    await b.retratos();
    expect(retratar).toHaveBeenCalledTimes(2);
    await tic();
    pintar('oro');
    await b.vaciar();
    await b.retratos();
    expect(retratar).toHaveBeenCalledTimes(3);
    expect(b.estado.getState().miniaturas[abierto().id]!.editado).toBe(abierto().editado);
  });

  it('si otra ventana lo cambió, al volver se ve lo más nuevo', async () => {
    pintar('negro');
    await b.vaciar();
    const d = abierto();
    await new Almacen(prefijo).guardarDiseno({ ...d, nombre: 'Desde otra ventana', editado: new Date(Date.now() + 1000).toISOString() });
    await b.refrescar();
    expect(abierto().nombre).toBe('Desde otra ventana');
    expect(nombres()).toEqual(['Desde otra ventana']);
  });
});

describe('cuando el equipo no deja guardar', () => {
  it('avisa una vez y el respaldo lleva lo que está en pantalla', async () => {
    pintar('negro');
    await b.vaciar();
    vi.spyOn(almacen, 'guardarDiseno').mockRejectedValue(new DOMException('lleno', 'QuotaExceededError'));
    await tic();
    pintar('oro');
    await b.vaciar();
    pintar('plata');
    await b.vaciar();
    expect(b.estado.getState().guardado).toBe('error');
    expect(alFallar).toHaveBeenCalledTimes(1);
    for (const r of [await b.exportar(abierto().id), await b.exportar()]) expect(JSON.parse(r!.texto).disenos[0].zonas.dorso.colorId).toBe('plata');
    b.nuevo();
    pintar('oro');
    expect(JSON.parse((await b.exportar())!.texto).disenos).toHaveLength(2);
  });

  it('sin acceso a la base la app abre con un diseño nuevo', async () => {
    b.liberar();
    vi.spyOn(almacen, 'leerDisenos').mockRejectedValue(new Error('bloqueada'));
    b = crearBiblioteca({ almacen, molde, catalogo, retratar, alFallar });
    expect(await b.iniciar()).toBe('editor');
    expect(b.estado.getState().guardado).toBe('error');
    expect(abierto().nombre).toBe('Diseño 1');
  });
});

describe('importar y exportar', () => {
  const conLogo = async () => {
    const archivoId = await almacen.guardarArchivo({ tipo: 'image/png', nombre: 'escudo.png', datos: PNG });
    useDiseno.getState().agregarElemento(imagen('e1', { archivoId }));
    await b.vaciar();
    return archivoId;
  };

  it('sin nada guardado no hay respaldo, pero el abierto sí se puede exportar', async () => {
    expect(await b.exportar()).toBeNull();
    expect((await b.exportar(abierto().id))!.nombre).toBe('Diseño 1');
    expect(await b.exportar('no-existe')).toBeNull();
  });

  it('pasa los diseños y sus logos a otro equipo', async () => {
    const archivoId = await conLogo(), original = abierto(), { texto } = (await b.exportar())!;
    prefijo = `b${n++}`;
    await abrirApp();
    const r = await b.importar(texto);
    expect([r.nuevos.length, r.repetidos, r.errores]).toEqual([1, 0, []]);
    expect(r.nuevos[0]).toEqual(original);
    expect(await almacen.leerArchivo(archivoId)).not.toBeNull();
    // Dos veces el mismo no lo duplica.
    const otra = await b.importar(texto);
    expect([otra.nuevos.length, otra.repetidos]).toEqual([0, 1]);
  });

  it('una versión distinta del mismo diseño entra como otro, sin encimarse', async () => {
    await conLogo();
    const { texto } = (await b.exportar())!;
    await tic();
    pintar('oro');
    await b.vaciar();
    const r = await b.importar(texto);
    expect(r.nuevos).toHaveLength(1);
    expect(r.nuevos[0]!.id).not.toBe(abierto().id);
    expect(nombres()).toHaveLength(2);
    expect(b.estado.getState().disenos.find((d) => d.id === abierto().id)!.zonas['dorso']!.colorId).toBe('oro');
  });

  it('un diseño de otro molde se deja fuera y se explica', async () => {
    const otro = { ...crearDiseno(molde, catalogo, 'Con velcro'), moldeId: 'velcro' };
    const r = await b.importar(await crearRespaldo([otro], async () => null));
    expect(r.nuevos).toEqual([]);
    expect(r.errores[0]).toMatch(/Con velcro/);
    expect((await b.importar('basura')).errores).toHaveLength(1);
  });
});
