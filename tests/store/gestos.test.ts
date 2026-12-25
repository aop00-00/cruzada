import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { PoseLogo } from '../../src/engine3d/tipos';
import { cambioPellizco, envolver, ESPERA_LEVANTAR, Gestos, iman, PAUSA_RUEDA, type Punto } from '../../src/ui/gestos';
import { sentidoDeGiro, zonaDeLogo } from '../../src/ui/logos';

describe('cuentas', () => {
  const p = (x: number, y: number): Punto => ({ x, y });

  it('envuelve los grados por el camino corto', () => {
    expect([0, 180, -180, 190, -190, 360, 725].map(envolver)).toEqual([0, 180, -180, -170, 170, 0, 5]);
  });
  it('dos dedos: proporción y giro horario positivo en pantalla', () => {
    const c = cambioPellizco([p(0, 0), p(100, 0)], [p(0, 0), p(0, 200)]);
    expect(c.factor).toBeCloseTo(2);
    expect(c.giro).toBeCloseTo(90);
  });
  it('cruzar los 180° no da una vuelta completa', () => {
    const c = cambioPellizco([p(0, 0), p(-100, 5)], [p(0, 0), p(-100, -5)]);
    expect(Math.abs(c.giro)).toBeLessThan(10);
  });
  it('dedos encimados no cambian nada', () => {
    expect(cambioPellizco([p(5, 5), p(5, 5)], [p(0, 0), p(90, 0)])).toEqual({ factor: 1, giro: 0 });
  });
  it('el imán sólo pega cerca del múltiplo', () => {
    expect([0, 3, -4, 5, 41, 49, 50, -176, 178].map((v) => iman(v, 45, 4))).toEqual([0, 0, -0, 5, 45, 45, 50, -180, 180]);
  });
  it('el giro se lee según el guante que se ve', () => {
    expect(sentidoDeGiro('derecho', [0, 0, -1])).toBe(1);
    expect(sentidoDeGiro('izquierdo', [0, 0, 1])).toBe(-1);
    expect(sentidoDeGiro('par', [0, 0, -1])).toBe(-1);
    expect(sentidoDeGiro('par', [0, 0, 1])).toBe(1);
  });
  it('zona que da color al logo', () => {
    const l = { nombre: 'x', relieve: 'r', puntadas: 'p', centro: [0, 0, 0], eje: [0, 0, 1], medida: [1, 1], aplicacion: 'a', escala: [0.5, 2] } as const;
    const logos = { a: { ...l, capas: [{ textura: 't' }, { textura: 'u', zona: 'z' }] }, b: { ...l, capas: [{ textura: 't' }] } } as unknown as Parameters<typeof zonaDeLogo>[0]['logos'];
    expect(['a', 'b', 'c'].map((id) => zonaDeLogo({ logos }, id))).toEqual(['z', null, null]);
  });
});

/** Visor de mentira: un logo «espada» en el cuadro 100-200 y el resto es piel. Anota lo que le piden. */
function montar(elegido: string | null) {
  const enLogo = (x: number, y: number) => x >= 100 && x <= 200 && y >= 100 && y <= 200;
  const pose: PoseLogo = { centro: [1, 2, 3], eje: [0, 0, 1], escala: 1, giro: 0 };
  const estado = { elegido, tomado: false, cambio: false };
  const visor = {
    tocarEn: vi.fn((x: number, y: number) => (enLogo(x, y) ? { zona: null, logo: 'espada' } : { zona: 'dorso', logo: null })),
    logoBajo: vi.fn((x: number, y: number, id?: string, _margen?: number) => (enLogo(x, y) && (!id || id === 'espada') ? 'espada' : null)),
    centroEnPantalla: vi.fn((): { x: number; y: number } | null => ({ x: 150, y: 150 })),
    tomarLogo: vi.fn(() => (estado.tomado = true)),
    arrastrarLogo: vi.fn((_x: number, _y: number) => { estado.cambio = true; }),
    transformarLogo: vi.fn((_f: number, _g: number) => { estado.cambio = true; }),
    soltarLogo: vi.fn(() => {
      const r = estado.tomado && estado.cambio ? pose : null;
      estado.tomado = estado.cambio = false;
      return r;
    }),
    girar: vi.fn(),
    acercar: vi.fn(),
    desplazar: vi.fn(),
  };
  const avisos = { logoSeleccionado: () => estado.elegido, tocar: vi.fn(), levantar: vi.fn((id: string) => { estado.elegido = id; }), moviendo: vi.fn(), soltar: vi.fn() };
  return { g: new Gestos(visor, avisos), visor, avisos, estado, pose };
}

describe('gestos sobre el guante', () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });
  const p = (x: number, y: number) => ({ x, y });

  it('tocar avisa qué hay debajo y no mueve nada', () => {
    const { g, visor, avisos } = montar(null);
    g.abajo(1, p(150, 150));
    g.mover(1, p(153, 151));
    g.arriba(1, p(153, 151));
    expect(avisos.tocar).toHaveBeenCalledWith({ zona: null, logo: 'espada', x: 153, y: 151 });
    expect(visor.girar).not.toHaveBeenCalled();
    expect(visor.tomarLogo).not.toHaveBeenCalled();
  });

  it('arrastrar el logo elegido lo mueve y se guarda una vez', () => {
    const { g, visor, avisos, pose } = montar('espada');
    g.abajo(1, p(150, 150));
    g.mover(1, p(170, 150));
    g.mover(1, p(300, 90));
    expect(visor.tomarLogo).toHaveBeenCalledExactlyOnceWith('espada', 150, 150);
    expect(visor.arrastrarLogo).toHaveBeenLastCalledWith(300, 90);
    g.arriba(1, p(300, 90));
    expect(avisos.soltar).toHaveBeenCalledExactlyOnceWith('espada', pose);
    expect(avisos.tocar).not.toHaveBeenCalled();
    expect(visor.girar).not.toHaveBeenCalled();
    expect(avisos.moviendo.mock.calls).toEqual([[true], [false]]);
  });

  it('fuera del logo elegido, o sin elegirlo, el arrastre gira el guante', () => {
    for (const [elegido, x] of [['espada', 50], [null, 150]] as const) {
      const { g, visor } = montar(elegido);
      g.abajo(1, p(x, 150));
      g.mover(1, p(x + 20, 150));
      vi.advanceTimersByTime(ESPERA_LEVANTAR + 50);
      g.mover(1, p(x + 30, 150));
      g.arriba(1, p(x + 30, 150));
      expect(visor.girar).toHaveBeenLastCalledWith(10, 0);
      expect(visor.tomarLogo).not.toHaveBeenCalled();
    }
  });

  it('dejar el dedo sobre un logo lo levanta y sigue arrastrando sin brinco', () => {
    const { g, visor, avisos, pose } = montar(null);
    g.abajo(1, p(150, 150));
    vi.advanceTimersByTime(ESPERA_LEVANTAR);
    expect(avisos.levantar).toHaveBeenCalledExactlyOnceWith('espada');
    g.mover(1, p(155, 150)); // temblor
    expect(visor.arrastrarLogo).not.toHaveBeenCalled();
    g.mover(1, p(160, 150));
    expect(visor.arrastrarLogo).toHaveBeenLastCalledWith(150, 150);
    g.mover(1, p(260, 150));
    expect(visor.arrastrarLogo).toHaveBeenLastCalledWith(250, 150);
    g.arriba(1, p(260, 150));
    expect(avisos.soltar).toHaveBeenCalledExactlyOnceWith('espada', pose);
  });

  it('levantar y soltar sin mover sólo elige', () => {
    const { g, avisos } = montar(null);
    g.abajo(1, p(150, 150));
    vi.advanceTimersByTime(ESPERA_LEVANTAR + 20);
    g.arriba(1, p(151, 150));
    expect(avisos.soltar).toHaveBeenCalledExactlyOnceWith('espada', null);
    expect(avisos.tocar).not.toHaveBeenCalled();
  });

  it('si no se deja levantar, el logo no se mueve', () => {
    const { g, visor, avisos } = montar(null);
    avisos.levantar.mockReturnValue(false as never);
    g.abajo(1, p(150, 150));
    vi.advanceTimersByTime(ESPERA_LEVANTAR);
    g.mover(1, p(260, 150));
    g.arriba(1, p(260, 150));
    expect(visor.tomarLogo).not.toHaveBeenCalled();
    expect(avisos.soltar).not.toHaveBeenCalled();
  });

  it('dedo quieto sobre la piel no levanta nada', () => {
    const { g, avisos } = montar(null);
    g.abajo(1, p(20, 20));
    vi.advanceTimersByTime(ESPERA_LEVANTAR + 20);
    expect(avisos.levantar).not.toHaveBeenCalled();
    g.arriba(1, p(20, 20));
    expect(avisos.tocar).toHaveBeenCalledWith({ zona: 'dorso', logo: null, x: 20, y: 20 });
  });

  it('dos dedos sobre el logo elegido lo escalan y giran; al quitar uno no brinca', () => {
    const { g, visor, avisos } = montar('espada');
    g.abajo(1, p(150, 150));
    g.abajo(2, p(250, 150));
    expect(visor.tomarLogo).toHaveBeenCalledExactlyOnceWith('espada', 150, 150);
    g.mover(2, p(350, 150));
    expect(visor.transformarLogo).toHaveBeenLastCalledWith(2, 0);
    expect(visor.arrastrarLogo).toHaveBeenLastCalledWith(200, 150); // el centro de los dedos avanzó 50
    const n = visor.arrastrarLogo.mock.calls.length;
    g.arriba(1, p(150, 150));
    expect(visor.soltarLogo).not.toHaveBeenCalled();
    g.mover(2, p(354, 150));
    expect(visor.arrastrarLogo).toHaveBeenCalledTimes(n);
    g.mover(2, p(362, 150));
    expect(visor.arrastrarLogo).toHaveBeenLastCalledWith(200, 150);
    g.mover(2, p(372, 150));
    expect(visor.arrastrarLogo).toHaveBeenLastCalledWith(210, 150);
    g.arriba(2, p(372, 150));
    expect(avisos.soltar).toHaveBeenCalledTimes(1);
    expect(visor.acercar).not.toHaveBeenCalled();
    expect(visor.girar).not.toHaveBeenCalled();
  });

  it('basta que el segundo dedo caiga en el logo elegido', () => {
    const { g, visor } = montar('espada');
    g.abajo(1, p(20, 150));
    g.abajo(2, p(120, 150));
    expect(visor.tomarLogo).toHaveBeenCalledExactlyOnceWith('espada', 120, 150);
  });

  it('un segundo dedo durante el arrastre no brinca', () => {
    const { g, visor } = montar('espada');
    g.abajo(1, p(150, 150));
    g.mover(1, p(180, 150));
    g.abajo(2, p(280, 250));
    g.mover(2, p(282, 250));
    expect(visor.arrastrarLogo).toHaveBeenLastCalledWith(181, 150);
    expect(visor.tomarLogo).toHaveBeenCalledTimes(1);
  });

  it('pellizcar alrededor de un logo chico cambia el logo, no el acercamiento', () => {
    const { g, visor, avisos, pose } = montar('espada');
    g.abajo(1, p(60, 150));
    g.abajo(2, p(240, 150));
    g.mover(1, p(105, 150));
    g.mover(2, p(195, 150));
    expect(visor.tomarLogo).toHaveBeenCalledExactlyOnceWith('espada', 150, 150);
    expect(visor.transformarLogo.mock.calls.reduce((k, [f]) => k * f, 1)).toBeCloseTo(0.5);
    expect(visor.arrastrarLogo).toHaveBeenLastCalledWith(150, 150);
    expect(visor.acercar).not.toHaveBeenCalled();
    g.arriba(1, p(105, 150));
    g.arriba(2, p(195, 150));
    expect(avisos.soltar).toHaveBeenCalledExactlyOnceWith('espada', pose);
  });

  it('las flechas mueven el logo elegido y se guarda una vez, al soltar', () => {
    const { g, visor, avisos, pose } = montar('espada');
    g.empujar(8, 0);
    g.empujar(8, 0);
    g.empujar(0, -8);
    expect(visor.tomarLogo).toHaveBeenCalledExactlyOnceWith('espada', 150, 150);
    expect(visor.arrastrarLogo).toHaveBeenLastCalledWith(166, 142);
    expect(avisos.soltar).not.toHaveBeenCalled();
    g.soltarTeclas();
    g.soltarTeclas();
    expect(avisos.soltar).toHaveBeenCalledExactlyOnceWith('espada', pose);
  });

  it('las flechas giran el guante sin logo elegido, y no hacen nada si el logo no se ve', () => {
    const sin = montar(null);
    sin.g.empujar(8, 0);
    expect(sin.visor.girar).toHaveBeenCalledExactlyOnceWith(8, 0);
    const oculto = montar('espada');
    oculto.visor.centroEnPantalla.mockReturnValue(null);
    oculto.g.empujar(8, 0);
    expect(oculto.visor.tomarLogo).not.toHaveBeenCalled();
    expect(oculto.visor.girar).not.toHaveBeenCalled();
  });

  it('dos dedos fuera del logo acercan, y el que queda gira sin brinco', () => {
    const { g, visor, avisos } = montar('espada');
    g.abajo(1, p(0, 0));
    g.abajo(2, p(0, 50));
    g.mover(2, p(0, 100));
    // Se acerca hacia el centro de los dedos y el encuadre los sigue.
    expect(visor.desplazar).toHaveBeenLastCalledWith(0, 25);
    expect(visor.acercar).toHaveBeenLastCalledWith(2, 0, 50);
    g.arriba(1, p(0, 0));
    g.mover(2, p(3, 100));
    expect(visor.girar).toHaveBeenLastCalledWith(3, 0);
    g.arriba(2, p(3, 100));
    expect(avisos.tocar).not.toHaveBeenCalled();
    expect(avisos.soltar).not.toHaveBeenCalled();
  });

  it('un tercer dedo no estorba', () => {
    const { g, visor } = montar('espada');
    g.abajo(1, p(150, 150));
    g.abajo(2, p(250, 150));
    g.abajo(3, p(0, 0));
    g.mover(3, p(90, 90));
    expect(visor.arrastrarLogo).not.toHaveBeenCalled();
  });

  it('si el sistema cancela el dedo a medio arrastre, se guarda y queda limpio', () => {
    const { g, visor, avisos, estado } = montar('espada');
    g.abajo(1, p(150, 150));
    g.mover(1, p(180, 150));
    g.cancelar(1);
    g.cancelar(1);
    expect(avisos.soltar).toHaveBeenCalledTimes(1);
    expect(estado.tomado).toBe(false);
    g.abajo(1, p(20, 20));
    g.mover(1, p(40, 20));
    expect(visor.girar).toHaveBeenCalledWith(20, 0);
  });

  it('cancelar antes de moverse no cuenta como toque ni levanta después', () => {
    const { g, avisos } = montar(null);
    g.abajo(1, p(150, 150));
    g.cancelar(1);
    vi.advanceTimersByTime(1000);
    expect(avisos.tocar).not.toHaveBeenCalled();
    expect(avisos.levantar).not.toHaveBeenCalled();
  });

  it('terminar (al desmontar) suelta el logo tomado', () => {
    const { g, avisos, estado } = montar('espada');
    g.abajo(1, p(150, 150));
    g.mover(1, p(180, 150));
    g.terminar();
    expect(estado.tomado).toBe(false);
    expect(avisos.soltar).toHaveBeenCalledTimes(1);
  });

  it('la rueda sobre el logo elegido cambia su tamaño y se guarda una vez; fuera acerca', () => {
    const { g, visor, avisos } = montar('espada');
    for (let i = 0; i < 4; i++) {
      g.rueda(p(150, 150), -100);
      vi.advanceTimersByTime(PAUSA_RUEDA - 100);
    }
    expect(visor.transformarLogo).toHaveBeenCalledTimes(4);
    expect(visor.transformarLogo.mock.calls[0]![0]).toBeGreaterThan(1);
    expect(avisos.soltar).not.toHaveBeenCalled();
    vi.advanceTimersByTime(PAUSA_RUEDA);
    expect(avisos.soltar).toHaveBeenCalledTimes(1);
    g.rueda(p(20, 20), -100);
    expect(visor.acercar).toHaveBeenCalledTimes(1);
  });
});
