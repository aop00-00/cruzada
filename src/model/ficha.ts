import { esColorPersonalizado, hexDeColor, nombreDeColor, type Catalogo } from './catalogo';
import { logoDe, logoOriginal, mismaPose, nombreDeElemento, type Diseno } from './diseno';
import type { Molde, Producto } from './molde';
import { esPar } from './producto';

/** Todo lo que la ficha dice con palabras. Aquí no se dibuja nada. */
export interface DatosFicha {
  nombre: string;
  molde: string;
  producto: Producto;
  /** Son dos piezas en espejo. */
  par: boolean;
  zonas: ZonaDeFicha[];
  logos: LogoDeFicha[];
  notas: string;
  /** Los nombres de color todavía no son los del proveedor. */
  provisional: boolean;
}

export interface ColorDeFicha {
  /** Nombre del proveedor, o «Color personalizado». */
  nombre: string;
  /** Null si no es de un solo color. */
  hex: string | null;
  personalizado: boolean;
}

export interface ZonaDeFicha {
  id: string;
  numero: number;
  nombre: string;
  /** De una zona que es parte de un logo, cómo se aplica. */
  material: string;
  /** Null si sólo se le elige color. */
  acabado: string | null;
  color: ColorDeFicha;
}

export interface LogoDeFicha {
  id: string;
  /** Con qué se busca en el guante: una letra, o el número de su zona si todo el logo es una zona. */
  letra: string | null;
  numero: number | null;
  nombre: string;
  /** Lo puso quien diseña. */
  propio: boolean;
  tecnica: string;
  /** Hilo, tinta… */
  insumo: string;
  color: ColorDeFicha;
  /** Está donde lo trae el modelo, y de su tamaño. */
  original: boolean;
  /** Grados, en sentido horario, visto de frente. En un par, en el guante derecho: el izquierdo es un espejo y ahí va al revés. */
  giro: number;
}

/** Cuánto cabe en las notas para que la ficha se pueda leer completa. */
export const NOTAS_MAXIMO = 600;

const SIN_COLOR: ColorDeFicha = { nombre: 'Sin color, marcado en la piel', hex: null, personalizado: false };
const varios = (nombre: string): ColorDeFicha => ({ nombre, hex: null, personalizado: false });

/** Lo que hay que decirle al proveedor para que haga este diseño. */
export function datosDeFicha(d: Diseno, molde: Molde, catalogo: Catalogo): DatosFicha {
  const m = molde.modelo3d, aplicacion = (id: string) => m?.aplicaciones.find((a) => a.id === id);
  const colorDe = (id: string): ColorDeFicha => {
    const personalizado = esColorPersonalizado(id);
    return { nombre: personalizado ? 'Color personalizado' : nombreDeColor(catalogo, id), hex: hexDeColor(catalogo, id), personalizado };
  };
  /** Cómo va cada zona que es parte de un logo: su material es el de la aplicación, no el del catálogo. */
  const enLogo = new Map(Object.entries(m?.logos ?? {}).flatMap(([id, l]) => l.capas.flatMap((c) => (c.zona ? [[c.zona, aplicacion(logoDe(d, id)!.aplicacionId)] as const] : []))));

  const zonas = molde.zonas.map((z): ZonaDeFicha => {
    const v = d.zonas[z.id]!, a = enLogo.get(z.id);
    return {
      id: z.id, numero: z.numero, nombre: z.nombre,
      material: a?.nombre ?? catalogo.materiales.materiales.find((x) => x.id === v.materialId)?.nombre ?? v.materialId,
      acabado: z.acabadosPermitidos.length > 1 ? (molde.acabados.find((x) => x.id === v.acabadoId)?.nombre ?? v.acabadoId) : null,
      color: a?.tecnica === 'grabado' ? SIN_COLOR : colorDe(v.colorId),
    };
  });

  let letras = 0;
  const letra = () => String.fromCharCode(65 + letras++);
  const comun = (id: string) => {
    const l = logoDe(d, id)!, a = aplicacion(l.aplicacionId), de = logoOriginal(molde, id);
    return { id, tecnica: a?.nombre ?? '', insumo: a?.insumo ?? 'Color', grabado: a?.tecnica === 'grabado', original: !!de && mismaPose(de, l), giro: l.giro };
  };
  const logos = [
    ...d.elementos.map((e) => {
      const { grabado, ...c } = comun(e.id);
      return { ...c, letra: letra(), numero: null, nombre: nombreDeElemento(e), propio: true, color: grabado ? SIN_COLOR : e.colorId ? colorDe(e.colorId) : varios('Colores de su imagen') };
    }),
    ...Object.entries(m?.logos ?? {}).map(([id, l]) => {
      const { grabado, ...c } = comun(id), suyas = l.capas.flatMap((x) => zonas.find((z) => z.id === x.zona) ?? []), entero = suyas.length === l.capas.length && suyas.length === 1;
      const color = grabado ? SIN_COLOR : entero ? suyas[0]!.color : varios(suyas.length ? `Colores de la marca y parte ${suyas[0]!.numero}` : 'Colores de la marca');
      return { ...c, letra: entero ? null : letra(), numero: entero ? suyas[0]!.numero : null, nombre: l.nombre, propio: false, color };
    }),
  ];
  return { nombre: d.nombre, molde: molde.nombre, producto: molde.producto, par: esPar(molde), zonas, logos, notas: (d.notas ?? '').trim(), provisional: catalogo.colores.provisional };
}
