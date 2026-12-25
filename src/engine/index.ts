/**
 * Motor del configurador. API pública reutilizable (app y, después, el sitio web).
 * No depende de React ni del store.
 */
export type { Plataforma, Superficie, EstiloZona, EstilosZonas, ParametrosAcabado, Resolucion, Caja } from './types';
export { RenderizadorVista, type Contorno, type DibujarGraficos } from './compose';
export { cargarMolde, cargarProductos, crearRenderizador, rutaCapa, type ProductoCargado } from './loadMolde';
export { construirMapaZonas, mascarasSuaves, bordeDeZona, type MapaZonas } from './zoneMasks';
export { zonaEnPunto } from './hitTest';
export { plataformaNavegador } from './plataformaNavegador';
