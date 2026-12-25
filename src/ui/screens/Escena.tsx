import { Maximize2, ZoomOut } from 'lucide-react';
import { domMax, LazyMotion } from 'motion/react';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useStore } from 'zustand';
import { pararEn, useAbierto, useCajon, useModo, type Modo } from '../../store/cajon';
import { AvisoActualizacion } from '../components/AvisoActualizacion';
import { AvisoBreve } from '../components/AvisoBreve';
import { Avisos } from '../components/Avisos';
import { BarraAbajo, BarraArriba, Dock, RenglonEditor, Titulo } from '../components/Barras';
import { Cajon } from '../components/Cajon';
import { Contorno } from '../components/Contorno';
import { Escenario, useTono } from '../components/Escenario';
import { Escribir } from '../components/Escribir';
import { GuanteVivo, textoQueSeEscribe } from '../components/GuanteVivo';
import { HojaMandar } from '../components/HojaMandar';
import { SinEstorbar } from '../components/NoSePudo';
import { Panel } from '../components/Paneles';
import { PantallaCompleta } from '../components/PantallaCompleta';
import { PRINCIPAL } from '../components/Piezas';
import { useSacarFotos, useSeguirGuante } from '../guante';
import { useGuia } from '../guia/estado';
import { Guia } from '../guia/Guia';
import { ampliar } from '../navegacion';
import { cambioLienzo, posturaPlana, useMarcarVistas, usePostura } from '../postura';
import { useServicios } from '../servicios';
import { useEditor, type EstadoEditor } from '../useEditor';
import { Bienvenida } from './Bienvenida';
import { MisDisenos } from './MisDisenos';

/** Barra de arriba, sin contar la muesca del celular. */
const TECHO = 60;
/** Celular acostado, o una pantalla ancha: los controles van en una columna al lado del guante. Es la misma medida que usan los estilos. */
const ANCHA = matchMedia('(orientation: landscape) and (max-height: 500px), (min-width: 760px)');

/** Toda la app: un solo guante, siempre montado, y los controles de la pantalla en la que se está. */
export function Escena() {
  const e = useEditor(), { ruta, ui, modelo, diseno } = e, { pantalla, completa, setMandando } = ui, enEditor = pantalla === 'editor', conGuante = enEditor || pantalla === 'revisar';
  const modo = useModo(!!e.logo), abierto = useAbierto(), alLado = useCajon((s) => s.alLado), { parada, vistas, moviendo, pasos } = useCajon(), tono = useTono(), cerca = usePostura((s) => s.cerca), encendida = useGuia((s) => s.encendida), [toques, setToques] = useState(0);
  const raiz = useRef<HTMLDivElement>(null), barra = useRef<HTMLDivElement>(null), m = useMedidas(raiz, barra, `${conGuante} ${alLado}`), lienzo = useLienzo(m, alLado, completa);
  useMarcarVistas();
  useSeguirGuante(e);
  useSacarFotos(pantalla === 'revisar' || (enEditor && vistas && abierto), e);
  useEffect(() => { if (!modelo) posturaPlana(ui.vista); }, [modelo, ui.vista]);
  useEffect(() => { if (!completa) setToques(0); }, [completa]); // también se entra con «adelante» del navegador

  useLayoutEffect(() => {
    const acomodar = () => useCajon.setState({ alLado: ANCHA.matches, moviendo: false });
    acomodar();
    ANCHA.addEventListener('change', acomodar);
    return () => ANCHA.removeEventListener('change', acomodar);
  }, []);

  // Con qué se abre cada pantalla: un diseño nuevo, con el guante solo; uno que ya existe, con sus colores a la mano.
  const { biblioteca } = e.servicios, llegada = useRef(''), { irAVista } = e, frente = e.vistas[0]!.id;
  useEffect(() => {
    const aqui = `${pantalla} ${diseno.id}`, antes = llegada.current;
    if (aqui === antes) return;
    llegada.current = aqui;
    setMandando(false);
    if (pantalla === 'revisar') { // desde la primera vista, no desde donde se haya quedado el guante
      useCajon.setState({ parada: 'medio', vistas: false, pasos: false });
      irAVista(frente);
    } else if (enEditor && !antes.startsWith('revisar')) useCajon.setState({ parada: biblioteca.estado.getState().disenos.some((d) => d.id === diseno.id) ? 'asomado' : 'cerrado', vistas: false, pasos: false });
    else if (enEditor) pararEn('asomado');
  }, [pantalla, enEditor, diseno.id, irAVista, frente, biblioteca, setMandando]);

  // Al cambiar de panel o de pantalla, o al cerrar el texto, desaparece el botón que se tocó: con teclado o lector de pantalla se sigue desde la barra.
  const donde = `${pantalla} ${e.logo?.id} ${!!ui.escribiendo}`, dondeAntes = useRef(donde);
  useEffect(() => {
    if (dondeAntes.current !== donde && document.activeElement === document.body) barra.current?.focus({ preventScroll: true });
    dondeAntes.current = donde;
  }, [donde]);

  const elGuante = useEsperar(conGuante), listo = ruta.actual === 'mandar', enColumna = alLado && conGuante;
  const texto = textoQueSeEscribe(e);
  const controles = enEditor ? (
    <BarraAbajo ref={barra} enColumna={enColumna} abierta={abierto} renglon={<RenglonEditor e={e} modo={modo} />}><Dock e={e} modo={modo} /></BarraAbajo>
  ) : (
    <BarraAbajo ref={barra} enColumna={enColumna} abierta renglon={(listo || ruta.fichaVieja) && <div className="flex w-full px-3"><Titulo titulo={listo ? 'Ya quedó' : 'Falta actualizar su ficha'} detalle={ruta.mandado ? 'Y ya tienes su ficha' : ruta.fichaVieja ? 'Cambió desde la última que sacaste' : `${ruta.zonas.length} partes${modelo ? `, ${ruta.logos.length} logos` : ''} y todos sus lados`} /></div>}>
      <button type="button" data-guia={listo ? 'mandar' : undefined} onClick={() => setMandando(true)} className={`${PRINCIPAL} ${listo ? '' : 'bg-panel-2! text-white!'}`}>Mandar al proveedor</button>
    </BarraAbajo>
  );

  return (
    <LazyMotion features={domMax} strict>
      <div ref={raiz} className="raiz relative h-full overflow-hidden" data-moviendo={moviendo || undefined} data-conpasos={pasos || undefined} data-allado={(enColumna && !completa) || undefined}>
        <Escenario hex={tono(diseno.zonas)} />

        {/* Uno solo, siempre montado. Fuera del editor se esconde, pero sigue sacando las fotos de la lista. */}
        <div ref={lienzo.caja} data-guante data-completo={completa || undefined} className={`sobre-guante absolute left-0 ${conGuante ? '' : 'invisible'}`} style={{ top: completa ? 0 : m.techo }}>
          {elGuante && <GuanteVivo e={e} quieto={!enEditor} soloVer={completa ? () => setToques((n) => n + 1) : null} />}
          {!completa && <Contorno elegida={enEditor && abierto && (modo === 'color' || modo === 'acabado') ? ui.zonaSeleccionada : null} />}
          {conGuante && !completa && (
            <button type="button" data-ampliar aria-label="Ver el guante en pantalla completa" title="Pantalla completa" onClick={ampliar} className={`absolute bottom-3 right-3 grid h-12 w-12 place-items-center rounded-full bg-panel shadow-[0_4px_14px_rgb(0_0_0/0.35)] transition-opacity duration-150 active:bg-panel-2 ${moviendo ? 'opacity-0' : ''}`}><Maximize2 size={21} strokeWidth={2} aria-hidden /></button>
          )}
        </div>
        {completa && conGuante && <PantallaCompleta e={e} toques={toques} />}

        {conGuante && (
          // Con el guante a toda la pantalla los controles siguen aquí, tal como se dejaron, pero ni se ven ni se pueden tocar.
          <div className={`contents ${completa ? 'invisible' : ''}`}>
            <BarraArriba e={e} />
            {alLado ? <Columna e={e} modo={modo} lista={parada === 'completo'}>{controles}</Columna> : (
              <>
                <Cajon e={e} modo={modo} H={m.H} techo={m.techo} barra={m.barra} onMover={lienzo.mover} onQuieto={lienzo.fijar} />
                {controles}
              </>
            )}
            {ui.preparando && <div className="sobre-guante pointer-events-none absolute left-0 z-30 flex justify-center" style={{ top: m.techo + 8 }}><p role="status" className="aparece whitespace-nowrap rounded-full bg-panel px-4 py-2.5 text-[15px] font-medium">Preparando logo…</p></div>}
            {cerca && !moviendo && (
              <div className="sobre-guante pointer-events-none absolute left-0 z-10 flex justify-end px-3" style={{ top: m.techo + 4 }}>
                <button type="button" onClick={() => ui.setVista3d(ui.vista3d)} className="aparece pointer-events-auto flex h-11 items-center gap-2 rounded-full bg-panel px-4 text-[15px] font-medium active:bg-panel-2"><ZoomOut size={18} strokeWidth={2} aria-hidden />Alejar</button>
              </div>
            )}
            {ui.mandando && <HojaMandar e={e} onCerrar={() => setMandando(false)} />}
          </div>
        )}
        {pantalla === 'bienvenida' && <Bienvenida />}
        {pantalla === 'disenos' && <MisDisenos tono={tono} />}

        {/* Aquí y no en el panel: el panel cambia cuando termina de prepararse una imagen, y se perdería lo escrito. */}
        {ui.escribiendo && <Escribir actual={texto} onListo={(t) => e.propios.escribir(t, texto)} onCerrar={() => ui.setEscribiendo(null)} />}
        <Avisos alPie={pantalla === 'disenos'} donde={pantalla === 'disenos' ? 'bottom-[136px]' : `top-[66px] ${enColumna ? 'sobre-guante' : ''}`}>
          {conGuante && !completa && <AvisoActualizacion />}
          {!completa && <AvisoBreve />}
        </Avisos>
        <SinEstorbar intento={encendida}><Guia e={e} /></SinEstorbar>
      </div>
    </LazyMotion>
  );
}

/** Los mismos controles del cajón, en una columna. Aquí cabe todo: no hay que jalar nada. */
function Columna({ e, modo, lista, children }: { e: EstadoEditor; modo: Modo; lista: boolean; children: React.ReactNode }) {
  const revisa = modo === 'revisar';
  return (
    <section aria-label={revisa ? 'Lista para revisar' : 'Lo que eliges'} data-cajon className="columna absolute inset-y-0 right-0 z-20 flex flex-col bg-panel">
      {!revisa && children}
      <div className={`sin-scrollbar min-h-0 flex-1 pt-2 ${revisa ? 'flex flex-col overflow-hidden' : 'overflow-y-auto overscroll-contain'}`}>
        <Panel e={e} modo={modo} nivel={modo === 'logos' || (lista && (modo === 'color' || modo === 'acabado')) ? 'lista' : 'todo'} />
      </div>
      {revisa && children}
    </section>
  );
}

interface Medidas { W: number; H: number; barra: number; techo: number }
/** Todo se acomoda con cuatro medidas: la ventana y las dos barras. `segun`: con qué cambia la barra que hay que medir. */
function useMedidas(raiz: React.RefObject<HTMLDivElement>, barra: React.RefObject<HTMLDivElement>, segun: string): Medidas {
  const [m, setM] = useState<Medidas>({ W: 390, H: 844, barra: 126, techo: TECHO });
  useLayoutEffect(() => {
    const r = raiz.current!, medir = () => setM((a) => {
      const n = { W: r.clientWidth, H: r.clientHeight, barra: barra.current?.offsetHeight ?? a.barra, techo: TECHO + (parseFloat(getComputedStyle(r).getPropertyValue('--muesca')) || 0) };
      return n.W === a.W && n.H === a.H && n.barra === a.barra && n.techo === a.techo ? a : n;
    });
    medir();
    const ro = new ResizeObserver(medir);
    ro.observe(r);
    if (barra.current) ro.observe(barra.current);
    return () => ro.disconnect();
  }, [raiz, barra, segun]);
  return m;
}

/**
 * El lienzo mide lo que queda libre entre la barra de arriba y el cajón. Mientras el cajón se mueve sólo se estira la imagen
 * (transform, que no cuesta); su tamaño de verdad cambia una vez, al detenerse, y cae justo donde ya se veía.
 */
function useLienzo({ W, H, techo, barra }: Medidas, alLado: boolean, completa: boolean) {
  const caja = useRef<HTMLDivElement>(null), puesto = useRef(0), abierto = useRef(0), visor = useStore(useServicios().visor, (v) => v.actual);
  /** En pantalla completa, todo menos los botones de abajo: que no tapen la base del guante. */
  const entera = () => { const lados = document.querySelector('.completa .lados')?.getBoundingClientRect(); return lados && lados.top > H / 2 ? lados.top - 6 : H; };
  const libre = (visible: number) => completa ? entera() : Math.max(140, H - techo - (alLado ? 0 : Math.max(visible, barra) + (visible > barra ? 10 : 0)));
  const fijar = (visible: number) => {
    const alto = libre(visible), c = caja.current;
    abierto.current = visible;
    if (!c) return;
    if (visor && puesto.current !== alto) cambioLienzo();
    puesto.current = alto;
    c.style.height = `${alto}px`;
    c.style.transform = '';
  };
  const mover = (visible: number) => {
    const c = caja.current, alto = libre(visible);
    if (!c || !puesto.current) return fijar(visible);
    const escala = visor ? visor.escalaEn(W, alto) / visor.escalaEn(W, puesto.current) : alto / puesto.current;
    c.style.transform = `translateY(${(alto - puesto.current) / 2}px) scale(${escala})`;
  };
  useLayoutEffect(() => { if (alLado || completa || !puesto.current) fijar(alLado ? 0 : abierto.current); }, [alLado, H, techo]); // eslint-disable-line react-hooks/exhaustive-deps
  const antes = useRef(completa);
  useLayoutEffect(() => {
    if (antes.current === completa) return;
    antes.current = completa;
    fijar(abierto.current); // al reducir, el cajón sigue a la altura en que se dejó
    visor?.verCompleto(0);
  }, [completa]); // eslint-disable-line react-hooks/exhaustive-deps
  return { caja, fijar, mover };
}

/** Falso hasta que la página termine de cargar, salvo que ya haga falta: el guante 3D no compite con la portada ni con la lista. */
function useEsperar(yaHaceFalta: boolean): boolean {
  const [si, setSi] = useState(yaHaceFalta);
  useEffect(() => {
    if (si) return;
    if (yaHaceFalta) return setSi(true);
    const empezar = () => { reloj = window.setTimeout(() => setSi(true), 1200); };
    let reloj = 0;
    if (document.readyState === 'complete') empezar();
    else addEventListener('load', empezar, { once: true });
    return () => { clearTimeout(reloj); removeEventListener('load', empezar); };
  }, [si, yaHaceFalta]);
  return si;
}
