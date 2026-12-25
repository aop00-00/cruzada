import { z } from 'zod';

export const VISTA_IDS = ['dorso', 'palma', 'tres-cuartos'] as const;
export const VistaIdSchema = z.enum(VISTA_IDS);
export type VistaId = z.infer<typeof VistaIdSchema>;

const hex = z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Debe ser un color hex como #FF0000');
const dimensiones = z.object({ ancho: z.number().int().positive(), alto: z.number().int().positive() });

export const VistaSchema = z.object({
  id: VistaIdSchema,
  nombre: z.string().min(1),
  /** Tamaño de los PNG de {vista}/ (exportación). */
  completa: dimensiones,
  /** Tamaño de los PNG de {vista}/1024/ (pantalla). */
  preview: dimensiones,
});
export type Vista = z.infer<typeof VistaSchema>;

export const ZonaSchema = z.object({
  id: z.string().min(1),
  numero: z.number().int().positive(),
  nombre: z.string().min(1),
  /** Color plano que identifica la zona en zones.png. */
  colorId: hex,
  vistas: z.array(VistaIdSchema).min(1),
  acabadosPermitidos: z.array(z.string().min(1)).min(1),
  colorPorDefecto: z.string().min(1),
  materialPorDefecto: z.string().min(1).optional(),
  acabadoPorDefecto: z.string().min(1).optional(),
});
export type Zona = z.infer<typeof ZonaSchema>;

const SuperficieSchema = z.object({
  rugosidad: z.number().min(0).max(1),
  metal: z.number().min(0).max(1),
  barniz: z.number().min(0).max(1),
  rugosidadBarniz: z.number().min(0).max(1),
  lustre: z.number().min(0).max(1),
  relieve: z.number().min(0).max(2),
});

/** Parámetros de simulación de un acabado (ver engine/finishes.ts). */
export const AcabadoSchema = z.object({
  id: z.string().min(1),
  nombre: z.string().min(1),
  /** Opacidad de highlights.png en modo screen (0-1). */
  brillo: z.number().min(0).max(1),
  /** Pasada extra de shading en multiply para más contraste (0-1). */
  contrasteSombra: z.number().min(0).max(1).default(0),
  /** Cuánto del brillo se tiñe con el color de la zona (0-1). */
  tinteBrillo: z.number().min(0).max(1).default(0),
  /** Intensidad de un degradado sutil sobre la zona (0-1). */
  gradiente: z.number().min(0).max(1).default(0),
  /** Propiedades físicas para el modelo 3D. */
  superficie: SuperficieSchema.optional(),
});
export type Acabado = z.infer<typeof AcabadoSchema>;

export const AreaLogoSchema = z.object({
  id: z.string().min(1),
  nombre: z.string().min(1),
  vista: VistaIdSchema,
});
export type AreaLogo = z.infer<typeof AreaLogoSchema>;

const ruta = z.string().min(1);
const grados = z.number().min(-360).max(360);
const vec3 = z.tuple([z.number(), z.number(), z.number()]);

/** Aplicación de un logo: impreso, bordado, hule… */
export const AplicacionSchema = z.object({
  id: z.string().min(1),
  nombre: z.string().min(1),
  detalle: z.string().min(1),
  tecnica: z.enum(['plano', 'bordado', 'hule', 'grabado']),
  /** Material del catálogo que limita sus colores (el hilo). Sin este dato, van todos. */
  materialId: z.string().min(1).optional(),
  /** De qué es su color: hilo, tinta… Sin este dato, sólo «color». */
  insumo: z.string().min(1).optional(),
  superficie: SuperficieSchema,
});
export type Aplicacion = z.infer<typeof AplicacionSchema>;

export const LogoSchema = z.object({
  nombre: z.string().min(1),
  /** El visor mezcla hasta dos imágenes por logo. */
  capas: z.array(z.object({ textura: ruta, zona: z.string().min(1).optional() })).min(1).max(2),
  relieve: ruta,
  puntadas: ruta,
  centro: vec3,
  eje: vec3,
  medida: z.tuple([z.number().positive(), z.number().positive()]),
  aplicacion: z.string().min(1),
  malla: z.string().min(1).optional(),
  escala: z.tuple([z.number().positive(), z.number().positive()]),
});

/** Reglas para los logos y textos que agrega quien diseña. */
export const PropiosSchema = z.object({
  /** Aplicación con la que llegan. */
  aplicacion: z.string().min(1),
  /** Raíz del área y largo máximo de un logo recién puesto, en unidades del modelo. */
  tamano: z.number().positive(),
  largo: z.number().positive(),
  escala: z.tuple([z.number().positive(), z.number().positive()]),
  /** Cuántos se pueden poner en un diseño. */
  maximo: z.number().int().positive(),
});
export type Propios = z.infer<typeof PropiosSchema>;

export const Modelo3DSchema = z.object({
  glb: ruta,
  ventana: z.tuple([z.number(), z.number(), z.number(), z.number()]),
  pielFrente: ruta,
  pielAtras: ruta,
  grano: ruta,
  trenza: ruta,
  /** Nombre de la malla en el GLB → zona y tipo de material. */
  piezas: z.record(
    z.string(),
    z.object({
      zona: z.string().min(1).optional(),
      tipo: z.enum(['piel', 'vivo', 'satin', 'agujeta', 'hule', 'hilo', 'orificio']),
      color: hex.optional(),
      textura: ruta.optional(),
    }),
  ),
  /** Logos que se pueden mover por la piel. */
  logos: z.record(z.string(), LogoSchema).default({}),
  aplicaciones: z.array(AplicacionSchema).default([]),
  /** Si falta, no se pueden agregar logos ni textos. */
  propios: PropiosSchema.optional(),
  vistas: z.array(z.object({ id: z.string().min(1), nombre: z.string().min(1), guante: z.enum(['izquierdo', 'derecho', 'par']), giro: grados, inclinacion: grados })).min(1),
  /** La hoja para el proveedor: qué vistas lleva siempre y el logo de su encabezado. */
  ficha: z.object({ vistas: z.array(z.string().min(1)).min(1), marca: ruta.optional() }).optional(),
});

export const MoldeSchema = z
  .object({
    id: z.string().min(1),
    nombre: z.string().min(1),
    provisional: z.boolean().default(false),
    notaProvisional: z.string().optional(),
    vistas: z.array(VistaSchema).min(1),
    zonas: z.array(ZonaSchema).min(1),
    acabados: z.array(AcabadoSchema).min(1),
    areasLogo: z.array(AreaLogoSchema).default([]),
    /** Modelo 3D. Si falta, la app usa las capas 2D. */
    modelo3d: Modelo3DSchema.optional(),
  })
  .superRefine((m, ctx) => {
    const unicos = (lista: string[], campo: string) => {
      const vistos = new Set<string>();
      for (const v of lista) {
        if (vistos.has(v)) ctx.addIssue({ code: 'custom', message: `${campo} repetido: ${v}` });
        vistos.add(v);
      }
    };
    unicos(m.zonas.map((z) => z.id), 'id de zona');
    unicos(m.zonas.map((z) => z.colorId.toUpperCase()), 'colorId de zona');
    unicos(m.vistas.map((v) => v.id), 'vista');
    if (m.modelo3d) {
      const zonas = new Set(m.zonas.map((z) => z.id));
      const conPieza = new Set<string>();
      for (const [nombre, p] of Object.entries(m.modelo3d.piezas)) {
        if (!p.zona) continue;
        if (!zonas.has(p.zona)) ctx.addIssue({ code: 'custom', message: `La pieza 3D ${nombre} apunta a una zona que no existe: ${p.zona}` });
        conPieza.add(p.zona);
      }
      unicos(m.modelo3d.aplicaciones.map((a) => a.id), 'aplicación');
      const aplicaciones = new Set(m.modelo3d.aplicaciones.map((a) => a.id));
      for (const [id, l] of Object.entries(m.modelo3d.logos)) {
        for (const { zona } of l.capas) {
          if (!zona) continue;
          if (!zonas.has(zona)) ctx.addIssue({ code: 'custom', message: `El logo ${id} apunta a una zona que no existe: ${zona}` });
          conPieza.add(zona);
        }
        if (!aplicaciones.has(l.aplicacion)) ctx.addIssue({ code: 'custom', message: `El logo ${id} usa una aplicación que no existe: ${l.aplicacion}` });
        if (l.malla && !(l.malla in m.modelo3d.piezas)) ctx.addIssue({ code: 'custom', message: `El logo ${id} usa una pieza que no existe: ${l.malla}` });
        if (l.escala[0] > 1 || l.escala[1] < 1) ctx.addIssue({ code: 'custom', message: `La escala del logo ${id} debe incluir su tamaño original (1)` });
      }
      for (const v of m.modelo3d.ficha?.vistas ?? []) if (!m.modelo3d.vistas.some((x) => x.id === v)) ctx.addIssue({ code: 'custom', message: `La ficha usa una vista que no existe: ${v}` });
      const p = m.modelo3d.propios;
      if (p && !aplicaciones.has(p.aplicacion)) ctx.addIssue({ code: 'custom', message: `Los logos propios usan una aplicación que no existe: ${p.aplicacion}` });
      if (p && (p.escala[0] > 1 || p.escala[1] < 1)) ctx.addIssue({ code: 'custom', message: 'La escala de los logos propios debe incluir su tamaño original (1)' });
      for (const z of zonas) if (!conPieza.has(z)) ctx.addIssue({ code: 'custom', message: `La zona ${z} no tiene pieza ni logo en el modelo 3D` });
    }
    const acabados = new Set(m.acabados.map((a) => a.id));
    for (const z of m.zonas) {
      for (const a of z.acabadosPermitidos) {
        if (!acabados.has(a)) ctx.addIssue({ code: 'custom', message: `La zona ${z.id} usa un acabado que no existe: ${a}` });
      }
    }
  });
export type Molde = z.infer<typeof MoldeSchema>;

export function zonasDeVista(molde: Molde, vista: VistaId): Zona[] {
  return molde.zonas.filter((z) => z.vistas.includes(vista));
}
