import { describe, expect, it } from 'vitest';
import type { Plano } from '../../src/engine3d/plano';
import { componerFicha, componerVista, FICHA, type Ficha } from '../../src/engine/exportFicha';
import { cortar, enRenglones } from '../../src/engine/ficha/letras';
import { loQueSeVe, ponerMarcas, seNumera } from '../../src/engine/ficha/marcas';
import type { Ctx2D } from '../../src/engine/types';
import { crearDiseno, type Diseno } from '../../src/model/diseno';
import { datosDeFicha, NOTAS_MAXIMO } from '../../src/model/ficha';
import { catalogo, molde } from '../helpers/datos';
import { imagen, texto } from '../helpers/elementos';
import { plataformaNode } from '../helpers/plataformaNode';

const W = 60, H = 120;
/** Un guante de mentira: dos zonas grandes, una franja angosta y un logo con un dibujo adentro. */
function plano(): Plano {
  const cuadros = new Uint8Array(W * H);
  for (let y = 10; y < 110; y++) for (let x = 10; x < 50; x++) cuadros[y * W + x] = y < 55 ? 2 : y < 58 ? 4 : 3;
  const [dorso, muneca, bases] = molde.zonas.map((z) => z.id) as [string, string, string];
  const caja = (a: number, b: number, c: number, d: number) => [{ x: a, y: b }, { x: c, y: b }, { x: c, y: d }, { x: a, y: d }];
  return {
    ancho: W, alto: H, cuadros, zonas: [dorso, muneca, bases],
    logos: [{ id: 'l1', esquinas: caja(200, 200, 400, 300), punto: { x: 300, y: 250 }, trazos: [{ x: 210, y: 250 }, { x: 300, y: 250 }, { x: 390, y: 250 }] }],
    dibujos: [{ zona: molde.zonas.at(-1)!.id, punto: { x: 320, y: 270 }, trazos: [] }],
  };
}
const TAM = { w: 600, h: 1200 }, FOTO = { x: 200, y: 100, w: 600, h: 1200 }, CELDA = { x: 0, y: 0, w: 1000, h: 1400 }, R = 33;
const todas = (p: Plano) => ({ zonas: new Set([...p.zonas, ...p.dibujos.map((d) => d.zona)]), logos: new Set(['l1']) });

describe('números sobre el guante', () => {
  const p = plano(), marcas = ponerMarcas(p, todas(p), FOTO, TAM, CELDA, R), de = (id: string) => marcas.find((m) => m.id === id)!;

  it('pone una marca por cada cosa que se pide, y ninguna más', () => {
    expect(marcas.map((m) => m.id).sort()).toEqual([...p.zonas, p.dibujos[0]!.zona, 'l1'].sort());
    expect(ponerMarcas(p, { zonas: new Set([p.zonas[0]!]), logos: new Set() }, FOTO, TAM, CELDA, R).map((m) => m.id)).toEqual([p.zonas[0]]);
  });

  it('encima si cabe; si es angosta, afuera y con una línea que llega hasta ella', () => {
    expect([de(p.zonas[0]!).punta, de(p.zonas[1]!).punta]).toEqual([null, null]);
    const franja = de(p.zonas[2]!), y = (franja.punta!.y - FOTO.y) / 10;
    expect(y).toBeGreaterThanOrEqual(55);
    expect(y).toBeLessThanOrEqual(58);
  });

  it('no se enciman, no se salen y no tapan el logo', () => {
    for (const [i, a] of marcas.entries()) {
      expect(a.x - R >= CELDA.x && a.x + R <= CELDA.x + CELDA.w && a.y - R >= CELDA.y && a.y + R <= CELDA.y + CELDA.h, a.id).toBe(true);
      expect(a.x + R > 400 && a.x - R < 600 && a.y + R > 300 && a.y - R < 400, a.id).toBe(false);
      for (const b of marcas.slice(i + 1)) expect(Math.hypot(a.x - b.x, a.y - b.y), `${a.id} y ${b.id}`).toBeGreaterThan(2 * R);
    }
  });

  it('la línea a un logo se queda en la orilla de su primer trazo', () => {
    const l = de('l1'), lejos = (q: { x: number; y: number }) => Math.hypot(q.x - l.x, q.y - l.y), trazos = p.logos[0]!.trazos.map((q) => ({ x: FOTO.x + q.x, y: FOTO.y + q.y }));
    const falta = Math.min(...trazos.map(lejos)) - lejos(l.punta!);
    expect(falta).toBeGreaterThanOrEqual(0);
    expect(falta).toBeLessThan(14);
  });

  it('en un producto que no es un par, la línea a un logo se queda afuera de él y de los demás', () => {
    // Tres letras sueltas: el primer trazo está adentro de la caja, y otro logo queda pegado a la derecha.
    const caja = (x: number, y: number, w: number, h: number) => [{ x, y }, { x: x + w, y }, { x: x + w, y: y + h }, { x, y: y + h }];
    const q: Plano = { ...p, dibujos: [], logos: [
      { id: 'l1', esquinas: caja(200, 200, 120, 60), punto: { x: 260, y: 230 }, trazos: [{ x: 230, y: 230 }, { x: 260, y: 230 }, { x: 290, y: 230 }] },
      { id: 'l2', esquinas: caja(330, 190, 120, 80), punto: { x: 390, y: 230 }, trazos: [{ x: 350, y: 230 }, { x: 390, y: 230 }, { x: 430, y: 230 }] },
    ] };
    const suyas = ponerMarcas(q, { zonas: new Set(), logos: new Set(['l1', 'l2']) }, FOTO, TAM, CELDA, R, false);
    expect(suyas).toHaveLength(2);
    for (const m of suyas) for (const l of q.logos) {
      const [a, , c] = l.esquinas as [{ x: number; y: number }, unknown, { x: number; y: number }], x = m.punta!.x - FOTO.x, y = m.punta!.y - FOTO.y;
      expect(Math.max(a.x - x, x - c.x, a.y - y, y - c.y), `${m.id} sobre ${l.id}`).toBeGreaterThan(9); // el punto mide 9 de radio, y su orilla blanca 14
      if (m.id === l.id) expect(Math.max(a.x - x, x - c.x, a.y - y, y - c.y)).toBeLessThan(40);
    }
  });

  it('en un producto que no es un par, las puntas de dos partes angostas no se juntan', () => {
    const cuadros = new Uint8Array(W * H);
    for (let y = 10; y < 110; y++) for (let x = 10; x < 50; x++) cuadros[y * W + x] = x < 28 ? 2 : x < 30 ? 3 : x < 32 ? 4 : 2;
    const q = { ...plano(), cuadros, logos: [], dibujos: [] }, entre = (par: boolean) => {
      const [a, b] = ponerMarcas(q, { zonas: new Set(q.zonas.slice(1)), logos: new Set() }, FOTO, TAM, CELDA, R, par);
      return Math.hypot(a!.punta!.x - b!.punta!.x, a!.punta!.y - b!.punta!.y);
    };
    expect(entre(true)).toBeLessThan(30);
    expect(entre(false)).toBeGreaterThan(45);
  });

  it('lo que apenas asoma se numera sólo donde se ve mejor', () => {
    expect([seNumera(0.0065, 0.034), seNumera(0.0077, 0.0195), seNumera(0.02, 0.4), seNumera(0.002)]).toEqual([false, true, true, false]);
    expect(seNumera(0.0065)).toBe(true); // en el par no cambia
  });

  it('sabe cuánto se ve de cada parte', () => {
    const v = loQueSeVe(p);
    expect(v.get(p.zonas[0]!)).toBeCloseTo(0.45);
    expect(v.get(p.zonas[2]!)).toBeCloseTo(0.03);
    expect(v.get(p.dibujos[0]!.zona)).toBe(1);
  });
});

describe('renglones', () => {
  const x = { measureText: (t: string) => ({ width: [...t].length }) } as Ctx2D; // cada letra mide 1

  it('parte por palabras, respeta los saltos y no pierde nada', () => {
    expect(enRenglones(x, 'uno dos tres', 7)).toEqual(['uno dos', 'tres']);
    expect(enRenglones(x, 'uno\n\ndos\r\ntres', 7)).toEqual(['uno', '', 'dos', 'tres']);
    expect(enRenglones(x, 'abcdefghij kl', 4)).toEqual(['abcd', 'efgh', 'ij', 'kl']);
    expect(enRenglones(x, '', 4)).toEqual(['']);
    expect(enRenglones(x, 'mide 20\u00a0%', 8)).toEqual(['mide', '20\u00a0%']);
  });

  it('corta con puntos suspensivos sin partir un emoji', () => {
    expect([cortar(x, 'corto', 5), cortar(x, 'largo largo', 7), cortar(x, '🥊🥊🥊🥊', 3)]).toEqual(['corto', 'largo…', '🥊🥊…']);
  });
});

describe('la hoja', () => {
  const foto = () => { const c = plataformaNode.crearCanvas(TAM.w, TAM.h), x = c.getContext('2d')!; x.fillStyle = '#c8102e'; x.fillRect(100, 100, 400, 1000); return { imagen: c as unknown as CanvasImageSource, ancho: TAM.w, alto: TAM.h }; };
  const ficha = (d: Diseno, vistas = 3): Ficha => {
    const datos = datosDeFicha(d, molde, catalogo);
    return { datos, vistas: Array.from({ length: vistas }, () => ({ nombre: 'Dorso', guante: 'guante izquierdo', foto: foto(), plano: plano() })), logos: new Map(datos.logos.map((l, i) => [l.id, { foto: foto(), ancho: 0.2, alto: 0.1, zona: molde.zonas[0]!.id, espejo: i % 2 === 0 }])), marca: null, fecha: new Date('2026-12-25T18:00:00Z'), letra: 'sans-serif' };
  };
  const lleno = (): Diseno => ({ ...crearDiseno(molde, catalogo, 'Un nombre larguísimo para ver si cabe completo en el encabez'), notas: 'palabra '.repeat(200).slice(0, NOTAS_MAXIMO), elementos: Array.from({ length: 8 }, (_, i) => (i % 2 ? texto(`e${i}`) : imagen(`e${i}`))) });

  it('mide lo de una hoja A4 a 300 dpi, con lo mínimo y con lo máximo', () => {
    for (const [d, n] of [[crearDiseno(molde, catalogo), 1], [lleno(), 4]] as const) {
      const c = componerFicha(plataformaNode, ficha(d, n));
      expect([c.width, c.height]).toEqual([FICHA.ancho, FICHA.alto]);
      expect([FICHA.ancho, FICHA.alto]).toEqual([2480, 3508]);
    }
  });

  it('cuatro vistas de un producto ancho van de dos en dos; las del par, en una fila', () => {
    const titulos = (par: boolean) => {
      const f = ficha(crearDiseno(molde, catalogo), 4), y = new Set<number>(), ancha = () => { const c = plataformaNode.crearCanvas(1100, 1000); return { imagen: c as unknown as CanvasImageSource, ancho: 1100, alto: 1000 }; };
      componerFicha({ ...plataformaNode, crearCanvas: (w, h) => {
        const c = plataformaNode.crearCanvas(w, h), x = c.getContext('2d')!, g = x.fillText.bind(x);
        x.fillText = (t: string, a: number, b: number) => { if (t === 'DORSO') y.add(b); g(t, a, b); };
        return c;
      } }, { ...f, datos: { ...f.datos, par }, vistas: f.vistas.map((v) => (par ? v : { ...v, foto: ancha() })) });
      return y.size;
    };
    expect([titulos(false), titulos(true)]).toEqual([2, 1]);
  });

  it('nada se escribe fuera de la hoja ni encima de otra cosa, ni con todo lleno', () => {
    for (const [d, n] of [[crearDiseno(molde, catalogo), 3], [lleno(), 4], [{ ...lleno(), notas: 'a\n'.repeat(299) }, 4]] as const) {
      const escrito: { t: string; a: number; b: number; y: number }[] = [];
      const espia = { ...plataformaNode, crearCanvas: (w: number, h: number) => {
        const c = plataformaNode.crearCanvas(w, h), x = c.getContext('2d')!, f = x.fillText.bind(x);
        x.fillText = (t: string, a: number, y: number) => { const m = x.measureText(t).width, izq = x.textAlign === 'right' ? a - m : x.textAlign === 'center' ? a - m / 2 : a; if (t && x.textAlign !== 'center') escrito.push({ t, a: izq, b: izq + m, y }); f(t, a, y); };
        return c;
      } };
      componerFicha(espia, ficha(d, n));
      expect(escrito.length).toBeGreaterThan(60);
      for (const [i, e] of escrito.entries()) {
        expect(e.a >= 0 && e.b <= FICHA.ancho && e.y > 0 && e.y < FICHA.alto, e.t).toBe(true);
        for (const o of escrito.slice(i + 1)) expect(Math.abs(e.y - o.y) < 22 && e.a < o.b - 2 && o.a < e.b - 2, `«${e.t}» con «${o.t}»`).toBe(false);
      }
      // Todas las partes y todos los logos están.
      const { datos } = ficha(d, n);
      for (const z of datos.zonas) expect(escrito.some((e) => z.nombre.startsWith(e.t.replace('…', '').slice(0, 6))), z.nombre).toBe(true);
      for (const l of datos.logos) expect(escrito.some((e) => l.nombre.startsWith(e.t.replace('…', ''))), l.nombre).toBe(true);
    }
  });

  /** Todo lo que dice la hoja, sin importar en cuántos renglones quedó. */
  const loEscrito = (f: Ficha) => {
    const todo: string[] = [];
    componerFicha({ ...plataformaNode, crearCanvas: (w, h) => {
      const c = plataformaNode.crearCanvas(w, h), x = c.getContext('2d')!, g = x.fillText.bind(x);
      x.fillText = (t: string, a: number, y: number) => { todo.push(t); g(t, a, y); };
      return c;
    } }, f);
    return todo.join(' ').replace(/\s+/g, ' ');
  };

  it('lo que escribió el cliente va completo, y cada logo dice su medida, su lugar y su giro', () => {
    const largo = 'GUERREROS DE CUERNAVACA, MORELOS', junto = 'CAMPEONATONACIONALDEPESOCOMPLETO';
    for (const cuantos of [2, 5, 8]) {
      const elementos = Array.from({ length: cuantos }, (_, i) => texto(`e${i}`, { texto: i % 2 ? junto : largo, giro: 20 + i })), d = { ...lleno(), elementos }, todo = loEscrito(ficha(d));
      expect(todo.split(largo).length - 1, `${cuantos}`).toBeGreaterThanOrEqual(Math.ceil(cuantos / 2));
      expect(todo.replaceAll(' ', '').split(junto).length - 1, `${cuantos}`).toBe(Math.floor(cuantos / 2));
      expect(todo).not.toContain('…');
      expect(todo.split('20 × 10 %').length - 1).toBe(datosDeFicha(d, molde, catalogo).logos.length);
      for (const i of elementos.keys()) expect(todo).toContain(`${20 + i}° a la ${i % 2 ? 'derecha' : 'izquierda'}`);
    }
  });

  it('con todos los logos que se pueden y sus nombres largos, ningún renglón toca al de arriba', () => {
    for (const nombre of ['WhatsApp Image 2026-12-25 at 5.30.21 PM (1)', 'corto']) {
      const elementos = Array.from({ length: 8 }, (_, i) => ({ ...(i % 2 ? texto(`e${i}`, { texto: 'GUERREROS DE CUERNAVACA, MORELOS', colorId: 'custom:#12AB34' }) : imagen(`e${i}`, { nombre: `${nombre} ${i}` })), giro: 10 + i })), f = ficha({ ...lleno(), elementos }, 3);
      const cuadros: { y: number; r: number }[] = [], renglones: { t: string; y: number; px: number }[] = [];
      componerFicha({ ...plataformaNode, crearCanvas: (w, h) => {
        const c = plataformaNode.crearCanvas(w, h), x = c.getContext('2d')!, g = x.fillText.bind(x);
        x.fillText = (t: string, a: number, y: number) => {
          const px = Number(/(\d+)px/.exec(x.font)![1]);
          if (a >= 1620) { if (x.textAlign === 'center') cuadros.push({ y, r: px / 1.32 }); else renglones.push({ t, y, px }); }
          g(t, a, y);
        };
        return c;
      } }, f);
      const desde = renglones.find((o) => o.t === 'Logos y textos')!.y + 20, lista = renglones.filter((q) => q.y > desde && q.px < 42);
      expect(lista.length).toBeGreaterThan(20);
      for (const [i, q] of lista.entries()) if (i && q.y > lista[i - 1]!.y) expect(q.y - lista[i - 1]!.y, `«${lista[i - 1]!.t}» y «${q.t}»`).toBeGreaterThan(q.px * 1.1);
      // Tampoco la letra que marca a un logo tapa el último renglón del anterior.
      for (const c of cuadros.filter((q) => q.y > desde)) for (const q of lista) if (q.y < c.y - c.r) expect(c.y - q.y, q.t).toBeGreaterThan(c.r + q.px * 0.4);
    }
  });

  it('dice qué no se alcanza a ver en el dibujo', () => {
    const d = { ...crearDiseno(molde, catalogo), elementos: [texto('e0')] }, f = ficha(d);
    // El guante de mentira sólo tiene cuatro partes: las demás hay que nombrarlas.
    expect(loEscrito({ ...f, sinDibujo: ['e0'] })).toContain('no enseña cómo van el logo A ni las partes 4, 5, 6, 7, 8, 9, 10, 11 y 12.');
  });

  it('una vista sola va sobre fondo liso, sin transparencia', () => {
    const c = componerVista(plataformaNode, foto()), px = (x: number, y: number) => [...c.getContext('2d')!.getImageData(x, y, 1, 1).data];
    expect([c.width, c.height, px(5, 5)[3]]).toEqual([TAM.w, TAM.h, 255]);
    expect(px(300, 600)).toEqual([0xc8, 0x10, 0x2e, 255]);
  });
});
