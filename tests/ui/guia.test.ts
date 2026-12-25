import { beforeEach, describe, expect, it } from 'vitest';
import { crearDiseno } from '../../src/model/diseno';
import { calcularRuta, huella, SIN_AVANCE, type Avance } from '../../src/model/ruta';
import { aprendio, cerrarSenal, encenderGuia, useGuia, type Leccion } from '../../src/ui/guia/estado';
import { senalDe, type Situacion } from '../../src/ui/guia/senal';
import { palabras } from '../../src/model/producto';
import { careta, catalogo, molde } from '../helpers/datos';

const diseno = crearDiseno(molde, catalogo, 'Prueba'), vistas = molde.modelo3d!.vistas, dorso = { id: 'dorso', nombre: 'Dorso', acabados: 5 };
const TODO: Leccion[] = ['empezar', 'zona', 'color', 'acabado', 'girar', 'logo', 'mover', 'aplicacion', 'revisar'];
const senal = ({ avance = {}, ...s }: Partial<Omit<Situacion, 'ruta'>> & { avance?: Partial<Avance> } = {}) => {
  const con3D = s.con3D ?? true;
  return senalDe({
    activa: true, pausa: false, despedida: false, sabe: ['empezar'], pantalla: 'editor', con3D, t: palabras(molde.producto), vistas, vista: 'dorso', pestana: 'color', viendoVistas: false, enLista: false,
    zona: dorso, turno: false, logo: null, ruta: calcularRuta(diseno, molde, catalogo, { ...SIN_AVANCE, ...avance }, con3D), ...s,
  });
};
const listo = { asiVan: true, sinLogo: true };

describe('la guía habla del producto abierto', () => {
  it('concuerda con su género', () => {
    const textos = (de: typeof molde) => {
      const t = palabras(de.producto), n = Object.keys(calcularRuta(diseno, molde, catalogo, SIN_AVANCE, true)).length;
      expect(n).toBeGreaterThan(0);
      return [{}, { sabe: ['zona', 'color'] as Leccion[], avance: { zonas: ['dorso'] } }, { sabe: TODO, avance: { ...listo, vistas: vistas.map((v) => v.id) }, pantalla: 'revisar' as const }, { sabe: TODO, avance: listo }, { sabe: TODO, avance: { ...listo, de: 'otra', vistas: ['dorso'] } }]
        .map((s) => senal({ ...s, t })?.dice ?? '').join(' | ');
    };
    expect(textos(careta)).not.toMatch(/guante|completo|Mándalo|[Rr]ev[ií]s\w*lo/);
    expect(textos(molde)).not.toMatch(/careta|completa\b|Mándala|[Rr]ev[ií]s\w*la/);
  });
});

describe('qué señala la guía', () => {
  it('la primera vez va de empezar a mandar, un paso a la vez', () => {
    const { id: logo } = { id: 'e1' }, propio = { id: logo, nombre: 'IVÁN', propio: true };
    expect([
      senal({ pantalla: 'bienvenida', sabe: [] }),
      senal(),
      senal({ sabe: ['zona'], turno: true }),
      senal({ sabe: ['zona', 'color'], avance: { zonas: ['dorso'] } }),
      senal({ sabe: ['zona', 'color', 'girar'], avance: { zonas: ['dorso'] } }),
      senal({ sabe: ['zona', 'color', 'girar', 'acabado'], avance: { zonas: ['dorso'] } }),
      senal({ sabe: ['zona', 'color', 'girar', 'acabado'], avance: { asiVan: true } }),
      senal({ sabe: ['zona', 'color', 'girar', 'acabado'], avance: { asiVan: true }, pestana: 'logos' }),
      senal({ sabe: ['zona', 'color', 'girar', 'acabado', 'logo'], logo: propio }),
      senal({ sabe: ['zona', 'color', 'girar', 'acabado', 'logo', 'mover'], logo: propio }),
      senal({ sabe: TODO, logo: propio }),
      senal({ sabe: TODO, avance: listo }),
      senal({ sabe: TODO, avance: listo, pantalla: 'revisar', vista: null }),
      senal({ sabe: TODO, avance: { ...listo, de: huella(diseno), vistas: vistas.map((v) => v.id) }, pantalla: 'revisar' }),
    ].map((s) => s?.id)).toEqual(['empezar', 'zona', 'color', 'girar', 'acabado', 'sigue', 'logo', 'logo', 'mover', 'aplicacion', 'listo', 'revisar', 'vistas', 'mandar']);
  });

  it('sigue a quien se va por otro lado', () => {
    expect(senal({ sabe: [], turno: true })).toMatchObject({ id: 'color', de: 'Dorso' }); // ya eligió: no le pide elegir
    expect(senal({ sabe: [], logo: { id: 'espada', nombre: 'Espada', propio: false } })!.id).toBe('aplicacion');
    expect(senal({ sabe: TODO, pestana: 'logos', avance: { sinLogo: true } })).toMatchObject({ id: 'faltan', blancos: [{ control: 'abrir-colores' }] });
  });

  it('en revisar señala el lado que falta, y calla mientras se ve', () => {
    const falta = vistas[1]!, avance = { ...listo, de: huella(diseno), vistas: [vistas[0]!.id] };
    expect(senal({ pantalla: 'revisar', avance, vista: vistas[0]!.id })!.blancos).toEqual([{ control: `vista:${falta.id}` }]);
    expect(senal({ pantalla: 'revisar', avance, vista: falta.id })).toBeNull();
  });

  it('en revisar pide decidir lo que falta, sin darlo por hecho', () => {
    const visto = { de: huella(diseno), vistas: vistas.map((v) => v.id) };
    expect(senal({ pantalla: 'revisar', avance: visto })!.blancos).toEqual([{ control: 'asi-van' }]);
    expect(senal({ pantalla: 'revisar', avance: { ...visto, asiVan: true } })!.blancos).toEqual([{ control: 'sin-logo' }]);
  });

  it('sin 3D no pide girar ni poner logos', () => {
    expect(senal({ con3D: false, sabe: ['zona', 'color', 'acabado'], avance: { zonas: ['dorso'] } })).toMatchObject({ id: 'sigue', blancos: [{ control: 'siguiente' }] });
    expect(senal({ con3D: false, sabe: ['zona', 'color', 'acabado'], avance: { asiVan: true } })!.id).toBe('revisar');
  });

  it('apagada o en pausa no señala nada, y al apagarse dice dónde se prende', () => {
    expect([senal({ activa: false }), senal({ pausa: true })]).toEqual([null, null]);
    expect(senal({ activa: false, despedida: true })!.blancos).toEqual([{ control: 'guiame' }]);
  });
});

describe('cerrar señales', () => {
  beforeEach(encenderGuia);

  it('la primera × sólo quita ésa; la segunda seguida apaga la guía', () => {
    cerrarSenal('zona');
    expect(useGuia.getState()).toMatchObject({ activa: true, pausa: true, sabe: ['zona'] });
    cerrarSenal('sigue');
    expect(useGuia.getState()).toMatchObject({ activa: false, despedida: true });
    encenderGuia();
    expect(useGuia.getState()).toMatchObject({ activa: true, despedida: false, sabe: [] });
  });

  it('hacer caso entre una y otra la mantiene prendida', () => {
    cerrarSenal('zona');
    aprendio('color');
    cerrarSenal('girar');
    expect(useGuia.getState().activa).toBe(true);
  });
});
