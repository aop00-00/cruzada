import type { EstiloZona, EstilosZonas } from '../engine/types';
import type { Catalogo } from './catalogo';
import { hexDeColor } from './catalogo';
import type { Diseno } from './diseno';
import type { Molde } from './molde';

const BLANCO = '#FFFFFF';

/** Traduce el diseño (ids de catálogo) a lo que el motor necesita (hex y parámetros). */
export function resolverEstilos(diseno: Diseno, molde: Molde, catalogo: Catalogo): EstilosZonas {
  const acabados = new Map(molde.acabados.map((a) => [a.id, a]));
  const estilos: EstilosZonas = {};
  for (const zona of molde.zonas) {
    const dz = diseno.zonas[zona.id];
    const acabado = acabados.get(dz?.acabadoId ?? '') ?? acabados.get(zona.acabadosPermitidos[0]!) ?? molde.acabados[0]!;
    const estilo: EstiloZona = {
      color: (dz && hexDeColor(catalogo, dz.colorId)) ?? hexDeColor(catalogo, zona.colorPorDefecto) ?? BLANCO,
      acabado,
    };
    estilos[zona.id] = estilo;
  }
  return estilos;
}
