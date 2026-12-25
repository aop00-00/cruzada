import { createStore, type StoreApi } from 'zustand/vanilla';
import type { Catalogo } from '../model/catalogo';
import { completarConMolde, crearDiseno, duplicarDiseno, nombreLibre, nuevoId, type Diseno } from '../model/diseno';
import type { Molde } from '../model/molde';
import type { Almacen, Miniatura } from '../storage/almacen';
import { Autoguardado, type EstadoGuardado } from '../storage/autoguardado';
import { archivosDe, crearRespaldo, leerRespaldo } from '../storage/respaldo';
import { huella, loQueSeManda, SIN_AVANCE, type Avance } from '../model/ruta';
import { copiarAvance, limpiarAvance, ponerAvance, useAvance } from './avance';
import { useDiseno } from './diseno';

interface EstadoBiblioteca {
  /** Del que se cambió hace menos al que hace más. Con `guardado` en error, puede haber alguno que sólo esté aquí. */
  disenos: Diseno[];
  miniaturas: Record<string, Miniatura>;
  guardado: EstadoGuardado;
  /** Diseños que esta versión de la app no pudo leer. No se borran. */
  ilegibles: number;
  /** Diseños de un producto que hoy no se pudo bajar. Con volver a abrir la app basta. */
  sinBajar: number;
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
  /** Lo que se puede diseñar. El primero es con el que se empieza. */
  moldes: Molde[];
  /** Los que no se pudieron bajar: sus diseños no se abren ahora, pero no son de otra versión. */
  faltan?: string[];
  /** ¿Este equipo puede enseñarlo? Sin WebGL, hay productos que no. */
  seVe?(moldeId: string): boolean;
  catalogo: Catalogo;
  /** Saca la foto de un diseño (data: URL). Null si ahora no se puede. */
  retratar(d: Diseno): Promise<string | null>;
  /** ¿Es del producto que está cargado? De los demás no se puede sacar foto ahora. */
  aLaMano?(d: Diseno): boolean;
  /** El equipo no dejó guardar. */
  alFallar(e: unknown): void;
  espera?: number;
}

export type Biblioteca = ReturnType<typeof crearBiblioteca>;

/** Veces que se intenta la foto de un diseño antes de dejarlo sin ella hasta la próxima vez que se abra la app. */
const INTENTOS = 3;
/** Se sube cuando el guante cambia de aspecto aunque el diseño sea el mismo, para volver a tomar las miniaturas. 2: el óvalo con su proporción oficial. */
const ASPECTO = 2;
const alCorriente = (m: Miniatura | undefined, d: Diseno) => m?.editado === d.editado && m.aspecto === ASPECTO;

const porFecha = (a: Diseno, b: Diseno) => b.editado.localeCompare(a.editado);

/** Los diseños guardados en el equipo y el que está abierto (`useDiseno`), que se guarda solo. */
export function crearBiblioteca({ almacen, moldes, faltan = [], seVe = () => true, catalogo, retratar, aLaMano = () => true, alFallar, espera }: Origen) {
  const moldeDe = (d: { moldeId: string }) => moldes.find((m) => m.id === d.moldeId);
  const estado: StoreApi<EstadoBiblioteca> = createStore<EstadoBiblioteca>(() => ({ disenos: [], miniaturas: {}, guardado: 'guardado', ilegibles: 0, sinBajar: 0 }));
  const { getState: leer, setState: poner } = estado;
  const abierto = () => useDiseno.getState().diseno;
  const nombres = () => leer().disenos.map((d) => d.nombre);
  const buscar = (id: string) => leer().disenos.find((d) => d.id === id) ?? null;
  /** Uno de la lista, o el abierto: si es nuevo y no se ha cambiado, todavía no está en ella. */
  const alDia = (id: string) => buscar(id) ?? (abierto()?.id === id ? abierto() : null);
  const enLista = (d: Diseno) => poner({ disenos: [d, ...leer().disenos.filter((x) => x.id !== d.id)].sort(porFecha) });

  let protegido = false;
  /** Le pide al equipo que no borre los diseños cuando le falte espacio. Al principio puede decir que no: se insiste una vez por sesión. */
  const proteger = async () => {
    const s = globalThis.navigator?.storage;
    if (protegido || !s?.persist) return;
    protegido = true;
    if (!(await s.persisted())) await s.persist();
  };

  /** Veces que esta ventana ha escrito o borrado algo. */
  let escrituras = 0;
  const guardar = async (d: Diseno) => {
    escrituras++;
    await almacen.guardarDiseno(d);
    proteger().catch(() => undefined);
    if (abierto()?.id === d.id) await almacen.guardarUltimo(d.id);
  };
  const auto = new Autoguardado((d) => {
    enLista(d); // aunque el equipo no deje guardarlo, no desaparece mientras la app siga abierta
    return guardar(d);
  }, (guardado, e) => {
    if (guardado === 'error' && leer().guardado !== 'error') alFallar(e);
    // Mientras no se pueda guardar, «pendiente» no debe esconder el problema.
    if (guardado !== 'pendiente' || leer().guardado !== 'error') poner({ guardado });
    if (guardado === 'guardado' && atrasada) refrescar().catch(() => undefined);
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

  // Decidir que algo se queda como venía también es trabajo hecho: un diseño nuevo se guarda desde entonces, aunque no se le haya cambiado nada.
  // Mandar su ficha, también. Mirarlo por un lado no es decidir nada.
  const decidido = ({ zonas, asiVan, sinLogo, mandado }: Avance = SIN_AVANCE) => `${zonas.length} ${asiVan} ${sinLogo} ${!!mandado}`;
  const dejarDeVer = useAvance.subscribe(({ de }, antes) => {
    const d = abierto();
    if (d && de[d.id] && decidido(de[d.id]) !== decidido(antes.de[d.id]) && !buscar(d.id)) auto.cambio(d);
  });

  /** Los guardados que se leen bien, pero son de un producto que aquí no está: no se tocan, y van tal cual en el respaldo de todos. */
  let sinProducto: Diseno[] = [];
  /** Lo guardado, del que se cambió hace menos al que hace más, y con las partes que el molde tenga ahora. Los de un producto que esta versión no conoce cuentan como ilegibles. */
  const ponerLeidos = ({ disenos, ilegibles }: { disenos: Diseno[]; ilegibles: number }) => {
    const suyos = disenos.flatMap((d) => { const m = moldeDe(d); return m ? completarConMolde(d, m, catalogo) : []; }).sort(porFecha);
    sinProducto = disenos.filter((d) => !moldeDe(d));
    const sinBajar = sinProducto.filter((d) => faltan.includes(d.moldeId)).length;
    poner({ disenos: suyos, sinBajar, ilegibles: ilegibles + sinProducto.length - sinBajar });
  };

  /** Sin decir de qué, es del mismo producto que el último diseño. */
  const nuevo = (moldeId?: string) => {
    const que = moldes.filter((m) => seVe(m.id)), de = moldeId ?? leer().disenos.find((d) => seVe(d.moldeId))?.moldeId;
    cargar(crearDiseno(que.find((m) => m.id === de) ?? que[0] ?? moldes[0]!, catalogo, nombreLibre(nombres(), (n) => `Diseño ${n}`)));
  };

  async function abrir(id: string): Promise<boolean> {
    await auto.vaciar();
    const d = buscar(id);
    if (!d || !seVe(d.moldeId)) return false;
    if (abierto()?.id !== id) cargar(d);
    await almacen.guardarUltimo(id).catch(() => undefined);
    return true;
  }

  /** Otra ventana cambió algo mientras aquí se guardaba: falta leerlo. */
  let atrasada = false;
  /** Se pone al día con lo que hizo otra ventana. Lo que aquí falte por guardar va primero: es lo último que se hizo. */
  async function refrescar(): Promise<void> {
    if ((atrasada = auto.hayPendiente)) return;
    const antes = escrituras, leido = await almacen.leerDisenos();
    if ((atrasada = auto.hayPendiente)) return;
    if (escrituras !== antes) return refrescar(); // lo leído ya es viejo
    ponerLeidos(leido);
    const d = abierto(), otro = d && buscar(d.id);
    // Distinta, no más nueva: allá pudieron deshacer. Si allá lo eliminaron, aquí sigue a la vista y sólo vuelve si se cambia.
    if (otro && otro.editado !== d.editado) cargar(otro);
  }
  const dejarDeAtender = almacen.alCambiarAfuera(() => void refrescar().catch(() => undefined));

  let retratando: Promise<void> | null = null;
  /** Fotos que no salieron, por diseño y versión. */
  const fallidas = new Map<string, number>();
  const clave = (d: Diseno) => `${d.id} ${d.editado}`;
  const sinFoto = () => leer().disenos.filter((d) => !alCorriente(leer().miniaturas[d.id], d) && (fallidas.get(clave(d)) ?? 0) < INTENTOS && seVe(d.moldeId));

  return {
    estado,
    nuevo,
    abrir,
    refrescar,
    vaciar: () => auto.vaciar(),

    /** Lee lo guardado y abre el último diseño, o uno nuevo. Dice con qué se empieza: el diseño, la lista o, si no hay nada, la bienvenida. */
    async iniciar(): Promise<'editor' | 'disenos' | 'bienvenida'> {
      try {
        const [leido, miniaturas, ultimo] = await Promise.all([almacen.leerDisenos(), almacen.leerMiniaturas(), almacen.leerUltimo()]), { disenos } = leido;
        ponerLeidos(leido);
        poner({ miniaturas });
        // Los ilegibles pueden usar archivos que aquí no se ven.
        if (!leido.ilegibles) {
          almacen.limpiarArchivos(archivosDe(disenos)).catch(() => undefined);
          limpiarAvance((id) => disenos.some((d) => d.id === id));
        }
        if (ultimo && (await abrir(ultimo))) return 'editor';
      } catch (e) {
        poner({ guardado: 'error' });
        alFallar(e);
      }
      nuevo();
      const { disenos, ilegibles, sinBajar, guardado } = leer();
      return guardado === 'error' ? 'editor' : disenos.length || ilegibles || sinBajar ? 'disenos' : 'bienvenida';
    },

    /** Se cerró el editor: la próxima vez la app abre en la lista. */
    async cerrar(): Promise<void> {
      await auto.vaciar();
      await almacen.guardarUltimo(null).catch(() => undefined);
    },

    async duplicar(id: string): Promise<Diseno | null> {
      await auto.vaciar();
      const d = alDia(id);
      if (!d) return null;
      // «Copia» va al principio: en la lista, un nombre largo se corta por el final.
      const base = d.nombre.replace(/^Copia( \d+)? de /, '');
      const copia = duplicarDiseno(d, nombreLibre(nombres(), (n) => `Copia${n > 1 ? ` ${n}` : ''} de ${base}`));
      await guardar(copia);
      copiarAvance(id, copia.id);
      enLista(copia);
      const m = leer().miniaturas[id];
      if (m && alCorriente(m, d)) await ponerMiniatura(copia, m.imagen);
      return copia;
    },

    async renombrar(id: string, nombre: string): Promise<void> {
      if (abierto()?.id === id) useDiseno.getState().renombrar(nombre);
      else {
        const d = buscar(id), limpio = nombre.trim();
        if (d && limpio && limpio !== d.nombre) auto.cambio({ ...d, nombre: limpio, editado: new Date().toISOString() });
      }
      return auto.vaciar();
    },

    async eliminar(id: string): Promise<void> {
      await auto.olvidar(id);
      escrituras++;
      await almacen.eliminarDiseno(id);
      const { [id]: _, ...miniaturas } = leer().miniaturas;
      poner({ disenos: leer().disenos.filter((d) => d.id !== id), miniaturas });
      limpiarAvance((x) => x !== id);
      if (abierto()?.id !== id) return;
      await almacen.guardarUltimo(null);
      nuevo();
    },

    /** Respaldo de un diseño, o de todos los guardados, se puedan abrir aquí o no. Null si no hay nada que respaldar. `fuera`: los que ni siquiera se entienden, y no van. */
    async exportar(id?: string): Promise<{ nombre: string; texto: string; fuera: number } | null> {
      await auto.vaciar();
      const d = id ? alDia(id) : null, lista = d ? [d] : id ? [] : [...leer().disenos, ...sinProducto];
      if (!lista.length) return null;
      const fuera = id ? 0 : leer().ilegibles + leer().sinBajar - sinProducto.length;
      return {
        fuera,
        nombre: d?.nombre ?? `cruzada ${new Date().toISOString().slice(0, 10)}`,
        texto: await crearRespaldo(lista, (a) => almacen.leerArchivo(a), useAvance.getState().de),
      };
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
        const molde = moldeDe(d);
        if (!molde) {
          errores.push(faltan.includes(d.moldeId) ? `«${d.nombre}» no se agregó: no se pudo bajar su modelo. Revisa tu conexión y vuelve a abrir la app.` : `«${d.nombre}» es de un producto que esta app no tiene.`);
          continue;
        }
        // La misma versión puede estar con otro id: entró de este mismo respaldo cuando el original ya había cambiado.
        if (leer().disenos.some((x) => x.editado === d.editado && x.creado === d.creado)) {
          repetidos++;
          continue;
        }
        const elementos = d.elementos.map((e) => (e.tipo === 'imagen' ? { ...e, archivoId: ids.get(e.archivoId) ?? e.archivoId } : e));
        const nombre = nombreLibre(nombres(), (i) => (i > 1 ? `(${i}) ${d.nombre}` : d.nombre)); // al principio, como «Copia»
        const n = completarConMolde({ ...d, id: buscar(d.id) ? nuevoId() : d.id, nombre, elementos }, molde, catalogo);
        await guardar(n);
        enLista(n);
        nuevos.push(n);
        const avance = r.avances[d.id];
        // Si ya se había visto completo, sigue visto, aunque aquí el molde le haya agregado algo.
        if (avance) ponerAvance(n.id, { ...avance, de: avance.de === huella(d) ? huella(n) : avance.de, mandado: avance.mandado === loQueSeManda(d) ? loQueSeManda(n) : avance.mandado } satisfies Avance);
      }
      return { nuevos, repetidos, errores };
    },

    /** Saca las miniaturas que falten o que ya no correspondan. Si ahora no se puede, se queda para la próxima. */
    retratos(): Promise<void> {
      return (retratando ??= (async () => {
        for (;;) {
          const d = sinFoto().find(aLaMano), imagen = d && (await retratar(d).catch(() => null));
          if (!d) return;
          if (!imagen) { // la próxima puede que sí
            if (aLaMano(d)) fallidas.set(clave(d), (fallidas.get(clave(d)) ?? 0) + 1); // si no, es que abrieron otro producto
            return;
          }
          // Pudieron eliminarlo mientras se le tomaba la foto. Sin espacio, la foto se queda sólo en memoria.
          if (buscar(d.id)) await ponerMiniatura(d, imagen).catch(() => undefined);
        }
      })().catch(() => undefined).finally(() => { retratando = null; }));
    },

    /** Otro producto, que no es el que está cargado, al que le faltan fotos. */
    porRetratar: (): string | null => sinFoto().find((d) => !aLaMano(d))?.moldeId ?? null,

    liberar() {
      dejarDeOir();
      dejarDeVer();
      dejarDeAtender();
    },
  };

  async function ponerMiniatura(d: Diseno, imagen: string) {
    const m = { editado: d.editado, imagen, aspecto: ASPECTO };
    poner({ miniaturas: { ...leer().miniaturas, [d.id]: m } });
    await almacen.guardarMiniatura(d.id, m);
  }
}
