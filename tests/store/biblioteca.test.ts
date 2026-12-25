import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { crearDiseno, type Diseno } from '../../src/model/diseno';
import { Almacen } from '../../src/storage/almacen';
import { crearRespaldo } from '../../src/storage/respaldo';
import { huella, loQueSeManda, SIN_AVANCE } from '../../src/model/ruta';
import { asiVan, avanceDe, marcarMandado, marcarVista, marcarZona, useAvance } from '../../src/store/avance';
import { crearBiblioteca, type Biblioteca } from '../../src/store/biblioteca';
import { useDiseno } from '../../src/store/diseno';
import { careta, catalogo, molde } from '../helpers/datos';
import { imagen, PNG, texto } from '../helpers/elementos';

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
  b = crearBiblioteca({ almacen, moldes: [molde, careta], catalogo, retratar, alFallar, espera: 5 });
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

  it('decidir que algo se queda como venía también lo guarda, y eliminarlo no lo revive', async () => {
    const { id } = abierto();
    asiVan();
    await b.vaciar();
    expect((await almacen.leerDisenos()).disenos.map((d) => d.id)).toEqual([id]);
    expect(await abrirApp()).toBe('editor');
    expect([abierto().id, avanceDe(id).asiVan]).toEqual([id, true]);
    await b.eliminar(id);
    await b.vaciar();
    expect([nombres(), (await almacen.leerDisenos()).disenos]).toEqual([[], []]);
  });

  it('sacar la ficha de un diseño sin tocar también lo guarda', async () => {
    const { id } = abierto();
    marcarMandado();
    await b.vaciar();
    expect((await almacen.leerDisenos()).disenos.map((d) => d.id)).toEqual([id]);
  });

  it('verlo por un lado no lo guarda, ni revive el que eliminó otra ventana', async () => {
    marcarVista('dorso');
    await b.vaciar();
    expect((await almacen.leerDisenos()).disenos).toEqual([]);
    pintar('negro');
    await b.vaciar();
    await new Almacen(prefijo).eliminarDiseno(abierto().id);
    await b.refrescar();
    expect(nombres()).toEqual([]);
    marcarVista('palma');
    await b.vaciar();
    expect((await almacen.leerDisenos()).disenos).toEqual([]);
  });

  it('un diseño de antes, sin una parte que el molde ya tiene, se completa al leerlo', async () => {
    const { muneca: _, ...zonas } = abierto().zonas;
    await almacen.guardarDiseno({ ...abierto(), id: 'viejo', zonas });
    await abrirApp();
    expect(b.estado.getState().disenos[0]!.zonas['muneca']).toBeDefined();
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
    expect([copia.nombre, otra.nombre]).toEqual(['Copia de Diseño 1', 'Copia 2 de Diseño 1']);
    expect(b.estado.getState().miniaturas[otra.id]).toMatchObject({ editado: otra.editado, imagen: 'data:,Diseño 1' });
    pintar('oro');
    await b.vaciar();
    expect(b.estado.getState().disenos.find((d) => d.id === copia.id)!.zonas['dorso']!.colorId).toBe('negro');
  });

  it('lo avanzado se copia al duplicar y se olvida al eliminar', async () => {
    pintar('negro');
    marcarZona('muneca');
    marcarMandado();
    await b.vaciar();
    const { id } = abierto(), copia = (await b.duplicar(id))!;
    expect(avanceDe(id).mandado).toBe(loQueSeManda(abierto()));
    expect(avanceDe(copia.id)).toEqual({ ...avanceDe(id), mandado: '' }); // la copia no se ha mandado
    await b.eliminar(id);
    expect([avanceDe(id).zonas, avanceDe(copia.id).zonas]).toEqual([[], ['muneca']]);
    useAvance.setState((s) => ({ de: { ...s.de, 'de-antes': SIN_AVANCE } }));
    await abrirApp();
    expect(Object.keys(useAvance.getState().de)).toEqual([copia.id]);
  });

  it('las miniaturas de antes, con fondo, se vuelven a sacar', async () => {
    pintar('negro');
    await b.vaciar();
    const { id, editado } = abierto();
    await almacen.guardarMiniatura(id, { editado, imagen: 'data:image/jpeg;base64,xx' });
    await abrirApp();
    await b.retratos();
    expect(b.estado.getState().miniaturas[id]!.imagen).toBe('data:,Diseño 1');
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
    expect(await abrirApp()).toBe('bienvenida');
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

  it('con dos ventanas a la vista se entera sola de lo que la otra guarda, deshace o elimina', async () => {
    pintar('negro');
    await b.vaciar();
    const otra = new Almacen(prefijo), cerrar = otra.alCambiarAfuera(() => undefined), d = abierto();
    const { colorId } = d.zonas['dorso']!;
    await otra.guardarDiseno({ ...d, nombre: 'Allá', editado: new Date(Date.now() + 1000).toISOString() });
    await vi.waitFor(() => expect([abierto().nombre, ...nombres()]).toEqual(['Allá', 'Allá']));
    await otra.guardarDiseno(d);
    await vi.waitFor(() => expect(abierto().nombre).toBe('Diseño 1'));
    // Lo que aquí falta por guardar es lo último que se hizo: se queda, y después se pone al día con lo demás.
    await tic();
    pintar('oro');
    await otra.guardarDiseno({ ...d, id: 'otro', nombre: 'Nuevo de allá' });
    await vi.waitFor(() => expect(nombres()).toEqual(['Diseño 1', 'Nuevo de allá']));
    expect([colorId, abierto().zonas['dorso']!.colorId]).toEqual(['negro', 'oro']);
    await otra.eliminarDiseno('otro');
    await otra.eliminarDiseno(d.id);
    await vi.waitFor(() => expect(nombres()).toEqual([]));
    expect(abierto().id).toBe(d.id);
    cerrar();
  });

  it('pide que no le borren los diseños: una vez por sesión, hasta que se lo concedan', async () => {
    let concedido = false;
    const persist = vi.fn(async () => concedido);
    vi.stubGlobal('navigator', { storage: { persisted: async () => concedido, persist } });
    for (const veces of [1, 2, 2]) {
      await abrirApp();
      expect(persist).toHaveBeenCalledTimes(Math.min(veces, persist.mock.calls.length));
      pintar(abierto().zonas['dorso']!.colorId === 'negro' ? 'oro' : 'negro');
      await b.vaciar();
      pintar('plata');
      await b.vaciar();
      await tic();
      expect(persist).toHaveBeenCalledTimes(veces);
      concedido = veces === 2;
    }
    vi.unstubAllGlobals();
  });

  it('no guarda la foto de un diseño que se eliminó mientras se le tomaba', async () => {
    pintar('negro');
    await b.vaciar();
    const { id } = abierto();
    retratar.mockImplementationOnce(async () => { await b.eliminar(id); return 'data:,x'; });
    await b.retratos();
    expect([b.estado.getState().miniaturas, await almacen.leerMiniaturas()]).toEqual([{}, {}]);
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

  it('lo que no se pudo guardar sigue ahí al volver a ese diseño, y se guarda después', async () => {
    pintar('negro');
    await b.vaciar();
    const { id } = abierto(), falla = vi.spyOn(almacen, 'guardarDiseno').mockRejectedValue(new DOMException('lleno', 'QuotaExceededError'));
    pintar('oro');
    b.nuevo();
    pintar('rojo-ferrari');
    await b.vaciar();
    await b.renombrar(id, 'Campeón');
    expect(await b.abrir(id)).toBe(true);
    expect([abierto().nombre, abierto().zonas['dorso']!.colorId]).toEqual(['Campeón', 'oro']);
    falla.mockRestore();
    await b.vaciar();
    expect((await almacen.leerDisenos()).disenos.map((d) => `${d.nombre} ${d.zonas['dorso']!.colorId}`).sort()).toEqual(['Campeón oro', 'Diseño 2 rojo-ferrari']);
  });

  it('sin acceso a la base la app abre con un diseño nuevo', async () => {
    b.liberar();
    vi.spyOn(almacen, 'leerDisenos').mockRejectedValue(new Error('bloqueada'));
    b = crearBiblioteca({ almacen, moldes: [molde, careta], catalogo, retratar, alFallar });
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

  it('en qué iba el diseño viaja con él', async () => {
    pintar('negro');
    marcarZona('dorso');
    marcarVista('palma');
    await b.vaciar();
    useDiseno.getState().agregarElemento(texto('t1')); // al leerlo, sus datos cambian de orden
    marcarVista('palma');
    await b.vaciar();
    const avance = avanceDe(abierto().id), { texto: respaldo } = (await b.exportar())!;
    expect([avance.vistas, avance.de]).toEqual([['palma'], huella(abierto())]);
    prefijo = `b${n++}`;
    useAvance.setState({ de: {} });
    await abrirApp();
    const { nuevos } = await b.importar(respaldo);
    expect(avanceDe(nuevos[0]!.id)).toEqual(avance);
    expect(huella(nuevos[0]!)).toBe(avance.de);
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
    expect(nombres()).toEqual(['Diseño 1', '(2) Diseño 1']);
    expect(b.estado.getState().disenos.find((d) => d.id === abierto().id)!.zonas['dorso']!.colorId).toBe('oro');
    // Otra vez el mismo respaldo: esa versión ya está.
    const otra = await b.importar(texto);
    expect([otra.nuevos.length, otra.repetidos]).toEqual([0, 1]);
  });

  it('un diseño de otro molde se deja fuera y se explica', async () => {
    const otro = { ...crearDiseno(molde, catalogo, 'Con velcro'), moldeId: 'velcro' };
    const r = await b.importar(await crearRespaldo([otro], async () => null));
    expect(r.nuevos).toEqual([]);
    expect(r.errores[0]).toMatch(/Con velcro/);
    expect((await b.importar('basura')).errores).toHaveLength(1);
  });
});

describe('varios productos', () => {
  const abrirCon = (extra: object) => { b.liberar(); b = crearBiblioteca({ almacen, moldes: [molde, careta], catalogo, retratar, alFallar, espera: 5, ...extra }); return b.iniciar(); };
  const tocar = () => useDiseno.getState().cambiarZona('frente', { colorId: 'rojo-ferrari' });

  it('un diseño conserva su producto, y uno nuevo sin decir de qué es como el último', async () => {
    pintar('rojo-ferrari');
    await b.vaciar();
    await tic();
    b.nuevo('careta');
    expect(Object.keys(abierto().zonas)).toEqual(careta.zonas.map((z) => z.id));
    tocar();
    await b.vaciar();
    expect(b.estado.getState().disenos.map((d) => d.moldeId)).toEqual(['careta', 'agujeta']);
    b.nuevo();
    expect(abierto().moldeId).toBe('careta');
    const guante = b.estado.getState().disenos[1]!;
    expect(await b.abrir(guante.id)).toBe(true);
    expect(abierto().moldeId).toBe('agujeta');
    await abrirApp();
    expect(abierto().moldeId).toBe('agujeta');
  });

  it('el historial no cruza de un producto a otro', async () => {
    pintar('rojo-ferrari');
    b.nuevo('careta');
    useDiseno.temporal.getState().undo();
    expect(abierto().moldeId).toBe('careta');
    tocar();
    useDiseno.temporal.getState().undo();
    expect(abierto().zonas['frente']!.colorId).toBe(careta.zonas[0]!.colorPorDefecto);
  });

  it('respalda y trae los dos; uno de un producto que no existe se explica y no estorba', async () => {
    pintar('rojo-ferrari');
    await b.vaciar();
    await tic(); // en el mismo instante parecerían el mismo
    b.nuevo('careta');
    tocar();
    await b.vaciar();
    const { texto: respaldo } = (await b.exportar())!;
    prefijo = `b${n++}`;
    await abrirApp();
    const r = await b.importar(respaldo);
    expect(r.errores).toEqual([]);
    expect(r.nuevos.map((d) => d.moldeId).sort()).toEqual(['agujeta', 'careta']);
    const ajeno = { ...crearDiseno(careta, catalogo, 'Bota'), moldeId: 'bota' };
    const malo = await b.importar(await crearRespaldo([ajeno], async () => null));
    expect(malo.nuevos).toEqual([]);
    expect(malo.errores.join()).toMatch(/Bota/);
  });

  it('los guardados de un producto que aquí no está no se borran ni se abren', async () => {
    const ajeno = { ...crearDiseno(careta, catalogo, 'Bota'), moldeId: 'bota' };
    await almacen.guardarDiseno(ajeno);
    await almacen.guardarUltimo(ajeno.id);
    expect(await abrirApp()).toBe('disenos');
    expect(b.estado.getState()).toMatchObject({ disenos: [], ilegibles: 1 });
    expect(abierto().moldeId).toBe('agujeta');
    expect((await almacen.leerDisenos()).disenos.map((d) => d.moldeId)).toEqual(['bota']);
  });

  it('si su producto no se pudo bajar no se le echa la culpa a la versión, y todos van en el respaldo', async () => {
    pintar('rojo-ferrari');
    await b.vaciar();
    const suyo = crearDiseno(careta, catalogo, 'Careta'), ajeno = { ...crearDiseno(careta, catalogo, 'Bota'), moldeId: 'bota' };
    for (const d of [suyo, ajeno]) await almacen.guardarDiseno(d);
    await abrirCon({ moldes: [molde], faltan: ['careta'] });
    expect(b.estado.getState()).toMatchObject({ sinBajar: 1, ilegibles: 1 });
    const r = (await b.exportar())!;
    expect(JSON.parse(r.texto).disenos.map((d: Diseno) => d.nombre).sort()).toEqual(['Bota', 'Careta', 'Diseño 1']);
    expect(r.fuera).toBe(0);
    expect((await b.importar(await crearRespaldo([{ ...suyo, id: 'x' }], async () => null))).errores.join()).toMatch(/no se pudo bajar/);
  });

  it('el que este equipo no puede enseñar sigue en la lista, pero no se abre', async () => {
    b.nuevo('careta');
    tocar();
    await b.vaciar();
    expect(await abrirCon({ seVe: (id: string) => id === 'agujeta' })).toBe('disenos');
    const [d] = b.estado.getState().disenos;
    expect(d!.moldeId).toBe('careta');
    expect(await b.abrir(d!.id)).toBe(false);
    expect(abierto().moldeId).toBe('agujeta');
    expect(b.porRetratar()).toBeNull();
  });

  it('sólo fotografía los del producto cargado, dice cuál falta y no insiste sin fin con uno que falla', async () => {
    let cargado = 'agujeta';
    await abrirCon({ aLaMano: (d: Diseno) => d.moldeId === cargado });
    pintar('rojo-ferrari');
    await b.vaciar();
    b.nuevo('careta');
    tocar();
    await b.vaciar();
    await b.retratos();
    expect(retratar.mock.calls.map(([d]) => d.moldeId)).toEqual(['agujeta']);
    expect(b.porRetratar()).toBe('careta');
    cargado = 'careta';
    retratar.mockClear();
    retratar.mockResolvedValue(null);
    for (let i = 0; i < 6; i++) await b.retratos();
    expect(retratar).toHaveBeenCalledTimes(3);
    cargado = 'agujeta';
    expect(b.porRetratar()).toBeNull();
    retratar.mockImplementation(async (d: Diseno) => `data:,${d.nombre}`);
  });
});
