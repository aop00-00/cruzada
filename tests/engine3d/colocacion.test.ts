import { describe, expect, it } from 'vitest';
import { aLogo, anguloEntre, cruz, curvaturaDe, dot, ejeEstable, largo, marcoDe, normalizarGiro, por, resta, suma, unitario } from '../../src/engine3d/colocacion';
import type { PoseLogo, Vec3 } from '../../src/engine3d/tipos';

const RAD = Math.PI / 180;
const pose = (eje: Vec3, giro = 0, centro: Vec3 = [0, 0, 0]): PoseLogo => ({ centro, eje, escala: 1, giro });
const cerca = (a: readonly number[], b: readonly number[], dec = 9) => a.forEach((v, i) => expect(v).toBeCloseTo(b[i]!, dec));

/** Direcciones repartidas en toda la esfera (espiral de Fibonacci) más los polos y los ejes. */
const direcciones: Vec3[] = [[0, 1, 0], [0, -1, 0], [1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1], [1e-9, 1, 0], [0.019, 1, 0], [0.021, -1, 0]];
for (let i = 0; i < 2000; i++) {
  const y = 1 - (2 * (i + 0.5)) / 2000, r = Math.sqrt(1 - y * y), a = i * 2.399963229728653;
  direcciones.push([r * Math.cos(a), y, r * Math.sin(a)]);
}

describe('marcoDe', () => {
  it('es ortonormal y diestro (t = b × n) con cualquier eje y giro', () => {
    direcciones.forEach((eje, i) => {
      const m = marcoDe(pose(por(eje, 0.3 + (i % 7)), i * 37.7 - 900, [1, 2, 3]));
      for (const v of [m.t, m.b, m.n]) expect(largo(v)).toBeCloseTo(1, 12);
      expect(dot(m.t, m.b)).toBeCloseTo(0, 12);
      expect(dot(m.t, m.n)).toBeCloseTo(0, 12);
      expect(dot(m.b, m.n)).toBeCloseTo(0, 12);
      cerca(m.t, cruz(m.b, m.n), 12);
      cerca(m.n, unitario(eje), 12);
      expect(m.c).toEqual([1, 2, 3]);
    });
  });
  it('sin giro el logo queda derecho: su lado no sube ni baja y su arriba apunta a +y', () => {
    for (const eje of direcciones) {
      if (Math.hypot(eje[0], eje[2]) < 0.03 * largo(eje)) continue;
      const m = marcoDe(pose(eje));
      expect(m.t[1]).toBeCloseTo(0, 12);
      expect(m.b[1]).toBeGreaterThan(0);
    }
    // Palma: la derecha del que lee es +x. Dorso: es -x.
    cerca(marcoDe(pose([0, 0, 1])).t, [1, 0, 0]);
    cerca(marcoDe(pose([0, 0, -1])).t, [-1, 0, 0]);
  });
  it('el giro positivo es horario visto de frente, en la palma, el dorso y un costado', () => {
    for (const eje of [[0, 0, 1], [0, 0, -1], [1, 0, 0], [0.4, 0.3, -0.7]] as Vec3[]) {
      const m0 = marcoDe(pose(eje)), m = marcoDe(pose(eje, 90));
      cerca(m.b, m0.t); // lo de arriba pasa a la derecha
      cerca(m.t, por(m0.b, -1)); // lo de la derecha pasa abajo
      const m30 = marcoDe(pose(eje, 30));
      expect(dot(m30.b, m0.t)).toBeCloseTo(0.5, 12);
      expect(dot(m30.t, m0.b)).toBeCloseTo(-0.5, 12);
    }
  });
  it('hacia ±y usa el arriba de un logo que llegó desde la palma, y un eje inválido no da NaN', () => {
    cerca(marcoDe(pose([0, 1, 0])).b, [0, 0, -1]);
    cerca(marcoDe(pose([0, -1, 0])).b, [0, 0, 1]);
    cerca(marcoDe(pose([0, Math.cos(0.03), Math.sin(0.03)])).b, [0, 0, -1], 1);
    for (const malo of [[0, 0, 0], [NaN, 0, 1], [Infinity, 0, 0]] as Vec3[]) {
      const m = marcoDe(pose(malo, NaN));
      expect([...m.t, ...m.b, ...m.n].every(Number.isFinite)).toBe(true);
    }
  });
});

describe('ejeEstable', () => {
  const inclinada = (g: number, az: number, s: number): Vec3 => [Math.sin(g * RAD) * Math.cos(az), Math.sin(g * RAD) * Math.sin(az), s * Math.cos(g * RAD)];
  it('es exactamente ±z a menos de 12° y la propia normal desde 40°', () => {
    for (const s of [1, -1]) for (let az = 0; az < 6.3; az += 0.4) {
      for (const g of [0, 3, 8, 11.99]) expect(ejeEstable(inclinada(g, az, s))).toEqual([0, 0, s]);
      for (const g of [40.01, 55, 80, 90]) cerca(ejeEstable(inclinada(g, az, s)), inclinada(g, az, s), 12);
    }
  });
  it('es unitario y continuo: nunca avanza más de 2.3 veces lo que avanza la normal, ni se regresa', () => {
    let peor = 0;
    for (let az = 0; az < 6.3; az += 0.3) {
      let antes = ejeEstable(inclinada(0, az, 1)), angulo = 0;
      for (let g = 0.05; g <= 180; g += 0.05) {
        const e = ejeEstable(inclinada(g, az, 1)); // inclinada(180) = -z: cruza de la palma al dorso
        expect(largo(e)).toBeCloseTo(1, 12);
        peor = Math.max(peor, anguloEntre(antes, e) / 0.05);
        const a = anguloEntre([0, 0, 1], e);
        expect(a).toBeGreaterThanOrEqual(angulo - 1e-9);
        angulo = a;
        antes = e;
      }
    }
    expect(peor).toBeLessThan(2.3);
  });
  it('acepta normales sin normalizar y no da NaN', () => {
    cerca(ejeEstable([3, 0, 3]), [Math.SQRT1_2, 0, Math.SQRT1_2]);
    expect(ejeEstable([0, 0, 0])).toEqual([0, 0, 1]);
    expect(ejeEstable([0, NaN, -1]).every(Number.isFinite)).toBe(true);
  });
});

describe('curvaturaDe', () => {
  const base = { centro: [0.025, 9.87, -2.876] as Vec3, eje: [0, 0, -1] as Vec3 };
  const mover = (d: Vec3, g = 0) => curvaturaDe(pose([Math.sin(g * RAD), 0, -Math.cos(g * RAD)], 0, suma(base.centro, d)), base);
  it('vale 0 en el lugar original, aunque se gire o se escale, y 1 ya movido', () => {
    expect(curvaturaDe({ ...base, escala: 1.3, giro: 120 }, base)).toBe(0);
    expect(mover([1.5, 0, 0])).toBe(1);
    expect(mover([0, -4, 1])).toBe(1);
    expect(mover([0, 0, 0], 25.01)).toBe(1);
  });
  it('sube sin saltos y toma el mayor entre distancia y ángulo', () => {
    expect(mover([0.75, 0, 0])).toBeCloseTo(0.5, 9);
    expect(mover([0, 0, 0], 12.5)).toBeCloseTo(0.5, 9);
    expect(mover([0.75, 0, 0], 5)).toBeCloseTo(0.5, 9);
    let antes = 0;
    for (let d = 0; d <= 1.6; d += 0.01) {
      const v = mover([0, d, 0]);
      expect(v).toBeGreaterThanOrEqual(antes);
      expect(v - antes).toBeLessThan(0.011);
      antes = v;
    }
  });
});

describe('aLogo', () => {
  it('con curva 0 es la proyección plana', () => {
    const m = marcoDe(pose([0, 0, 1], 0, [1, 2, 3]));
    cerca(aLogo([1.5, 1.2, -40], m, 0), [0.5, -0.8]);
    cerca(aLogo([1.5, 1.2, 3], marcoDe(pose([0, 0, -1], 0, [1, 2, 3])), 0), [-0.5, -0.8]);
    // Girado 90° horario, lo que está arriba en el guante queda a la izquierda del dibujo.
    cerca(aLogo([1, 3, 3], marcoDe(pose([0, 0, 1], 90, [1, 2, 3])), 0), [-1, 0]);
  });
  it('en un plano mide igual con cualquier curva', () => {
    const m = marcoDe(pose([0, 0, 1], 25));
    const plano = aLogo([1.3, -0.7, 0], m, 0);
    for (const k of [0.3, 1]) cerca(aLogo([1.3, -0.7, 0], m, k), plano);
  });
  it('en un cilindro da el largo de arco exacto alrededor y el largo a lo largo', () => {
    const R = 1.7;
    for (const a0 of [0, 1, 2.5, -2]) {
      const n: Vec3 = [Math.sin(a0), 0, Math.cos(a0)], m = marcoDe(pose(n, 0, por(n, R)));
      for (let a = -3; a <= 3; a += 0.25) {
        const [x, y] = aLogo([R * Math.sin(a0 + a), 0, R * Math.cos(a0 + a)], m, 1);
        expect(x).toBeCloseTo(R * a, 9);
        expect(y).toBeCloseTo(0, 9);
      }
      cerca(aLogo(suma(m.c, [0, 2.2, 0]), m, 1), [0, 2.2]);
    }
  });
  it('en una esfera da la distancia de círculo máximo en la dirección correcta', () => {
    const R = 2.3;
    for (const eje of direcciones.slice(0, 200)) {
      const n = unitario(eje), m = marcoDe(pose(n, 33, por(n, R)));
      for (const a of [0.01, 0.4, 1.2, 2.6]) for (const rumbo of [0, 1, 2.5, 4]) {
        const lado = suma(por(m.t, Math.cos(rumbo)), por(m.b, Math.sin(rumbo)));
        const p = suma(por(n, R * Math.cos(a)), por(lado, R * Math.sin(a)));
        cerca(aLogo(p, m, 1), [R * a * Math.cos(rumbo), R * a * Math.sin(rumbo)], 8);
      }
    }
  });
  it('no da NaN en el centro, justo encima, justo debajo ni pegado al centro', () => {
    const m = marcoDe(pose([0, 0, 1], 10, [1, 2, 3]));
    for (const k of [0, 0.5, 1]) {
      cerca(aLogo([1, 2, 3], m, k), [0, 0]);
      for (const d of [[0, 0, 2], [0, 0, -5], [1e-12, 0, 0], [1e-7, 0, 1e-7], [1e-10, 0, 1]] as Vec3[]) expect(aLogo(suma(m.c, d), m, k).every(Number.isFinite), `${d} ${k}`).toBe(true);
    }
    // Lo que está en línea con el centro pero lejos no cae en medio del dibujo.
    expect(aLogo([1, 2, -2], m, 1)[0]).toBeGreaterThan(5);
  });
  it('la curva mezcla en línea recta entre las dos medidas', () => {
    const m = marcoDe(pose([0, 0, 1], 0, [0, 0, 2]));
    const p: Vec3 = [2 * Math.sin(1), 0, 2 * Math.cos(1)];
    expect(aLogo(p, m, 0.25)[0]).toBeCloseTo(2 * Math.sin(1) * 0.75 + 2 * 0.25, 9);
  });
});

describe('normalizarGiro', () => {
  it('deja el giro en (-180, 180]', () => {
    const casos: [number, number][] = [[0, 0], [180, 180], [-180, 180], [181, -179], [-181, 179], [360, 0], [-360, 0], [540, 180], [725, 5], [-725, -5], [-0.1, -0.1], [NaN, 0], [Infinity, 0]];
    for (const [g, r] of casos) expect(normalizarGiro(g), String(g)).toBeCloseTo(r, 9);
    for (let g = -1000; g < 1000; g += 7.3) {
      const r = normalizarGiro(g);
      expect(r > -180 && r <= 180).toBe(true);
      expect(Math.cos(r * RAD)).toBeCloseTo(Math.cos(g * RAD), 9);
      expect(Math.sin(r * RAD)).toBeCloseTo(Math.sin(g * RAD), 9);
    }
  });
});

it('resta y suma son inversas', () => cerca(suma(resta([1, 2, 3], [4, 5, 6]), [4, 5, 6]), [1, 2, 3]));

describe('ejeEstable de una sola pieza', () => {
  it('de lado también se queda quieto, y en los demás lados es el mismo de siempre', () => {
    cerca(ejeEstable([-1, 0.1, 0.05], true), [-1, 0, 0]);
    cerca(ejeEstable([1, -0.08, 0.1], true), [1, 0, 0]);
    for (const n of direcciones) {
      const e = ejeEstable(n, true);
      expect(largo(e)).toBeCloseTo(1, 9);
      expect(anguloEntre(e, n)).toBeLessThan(41);
      if (Math.abs(n[0]) <= Math.abs(n[2])) cerca(e, ejeEstable(n));
    }
  });
  it('no salta al pasar de la cara al costado', () => {
    let antes = ejeEstable([0, 0, 1], true);
    for (let a = 1; a <= 360; a++) {
      const e = ejeEstable([Math.sin(a * RAD), 0, Math.cos(a * RAD)], true);
      expect(anguloEntre(antes, e)).toBeLessThan(8);
      antes = e;
    }
  });
});
