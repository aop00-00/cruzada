import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Arte } from '../../src/arte';
import { claveDeArte } from '../../src/model/diseno';
import { crearArtes, type Artes } from '../../src/store/artes';
import { catalogo, molde } from '../helpers/datos';
import { imagen, texto } from '../helpers/elementos';

// Leer imágenes y letras necesita un navegador; aquí se prueba cuándo se piden y qué se conserva.
const hechas = vi.hoisted(() => [] as string[]);
vi.mock('../../src/arte', async () => {
  const { ErrorDeImagen } = await import('../../src/arte/preparar');
  return {
    ErrorDeImagen,
    leerImagen: async (b: ArrayBuffer, fondo = 'orilla') => ({ dibujo: { ancho: b.byteLength, alto: 1, datos: new Uint8Array() }, fondo, aviso: 'Trae texto.' }),
    dibujarTexto: async (t: string) => ({ ancho: t.length, alto: 1, datos: new Uint8Array() }),
    crearArte: async (clave: string, d: { ancho: number }, _: unknown, fondo?: string | null) => {
      hechas.push(`${d.ancho}`);
      return { clave, fondo } as Arte;
    },
  };
});

let artes: Artes;
const leerArchivo = vi.fn(async (id: string) => (id === 'falta' ? null : { datos: new ArrayBuffer(8) }));
beforeEach(() => {
  hechas.length = 0;
  artes = crearArtes({ propios: molde.modelo3d!.propios!, catalogo, urlCatalogo: '/catalogo', leerArchivo });
});
const { listos, fallas } = { listos: () => artes.estado.getState().listos, fallas: () => artes.estado.getState().fallas };

describe('dibujos de los logos propios', () => {
  it('cada dibujo se prepara una sola vez, aunque se pida a la vez', async () => {
    const e = texto('a');
    await Promise.all([artes.obtener(e), artes.obtener({ ...e, id: 'b' } as typeof e)]);
    await artes.mostrar([e]);
    expect(hechas).toHaveLength(1);
    expect(listos().has(claveDeArte(e))).toBe(true);
  });

  it('lo que se decidió con el fondo queda listo con la clave que va a pedir el diseño', async () => {
    const { fondo: _, ...sinDecidir } = imagen('a');
    const arte = await artes.obtener(sinDecidir);
    expect([arte.fondo, arte.aviso]).toEqual(['orilla', 'Trae texto.']);
    expect(arte.clave).toBe(claveDeArte(imagen('a')));
    await artes.mostrar([imagen('a')]);
    expect(hechas).toHaveLength(1);
  });

  it('si falta la imagen o la letra lo dice, y se puede volver a intentar', async () => {
    const e = imagen('a', { archivoId: 'falta' });
    const t = texto('b', { tipografiaId: 'comic-sans' });
    await artes.mostrar([e, t]);
    expect(fallas().get(claveDeArte(e))).toMatch(/Falta la imagen/);
    expect(fallas().get(claveDeArte(t))).toMatch(/letra ya no está/);
    leerArchivo.mockResolvedValueOnce({ datos: new ArrayBuffer(3) });
    await artes.mostrar([e]);
    expect(fallas().has(claveDeArte(e))).toBe(false);
  });

  it('volver a pedir uno cuenta como usarlo', async () => {
    const e = texto('a', { texto: 'primero' });
    await artes.obtener(e);
    for (let i = 0; i < 11; i++) await artes.obtener(texto('x', { texto: `otro ${i}` }));
    await artes.obtener(e);
    await artes.obtener(texto('x', { texto: 'uno más' }));
    expect(listos().has(claveDeArte(e))).toBe(true);
    expect(listos().has(claveDeArte(texto('x', { texto: 'otro 0' })))).toBe(false);
  });

  it('suelta los más viejos, pero nunca los del diseño abierto', async () => {
    const abiertos = Array.from({ length: 3 }, (_, i) => texto(`a${i}`, { texto: `abierto ${i}` }));
    await artes.mostrar(abiertos);
    for (let i = 0; i < 20; i++) await artes.obtener(texto('x', { texto: `otro ${i}` }));
    expect(listos().size).toBe(12);
    for (const e of abiertos) expect(listos().has(claveDeArte(e))).toBe(true);
    expect(listos().has(claveDeArte(texto('x', { texto: 'otro 19' })))).toBe(true);
  });
});
