import { describe, expect, it } from 'vitest';
import { logoDeZona } from '../../src/engine3d/colocacion';
import { adentro, dentro, enSuave, ensanchar, manchaCerca, medio, orillas } from '../../src/engine3d/manchas';
import { molde } from '../helpers/datos';

/** Una mancha dibujada con letras: `#` es de ella. */
const mancha = (...filas: string[]) => ({ w: filas[0]!.length, h: filas.length, es: (i: number) => filas.join('')[i] === '#' });
const rect = (w: number, x0: number, y0: number, x1: number, y1: number) => (i: number) => i % w >= x0 && i % w < x1 && Math.floor(i / w) >= y0 && Math.floor(i / w) < y1;

describe('dónde tocar una mancha', () => {
  it('cae en medio, lejos de la orilla', () => {
    const p = adentro(20, 20, rect(20, 4, 4, 13, 13))!;
    expect([p.x, p.y, p.n, p.hondo]).toEqual([8, 8, 81, 5]);
  });

  it('en una mancha con cola, cae en la parte ancha', () => {
    const { w, h, es } = mancha('..........', '#####.....', '##########', '#####.....', '#####.....', '#####.....', '..........');
    expect(adentro(w, h, es)).toMatchObject({ x: 2, y: 3 });
  });

  it('busca otro lugar si el primero no vale o algo le estorba', () => {
    const es = rect(40, 2, 2, 38, 18), estorba = new Uint8Array(800).map((_, i) => (i % 40 < 26 ? 1 : 0));
    expect(adentro(40, 20, es, (x) => x > 24)!.x).toBeGreaterThan(24);
    const p = adentro(40, 20, es, undefined, estorba)!;
    expect(p.x).toBeGreaterThan(26);
    expect(p.n).toBe(36 * 16); // la mancha sigue midiendo lo mismo
  });

  it('sin mancha, o sin ningún lugar bueno, no inventa uno', () => {
    expect(adentro(8, 8, () => false)).toBeNull();
    expect(adentro(8, 8, () => true, () => false)).toBeNull();
  });
});

describe('un dedo que falla por poco', () => {
  it('se queda con la parte delgada de junto, no con el panel', () => {
    // Un panel (1), un ribete (2) y otro panel (3).
    const w = 40, de = (i: number) => (i % w < 20 ? 1 : i % w < 22 ? 2 : 3), en = (x: number) => manchaCerca(w, 20, de, x, 10, 4, (n) => n === 2);
    expect([en(15), en(17), en(25), en(27)]).toEqual([null, 2, 2, null]);
    expect(en(21)).toBeNull(); // le atinó
    expect(manchaCerca(w, 20, de, 0, 0, 4, (n) => n === 2)).toBeNull();
  });
});

describe('la orilla', () => {
  it('da la vuelta completa, sin huecos ni migajas', () => {
    const w = 30, cuadro = rect(w, 5, 5, 25, 25), hueco = rect(w, 12, 12, 18, 18), migaja = rect(w, 0, 0, 2, 2);
    const [o, ...otras] = orillas(w, w, (i) => (cuadro(i) && !hueco(i)) || migaja(i));
    expect(otras).toEqual([]);
    expect(o).toHaveLength(80);
    expect([Math.min(...o!.map((p) => p.x)), Math.max(...o!.map((p) => p.y))]).toEqual([5, 25]);
  });

  it('una zona partida por un logo da dos vueltas, y una pegada a la orilla del lienzo se cierra', () => {
    const w = 30, a = rect(w, 0, 0, 12, 30), b = rect(w, 18, 0, 30, 30);
    expect(orillas(w, w, (i) => a(i) || b(i))).toHaveLength(2);
  });

  it('el trazo es cerrado y se queda junto a la mancha', () => {
    const [o] = orillas(30, 30, rect(30, 5, 5, 25, 25)), t = enSuave(o!, (x, y) => ({ x: x * 2, y: y * 2 }));
    expect(t).toMatch(/^M[\d. ]+(Q[\d. ]+)+Z$/);
    const n = t.match(/[\d.]+/g)!.map(Number);
    expect(Math.min(...n)).toBeGreaterThanOrEqual(10);
    expect(Math.max(...n)).toBeLessThanOrEqual(50);
  });
});

it('polígonos: en medio, dentro y más anchos', () => {
  const c = [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 10 }, { x: 0, y: 10 }], ancho = ensanchar(c, 4);
  expect(medio(c)).toEqual({ x: 5, y: 5 });
  expect([dentro(c, 5, 5), dentro(c, 12, 5), dentro(ancho, 12, 5), dentro(ancho, 20, 5)]).toEqual([true, false, true, false]);
});

it('cada zona que es parte de un logo sabe de cuál', () => {
  const modelo = molde.modelo3d!, zonas = Object.values(modelo.logos).flatMap((l) => l.capas.flatMap((c) => (c.zona ? [c.zona] : [])));
  expect(zonas.length).toBeGreaterThan(0);
  for (const z of zonas) {
    const { id, capa } = logoDeZona(modelo, z)!;
    expect(modelo.logos[id]!.capas[capa]!.zona).toBe(z);
  }
  expect(logoDeZona(modelo, 'muneca')).toBeNull();
});
