import { createStore, del, entries, get, keys, set, type UseStore } from 'idb-keyval';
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
}

/** Tiempo que se conserva un archivo que ya no usa ningún diseño: otra ventana puede estar por guardarlo. */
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

/** Todo lo que se guarda en el equipo: diseños, sus miniaturas y los archivos originales de los logos. */
export class Almacen {
  private disenos: UseStore;
  private miniaturas: UseStore;
  private archivos: UseStore;
  private ajustes: UseStore;

  constructor(prefijo = 'cruzada') {
    this.disenos = tienda(`${prefijo}-disenos`);
    this.miniaturas = tienda(`${prefijo}-miniaturas`);
    this.archivos = tienda(`${prefijo}-archivos`);
    this.ajustes = tienda(`${prefijo}-ajustes`);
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

  guardarDiseno(d: Diseno): Promise<void> { return set(d.id, d, this.disenos); }

  async eliminarDiseno(id: string): Promise<void> {
    await del(id, this.disenos);
    await del(id, this.miniaturas);
  }

  async leerMiniaturas(): Promise<Record<string, Miniatura>> {
    return Object.fromEntries(await entries<string, Miniatura>(this.miniaturas));
  }

  guardarMiniatura(id: string, m: Miniatura): Promise<void> { return set(id, m, this.miniaturas); }

  async leerArchivo(id: string): Promise<Archivo | null> { return (await get<Archivo>(id, this.archivos)) ?? null; }

  /** Guarda un archivo y devuelve su id, que sale del contenido: subir dos veces el mismo no ocupa el doble. */
  async guardarArchivo(a: Omit<Archivo, 'creado'>, ahora = new Date()): Promise<string> {
    const id = await huella(a.datos);
    await set(id, { ...a, creado: ahora.toISOString() } satisfies Archivo, this.archivos);
    return id;
  }

  /** Borra los archivos que ya no usa ningún diseño. */
  async limpiarArchivos(enUso: ReadonlySet<string>, ahora = Date.now()): Promise<void> {
    for (const id of await keys<string>(this.archivos)) {
      if (enUso.has(id)) continue;
      const a = await this.leerArchivo(id);
      if (a && !(ahora - Date.parse(a.creado) < GRACIA)) await del(id, this.archivos);
    }
  }

  /** Diseño que estaba abierto; null si se cerró la app en la lista. */
  async leerUltimo(): Promise<string | null> { return (await get<string>('ultimo', this.ajustes)) ?? null; }
  guardarUltimo(id: string | null): Promise<void> { return id ? set('ultimo', id, this.ajustes) : del('ultimo', this.ajustes); }
}

async function huella(datos: ArrayBuffer): Promise<string> {
  if (!globalThis.crypto?.subtle) return nuevoId(); // sin https no hay SHA-256
  const h = new Uint8Array(await crypto.subtle.digest('SHA-256', datos));
  return [...h].map((b) => b.toString(16).padStart(2, '0')).join('');
}
