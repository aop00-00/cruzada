import { createStore, type StoreApi } from 'zustand/vanilla';
import type { Catalogo } from '../model/catalogo';
import { completarConMolde, crearDiseno, duplicarDiseno, nombreLibre, nuevoId, type Diseno } from '../model/diseno';
import type { Molde } from '../model/molde';
import type { Almacen, Miniatura } from '../storage/almacen';
import { Autoguardado, type EstadoGuardado } from '../storage/autoguardado';
import { archivosDe, crearRespaldo, leerRespaldo } from '../storage/respaldo';
import { useDiseno } from './diseno';

interface EstadoBiblioteca {
  /** Diseños guardados, del que se cambió hace menos al que hace más. */
  disenos: Diseno[];
  miniaturas: Record<string, Miniatura>;
  guardado: EstadoGuardado;
  /** Diseños que esta versión de la app no pudo leer. No se borran. */
  ilegibles: number;
}

export interface ResumenImportacion {
  /** Diseños agregados. */
  nuevos: Diseno[];
  /** Los que ya estaban, idénticos. */
  repetidos: number;
  errores: string[];
}

interface Origen {
  almacen: Almacen;
  molde: Molde;
  catalogo: Catalogo;
  /** Saca la foto de un diseño (data: URL). Null si ahora no se puede. */
  retratar(d: Diseno): Promise<string | null>;
  /** El equipo no dejó guardar. */
  alFallar(e: unknown): void;
  espera?: number;
}

export type Biblioteca = ReturnType<typeof crearBiblioteca>;

const porFecha = (a: Diseno, b: Diseno) => b.editado.localeCompare(a.editado);

/** Los diseños guardados en el equipo y el que está abierto (`useDiseno`), que se guarda solo. */
export function crearBiblioteca({ almacen, molde, catalogo, retratar, alFallar, espera }: Origen) {
  const estado: StoreApi<EstadoBiblioteca> = createStore<EstadoBiblioteca>(() => ({ disenos: [], miniaturas: {}, guardado: 'guardado', ilegibles: 0 }));
  const { getState: leer, setState: poner } = estado;
  const abierto = () => useDiseno.getState().diseno;
  const nombres = () => leer().disenos.map((d) => d.nombre);
  /** La versión más reciente: la que está en pantalla puede no haberse podido guardar. */
  const alDia = (id: string) => (abierto()?.id === id ? abierto() : (leer().disenos.find((d) => d.id === id) ?? null));

  const guardar = async (d: Diseno) => {
    const primero = !leer().disenos.length;
    await almacen.guardarDiseno(d);
    poner({ disenos: [d, ...leer().disenos.filter((x) => x.id !== d.id)].sort(porFecha) });
    if (abierto()?.id === d.id) await almacen.guardarUltimo(d.id);
    // Que el equipo no los borre cuando le falte espacio.
    if (primero) globalThis.navigator?.storage?.persist?.().catch(() => undefined);
  };
  const auto = new Autoguardado(guardar, (guardado, e) => {
    if (guardado === 'error' && leer().guardado !== 'error') alFallar(e);
    // Mientras no se pueda guardar, «pendiente» no debe esconder el problema.
    if (guardado !== 'pendiente' || leer().guardado !== 'error') poner({ guardado });
  }, espera);

  let cargando = false;
  const cargar = (d: Diseno) => {
    cargando = true;
    useDiseno.getState().cargar(d);
    cargando = false;
  };
  const dejarDeOir = useDiseno.subscribe((s, antes) => {
    if (!cargando && s.diseno && s.diseno !== antes.diseno) auto.cambio(s.diseno);
  });

  const nuevo = () => cargar(crearDiseno(molde, catalogo, nombreLibre(nombres(), (n) => `Diseño ${n}`)));

  async function abrir(id: string): Promise<boolean> {
    await auto.vaciar();
    const d = leer().disenos.find((x) => x.id === id);
    if (!d) return false;
    if (abierto()?.id !== id) cargar(completarConMolde(d, molde, catalogo));
    await almacen.guardarUltimo(id).catch(() => undefined);
    return true;
  }

  let retratando: Promise<void> | null = null;

  return {
    estado,
    nuevo,
    abrir,
    vaciar: () => auto.vaciar(),

    /** Lee lo guardado y abre el último diseño, o uno nuevo. Dice si se quedó en la lista. */
    async iniciar(): Promise<'editor' | 'disenos'> {
      try {
        const [{ disenos, ilegibles }, miniaturas, ultimo] = await Promise.all([almacen.leerDisenos(), almacen.leerMiniaturas(), almacen.leerUltimo()]);
        poner({ disenos: disenos.sort(porFecha), miniaturas, ilegibles });
        // Los ilegibles pueden usar archivos que aquí no se ven.
        if (!ilegibles) almacen.limpiarArchivos(archivosDe(disenos)).catch(() => undefined);
        if (ultimo && (await abrir(ultimo))) return 'editor';
      } catch (e) {
        poner({ guardado: 'error' });
        alFallar(e);
      }
      nuevo();
      return leer().disenos.length ? 'disenos' : 'editor';
    },

    /** Se cerró el editor: la próxima vez la app abre en la lista. */
    async cerrar(): Promise<void> {
      await auto.vaciar();
      await almacen.guardarUltimo(null).catch(() => undefined);
    },

    /** La app volvió a la pantalla: otra ventana pudo cambiar los diseños. */
    async refrescar(): Promise<void> {
      if (auto.hayPendiente) return;
      const { disenos, ilegibles } = await almacen.leerDisenos();
      if (auto.hayPendiente) return;
      poner({ disenos: disenos.sort(porFecha), ilegibles });
      const d = abierto(), otro = d && disenos.find((x) => x.id === d.id);
      if (otro && otro.editado > d.editado) cargar(completarConMolde(otro, molde, catalogo));
    },

    async duplicar(id: string): Promise<Diseno | null> {
      await auto.vaciar();
      const d = alDia(id);
      if (!d) return null;
      const base = d.nombre.replace(/ \(copia( \d+)?\)$/, '');
      const copia = duplicarDiseno(d, nombreLibre(nombres(), (n) => `${base} (copia${n > 1 ? ` ${n}` : ''})`));
      await guardar(copia);
      const m = leer().miniaturas[id];
      if (m?.editado === d.editado) await ponerMiniatura(copia, m.imagen);
      return copia;
    },

    async renombrar(id: string, nombre: string): Promise<void> {
      if (abierto()?.id === id) {
        useDiseno.getState().renombrar(nombre);
        return auto.vaciar();
      }
      const d = leer().disenos.find((x) => x.id === id), limpio = nombre.trim();
      if (d && limpio && limpio !== d.nombre) await guardar({ ...d, nombre: limpio, editado: new Date().toISOString() });
    },

    async eliminar(id: string): Promise<void> {
      await auto.olvidar(id);
      await almacen.eliminarDiseno(id);
      const { [id]: _, ...miniaturas } = leer().miniaturas;
      poner({ disenos: leer().disenos.filter((d) => d.id !== id), miniaturas });
      if (abierto()?.id !== id) return;
      await almacen.guardarUltimo(null);
      nuevo();
    },

    /** Respaldo de un diseño, o de todos. Null si no hay nada que respaldar. */
    async exportar(id?: string): Promise<{ nombre: string; texto: string } | null> {
      await auto.vaciar();
      const d = id ? alDia(id) : null, lista = d ? [d] : id ? [] : leer().disenos.map((x) => alDia(x.id)!);
      if (!id && auto.hayPendiente && !lista.includes(abierto()!)) lista.unshift(abierto()!); // nunca se pudo guardar
      if (!lista.length) return null;
      return { nombre: d?.nombre ?? `cruzada ${new Date().toISOString().slice(0, 10)}`, texto: await crearRespaldo(lista, (a) => almacen.leerArchivo(a)) };
    },

    /** Agrega los diseños de un respaldo. Nunca encima uno sobre otro. */
    async importar(texto: string): Promise<ResumenImportacion> {
      await auto.vaciar();
      const r = leerRespaldo(texto);
      if (!r.ok) return { nuevos: [], repetidos: 0, errores: [r.error] };
      const errores = [...r.errores], ids = new Map<string, string>(), nuevos: Diseno[] = [];
      for (const [id, a] of r.archivos) ids.set(id, await almacen.guardarArchivo(a));
      let repetidos = 0;
      for (const d of r.disenos) {
        if (d.moldeId !== molde.id) {
          errores.push(`«${d.nombre}» es de un modelo de guante que esta app no tiene.`);
          continue;
        }
        const ya = leer().disenos.find((x) => x.id === d.id);
        if (ya?.editado === d.editado) {
          repetidos++;
          continue;
        }
        const elementos = d.elementos.map((e) => (e.tipo === 'imagen' ? { ...e, archivoId: ids.get(e.archivoId) ?? e.archivoId } : e));
        const n = completarConMolde({ ...d, id: ya ? nuevoId() : d.id, elementos }, molde, catalogo);
        await guardar(n);
        nuevos.push(n);
      }
      return { nuevos, repetidos, errores };
    },

    /** Saca las miniaturas que falten o que ya no correspondan. Si ahora no se puede, se queda para la próxima. */
    retratos(): Promise<void> {
      return (retratando ??= (async () => {
        for (;;) {
          const d = leer().disenos.find((x) => leer().miniaturas[x.id]?.editado !== x.editado), imagen = d && (await retratar(d));
          if (!d || !imagen) return;
          await ponerMiniatura(d, imagen).catch(() => undefined); // sin espacio: se queda sólo en memoria
        }
      })().catch(() => undefined).finally(() => { retratando = null; }));
    },

    liberar() { dejarDeOir(); },
  };

  async function ponerMiniatura(d: Diseno, imagen: string) {
    const m = { editado: d.editado, imagen };
    poner({ miniaturas: { ...leer().miniaturas, [d.id]: m } });
    await almacen.guardarMiniatura(d.id, m);
  }
}
