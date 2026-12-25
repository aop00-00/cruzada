import { beforeEach, describe, expect, it } from 'vitest';
import { crearDiseno, logoOriginal } from '../../src/model/diseno';
import { mismaPose } from '../../src/model/diseno';
import { useDiseno } from '../../src/store/diseno';
import { conLogoEnVivo, useUI } from '../../src/store/ui';
import { catalogo, molde } from '../helpers/datos';
import { imagen, texto } from '../helpers/elementos';

const pasos = () => useDiseno.temporal.getState().pastStates.length;
const logo = (id: string) => useDiseno.getState().diseno!.logos[id]!;
const { cambiarLogo, restablecerLogo, cargar } = useDiseno.getState();
const original = logoOriginal(molde, 'espada')!;
const enPulgar = { centro: [3.4, 6.2, 1.1] as [number, number, number], eje: [0.8, 0.1, 0.6] as [number, number, number], escala: 0.5, giro: 20 };

beforeEach(() => {
  cargar(crearDiseno(molde, catalogo));
  useUI.setState({ logoSeleccionado: null, logoEnVivo: null, zonaSeleccionada: 'dorso' });
});

describe('historial de logos', () => {
  it('cada cambio es un paso y deshacer regresa el logo completo', () => {
    cambiarLogo('espada', enPulgar);
    cambiarLogo('espada', { aplicacionId: 'bordado' });
    expect(pasos()).toBe(2);
    expect(logo('espada')).toEqual({ ...enPulgar, aplicacionId: 'bordado' });
    useDiseno.temporal.getState().undo();
    expect(logo('espada')).toEqual({ ...enPulgar, aplicacionId: 'impreso' });
    useDiseno.temporal.getState().undo();
    expect(logo('espada')).toEqual(original);
    useDiseno.temporal.getState().redo();
    expect(logo('espada').centro).toEqual(enPulgar.centro);
  });

  it('no toca a los demás logos ni a las zonas', () => {
    const antes = useDiseno.getState().diseno!;
    cambiarLogo('espada', enPulgar);
    const d = useDiseno.getState().diseno!;
    expect(d.zonas).toBe(antes.zonas);
    expect(d.logos['caballero']).toBe(antes.logos['caballero']);
  });

  it('un cambio que deja todo igual no gasta un paso', () => {
    cambiarLogo('espada', { centro: [...original.centro], eje: [...original.eje], escala: 1, giro: 0 });
    cambiarLogo('espada', { aplicacionId: 'impreso' });
    cambiarLogo('no-existe', { escala: 2 });
    expect(pasos()).toBe(0);
  });

  it('volver a su lugar conserva la aplicación, es un paso y no se repite', () => {
    cambiarLogo('espada', { ...enPulgar, aplicacionId: 'foil' });
    expect(mismaPose(logo('espada'), original)).toBe(false);
    restablecerLogo('espada', original);
    expect(logo('espada')).toEqual({ ...original, aplicacionId: 'foil' });
    expect(mismaPose(logo('espada'), original)).toBe(true);
    expect(pasos()).toBe(2);
    restablecerLogo('espada', original);
    expect(pasos()).toBe(2);
  });
});

describe('cambio en vivo', () => {
  const ui = () => useUI.getState();

  it('se ve sin guardarse, y al soltar es un solo paso', () => {
    ui().seleccionarLogo('espada', 'espada');
    for (const escala of [0.9, 0.8, 0.7]) ui().previsualizarLogo('espada', { escala });
    const d = useDiseno.getState().diseno!;
    expect(conLogoEnVivo(d, ui().logoEnVivo).logos['espada']!.escala).toBe(0.7);
    expect(d.logos['espada']!.escala).toBe(1);
    expect(pasos()).toBe(0);
    ui().confirmarLogo();
    expect(logo('espada').escala).toBe(0.7);
    expect(ui().logoEnVivo).toBeNull();
    expect(pasos()).toBe(1);
    ui().confirmarLogo();
    expect(pasos()).toBe(1);
  });

  it('regresar al valor de antes no deja paso ni cambio pendiente', () => {
    ui().previsualizarLogo('espada', { giro: 45 });
    ui().previsualizarLogo('espada', { giro: 0 });
    ui().confirmarLogo();
    expect(pasos()).toBe(0);
    expect(ui().logoEnVivo).toBeNull();
  });

  it('deshacer y rehacer lo descartan', () => {
    cambiarLogo('espada', { giro: 45 });
    ui().previsualizarLogo('espada', { giro: 90 });
    useDiseno.temporal.getState().undo();
    expect(ui().logoEnVivo).toBeNull();
    ui().previsualizarLogo('espada', { giro: 90 });
    useDiseno.temporal.getState().redo();
    expect(ui().logoEnVivo).toBeNull();
    ui().confirmarLogo();
    expect(logo('espada').giro).toBe(45);
  });

  it('sin cambio en vivo devuelve el mismo diseño', () => {
    const d = useDiseno.getState().diseno!;
    expect(conLogoEnVivo(d, null)).toBe(d);
    expect(conLogoEnVivo(d, { id: 'no-existe', cambios: { giro: 3 } })).toBe(d);
  });
});

describe('selección', () => {
  const ui = () => useUI.getState();

  it('elegir una zona suelta el logo; elegir un logo no anima la zona', () => {
    const pulso = ui().pulsoSeleccion;
    ui().seleccionarLogo('ovalo', null);
    expect(ui()).toMatchObject({ logoSeleccionado: 'ovalo', zonaSeleccionada: null, pulsoSeleccion: pulso });
    ui().seleccionarZona('muneca');
    expect(ui()).toMatchObject({ logoSeleccionado: null, zonaSeleccionada: 'muneca', pulsoSeleccion: pulso + 1 });
  });

  it('marcar la vista no pide mover la cámara', () => {
    const pulso = ui().pulsoVista;
    ui().marcarVista3d('palma');
    expect(ui()).toMatchObject({ vista3d: 'palma', pulsoVista: pulso });
    ui().setVista3d('palma');
    expect(ui().pulsoVista).toBe(pulso + 1);
  });
});

describe('selector de color libre', () => {
  const color = () => useDiseno.getState().diseno!.zonas.dorso!.colorId;
  const pasos = () => useDiseno.temporal.getState().pastStates.length;

  it('deslizar por los colores es un solo paso; abrirlo otra vez es otro', () => {
    const { cambiarZona, cambiarLogo } = useDiseno.getState();
    const antes = color(), n = pasos();
    for (const c of ['#111111', '#222222', '#333333']) cambiarZona('dorso', { colorId: c }, 'libre-1');
    expect(pasos()).toBe(n + 1);
    cambiarZona('dorso', { colorId: '#444444' }, 'libre-2');
    cambiarLogo('espada', { giro: 77 });
    cambiarZona('dorso', { colorId: '#555555' }, 'libre-2');
    expect(pasos()).toBe(n + 4);
    useDiseno.temporal.getState().undo(4);
    expect(color()).toBe(antes);
  });
});

describe('logos y textos propios', () => {
  const { agregarElemento, cambiarElemento, eliminarElemento } = useDiseno.getState();
  const elementos = () => useDiseno.getState().diseno!.elementos;
  const { undo, redo } = useDiseno.temporal.getState();

  it('agregar, cambiar, mover y eliminar son un paso cada uno, y todo se deshace', () => {
    agregarElemento(imagen('a'));
    agregarElemento(texto('b'));
    cambiarElemento('b', { texto: 'CAMPEÓN', tipografiaId: 'cinzel' });
    cambiarLogo('b', enPulgar);
    cambiarLogo('b', { aplicacionId: 'bordado' });
    eliminarElemento('a');
    expect(pasos()).toBe(6);
    expect(elementos()).toEqual([texto('b', { texto: 'CAMPEÓN', tipografiaId: 'cinzel', ...enPulgar, aplicacionId: 'bordado' })]);
    undo();
    expect(elementos().map((e) => e.id)).toEqual(['a', 'b']);
    undo(5);
    expect(elementos()).toEqual([]);
    redo(2);
    expect(elementos()).toEqual([imagen('a'), texto('b')]);
  });

  it('no toca a los demás ni gasta pasos si nada cambia', () => {
    agregarElemento(imagen('a'));
    agregarElemento(texto('b'));
    const [a] = elementos(), { logos } = useDiseno.getState().diseno!;
    cambiarElemento('b', { colorId: 'oro' });
    expect(elementos()[0]).toBe(a);
    expect(useDiseno.getState().diseno!.logos).toBe(logos);
    cambiarElemento('b', { colorId: 'oro' });
    cambiarLogo('b', { giro: 0 });
    cambiarElemento('no-existe', { colorId: 'oro' });
    eliminarElemento('no-existe');
    expect(pasos()).toBe(3);
  });

  it('deslizar en el selector de color es un solo paso', () => {
    agregarElemento(texto('b'));
    for (const c of ['#111111', '#222222', '#333333']) cambiarElemento('b', { colorId: c }, 'g1');
    expect(pasos()).toBe(2);
    cambiarElemento('b', { colorId: '#444444' }, 'g2');
    expect(pasos()).toBe(3);
    undo(2);
    expect(elementos()[0]!.colorId).toBe('negro');
  });

  it('también se ven en vivo mientras se cambia su tamaño', () => {
    agregarElemento(imagen('a'));
    useUI.getState().previsualizarLogo('a', { escala: 2 });
    const d = useDiseno.getState().diseno!;
    expect(conLogoEnVivo(d, useUI.getState().logoEnVivo).elementos[0]!.escala).toBe(2);
    expect(d.elementos[0]!.escala).toBe(1);
  });
});
