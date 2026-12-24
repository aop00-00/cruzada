import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ColoresSchema, MaterialesSchema, colorPersonalizado, hexDeColor, nombreDeColor } from '../../src/model/catalogo';
import { completarConMolde, crearDiseno, migrarDiseno } from '../../src/model/diseno';
import { resolverEstilos, resolverEstilos3D } from '../../src/model/estilos';
import { MoldeSchema } from '../../src/model/molde';
import { RAIZ } from '../helpers/plataformaNode';

const leer = (r: string) => JSON.parse(readFileSync(join(RAIZ, 'public', r), 'utf8'));
const molde = MoldeSchema.parse(leer('moldes/agujeta/molde.json'));
const catalogo = { colores: ColoresSchema.parse(leer('catalogo/colores.json')), materiales: MaterialesSchema.parse(leer('catalogo/materiales.json')) };

describe('archivos del molde y catálogo', () => {
  it('molde.json es válido y tiene las 13 zonas numeradas', () => {
    expect(molde.zonas.map((z) => z.numero)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13]);
    expect(molde.provisional).toBe(true);
  });
  it('01-08 llevan los cinco acabados y 09-13 sólo color', () => {
    expect(molde.acabados.map((a) => a.nombre)).toEqual(['Mate', 'Regular', 'Satinado', 'Brillante', 'Metálico']);
    for (const z of molde.zonas) expect(z.acabadosPermitidos, z.id).toHaveLength(z.numero <= 8 ? 5 : 1);
  });
  it('cada zona tiene al menos un color disponible en su material', () => {
    for (const z of molde.zonas) expect(catalogo.colores.colores.some((c) => c.materiales.includes(z.materialPorDefecto!)), z.id).toBe(true);
  });
  it('los colores por defecto existen en el catálogo', () => {
    for (const z of molde.zonas) expect(hexDeColor(catalogo, z.colorPorDefecto), z.id).not.toBeNull();
  });
  it('la paleta provisional tiene 24 colores', () => {
    expect(catalogo.colores.colores).toHaveLength(24);
    expect(catalogo.colores.provisional).toBe(true);
  });
  it('rechaza un molde con zonas repetidas o acabados inexistentes', () => {
    const malo = structuredClone(leer('moldes/agujeta/molde.json'));
    malo.zonas[1].colorId = malo.zonas[0].colorId;
    malo.zonas[2].acabadosPermitidos = ['espejo'];
    const r = MoldeSchema.safeParse(malo);
    expect(r.success).toBe(false);
    expect(r.error!.issues.map((i) => i.message).join(' ')).toMatch(/repetido.*espejo|espejo.*repetido/s);
  });
  it('acepta una zona nueva sin cambios de código', () => {
    const m = structuredClone(leer('moldes/agujeta/molde.json'));
    m.zonas.push({ id: 'hilo', numero: 14, nombre: 'Hilo de costuras', colorId: '#123456', vistas: ['dorso'], acabadosPermitidos: ['mate'], colorPorDefecto: 'negro' });
    m.modelo3d.piezas.hilo.zona = 'hilo';
    const molde14 = MoldeSchema.parse(m);
    expect(crearDiseno(molde14, catalogo).zonas['hilo']).toBeDefined();
  });
});

describe('diseños', () => {
  it('se crea con los valores por defecto del molde', () => {
    const d = crearDiseno(molde, catalogo, 'Rojo campeón', new Date('2026-12-18T10:00:00Z'));
    expect(d.schemaVersion).toBe(1);
    expect(d.nombre).toBe('Rojo campeón');
    expect(d.zonas['ribete']).toEqual({ colorId: 'negro', acabadoId: 'regular', materialId: 'piel' });
    expect(Object.keys(d.zonas)).toHaveLength(13);
  });

  it('sobrevive a serializar e importar', () => {
    const d = crearDiseno(molde, catalogo);
    d.zonas['dorso']!.colorId = colorPersonalizado('#a1b2c3');
    const r = migrarDiseno(JSON.parse(JSON.stringify(d)));
    expect(r).toEqual({ ok: true, diseno: d });
  });

  it('da errores claros con archivos inválidos', () => {
    expect(migrarDiseno(null)).toMatchObject({ ok: false });
    expect(migrarDiseno({ nombre: 'x' })).toMatchObject({ ok: false, error: expect.stringMatching(/versión/) });
    expect(migrarDiseno({ schemaVersion: 99 })).toMatchObject({ ok: false, error: expect.stringMatching(/más nueva/) });
    const d = crearDiseno(molde, catalogo) as unknown as Record<string, unknown>;
    delete d['zonas'];
    expect(migrarDiseno(d)).toMatchObject({ ok: false, error: expect.stringMatching(/zonas/) });
  });

  it('completa zonas nuevas del molde sin perder las existentes', () => {
    const d = crearDiseno(molde, catalogo);
    d.zonas['dorso']!.colorId = 'oro';
    delete d.zonas['agujetas'];
    const c = completarConMolde(d, molde, catalogo);
    expect(c.zonas['dorso']!.colorId).toBe('oro');
    expect(c.zonas['agujetas']).toBeDefined();
  });
});

describe('colores', () => {
  it('resuelve colores personalizados y del catálogo', () => {
    expect(hexDeColor(catalogo, 'rojo-ferrari')).toBe('#C8102E');
    expect(hexDeColor(catalogo, colorPersonalizado('#00ff00'))).toBe('#00FF00');
    expect(nombreDeColor(catalogo, colorPersonalizado('#00ff00'))).toBe('Color personalizado #00FF00');
    expect(hexDeColor(catalogo, 'no-existe')).toBeNull();
  });
  it('resolverEstilos da hex y acabado a cada zona', () => {
    const d = crearDiseno(molde, catalogo);
    d.zonas['dorso']!.acabadoId = 'brillante';
    const e = resolverEstilos(d, molde, catalogo);
    expect(e['dorso']!.acabado.contrasteSombra).toBeGreaterThan(0);
    expect(e['ribete']!.color).toBe('#141414');
  });
  it('resolverEstilos3D da la superficie física de cada acabado', () => {
    const d = crearDiseno(molde, catalogo);
    d.zonas['dorso']!.acabadoId = 'brillante';
    d.zonas['palma-izquierda']!.acabadoId = 'metalico';
    d.zonas['agujetas']!.acabadoId = 'metalico'; // no permitido: sólo color
    const e = resolverEstilos3D(d, molde, catalogo);
    expect(e['dorso']!.superficie.barniz).toBe(1);
    expect(e['palma-izquierda']!.superficie.metal).toBeGreaterThan(0.8);
    expect(e['agujetas']!.superficie.metal).toBe(0);
  });
});
