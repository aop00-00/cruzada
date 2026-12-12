import { describe, expect, it } from 'vitest';
import { bordeDeZona, construirMapaZonas, mascarasSuaves } from '../../src/engine/zoneMasks';

const ZONAS = [
  { id: 'a', colorId: '#FF0000' },
  { id: 'b', colorId: '#00FF00' },
];

/** Imagen w×h: mitad izquierda zona a, derecha zona b; última fila transparente. */
function imagen(w: number, h: number, variacion = 0) {
  const d = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const o = (y * w + x) * 4;
    if (y === h - 1) continue;
    if (x < w / 2) d.set([255 - variacion, variacion, 0, 255], o);
    else d.set([variacion, 255 - variacion, 0, 255], o);
  }
  return d;
}

describe('construirMapaZonas', () => {
  it('asigna cada píxel a su zona y calcula cajas y áreas', () => {
    const m = construirMapaZonas(imagen(8, 4), 8, 4, ZONAS);
    expect(m.indice[0]).toBe(1);
    expect(m.indice[7]).toBe(2);
    expect(m.indice[3 * 8]).toBe(0); // fila transparente
    expect(m.cajas[0]).toEqual({ x: 0, y: 0, ancho: 4, alto: 3 });
    expect(m.cajas[1]).toEqual({ x: 4, y: 0, ancho: 4, alto: 3 });
    expect(m.areas).toEqual([12, 12]);
  });

  it('tolera variaciones de color por compresión', () => {
    const m = construirMapaZonas(imagen(8, 4, 20), 8, 4, ZONAS);
    expect(m.areas).toEqual([12, 12]);
  });

  it('ignora colores que no son de ninguna zona', () => {
    const d = new Uint8ClampedArray([0, 0, 255, 255, 255, 0, 0, 255]);
    const m = construirMapaZonas(d, 2, 1, ZONAS);
    expect(Array.from(m.indice)).toEqual([0, 1]);
    expect(m.cajas[1]).toBeNull();
  });

  it('acepta cualquier número de zonas', () => {
    const muchas = Array.from({ length: 40 }, (_, i) => ({ id: `z${i}`, colorId: `#${(i * 6).toString(16).padStart(2, '0')}0000` }));
    const d = new Uint8ClampedArray([39 * 6, 0, 0, 255]);
    const m = construirMapaZonas(d, 1, 1, muchas, 2);
    expect(m.zonas[m.indice[0]! - 1]).toBe('z39');
  });
});

describe('mascarasSuaves', () => {
  it('las máscaras vecinas suman 255 en la costura (sin líneas)', () => {
    const w = 8, h = 4;
    const m = construirMapaZonas(imagen(w, h), w, h, ZONAS);
    const exterior = new Uint8Array(w * h);
    for (let x = 0; x < w; x++) exterior[(h - 1) * w + x] = 1;
    const [ma, mb] = mascarasSuaves(m, exterior);
    const alfa = (mask: typeof ma, x: number, y: number) => {
      const lx = x - mask!.caja.x, ly = y - mask!.caja.y;
      if (lx < 0 || ly < 0 || lx >= mask!.caja.ancho || ly >= mask!.caja.alto) return 0;
      return mask!.alfa[ly * mask!.caja.ancho + lx]!;
    };
    for (const x of [2, 3, 4, 5]) {
      const suma = alfa(ma, x, 1) + alfa(mb, x, 1);
      expect(Math.abs(suma - 255)).toBeLessThanOrEqual(1);
    }
    // borde suavizado: en la costura la zona a no está al 100 %
    expect(alfa(ma, 3, 1)).toBeLessThan(255);
    expect(alfa(ma, 1, 1)).toBe(255);
    // contorno exterior difuminado
    expect(alfa(ma, 1, 2)).toBeLessThan(255);
  });
});

describe('bordeDeZona', () => {
  it('marca sólo el contorno', () => {
    const m = construirMapaZonas(imagen(8, 4), 8, 4, ZONAS);
    const b = bordeDeZona(m, 'a', 0)!;
    expect(b).not.toBeNull();
    const total = b.alfa.reduce((s, v) => s + (v ? 1 : 0), 0);
    expect(total).toBeGreaterThan(0);
    expect(total).toBeLessThan(12);
    expect(bordeDeZona(m, 'no-existe')).toBeNull();
  });
});
