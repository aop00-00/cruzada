import { createContext, useContext } from 'react';
import { createStore, type StoreApi } from 'zustand/vanilla';
import type { Arte } from '../arte';
import type { Modelo3D, Visor3D } from '../engine3d';
import type { Catalogo } from '../model/catalogo';
import { claveDeArte, type Diseno } from '../model/diseno';
import { resolverEstilos3D, resolverLogos3D } from '../model/estilos';
import type { Molde } from '../model/molde';
import { Almacen } from '../storage/almacen';
import { crearArtes, type Artes } from '../store/artes';
import { crearBiblioteca, type Biblioteca } from '../store/biblioteca';
import { useUI } from '../store/ui';

/** Lo que comparten las pantallas. Se arma una vez, al abrir la app. */
export interface Servicios {
  molde: Molde;
  urlMolde: string;
  catalogo: Catalogo;
  urlCatalogo: string;
  /** Sin él (equipo sin WebGL) se usa la vista plana. */
  modelo: Modelo3D | undefined;
  almacen: Almacen;
  biblioteca: Biblioteca;
  /** Dibujos de los logos propios; null si el molde no los permite. */
  artes: Artes | null;
  /** El guante 3D que está en pantalla. Sin definir mientras carga; null si no se pudo mostrar. */
  visor: StoreApi<{ actual?: Visor3D | null }>;
}

export const HAY_WEBGL = (() => {
  try {
    return !!document.createElement('canvas').getContext('webgl2');
  } catch {
    return false;
  }
})();

/** Alto en píxeles de las miniaturas y color que llevan detrás del guante. */
const ALTO_MINIATURA = 320, FONDO_MINIATURA = '#2b2e33';

export function crearServicios(datos: Pick<Servicios, 'molde' | 'urlMolde' | 'catalogo' | 'urlCatalogo'>): Servicios {
  const { molde, catalogo, urlCatalogo } = datos;
  const modelo = HAY_WEBGL ? molde.modelo3d : undefined, almacen = new Almacen(), visor: Servicios['visor'] = createStore(() => ({}));
  const artes = modelo?.propios ? crearArtes({ propios: modelo.propios, catalogo, urlCatalogo, leerArchivo: (id) => almacen.leerArchivo(id) }) : null;

  const retratar = async (d: Diseno) => {
    if (!modelo || !visor.getState().actual) return null;
    // Se quedan aquí hasta la foto: `artes` no conserva los de todos los diseños.
    const dibujos = new Map<string, Arte>();
    if (artes) await Promise.allSettled(d.elementos.map(async (e) => dibujos.set(claveDeArte(e), await artes.obtener(e))));
    const par = modelo.vistas.find((v) => v.guante === 'par') ?? modelo.vistas[0]!;
    const foto = await visor.getState().actual?.retratar(resolverEstilos3D(d, molde, catalogo), resolverLogos3D(d, molde, catalogo, dibujos), par.id, ALTO_MINIATURA);
    const x = foto?.getContext('2d');
    if (!foto || !x) return null;
    x.globalCompositeOperation = 'destination-over';
    x.fillStyle = FONDO_MINIATURA;
    x.fillRect(0, 0, foto.width, foto.height);
    return foto.toDataURL('image/jpeg', 0.85);
  };
  const biblioteca = crearBiblioteca({ almacen, molde, catalogo, retratar, alFallar: (e) => useUI.getState().avisar(porQueNoGuarda(e), 'mal') });
  return { ...datos, modelo, almacen, biblioteca, artes, visor };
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
