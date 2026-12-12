import { z } from 'zod';

export const ColorSchema = z.object({
  id: z.string().min(1),
  /** Nombre exacto que usa el proveedor. */
  nombre: z.string().min(1),
  hex: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  /** Materiales en los que existe este color. */
  materiales: z.array(z.string().min(1)).min(1),
});
export type ColorCatalogo = z.infer<typeof ColorSchema>;

export const ColoresSchema = z.object({
  provisional: z.boolean().default(false),
  nota: z.string().optional(),
  colores: z.array(ColorSchema).min(1),
});
export type Colores = z.infer<typeof ColoresSchema>;

export const MaterialSchema = z.object({
  id: z.string().min(1),
  nombre: z.string().min(1),
});
export type Material = z.infer<typeof MaterialSchema>;

export const MaterialesSchema = z.object({
  provisional: z.boolean().default(false),
  materiales: z.array(MaterialSchema).min(1),
});
export type Materiales = z.infer<typeof MaterialesSchema>;

export interface Catalogo {
  colores: Colores;
  materiales: Materiales;
}

/** Prefijo de los colores elegidos con el selector libre. */
export const PREFIJO_PERSONALIZADO = 'custom:';

export function esColorPersonalizado(colorId: string): boolean {
  return colorId.startsWith(PREFIJO_PERSONALIZADO);
}

export function colorPersonalizado(hex: string): string {
  return `${PREFIJO_PERSONALIZADO}${hex.toUpperCase()}`;
}

/** Hex de un colorId del catálogo o personalizado. */
export function hexDeColor(catalogo: Catalogo, colorId: string): string | null {
  if (esColorPersonalizado(colorId)) {
    const hex = colorId.slice(PREFIJO_PERSONALIZADO.length);
    return /^#[0-9a-fA-F]{6}$/.test(hex) ? hex : null;
  }
  return catalogo.colores.colores.find((c) => c.id === colorId)?.hex ?? null;
}

export function nombreDeColor(catalogo: Catalogo, colorId: string): string {
  if (esColorPersonalizado(colorId)) return `Color personalizado ${colorId.slice(PREFIJO_PERSONALIZADO.length)}`;
  return catalogo.colores.colores.find((c) => c.id === colorId)?.nombre ?? colorId;
}
