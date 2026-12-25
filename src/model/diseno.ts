import { z } from 'zod';
import type { Molde } from './molde';
import type { Catalogo } from './catalogo';
import { esPar } from './producto';

/**
 * 1: un guante. 2: cualquier otro producto. Son iguales por dentro, pero la app de cuando sólo había guantes toma por guante todo lo que diga 1 y lo
 * guardaría encima; el 2 no lo abre ni lo toca, y pide actualizar.
 */
export const ESQUEMA_ACTUAL = 2;

export const ZonaDisenoSchema = z.object({
  colorId: z.string().min(1),
  acabadoId: z.string().min(1),
  materialId: z.string().min(1),
});
export type ZonaDiseno = z.infer<typeof ZonaDisenoSchema>;

const vec3 = z.tuple([z.number(), z.number(), z.number()]);
/** Dónde va un logo de la marca y con qué aplicación. Coordenadas del guante derecho; el izquierdo es su espejo. */
export const LogoDisenoSchema = z.object({
  centro: vec3,
  eje: vec3,
  escala: z.number().positive(),
  /** Grados, en sentido horario visto de frente. */
  giro: z.number(),
  aplicacionId: z.string().min(1),
});
export type LogoDiseno = z.infer<typeof LogoDisenoSchema>;

/** Logo o texto de quien diseña. Se coloca igual que un logo de la marca. */
const elemento = LogoDisenoSchema.extend({
  id: z.string().min(1),
  /** Color del catálogo. Null = los colores de la imagen. */
  colorId: z.string().min(1).nullable(),
});
export const ElementoGraficoSchema = z.discriminatedUnion('tipo', [
  elemento.extend({
    tipo: z.literal('imagen'),
    nombre: z.string().min(1),
    /** Archivo original, guardado aparte. */
    archivoId: z.string().min(1),
    /** Qué se hace con el fondo liso de la imagen. Sin este dato se decide al abrirla. */
    fondo: z.enum(['dejar', 'orilla', 'todo']).optional(),
  }),
  elemento.extend({
    tipo: z.literal('texto'),
    texto: z.string().min(1).max(80),
    tipografiaId: z.string().min(1),
  }),
]);
export type ElementoGrafico = z.infer<typeof ElementoGraficoSchema>;
export type ElementoImagen = Extract<ElementoGrafico, { tipo: 'imagen' }>;
export type ElementoTexto = Extract<ElementoGrafico, { tipo: 'texto' }>;

export const DisenoSchema = z.object({
  schemaVersion: z.union([z.literal(1), z.literal(2)]),
  id: z.string().min(1),
  nombre: z.string().min(1),
  moldeId: z.string().min(1),
  creado: z.string(),
  editado: z.string(),
  zonas: z.record(z.string(), ZonaDisenoSchema),
  /** Logos del molde. Un diseño anterior sin este dato usa los lugares originales. */
  logos: z.record(z.string(), LogoDisenoSchema).default({}),
  /** Logos y textos de quien diseña, del de abajo al de encima. */
  elementos: z.array(ElementoGraficoSchema).default([]),
  notas: z.string().optional(),
}).refine((d) => new Set([...Object.keys(d.logos), ...d.elementos.map((e) => e.id)]).size === Object.keys(d.logos).length + d.elementos.length, { path: ['elementos'], message: 'hay logos con el mismo id' });
export type Diseno = z.infer<typeof DisenoSchema>;

export function nuevoId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID();
  return `d-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

/** Lugar, tamaño y aplicación originales de un logo del molde. */
export function logoOriginal(molde: Molde, logoId: string): LogoDiseno | null {
  const l = molde.modelo3d?.logos[logoId];
  return l ? { centro: [...l.centro], eje: [...l.eje], escala: 1, giro: 0, aplicacionId: l.aplicacion } : null;
}

/** Lo que hace distinto el dibujo de un elemento. Moverlo, cambiarle el color o la aplicación no obliga a prepararlo otra vez. */
export function claveDeArte(e: Pick<ElementoImagen, 'tipo' | 'archivoId' | 'fondo'> | Pick<ElementoTexto, 'tipo' | 'texto' | 'tipografiaId'>): string {
  return e.tipo === 'imagen' ? `imagen|${e.archivoId}|${e.fondo ?? ''}` : `texto|${e.tipografiaId}|${e.texto}`;
}

/** Cómo se llama un elemento en la interfaz y en la ficha. */
export const nombreDeElemento = (e: ElementoGrafico) => (e.tipo === 'texto' ? e.texto : e.nombre);

/** Lugar, tamaño, giro y aplicación de un logo, sea de la marca o de quien diseña. */
export function logoDe(d: Diseno, id: string): LogoDiseno | null {
  return d.logos[id] ?? d.elementos.find((e) => e.id === id) ?? null;
}

/** El diseño con ese logo cambiado. Si no existe, lo devuelve igual. */
export function conLogo(d: Diseno, id: string, cambios: Partial<LogoDiseno>): Diseno {
  const l = d.logos[id];
  if (l) return { ...d, logos: { ...d.logos, [id]: { ...l, ...cambios } } };
  if (!d.elementos.some((e) => e.id === id)) return d;
  return { ...d, elementos: d.elementos.map((e) => (e.id === id ? { ...e, ...cambios } : e)) };
}

/** Mismo lugar, tamaño y giro. La aplicación no cuenta. */
export function mismaPose(a: LogoDiseno, b: LogoDiseno): boolean {
  return a.escala === b.escala && a.giro === b.giro && a.centro.every((v, i) => v === b.centro[i]) && a.eje.every((v, i) => v === b.eje[i]);
}

/** Copia independiente, con su propio id. */
export function duplicarDiseno(d: Diseno, nombre: string, ahora = new Date()): Diseno {
  const iso = ahora.toISOString();
  return { ...structuredClone(d), id: nuevoId(), nombre, creado: iso, editado: iso };
}

/** El primer nombre de la serie («Diseño 1», «Diseño 2»…) que no esté usado. */
export function nombreLibre(usados: Iterable<string>, serie: (n: number) => string): string {
  const igual = (t: string) => t.trim().toLocaleLowerCase('es'), ya = new Set([...usados].map(igual));
  let n = 1;
  while (ya.has(igual(serie(n)))) n++;
  return serie(n);
}

/** Diseño nuevo con los valores por defecto del molde. */
export function crearDiseno(molde: Molde, catalogo: Catalogo, nombre = 'Nuevo diseño', ahora = new Date()): Diseno {
  const materialPorDefecto = catalogo.materiales.materiales[0]?.id ?? 'piel';
  const zonas: Record<string, ZonaDiseno> = {};
  for (const z of molde.zonas) {
    zonas[z.id] = {
      colorId: z.colorPorDefecto,
      acabadoId: z.acabadoPorDefecto ?? z.acabadosPermitidos[0]!,
      materialId: z.materialPorDefecto ?? materialPorDefecto,
    };
  }
  const logos: Record<string, LogoDiseno> = {};
  for (const id of Object.keys(molde.modelo3d?.logos ?? {})) logos[id] = logoOriginal(molde, id)!;
  const iso = ahora.toISOString();
  return { schemaVersion: esPar(molde) ? 1 : 2, id: nuevoId(), nombre, moldeId: molde.id, creado: iso, editado: iso, zonas, logos, elementos: [] };
}

/**
 * Completa un diseño con las zonas y logos que el molde tenga y el diseño no
 * (por ejemplo, si se agrega la zona 13 al molde después).
 */
export function completarConMolde(diseno: Diseno, molde: Molde, catalogo: Catalogo): Diseno {
  const base = crearDiseno(molde, catalogo);
  const zonas = { ...base.zonas };
  for (const [id, z] of Object.entries(diseno.zonas)) if (id in zonas) zonas[id] = z;
  const logos = { ...base.logos };
  for (const [id, l] of Object.entries(diseno.logos)) if (id in logos) logos[id] = l;
  return { ...diseno, schemaVersion: base.schemaVersion, zonas, logos };
}

export type ResultadoImportacion = { ok: true; diseno: Diseno } | { ok: false; error: string };

/** Lleva cualquier versión anterior del esquema a la actual y valida. */
export function migrarDiseno(datos: unknown): ResultadoImportacion {
  if (typeof datos !== 'object' || datos === null) return { ok: false, error: 'El archivo no contiene un diseño.' };
  const version = (datos as { schemaVersion?: unknown }).schemaVersion;
  if (version === undefined) return { ok: false, error: 'Al diseño le falta la versión del esquema (schemaVersion).' };
  if (typeof version !== 'number' || version > ESQUEMA_ACTUAL) {
    return { ok: false, error: `El diseño es de una versión más nueva de la app (${String(version)}). Actualiza la app.` };
  }
  // Aquí irán las migraciones: if (version === 1) datos = migrar1a2(datos) ...
  const r = DisenoSchema.safeParse(datos);
  if (!r.success) {
    const p = r.error.issues[0];
    return { ok: false, error: `Diseño inválido${p ? `: ${p.path.join('.')} — ${p.message}` : ''}` };
  }
  return { ok: true, diseno: r.data };
}
