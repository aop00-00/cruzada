import { describe, expect, it } from 'vitest';
import { colorPersonalizado, colorQueContrasta, hexDeColor, nombreDeColor } from '../../src/model/catalogo';
import { claveDeArte, completarConMolde, conLogo, crearDiseno, duplicarDiseno, logoDe, logoOriginal, migrarDiseno, nombreDeElemento, nombreLibre } from '../../src/model/diseno';
import { resolverEstilos, resolverEstilos3D, resolverLogos3D } from '../../src/model/estilos';
import { MoldeSchema } from '../../src/model/molde';
import type { ArteLogo } from '../../src/engine3d/tipos';
import { careta, catalogo, leer, molde } from '../helpers/datos';
import { imagen, texto } from '../helpers/elementos';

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

  it('lo que no es un guante lleva otra versión: la app de cuando sólo había guantes lo guardaría encima', () => {
    const d = crearDiseno(careta, catalogo);
    expect(d.schemaVersion).toBe(2);
    expect(migrarDiseno(JSON.parse(JSON.stringify(d)))).toEqual({ ok: true, diseno: d });
    expect(completarConMolde({ ...d, schemaVersion: 1 }, careta, catalogo).schemaVersion).toBe(2);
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

describe('logos y textos propios', () => {
  const con = (...elementos: ReturnType<typeof imagen | typeof texto>[]) => ({ ...crearDiseno(molde, catalogo), elementos });
  const arte = (clave: string): ArteLogo => ({ clave, medida: [2, 1], escala: molde.modelo3d!.propios!.escala, color: { ancho: 4, alto: 2, datos: new Uint8Array(32) }, unTono: null, relieve: () => Promise.reject(), bordado: () => Promise.reject() });
  const artes = (...e: Parameters<typeof claveDeArte>[0][]) => new Map(e.map((x) => [claveDeArte(x), arte(claveDeArte(x))]));

  it('se guardan e importan completos; un diseño anterior no trae', () => {
    const d = con(imagen('a'), texto('b'));
    const r = migrarDiseno(JSON.parse(JSON.stringify(d)));
    expect(r).toEqual({ ok: true, diseno: d });
    const { elementos: _, ...viejo } = d, v = migrarDiseno(viejo);
    expect(v.ok && v.diseno.elementos).toEqual([]);
  });

  it('rechaza los que vienen mal, sin romperse', () => {
    for (const malo of [{ tipo: 'video' }, { escala: 0 }, { archivoId: '' }, { colorId: undefined }, { fondo: 'otro' }, { centro: [0, null, 1] }]) {
      const d = JSON.parse(JSON.stringify(con(imagen('a'))));
      Object.assign(d.elementos[0], malo);
      expect(migrarDiseno(JSON.parse(JSON.stringify(d))), JSON.stringify(malo)).toMatchObject({ ok: false, error: expect.stringMatching(/elementos/) });
    }
  });

  it('dos logos no pueden llevar el mismo id, tampoco el de uno de la marca', () => {
    expect(migrarDiseno(con(imagen('a'), texto('a')))).toMatchObject({ ok: false, error: expect.stringMatching(/mismo id/) });
    expect(migrarDiseno(con(imagen('espada')))).toMatchObject({ ok: false });
  });

  it('se dibujan encima de los de la marca, en su orden y sólo cuando están listos', () => {
    const d = con(imagen('a'), texto('b'), texto('c', { texto: 'OTRO' }));
    expect(Object.keys(resolverLogos3D(d, molde, catalogo))).toHaveLength(4);
    const e = resolverLogos3D(d, molde, catalogo, artes(d.elementos[0]!, d.elementos[2]!));
    expect(Object.keys(e).slice(4)).toEqual(['a', 'c']);
    expect(e['a']!.arte!.clave).toBe(claveDeArte(imagen('x')));
  });

  it('una imagen conserva sus colores o se pinta de uno; la escala se limita', () => {
    const d = con(imagen('a', { escala: 99 }), imagen('b', { colorId: 'oro', escala: 0.01, aplicacionId: 'lentejuela' }));
    const e = resolverLogos3D(d, molde, catalogo, artes(d.elementos[0]!)), [min, max] = molde.modelo3d!.propios!.escala;
    expect([e['a']!.colores, e['b']!.colores]).toEqual([[null], [hexDeColor(catalogo, 'oro')]]);
    expect([e['a']!.pose.escala, e['b']!.pose.escala]).toEqual([max, min]);
    expect(e['b']!.aplicacion.id).toBe(molde.modelo3d!.propios!.aplicacion);
  });

  it('moverlo o cambiarle el color no cambia su dibujo; el fondo, el texto o la letra sí', () => {
    const a = imagen('a'), b = texto('b');
    expect(claveDeArte({ ...a, escala: 2, colorId: 'oro' } as typeof a)).toBe(claveDeArte(a));
    expect(new Set([a, imagen('a', { fondo: 'todo' }), imagen('a', { archivoId: 'z' }), b, texto('b', { texto: 'IVAN' }), texto('b', { tipografiaId: 'cinzel' })].map(claveDeArte)).size).toBe(6);
  });

  it('se buscan y cambian igual que los de la marca', () => {
    const d = con(imagen('a'));
    expect(logoDe(d, 'a')!.escala).toBe(1);
    expect(logoDe(conLogo(d, 'a', { giro: 30 }), 'a')!.giro).toBe(30);
    expect(logoDe(conLogo(d, 'espada', { giro: 30 }), 'espada')!.giro).toBe(30);
    expect(conLogo(d, 'nadie', { giro: 30 })).toBe(d);
    expect([nombreDeElemento(imagen('a')), nombreDeElemento(texto('b'))]).toEqual(['Escudo', 'IVÁN']);
  });
});

describe('copias y nombres', () => {
  it('la copia es otra: cambiarla no toca al original', () => {
    const d = { ...crearDiseno(molde, catalogo, 'Rojo'), elementos: [imagen('a')] }, c = duplicarDiseno(d, 'Copia de Rojo', new Date('2030-01-01T00:00:00Z'));
    expect(c).toMatchObject({ nombre: 'Copia de Rojo', creado: '2030-01-01T00:00:00.000Z', editado: '2030-01-01T00:00:00.000Z', elementos: d.elementos });
    expect(c.id).not.toBe(d.id);
    c.zonas['dorso']!.colorId = 'x';
    c.elementos[0]!.centro[0] = 99;
    expect(d.zonas['dorso']!.colorId).not.toBe('x');
    expect(d.elementos[0]!.centro[0]).toBe(0);
  });

  it('busca el primer nombre libre sin fijarse en mayúsculas', () => {
    const serie = (n: number) => `Diseño ${n}`;
    expect(nombreLibre([], serie)).toBe('Diseño 1');
    expect(nombreLibre(['diseño 1', 'Diseño 3', ' DISEÑO 2 '], serie)).toBe('Diseño 4');
  });
});

describe('colores', () => {
  it('siempre hay un color del catálogo que se nota sobre otro', () => {
    expect(colorQueContrasta(catalogo, '#0a0a0a')).toBe('blanco');
    expect(colorQueContrasta(catalogo, '#ffffff')).toBe('negro');
  });

  it('resuelve colores personalizados y del catálogo', () => {
    expect(hexDeColor(catalogo, 'rojo-ferrari')).toBe('#C8102E');
    expect(hexDeColor(catalogo, colorPersonalizado('#00ff00'))).toBe('#00FF00');
    expect(nombreDeColor(catalogo, colorPersonalizado('#00ff00'))).toBe('Color #00FF00');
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
  const crudo = () => leer('moldes/agujeta/molde.json');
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
  it('los logos propios necesitan una aplicación que exista y un tamaño que incluya el original', () => {
    expect(falla((m) => { m.modelo3d.propios.aplicacion = 'neon'; })).toMatch(/neon/);
    expect(falla((m) => { m.modelo3d.propios.escala = [1.2, 2]; })).toMatch(/tamaño original/);
    expect(falla((m) => { delete m.modelo3d.propios; })).toBe('');
  });
  it('rechaza tres capas y límites de tamaño que dejan fuera el original', () => {
    expect(falla((m) => { m.modelo3d.logos.espada.capas = Array(3).fill(m.modelo3d.logos.espada.capas[0]); })).not.toBe('');
    expect(falla((m) => { m.modelo3d.logos.espada.escala = [1.2, 2]; })).not.toBe('');
  });
});
