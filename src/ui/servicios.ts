import { createContext, useContext } from 'react';
import { createStore, type StoreApi } from 'zustand/vanilla';
import type { Modelo3D, Visor3D } from '../engine3d';
import type { Catalogo } from '../model/catalogo';
import type { Diseno } from '../model/diseno';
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
  /** El guante 3D que está en pantalla. */
  visor: StoreApi<{ actual: Visor3D | null }>;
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
  const modelo = HAY_WEBGL ? molde.modelo3d : undefined, almacen = new Almacen(), visor: Servicios['visor'] = createStore(() => ({ actual: null }));
  const artes = modelo?.propios ? crearArtes({ propios: modelo.propios, catalogo, urlCatalogo, leerArchivo: (id) => almacen.leerArchivo(id) }) : null;

  const retratar = async (d: Diseno) => {
    if (!modelo || !visor.getState().actual) return null;
    if (artes) await Promise.allSettled(d.elementos.map(artes.obtener));
    const par = modelo.vistas.find((v) => v.guante === 'par') ?? modelo.vistas[0]!;
    const foto = await visor.getState().actual?.retratar(resolverEstilos3D(d, molde, catalogo), resolverLogos3D(d, molde, catalogo, artes?.estado.getState().listos), par.id, ALTO_MINIATURA);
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
    : 'Este navegador no está dejando guardar los diseños. Exporta tu diseño para no perderlo.';
}

export const ContextoServicios = createContext<Servicios | null>(null);

export function useServicios(): Servicios {
  const s = useContext(ContextoServicios);
  if (!s) throw new Error('Falta ContextoServicios');
  return s;
}
