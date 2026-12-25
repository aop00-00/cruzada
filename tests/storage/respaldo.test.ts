import { describe, expect, it } from 'vitest';
import { crearDiseno, type Diseno } from '../../src/model/diseno';
import type { Archivo } from '../../src/storage/almacen';
import { archivosDe, crearRespaldo, leerRespaldo, nombreDeArchivo } from '../../src/storage/respaldo';
import { catalogo, molde } from '../helpers/datos';
import { imagen, PNG, SVG, texto } from '../helpers/elementos';

const archivos: Record<string, Archivo> = {
  'arch-1': { tipo: 'image/png', nombre: 'escudo.png', datos: PNG, creado: 'x' },
  'arch-2': { tipo: 'image/svg+xml', nombre: 'corona.svg', datos: SVG, creado: 'x' },
};
const leerArchivo = async (id: string) => archivos[id] ?? null;
const d1: Diseno = { ...crearDiseno(molde, catalogo, 'Rojo campeón'), elementos: [imagen('a'), texto('b'), imagen('c', { archivoId: 'arch-2', fondo: undefined })] };
const d2: Diseno = { ...crearDiseno(molde, catalogo, 'Azul'), elementos: [imagen('a')] };
const cambiado = async (f: (r: Record<string, any>) => void) => {
  const r = JSON.parse(await crearRespaldo([d1, d2], leerArchivo));
  f(r);
  return leerRespaldo(JSON.stringify(r));
};

describe('respaldo', () => {
  it('sale y regresa completo, con las imágenes originales', async () => {
    expect([...archivosDe([d1, d2])]).toEqual(['arch-1', 'arch-2']);
    const r = leerRespaldo('\uFEFF' + (await crearRespaldo([d1, d2], leerArchivo)));
    if (!r.ok) throw new Error(r.error);
    expect(r.disenos).toEqual([d1, d2].map((d) => JSON.parse(JSON.stringify(d))));
    expect([...r.archivos.keys()]).toEqual(['arch-1', 'arch-2']);
    expect([...new Uint8Array(r.archivos.get('arch-2')!.datos)]).toEqual([...new Uint8Array(SVG)]);
    expect(r.errores).toEqual([]);
  });

  it('si el avance no viene o viene mal, el diseño entra igual', async () => {
    for (const avances of [undefined, 'x', { [d1.id]: { zonas: 3 } }]) {
      const r = await cambiado((x) => { x.avances = avances; });
      expect(r.ok && [r.disenos.length, r.avances]).toEqual([2, {}]);
    }
  });

  it('un respaldo de antes de la ficha entra con todo lo que llevaba', async () => {
    const avance = { zonas: ['dorso'], vistas: ['palma'], de: 'x', asiVan: true, sinLogo: false };
    const r = await cambiado((x) => { x.avances = { [d1.id]: avance }; });
    expect(r.ok && r.avances[d1.id]).toEqual({ ...avance, mandado: '' });
  });

  it('un archivo que no es un respaldo lo dice sin romperse', () => {
    for (const t of ['', '{', 'hola', '[]', 'null', '{"formato":"otro"}', JSON.stringify(d1)]) {
      const r = leerRespaldo(t);
      expect(r.ok).toBe(false);
      expect(!r.ok && r.error).toMatch(/respaldo de Cruzada/);
    }
  });

  it('uno de una versión más nueva pide actualizar', async () => {
    const r = await cambiado((x) => { x.version = 2; });
    expect(!r.ok && r.error).toMatch(/versión más nueva/);
  });

  it('aprovecha lo bueno y dice qué venía mal', async () => {
    const r = await cambiado((x) => {
      x.disenos[0].zonas.dorso = { colorId: 3 };
      x.archivos['arch-1'].datos = btoa('<html>');
      x.archivos['arch-2'].datos = '¡no es base64!';
    });
    if (!r.ok) throw new Error(r.error);
    expect(r.disenos.map((d) => d.nombre)).toEqual(['Azul']);
    expect(r.archivos.size).toBe(0);
    expect(r.errores).toHaveLength(3);
    expect(r.errores[0]).toMatch(/zonas\.dorso/);
  });

  it('rechaza logos con el mismo id entre ellos o que uno de la marca', async () => {
    const r = await cambiado((x) => {
      x.disenos[0].elementos[1].id = 'a';
      x.disenos[1].elementos[0].id = 'caballero';
    });
    expect(!r.ok && r.error).toMatch(/mismo id/);
  });

  it('el nombre del archivo sirve en cualquier equipo', () => {
    expect(nombreDeArchivo('Rojo Campeón / 2027')).toBe('rojo-campeon-2027.cruzada.json');
    expect(nombreDeArchivo('🥊')).toBe('diseno.cruzada.json');
  });
});
