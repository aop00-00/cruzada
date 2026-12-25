import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ColoresSchema, MaterialesSchema, TipografiasSchema, type Catalogo } from '../../src/model/catalogo';
import { MoldeSchema } from '../../src/model/molde';
import { RAIZ } from './plataformaNode';

/** Lee un JSON de public/. */
export const leer = (ruta: string) => JSON.parse(readFileSync(join(RAIZ, 'public', ruta), 'utf8'));

export const molde = MoldeSchema.parse(leer('moldes/agujeta/molde.json'));
export const catalogo: Catalogo = {
  colores: ColoresSchema.parse(leer('catalogo/colores.json')),
  materiales: MaterialesSchema.parse(leer('catalogo/materiales.json')),
  tipografias: TipografiasSchema.parse(leer('catalogo/tipografias.json')),
};

/** Una careta de mentira, como manda el contrato de los productos de una sola pieza: sin vistas 2D, con lados y encuadre. */
export const crudoDeCareta = (() => {
  const guante = leer('moldes/agujeta/molde.json'), { logos: { ovalo: { malla: _, ...ovalo }, espada }, aplicaciones, propios } = guante.modelo3d;
  const zona = (id: string, numero: number, vistas: string[]) => ({ id, numero, nombre: id, colorId: `#0000${(16 + numero).toString(16)}`, vistas, acabadosPermitidos: guante.zonas[0].acabadosPermitidos, colorPorDefecto: guante.zonas[0].colorPorDefecto });
  return {
    id: 'careta', nombre: 'Careta de prueba', producto: { nombre: 'careta', genero: 'f' }, acabados: guante.acabados,
    zonas: [zona('frente', 1, ['frente']), zona('lado', 2, ['derecha']), zona('atras', 3, ['atras']), zona('espada', 4, ['atras'])],
    modelo3d: {
      glb: '3d/careta.glb', ventana: [-7, 7, 0, 14], pielFrente: '3d/f.webp', pielAtras: '3d/a.webp', pielDerecha: '3d/d.webp', pielIzquierda: '3d/i.webp', ventanaLados: [-6, 6, 0, 14],
      grano: '../agujeta/3d/grano.webp', trenza: '../agujeta/3d/trenza.webp', aplicaciones, propios,
      piezas: { a: { zona: 'frente', tipo: 'piel' }, b: { zona: 'lado', tipo: 'piel' }, c: { zona: 'atras', tipo: 'piel' }, correa: { tipo: 'tela', textura: '3d/tejido.webp', escalaTextura: 2 }, hebilla: { tipo: 'herraje' } },
      logos: { ovalo: { ...ovalo, centro: [0, 11, 5], eje: [0, 0, 1] }, espada: { ...espada, centro: [0, 6, -6], eje: [0, 0, -1] } },
      vistas: [{ id: 'frente', nombre: 'Frente', guante: 'unico', giro: 0, inclinacion: 0 }, { id: 'derecha', nombre: 'Lado', guante: 'unico', giro: 90, inclinacion: 0 }, { id: 'atras', nombre: 'Atrás', guante: 'unico', giro: 180, inclinacion: 0 }],
      encuadre: { centro: [0, 6.9], alto: 13.8, ancho: 13 }, ficha: { vistas: ['frente', 'derecha', 'atras'] },
    },
  };
})();
export const careta = MoldeSchema.parse(crudoDeCareta);
