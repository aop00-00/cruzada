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

/** Se preparan de uno en uno: lo que se pide mientras tanto espera su turno. */
let turno: Promise<unknown> = Promise.resolve(), enFila = 0;

/** Espera al trabajo mientras haga falta. Si se cancela, los que siguen en la fila no esperan, por ejemplo, a que baje su letra. */
const mientras = (vale: () => boolean, trabajo: Promise<boolean>) => new Promise<boolean>((ok) => {
  const dejar = useUI.subscribe(() => { if (!vale()) ok(false); });
  void trabajo.then(ok).finally(dejar);
});

/** Lo que se hace con los logos y textos propios. El dibujo se prepara antes de tocar el diseño: nunca se ve a medias. */
export function accionesPropios({ artes, almacen, visor, modelo, molde, catalogo, t }: Servicios) {
  const propios = modelo && molde.modelo3d?.propios;

  /** Prepara un dibujo y, si el diseño sigue abierto y no se canceló, hace algo con él. `nuevo`: va a ocupar un lugar más. */
  function con(nuevo: boolean, pedir: () => Promise<ElementoArte>, usar: (arte: Arte, e: ElementoArte) => void, sigue = () => true): Promise<boolean> {
    const ui = useUI.getState(), id = disenoAbierto().id, vale = () => disenoAbierto().id === id && sigue();
    ui.quitarAviso(); // el de una imagen anterior confundiría
    ui.setPreparando(!!++enFila);
    const esta = turno.then(() => mientras(vale, hacer(vale, nuevo, pedir, usar))).finally(() => ui.setPreparando(!!--enFila));
    turno = esta;
    return esta;
  }

  async function hacer(vale: () => boolean, nuevo: boolean, pedir: () => Promise<ElementoArte>, usar: (arte: Arte, e: ElementoArte) => void): Promise<boolean> {
    const ui = useUI.getState();
    if (!artes || !vale() || (nuevo && !cabeOtro())) return false;
    try {
      const e = await pedir(), arte = await artes.obtener(e);
      if (nuevo) await guanteListo();
      if (vale()) usar(arte, e);
      return vale();
    } catch (x) {
      if (!vale()) return false;
      if (!(x instanceof ErrorDeImagen)) console.error(x);
      ui.avisar(x instanceof ErrorDeImagen ? x.message : 'No se pudo preparar el logo. Inténtalo otra vez.', 'mal');
      return false;
    }
  }

  /** Con una conexión lenta se puede llegar a agregar un logo antes de que termine de cargar el guante. */
  async function guanteListo() {
    const { actual } = visor.getState();
    if (actual === undefined) return new Promise<void>((ok, mal) => {
      const dejar = visor.subscribe(() => { dejar(); guanteListo().then(ok, mal); });
    });
    if (!actual) throw new ErrorDeImagen(`${t.El} no cargó y no hay dónde poner el logo. Revisa tu conexión y vuelve a abrir la app.`);
  }

  /** Lugar para uno nuevo, en lo que se está viendo. */
  function lugar(arte: Arte): LogoDiseno & { zona: string | null } {
    const v = visor.getState().actual!;
    let l = v.lugarNuevo(arte.medida, arte.escala);
    if (!l) {
      // Se está viendo la abertura, muy de canto o por donde no hay piel: se pone en la primera vista.
      const vista = modelo!.vistas[0]!.id;
      v.irAVista(vista, 0);
      useUI.getState().marcarVista3d(vista);
      l = v.lugarNuevo(arte.medida, arte.escala, true);
    }
    if (!l) throw new Error('No hay lugar para el logo');
    return { ...l.pose, zona: l.zona, aplicacionId: propios!.aplicacion };
  }

  const elegir = (id: string) => {
    const ui = useUI.getState();
    ui.seleccionarLogo(id, ui.zonaSeleccionada);
    ui.setPestanaLogo('propio');
  };

  /** Si ya no cabe otro logo, lo dice. */
  const cabeOtro = () => {
    if (disenoAbierto().elementos.length < (propios?.maximo ?? 0)) return true;
    useUI.getState().avisar(`Caben hasta ${propios?.maximo} logos y textos por diseño.`, 'mal');
    return false;
  };

  async function guardarImagen(f: File): Promise<{ tipo: 'imagen'; archivoId: string }> {
    if (f.size > PESO_MAXIMO) throw new ErrorDeImagen(`La imagen pesa ${Math.ceil(f.size / 1048576)} MB. El máximo son ${PESO_MAXIMO / 1048576} MB.`);
    const datos = await f.arrayBuffer(), tipo = tipoDeImagen(new Uint8Array(datos));
    if (!tipo) throw new ErrorDeImagen('Ese archivo no es una imagen PNG, JPG o SVG.');
    try {
      return { tipo: 'imagen', archivoId: await almacen.guardarArchivo({ tipo, nombre: f.name, datos }) };
    } catch (x) {
      console.error(x);
      throw new ErrorDeImagen('No se pudo guardar la imagen: a tu equipo no le queda espacio o el navegador no deja guardar.');
    }
  }
  const advertir = (arte: Arte) => {
    const aviso = arte.aviso ?? (arte.detalle < DETALLE_MINIMO ? `La imagen es pequeña y puede verse borrosa en ${t.el}. Si tienes una más grande o en SVG, súbela mejor.` : null);
    if (aviso) useUI.getState().avisar(aviso, 'mal');
  };

  return {
    cabeOtro,

    /** Agrega una imagen, o cambia la de un logo que ya está puesto. */
    subir(f: File, actual?: ElementoImagen) {
      const nombre = f.name.replace(/\.[^.]+$/, '').trim().slice(0, 60) || 'Logo';
      return con(!actual, () => guardarImagen(f), (arte, e) => {
        const { archivoId } = e as Extract<ElementoArte, { tipo: 'imagen' }>, datos = { nombre, archivoId, fondo: arte.fondo ?? 'dejar' };
        if (actual) useDiseno.getState().cambiarElemento(actual.id, datos);
        else {
          const { zona: _, ...l } = lugar(arte), id = nuevoId();
          useDiseno.getState().agregarElemento({ tipo: 'imagen', id, ...datos, colorId: null, ...l });
          elegir(id);
        }
        advertir(arte);
      });
    },

    /** Agrega el texto que se está escribiendo, o cambia el que ya está puesto. */
    escribir(datos: Pick<ElementoTexto, 'texto' | 'tipografiaId'>, actual?: ElementoTexto) {
      const { escribiendo } = useUI.getState();
      return con(!actual, async () => ({ tipo: 'texto', ...datos }), (arte) => {
        if (actual) return useDiseno.getState().cambiarElemento(actual.id, datos);
        const { zona, ...l } = lugar(arte), id = nuevoId(), d = disenoAbierto();
        const colorZona = zona ? (d.zonas[zona]?.colorId ?? molde.zonas.find((z) => z.id === zona)?.colorPorDefecto) : undefined;
        const colorId = colorQueContrasta(catalogo, (colorZona && hexDeColor(catalogo, colorZona)) || '#000000');
        useDiseno.getState().agregarElemento({ tipo: 'texto', id, ...datos, colorId, ...l });
        elegir(id);
      }, () => useUI.getState().escribiendo === escribiendo); // se cierra al cancelar
    },

    cambiarFondo(e: ElementoImagen, fondo: Fondo) {
      if (useUI.getState().preparando) return; // un segundo toque pediría lo mismo
      void con(false, async () => ({ tipo: 'imagen', archivoId: e.archivoId, fondo }), () => useDiseno.getState().cambiarElemento(e.id, { fondo }));
    },

    eliminar(e: ElementoImagen | ElementoTexto) {
      const ui = useUI.getState();
      useDiseno.getState().eliminarElemento(e.id);
      ui.seleccionarLogo(null, ui.zonaSeleccionada);
      ui.setPestana('logos');
      ui.avisar(`Se quitó «${nombreDeElemento(e)}». Con ↶ regresa.`);
    },
  };
}
