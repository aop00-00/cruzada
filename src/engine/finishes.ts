import type { ParametrosAcabado } from './types';

/**
 * Cómo se simula cada acabado (los valores viven en molde.json):
 *  - brillo:          opacidad de highlights.png en modo screen.
 *  - contrasteSombra: pasada extra de shading en multiply (charol).
 *  - tinteBrillo:     parte del brillo que se tiñe con el color de la zona (metálico).
 *  - gradiente:       degradado sutil en overlay (metálico).
 */
export const SIN_ACABADO: ParametrosAcabado = { brillo: 0, contrasteSombra: 0, tinteBrillo: 0, gradiente: 0 };

export function opacidadesBrillo(a: ParametrosAcabado): { blanco: number; tenido: number } {
  const t = Math.min(1, Math.max(0, a.tinteBrillo));
  return { blanco: a.brillo * (1 - t), tenido: a.brillo * t };
}
