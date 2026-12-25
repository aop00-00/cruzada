import { hexDeColor, nombreDeColor, type Catalogo } from './catalogo';
import { crearDiseno, logoDe, nombreDeElemento, type Diseno } from './diseno';
import type { Molde } from './molde';

/** De guante en blanco a listo para el proveedor. */
export type PasoId = 'colores' | 'logos' | 'revisar' | 'mandar';
export type EstadoPaso = 'hecho' | 'actual' | 'pendiente';
const PASOS: { id: PasoId; nombre: string }[] = [
  { id: 'colores', nombre: 'Colores' },
  { id: 'logos', nombre: 'Logos' },
  { id: 'revisar', nombre: 'Revisar' },
  { id: 'mandar', nombre: 'Mandar' },
];

/**
 * Lo que quien diseña ya decidió, además de lo que se ve en el guante. Tocar una parte no basta: cuenta elegirle color o acabado
 * (aunque sea el que ya traía) o decir «así va bien». Entrar a revisar no da nada por hecho.
 */
export interface Avance {
  /** Partes decididas. */
  zonas: string[];
  /** Vistas ya revisadas, y de qué guante eran: si después cambia, hay que volver a verlo. */
  vistas: string[];
  de: string;
  /** Las partes que no se tocaron van como venían, a propósito. */
  asiVan: boolean;
  /** No lleva logo del cliente, a propósito. */
  sinLogo: boolean;
  /** Cómo era cuando se compartió o descargó su ficha (`loQueSeManda`). Si después cambia, hay que sacarla otra vez. */
  mandado: string;
}
export const SIN_AVANCE: Avance = { zonas: [], vistas: [], de: '', asiVan: false, sinLogo: false, mandado: '' };

export interface RenglonZona { id: string; nombre: string; color: string; hex: string; acabado: string; /** Distinta del guante base, o ya confirmada. */ decidida: boolean }
export interface RenglonLogo { id: string; nombre: string; aplicacion: string; color: string; propio: boolean }

/** Las llaves de un objeto, siempre en el mismo orden: al guardar y volver a leer un diseño pueden cambiar de lugar. */
const enOrden = (_: string, v: unknown) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1))) : v);

/** Cambia si cambia algo que se ve en el guante. El nombre no cuenta; deshacer hasta donde estaba regresa a la misma. */
export const huella = ({ zonas, logos, elementos }: Diseno): string => cifra([zonas, logos, elementos]);
/** Lo mismo, y además cambia con el nombre y las notas: también van en la ficha. */
export const loQueSeManda = ({ nombre, zonas, logos, elementos, notas }: Diseno): string => cifra([nombre, zonas, logos, elementos, notas?.trim() ?? '']);
function cifra(v: unknown): string {
  const t = JSON.stringify(v, enOrden);
  let h = 5381;
  for (let i = 0; i < t.length; i++) h = (h * 33) ^ t.charCodeAt(i);
  return `${(h >>> 0).toString(36)}-${t.length}`;
}

/** Cada parte del guante, en texto. */
function renglonesDeZonas(d: Diseno, molde: Molde, catalogo: Catalogo, { zonas, asiVan }: Avance): RenglonZona[] {
  const base = crearDiseno(molde, catalogo);
  return molde.zonas.map((z) => {
    const v = d.zonas[z.id]!, b = base.zonas[z.id]!;
    return {
      id: z.id, nombre: z.nombre, color: nombreDeColor(catalogo, v.colorId), hex: hexDeColor(catalogo, v.colorId) ?? '#ffffff',
      acabado: molde.acabados.find((a) => a.id === v.acabadoId)?.nombre ?? '', decidida: asiVan || zonas.includes(z.id) || v.colorId !== b.colorId || v.acabadoId !== b.acabadoId,
    };
  });
}

/** Los logos del cliente y los de la marca, en texto. */
function renglonesDeLogos(d: Diseno, molde: Molde, catalogo: Catalogo): RenglonLogo[] {
  const m = molde.modelo3d, aplicacion = (id: string) => m?.aplicaciones.find((a) => a.id === id);
  /** El grabado se marca en la piel: no lleva color. */
  const color = (id: string, colorId: string | null | undefined, sinElegir: string) => (aplicacion(id)?.tecnica === 'grabado' ? 'Sin color' : colorId ? nombreDeColor(catalogo, colorId) : sinElegir);
  return [
    ...d.elementos.map((e) => ({ id: e.id, nombre: nombreDeElemento(e), aplicacion: aplicacion(e.aplicacionId)?.nombre ?? '', color: color(e.aplicacionId, e.colorId, 'Colores originales'), propio: true })),
    ...Object.entries(m?.logos ?? {}).map(([id, l]) => {
      const { aplicacionId } = logoDe(d, id)!, zona = l.capas.find((c) => c.zona)?.zona;
      return { id, nombre: nombreCorto(l.nombre), aplicacion: aplicacion(aplicacionId)?.nombre ?? '', color: color(aplicacionId, zona && d.zonas[zona]?.colorId, 'De la marca'), propio: false };
    }),
  ];
}

/** En qué va un diseño. `con3D` false: en la vista plana no se pueden poner logos, y se revisan los lados del molde plano. */
export function calcularRuta(d: Diseno, molde: Molde, catalogo: Catalogo, a: Avance = SIN_AVANCE, con3D = true) {
  const zonas = renglonesDeZonas(d, molde, catalogo, a), logos = con3D ? renglonesDeLogos(d, molde, catalogo) : [];
  const lados: { id: string }[] = (con3D ? molde.modelo3d?.vistas : null) ?? molde.vistas, alDia = a.de === huella(d), vistasVistas = alDia ? a.vistas : [];
  const faltan = zonas.filter((z) => !z.decidida), decididas = zonas.length - faltan.length, propios = logos.filter((l) => l.propio).length, faltaLogo = con3D && !propios && !a.sinLogo;
  const cambio = !alDia && a.vistas.length > 0, vistoTodo = lados.every((v) => vistasVistas.includes(v.id));
  const hecho: Record<PasoId, boolean> = { colores: !faltan.length, logos: !faltaLogo, revisar: vistoTodo && !faltan.length && !faltaLogo, mandar: a.mandado === loQueSeManda(d) };
  const detalle: Record<PasoId, string> = {
    colores: `${decididas} de ${zonas.length} partes`,
    logos: propios ? `${propios} del cliente` : faltaLogo ? 'Falta el de tu cliente' : 'Sin logo del cliente',
    revisar: cambio ? 'Cambiaste algo' : `${vistasVistas.length} de ${lados.length} lados`,
    mandar: hecho.mandar ? 'Ya tienes la ficha' : a.mandado ? 'Cambió desde tu última ficha' : 'Ficha para el proveedor',
  };
  /** Qué tanto lleva de cada paso, de 0 a 1. */
  const parte: Record<PasoId, number> = { colores: decididas / zonas.length, logos: faltaLogo ? 0 : 1, revisar: vistasVistas.length / lados.length, mandar: 0 };
  const pasos = PASOS.filter((p) => con3D || p.id !== 'logos'), actual = pasos.find((p) => !hecho[p.id])?.id ?? 'mandar';
  return {
    pasos: pasos.map((p) => ({ ...p, detalle: detalle[p.id], parte: hecho[p.id] ? 1 : parte[p.id], estado: (hecho[p.id] ? 'hecho' : p.id === actual ? 'actual' : 'pendiente') as EstadoPaso })),
    actual, zonas, logos, decididas, propios, faltaLogo, sinLogo: !propios && a.sinLogo, vistasVistas, cambio,
    /** Ya se compartió o descargó su ficha, y sigue igual. */
    mandado: hecho.mandar,
    /** Se sacó su ficha y después cambió: la que tiene el proveedor ya no es la buena. */
    fichaVieja: !!a.mandado && !hecho.mandar,
    /** Partes sin decidir, en el orden del molde. */
    faltan,
  };
}
export type Ruta = ReturnType<typeof calcularRuta>;

/** «Espada «Hecho en México»» no cabe en el panel del celular: se queda en «Espada». */
export const nombreCorto = (nombre: string) => nombre.split(' «')[0]!;
