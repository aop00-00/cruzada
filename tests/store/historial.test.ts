import { beforeEach, describe, expect, it } from 'vitest';
import { crearDiseno } from '../../src/model/diseno';
import { SIN_AVANCE } from '../../src/model/ruta';
import { avanceDe, marcarZona, useAvance } from '../../src/store/avance';
import { useDiseno } from '../../src/store/diseno';
import { andar } from '../../src/store/historial';
import { catalogo, molde } from '../helpers/datos';
import { imagen } from '../helpers/elementos';

const d = () => useDiseno.getState().diseno!, h = () => useDiseno.temporal.getState();
const pintar = (zona: string, colorId: string) => { useDiseno.getState().cambiarZona(zona, { colorId }); marcarZona(zona); };
const decididas = () => avanceDe(d().id).zonas;

beforeEach(() => {
  useAvance.setState({ de: {} });
  useDiseno.getState().cargar(crearDiseno(molde, catalogo, 'Uno'));
});

describe('deshacer y rehacer', () => {
  it('dice qué partes y qué logos cambiaron', () => {
    pintar('dorso', 'negro');
    pintar('muneca', 'oro');
    useDiseno.getState().cambiarLogo('espada', { escala: 0.7 });
    useDiseno.getState().agregarElemento(imagen('e1'));
    expect(andar('undo')).toEqual({ zonas: [], logos: ['e1'] });
    expect(andar('undo')).toEqual({ zonas: [], logos: ['espada'] });
    expect(andar('undo')).toEqual({ zonas: ['muneca'], logos: [] });
    expect(andar('redo')).toEqual({ zonas: ['muneca'], logos: [] });
    expect(andar('redo')).toEqual({ zonas: [], logos: ['espada'] });
    expect(andar('redo')).toEqual({ zonas: [], logos: ['e1'] });
    expect(andar('redo')).toBeNull();
  });

  it('el nombre no es un paso, y se queda el que tiene', () => {
    pintar('dorso', 'negro');
    useDiseno.getState().renombrar('Dos');
    expect([d().nombre, h().pastStates.length]).toEqual(['Dos', 1]);
    andar('undo');
    expect([d().nombre, d().zonas['dorso']!.colorId === 'negro', h().pastStates.length, h().futureStates.length]).toEqual(['Dos', false, 0, 1]);
    andar('redo');
    expect([d().nombre, d().zonas['dorso']!.colorId, h().pastStates.length]).toEqual(['Dos', 'negro', 1]);
  });

  it('una parte vuelve a estar sin decidir, y al rehacer, decidida', () => {
    pintar('dorso', 'negro');
    pintar('muneca', 'oro');
    andar('undo');
    expect(decididas()).toEqual(['dorso']);
    andar('undo');
    expect(decididas()).toEqual([]);
    andar('redo');
    andar('redo');
    expect(decididas()).toEqual(['dorso', 'muneca']);
    andar('undo');
    expect(decididas()).toEqual(['dorso']);
  });

  it('la que ya se había dado por buena sigue así', () => {
    marcarZona('dorso'); // «así va bien»
    pintar('dorso', 'negro');
    andar('undo');
    expect(decididas()).toEqual(['dorso']);
  });

  it('cada cambio lleva su fecha: la foto anterior ya no sirve', async () => {
    const antes = d().editado;
    await new Promise((r) => setTimeout(r, 3));
    pintar('dorso', 'negro');
    await new Promise((r) => setTimeout(r, 3));
    const pintado = d().editado;
    andar('undo');
    expect(new Set([antes, pintado, d().editado]).size).toBe(3);
    expect(SIN_AVANCE.zonas).toEqual([]);
  });

  it('las notas no gastan un paso, y deshacer no las regresa', () => {
    const pasos = () => useDiseno.temporal.getState().pastStates.length, { anotar } = useDiseno.getState();
    pintar('dorso', 'negro');
    const van = pasos(), editado = d().editado;
    anotar('12 pares');
    anotar('12 pares, urgente');
    expect([pasos(), d().notas]).toEqual([van, '12 pares, urgente']);
    expect(d().editado >= editado).toBe(true);
    andar('undo');
    expect([d().notas, d().zonas['dorso']!.colorId]).not.toContain('negro');
    expect(d().notas).toBe('12 pares, urgente');
    andar('redo');
    expect([d().notas, d().zonas['dorso']!.colorId]).toEqual(['12 pares, urgente', 'negro']);
    anotar('');
    expect('notas' in JSON.parse(JSON.stringify(d()))).toBe(false);
  });
});
