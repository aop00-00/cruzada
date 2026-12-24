import { ErrorDeImagen, PESO_MAXIMO, tipoDeImagen, type Arte, type Fondo } from '../arte';
import { colorQueContrasta, hexDeColor } from '../model/catalogo';
import { nombreDeElemento, nuevoId, type ElementoImagen, type ElementoTexto, type LogoDiseno } from '../model/diseno';
import type { ElementoArte } from '../store/artes';
import { useDiseno } from '../store/diseno';
import { useUI } from '../store/ui';
import type { Servicios } from './servicios';

/** Con menos detalle que esto (unos 120 puntos por pulgada en el guante) la imagen se ve borrosa ya impresa. */
const DETALLE_MINIMO = 100;

const disenoAbierto = () => useDiseno.getState().diseno!;

/** Lo que se hace con los logos y textos propios. El dibujo se prepara antes de tocar el diseño: nunca se ve a medias. */
export function accionesPropios({ artes, almacen, visor, modelo, molde, catalogo }: Servicios) {
  const propios = modelo && molde.modelo3d?.propios;

  /** Prepara un dibujo y, si el diseño sigue abierto, hace algo con él. */
  async function con(pedir: () => Promise<ElementoArte>, usar: (arte: Arte, e: ElementoArte) => void): Promise<boolean> {
    const ui = useUI.getState(), id = disenoAbierto().id;
    if (!artes || ui.preparando) return false;
    ui.quitarAviso(); // el de una imagen anterior confundiría
    ui.setPreparando(true);
    try {
      const e = await pedir(), arte = await artes.obtener(e);
      if (disenoAbierto().id !== id) return false;
      usar(arte, e);
      return true;
    } catch (x) {
      if (!(x instanceof ErrorDeImagen)) console.error(x);
      ui.avisar(x instanceof ErrorDeImagen ? x.message : x instanceof Error && x.name === 'QuotaExceededError' ? 'A tu equipo no le queda espacio para guardar esa imagen.' : 'No se pudo preparar el logo. Inténtalo otra vez.', 'mal');
      return false;
    } finally {
      ui.setPreparando(false);
    }
  }

  /** Lugar para uno nuevo, en lo que se está viendo. */
  function lugar(arte: Arte): LogoDiseno & { zona: string | null } {
    const v = visor.getState().actual;
    let l = v?.lugarNuevo(arte.medida, arte.escala);
    if (!l && v) {
      // Se está viendo la abertura, o muy de canto: se pone en la primera vista.
      const vista = modelo!.vistas[0]!.id;
      v.irAVista(vista, 0);
      useUI.getState().marcarVista3d(vista);
      l = v.lugarNuevo(arte.medida, arte.escala);
    }
    if (!l) throw new Error('El guante no está listo');
    return { ...l.pose, zona: l.zona, aplicacionId: propios!.aplicacion };
  }

  const elegir = (id: string) => {
    const ui = useUI.getState();
    ui.seleccionarLogo(id, ui.zonaSeleccionada);
    ui.setPestanaLogo('propio');
  };

  const cabeOtro = () => {
    if (disenoAbierto().elementos.length < (propios?.maximo ?? 0)) return true;
    useUI.getState().avisar(`Caben hasta ${propios?.maximo} logos y textos por diseño.`, 'mal');
    return false;
  };

  async function guardarImagen(f: File): Promise<{ tipo: 'imagen'; archivoId: string }> {
    if (f.size > PESO_MAXIMO) throw new ErrorDeImagen(`La imagen pesa ${Math.ceil(f.size / 1048576)} MB. El máximo son ${PESO_MAXIMO / 1048576} MB.`);
    const datos = await f.arrayBuffer(), tipo = tipoDeImagen(new Uint8Array(datos));
    if (!tipo) throw new ErrorDeImagen('Ese archivo no es una imagen PNG, JPG o SVG.');
    return { tipo: 'imagen', archivoId: await almacen.guardarArchivo({ tipo, nombre: f.name, datos }) };
  }
  const avisarDetalle = (arte: Arte) => {
    if (arte.detalle < DETALLE_MINIMO) useUI.getState().avisar('La imagen es pequeña y puede verse borrosa en el guante. Si tienes una más grande o en SVG, súbela mejor.', 'mal');
  };

  return {
    /** Agrega una imagen, o cambia la de un logo que ya está puesto. */
    subir(f: File, actual?: ElementoImagen) {
      if (!actual && !cabeOtro()) return Promise.resolve(false);
      const nombre = f.name.replace(/\.[^.]+$/, '').trim().slice(0, 60) || 'Logo';
      return con(() => guardarImagen(f), (arte, e) => {
        const { archivoId } = e as Extract<ElementoArte, { tipo: 'imagen' }>, datos = { nombre, archivoId, fondo: arte.fondo ?? undefined };
        if (actual) useDiseno.getState().cambiarElemento(actual.id, datos);
        else {
          const { zona: _, ...l } = lugar(arte), id = nuevoId();
          useDiseno.getState().agregarElemento({ tipo: 'imagen', id, ...datos, colorId: null, ...l });
          elegir(id);
        }
        avisarDetalle(arte);
      });
    },

    /** Agrega un texto, o cambia el que ya está puesto. */
    escribir(datos: Pick<ElementoTexto, 'texto' | 'tipografiaId'>, actual?: ElementoTexto) {
      if (!actual && !cabeOtro()) return Promise.resolve(false);
      return con(async () => ({ tipo: 'texto', ...datos }), (arte) => {
        if (actual) return useDiseno.getState().cambiarElemento(actual.id, datos);
        const { zona, ...l } = lugar(arte), id = nuevoId(), d = disenoAbierto();
        const colorZona = zona ? (d.zonas[zona]?.colorId ?? molde.zonas.find((z) => z.id === zona)?.colorPorDefecto) : undefined;
        const colorId = colorQueContrasta(catalogo, (colorZona && hexDeColor(catalogo, colorZona)) || '#000000');
        useDiseno.getState().agregarElemento({ tipo: 'texto', id, ...datos, colorId, ...l });
        elegir(id);
      });
    },

    cambiarFondo: (e: ElementoImagen, fondo: Fondo) => con(async () => ({ tipo: 'imagen', archivoId: e.archivoId, fondo }), () => useDiseno.getState().cambiarElemento(e.id, { fondo })),

    eliminar(e: ElementoImagen | ElementoTexto) {
      const ui = useUI.getState();
      useDiseno.getState().eliminarElemento(e.id);
      ui.seleccionarLogo(null, ui.zonaSeleccionada);
      ui.setPestana('logos');
      ui.avisar(`Se quitó «${nombreDeElemento(e)}». Con ↶ regresa.`);
    },
  };
}
