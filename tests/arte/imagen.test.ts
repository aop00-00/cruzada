import { describe, expect, it } from 'vitest';
import { abrir, abrirColores, adentro, ajustar, caminos, cercania, componentes, desenfocar, esqueleto } from '../../src/arte/mapas';
import { lejania, paleta } from '../../src/arte/colores';
import { ErrorDeImagen, preparar } from '../../src/arte/preparar';
import { elegirTinta, pintarTono } from '../../src/arte/tono';
import { acercar, hojaDeSvg } from '../../src/arte/imagen';
import { LARGO_MAXIMO, limpiarTexto } from '../../src/arte/texto';
import { tipoDeImagen } from '../../src/arte/tipos';
import type { Dibujo } from '../../src/engine3d/tipos';
import { pinta, pixel, type RGBA } from '../helpers/dibujos';

const REGLAS = { tamano: 2, largo: 5 };
const BLANCO: RGBA = [255, 255, 255, 255], ROJO: RGBA = [200, 20, 30, 255], NADA: RGBA = [0, 0, 0, 0];

/** Dona roja de 120 px sobre un fondo, con el hoyo del mismo color que el fondo. */
const dona = (fondo: RGBA, centro = fondo) => pinta(200, 160, (x, y) => {
  const r = Math.hypot(x - 100, y - 80);
  return r < 60 ? (r < 25 ? centro : ROJO) : fondo;
});
/** Opacidad en el centro de la imagen ya preparada, donde está el hoyo. */
const enMedio = (d: Dibujo) => pixel(d, d.ancho >> 1, d.alto >> 1);

describe('mapas de píxeles', () => {
  it('la distancia coincide con la calculada punto por punto', () => {
    const w = 31, h = 23, m = new Uint8Array(w * h);
    for (let i = 0; i < m.length; i++) m[i] = (i * 7919) % 41 === 0 ? 1 : 0;
    const { d, i: cual } = cercania(m, w, h);
    for (let p = 0; p < m.length; p++) {
      let mejor = Infinity;
      for (let q = 0; q < m.length; q++) if (m[q]) mejor = Math.min(mejor, Math.hypot((p % w) - (q % w), Math.floor(p / w) - Math.floor(q / w)));
      expect(d[p]).toBeCloseTo(mejor, 4);
      expect(m[cual[p]!]).toBe(1);
    }
    expect(cercania(new Uint8Array(6), 3, 2).d[0]).toBe(Infinity);
  });

  it('separa piezas y mide su caja', () => {
    const m = [1, 1, 0, 0, 0, 0, 0, 1, 1, 0, 0, 1];
    expect(componentes(m, 4, 3).area).toEqual([0, 2, 2, 1]);
    const { area, caja } = componentes([1, 0, 0, 1], 2, 2, true);
    expect(area).toEqual([0, 2]);
    expect(caja[1]).toEqual([0, 0, 1, 1]);
  });

  it('el borde de la imagen cuenta como orilla', () => {
    expect([...adentro(new Uint8Array(9).fill(1), 3, 3)]).toEqual([1, 1, 1, 1, 2, 1, 1, 1, 1]);
  });

  it('quitar lo angosto de todos los colores a la vez da lo mismo que de uno en uno', () => {
    // Discos y tiras de tres colores, unos sobre otros y hasta el borde; 255 es afuera.
    const w = 90, h = 70, e = new Uint8Array(w * h).fill(255);
    for (let k = 0; k < 40; k++) {
      const x0 = (k * 37) % w, y0 = (k * 23) % h, r = 1 + ((k * 5) % 11), tira = k % 3 === 0;
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (tira ? Math.abs(x - x0 + (y - y0) / 2) < r / 4 : Math.hypot(x - x0, y - y0) < r) e[y * w + x] = k % 4 === 3 ? 255 : k % 4;
    }
    const radios = [1.3, 2.2, 3.4], juntos = abrirColores(e, w, h, (c) => radios[c]!);
    for (const c of [0, 1, 2]) {
      const suyo = e.map((v) => (v === c ? 1 : 0)), solo = abrir(suyo, w, h, radios[c]!);
      expect(solo.some((v) => v) && solo.some((v, i) => suyo[i] && !v)).toBe(true); // hay de los dos: que se queda y que se va
      expect(Buffer.compare(juntos.map((v, i) => v & suyo[i]!), solo)).toBe(0);
    }
  });

  it('una línea gruesa se adelgaza y se recorre completa; una cerrada vuelve a donde empezó', () => {
    const w = 80, h = 60, aro = new Uint8Array(w * h), cruz = new Uint8Array(w * h);
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        if (Math.abs(Math.hypot(x - 40, y - 30) - 20) < 2) aro[y * w + x] = 1;
        if ((Math.abs(x - 40) < 2 && y > 5 && y < 55) || (Math.abs(y - 30) < 2 && x > 5 && x < 75)) cruz[y * w + x] = 1;
      }
    const uno = caminos(esqueleto(aro, w, h), w, h);
    expect(uno.length).toBe(1);
    expect(uno[0]![0]).toEqual(uno[0]!.at(-1));
    expect(uno[0]!.every(([x, y]) => Math.abs(Math.hypot(x - 40, y - 30) - 20) < 2)).toBe(true);
    // En el cruce sigue derecho: una raya completa y la otra en dos.
    const largos = caminos(esqueleto(cruz, w, h), w, h).map((c) => c.length).filter((l) => l > 5).sort((a, b) => b - a);
    expect(largos[0]).toBeGreaterThan(44);
    expect(largos.reduce((a, b) => a + b)).toBeGreaterThan(105);
  });

  it('cambiar de tamaño y desenfocar conservan el promedio', () => {
    const a = Float32Array.from({ length: 12 * 10 }, (_, i) => (i * 37) % 11), media = (v: Float32Array) => v.reduce((s, x) => s + x, 0) / v.length;
    expect(media(ajustar(a, 12, 10, 5, 4))).toBeCloseTo(media(a), 3);
    expect(media(desenfocar(new Float32Array(400).fill(3), 20, 20, 4))).toBeCloseTo(3, 4);
  });
});

describe('preparar una imagen', () => {
  it('quita solo el fondo blanco y deja el blanco de adentro', () => {
    const p = preparar(dona(BLANCO), REGLAS);
    expect(p.fondo).toBe('orilla');
    expect(pixel(p.color, 1, 1)[3]).toBe(0);
    expect(enMedio(p.color)).toEqual(BLANCO);
  });

  it('también quita el blanco de los huecos, o deja todo, si se pide', () => {
    expect(enMedio(preparar(dona(BLANCO), REGLAS, 'todo').color)[3]).toBe(0);
    const p = preparar(dona(BLANCO), REGLAS, 'dejar');
    expect(p.fondo).toBe('dejar');
    expect(p.medida[0] / p.medida[1]).toBeCloseTo(200 / 160, 1); // sin recortar
  });

  it('un fondo oscuro no se quita solo, pero se puede', () => {
    const negro: RGBA = [10, 10, 12, 255];
    expect(preparar(dona(negro), REGLAS).fondo).toBe('dejar');
    expect(pixel(preparar(dona(negro), REGLAS, 'orilla').color, 1, 1)[3]).toBe(0);
  });

  it('no queda un filo claro donde el dibujo venía mezclado con el blanco', () => {
    const d = pinta(200, 160, (x, y) => {
      const k = Math.max(0, Math.min(1, 60 - Math.hypot(x - 100, y - 80) + 0.5));
      return [255 - 55 * k, 255 - 235 * k, 255 - 225 * k, 255];
    });
    const { color } = preparar(d, REGLAS);
    for (let x = 0; x < color.ancho; x++) {
      const [, g, , a] = pixel(color, x, color.alto >> 1);
      if (a > 20) expect(g).toBeLessThan(60);
    }
  });

  it('una foto o una imagen ya recortada no traen fondo que quitar', () => {
    expect(preparar(pinta(80, 60, (x, y) => [x * 3, y * 4, 120, 255]), REGLAS).fondo).toBeNull();
    expect(preparar(dona(NADA), REGLAS).fondo).toBeNull();
  });

  it('un escudo recortado al ras también suelta el blanco de sus esquinas', () => {
    const p = preparar(pinta(200, 200, (x, y) => (Math.hypot(x - 99.5, y - 99.5) < 100 ? ROJO : BLANCO)), REGLAS);
    expect(p.fondo).toBe('orilla');
    expect(pixel(p.color, 6, 6)[3]).toBe(0);
    expect(enMedio(p.color)).toEqual(ROJO);
  });

  it('si el blanco del contorno puede ser parte de una foto, no se quita solo, pero se puede', () => {
    const letras = pinta(200, 40, (x) => (x % 20 < 10 ? ROJO : BLANCO)); // un letrero recortado al ras
    expect(preparar(letras, REGLAS).fondo).toBe('dejar');
    expect(pixel(preparar(letras, REGLAS, 'orilla').color, 20, 20)[3]).toBe(0);
  });

  it('a una insignia que llena su cuadro sólo le quita el papel de las esquinas', () => {
    const insignia = (papel: RGBA, dibujo: RGBA) => pinta(200, 200, (x, y) => (Math.hypot(Math.max(0, Math.abs(x - 99.5) - 88), Math.max(0, Math.abs(y - 99.5) - 88)) < 12 ? dibujo : papel));
    const { color, fondo } = preparar(insignia(BLANCO, ROJO), REGLAS);
    expect([fondo, pixel(color, 5, 5)[3], enMedio(color)]).toEqual(['orilla', 0, ROJO]);
    // Si el papel no es blanco se ofrece, y lo que se quita es el papel, no la insignia.
    expect(preparar(insignia(ROJO, BLANCO), REGLAS).fondo).toBe('dejar');
    const otra = preparar(insignia(ROJO, BLANCO), REGLAS, 'orilla').color;
    expect([pixel(otra, 5, 5)[3], enMedio(otra)]).toEqual([0, BLANCO]);
  });

  it('en la foto de una hoja, el papel se quita aunque la luz no sea pareja', () => {
    const hoja = (claro: number, oscuro: number) => pinta(200, 160, (x, y) => {
      const v = Math.round(claro - ((claro - oscuro) * x) / 199);
      return Math.hypot(x - 100, y - 80) < 60 ? ROJO : [v, v, v, 255];
    });
    for (const [claro, oscuro] of [[250, 208], [238, 205]] as const) { // la segunda, con poca luz: la mitad del papel sale gris
      const p = preparar(hoja(claro, oscuro), REGLAS);
      expect(p.fondo).toBe('orilla');
      expect([pixel(p.color, 2, 2)[3], pixel(p.color, p.color.ancho - 3, 2)[3]]).toEqual([0, 0]);
    }
  });

  it('una bandera conserva sus cuadros blancos, pero se pueden quitar', () => {
    const bandera = pinta(210, 140, (x, y) => (Math.abs(x - 105) < 14 || Math.abs(y - 70) < 14 ? ROJO : BLANCO));
    const p = preparar(bandera, REGLAS);
    expect(p.fondo).toBe('dejar');
    expect(pixel(p.color, 5, 5)).toEqual(BLANCO);
    expect(pixel(preparar(bandera, REGLAS, 'orilla').color, 5, 5)[3]).toBe(0);
  });

  it('un fondo de color vivo no se quita solo', () => {
    expect(preparar(dona([255, 236, 0, 255]), REGLAS).fondo).toBe('dejar');
  });

  it('quitar el fondo respeta un contorno fino de otro color', () => {
    const negro: RGBA = [15, 15, 15, 255];
    const { color } = preparar(pinta(200, 200, (x, y) => {
      const r = Math.hypot(x - 100, y - 100);
      return r < 70 ? negro : r < 73 ? ROJO : BLANCO;
    }), REGLAS);
    const fila = Array.from({ length: color.ancho }, (_, x) => pixel(color, x, color.alto >> 1)).filter((p) => p[3] > 200);
    expect(fila.slice(0, 2)).toEqual([ROJO, ROJO]);
    expect(fila.slice(-2)).toEqual([ROJO, ROJO]);
  });

  it('una sombra suave conserva su color', () => {
    const { color } = preparar(pinta(200, 200, (x, y) => {
      const r = Math.hypot(x - 100, y - 100);
      return r < 60 ? BLANCO : r < 90 ? [0, 0, 0, 40] : NADA;
    }), REGLAS);
    const u = color.ancho / 200;
    expect(pixel(color, Math.round(20 * u), color.alto >> 1).slice(0, 3)).toEqual([0, 0, 0]);
  });

  it('un cuadro liso no desaparece al quitarle el fondo', () => {
    const p = preparar(pinta(60, 60, () => BLANCO), REGLAS);
    expect(p.fondo).toBe('dejar');
    expect(enMedio(p.color)).toEqual(BLANCO);
  });

  it('una imagen vacía da un error que se puede enseñar', () => {
    expect(() => preparar(pinta(20, 20, () => NADA), REGLAS)).toThrow(ErrorDeImagen);
  });

  it('una marca de agua se vuelve opaca; las partes a medias de un dibujo opaco se respetan', () => {
    const disco = (medio: number, orilla: number) => pinta(100, 100, (x, y) => {
      const r = Math.hypot(x - 50, y - 50);
      return r < 25 ? [200, 20, 30, medio] : r < 40 ? [200, 20, 30, orilla] : NADA;
    });
    const agua = preparar(disco(90, 45), REGLAS).color, opaco = preparar(disco(255, 90), REGLAS).color;
    expect(enMedio(agua)).toEqual(ROJO);
    expect(pixel(agua, agua.ancho >> 1, 8)[3]).toBeCloseTo(127, -1);
    expect(pixel(opaco, opaco.ancho >> 1, 8)[3]).toBe(90);
  });

  it('recorta lo que sobra y todos ocupan lo mismo, sin pasarse de largo', () => {
    const cuadro = preparar(pinta(300, 300, (x, y) => (x > 99 && x < 200 && y > 99 && y < 200 ? ROJO : NADA)), REGLAS).medida;
    expect(cuadro[0]).toBeCloseTo(2, 0);
    expect(cuadro[1]).toBeCloseTo(cuadro[0], 5);
    const tira = preparar(pinta(400, 10, () => ROJO), REGLAS).medida;
    expect(tira[0]).toBeGreaterThan(4.9);
    expect(tira[0]).toBeLessThan(5.2);
    expect(tira[1]).toBeLessThan(0.3);
  });

  it('una imagen grande se reduce y su miniatura cabe en la lista', () => {
    const p = preparar(pinta(1600, 1600, () => ROJO), REGLAS, 'dejar');
    expect(p.color.ancho * p.color.alto).toBeLessThanOrEqual(1024 * 1024 * 1.01);
    expect(Math.max(p.chico.ancho, p.chico.alto)).toBeLessThanOrEqual(144);
  });
});

describe('colores de una imagen', () => {
  it('un detalle chico conserva su color, aunque casi todo sea orilla suavizada', () => {
    const colores = paleta(pinta(60, 60, (x, y) => {
      const k = Math.max(0, Math.min(1, (8 - Math.hypot(x - 30, y - 30)) / 4)); // rojo que se funde en negro
      return [10 + 200 * k, 10 + 20 * k, 10 + 20 * k, 255];
    }));
    expect(Math.max(...colores.map((c) => c[0]))).toBeGreaterThan(200);
  });

  it('un punto de otro color en un escudo lleva su propio hilo', () => {
    const borde = (d: number) => Math.max(0, Math.min(1, d + 0.5)), mezcla = (a: number[], b: number[], k: number) => a.map((v, i) => v + (b[i]! - v) * k);
    for (const punto of [[214, 20, 28], [10, 130, 60]]) {
      const colores = paleta(pinta(240, 240, (x, y) => {
        const r = Math.hypot(x - 120, y - 120), [cr, cg, cb] = mezcla(mezcla([18, 38, 110], [255, 255, 255], borde(90 - r)), punto, borde(6 - Math.hypot(x - 120, y - 170)));
        return [cr!, cg!, cb!, r < 118 ? 255 : 0];
      }));
      expect(Math.min(...colores.map((c) => lejania(c, punto)))).toBeLessThan(25);
    }
  });

  it('de un degradado toma el centro de cada parte, no una punta', () => {
    const colores = paleta(pinta(256, 40, (x) => [x, x, x, 255]));
    const grises = colores.map((c) => c[0]).sort((a, b) => a - b), pasos = grises.slice(1).map((v, i) => v - grises[i]!);
    expect(Math.max(...pasos) / Math.min(...pasos)).toBeLessThan(2.2);
  });
});

describe('pintar con un solo color', () => {
  const NEGRO: RGBA = [15, 15, 15, 255], AZUL: RGBA = [20, 40, 150, 255], ORO: RGBA = [220, 170, 40, 255];
  /** Opacidad, con una sola tinta, en cada punto que se pregunta. */
  const conTinta = (d: Dibujo, ...puntos: [number, number][]) => {
    const t = elegirTinta(d);
    expect(t).not.toBeNull();
    const s = pintarTono(d, t!);
    return puntos.map(([x, y]) => (pixel(s, x, y)[3] > 200 ? 1 : pixel(s, x, y)[3] < 55 ? 0 : 0.5));
  };

  it('en un escudo se pintan el aro y las letras, y el centro deja ver la piel', () => {
    const escudo = (aro: RGBA, centro: RGBA, letra: RGBA) => pinta(200, 200, (x, y) => {
      const r = Math.hypot(x - 100, y - 100);
      return r > 95 ? NADA : r > 75 ? aro : x > 85 && x < 115 && y > 70 && y < 130 ? letra : centro;
    });
    expect(conTinta(escudo(ROJO, BLANCO, NEGRO), [12, 100], [50, 100], [100, 100])).toEqual([1, 0, 1]);
    expect(conTinta(escudo(BLANCO, NEGRO, BLANCO), [12, 100], [50, 100], [100, 100])).toEqual([1, 0, 1]);
    expect(conTinta(escudo(ORO, ROJO, BLANCO), [12, 100], [50, 100], [100, 100])).toEqual([1, 0, 1]);
  });

  it('dos palabras de distinto color se pintan las dos', () => {
    expect(conTinta(pinta(200, 60, (x, y) => (y < 10 || y > 50 || x % 100 > 80 ? NADA : x < 100 ? ROJO : AZUL)), [40, 30], [140, 30])).toEqual([1, 1]);
  });

  it('un degradado no se corta en franjas', () => {
    expect(conTinta(pinta(240, 80, (x) => [255 - x, 20 + x * 0.6, 40, 255]), [10, 40], [80, 40], [160, 40], [230, 40])).toEqual([1, 1, 1, 1]);
  });

  it('lo que ya es de un solo color se queda como está', () => {
    expect(elegirTinta(dona(NADA))).toBeNull();
    expect(preparar(dona(BLANCO), REGLAS, 'todo').tono).toBeNull();
    expect(preparar(dona(BLANCO), REGLAS).chicoTono).not.toBeNull();
  });
});

describe('archivos y texto', () => {
  const bytes = (...b: (number | string)[]) => new Uint8Array(b.flatMap((x) => (typeof x === 'number' ? [x] : [...new TextEncoder().encode(x)])));

  it('reconoce la imagen por su contenido, no por su nombre', () => {
    expect(tipoDeImagen(bytes(0x89, 'PNG\r\n'))).toBe('image/png');
    expect(tipoDeImagen(bytes(0xff, 0xd8, 0xff, 0xe0))).toBe('image/jpeg');
    expect(tipoDeImagen(bytes('RIFF1234WEBPVP8 '))).toBe('image/webp');
    expect(tipoDeImagen(bytes('\uFEFF<?xml version="1.0"?>\n<!-- hecho a mano -->\n<svg xmlns="http://www.w3.org/2000/svg">'))).toBe('image/svg+xml');
    expect(tipoDeImagen(bytes('<svg:svg xmlns:svg="http://www.w3.org/2000/svg">'))).toBe('image/svg+xml');
    const corel = [...'\uFEFF<?xml version="1.0" encoding="UTF-16"?><svg>'].flatMap((c) => [c.charCodeAt(0) & 255, c.charCodeAt(0) >> 8]);
    expect(tipoDeImagen(new Uint8Array(corel))).toBe('image/svg+xml');
    for (const no of ['', 'hola', '<html><body>svg</body></html>', '%PDF-1.7', 'GIF89a']) expect(tipoDeImagen(bytes(no))).toBeNull();
  });

  it('mide un SVG por su viewBox o por sus medidas', () => {
    expect(hojaDeSvg('0 0 120 80', '100%', null)).toEqual([0, 0, 120, 80]);
    expect(hojaDeSvg('-10,5,120,80', null, null)).toEqual([-10, 5, 120, 80]);
    expect(hojaDeSvg(null, '40', '20px')).toEqual([0, 0, 40, 20]);
    expect(hojaDeSvg(null, '2in', '25.4mm')).toEqual([0, 0, 192, 96]);
    for (const [v, w, h] of [['0 0 0 80', '100%', '100%'], ['0 0 x 80', null, null], [null, '40', null], [null, '40vw', '20vw']] as const) expect(hojaDeSvg(v, w, h)).toBeNull();
  });

  it('un logo chico en una hoja grande se vuelve a leer de cerca', () => {
    expect(acercar([700, 700, 100, 60], 1600, 1600)).toEqual([692, 692, 116, 76]);
    expect(acercar([100, 100, 1400, 900], 1600, 1200)).toBeNull(); // ya casi la llena
    expect(acercar([0, 700, 100, 60], 1600, 1600)).toBeNull(); // toca la orilla: no se sabría qué es fondo
  });

  it('el texto sólo lleva signos que traen todas las letras del catálogo', () => {
    expect(limpiarTexto('Iván «Peña»\n🥊 №1 日本')).toBe('Iván «Peña»  1 ');
    expect(limpiarTexto('n\u0303andu\u0301')).toBe('ñandú');
    expect(limpiarTexto('x'.repeat(99))).toHaveLength(LARGO_MAXIMO);
  });
});
