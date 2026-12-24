import type { ElementoImagen, ElementoTexto } from '../../src/model/diseno';

const lugar = { centro: [0, 6, -2] as [number, number, number], eje: [0, 0, -1] as [number, number, number], escala: 1, giro: 0, aplicacionId: 'impreso' };

export const imagen = (id: string, cambios: Partial<ElementoImagen> = {}): ElementoImagen => ({ tipo: 'imagen', id, nombre: 'Escudo', archivoId: 'arch-1', fondo: 'orilla', colorId: null, ...lugar, ...cambios });
export const texto = (id: string, cambios: Partial<ElementoTexto> = {}): ElementoTexto => ({ tipo: 'texto', id, texto: 'IVÁN', tipografiaId: 'anton', colorId: 'negro', ...lugar, ...cambios });

/** PNG de un punto. */
export const PNG = Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='), (c) => c.charCodeAt(0)).buffer;
export const SVG = new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 2 1"><rect width="2" height="1"/></svg>').buffer as ArrayBuffer;
