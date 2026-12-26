import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Color, Texture } from 'three';
import { describe, expect, it } from 'vitest';
import { colorDePiel, constantesDeLados, type TexturasPiel } from '../../src/engine3d/materiales';
import { MoldeSchema } from '../../src/model/molde';
import { RAIZ } from '../helpers/plataformaNode';

const estudio = (id: string) => MoldeSchema.parse(JSON.parse(readFileSync(join(RAIZ, `public/moldes/${id}/molde.json`), 'utf8'))).modelo3d!.estudio;
const t = new Texture(), piel: TexturasPiel = { frente: t, atras: t, grano: t, trenza: t, ventana: [0, 1, 0, 1] };
const lados: TexturasPiel['lados'] = { derecha: t, izquierda: t, ventana: [0, 1, 0, 1] };

describe('el estudio de cada producto', () => {
  it('el guante no trae el suyo: su luz y su sombreador quedan como siempre', () => {
    expect(estudio('agujeta')).toBeUndefined();
    expect(constantesDeLados(piel)).toEqual({});
    for (const c of ['#141414', '#F4F4F1', '#C8102E']) expect(colorDePiel(new Color(), c, 0.92).equals(new Color(c)), c).toBe(true);
  });

  it.each(['careta', 'protector'])('%s: sus cajas miran al producto desde fuera y sus valores llegan al sombreador', (id) => {
    const e = estudio(id)!;
    expect(new Set(e.cajas.map((c) => c.nombre)).size).toBe(e.cajas.length);
    for (const { nombre, lugar } of e.cajas) {
      expect(Math.hypot(...lugar), nombre).toBeGreaterThan(20);
      expect(Math.hypot(...lugar), nombre).toBeLessThan(45); // el cuarto mide 50
    }
    expect(constantesDeLados({ ...piel, lados, estudio: e })).toEqual({ CON_LADOS: '', CLAROS_ESTUDIO: e.claros.toFixed(4), DIFUSA_ESTUDIO: e.difusa.toFixed(4), SOMBRA_ESTUDIO: e.sombra.toFixed(4) });
  });

  it('sólo el negro metálico se aclara', () => {
    const e = estudio('careta')!, de = (c: string, metal: number) => colorDePiel(new Color(), c, metal, e);
    expect(de('#141414', 0.92).r).toBeGreaterThan(new Color('#141414').r + 0.04);
    expect(de('#141414', 0).equals(new Color('#141414'))).toBe(true);
    for (const c of ['#F4F4F1', '#C8102E']) expect(de(c, 0.92).equals(new Color(c)), c).toBe(true);
  });
});
