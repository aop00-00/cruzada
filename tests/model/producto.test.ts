import { describe, expect, it } from 'vitest';
import { IndiceSchema, MoldeSchema, conRutas } from '../../src/model/molde';
import { esPar, palabras } from '../../src/model/producto';
import { careta, crudoDeCareta, leer, molde } from '../helpers/datos';

const quejas = (cambia: (m: any) => void) => { // eslint-disable-line @typescript-eslint/no-explicit-any
  const m = structuredClone(crudoDeCareta);
  cambia(m);
  const r = MoldeSchema.safeParse(m);
  return r.success ? '' : r.error.issues.map((i) => i.message).join(' ');
};

describe('cómo se nombra cada producto', () => {
  it('con su artículo, su contracción y su concordancia', () => {
    const g = palabras({ nombre: 'guante', genero: 'm' }), c = palabras({ nombre: 'careta', genero: 'f' });
    expect([g.el, g.El, g.del, g.al, g.un, g.tu, g.Nombre, g.lo, g.o]).toEqual(['el guante', 'El guante', 'del guante', 'al guante', 'un guante', 'tu guante', 'Guante', 'lo', 'o']);
    expect([c.el, c.El, c.del, c.al, c.un, c.tu, c.Nombre, c.lo, c.o]).toEqual(['la careta', 'La careta', 'de la careta', 'a la careta', 'una careta', 'tu careta', 'Careta', 'la', 'a']);
  });
  it('un molde sin producto es un guante, y es un par', () => {
    expect(molde.producto).toEqual({ nombre: 'guante', genero: 'm' });
    expect([esPar(molde), esPar(careta)]).toEqual([true, false]);
  });
});

describe('molde de una sola pieza', () => {
  it('se acepta sin vistas planas, con lados, encuadre, tela y herraje', () => {
    expect(careta.vistas).toEqual([]);
    expect(careta.modelo3d!.piezas['correa']).toMatchObject({ tipo: 'tela', escalaTextura: 2 });
    expect(careta.modelo3d!.encuadre!.alto).toBe(13.8);
  });
  it('rechaza lo que se vería mal o no se podría enseñar', () => {
    expect(quejas((m) => { m.modelo3d.vistas[0].guante = 'derecho'; })).toMatch(/par o una sola pieza/);
    expect(quejas((m) => { delete m.modelo3d.ventanaLados; })).toMatch(/van juntas/);
    expect(quejas((m) => { m.modelo3d.ficha.vistas = ['dorso']; })).toMatch(/dorso/);
    expect(quejas((m) => { m.zonas[0].vistas = ['palma']; })).toMatch(/palma/);
    expect(quejas((m) => { m.zonas[1].vistas = []; })).not.toBe('');
    expect(quejas((m) => { m.producto.genero = 'n'; })).not.toBe('');
    const { modelo3d: _, ...sin3D } = crudoDeCareta;
    expect(MoldeSchema.safeParse(sin3D).success).toBe(false);
  });
  it('cambia todas las rutas de archivos, y ninguna otra cosa', () => {
    const vistas = new Set<string>(), m = conRutas(careta.modelo3d!, (r) => { vistas.add(r); return r; });
    expect(m).toEqual(careta.modelo3d);
    const rutas = JSON.stringify(crudoDeCareta.modelo3d).match(/"[^"]+\.(webp|glb)"/g)!.map((r) => r.slice(1, -1));
    expect([...vistas].sort()).toEqual([...new Set(rutas)].sort());
  });
});

it('el índice de productos no repite y empieza por el guante', () => {
  const { moldes } = IndiceSchema.parse(leer('moldes/index.json')), ids = moldes.map((m) => m.id);
  expect(new Set(ids).size).toBe(ids.length);
  expect(ids[0]).toBe('agujeta');
});
