import { BoxGeometry, Group, Mesh, Texture, type MeshPhysicalMaterial } from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { Logos } from '../../src/engine3d/logos';
import type { EstilosLogos3D, Vec3 } from '../../src/engine3d/tipos';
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
