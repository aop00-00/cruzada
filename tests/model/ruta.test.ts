import { describe, expect, it } from 'vitest';
import { crearDiseno, type Diseno } from '../../src/model/diseno';
import { calcularRuta, huella, loQueSeManda, SIN_AVANCE, type Avance } from '../../src/model/ruta';
import { catalogo, molde } from '../helpers/datos';
import { imagen } from '../helpers/elementos';

const nuevo = () => crearDiseno(molde, catalogo, 'Prueba'), vistas = molde.modelo3d!.vistas.map((v) => v.id);
const ruta = (d: Diseno, a: Partial<Avance> = {}, con3D = true) => calcularRuta(d, molde, catalogo, { ...SIN_AVANCE, ...a }, con3D);
const pintar = (d: Diseno, zona: string, colorId: string): Diseno => ({ ...d, zonas: { ...d.zonas, [zona]: { ...d.zonas[zona]!, colorId } } });

describe('en qué va un diseño', () => {
  it('uno nuevo empieza por los colores y no lleva nada', () => {
    const r = ruta(nuevo());
    expect([r.actual, r.decididas, r.faltan.length, r.faltaLogo]).toEqual(['colores', 0, molde.zonas.length, true]);
    expect(r.pasos.map((p) => p.estado)).toEqual(['actual', 'pendiente', 'pendiente', 'pendiente']);
  });

  it('cuenta la parte pintada, y la que se dejó igual a propósito', () => {
    const otro = catalogo.colores.colores.find((c) => c.id !== nuevo().zonas['dorso']!.colorId)!.id;
    expect(ruta(pintar(nuevo(), 'dorso', otro)).decididas).toBe(1);
    expect(ruta(pintar(nuevo(), 'dorso', otro), { zonas: ['dorso', 'muneca'] }).decididas).toBe(2);
  });

  it('con todo pintado sigue el logo; con logo, o sin él a propósito, sigue revisar', () => {
    const d = nuevo(), conLogo = { ...d, elementos: [imagen('e1')] };
    expect(ruta(d, { asiVan: true }).actual).toBe('logos');
    expect(ruta(d, { asiVan: true, sinLogo: true }).actual).toBe('revisar');
    expect(ruta(conLogo, { asiVan: true }).actual).toBe('revisar');
    expect(ruta(conLogo, { asiVan: true, sinLogo: true }).sinLogo).toBe(false); // le puso uno
  });

  it('lo revisado vale para el guante que se vio: si cambia, hay que volver a verlo', () => {
    const d = { ...nuevo(), elementos: [imagen('e1')] }, a = { asiVan: true, vistas, de: huella(d) };
    expect(ruta(d, a).actual).toBe('mandar');
    expect(ruta({ ...d, nombre: 'Otro', editado: 'x' }, a).actual).toBe('mandar');
    const cambiado = ruta({ ...d, elementos: [] }, { ...a, sinLogo: true });
    expect([cambiado.actual, cambiado.cambio, cambiado.vistasVistas]).toEqual(['revisar', true, []]);
    expect(ruta(d, { ...a, vistas: vistas.slice(1) }).actual).toBe('revisar');
  });

  it('la ficha cuenta mientras el guante, su nombre y las notas sigan iguales', () => {
    const d = { ...nuevo(), elementos: [imagen('e1')], notas: '12 pares' }, a = { asiVan: true, vistas, de: huella(d), mandado: loQueSeManda(d) };
    const si = ruta(d, a), paso = (r: typeof si) => r.pasos.at(-1)!;
    expect([si.mandado, si.fichaVieja, si.actual, paso(si).estado]).toEqual([true, false, 'mandar', 'hecho']);
    expect(ruta(d, { ...a, mandado: '' }).fichaVieja).toBe(false); // nunca se ha sacado
    for (const otro of [{ ...d, notas: '13 pares' }, { ...d, nombre: 'Otro' }, { ...d, elementos: [imagen('e1', { giro: 5 })] }]) {
      const r = ruta(otro, a);
      expect([r.mandado, r.fichaVieja]).toEqual([false, true]);
      expect(paso(r).detalle).not.toBe(paso(ruta(d, { ...a, mandado: '' })).detalle); // dice que cambió
    }
    expect(ruta({ ...d, editado: 'x' }, a).mandado).toBe(true);
  });

  it('haberlo visto no perdona lo que falta', () => {
    const d = nuevo();
    expect(ruta(d, { vistas, de: huella(d) }).actual).toBe('colores');
  });

  it('en un equipo sin 3D no pide logos y se revisan los lados del molde plano', () => {
    const d = nuevo(), a = { asiVan: true, de: huella(d), vistas: molde.vistas.map((v) => v.id) };
    // El orden en que se guardaron las cosas no es un cambio.
    expect(huella({ ...d, zonas: Object.fromEntries(Object.entries(d.zonas).reverse()) })).toBe(huella(d));
    expect(ruta(d, { asiVan: true }, false).pasos.map((p) => p.id)).toEqual(['colores', 'revisar', 'mandar']);
    expect([ruta(d, { asiVan: true }, false).actual, ruta(d, a, false).actual]).toEqual(['revisar', 'mandar']);
  });

  it('dice cómo va cada logo: de qué color, con qué técnica y si es del cliente', () => {
    const r = ruta({ ...nuevo(), elementos: [imagen('e1', { colorId: 'negro' }), imagen('e2', { aplicacionId: molde.modelo3d!.aplicaciones.find((x) => x.tecnica === 'grabado')!.id })] });
    expect(r.propios).toBe(2);
    expect(r.logos.slice(0, 2).map((l) => l.color)).toEqual(['Negro', 'Sin color']);
    expect(r.logos.filter((l) => !l.propio)).toHaveLength(Object.keys(molde.modelo3d!.logos).length);
    expect(r.logos.every((l) => l.nombre && l.aplicacion && l.color && !l.nombre.includes('«'))).toBe(true);
  });
});
