import { z } from 'zod';
import { PESO_MAXIMO, tipoDeImagen } from '../arte/tipos';
import { migrarDiseno, type Diseno } from '../model/diseno';
import type { Avance } from '../model/ruta';
import type { Archivo } from './almacen';

export const EXTENSION = '.cruzada.json';

const AvanceSchema = z.object({ zonas: z.array(z.string()), vistas: z.array(z.string()), de: z.string(), asiVan: z.boolean(), sinLogo: z.boolean(), mandado: z.string().default('') });
const RespaldoSchema = z.object({
  formato: z.literal('cruzada'),
  version: z.number().int(),
  exportado: z.string(),
  disenos: z.array(z.unknown()).min(1),
  archivos: z.record(z.string(), z.object({ tipo: z.string(), nombre: z.string(), datos: z.string() })).default({}),
  /** En qué va cada diseño. Los respaldos anteriores no lo traen, y si viene mal no vale la pena rechazar el diseño por eso. */
  avances: z.record(z.string(), AvanceSchema).catch({}).default({}),
});
const VERSION = 1;

/** Diseños con los archivos originales de sus logos, en un solo JSON. */
export async function crearRespaldo(disenos: Diseno[], leerArchivo: (id: string) => Promise<Archivo | null>, avanceDe: Record<string, Avance> = {}, ahora = new Date()): Promise<string> {
  const archivos: z.input<typeof RespaldoSchema>['archivos'] = {};
  for (const id of archivosDe(disenos)) {
    const a = await leerArchivo(id);
    if (a) archivos[id] = { tipo: a.tipo, nombre: a.nombre, datos: aBase64(a.datos) };
  }
  const avances = Object.fromEntries(disenos.flatMap(({ id }) => (avanceDe[id] ? [[id, avanceDe[id]]] : [])));
  return JSON.stringify({ formato: 'cruzada', version: VERSION, exportado: ahora.toISOString(), disenos, archivos, avances } satisfies z.input<typeof RespaldoSchema>);
}

/** Archivos que usan estos diseños. */
export function archivosDe(disenos: Iterable<Diseno>): Set<string> {
  const ids = new Set<string>();
  for (const d of disenos) for (const e of d.elementos) if (e.tipo === 'imagen') ids.add(e.archivoId);
  return ids;
}

export type Respaldo =
  | { ok: true; disenos: Diseno[]; archivos: Map<string, Omit<Archivo, 'creado'>>; avances: Record<string, Avance>; errores: string[] }
  | { ok: false; error: string };

/** Lee un respaldo. Lo que venga mal se deja fuera y se dice por qué; lo demás se aprovecha. */
export function leerRespaldo(texto: string): Respaldo {
  let datos: unknown;
  try {
    datos = JSON.parse(texto.replace(/^\uFEFF/, ''));
  } catch {
    return { ok: false, error: 'Ese archivo no es un respaldo de Cruzada, o llegó incompleto.' };
  }
  const r = RespaldoSchema.safeParse(datos);
  if (!r.success) return { ok: false, error: 'Ese archivo no es un respaldo de Cruzada.' };
  if (r.data.version > VERSION) return { ok: false, error: 'El respaldo es de una versión más nueva de la app. Actualiza la app y vuelve a intentarlo.' };

  const disenos: Diseno[] = [], errores: string[] = [];
  for (const d of r.data.disenos) {
    const m = migrarDiseno(d);
    if (m.ok) disenos.push(m.diseno);
    else errores.push(m.error);
  }
  if (!disenos.length) return { ok: false, error: errores[0]! };
  const archivos = new Map<string, Omit<Archivo, 'creado'>>();
  for (const [id, a] of Object.entries(r.data.archivos)) {
    const bytes = deBase64(a.datos), tipo = bytes && bytes.length <= PESO_MAXIMO ? tipoDeImagen(bytes) : null;
    if (tipo) archivos.set(id, { tipo, nombre: a.nombre, datos: bytes!.buffer });
    else errores.push(`La imagen «${a.nombre}» está dañada.`);
  }
  return { ok: true, disenos, archivos, avances: r.data.avances, errores };
}

/** «Rojo campeón» → «rojo-campeon.cruzada.json» */
export const nombreDeArchivo = (nombre: string) => enLimpio(nombre) + EXTENSION;

/** «Rojo campeón» → «rojo-campeon»: sirve de nombre de archivo en cualquier equipo. */
export function enLimpio(nombre: string): string {
  const limpio = nombre.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60);
  return limpio || 'diseno';
}

function aBase64(datos: ArrayBuffer): string {
  const b = new Uint8Array(datos);
  let s = '';
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000));
  return btoa(s);
}

function deBase64(t: string): Uint8Array<ArrayBuffer> | null {
  try {
    const s = atob(t), b = new Uint8Array(s.length);
    for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i);
    return b;
  } catch {
    return null;
  }
}
