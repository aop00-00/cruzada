import { beforeAll, describe, expect, it } from 'vitest';
import { zonaEnPunto } from '../../src/engine/hitTest';
import { crearRenderizador, cargarMolde } from '../../src/engine/loadMolde';
import type { RenderizadorVista } from '../../src/engine/compose';
import { construirMapaZonas } from '../../src/engine/zoneMasks';
import { fetchLocal, plataformaNode } from '../helpers/plataformaNode';

describe('zonaEnPunto', () => {
  const d = new Uint8ClampedArray(5 * 1 * 4);
  d.set([255, 0, 0, 255], 0); // x=0 zona a; resto vacío
  const m = construirMapaZonas(d, 5, 1, [{ id: 'a', colorId: '#FF0000' }]);

  it('lee la zona directamente', () => expect(zonaEnPunto(m, 0, 0)).toBe('a'));
  it('devuelve null fuera de zona sin radio', () => expect(zonaEnPunto(m, 3, 0)).toBeNull());
  it('busca la zona más cercana dentro del radio', () => {
    expect(zonaEnPunto(m, 2, 0, 2)).toBe('a');
    expect(zonaEnPunto(m, 4, 0, 2)).toBeNull();
  });
  it('un hueco grande es de la zona que lo rodea, y lo de afuera no', () => {
    const g = new Uint8ClampedArray(20 * 20 * 4), pinta = (x0: number, x1: number, y0: number, y1: number, a: number) => { for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) g.set([a ? 255 : 0, 0, 0, a], (y * 20 + x) * 4); };
    pinta(2, 18, 2, 18, 255);
    pinta(5, 15, 5, 15, 0);
    const con = construirMapaZonas(g, 20, 20, [{ id: 'a', colorId: '#FF0000' }]);
    expect([zonaEnPunto(con, 10, 10, 1), zonaEnPunto(con, 0, 10, 1), zonaEnPunto(con, 10, 10)]).toEqual(['a', null, null]);
  });
  it('no falla fuera de la imagen', () => expect(zonaEnPunto(m, -10, 50, 3)).toBeNull());
});

/**
 * Hit test sobre el molde real (provisional). Los puntos están en coordenadas
 * de referencia/mapa-zonas.webp (donde están las etiquetas numeradas) y se
 * convierten a la vista previa.
 */
describe('hit test en el molde de agujeta', () => {
  const MAPA_ALTO = 970, PANEL_Y = 178;
  const RECORTE_X = { dorso: 34, palma: 542 } as const;
  let r: Record<'dorso' | 'palma', RenderizadorVista>;

  beforeAll(async () => {
    const molde = await cargarMolde('/moldes/agujeta', fetchLocal);
    r = {
      dorso: await crearRenderizador(plataformaNode, molde, '/moldes/agujeta', 'dorso'),
      palma: await crearRenderizador(plataformaNode, molde, '/moldes/agujeta', 'palma'),
    };
  });

  const casos: [vista: 'dorso' | 'palma', x: number, y: number, zona: string][] = [
    ['dorso', 281, 278, 'dorso'],
    ['dorso', 279, 826, 'muneca'],
    ['dorso', 502, 498, 'pulgar-exterior'],
    ['dorso', 281, 590, 'cruz-logo-dorso'],
    ['dorso', 279, 1075, 'ribete'],
    ['palma', 722, 277, 'dorso'],
    ['palma', 721, 572, 'ribete'],
    ['palma', 948, 488, 'pulgar-exterior'],
    ['palma', 868, 567, 'pulgar-interior'],
    ['palma', 885, 728, 'ribete-pulgar'],
    ['palma', 614, 717, 'palma-izquierda'],
    ['palma', 804, 689, 'palma-derecha'],
    ['palma', 687, 630, 'agujetas'],
    ['palma', 836, 760, 'espada'],
  ];
  for (const [vista, mx, my, zona] of casos) {
    it(`${vista} (${mx}, ${my}) → ${zona}`, () => {
      const rv = r[vista];
      const s = rv.alto / MAPA_ALTO;
      expect(rv.zonaEn((mx - RECORTE_X[vista]) * s, (my - PANEL_Y) * s)).toBe(zona);
    });
  }

  it('fuera del guante no hay zona', () => {
    expect(r.dorso.zonaEn(2, 2)).toBeNull();
  });

  it('cada vista tiene las zonas que declara el molde', () => {
    expect(r.dorso.zonasPresentes.sort()).toEqual(['cruz-logo-dorso', 'dorso', 'muneca', 'pulgar-exterior', 'ribete'].sort());
    expect(r.palma.zonasPresentes).toHaveLength(10);
  });
});
