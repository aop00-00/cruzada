import { createStore, entries, get, keys, type UseStore } from 'idb-keyval';
import { migrarDiseno, nuevoId, type Diseno } from '../model/diseno';

/** Archivo original de un logo. Se guarda como bytes: Safari ha llegado a perder los Blob guardados. */
export interface Archivo {
  tipo: string;
  nombre: string;
  datos: ArrayBuffer;
  creado: string;
}

/** Foto chica de un diseño, como estaba en su fecha `editado`. */
export interface Miniatura {
  editado: string;
  /** data: URL */
  imagen: string;
  /** Con qué versión del guante se tomó: si cambia su aspecto, se vuelve a tomar. */
  aspecto?: number;
}

/** Tiempo que se conserva un archivo que ya no usa ningún diseño: en otra ventana todavía se puede deshacer. */
const GRACIA = 24 * 60 * 60 * 1000;

/** Safari a veces pierde la conexión con la base sin avisar: se abre otra y se intenta una vez más. */
function tienda(nombre: string): UseStore {
  let s = createStore(nombre, 'datos');
  return async (modo, f) => {
    try {
      return await s(modo, f);
    } catch (e) {
      if (e instanceof Error && e.name === 'QuotaExceededError') throw e;
      s = createStore(nombre, 'datos');
      return s(modo, f);
    }
  };
}

/** Escribe y espera a que quede en el disco. */
const escribir = (t: UseStore, pedir: (s: IDBObjectStore) => IDBRequest) => t('readwrite', (s) => new Promise<void>((bien, mal) => {
  const r = pedir(s), x = s.transaction;
  x.oncomplete = () => bien();
  // El motivo lo trae la transacción. En Safari se entera después: por lo pronto sólo está en lo que se pidió.
  x.onerror = x.onabort = () => mal(x.error ?? r.error);
  // Sin esto sigue abierta un momento, y al cerrar la página el navegador tira las que estén abiertas.
  x.commit?.();
}));
const poner = (t: UseStore, clave: string, valor: unknown) => escribir(t, (s) => s.put(valor, clave));
const quitar = (t: UseStore, clave: string) => escribir(t, (s) => s.delete(clave));

/** Todo lo que se guarda en el equipo: diseños, sus miniaturas y los archivos originales de los logos. */
export class Almacen {
  private disenos: UseStore;
  private miniaturas: UseStore;
  private archivos: UseStore;
  private ajustes: UseStore;
  /** Por aquí se avisan las ventanas de la app que guardaron algo. */
  private canal: BroadcastChannel | null = null;

  constructor(private prefijo = 'cruzada') {
    this.disenos = tienda(`${prefijo}-disenos`);
    this.miniaturas = tienda(`${prefijo}-miniaturas`);
    this.archivos = tienda(`${prefijo}-archivos`);
    this.ajustes = tienda(`${prefijo}-ajustes`);
  }

  /** Otra ventana de la app guardó o eliminó un diseño. Devuelve cómo dejar de escuchar. */
  alCambiarAfuera(f: () => void): () => void {
    if (typeof BroadcastChannel === 'undefined') return () => undefined; // Safari de antes de 2022
    const canal = (this.canal = new BroadcastChannel(`${this.prefijo}-disenos`));
    canal.onmessage = f;
    return () => {
      canal.close();
      if (this.canal === canal) this.canal = null;
    };
  }

  /** Los que no se pueden leer no se borran: puede entenderlos una versión más nueva de la app. */
  async leerDisenos(): Promise<{ disenos: Diseno[]; ilegibles: number }> {
    const disenos: Diseno[] = [];
    let ilegibles = 0;
    for (const [, datos] of await entries<IDBValidKey, unknown>(this.disenos)) {
      const r = migrarDiseno(datos);
      if (r.ok) disenos.push(r.diseno);
      else ilegibles++;
    }
    return { disenos, ilegibles };
  }

  async guardarDiseno(d: Diseno): Promise<void> {
    await poner(this.disenos, d.id, d);
    this.canal?.postMessage(null);
  }

  async eliminarDiseno(id: string): Promise<void> {
    await quitar(this.disenos, id);
    this.canal?.postMessage(null);
    await quitar(this.miniaturas, id);
  }

  async leerMiniaturas(): Promise<Record<string, Miniatura>> {
    return Object.fromEntries(await entries<string, Miniatura>(this.miniaturas));
  }

  guardarMiniatura(id: string, m: Miniatura): Promise<void> { return poner(this.miniaturas, id, m); }

  async leerArchivo(id: string): Promise<Archivo | null> { return (await get<Archivo>(id, this.archivos)) ?? null; }

  /** Guarda un archivo y devuelve su id, que sale del contenido: subir dos veces el mismo no ocupa el doble. */
  async guardarArchivo(a: Omit<Archivo, 'creado'>, ahora = new Date()): Promise<string> {
    const id = await huella(a.datos);
    await poner(this.archivos, id, { ...a, creado: ahora.toISOString() } satisfies Archivo);
    return id;
  }

  /** Borra los archivos que ningún diseño usa desde hace un día. Desde cuándo está sin uso cada uno queda en los ajustes. */
  async limpiarArchivos(enUso: ReadonlySet<string>, ahora = Date.now()): Promise<void> {
    const antes = (await get<Record<string, number>>('sinUso', this.ajustes)) ?? {}, sinUso: Record<string, number> = {};
    for (const id of await keys<string>(this.archivos)) {
      if (enUso.has(id)) continue;
      let desde = antes[id] ?? ahora;
      if (ahora - desde >= GRACIA) desde = Math.max(desde, Date.parse((await this.leerArchivo(id))?.creado ?? '') || 0); // pudo volverse a subir
      if (ahora - desde < GRACIA) sinUso[id] = desde;
      else await quitar(this.archivos, id);
    }
    if (Object.keys({ ...antes, ...sinUso }).length) await poner(this.ajustes, 'sinUso', sinUso);
  }

  /** Diseño que estaba abierto; null si se cerró la app en la lista. */
  async leerUltimo(): Promise<string | null> { return (await get<string>('ultimo', this.ajustes)) ?? null; }
  guardarUltimo(id: string | null): Promise<void> { return id ? poner(this.ajustes, 'ultimo', id) : quitar(this.ajustes, 'ultimo'); }
}

async function huella(datos: ArrayBuffer): Promise<string> {
  if (!globalThis.crypto?.subtle) return nuevoId(); // sin https no hay SHA-256
  const h = new Uint8Array(await crypto.subtle.digest('SHA-256', datos));
  return [...h].map((b) => b.toString(16).padStart(2, '0')).join('');
}
