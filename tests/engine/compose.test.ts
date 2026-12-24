import { createCanvas, loadImage } from '@napi-rs/canvas';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { RenderizadorVista } from '../../src/engine/compose';
import { cargarMolde, crearRenderizador } from '../../src/engine/loadMolde';
import type { EstilosZonas, ParametrosAcabado, Superficie } from '../../src/engine/types';
import { construirMapaZonas } from '../../src/engine/zoneMasks';
import { ColoresSchema, MaterialesSchema } from '../../src/model/catalogo';
import { crearDiseno } from '../../src/model/diseno';
import { resolverEstilos } from '../../src/model/estilos';
import type { Molde } from '../../src/model/molde';
import { fetchLocal, plataformaNode, RAIZ } from '../helpers/plataformaNode';

const MATE0: ParametrosAcabado = { brillo: 0, contrasteSombra: 0, tinteBrillo: 0, gradiente: 0 };

function pixel(c: Superficie, x: number, y: number) {
  return Array.from(c.getContext('2d')!.getImageData(x, y, 1, 1).data);
}

/** Guante sintético 40×20: zona a (izq.) y b (der.); shading gris 50 %; brillo blanco en la columna 5. */
function guanteSintetico() {
  const w = 40, h = 20;
  const z = new Uint8ClampedArray(w * h * 4);
  for (let p = 0; p < w * h; p++) z.set(p % w < 20 ? [255, 0, 0, 255] : [0, 255, 0, 255], p * 4);
  const mapa = construirMapaZonas(z, w, h, [{ id: 'a', colorId: '#FF0000' }, { id: 'b', colorId: '#00FF00' }]);
  const shading = createCanvas(w, h); const sctx = shading.getContext('2d');
  sctx.fillStyle = 'rgb(128,128,128)'; sctx.fillRect(0, 0, w, h);
  const highlights = createCanvas(w, h); const hctx = highlights.getContext('2d');
  hctx.fillStyle = '#000'; hctx.fillRect(0, 0, w, h); hctx.fillStyle = '#fff'; hctx.fillRect(5, 0, 1, h);
  const fixed = createCanvas(w, h);
  fixed.getContext('2d').fillStyle = '#0000FF'; fixed.getContext('2d').fillRect(35, 0, 1, 1);
  return new RenderizadorVista(
    plataformaNode,
    { shading: shading as unknown as CanvasImageSource, highlights: highlights as unknown as CanvasImageSource, fixed: fixed as unknown as CanvasImageSource },
    mapa,
  );
}

describe('composición (guante sintético)', () => {
  it('color × shading conserva el volumen', () => {
    const r = guanteSintetico();
    const out = r.render({ a: { color: '#FF0000', acabado: MATE0 }, b: { color: '#FFFFFF', acabado: MATE0 } });
    const [ra, ga, ba] = pixel(out, 10, 10);
    expect(ra).toBeGreaterThan(120); expect(ra).toBeLessThan(136);
    expect(ga).toBeLessThan(4); expect(ba).toBeLessThan(4);
    const [rb, gb, bb] = pixel(out, 30, 10);
    for (const v of [rb, gb, bb]) { expect(v).toBeGreaterThan(120); expect(v).toBeLessThan(136); }
  });

  it('la costura entre zonas no se aclara ni se oscurece', () => {
    const r = guanteSintetico();
    const out = r.render({ a: { color: '#808080', acabado: MATE0 }, b: { color: '#808080', acabado: MATE0 } });
    for (const x of [18, 19, 20, 21]) {
      const [rr, , , a] = pixel(out, x, 10);
      expect(a).toBe(255);
      expect(Math.abs(rr! - pixel(out, 10, 10)[0]!)).toBeLessThanOrEqual(3);
    }
  });

  it('el brillo depende del acabado', () => {
    const r = guanteSintetico();
    const lum = (brillo: number) => pixel(r.render({ a: { color: '#C8102E', acabado: { ...MATE0, brillo } } }), 5, 10)[1]!;
    const mate = lum(0.15), brillante = lum(0.6), charol = lum(1);
    expect(mate).toBeLessThan(brillante);
    expect(brillante).toBeLessThan(charol);
    // fuera de la franja de brillo no cambia
    const sinBrillo = pixel(r.render({ a: { color: '#C8102E', acabado: MATE0 } }), 10, 10);
    expect(pixel(r.render({ a: { color: '#C8102E', acabado: { ...MATE0, brillo: 1 } } }), 10, 10)).toEqual(sinBrillo);
  });

  it('el charol oscurece las sombras (contraste extra)', () => {
    const r = guanteSintetico();
    const normal = pixel(r.render({ a: { color: '#FFFFFF', acabado: MATE0 } }), 10, 10)[0]!;
    const charol = pixel(r.render({ a: { color: '#FFFFFF', acabado: { ...MATE0, contrasteSombra: 1 } } }), 10, 10)[0]!;
    expect(charol).toBeLessThan(normal - 30);
  });

  it('el metálico tiñe el brillo con el color de la zona', () => {
    const r = guanteSintetico();
    const [rr, gg] = pixel(r.render({ a: { color: '#FF0000', acabado: { ...MATE0, brillo: 1, tinteBrillo: 1 } } }), 5, 10);
    expect(rr).toBeGreaterThan(200);
    expect(gg).toBeLessThan(10);
  });

  it('las capas fijas quedan encima', () => {
    const r = guanteSintetico();
    expect(pixel(r.render({}), 35, 0).slice(0, 3)).toEqual([0, 0, 255]);
  });

  it('liberar deja los canvas en 0', () => {
    const r = guanteSintetico();
    r.liberar();
    expect(() => r.render({})).toThrow();
  });
});

/**
 * Comparación con una imagen de referencia del molde real. Si la referencia no
 * existe se genera (primera ejecución) y se guarda en tests/fixtures/.
 * Para regenerarla a propósito: borrar el archivo y correr las pruebas.
 */
describe('composición del molde de agujeta', () => {
  let molde: Molde;
  let estilos: EstilosZonas;

  beforeAll(async () => {
    molde = await cargarMolde('/moldes/agujeta', fetchLocal);
    const catalogo = {
      colores: ColoresSchema.parse(JSON.parse(readFileSync(join(RAIZ, 'public/catalogo/colores.json'), 'utf8'))),
      materiales: MaterialesSchema.parse(JSON.parse(readFileSync(join(RAIZ, 'public/catalogo/materiales.json'), 'utf8'))),
    };
    const d = crearDiseno(molde, catalogo);
    d.zonas['dorso']!.colorId = 'rojo-ferrari';
    d.zonas['muneca']!.colorId = 'azul-marino';
    d.zonas['palma-derecha']!.colorId = 'oro';
    d.zonas['palma-derecha']!.acabadoId = 'metalico';
    d.zonas['pulgar-exterior']!.acabadoId = 'brillante';
    estilos = resolverEstilos(d, molde, catalogo);
  });

  for (const vista of ['dorso', 'palma'] as const) {
    it(`${vista} coincide con la referencia`, async () => {
      const r = await crearRenderizador(plataformaNode, molde, '/moldes/agujeta', vista);
      const out = r.render(estilos);
      const actual = out.getContext('2d')!.getImageData(0, 0, out.width, out.height).data;
      const archivo = join(RAIZ, `tests/fixtures/referencia-${vista}.png`);
      if (!existsSync(archivo)) {
        mkdirSync(join(RAIZ, 'tests/fixtures'), { recursive: true });
        writeFileSync(archivo, (out as unknown as { toBuffer(t: string): Buffer }).toBuffer('image/png'));
        console.warn(`Referencia creada: ${archivo}`);
        return;
      }
      const ref = await loadImage(readFileSync(archivo));
      expect([ref.width, ref.height]).toEqual([out.width, out.height]);
      const rc = createCanvas(ref.width, ref.height); rc.getContext('2d').drawImage(ref, 0, 0);
      const esperado = rc.getContext('2d').getImageData(0, 0, ref.width, ref.height).data;
      let distintos = 0;
      for (let i = 0; i < actual.length; i += 4) {
        const d = Math.max(Math.abs(actual[i]! - esperado[i]!), Math.abs(actual[i + 1]! - esperado[i + 1]!), Math.abs(actual[i + 2]! - esperado[i + 2]!), Math.abs(actual[i + 3]! - esperado[i + 3]!));
        if (d > 12) distintos++;
      }
      expect(distintos / (actual.length / 4)).toBeLessThan(0.002);
    });
  }

  it('un cambio de color tarda poco (referencia en Node, no en celular)', async () => {
    const r = await crearRenderizador(plataformaNode, molde, '/moldes/agujeta', 'palma');
    r.render(estilos);
    const tiempos: number[] = [];
    for (const hex of ['#112233', '#445566', '#778899', '#AABBCC', '#DDEEFF']) {
      r.render({ ...estilos, dorso: { ...estilos['dorso']!, color: hex } });
      tiempos.push(r.ultimoTiempoMs);
    }
    const prom = tiempos.reduce((a, b) => a + b) / tiempos.length;
    console.info(`Composición palma 1024 px en Node: ${prom.toFixed(1)} ms promedio`);
    expect(prom).toBeLessThan(200);
  });
});
