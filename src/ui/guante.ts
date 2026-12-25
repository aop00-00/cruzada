import { useEffect, useRef } from 'react';
import { create, useStore } from 'zustand';
import type { Retrato } from '../engine3d';
import { logoDeZona } from '../engine3d/colocacion';
import type { PasoId } from '../model/ruta';
import { resolverEstilos3D } from '../model/estilos';
import { useTurno } from '../store/avance';
import { asomar, pararEn, useCajon } from '../store/cajon';
import { useUI } from '../store/ui';
import { irA, irACorregir } from './navegacion';
import { usePostura } from './postura';
import type { Servicios } from './servicios';
import type { EstadoEditor } from './useEditor';

/** Milisegundos de las animaciones de cámara, según lo que pidió la persona en su equipo. */
export const duracionCamara = () => (matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 650);
export const vibrar = (ms: number) => void navigator.vibrate?.(ms);

/** Abre un diseño, o uno nuevo del producto `de`, y lo deja de frente. */
export async function abrirDiseno(servicios: Servicios, que: { id: string } | { de: string }) {
  const { biblioteca } = servicios, moldeId = 'de' in que ? que.de : biblioteca.estado.getState().disenos.find((d) => d.id === que.id)?.moldeId, s = servicios.de(moldeId ?? '');
  if (s.negado) return useUI.getState().avisar(porQueNoSeVe([s]), 'mal');
  if ('de' in que) biblioteca.nuevo(que.de);
  else if (!(await biblioteca.abrir(que.id))) return;
  deFrente(s);
  irA('editor');
}

/** La primera vista del producto, con la parte que en ella se ve. */
export function deFrente({ molde, modelo }: Servicios) {
  const ui = useUI.getState();
  ui.seleccionarLogo(null, molde.zonas[0]!.id);
  ui.setPestana('color');
  if (modelo) ui.setVista3d(modelo.vistas[0]!.id);
  else if (molde.vistas[0]) ui.setVista(molde.vistas[0].id);
}

/** Por qué no se pueden abrir unos productos en este equipo. */
export const porQueNoSeVe = (cuales: Pick<Servicios, 't'>[]) =>
  `Este equipo no puede mostrar ${cuales.map(({ t }) => t.el).join(' ni ')}: no tiene gráficos 3D. Usa otro celular o computadora.`;

/** Elige una zona para cambiarla. Le toca a la guía preguntar por su color. */
export function elegirZona(id: string) {
  useUI.getState().seleccionarZona(id);
  useTurno.setState({ zona: id });
}

/** Elige una zona de una lista y gira el guante hasta que se vea bien. Si ya se ve, no lo mueve: `basta` es cuánto de la pantalla debe ocupar. */
export function irAZona({ modelo, molde, visor }: Servicios, id: string, basta = 0.03) {
  const ui = useUI.getState(), v = visor.getState().actual, logo = modelo && logoDeZona(modelo, id)?.id;
  if (ui.pestana === 'logos') ui.setPestana('color');
  elegirZona(id);
  if (!modelo) {
    const { vista } = ui, lados = molde.zonas.find((z) => z.id === id)?.vistas ?? [];
    if (lados[0] && !lados.includes(vista)) ui.setVista(lados[0]);
  } else if (v && logo) {
    const a = v.enfocarLogo(logo, duracionCamara());
    if (a) ui.marcarVista3d(a);
  } else if (v) {
    const vista = v.mapa.vistaDe(id), aqui = v.mapa.dondeEsta(id);
    if (vista && (!aqui || (aqui.area < basta && vista !== usePostura.getState().vista))) ui.setVista3d(vista);
  }
}

/** Desde la revisión: abre una parte, un logo o el panel de logos para cambiarlo. */
export function corregir(e: EstadoEditor, que: { zona: string } | { logo: string } | 'logos') {
  if (que === 'logos') {
    e.soltarLogo(); // si no, se abre el último que se corrigió
    e.ui.setPestana('logos');
  }
  else if ('zona' in que) irAZona(e.servicios, que.zona);
  else e.elegirLogo(que.logo, true);
  irACorregir();
  useCajon.setState({ parada: 'asomado', vistas: false });
}

/** Lleva a cada paso de la ruta. */
export function irAPaso(id: PasoId) {
  const ui = useUI.getState();
  useCajon.setState({ pasos: false, vistas: false });
  ui.seleccionarLogo(null, ui.zonaSeleccionada);
  if (id === 'mandar' && ui.pantalla === 'revisar') return ui.setMandando(true); // desde el editor, primero se revisa
  if (id === 'revisar' || id === 'mandar') return irA('revisar');
  ui.setPestana(id === 'logos' ? 'logos' : 'color');
  irA('editor');
  pararEn('asomado');
}

/**
 * El cajón sigue a lo que se toca sobre el guante. Una parte sin decidir empieza por su color; una que ya lo tiene conserva lo que se
 * estaba cambiando.
 */
export function useSeguirGuante({ ruta, vistas }: EstadoEditor) {
  const zonas = useRef(ruta.zonas), frente = vistas[0]!.id;
  useEffect(() => { zonas.current = ruta.zonas; });
  useEffect(() => useUI.subscribe((s, a) => {
    // Un logo nuevo se pone en lo que se está viendo: al entrar a Logos se empieza por el frente, no por donde quedó la última parte.
    if (s.pestana === 'logos' && a.pestana !== 'logos' && !s.logoSeleccionado) s.setVista3d(frente);
    if (s.pantalla !== 'editor' || (s.pulsoSeleccion === a.pulsoSeleccion && (!s.logoSeleccionado || s.logoSeleccionado === a.logoSeleccionado))) return;
    useCajon.setState({ vistas: false, pasos: false });
    if (!s.logoSeleccionado && s.pestana === 'acabado' && zonas.current.some((z) => z.id === s.zonaSeleccionada && !z.decidida)) s.setPestana('color');
    asomar();
    vibrar(8);
  }), [frente]);
}

/* ---------- El mismo guante, visto por cada lado ---------- */

/** `de`: de qué diseño son, y de cuándo. `completas`: la última vez que se sacaron todas; antes, alguna puede ser vieja o faltar. */
export const useFotos = create<{ de: string; completas: string; fotos: Record<string, string> }>()(() => ({ de: '', completas: '', fotos: {} }));
const ALTO_FOTO = 176;
const espera = (ms: number) => new Promise<void>((ok) => setTimeout(ok, ms));

/** Saca una foto chica de cada vista del diseño abierto, de una en una y cuando no se está moviendo nada. */
export function useSacarFotos(activo: boolean, { servicios: { molde, catalogo, modelo, visor: caja }, diseno, logos }: EstadoEditor) {
  const visor = useStore(caja, (v) => v.actual), clave = `${diseno.id} ${diseno.editado} ${Object.keys(logos).length}`, actuales = useRef(logos);
  actuales.current = logos;
  useEffect(() => {
    if (!activo || !visor || !modelo || useFotos.getState().completas === clave) return;
    let vivo = true;
    const estilos = resolverEstilos3D(diseno, molde, catalogo);
    const t = setTimeout(async () => {
      const fotos: Record<string, string> = {};
      for (const [i, v] of modelo.vistas.entries()) {
        while (vivo && !usePostura.getState().quieto) await espera(80);
        if (!i) await espera(320); // primero lo que se toca; luego las fotos
        // Con un logo en la mano, o si el equipo le quitó la tarjeta de video a la app por un momento, no hay foto: se vuelve a intentar.
        let f: Retrato | null = null;
        while (vivo && !(f = await visor.retratar(estilos, actuales.current, { vista: v, alto: ALTO_FOTO }))) await espera(600);
        if (!vivo || !f) return;
        fotos[v.id] = f.lienzo.toDataURL('image/webp', 0.86);
        // Las del mismo diseño, aunque ya no estén al día, se quedan mientras llegan las nuevas.
        useFotos.setState((s) => ({ de: clave, completas: '', fotos: s.de.startsWith(`${diseno.id} `) ? { ...s.fotos, ...fotos } : { ...fotos } }));
        await espera(60);
      }
      useFotos.setState({ completas: clave });
    }, 260);
    return () => { vivo = false; clearTimeout(t); };
    // El diseño cambia en cada paso de un control: basta con saber cuál es, cuándo se guardó y si ya están sus dibujos.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activo, visor, modelo, clave]);
}
