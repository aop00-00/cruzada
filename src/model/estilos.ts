import type { EstilosZonas3D, Superficie } from '../engine3d/tipos';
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
    const acabado = (zona.acabadosPermitidos.includes(dz?.acabadoId ?? '') ? acabados.get(dz!.acabadoId) : undefined) ?? acabados.get(zona.acabadosPermitidos[0]!) ?? molde.acabados[0]!;
    const estilo: EstiloZona = {
      color: (dz && hexDeColor(catalogo, dz.colorId)) ?? hexDeColor(catalogo, zona.colorPorDefecto) ?? BLANCO,
      acabado,
    };
    estilos[zona.id] = estilo;
  }
  return estilos;
}

const SUPERFICIE_BASE: Superficie = { rugosidad: 0.55, metal: 0, barniz: 0, rugosidadBarniz: 0.4, lustre: 0, relieve: 1 };

/** Lo mismo, para el modelo 3D. */
export function resolverEstilos3D(diseno: Diseno, molde: Molde, catalogo: Catalogo): EstilosZonas3D {
  const e: EstilosZonas3D = {};
  for (const [id, z] of Object.entries(resolverEstilos(diseno, molde, catalogo))) {
    // resolverEstilos entrega el mismo objeto del molde: basta buscarlo por referencia.
    const acabado = molde.acabados.find((a) => a === z.acabado);
    e[id] = { color: z.color, superficie: acabado?.superficie ?? SUPERFICIE_BASE };
  }
  return e;
}
