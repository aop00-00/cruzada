import { beforeAll, describe, expect, it } from 'vitest';
import { bordar, type Bordado } from '../../src/arte/bordado';
import { ALCANCE, relieve } from '../../src/arte/relieve';
import type { Dibujo } from '../../src/engine3d/tipos';
import { pinta, pixel, type RGBA } from '../helpers/dibujos';

const NADA: RGBA = [0, 0, 0, 0], ROJO: RGBA = [200, 20, 30, 255], BLANCO: RGBA = [250, 250, 250, 255], AZUL: RGBA = [20, 40, 140, 255], NEGRO: RGBA = [10, 10, 10, 255], CLARO: RGBA = [138, 148, 198, 255];

describe('relieve', () => {
  const d = pinta(200, 100, (x, y) => (x >= 50 && x < 150 && y >= 25 && y < 75 ? (x < 100 ? AZUL : BLANCO) : NADA));
  const r = relieve(d, [2, 1]), en = (x: number, y: number) => pixel(r, Math.round((x / 2) * r.ancho), Math.round(y * r.alto));

  it('mide la distancia al borde: media escala justo en él', () => {
    expect(en(0.5, 0.5)[0]).toBeGreaterThan(118);
    expect(en(0.5, 0.5)[0]).toBeLessThan(138);
    const adentro = en(0.6, 0.5)[0], afuera = en(0.4, 0.5)[0];
    expect((adentro / 255 - 0.5) * 2 * ALCANCE).toBeCloseTo(0.1, 1);
    expect((0.5 - afuera / 255) * 2 * ALCANCE).toBeCloseTo(0.1, 1);
  });

  it('lo claro sobresale de lo oscuro; de un solo color queda parejo', () => {
    expect(en(1.25, 0.5)[1]).toBeGreaterThan(245);
    expect(en(0.75, 0.5)[1]).toBeLessThan(10);
    const liso = relieve(pinta(80, 80, () => ROJO), [1, 1]);
    expect(pixel(liso, liso.ancho >> 1, liso.alto >> 1)[1]).toBe(255);
  });
});

/** Hacia dónde se inclinan los hilos en una franja: x (hilos parados) contra y (hilos acostados). */
function inclinacion({ puntadas: p }: Bordado, x0: number, y0: number, x1: number, y1: number) {
  let x = 0, y = 0;
  for (let j = Math.round(y0 * p.alto); j < y1 * p.alto; j++)
    for (let i = Math.round(x0 * p.ancho); i < x1 * p.ancho; i++) {
      const [r, g] = pixel(p, i, j);
      x += (r / 255 - 0.5) ** 2;
      y += (g / 255 - 0.5) ** 2;
    }
  return { x, y };
}

/** Qué parte de una franja tiene los hilos en diagonal, ni parados ni acostados. */
function diagonales({ puntadas: p }: Bordado, x0: number, y0: number, x1: number, y1: number) {
  const lado = Math.round(p.ancho / 44);
  let malos = 0, todos = 0;
  for (let y = Math.round(y0 * p.alto); y + lado < y1 * p.alto; y += 3)
    for (let x = Math.round(x0 * p.ancho); x + lado < x1 * p.ancho; x += 3) {
      let xx = 0, yy = 0, xy = 0;
      for (let j = 0; j < lado; j++)
        for (let i = 0; i < lado; i++) {
          const [r, g] = pixel(p, x + i, y + j), a = r / 255 - 0.5, b = g / 255 - 0.5;
          xx += a * a;
          yy += b * b;
          xy += a * b;
        }
      const grados = (Math.abs(Math.atan2(2 * xy, xx - yy)) * 90) / Math.PI, parejo = Math.hypot(2 * xy, xx - yy) / (xx + yy + 1e-9);
      todos++;
      if (parejo > 0.35 && grados > 25 && grados < 65) malos++;
    }
  return malos / todos;
}

describe('bordado', () => {
  // Placa azul con un círculo rojo pegado a la orilla de abajo y una raya blanca más fina que un hilo.
  const placa: Dibujo = pinta(400, 300, (x, y) => (Math.hypot(x - 200, y - 235) < 42 ? ROJO : y >= 60 && y < 64 && x > 80 && x < 320 ? BLANCO : AZUL));
  let b: Bordado;
  beforeAll(() => { b = bordar(placa, [2, 1.5]); });
  const color = (x: number, y: number) => pixel(b.color, Math.round(x * b.color.ancho), Math.round(y * b.color.alto));

  it('cubre todo el dibujo con hilo de su color', () => {
    let cubiertos = 0, total = 0;
    for (let y = 0; y < b.color.alto; y++)
      for (let x = 0; x < b.color.ancho; x++) {
        total++;
        if (pixel(b.puntadas, x, y)[2] > 40) cubiertos++;
      }
    expect(cubiertos / total).toBeGreaterThan(0.9);
    const [r, g, z] = color(0.2, 0.6);
    expect(z).toBeGreaterThan(2 * Math.max(r, g));
    expect(color(0.5, 235 / 300)[0]).toBeGreaterThan(150);
  });

  it('una raya más fina que el hilo no se pierde', () => {
    let blancos = 0;
    for (let x = 0.25; x < 0.75; x += 0.02) if (color(x, 62 / 300)[0] > 150) blancos++;
    expect(blancos).toBeGreaterThan(20);
  });

  it('el contorno fino de un dibujo se cose completo con un hilo a lo largo', () => {
    // Un óvalo blanco con contorno negro de 3 px y una raya del mismo grueso adentro, como los dibujos de línea.
    const radio = (x: number, y: number) => Math.hypot((x - 300) / 260, (y - 250) / 210), linea = (x: number, y: number) => Math.abs(radio(x, y) - 0.99) < 0.0067 || (Math.abs(y - 250) < 1.5 && Math.abs(x - 300) < 150);
    const { color, puntadas } = bordar(pinta(600, 500, (x, y) => (linea(x, y) ? NEGRO : radio(x, y) < 0.99 ? BLANCO : NADA)), [2.1, 1.75]), k = color.ancho / 600;
    let bien = 0, total = 0;
    const mira = (x: number, y: number) => {
      const p = pixel(color, Math.round(x * k), Math.round(y * k)), hilo = pixel(puntadas, Math.round(x * k), Math.round(y * k))[2];
      total++;
      if (p[0] < 90 && p[3] > 200 && hilo > 20) bien++;
    };
    for (let a = 0; a < 6.28; a += 0.02) mira(300 + 257.4 * Math.cos(a), 250 + 207.9 * Math.sin(a));
    for (let x = 160; x < 440; x += 4) mira(x, 250);
    expect(bien / total).toBeGreaterThan(0.95);
  });

  it('el filo de un píxel que le quedó del fondo que tenía no se cose como contorno', () => {
    const disco = (x: number, y: number) => Math.hypot(x - 100, y - 100), { color } = bordar(pinta(200, 200, (x, y) => (disco(x, y) < 80 ? AZUL : disco(x, y) < 81 ? CLARO : NADA)), [2, 2]);
    let claros = 0;
    for (let a = 0; a < 6.28; a += 0.02) for (const r of [79, 80, 80.5]) if (pixel(color, Math.round((100 + r * Math.cos(a)) * (color.ancho / 200)), Math.round((100 + r * Math.sin(a)) * (color.alto / 200)))[0] > 90) claros++;
    expect(claros).toBeLessThan(10);
  });

  it('las letras se bordan encima de una franja satinada: ni las tapa ni engordan', () => {
    const letra = (x: number, y: number) => y >= 20 && y < 60 && x >= 40 && x < 360 && x % 40 < 10;
    const franja = bordar(pinta(400, 80, (x, y) => (letra(x, y) ? BLANCO : ROJO)), [2, 0.4]).color, k = franja.ancho / 400;
    let suyos = 0, bien = 0, blancos = 0;
    for (let y = 0; y < franja.alto; y++)
      for (let x = 0; x < franja.ancho; x++) {
        const blanco = pixel(franja, x, y)[1] > 130;
        if (blanco) blancos++;
        if (!letra(Math.floor(x / k), Math.floor(y / k))) continue;
        suyos++;
        if (blanco) bien++;
      }
    expect(bien / suyos).toBeGreaterThan(0.9);
    expect(blancos / suyos).toBeLessThan(1.6);
  });

  it('el fondo se cose de corrido alrededor de las figuras que lleva encima', () => {
    const lejos = inclinacion(b, 0.1, 0.4, 0.3, 0.6), pegado = inclinacion(b, 0.45, 0.94, 0.55, 0.985);
    expect(lejos.y).toBeGreaterThan(3 * lejos.x);
    expect(pegado.y).toBeGreaterThan(2 * pegado.x);
  });

  it('un marco angosto va satinado, de orilla a orilla', () => {
    const marco = bordar(pinta(400, 300, (x, y) => (x < 40 || x >= 360 || y < 40 || y >= 260 ? ROJO : AZUL)), [2, 1.5]);
    const arriba = inclinacion(marco, 0.3, 0.02, 0.7, 0.11), lado = inclinacion(marco, 0.02, 0.3, 0.08, 0.7);
    expect(arriba.x).toBeGreaterThan(2 * arriba.y);
    expect(lado.y).toBeGreaterThan(2 * lado.x);
  });

  it('donde un trazo se junta con otro, los hilos no quedan atravesados', () => {
    const te = bordar(pinta(400, 400, (x, y) => (y < 60 || Math.abs(x - 200) < 30 ? ROJO : NADA)), [2, 2]);
    expect(diagonales(te, 0.425, 0.01, 0.575, 0.2)).toBeLessThan(0.04);
    expect(diagonales(te, 0.44, 0.25, 0.56, 0.95)).toBeLessThan(0.01);
  });

  it('el mismo logo da siempre los mismos hilos', () => {
    const chica = pinta(60, 40, (x) => (x > 10 && x < 50 ? ROJO : NADA)), una = bordar(chica, [0.6, 0.4]), otra = bordar(chica, [0.6, 0.4]);
    expect(Buffer.compare(una.puntadas.datos, otra.puntadas.datos)).toBe(0);
    expect(Buffer.compare(una.color.datos, otra.color.datos)).toBe(0);
    expect(pixel(una.color, 1, 1)[3]).toBe(0); // afuera sigue transparente
  });
});
