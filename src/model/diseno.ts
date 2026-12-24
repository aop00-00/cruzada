import { z } from 'zod';
import type { Molde } from './molde';
import type { Catalogo } from './catalogo';

export const ESQUEMA_ACTUAL = 1 as const;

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

/** Imágenes y textos del cliente (se completa en H4). */
export const ElementoGraficoSchema = z.object({
  id: z.string().min(1),
  tipo: z.enum(['imagen', 'texto']),
  areaId: z.string().min(1),
  x: z.number(),
  y: z.number(),
  escala: z.number().positive(),
  rotacion: z.number(),
  tecnica: z.enum(['bordado', 'impreso']),
  colorId: z.string().optional(),
  texto: z.string().optional(),
  tipografia: z.string().optional(),
  blobId: z.string().optional(),
});
export type ElementoGrafico = z.infer<typeof ElementoGraficoSchema>;

export const DisenoSchema = z.object({
  schemaVersion: z.literal(ESQUEMA_ACTUAL),
  id: z.string().min(1),
  nombre: z.string().min(1),
  moldeId: z.string().min(1),
  creado: z.string(),
  editado: z.string(),
  zonas: z.record(z.string(), ZonaDisenoSchema),
  /** Logos del molde. Un diseño anterior sin este dato usa los lugares originales. */
  logos: z.record(z.string(), LogoDisenoSchema).default({}),
  elementos: z.array(ElementoGraficoSchema).default([]),
  notas: z.string().optional(),
});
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
  return { schemaVersion: ESQUEMA_ACTUAL, id: nuevoId(), nombre, moldeId: molde.id, creado: iso, editado: iso, zonas, logos, elementos: [] };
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
  return { ...diseno, zonas, logos };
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
