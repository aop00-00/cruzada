import { BoxGeometry, Group, Mesh, Texture, type MeshPhysicalMaterial } from 'three';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { Logos, puntadasAlrededor } from '../../src/engine3d/logos';
import type { ArteLogo, Dibujo, EstilosLogos3D, Estudio3D, Vec3 } from '../../src/engine3d/tipos';
import { pinta } from '../helpers/dibujos';
import { modeloDelGuante, pielDelGuante } from '../helpers/pielDelGuante';

const modelo = modeloDelGuante();
let logos: Logos;
let izq: Group, ovalo: Mesh;
const pedidas: string[] = [];

/** Estilos de fábrica, con cambios por logo. */
function estilos(cambios: Record<string, Partial<{ centro: Vec3; eje: Vec3; escala: number; giro: number; aplicacion: string; colores: (string | null)[] }>> = {}): EstilosLogos3D {
  return Object.fromEntries(Object.entries(modelo.logos).map(([id, l]) => {
    const { aplicacion, colores, ...pose } = cambios[id] ?? {};
    return [id, {
      pose: { centro: l.centro, eje: l.eje, escala: 1, giro: 0, ...pose },
      aplicacion: modelo.aplicaciones.find((a) => a.id === (aplicacion ?? l.aplicacion))!,
      colores: colores ?? l.capas.map(() => null),
    }];
  }));
}
/** Valores que recibe la tarjeta gráfica para dibujar un logo. */
function dibujo(id: string) {
  const m = izq.children.find((c) => c.name === `logo-${id}`) as Mesh;
  const shader = { uniforms: {} as Record<string, { value: { toArray(): number[] } & number }>, vertexShader: '', fragmentShader: '' };
  (m.material as MeshPhysicalMaterial).onBeforeCompile(shader as never, null as never);
  return { u: shader.uniforms, malla: m };
}

beforeAll(async () => {
  const piel = await pielDelGuante(modelo);
  izq = new Group();
  const der = new Group();
  const t = new Texture(), vacia = new Texture();
  const geo = new BoxGeometry(modelo.logos.ovalo!.medida[0], modelo.logos.ovalo!.medida[1], 0.2, 8, 4, 1).translate(...modelo.logos.ovalo!.centro);
  ovalo = new Mesh(geo);
  logos = new Logos(
    modelo, { ...piel, ao: new Uint8Array((piel.pos.length / 3) * 4), zonas: ['z01', 'z02'] },
    { frente: t, atras: t, grano: t, trenza: t, ventana: modelo.ventana }, new Map(), vacia,
    new Map([[modelo.logos.ovalo!.malla!, { geo, mallas: [ovalo] }]]), [izq, der],
    (ruta) => { pedidas.push(ruta); return Promise.resolve(t); }, () => undefined,
  );
  logos.aplicar(estilos(), null);
});

describe('logos sobre la piel del guante real', () => {
  it('de fábrica quedan exactamente en su lugar', () => {
    for (const [id, l] of Object.entries(modelo.logos)) expect(logos.pose(id)).toEqual({ centro: l.centro, eje: l.eje, escala: 1, giro: 0 });
  });

  it('mover la espada al pulgar cambia lo que se dibuja y dónde se toca', () => {
    const lugar: Vec3 = [3.9, 9, 0.6];
    expect(logos.distanciaACaja('espada', lugar, [1, 0, 0])).toBeGreaterThan(0);
    logos.aplicar(estilos({ espada: { centro: lugar, eje: [1, 0, 0], escala: 0.8, giro: 20 } }), null);
    const p = logos.pose('espada')!;
    expect(Math.hypot(p.centro[0] - lugar[0], p.centro[1] - lugar[1], p.centro[2] - lugar[2])).toBeLessThan(0.6);
    expect(logos.distanciaACaja('espada', p.centro, [1, 0, 0])).toBeLessThan(0);
    const { u, malla } = dibujo('espada');
    expect(u.uCentro!.value.toArray()).toEqual(p.centro);
    expect(u.uMedida!.value.toArray()).toEqual(modelo.logos.espada!.medida.map((v) => v * 0.8));
    // Se dibuja con los triángulos de piel que tiene alrededor, no con todos.
    expect(malla.geometry.drawRange.count).toBeGreaterThan(300);
    expect(malla.geometry.drawRange.count).toBeLessThan(200_000);
    logos.aplicar(estilos(), null);
    expect(logos.pose('espada')!.centro).toEqual(modelo.logos.espada!.centro);
  });

  it('del dibujo a la piel y de regreso cae en el mismo lugar, también doblado sobre una curva', () => {
    const revisar = (id: string) => {
      for (const [u, v] of [[0.1, 0.1], [0.9, 0.1], [0.5, 0.5], [0.5, 0.15], [0.1, 0.9]] as const) {
        const { ancho, alto } = logos.enDibujo(id, logos.pose(id)!.centro, logos.pose(id)!.eje)!;
        const p = logos.enPiel(id, (u - 0.5) * ancho, (v - 0.5) * alto), q = logos.enDibujo(id, p, logos.pose(id)!.eje)!;
        expect(Math.hypot((q.u - u) * ancho, (q.v - v) * alto)).toBeLessThan(0.06); // el guante mide 14
      }
    };
    revisar('caballero');
    logos.aplicar(estilos({ caballero: { centro: [2.6, 9, -1.6], eje: [0.6, 0, -0.8], escala: 0.6, giro: 15 } }), null);
    revisar('caballero');
    logos.aplicar(estilos(), null);
  });

  it('el logo que lleva el dedo no regresa si cambia el diseño', () => {
    const p = { ...logos.pose('arco')!, centro: [0, 11, 3] as Vec3 };
    logos.mover('arco', p);
    const antes = logos.pose('arco')!.centro;
    logos.aplicar(estilos(), 'arco');
    expect(logos.pose('arco')!.centro).toEqual(antes);
    logos.aplicar(estilos(), null);
  });

  it('cada aplicación cambia el dibujo y sólo pide las texturas que usa', async () => {
    const llegue = () => new Promise((r) => setTimeout(r, 0)); // las texturas se piden al usarlas
    const caballero = modelo.logos.caballero!;
    pedidas.length = 0;
    logos.aplicar(estilos({ caballero: { aplicacion: 'vinil' } }), null);
    expect(pedidas).toEqual([]);
    logos.aplicar(estilos({ caballero: { aplicacion: 'grabado' } }), null);
    await llegue();
    expect(dibujo('caballero').u.uGrabado!.value).toBe(1);
    expect(pedidas).toContain(caballero.relieve);
    expect(pedidas).not.toContain(caballero.puntadas);
    logos.aplicar(estilos({ caballero: { aplicacion: 'bordado', colores: [null, '#FFCC00'] } }), null);
    await llegue();
    expect(dibujo('caballero').u.uGrabado!.value).toBe(0);
    expect(pedidas).toContain(caballero.puntadas);
    logos.aplicar(estilos(), null);
  });

  it('el óvalo usa su pieza con volumen sólo en hule', () => {
    expect(ovalo.visible).toBe(true);
    logos.aplicar(estilos({ ovalo: { aplicacion: 'bordado' } }), null);
    expect(ovalo.visible).toBe(false);
    logos.aplicar(estilos(), null);
    expect(ovalo.visible).toBe(true);
  });

  it('ningún logo baja de la orilla del puño', () => {
    const { medida, eje } = modelo.logos.ovalo!;
    logos.aplicar(estilos({ ovalo: { centro: [0, 0.3, -2], eje } }), null);
    expect(logos.pose('ovalo')!.centro[1]).toBeGreaterThan(medida[1] / 2 + 0.3);
    logos.aplicar(estilos(), null);
  });

  it('los puntos con que se revisa si algo lo tapa van por todo el logo, con su tamaño y su giro', () => {
    logos.aplicar(estilos({ espada: { escala: 0.5, giro: 90 } }), null);
    const { centro } = logos.pose('espada')!, [w, h] = modelo.logos.espada!.medida;
    const lejos = logos.repartido('espada').map((p) => p.map((v, i) => Math.abs(v - centro[i]!)));
    const maximo = (i: number) => Math.max(...lejos.map((d) => d[i]!));
    expect(lejos).toHaveLength(9);
    expect(maximo(0)).toBeCloseTo(0.4 * h * 0.5, 1); // acostada
    expect(maximo(1)).toBeCloseTo(0.4 * w * 0.5, 1);
    logos.aplicar(estilos(), null);
  });

  it('avisa si un logo quedó escondido debajo del óvalo de hule', () => {
    const { centro, eje } = modelo.logos.ovalo!;
    expect(logos.tapado('arco')).toBe(false);
    logos.aplicar(estilos({ arco: { centro, eje, escala: 0.6 } }), null);
    expect(logos.tapado('arco')).toBe(true);
    // Con otra aplicación el óvalo ya no tapa: manda el orden del molde.
    logos.aplicar(estilos({ arco: { centro, eje, escala: 0.6 }, ovalo: { aplicacion: 'impreso' } }), null);
    expect(logos.tapado('arco')).toBe(false);
    logos.aplicar(estilos(), null);
  });
});

describe('logos de quien diseña', () => {
  /** Sólo la mitad izquierda del dibujo tiene tinta. */
  const medio = (): Dibujo => pinta(8, 4, (x) => (x < 4 ? [200, 0, 0, 255] : [0, 0, 0, 0]));
  const arte = (clave: string) => ({
    clave, medida: [2, 1] as [number, number], escala: [0.5, 2] as [number, number], color: medio(),
    unTono: vi.fn(async () => medio()), relieve: vi.fn(async () => medio()), bordado: vi.fn(async () => ({ puntadas: medio(), color: medio() })),
  }) satisfies ArteLogo;
  const lugar: Vec3 = [0, 8, -3];
  const con = (propios: [string, ArteLogo, string?][]): EstilosLogos3D => ({
    ...estilos(),
    ...Object.fromEntries(propios.map(([id, a, app = 'impreso']) => [id, {
      pose: { centro: lugar, eje: [0, 0, -1] as Vec3, escala: 1, giro: 0 }, arte: a, colores: [null], aplicacion: modelo.aplicaciones.find((x) => x.id === app)!,
    }])),
  });
  const orden = () => Object.fromEntries(izq.children.map((c) => [c.name.replace('logo-', ''), c.renderOrder]));
  const llegue = () => new Promise((r) => setTimeout(r, 0));
  afterEach(() => logos.aplicar(estilos(), null));

  it('aparece en los dos guantes encima de los de la marca, y se quita sin dejar rastro', () => {
    const antes = izq.children.length, propiosDelGrupo = () => izq.children.length - antes;
    logos.aplicar(con([['a', arte('A')], ['b', arte('B')]]), null);
    expect(propiosDelGrupo()).toBe(2);
    expect(orden()).toEqual({ ...Object.fromEntries(Object.keys(modelo.logos).map((id, i) => [id, i + 1])), a: 5, b: 6 });
    // En otro orden, se enciman al revés.
    logos.aplicar(con([['b', arte('B')], ['a', arte('A')]]), null);
    expect([orden()['b'], orden()['a']]).toEqual([5, 6]);
    logos.aplicar(estilos(), null);
    expect(propiosDelGrupo()).toBe(0);
    expect(logos.pose('a')).toBeNull();
  });

  it('se toca donde tiene tinta, no en su parte transparente', () => {
    logos.aplicar(con([['a', arte('A')]]), null);
    const { centro } = logos.pose('a')!, { t } = logos.marco('a')!;
    const en = (k: number) => logos.logoEn([centro[0] + t[0] * k, centro[1] + t[1] * k, centro[2] + t[2] * k], [0, 0, -1], 0.01);
    expect([en(-0.5), en(0.5)]).toContain('a');
    expect([en(-0.5), en(0.5)].filter((x) => x === 'a')).toHaveLength(1);
  });

  it('el relieve y los hilos se calculan al pedirlos, y una sola vez', async () => {
    const a = arte('A');
    logos.aplicar(con([['a', a]]), null);
    await llegue();
    expect([a.relieve.mock.calls.length, a.bordado.mock.calls.length]).toEqual([0, 0]);
    logos.aplicar(con([['a', a, 'bordado']]), null);
    expect(dibujo('a').u.uBorde!.value.toArray()[3]).toBe(0); // mientras llegan se ve sin hilos
    await llegue();
    await llegue();
    expect(dibujo('a').u.uBorde!.value.toArray()[3]).toBeGreaterThan(0);
    logos.aplicar(con([['a', a, 'vinil']]), null);
    logos.aplicar(con([['a', a, 'bordado']]), null);
    // Quitarlo y deshacer no los vuelve a calcular.
    logos.aplicar(estilos(), null);
    logos.aplicar(con([['a', a, 'bordado']]), null);
    expect([a.relieve.mock.calls.length, a.bordado.mock.calls.length]).toEqual([1, 1]);
  });

  it('de un solo color se hace del dibujo calado, con todo y su volumen', async () => {
    const a = arte('C'), poner = (app: string, color: string | null) => {
      const e = con([['a', a, app]]);
      logos.aplicar({ ...e, a: { ...e['a']!, colores: [color] } }, null);
    };
    const tinta = () => dibujo('a').u.uColor0!.value.toArray()[3], capa = () => dibujo('a').u.uCapa0!.value, rel = () => dibujo('a').u.uRel!.value;
    const borde = () => dibujo('a').u.uBorde!.value.toArray()[1];
    poner('impreso', null);
    const original = capa(), vacio = rel();
    poner('impreso', '#D4AF37');
    expect([tinta(), capa()]).toEqual([0, original]); // mientras se cala conserva sus colores
    await llegue();
    await llegue();
    expect(tinta()).toBe(1);
    const calado = capa();
    expect(calado).not.toBe(original);
    poner('hule', '#D4AF37');
    expect([tinta(), capa(), rel(), borde()]).toEqual([0, original, vacio, 0]); // el calado ya está, pero falta su volumen: van juntos
    await llegue();
    await llegue();
    expect([tinta(), capa()]).toEqual([1, calado]);
    expect(borde()).toBeGreaterThan(0);
    poner('bordado', '#D4AF37');
    await llegue();
    await llegue();
    expect(tinta()).toBe(1);
    expect([original, calado]).not.toContain(capa()); // sus hilos
    poner('vinil', '#C8102E');
    expect([tinta(), capa()]).toEqual([1, calado]); // ya estaba: el color cambia al momento
    poner('impreso', null);
    expect([tinta(), capa()]).toEqual([0, original]);
    expect([a.unTono.mock.calls.length, a.relieve.mock.calls, a.bordado.mock.calls]).toEqual([1, [[true]], [[true]]]);
    // El grabado no lleva color: se marca completo aunque antes haya sido de uno solo.
    poner('grabado', '#D4AF37');
    await llegue();
    expect(a.relieve.mock.calls.at(-1)).toEqual([false]);
  });

  it('si no se puede calcular el volumen no se queda intentando: lo pide en el siguiente cambio', async () => {
    const a = { ...arte('F'), relieve: vi.fn(async (): Promise<Dibujo> => { throw new Error('sin memoria'); }) };
    logos.aplicar(con([['a', a, 'hule']]), null);
    for (let i = 0; i < 6; i++) await llegue();
    expect(a.relieve).toHaveBeenCalledTimes(1);
    expect(dibujo('a').u.uBorde!.value.toArray()[1]).toBe(0);
    logos.aplicar(con([['a', a, 'hule']]), null);
    expect(a.relieve).toHaveBeenCalledTimes(2);
  });

  it('cambiar el dibujo conserva el lugar; el que lleva el dedo no se mueve', () => {
    logos.aplicar(con([['a', arte('A')]]), null);
    const puesto = logos.pose('a')!;
    logos.aplicar(con([['a', arte('A2')]]), null);
    expect(logos.pose('a')).toEqual(puesto);
    logos.mover('a', { ...puesto, centro: [0, 10, -3] });
    const enMano = logos.pose('a')!;
    logos.aplicar(con([['a', arte('A2')]]), 'a');
    expect(logos.pose('a')).toEqual(enMano);
  });

  it('suelta la memoria de los dibujos que ya no se usan', async () => {
    const liberadas: string[] = [], original = Texture.prototype.dispose;
    const espia = vi.spyOn(Texture.prototype, 'dispose').mockImplementation(function (this: Texture) { liberadas.push(this.uuid); original.call(this); });
    for (let i = 0; i < 10; i++) logos.aplicar(con([['a', arte(`D${i}`)]]), null);
    await llegue();
    expect(liberadas.length).toBeGreaterThanOrEqual(5);
    expect(new Set(liberadas).size).toBe(liberadas.length);
    espia.mockRestore();
  });
});

describe('un producto que no es un par', () => {
  /** Un cuero plano de 10 × 10, visto de frente. */
  const plano = (grupos: Group[], piel = { pos: new Float32Array([-5, 0, 0, 5, 0, 0, 5, 10, 0, -5, 10, 0]), nor: new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1]), idx: new Uint32Array([0, 1, 2, 0, 2, 3]) }) => {
    const t = new Texture();
    const l = new Logos(
      modelo, { ...piel, ao: new Uint8Array((piel.pos.length / 3) * 4), zonas: ['z01'] },
      { frente: t, atras: t, grano: t, trenza: t, ventana: modelo.ventana }, new Map(), new Texture(), new Map(), grupos, () => Promise.resolve(t), () => undefined,
    );
    const en = (centro: Vec3, giro = 0) => {
      l.aplicar(estilos({ ovalo: { centro, eje: [0, 0, 1], giro } }), null);
      return l.pose('ovalo')!.centro;
    };
    return Object.assign(en, { l });
  };
  const [w, h] = modelo.logos.ovalo!.medida;

  it('con estudio propio, el óvalo de hule lleva su anillo cosido; en otra aplicación, o en el guante, no', () => {
    const t = new Texture(), grupo = new Group(), geo = new BoxGeometry(w, h, 0.2), estudio: Estudio3D = { fondo: [0, 0, 0], cajas: [], orilla: 1, clave: 1, difusa: 1, claros: 1, sombra: 1, metalNegro: 0 };
    const l = new Logos(
      modelo, { pos: new Float32Array([-5, 0, 0, 5, 0, 0, 5, 10, 0, -5, 10, 0]), nor: new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1]), idx: new Uint32Array([0, 1, 2, 0, 2, 3]), ao: new Uint8Array(16), zonas: ['z01'] },
      { frente: t, atras: t, grano: t, trenza: t, ventana: modelo.ventana, estudio }, new Map(), new Texture(), new Map([[modelo.logos.ovalo!.malla!, { geo, mallas: [new Mesh(geo)] }]]), [grupo], () => Promise.resolve(t), () => undefined,
    );
    const puntadas = (g: Group, id: string) => {
      const s = { uniforms: {} as Record<string, { value: { x: number } }>, vertexShader: '', fragmentShader: '#include <map_fragment>' };
      ((g.children.find((c) => c.name === `logo-${id}`) as Mesh).material as MeshPhysicalMaterial).onBeforeCompile(s as never, null as never);
      return { n: s.uniforms.uAnillo!.value.x, enSombreador: s.fragmentShader.includes('uAnillo') };
    };
    const pose = { centro: [0, 5, 0] as Vec3, eje: [0, 0, 1] as Vec3 };
    l.aplicar(estilos({ ovalo: pose }), null);
    expect(puntadas(grupo, 'ovalo').n).toBeGreaterThan(40);
    expect(puntadas(grupo, 'espada').n).toBe(0);
    l.aplicar(estilos({ ovalo: { ...pose, aplicacion: 'bordado' } }), null);
    expect(puntadas(grupo, 'ovalo').n).toBe(0);
    expect(puntadas(izq, 'ovalo')).toEqual({ n: 0, enSombreador: false });
  });

  it('las puntadas del anillo van parejas: ninguna queda más larga que otra', () => {
    const [n, k1, k2, k3] = puntadasAlrededor([w, h]), en = (t: number) => ((t + k1 * Math.sin(2 * t) + k2 * Math.sin(4 * t) + k3 * Math.sin(6 * t)) / (2 * Math.PI)) * n;
    const a = w / 2 + 0.15, b = h / 2 + 0.15, D = 0.01, largos = Array.from({ length: 200 }, (_, i) => { const t = (i / 200) * 2 * Math.PI; return Math.hypot(a * (Math.cos(t + D) - Math.cos(t)), b * (Math.sin(t + D) - Math.sin(t))) / (en(t + D) - en(t)); });
    expect(Math.max(...largos) / Math.min(...largos)).toBeLessThan(1.1);
    expect(Math.min(...largos)).toBeGreaterThan(0.12);
  });

  it('ningún logo queda colgando de una orilla de la piel', () => {
    const en = plano([new Group()]);
    expect(en([1, 5, 0])).toEqual([1, 5, 0]);
    for (const s of [-1, 1]) {
      const x = en([s * 4.8, 5, 0])[0] * s;
      expect(x + w / 2).toBeLessThanOrEqual(5);
      expect(x + w / 2).toBeGreaterThan(4.7);
      const parado = en([s * 4.8, 5, 0], 90)[0] * s; // de pie cabe más cerca
      expect(parado + h / 2).toBeLessThanOrEqual(5);
      expect(parado).toBeGreaterThan(x);
    }
    expect(en([0, 9.9, 0])[1] + h / 2).toBeLessThanOrEqual(10);
  });

  it('volver a colocarlo donde quedó no lo mueve, tampoco en la orilla de una curva', () => {
    const R = 6, N = 40, pos: number[] = [], nor: number[] = [], idx: number[] = []; // media lata de 10 de alto
    for (let i = 0; i <= N; i++) for (const y of [0, 10]) { const a = (i / N - 0.5) * Math.PI; pos.push(R * Math.sin(a), y, R * Math.cos(a)); nor.push(Math.sin(a), 0, Math.cos(a)); }
    for (let i = 0; i < N; i++) idx.push(2 * i, 2 * i + 2, 2 * i + 3, 2 * i, 2 * i + 3, 2 * i + 1);
    const { l } = plano([new Group()], { pos: new Float32Array(pos), nor: new Float32Array(nor), idx: new Uint32Array(idx) });
    let movidos = 0;
    for (let a = 0; a <= 1.5; a += 0.05) for (const y of [0.8, 5, 9.5]) for (const giro of [0, 30, 90]) {
      const centro: Vec3 = [R * Math.sin(a), y, R * Math.cos(a)], eje: Vec3 = [Math.sin(a), 0, Math.cos(a)];
      l.mover('ovalo', { centro, eje, escala: 1, giro });
      const una = l.pose('ovalo')!;
      if (Math.hypot(...una.centro.map((v, i) => v - centro[i]!)) > 0.1) movidos++;
      l.mover('ovalo', una);
      expect(Math.hypot(...l.pose('ovalo')!.centro.map((v, i) => v - una.centro[i]!)), `${a} ${y} ${giro}`).toBeLessThan(0.02);
    }
    expect(movidos).toBeGreaterThan(20); // que sí se haya probado donde hay que correrlo
  });

  it('sabe si se apoya: en una tira angosta uno grande no, y uno chico sí', () => {
    const { l } = plano([new Group()]), en = (escala: number) => l.seApoya('ovalo', { centro: [0, 5, 0], eje: [0, 0, 1], escala, giro: 0 });
    expect([en(1), en(0.5), en(14 / w)]).toEqual([true, true, false]);
  });

  it('en el par todo sigue igual: sólo lo detiene la orilla del puño', () => {
    expect(plano([new Group(), new Group()])([4.8, 5, 0])).toEqual([4.8, 5, 0]);
  });
});
