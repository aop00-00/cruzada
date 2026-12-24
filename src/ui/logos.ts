import type { Modelo3D, Vec3, Vista3D } from '../engine3d/tipos';

/** Zona que da color a un logo; null si todos sus colores son fijos. */
export function zonaDeLogo(modelo: Pick<Modelo3D, 'logos'>, logoId: string): string | null {
  return modelo.logos[logoId]?.capas.find((c) => c.zona)?.zona ?? null;
}

/**
 * 1 si un giro positivo se ve horario en pantalla, -1 si se ve al revés.
 * El guante izquierdo es un espejo. En la vista de par, el izquierdo enseña el dorso.
 */
export function sentidoDeGiro(guante: Vista3D['guante'] | undefined, eje: Vec3): 1 | -1 {
  return guante === 'izquierdo' || (guante === 'par' && eje[2] < 0) ? -1 : 1;
}

/** «Espada «Hecho en México»» no cabe en el panel del celular: se queda en «Espada». */
export const nombreCorto = (nombre: string) => nombre.split(' «')[0]!;
