import { createStore, type StoreApi } from 'zustand/vanilla';
import { crearArte, dibujarTexto, ErrorDeImagen, leerImagen, type Arte, type Fondo } from '../arte';
import type { Catalogo } from '../model/catalogo';
import { claveDeArte, type ElementoGrafico } from '../model/diseno';
import type { Propios } from '../model/molde';

interface EstadoArtes {
  /** Por `claveDeArte`, del que lleva más tiempo sin pedirse al más reciente. */
  listos: ReadonlyMap<string, Arte>;
  /** Por qué no se pudo preparar un dibujo. */
  fallas: ReadonlyMap<string, string>;
}

interface Origen {
  propios: Propios;
  catalogo: Catalogo;
  urlCatalogo: string;
  leerArchivo(id: string): Promise<{ datos: ArrayBuffer } | null>;
}

/** Dibujos que se conservan preparados. Cada uno pesa hasta 4 MB. */
const TOPE = 12;

export type Artes = ReturnType<typeof crearArtes>;

/** Prepara los dibujos de los logos de quien diseña y conserva los más recientes. */
export function crearArtes({ propios, catalogo, urlCatalogo, leerArchivo }: Origen) {
  const estado: StoreApi<EstadoArtes> = createStore<EstadoArtes>(() => ({ listos: new Map(), fallas: new Map() }));
  const enCurso = new Map<string, Promise<Arte>>();
  let fijos: ReadonlySet<string> = new Set();

  const guardar = (clave: string, arte: Arte) => {
    const listos = new Map(estado.getState().listos), fallas = new Map(estado.getState().fallas);
    listos.delete(clave);
    listos.set(clave, arte);
    fallas.delete(clave);
    for (const c of listos.keys()) {
      if (listos.size <= TOPE) break;
      if (!fijos.has(c) && c !== clave) listos.delete(c);
    }
    estado.setState({ listos, fallas });
  };

  async function preparar(e: ElementoArte): Promise<Arte> {
    if (e.tipo === 'texto') {
      const letra = catalogo.tipografias.tipografias.find((t) => t.id === e.tipografiaId);
      if (!letra) throw new ErrorDeImagen('Esa letra ya no está en el catálogo.');
      return crearArte(claveDeArte(e), await dibujarTexto(e.texto, letra.id, `${urlCatalogo}/${letra.archivo}`), propios, null);
    }
    const a = await leerArchivo(e.archivoId);
    if (!a) throw new ErrorDeImagen('Falta la imagen de este logo. Vuelve a subirla.');
    const { dibujo, fondo, aviso } = await leerImagen(a.datos, e.fondo), arte = await crearArte('', dibujo, propios, fondo);
    // Lo que se decidió con el fondo queda en la clave: el elemento que se guarde lo va a pedir así.
    return { ...arte, aviso, clave: claveDeArte({ ...e, fondo: arte.fondo ?? 'dejar' }) };
  }

  function obtener(e: ElementoArte): Promise<Arte> {
    const clave = claveDeArte(e), listos = estado.getState().listos as Map<string, Arte>, listo = listos.get(clave);
    if (listo) {
      listos.delete(clave);
      listos.set(clave, listo); // al final de la fila: es el que se acaba de pedir
      return Promise.resolve(listo);
    }
    let p = enCurso.get(clave);
    if (!p) {
      p = preparar(e).finally(() => enCurso.delete(clave));
      enCurso.set(clave, p);
      p.then(
        (arte) => {
          guardar(clave, arte);
          if (arte.clave !== clave) guardar(arte.clave, arte);
        },
        (x: unknown) => estado.setState({ fallas: new Map(estado.getState().fallas).set(clave, x instanceof ErrorDeImagen ? x.message : 'No se pudo preparar este logo.') }),
      );
    }
    return p;
  }

  return {
    estado,
    obtener,
    /** Prepara los del diseño abierto. Ésos no se sueltan mientras siga abierto. */
    async mostrar(elementos: ElementoGrafico[]): Promise<void> {
      fijos = new Set(elementos.map(claveDeArte));
      await Promise.allSettled(elementos.map(obtener));
    },
    /** Se dejó de ver este producto: sus dibujos se vuelven a preparar si regresa. */
    soltar() {
      fijos = new Set();
      estado.setState({ listos: new Map(), fallas: new Map() });
    },
  };
}

/** Lo que hace falta de un elemento para dibujarlo. */
export type ElementoArte = { tipo: 'imagen'; archivoId: string; fondo?: Fondo } | { tipo: 'texto'; texto: string; tipografiaId: string };
