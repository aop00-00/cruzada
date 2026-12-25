import { useMemo } from 'react';
import { useStore } from 'zustand';
import { createStore } from 'zustand/vanilla';
import type { PoseLogo } from '../engine3d/tipos';
import { logoDe, logoOriginal, mismaPose, nombreDeElemento } from '../model/diseno';
import { resolverLogos3D } from '../model/estilos';
import { esPar } from '../model/producto';
import { calcularRuta, nombreCorto, type Ruta } from '../model/ruta';
import type { Artes } from '../store/artes';
import { avanceDe, marcarZona, useAvance } from '../store/avance';
import { useDiseno, useHistorial } from '../store/diseno';
import { andar } from '../store/historial';
import { conLogoEnVivo, useUI } from '../store/ui';
import { irAZona } from './guante';
import { sentidoDeGiro, zonaDeLogo } from './logos';
import { accionesPropios } from './propios';
import { useServicios, type Servicios } from './servicios';

const SIN_ARTES: Artes['estado'] = createStore(() => ({ listos: new Map(), fallas: new Map() }));

export type EstadoEditor = ReturnType<typeof useEditor>;

/** Todo lo que un panel necesita: lo elegido, lo que se puede hacer y los datos del molde. Se arma una vez, en la pantalla, y se reparte. */
export function useEditor() {
  const servicios = useServicios(), { molde, catalogo, artes, modelo, t } = servicios;
  const guardado = useDiseno((s) => s.diseno)!, ui = useUI(), listos = useStore(artes?.estado ?? SIN_ARTES, (s) => s.listos), avance = useAvance((s) => avanceDe(guardado.id, s));
  // Lo que se ve incluye el cambio que un control está haciendo en este momento.
  const diseno = useMemo(() => conLogoEnVivo(guardado, ui.logoEnVivo), [guardado, ui.logoEnVivo]);
  const logos = useMemo(() => resolverLogos3D(diseno, molde, catalogo, listos), [diseno, molde, catalogo, listos]);
  const ruta: Ruta = useMemo(() => calcularRuta(guardado, molde, catalogo, avance, !!modelo), [guardado, molde, catalogo, avance, modelo]);
  const zona = molde.zonas.find((z) => z.id === ui.zonaSeleccionada) ?? null, zd = zona ? diseno.zonas[zona.id]! : null;

  // El logo elegido pudo desaparecer al deshacer.
  const elemento = (artes && diseno.elementos.find((e) => e.id === ui.logoSeleccionado)) ?? null, marca = !elemento && ui.logoSeleccionado ? modelo?.logos[ui.logoSeleccionado] : undefined;
  const id = elemento || marca ? ui.logoSeleccionado : null, pose = id ? logoDe(diseno, id) : null;
  const aplicacion = pose ? (modelo?.aplicaciones.find((a) => a.id === pose.aplicacionId) ?? null) : null, zonaDelLogo = marca && modelo ? zonaDeLogo(modelo, id!) : null;
  /** El logo elegido, sea de la marca o propio, con todo lo que se le puede cambiar. */
  const logo = id && pose ? {
    id, pose, aplicacion, elemento,
    nombre: elemento ? nombreDeElemento(elemento) : nombreCorto(marca!.nombre),
    grabado: aplicacion?.tecnica === 'grabado',
    /** Color propio, o el de la zona de la que lo toma un logo de la marca. `null`: colores originales. `undefined`: no se le puede cambiar. */
    colorId: elemento ? elemento.colorId : zonaDelLogo ? diseno.zonas[zonaDelLogo]?.colorId : undefined,
    materialId: elemento ? molde.modelo3d!.aplicaciones.find((a) => a.id === aplicacion?.id)?.materialId : zonaDelLogo ? diseno.zonas[zonaDelLogo]?.materialId : undefined,
    limites: elemento ? molde.modelo3d!.propios!.escala : marca!.escala,
    sentido: sentidoDeGiro(modelo?.vistas.find((v) => v.id === ui.vista3d)?.guante, pose.eje),
    enSuLugar: elemento ? elemento.escala === 1 && elemento.giro === 0 : mismaPose(pose, logoOriginal(molde, id)!),
    ponerColor(colorId: string | null, gesto?: string) {
      if (elemento) return useDiseno.getState().cambiarElemento(elemento.id, { colorId }, gesto);
      if (!zonaDelLogo || !colorId) return;
      useDiseno.getState().cambiarZona(zonaDelLogo, { colorId }, gesto);
      marcarZona(zonaDelLogo);
    },
    ponerAplicacion: (aplicacionId: string) => useDiseno.getState().cambiarLogo(id, { aplicacionId }),
    /** Mientras el dedo se mueve: se ve y no se guarda. `guardar` lo deja en un solo paso de deshacer. */
    ver: (c: Partial<PoseLogo>) => ui.previsualizarLogo(id, c),
    guardar: ui.confirmarLogo,
    regresar() {
      if (elemento) return useDiseno.getState().cambiarLogo(id, { escala: 1, giro: 0 });
      useDiseno.getState().restablecerLogo(id, logoOriginal(molde, id)!);
      ui.enfocarLogo();
    },
  } : null;

  return {
    servicios, molde, catalogo, modelo, t, diseno, logos, ruta, ui, zona, zd, logo,
    /** Los nombres de las piezas sueltas dicen de qué lado son hasta el final: cortados no se distinguen, así que van en dos renglones. */
    nombreLargo: !esPar(molde),
    /** Los lados por los que se puede ver. */
    vistas: (modelo ?? molde).vistas as { id: string; nombre: string }[],
    irAVista: (v: string) => irAVista(servicios, v),
    /** Colores que hay en un material del catálogo. */
    coloresDe: (materialId?: string) => catalogo.colores.colores.filter((c) => !materialId || c.materiales.includes(materialId)),
    acabados: zona ? molde.acabados.filter((a) => zona.acabadosPermitidos.includes(a.id)) : [],
    ponerColorZona(colorId: string, gesto?: string) {
      if (!zona) return;
      useDiseno.getState().cambiarZona(zona.id, { colorId }, gesto);
      marcarZona(zona.id);
    },
    ponerAcabado(acabadoId: string) {
      if (!zona) return;
      useDiseno.getState().cambiarZona(zona.id, { acabadoId });
      marcarZona(zona.id);
    },
    /** `mostrar`: gira el guante hasta que se vea (cuando se elige de una lista). */
    elegirLogo(cual: string, mostrar = false) {
      ui.seleccionarLogo(cual, modelo && cual in modelo.logos ? zonaDeLogo(modelo, cual) : ui.zonaSeleccionada);
      if (mostrar) ui.enfocarLogo();
    },
    soltarLogo: () => ui.seleccionarLogo(null, ui.zonaSeleccionada),
    propios: accionesPropios(servicios),
  };
}

/** Pone el guante en una vista: la 3D gira; la plana cambia de lado. */
export function irAVista({ modelo, molde }: Pick<ReturnType<typeof useServicios>, 'modelo' | 'molde'>, id: string) {
  const ui = useUI.getState();
  if (modelo) return ui.setVista3d(id);
  const v = molde.vistas.find((x) => x.id === id);
  if (v) ui.setVista(v.id);
}

/** Deshacer y rehacer: siempre a la vista. */
export function useDeshacer() {
  const servicios = useServicios();
  return {
    deshacer: () => aLaVista(servicios, 'undo'), rehacer: () => aLaVista(servicios, 'redo'),
    puedeDeshacer: useHistorial((s) => s.pastStates.length > 0), puedeRehacer: useHistorial((s) => s.futureStates.length > 0),
  };
}

/** Deshace o rehace, y enseña lo que cambió: si era una parte o un logo que no se estaba viendo, lo elige y gira el guante. */
function aLaVista(servicios: Servicios, paso: 'undo' | 'redo') {
  const cambio = andar(paso), ui = useUI.getState(), d = useDiseno.getState().diseno, { modelo } = servicios, aqui = ui.logoSeleccionado;
  if (!cambio || !d) return;
  const zonaDe = (id: string) => (modelo && id in modelo.logos ? zonaDeLogo(modelo, id) : null);
  ui.quitarAviso(); // «Se quitó…» ya no es cierto
  const logo = cambio.logos.findLast((id) => logoDe(d, id));
  if (logo) {
    if (aqui !== logo) ui.seleccionarLogo(logo, zonaDe(logo) ?? ui.zonaSeleccionada);
    ui.enfocarLogo();
  } else if (cambio.zonas[0]) {
    if (aqui && zonaDe(aqui) === cambio.zonas[0]) ui.enfocarLogo(); // es el color del logo que se está cambiando
    else irAZona(servicios, cambio.zonas[0], 0); // con que se vea algo basta: girarlo escondería lo que se estaba viendo
  }
}

/** Cómo va el guardado de este diseño. `nuevo`: todavía no se le hace nada, y no está en la lista. */
export function useGuardado(id: string) {
  return useStore(useServicios().biblioteca.estado, (s) => (s.guardado !== 'guardado' ? s.guardado : s.disenos.some((d) => d.id === id) ? 'guardado' : 'nuevo'));
}
