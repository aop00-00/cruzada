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

/** Letra con la que se pueden escribir textos. */
export const TipografiaSchema = z.object({
  id: z.string().min(1),
  nombre: z.string().min(1),
  /** Cómo se ve, en una palabra. */
  estilo: z.string().min(1),
  /** Archivo woff2, relativo a la carpeta del catálogo. */
  archivo: z.string().min(1),
});
export type Tipografia = z.infer<typeof TipografiaSchema>;

export const TipografiasSchema = z.object({ tipografias: z.array(TipografiaSchema).min(1) });
export type Tipografias = z.infer<typeof TipografiasSchema>;

export interface Catalogo {
  colores: Colores;
  materiales: Materiales;
  tipografias: Tipografias;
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

/** Luz de un color, de 0 (negro) a 1 (blanco). */
function luzDe(hex: string): number {
  const c = (i: number) => parseInt(hex.slice(i, i + 2), 16) / 255;
  return c(1) * 0.299 + c(3) * 0.587 + c(5) * 0.114;
}

/** Color del catálogo que más se distingue sobre `hex`: para que un texto nuevo nunca nazca invisible. */
export function colorQueContrasta(catalogo: Catalogo, hex: string): string {
  const base = luzDe(hex);
  return catalogo.colores.colores.reduce((a, b) => (Math.abs(luzDe(b.hex) - base) > Math.abs(luzDe(a.hex) - base) ? b : a)).id;
}
