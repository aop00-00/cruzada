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
