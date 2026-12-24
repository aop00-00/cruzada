import { beforeAll, describe, expect, it } from 'vitest';
import { CapaDelLogo } from '../../src/engine3d/capa';
import { aLogo, curvaturaDe, dot, marcoDe } from '../../src/engine3d/colocacion';
import { SuperficiePiel, type DatosPiel } from '../../src/engine3d/superficie';
import type { Vec3 } from '../../src/engine3d/tipos';
import { modeloDelGuante, pielDelGuante } from '../helpers/pielDelGuante';

const modelo = modeloDelGuante();
let piel: DatosPiel, superficie: SuperficiePiel;

beforeAll(async () => {
  piel = await pielDelGuante(modelo);
  superficie = new SuperficiePiel(piel);
});

/** Pone un logo y separa los triángulos que caen en su caja, de frente, entre los que llevan dibujo y los que no. */
function poner(id: string, centro: Vec3, eje: Vec3, escala = 1) {
  const def = modelo.logos[id]!, pose = { centro, eje, escala, giro: 0 }, m = marcoDe(pose), curva = curvaturaDe(pose, def), capa = new CapaDelLogo();
  const [w, h] = def.medida.map((v) => v * escala) as [number, number], radio = Math.hypot(w, h) / 2 + 0.82;
  const idx = new Uint32Array(piel.idx.length), n = superficie.indicesCerca(m.c, radio, m.n, -0.55, idx);
  const puntos = (hasta: number) => {
    const r: Vec3[] = [];
    for (let i = 0; i < hasta; i += 3) {
      const c: Vec3 = [0, 0, 0], v: Vec3 = [0, 0, 0];
      for (let k = 0; k < 3; k++) for (let e = 0; e < 3; e++) { c[e]! += piel.pos[idx[i + k]! * 3 + e]! / 3; v[e]! += piel.nor[idx[i + k]! * 3 + e]! / 3; }
      const [x, y] = aLogo(c, m, curva);
      if (dot(v, m.n) > 0 && Math.abs(x) < w / 2 && Math.abs(y) < h / 2) r.push(c);
    }
    return r;
  };
  const antes = puntos(n), quedan = puntos(capa.filtrar(piel, idx, n, m, curva, radio));
  return { capa, antes, quedan };
}
/** Punto de la piel que se ve de frente a la palma. */
const enPalma = (x: number, y: number) => superficie.rayo([x, y, 30], [0, 0, -1])!.punto;

describe('qué piel lleva el logo', () => {
  it('en su lugar original no se pierde nada', () => {
    for (const [id, l] of Object.entries(modelo.logos)) {
      const { antes, quedan, capa } = poner(id, l.centro, l.eje);
      expect(quedan.length, id).toBeGreaterThan(antes.length * 0.995);
      expect(capa.lleva(l.centro), id).toBe(true);
    }
  });

  it('el caballero agrandado en el dorso no aparece debajo del cojín de la palma', () => {
    const { centro, eje } = modelo.logos.caballero!;
    const { antes, quedan } = poner('caballero', centro, eje, 1.3);
    expect(antes.some((p) => p[2] > 1)).toBe(true); // sin el filtro sí se imprimía del otro lado
    expect(quedan.filter((p) => p[2] > 1)).toEqual([]);
  });

  it('en la orilla del cojín se acaba en el pliegue, no sigue en la base del pulgar', () => {
    const pulgar = enPalma(2.8, 10.3);
    const { capa, quedan, antes } = poner('arco', [1.2, 10.6, 2.73], [0, 0, 1]);
    expect(capa.lleva([1.2, 10.6, 2.73])).toBe(true);
    expect(capa.lleva(pulgar)).toBe(false);
    expect(quedan.length).toBeLessThan(antes.length);
    expect(poner('caballero', [0, 11.3, 3.3], [0, 0, 1], 1.3).capa.lleva(pulgar)).toBe(false);
  });

  it('una costura sí se cruza: la espada sigue de la muñeca al pulgar', () => {
    const { capa } = poner('espada', [2.23, 4.7, 1.25], [0.71, 0.01, 0.7]);
    const arriba = superficie.cercano([2.7, 7, 1.6], [0.7, 0, 0.7])!.punto;
    expect(capa.lleva(arriba)).toBe(true);
  });

  it('el centro siempre lleva dibujo, esté donde esté', () => {
    let vistos = 0;
    for (let y = 1.5; y < 14; y += 1.2) for (let g = 0; g < 360; g += 60) {
      const d: Vec3 = [Math.sin((g * Math.PI) / 180), 0, Math.cos((g * Math.PI) / 180)];
      const r = superficie.rayo([0.55 + d[0] * 20, y, d[2] * 20], [-d[0], 0, -d[2]]);
      if (!r) continue;
      vistos++;
      expect(poner('espada', r.punto, superficie.normalSuave(r.punto, 0.6, r.normal)).capa.lleva(r.punto), r.punto.join()).toBe(true);
    }
    expect(vistos).toBeGreaterThan(40);
  });
});
