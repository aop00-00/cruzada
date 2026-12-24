import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ColoresSchema, MaterialesSchema, colorPersonalizado, hexDeColor, nombreDeColor } from '../../src/model/catalogo';
import { completarConMolde, crearDiseno, logoOriginal, migrarDiseno } from '../../src/model/diseno';
import { resolverEstilos, resolverEstilos3D, resolverLogos3D } from '../../src/model/estilos';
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

describe('logos', () => {
  const m = molde.modelo3d!;

  it('un diseño nuevo trae todos en su lugar original', () => {
    const d = crearDiseno(molde, catalogo);
    expect(Object.keys(d.logos).sort()).toEqual(['arco', 'caballero', 'espada', 'ovalo']);
    expect(d.logos['espada']).toEqual({ centro: m.logos['espada']!.centro, eje: m.logos['espada']!.eje, escala: 1, giro: 0, aplicacionId: m.logos['espada']!.aplicacion });
    expect(logoOriginal(molde, 'no-existe')).toBeNull();
  });

  it('un diseño anterior sin logos se importa y usa los originales', () => {
    const viejo = JSON.parse(JSON.stringify(crearDiseno(molde, catalogo)));
    delete viejo.logos;
    const r = migrarDiseno(viejo);
    if (!r.ok) throw new Error(r.error);
    expect(r.diseno.logos).toEqual({});
    expect(completarConMolde(r.diseno, molde, catalogo).logos).toEqual(crearDiseno(molde, catalogo).logos);
    // Aun sin completar se dibujan todos.
    expect(Object.keys(resolverLogos3D(r.diseno, molde, catalogo))).toHaveLength(4);
  });

  it('completar conserva los movidos y descarta los que el molde no tiene', () => {
    const d = crearDiseno(molde, catalogo);
    const movido = { ...d.logos['espada']!, escala: 0.5, giro: 90 };
    d.logos = { espada: movido, fantasma: movido };
    const c = completarConMolde(d, molde, catalogo);
    expect(c.logos['espada']).toEqual(movido);
    expect(c.logos['fantasma']).toBeUndefined();
    expect(c.logos['arco']).toEqual(logoOriginal(molde, 'arco'));
  });

  it('rechaza logos inválidos diciendo cuál', () => {
    for (const malo of [{ escala: 0 }, { escala: -1 }, { giro: 'x' }, { centro: [1, 2] }, { aplicacionId: '' }]) {
      const d = JSON.parse(JSON.stringify(crearDiseno(molde, catalogo)));
      Object.assign(d.logos.espada, malo);
      expect(migrarDiseno(d), JSON.stringify(malo)).toMatchObject({ ok: false, error: expect.stringMatching(/logos\.espada/) });
    }
  });

  it('resolverLogos3D limita la escala a lo que permite el molde', () => {
    const d = crearDiseno(molde, catalogo);
    const [min, max] = m.logos['espada']!.escala;
    d.logos['espada']!.escala = 50;
    expect(resolverLogos3D(d, molde, catalogo)['espada']!.pose.escala).toBe(max);
    d.logos['espada']!.escala = 0.001;
    expect(resolverLogos3D(d, molde, catalogo)['espada']!.pose.escala).toBe(min);
  });

  it('una aplicación que ya no existe regresa a la del molde', () => {
    const d = crearDiseno(molde, catalogo);
    d.logos['espada']!.aplicacionId = 'lentejuela';
    d.logos['ovalo']!.aplicacionId = 'grabado';
    const e = resolverLogos3D(d, molde, catalogo);
    expect(e['espada']!.aplicacion.id).toBe(m.logos['espada']!.aplicacion);
    expect(e['ovalo']!.aplicacion.tecnica).toBe('grabado');
  });

  it('las capas con zona llevan su color y las demás el de su imagen', () => {
    const d = crearDiseno(molde, catalogo);
    d.zonas['espada']!.colorId = 'oro';
    d.zonas['cruz-logo-dorso']!.colorId = colorPersonalizado('#a1b2c3');
    const e = resolverLogos3D(d, molde, catalogo);
    expect(e['espada']!.colores).toEqual([hexDeColor(catalogo, 'oro')]);
    expect(e['caballero']!.colores).toEqual([null, '#A1B2C3']);
    expect(e['ovalo']!.colores).toEqual([null]);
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

describe('reglas de los logos en el molde', () => {
  const crudo = () => JSON.parse(readFileSync(join(RAIZ, 'public/moldes/agujeta/molde.json'), 'utf8'));
  const falla = (cambiar: (m: ReturnType<typeof crudo>) => void) => {
    const m = crudo();
    cambiar(m);
    const r = MoldeSchema.safeParse(m);
    return r.success ? '' : r.error.issues.map((i) => i.message).join(' | ');
  };
  it('el molde real es válido', () => expect(falla(() => undefined)).toBe(''));
  it('rechaza una zona, una aplicación o una malla que no existe', () => {
    expect(falla((m) => { m.modelo3d.logos.espada.capas[0].zona = 'no-existe'; })).toMatch(/no-existe/);
    expect(falla((m) => { m.modelo3d.logos.espada.aplicacion = 'neon'; })).toMatch(/neon/);
    expect(falla((m) => { m.modelo3d.logos.ovalo.malla = 'perdida'; })).toMatch(/perdida/);
  });
  it('rechaza tres capas y límites de tamaño que dejan fuera el original', () => {
    expect(falla((m) => { m.modelo3d.logos.espada.capas = Array(3).fill(m.modelo3d.logos.espada.capas[0]); })).not.toBe('');
    expect(falla((m) => { m.modelo3d.logos.espada.escala = [1.2, 2]; })).not.toBe('');
  });
});
