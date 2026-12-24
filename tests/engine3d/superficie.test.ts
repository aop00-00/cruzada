import { beforeAll, describe, expect, it } from 'vitest';
import { anguloEntre, cruz, dot, ejeEstable, largo, por, resta, suma, unitario } from '../../src/engine3d/colocacion';
import { SuperficiePiel, type DatosPiel } from '../../src/engine3d/superficie';
import type { Vec3 } from '../../src/engine3d/tipos';
import { modeloDelGuante, pielDelGuante } from '../helpers/pielDelGuante';

/** Azar repetible. */
let semilla = 7;
const azar = (a = 0, b = 1) => {
  semilla = (Math.imul(semilla, 1664525) + 1013904223) >>> 0;
  return a + ((b - a) * semilla) / 4294967296;
};
const direccion = () => unitario([azar(-1, 1), azar(-1, 1), azar(-1, 1)]);

/** Malla de una superficie paramétrica. Los polos de una esfera dejan triángulos degenerados a propósito. */
function malla(f: (u: number, v: number) => { p: Vec3; n: Vec3 }, nu: number, nv: number): DatosPiel {
  const pos: number[] = [], nor: number[] = [], idx: number[] = [];
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
    const { p, n } = f(i / nu, j / nv);
    pos.push(...p);
    nor.push(...n);
  }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
    const a = j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1;
    idx.push(a, b, d, a, d, c);
  }
  return { pos: new Float32Array(pos), nor: new Float32Array(nor), idx: new Uint32Array(idx) };
}
const unir = (...m: DatosPiel[]): DatosPiel => {
  let v = 0;
  const idx: number[] = [];
  for (const d of m) { for (const i of d.idx) idx.push(i + v); v += d.pos.length / 3; }
  return { pos: new Float32Array(m.flatMap((d) => [...d.pos])), nor: new Float32Array(m.flatMap((d) => [...d.nor])), idx: new Uint32Array(idx) };
};
const esfera = (r: number, c: Vec3 = [0, 0, 0], nu = 40, nv = 20) => malla((u, v) => {
  const a = u * 2 * Math.PI, b = (v - 0.5) * Math.PI;
  const n: Vec3 = [Math.sin(a) * Math.cos(b), Math.sin(b), Math.cos(a) * Math.cos(b)];
  return { p: suma(c, por(n, r)), n };
}, nu, nv);
const cilindro = (r: number, alto: number) => malla((u, v) => {
  const a = u * 2 * Math.PI, n: Vec3 = [Math.sin(a), 0, Math.cos(a)];
  return { p: [n[0] * r, v * alto, n[2] * r], n };
}, 40, 8);
/** Rectángulo centrado en c que mira hacia t × b. */
const cuadro = (c: Vec3, t: Vec3, b: Vec3, nu = 1, nv = 1) => malla((u, v) => ({ p: suma(c, suma(por(t, 2 * u - 1), por(b, 2 * v - 1))), n: unitario(cruz(t, b)) }), nu, nv);
const caja = (h: Vec3) => unir(...([[0, 1, 2], [1, 2, 0], [2, 0, 1]] as const).flatMap(([n, t, b]) => [1, -1].map((s) => {
  const e = (k: number, l: number): Vec3 => [0, 1, 2].map((i) => (i === k ? l : 0)) as Vec3;
  return cuadro(e(n, s * h[n]), e(t, s * h[t]), e(b, h[b]));
})));

/** Vértices y normal geométrica de un triángulo, en doble precisión. */
function cara(d: DatosPiel, t: number) {
  const v = [0, 1, 2].map((k) => { const i = d.idx[t * 3 + k]! * 3; return [d.pos[i]!, d.pos[i + 1]!, d.pos[i + 2]!] as Vec3; }) as [Vec3, Vec3, Vec3];
  const n = cruz(resta(v[1], v[0]), resta(v[2], v[0]));
  return { v, n: unitario(n, [0, 0, 0]), area: largo(n) / 2 };
}

/** Las mismas búsquedas por fuerza bruta y con otras fórmulas, para comparar. */
function brutos(d: DatosPiel) {
  const caras = Array.from({ length: d.idx.length / 3 }, (_, t) => cara(d, t));
  const distancia = (p: Vec3, { v, n }: (typeof caras)[number]) => {
    const h = dot(resta(p, v[0]), n), q = resta(p, por(n, h));
    if (v.every((a, i) => dot(cruz(resta(v[(i + 1) % 3]!, a), resta(q, a)), n) >= 0)) return Math.abs(h);
    return Math.min(...v.map((a, i) => {
      const e = resta(v[(i + 1) % 3]!, a), k = Math.min(1, Math.max(0, dot(resta(p, a), e) / dot(e, e)));
      return largo(resta(p, suma(a, por(e, k))));
    }));
  };
  return {
    caras, distancia,
    rayo(o: Vec3, dir: Vec3): number {
      let mejor = Infinity;
      for (const { v, n, area } of caras) {
        const den = dot(dir, n);
        if (area < 1e-9 || den >= 0) continue;
        const t = dot(resta(v[0], o), n) / den, q = suma(o, por(dir, t));
        if (t >= 0 && t < mejor && v.every((a, i) => dot(cruz(resta(v[(i + 1) % 3]!, a), resta(q, a)), n) >= -1e-9)) mejor = t;
      }
      return mejor;
    },
    cercano(p: Vec3, ref?: Vec3) {
      let mejor = Infinity;
      for (const c of caras) if (c.area > 1e-9 && (!ref || dot(c.n, ref) > 0)) mejor = Math.min(mejor, distancia(p, c));
      return mejor;
    },
    normal(p: Vec3, radio: number, ref?: Vec3): Vec3 {
      let s: Vec3 = [0, 0, 0];
      for (const { v, n, area } of caras) {
        const q = 1 - (largo(resta(por(suma(suma(v[0], v[1]), v[2]), 1 / 3), p)) / radio) ** 2;
        if (q > 0 && (!ref || dot(n, ref) > 0)) s = suma(s, por(n, area * q * q));
      }
      return unitario(s);
    },
  };
}

const unitarioDe = (v: Vec3) => { expect(v.every(Number.isFinite)).toBe(true); expect(largo(v)).toBeCloseTo(1, 6); };

describe('contra fuerza bruta en mallas con forma conocida', () => {
  const mallas: [string, DatosPiel][] = [['esfera', esfera(2, [0.3, 5, -1])], ['cilindro', cilindro(1.5, 6)], ['caja', caja([1, 2, 0.5])], ['dos esferas', unir(esfera(1), esfera(0.6, [1.9, 0.2, 0]))]];
  for (const [nombre, d] of mallas) for (const celda of [undefined, 0.11, 3]) describe(`${nombre}, celda ${celda ?? 'automática'}`, () => {
    const s = new SuperficiePiel(d, celda), b = brutos(d);
    const centro = por([0, 1, 2].map((e) => { let lo = Infinity, hi = -Infinity; for (let i = e; i < d.pos.length; i += 3) { lo = Math.min(lo, d.pos[i]!); hi = Math.max(hi, d.pos[i]!); } return lo + hi; }) as Vec3, 0.5);
    it('rayo', () => {
      let tocados = 0;
      for (let i = 0; i < 240; i++) {
        const o = suma(centro, por(direccion(), azar(0, 9)));
        const dir = i % 3 ? resta(suma(centro, por(direccion(), 1.4)), o) : por(([[1, 0, 0], [0, -1, 0], [0, 0, -1]] as Vec3[])[i % 9 / 3]!, azar(0.1, 5));
        const g = s.rayo(o, dir), t = b.rayo(o, dir);
        expect(g === null, `rayo ${i}`).toBe(t === Infinity);
        if (!g) continue;
        tocados++;
        expect(g.t).toBeCloseTo(t, 6);
        expect(largo(resta(g.punto, suma(o, por(dir, g.t))))).toBeLessThan(1e-5);
        expect(dot(b.caras[g.tri]!.n, dir)).toBeLessThan(0);
        unitarioDe(g.normal);
      }
      expect(tocados).toBeGreaterThan(60);
    });
    it('cercano, con y sin lado', () => {
      for (let i = 0; i < 150; i++) {
        const p = suma(centro, por(direccion(), azar(0, 5))), ref = i % 2 ? direccion() : undefined;
        const g = s.cercano(p, ref, 20)!;
        expect(g.t).toBeCloseTo(b.cercano(p, ref), 5);
        expect(largo(resta(g.punto, p))).toBeCloseTo(g.t, 5);
        if (ref) expect(dot(b.caras[g.tri]!.n, ref)).toBeGreaterThan(-1e-6);
        unitarioDe(g.normal);
      }
    });
    it('normalSuave, con y sin lado', () => {
      for (let i = 0; i < 100; i++) {
        const p = s.cercano(suma(centro, por(direccion(), 3)), undefined, 20)!.punto, radio = azar(0.3, 2), ref = i % 2 ? s.cercano(p)!.normal : undefined;
        const esperada = b.normal(p, radio, ref), n = s.normalSuave(p, radio, ref);
        unitarioDe(n);
        // Si ningún centro de triángulo cae dentro, la fuerza bruta no tiene respuesta: ahí manda el más cercano.
        if (b.caras.some(({ v, n: m }) => largo(resta(por(suma(suma(v[0], v[1]), v[2]), 1 / 3), p)) < radio * 0.99 && (!ref || dot(m, ref) > 0))) expect(anguloEntre(n, esperada)).toBeLessThan(0.05);
      }
    });
    it('indicesCerca: no falta ninguno, no sobra ninguno lejano ni volteado, y no se repiten', () => {
      const salida = new Uint32Array(d.idx.length);
      for (let i = 0; i < 40; i++) {
        const c = suma(centro, por(direccion(), azar(0, 3))), r = azar(0.05, 2.5), n = direccion(), minCos = azar(-1, 0.9);
        const cuantos = s.indicesCerca(c, r, n, minCos, salida);
        const clave = (t: number, de: Uint32Array) => `${de[t * 3]},${de[t * 3 + 1]},${de[t * 3 + 2]}`;
        const salieron = new Set(Array.from({ length: cuantos / 3 }, (_, t) => clave(t, salida)));
        expect(cuantos % 3).toBe(0);
        expect(salieron.size).toBe(cuantos / 3);
        b.caras.forEach((q, t) => {
          if (q.area < 1e-9 || Math.abs(dot(q.n, n) - minCos) < 1e-6) return;
          const dentro = salieron.has(clave(t, d.idx));
          if (dot(q.n, n) < minCos) return expect(dentro).toBe(false);
          const dist = b.distancia(c, q);
          if (dist < r - 1e-6) expect(dentro).toBe(true);
          // Sobra a lo más lo que cabe en la caja de un triángulo.
          if (dentro) expect(dist).toBeLessThan(r + Math.max(largo(resta(q.v[1], q.v[0])), largo(resta(q.v[2], q.v[0]))));
        });
      }
    });
  });
});

describe('formas cerradas', () => {
  it('en una esfera fina el punto, la normal y la distancia son los de la fórmula', () => {
    const s = new SuperficiePiel(esfera(2, [0, 0, 0], 256, 128));
    for (let i = 0; i < 200; i++) {
      const n = direccion(), g = s.rayo(por(n, 10), por(n, -4))!;
      expect(g.t).toBeCloseTo(2, 2); // 8 unidades con un rayo de largo 4
      expect(anguloEntre(g.normal, n)).toBeLessThan(0.1);
      expect(anguloEntre(s.normalSuave(por(n, 2), 0.5), n)).toBeLessThan(1);
      expect(s.cercano(por(n, 3.5))!.t).toBeCloseTo(1.5, 2);
      expect(s.cercano(por(n, 1.2))!.t).toBeCloseTo(0.8, 2);
    }
  });
  it('un rayo que sale de adentro no choca: sólo cuenta la piel vista por fuera', () => {
    const s = new SuperficiePiel(esfera(2));
    for (let i = 0; i < 100; i++) expect(s.rayo(por(direccion(), azar(0, 1.9)), direccion())).toBeNull();
  });
  it('un rayo justo por una orilla o un vértice compartido no se cuela', () => {
    const s = new SuperficiePiel(cuadro([0, 0, 0], [2, 0, 0], [0, 2, 0], 8, 8));
    for (let x = -1.5; x <= 1.5; x += 0.25) for (let y = -1.5; y <= 1.5; y += 0.25) expect(s.rayo([x, y, 5], [0, 0, -1])?.t, `${x},${y}`).toBeCloseTo(5, 9);
    const e = new SuperficiePiel(esfera(1, [0, 0, 0], 24, 12));
    for (let i = 0; i < e.datos.pos.length; i += 3) {
      const p: Vec3 = [e.datos.pos[i]!, e.datos.pos[i + 1]!, e.datos.pos[i + 2]!];
      expect(e.rayo(por(p, 7), por(p, -1)), `vértice ${i / 3}`).not.toBeNull();
    }
  });
});

describe('pared delgada', () => {
  // Dos caras a 0.04 de distancia: la de z = 0.02 mira a la palma y la de z = -0.02 al dorso.
  const s = new SuperficiePiel(unir(cuadro([0, 0, 0.02], [3, 0, 0], [0, 3, 0], 30, 30), cuadro([0, 0, -0.02], [-3, 0, 0], [0, 3, 0], 30, 30)));
  it('cada lado se toca desde su lado', () => {
    expect(s.rayo([0.11, 0.2, 9], [0, 0, -1])!.punto[2]).toBeCloseTo(0.02, 6);
    expect(s.rayo([0.11, 0.2, -9], [0, 0, 1])!.punto[2]).toBeCloseTo(-0.02, 6);
    expect(s.rayo([0.11, 0.2, 0], [0, 0, 1])).toBeNull();
  });
  it('con `ref` nunca se brinca al otro lado', () => {
    for (const z of [1, -1]) {
      const p: Vec3 = [0.3, 0.1, -z * 0.02]; // punto pegado a la cara contraria
      expect(s.cercano(p, [0, 0, z])!.punto[2]).toBeCloseTo(z * 0.02, 6);
      expect(s.normalSuave(p, 0.6, [0, 0, z])[2]).toBeCloseTo(z, 9);
      const salida = new Uint32Array(s.datos.idx.length), n = s.indicesCerca(p, 1, [0, 0, z], 0, salida);
      expect(n).toBeGreaterThan(0);
      for (let i = 0; i < n; i++) expect(Math.sign(s.datos.nor[salida[i]! * 3 + 2]!)).toBe(z);
    }
  });
  it('sin `ref` las dos caras se cancelan y aun así hay una normal válida', () => unitarioDe(s.normalSuave([0, 0, 0], 0.6)));
});

describe('casos límite', () => {
  it('triángulos degenerados, repetidos o con NaN no contaminan nada', () => {
    const e = esfera(1, [0, 0, 0], 16, 8), v = e.pos.length / 3;
    const pos = new Float32Array([...e.pos, NaN, 0, 0, 0, Infinity, 0, 5, 5, 5]);
    const nor = new Float32Array([...e.nor, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
    // Punto, línea, NaN, infinito e índice inexistente.
    const s = new SuperficiePiel({ pos, nor, idx: new Uint32Array([3, 3, 3, 20, 21, 20, v, 20, 40, v + 1, 20, 40, 20, 40, 999999, ...e.idx]) });
    const limpia = new SuperficiePiel(e), salida = new Uint32Array(s.datos.idx.length);
    for (let i = 0; i < 100; i++) {
      const n = direccion(), a = s.rayo(por(n, 5), por(n, -1))!, b = limpia.rayo(por(n, 5), por(n, -1))!;
      expect(a.punto).toEqual(b.punto);
      expect(a.tri).toBe(b.tri + 5);
      expect(s.normalSuave(a.punto, 0.5)).toEqual(limpia.normalSuave(a.punto, 0.5));
      expect(s.cercano(por(n, 1.5))!.punto).toEqual(limpia.cercano(por(n, 1.5))!.punto);
      expect(s.indicesCerca(a.punto, 0.7, n, 0, salida)).toBe(limpia.indicesCerca(a.punto, 0.7, n, 0, salida));
    }
  });
  it('sin triángulos responde vacío', () => {
    const s = new SuperficiePiel({ pos: new Float32Array(), nor: new Float32Array(), idx: new Uint32Array() });
    expect(s.rayo([0, 0, 5], [0, 0, -1])).toBeNull();
    expect(s.cercano([0, 0, 0])).toBeNull();
    expect(s.normalSuave([0, 0, 0], 1)).toEqual([0, 0, 1]);
    expect(s.normalSuave([0, 0, 0], 1, [0, 3, 0])).toEqual([0, 1, 0]);
    expect(s.indicesCerca([0, 0, 0], 5, [0, 0, 1], -1, new Uint32Array(9))).toBe(0);
  });
  it('entradas inválidas o muy lejanas responden rápido y sin NaN', () => {
    const s = new SuperficiePiel(esfera(1));
    for (const malo of [[NaN, 0, 0], [Infinity, 0, 0]] as Vec3[]) {
      expect(s.rayo(malo, [0, 0, 1])).toBeNull();
      expect(s.rayo([0, 0, 5], malo)).toBeNull();
      expect(s.cercano(malo)).toBeNull();
      unitarioDe(s.normalSuave(malo, 1));
    }
    expect(s.rayo([0, 0, 5], [0, 0, 0])).toBeNull();
    expect(s.cercano([0, 0, 4.2])).toBeNull(); // fuera de los 3 de radio
    expect(s.cercano([0, 0, 3.9])!.t).toBeCloseTo(2.9, 3);
    expect(s.cercano([1e7, 0, 0], undefined, Infinity)!.punto[0]).toBeCloseTo(1, 6);
    expect(s.rayo([1e6, 0, 0], [-1e-3, 0, 0])!.punto[0]).toBeCloseTo(1, 6);
    unitarioDe(s.normalSuave([50, 0, 0], 0.6));
    unitarioDe(s.normalSuave([1, 0, 0], 0));
  });
  it('un radio menor que los triángulos usa la normal del más cercano', () => {
    const s = new SuperficiePiel(caja([1, 1, 1]));
    expect(s.normalSuave([1, 0.9, -0.8], 0.01)).toEqual([1, 0, 0]);
    expect(s.normalSuave([0.95, 1, 0], 0.01, [1, 0, 0])[0]).toBeCloseTo(1, 9);
  });
  it('indicesCerca respeta el tamaño de la salida', () => {
    const s = new SuperficiePiel(esfera(1));
    const grande = new Uint32Array(s.datos.idx.length);
    expect(s.indicesCerca([0, 0, 0], 2, [0, 0, 1], -2, grande)).toBeGreaterThan(30);
    for (const tam of [0, 2, 3, 10, 30]) {
      const salida = new Uint32Array(tam).fill(77);
      const n = s.indicesCerca([0, 0, 0], 2, [0, 0, 1], -2, salida);
      expect(n).toBe(tam - (tam % 3));
      expect([...salida]).toEqual([...grande.slice(0, n), ...Array<number>(tam - n).fill(77)]);
    }
  });
  it('una celda absurda no agota la memoria', () => {
    const s = new SuperficiePiel(esfera(5), 1e-4);
    expect(s.rayo([0, 0, 9], [0, 0, -1])!.punto[2]).toBeCloseTo(5, 5);
  });
});

describe('guante real', () => {
  const modelo = modeloDelGuante();
  let d: DatosPiel, s: SuperficiePiel;
  beforeAll(async () => {
    d = await pielDelGuante(modelo);
    s = new SuperficiePiel(d);
  });
  /** Puntos repartidos por área, con la normal de su triángulo. */
  const puntos = (n: number) => {
    const total = d.idx.length / 3, acumulada = new Float64Array(total);
    let a = 0;
    for (let t = 0; t < total; t++) acumulada[t] = a += cara(d, t).area;
    return Array.from({ length: n }, () => {
      const meta = azar(0, a);
      let lo = 0, hi = total - 1;
      while (lo < hi) { const m = (lo + hi) >> 1; if (acumulada[m]! < meta) lo = m + 1; else hi = m; }
      const { v, n: normal } = cara(d, lo);
      let u = azar(), w = azar();
      if (u + w > 1) { u = 1 - u; w = 1 - w; }
      return { p: suma(suma(por(v[0], 1 - u - w), por(v[1], u)), por(v[2], w)), n: normal };
    });
  };

  it('la piel mide lo que el guante y su sentido coincide con sus normales', () => {
    expect(d.idx.length / 3).toBeGreaterThan(50_000);
    let bien = 0, total = 0;
    for (let t = 0; t < d.idx.length / 3; t += 7) {
      const { n, area } = cara(d, t), i = d.idx[t * 3]! * 3;
      total += area;
      if (dot(n, [d.nor[i]!, d.nor[i + 1]!, d.nor[i + 2]!]) > 0) bien += area;
    }
    expect(bien / total).toBeGreaterThan(0.99);
  });
  it('un rayo de frente cae en el lugar original de cada logo', () => {
    expect(Object.keys(modelo.logos).length).toBe(4);
    for (const [id, l] of Object.entries(modelo.logos)) {
      const g = s.rayo(suma(l.centro, por(l.eje, 30)), por(l.eje, -1));
      expect(g, id).not.toBeNull();
      expect(largo(resta(g!.punto, l.centro)), id).toBeLessThan(0.1);
      expect(dot(g!.normal, l.eje), id).toBeGreaterThan(0.8);
      expect(s.cercano(l.centro, l.eje)!.t, id).toBeLessThan(0.1);
    }
  });
  it('cercano encuentra cualquier punto de la piel, también pidiendo su lado', () => {
    for (const { p, n } of puntos(3000)) {
      expect(s.cercano(p)!.t).toBeLessThan(1e-3);
      expect(s.cercano(p, n)!.t).toBeLessThan(1e-3);
    }
  });
  it('rayo coincide con la fuerza bruta', () => {
    const b = brutos(d);
    for (const { p } of puntos(40)) {
      const o = suma([0.5, 7, 0], por(direccion(), 40)), dir = resta(p, o), g = s.rayo(o, dir), t = b.rayo(o, dir);
      expect(g?.t ?? Infinity).toBeCloseTo(t, 5);
    }
  });
  it('un logo de cualquier tamaño recibe toda la piel que tiene delante', () => {
    const salida = new Uint32Array(d.idx.length), muestra = puntos(4000);
    for (const { p, n } of puntos(12)) {
      const cuantos = s.indicesCerca(p, 1.5, n, 0.2, salida), escritos = new Set<string>();
      for (let i = 0; i < cuantos; i += 3) escritos.add(`${salida[i]},${salida[i + 1]},${salida[i + 2]}`);
      for (const q of muestra) {
        if (largo(resta(q.p, p)) > 1.49 || dot(q.n, n) < 0.21) continue;
        const t = s.cercano(q.p, q.n)!.tri;
        if (dot(cara(d, t).n, n) > 0.21) expect(escritos.has(`${d.idx[t * 3]},${d.idx[t * 3 + 1]},${d.idx[t * 3 + 2]}`)).toBe(true);
      }
    }
  });

  /**
   * Arrastre de la palma al dorso pasando por el dedo gordo: un dedo que rodea el guante a la altura `y`, a pasos de `paso`.
   * Marca lo que está junto a un pliegue, donde el dedo brinca de un lomo a otro.
   */
  function rodear(y: number, paso: number) {
    const puntos: { p: Vec3; normal: Vec3; eje: Vec3 }[] = [];
    for (let a = 0; a <= 180; a += paso / 2) {
      const dir: Vec3 = [-Math.sin((a * Math.PI) / 180), 0, -Math.cos((a * Math.PI) / 180)];
      const g = s.rayo([0.55 - dir[0] * 30, y, -dir[2] * 30], dir), antes = puntos.at(-1);
      if (!g || (antes && largo(resta(g.punto, antes.p)) < paso)) continue;
      const normal = s.normalSuave(g.punto, 0.6, antes?.normal ?? g.normal);
      puntos.push({ p: g.punto, normal, eje: ejeEstable(normal) });
    }
    const pliegues = puntos.flatMap((q, i) => (i && largo(resta(q.p, puntos[i - 1]!.p)) > 0.25 ? [q.p, puntos[i - 1]!.p] : []));
    return puntos.slice(1).map((q, i) => {
      const r = puntos[i]!;
      return { l: largo(resta(q.p, r.p)), normal: anguloEntre(q.normal, r.normal), eje: anguloEntre(q.eje, r.eje), pliegue: pliegues.some((k) => largo(resta(k, q.p)) < 0.6) };
    });
  }
  it('rodeando el dedo gordo el eje avanza sin brincos, salvo al cruzar un pliegue', () => {
    const resumen: string[] = [];
    for (const y of [2, 5, 6.5, 8, 9.5, 11, 12.5, 13.5]) {
      const camino = rodear(y, 0.1), libres = camino.filter((q) => !q.pliegue);
      const ritmo = (de: typeof camino, k: 'normal' | 'eje') => Math.max(...de.map((q) => (q[k] / q.l) * 0.1));
      // Con pasos cinco veces más cortos el avance también se acorta: es curva, no brinco.
      const brinco = Math.max(...rodear(y, 0.02).filter((q) => !q.pliegue && q.l < 0.05).map((q) => q.eje));
      resumen.push(`y=${y}: ${camino.length} pasos, ${camino.length - libres.length} junto a un pliegue; por cada 0.1: normal ${ritmo(libres, 'normal').toFixed(1)}°, eje ${ritmo(libres, 'eje').toFixed(1)}° (en pliegues ${ritmo(camino, 'eje').toFixed(1)}°); por cada 0.02: eje ${brinco.toFixed(1)}°`);
      expect(camino.length).toBeGreaterThan(40);
      expect(libres.length / camino.length, `y=${y}`).toBeGreaterThan(0.6);
      expect(ritmo(libres, 'normal'), `normal y=${y}`).toBeLessThan(10);
      // Entre 12° y 40° ejeEstable recupera lo que se quedó quieto: avanza hasta 2.2 veces lo que la normal.
      expect(ritmo(libres, 'eje'), `eje y=${y}`).toBeLessThan(20);
      expect(brinco, `brinco y=${y}`).toBeLessThan(8);
    }
    console.log(`Arrastre palma → dedo gordo → dorso\n  ${resumen.join('\n  ')}`);
  });
  it('responde a ritmo de arrastre', () => {
    const mediana = (n: number, f: (i: number) => void) => {
      const ms = Array.from({ length: n }, (_, i) => { const t0 = performance.now(); f(i); return performance.now() - t0; }).sort((a, b) => a - b);
      return ms[n >> 1]!;
    };
    const ps = puntos(1000), salida = new Uint32Array(d.idx.length);
    const ms = {
      construir: mediana(7, () => new SuperficiePiel(d)),
      rayo: mediana(1000, (i) => s.rayo([azar(-3, 4), azar(0, 14), 40], resta(ps[i]!.p, [0.5, 7, 40]))),
      normalSuave: mediana(1000, (i) => s.normalSuave(ps[i]!.p, 0.6, ps[i]!.n)),
      cercano: mediana(1000, (i) => s.cercano(suma(ps[i]!.p, por(ps[i]!.n, 0.3)), ps[i]!.n)),
      indicesCerca: mediana(300, (i) => s.indicesCerca(ps[i]!.p, 3, ps[i]!.n, -0.2, salida)),
    };
    console.log(`Tiempos (mediana, ms): ${Object.entries(ms).map(([k, v]) => `${k} ${v.toFixed(4)}`).join(' · ')}`);
    // Diez veces lo que se busca, para que una máquina ocupada no tire la prueba.
    expect(ms.construir).toBeLessThan(600);
    expect(ms.rayo).toBeLessThan(1);
    expect(ms.normalSuave).toBeLessThan(3);
    expect(ms.indicesCerca).toBeLessThan(30);
  });
});
