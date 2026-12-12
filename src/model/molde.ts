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
});
export type Acabado = z.infer<typeof AcabadoSchema>;

export const AreaLogoSchema = z.object({
  id: z.string().min(1),
  nombre: z.string().min(1),
  vista: VistaIdSchema,
});
export type AreaLogo = z.infer<typeof AreaLogoSchema>;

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
