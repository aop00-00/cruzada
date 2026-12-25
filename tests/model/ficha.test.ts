import { describe, expect, it } from 'vitest';
import { crearDiseno, type Diseno } from '../../src/model/diseno';
import { datosDeFicha } from '../../src/model/ficha';
import { MoldeSchema } from '../../src/model/molde';
import { careta, catalogo, leer, molde } from '../helpers/datos';
import { imagen, texto } from '../helpers/elementos';

const nuevo = (cambios: Partial<Diseno> = {}): Diseno => ({ ...crearDiseno(molde, catalogo, 'Rojo'), ...cambios });
const de = (d: Diseno) => datosDeFicha(d, molde, catalogo);
const pintar = (d: Diseno, zona: string, colorId: string): Diseno => ({ ...d, zonas: { ...d.zonas, [zona]: { ...d.zonas[zona]!, colorId } } });
const conTecnica = (tecnica: string) => molde.modelo3d!.aplicaciones.find((a) => a.tecnica === tecnica)!;

describe('lo que dice la ficha', () => {
  it('lleva todas las partes, en su orden y con su número', () => {
    const { zonas } = de(nuevo());
    expect(zonas.map((z) => [z.id, z.numero, z.nombre])).toEqual(molde.zonas.map((z) => [z.id, z.numero, z.nombre]));
    expect(zonas.every((z) => z.material && z.color.nombre && z.color.hex)).toBe(true);
  });

  it('el color va con el nombre del proveedor; el personalizado, con su código', () => {
    const c = catalogo.colores.colores.find((x) => x.nombre.includes('Ferrari'))!, { zonas } = de(pintar(pintar(nuevo(), 'dorso', c.id), 'muneca', 'custom:#12AB34'));
    expect(zonas.find((z) => z.id === 'dorso')!.color).toEqual({ nombre: c.nombre, hex: c.hex, personalizado: false });
    const libre = zonas.find((z) => z.id === 'muneca')!.color;
    expect([libre.nombre, libre.hex!.toUpperCase(), libre.personalizado]).toEqual(['Color personalizado', '#12AB34', true]);
  });

  it('sólo dice el acabado de lo que tiene de dónde escoger', () => {
    for (const z of de(nuevo()).zonas) expect(z.acabado === null, z.id).toBe(molde.zonas.find((x) => x.id === z.id)!.acabadosPermitidos.length < 2);
  });

  it('cada logo lleva cómo se busca, su técnica y de qué es su color', () => {
    const bordado = conTecnica('bordado'), { logos } = de(nuevo({ elementos: [imagen('a'), texto('b', { aplicacionId: bordado.id, colorId: 'negro' })] }));
    expect(logos.slice(0, 2).map((l) => [l.letra, l.nombre, l.propio, l.color.nombre])).toEqual([['A', 'Escudo', true, 'Colores de su imagen'], ['B', 'IVÁN', true, 'Negro']]);
    expect([logos[1]!.tecnica, logos[1]!.insumo]).toEqual([bordado.nombre, bordado.insumo]);
    // Uno se busca por letra o por el número de su parte, nunca por las dos, y no se repiten.
    expect(logos.every((l) => (l.letra === null) !== (l.numero === null))).toBe(true);
    const claves = logos.map((l) => l.letra ?? l.numero);
    expect(new Set(claves).size).toBe(claves.length);
    expect(logos).toHaveLength(2 + Object.keys(molde.modelo3d!.logos).length);
  });

  it('el logo que es una parte lleva el color de esa parte, y su parte dice cómo va', () => {
    const [id, l] = Object.entries(molde.modelo3d!.logos).find(([, x]) => x.capas.length === 1 && x.capas[0]!.zona)!, zona = l.capas[0]!.zona!, bordado = conTecnica('bordado');
    const d = pintar(nuevo(), zona, 'custom:#112233'), r = de({ ...d, logos: { ...d.logos, [id]: { ...d.logos[id]!, aplicacionId: bordado.id } } });
    expect(r.logos.find((x) => x.id === id)).toMatchObject({ letra: null, numero: molde.zonas.find((z) => z.id === zona)!.numero, tecnica: bordado.nombre, color: { hex: '#112233' } });
    expect(r.zonas.find((z) => z.id === zona)!.material).toBe(bordado.nombre);
  });

  it('lo grabado no lleva color, ni el logo ni su parte', () => {
    const grabado = conTecnica('grabado').id, d = nuevo({ elementos: [texto('b', { aplicacionId: grabado })] });
    d.logos = Object.fromEntries(Object.entries(d.logos).map(([id, l]) => [id, { ...l, aplicacionId: grabado }]));
    const r = de(d), suyas = Object.values(molde.modelo3d!.logos).flatMap((l) => l.capas.flatMap((c) => c.zona ?? []));
    expect(r.logos.every((l) => l.color.hex === null)).toBe(true);
    expect(suyas.length).toBeGreaterThan(0);
    for (const z of suyas) expect(r.zonas.find((x) => x.id === z)!.color.hex, z).toBeNull();
  });

  it('distingue el logo que sigue en su lugar del que se movió', () => {
    const d = nuevo(), [id] = Object.keys(d.logos) as [string], r = de({ ...d, logos: { ...d.logos, [id]: { ...d.logos[id]!, escala: 1.1 } } });
    expect(r.logos.find((l) => l.id === id)).toMatchObject({ original: false });
    expect(r.logos.filter((l) => l.id !== id).every((l) => l.original)).toBe(true);
  });

  it('las notas van sin espacios de sobra', () => {
    expect([de(nuevo()).notas, de(nuevo({ notas: '  12 pares \n' })).notas]).toEqual(['', '12 pares']);
  });
});

describe('la ficha en el molde', () => {
  it('no puede pedir una vista que no existe', () => {
    const crudo = leer('moldes/agujeta/molde.json');
    expect(crudo.modelo3d.ficha.vistas.length).toBeGreaterThanOrEqual(3);
    crudo.modelo3d.ficha.vistas = ['no-existe'];
    expect(MoldeSchema.safeParse(crudo).error?.message).toMatch(/no-existe/);
  });

  it('todas las aplicaciones con color dicen de qué es', () => {
    for (const a of molde.modelo3d!.aplicaciones) if (a.tecnica !== 'grabado') expect(a.insumo, a.id).toBeTruthy();
  });
});

it('dice qué producto es y si va en par', () => {
  expect(datosDeFicha(nuevo(), molde, catalogo)).toMatchObject({ producto: { nombre: 'guante', genero: 'm' }, par: true });
  const d = datosDeFicha(crearDiseno(careta, catalogo, 'Azul'), careta, catalogo);
  expect(d).toMatchObject({ producto: { nombre: 'careta', genero: 'f' }, par: false, molde: 'Careta de prueba' });
  expect(d.logos.map((l) => l.id).sort()).toEqual(['espada', 'ovalo']);
});
