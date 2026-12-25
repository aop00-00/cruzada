import { createContext, useContext } from 'react';
import { createStore, type StoreApi } from 'zustand/vanilla';
import type { Arte } from '../arte';
import type { Modelo3D, Visor3D } from '../engine3d';
import type { Catalogo } from '../model/catalogo';
import { claveDeArte, type Diseno } from '../model/diseno';
import { resolverEstilos3D, resolverLogos3D } from '../model/estilos';
import type { ProductoCargado } from '../engine';
import type { Molde } from '../model/molde';
import { palabras, type Palabras } from '../model/producto';
import { Almacen } from '../storage/almacen';
import { crearArtes, type Artes } from '../store/artes';
import { crearBiblioteca, type Biblioteca } from '../store/biblioteca';
import { useUI } from '../store/ui';

/** Algo que se puede diseñar. */
export interface Producto extends ProductoCargado {
  molde: Molde;
  urlMolde: string;
  /** Su nombre, para los textos. */
  t: Palabras;
  /** Sin él (equipo sin WebGL) se usa la vista plana. */
  modelo: Modelo3D | undefined;
  /** Dibujos de los logos propios; null si el molde no los permite. */
  artes: Artes | null;
  /** Este equipo no puede enseñarlo: no tiene WebGL, y el producto no trae vista plana. */
  negado: boolean;
}

/** Lo que comparten las pantallas, y el producto del diseño abierto. */
export interface Servicios extends Producto {
  catalogo: Catalogo;
  urlCatalogo: string;
  almacen: Almacen;
  biblioteca: Biblioteca;
  productos: Producto[];
  /** Lo mismo, con otro producto. */
  de(moldeId: string): Servicios;
  /** El modelo 3D que está en pantalla. Sin definir mientras carga; null si no se pudo mostrar. */
  visor: StoreApi<{ actual?: Visor3D | null }>;
}

export const HAY_WEBGL = (() => {
  try {
    return !!document.createElement('canvas').getContext('webgl2');
  } catch {
    return false;
  }
})();

/** Alto en píxeles de las miniaturas. */
const ALTO_MINIATURA = 420;

export function crearServicios({ productos: cargados, faltan, catalogo, urlCatalogo }: { productos: ProductoCargado[]; /** Los que no se pudieron bajar. */ faltan: string[] } & Pick<Servicios, 'catalogo' | 'urlCatalogo'>): Servicios {
  const almacen = new Almacen(), visor: Servicios['visor'] = createStore(() => ({}));
  const productos = cargados.map((p): Producto => {
    const { molde } = p, modelo = HAY_WEBGL ? molde.modelo3d : undefined;
    const artes = modelo?.propios ? crearArtes({ propios: modelo.propios, catalogo, urlCatalogo, leerArchivo: (id) => almacen.leerArchivo(id) }) : null;
    return { ...p, modelo, artes, t: palabras(molde.producto), negado: !modelo && !molde.vistas.length };
  });
  const de = (d: { moldeId: string }) => productos.find((p) => p.molde.id === d.moldeId);
  /** ¿Es el que está cargado? */
  const aLaMano = (d: Diseno) => !!visor.getState().actual && visor.getState().actual!.modelo === de(d)?.modelo;

  const retratar = async (d: Diseno) => {
    const { modelo, artes, molde } = de(d) ?? {};
    if (!modelo || !molde || !aLaMano(d)) return null;
    // Se quedan aquí hasta la foto: `artes` no conserva los de todos los diseños.
    const dibujos = new Map<string, Arte>();
    if (artes) await Promise.allSettled(d.elementos.map(async (e) => dibujos.set(claveDeArte(e), await artes.obtener(e))));
    if (!aLaMano(d)) return null; // se abrió otro producto mientras tanto
    const vista = modelo.vistas.find((v) => v.guante === 'par') ?? modelo.vistas[0]!;
    const foto = await visor.getState().actual?.retratar(resolverEstilos3D(d, molde, catalogo), resolverLogos3D(d, molde, catalogo, dibujos), { vista, alto: ALTO_MINIATURA });
    return foto?.lienzo.toDataURL('image/webp', 0.88) ?? null; // sin fondo; donde no hay WebP el navegador da un PNG
  };
  const biblioteca = crearBiblioteca({
    almacen, moldes: productos.map((p) => p.molde), faltan, seVe: (id) => !(de({ moldeId: id })?.negado ?? true), catalogo, retratar, aLaMano,
    alFallar: (e) => useUI.getState().avisar(porQueNoGuarda(e), 'mal'),
  });
  // Siempre el mismo objeto por producto: con uno nuevo en cada lectura, la ficha se volvería a hacer sin parar.
  const todos = new Map<string, Servicios>(), comun = { catalogo, urlCatalogo, almacen, biblioteca, visor, productos, de: (id: string) => todos.get(id) ?? [...todos.values()][0]! };
  for (const p of productos) todos.set(p.molde.id, { ...comun, ...p });
  return comun.de('');
}

/** Explica un error al guardar en el equipo. */
export function porQueNoGuarda(e: unknown): string {
  console.error(e);
  return e instanceof Error && e.name === 'QuotaExceededError'
    ? 'A tu equipo no le queda espacio para guardar. Libera espacio o exporta tus diseños.'
    : 'No se pudo guardar: a tu equipo no le queda espacio o el navegador no deja guardar. Exporta tus diseños para no perderlos.'; // un iPhone lleno no dice que es por espacio
}

export const ContextoServicios = createContext<Servicios | null>(null);

export function useServicios(): Servicios {
  const s = useContext(ContextoServicios);
  if (!s) throw new Error('Falta ContextoServicios');
  return s;
}
