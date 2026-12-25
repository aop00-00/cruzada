import { ArrowRight, Check, ChevronDown, ChevronLeft, ChevronsUpDown, Contrast, Image, Palette, Redo2, Rotate3d, Scaling, Shield, Signpost, Stamp, Trash2, Type, Undo2 } from 'lucide-react';
import { forwardRef, useEffect, useRef, useState, type ReactNode } from 'react';
import type { PasoId, Ruta } from '../../model/ruta';
import { marcarZona } from '../../store/avance';
import { abrirModo, cerrarPasos, pararEn, useAbierto, useCajon, type Modo } from '../../store/cajon';
import { useUI, type PestanaLogo } from '../../store/ui';
import { irAPaso, irAZona } from '../guante';
import { encenderGuia } from '../guia/estado';
import { irA } from '../navegacion';
import { useDeshacer, useGuardado, type EstadoEditor } from '../useEditor';
import { ToolbarDock, type ToolbarDockItem } from './21st/toolbar-dock';
import { MenuDiseno } from './MenuDiseno';
import { pestanaDeLogo } from './Paneles';
import { Muestra, Redondo } from './Piezas';

const GUARDADO = { nuevo: 'Sin cambios', guardado: 'Guardado', pendiente: 'Guardando…', error: 'Sin guardar' };

/* ---------- Arriba ---------- */

export function BarraArriba({ e: { diseno, ruta } }: { e: EstadoEditor }) {
  const pantalla = useUI((s) => s.pantalla), corrige = useUI((s) => s.corrige), [menu, setMenu] = useState(false), guardado = useGuardado(diseno.id);
  return (
    <header className="pt-seguro sobre-guante absolute left-0 top-0 z-20">
      <div className="flex h-[60px] items-center gap-0.5 pl-1 pr-2">
        <Redondo etiqueta={corrige ? 'Volver a revisar' : pantalla === 'revisar' ? 'Volver al diseño' : 'Mis diseños'} onClick={() => irA(corrige ? 'revisar' : pantalla === 'revisar' ? 'editor' : 'disenos')}><ChevronLeft size={28} strokeWidth={2.2} /></Redondo>
        <button type="button" onClick={() => setMenu(true)} aria-label={`${diseno.nombre}. Opciones del diseño`} className="flex h-12 min-w-0 flex-1 flex-col justify-center rounded-xl px-1 text-left active:bg-white/10">
          <span className="flex min-w-0 items-center gap-0.5"><span className="titulo truncate text-[17px] leading-[22px] max-[359px]:text-[15px]">{diseno.nombre}</span><ChevronDown size={16} className="shrink-0 opacity-70" aria-hidden /></span>
          <span className={`truncate text-[13px] leading-4 ${guardado === 'error' ? 'font-semibold text-[#ffd0c7]' : 'text-white/75'}`}>{GUARDADO[guardado]}</span>
        </button>
        <button type="button" data-guia="guiame" aria-label="Guíame" onClick={() => { cerrarPasos(); encenderGuia(); }} className="flex h-12 w-[54px] shrink-0 flex-col items-center justify-center gap-0.5 rounded-xl text-[13px] font-medium leading-4 active:bg-white/15 max-[359px]:w-11">
          <Signpost size={20} strokeWidth={2} aria-hidden /><span className="max-[359px]:hidden">Guíame</span>
        </button>
        <Pildora ruta={ruta} />
      </div>
      {menu && <MenuDiseno diseno={diseno} enEditor onCerrar={() => setMenu(false)} />}
    </header>
  );
}

const corto = (r: Ruta): Record<PasoId, string> => ({
  colores: `${r.decididas} de ${r.zonas.length}`,
  logos: r.faltaLogo ? 'Falta uno' : r.propios ? `${r.propios} ${r.propios === 1 ? 'puesto' : 'puestos'}` : 'Listos',
  revisar: r.pasos.find((p) => p.id === 'revisar')!.detalle.replace(/ lados$/, ''),
  mandar: r.mandado ? 'Hecho' : r.fichaVieja ? 'Cambió' : 'Ya puedes',
});

/**
 * En qué paso va: un anillo con una parte por paso y el nombre del paso. El anillo los abre todos; el nombre, también, hasta que lo que
 * sigue es revisar: entonces dice «Sigue: Revisar» y lleva directo.
 */
function Pildora({ ruta }: { ruta: Ruta }) {
  const abiertos = useCajon((s) => s.pasos), enRevisar = useUI((s) => s.pantalla === 'revisar'), caja = useRef<HTMLDivElement>(null);
  const alternar = () => useCajon.setState({ pasos: !abiertos });
  useEffect(() => {
    if (!abiertos) return;
    const afuera = (e: PointerEvent) => { if (!caja.current?.contains(e.target as Node)) cerrarPasos(); };
    const tecla = (e: KeyboardEvent) => { if (e.key === 'Escape') cerrarPasos(); };
    document.addEventListener('pointerdown', afuera, true);
    document.addEventListener('keydown', tecla);
    return () => { document.removeEventListener('pointerdown', afuera, true); document.removeEventListener('keydown', tecla); };
  }, [abiertos]);
  const R = 13, vuelta = 2 * Math.PI * R, arco = vuelta / ruta.pasos.length, luz = 5; // hueco entre partes
  const paso = ruta.pasos.find((p) => p.id === (enRevisar && ruta.actual !== 'mandar' ? 'revisar' : ruta.actual))!, directo = !enRevisar && (ruta.actual === 'revisar' || ruta.actual === 'mandar');
  const [arriba, abajo] = directo ? (ruta.actual === 'revisar' ? ['Sigue', paso.nombre] : ['Ya quedó', paso.nombre]) : [corto(ruta)[paso.id], paso.nombre];
  return (
    <div ref={caja} className="relative shrink-0">
      <div data-guia={directo && !abiertos ? 'paso-revisar' : undefined} className="flex h-12 items-center rounded-full bg-panel">
        <button type="button" aria-expanded={abiertos} aria-label={`Los pasos. Vas en ${paso.nombre}, ${paso.detalle}`} onClick={alternar} className="grid h-12 w-12 place-items-center rounded-full active:bg-panel-2">
          <svg viewBox="0 0 34 34" width="34" height="34" className="-rotate-90" aria-hidden>
            {ruta.pasos.map((p, i) => {
              const largo = arco - luz, giro = `rotate(${((i * arco + luz / 2) / vuelta) * 360} 17 17)`;
              return <g key={p.id} fill="none" strokeWidth="4" strokeLinecap="round" transform={giro}><circle cx="17" cy="17" r={R} stroke="rgb(255 255 255 / .24)" strokeDasharray={`${largo} ${vuelta}`} />{p.parte > 0 && <circle cx="17" cy="17" r={R} stroke="#fff" strokeDasharray={`${Math.max(0.1, largo * p.parte)} ${vuelta}`} className="avanza" />}</g>;
            })}
          </svg>
        </button>
        <button type="button" aria-label={directo ? `${arriba}: ${abajo}` : `${abajo}, ${arriba}`} onClick={directo ? () => irAPaso('revisar') : alternar} tabIndex={directo ? undefined : -1} className="-ml-1 flex h-12 flex-col items-start justify-center rounded-r-full pl-1 pr-3.5 text-left max-[359px]:pr-2 active:bg-panel-2">
          {directo ? <><span className="block text-[13px] leading-4 text-texto-2">{arriba}</span><span className="block text-[15px] font-semibold leading-[18px]">{abajo}</span></>
            : <><span className="block text-[15px] font-semibold leading-[18px]">{abajo}</span><span className="block whitespace-nowrap text-[13px] leading-4 tabular-nums text-texto-2">{arriba}</span></>}
        </button>
      </div>
      {abiertos && (
        <div data-pasos className="pasos absolute right-0 top-[56px] w-[292px] rounded-[22px] bg-panel p-2 shadow-[0_16px_40px_rgb(0_0_0/0.5)]">
          <ol>
            {ruta.pasos.map((p) => (
              <li key={p.id}>
                <button type="button" aria-current={p.estado === 'actual' ? 'step' : undefined} data-guia={p.id === 'revisar' && ruta.actual === 'revisar' ? 'paso-revisar' : undefined} onClick={() => irAPaso(p.id)} className="flex min-h-[60px] w-full items-center gap-3 rounded-2xl px-2.5 text-left active:bg-white/10">
                  <span className={`grid h-7 w-7 shrink-0 place-items-center rounded-full ${p.estado === 'hecho' ? 'bg-white text-tinta' : p.estado === 'actual' ? 'shadow-[inset_0_0_0_2.5px_#fff]' : 'shadow-[inset_0_0_0_2px_rgb(255_255_255/0.3)]'}`}>{p.estado === 'hecho' ? <Check size={17} strokeWidth={3} aria-label="Hecho" /> : p.estado === 'actual' && <span className="h-2.5 w-2.5 rounded-full bg-white" />}</span>
                  <span className="min-w-0 flex-1"><span className={`block text-base leading-5 ${p.estado === 'pendiente' ? 'font-medium text-white/85' : 'font-semibold'}`}>{p.nombre}</span><span className="block text-sm leading-5 text-texto-2">{p.detalle}</span></span>
                </button>
              </li>
            ))}
          </ol>
        </div>
      )}
    </div>
  );
}

/* ---------- Abajo ---------- */

interface PropsBarra {
  renglon?: ReactNode;
  /** El cajón está arriba: la barra deja de flotar. */
  abierta?: boolean;
  /** Va encima del panel, en la columna de al lado, y no pegada abajo. */
  enColumna?: boolean;
  children: ReactNode;
}
/** La barra: un renglón que dice qué se está cambiando (si hace falta) y, debajo, los controles. Es la misma en todas las pantallas. */
export const BarraAbajo = forwardRef<HTMLDivElement, PropsBarra>(function BarraAbajo({ renglon, abierta = false, enColumna = false, children }, ref) {
  return (
    <div ref={ref} tabIndex={-1} role="group" aria-label="Controles" data-barra data-abierta={abierta || undefined} className={`outline-none! ${enColumna ? 'shrink-0 px-2' : 'barra absolute inset-x-0 bottom-0 z-30 px-2'}`}>
      <div className={enColumna ? 'py-1.5' : 'mx-auto max-w-[480px] rounded-[26px] bg-panel p-1.5'}>
        {renglon && <div data-linea="barra" className="linea flex h-[54px] items-center">{renglon}</div>}
        {children}
      </div>
    </div>
  );
});

/** `cede`: es lo único del renglón que se aparta cuando la frase de la guía cae ahí; los botones se quedan. */
export const Titulo = ({ titulo, detalle, cede = true, largo = false }: { titulo: ReactNode; detalle: ReactNode; cede?: boolean; /** Puede ocupar dos renglones. */ largo?: boolean }) => (
  <span data-cede-aqui={cede || undefined} className="min-w-0 flex-1"><span className={`titulo ${largo ? 'line-clamp-2 leading-[17px]' : 'block truncate leading-[22px]'} text-[16px] tracking-[-0.02em] max-[389px]:text-[15px]`}>{titulo}</span><span className={`block truncate text-sm text-texto-2 ${largo ? 'leading-4' : 'leading-[18px]'}`}>{detalle}</span></span>
);

/** Qué parte o qué logo se está cambiando. */
export function RenglonEditor({ e, modo }: { e: EstadoEditor; modo: Modo }) {
  const parada = useCajon((s) => s.parada), abierto = useAbierto(), { logo, ui, zona, ruta } = e;
  if (logo) return (
    <div className="flex w-full items-center gap-1 pl-3 pr-1">
      <Titulo titulo={logo.nombre} detalle={ui.yaArrastro ? logo.aplicacion?.detalle : 'Arrástralo a donde quieras'} largo={e.nombreLargo} />
      {logo.elemento && <Redondo etiqueta={`Quitar ${logo.nombre}`} onClick={() => e.propios.eliminar(logo.elemento!)}><Trash2 size={21} strokeWidth={1.9} /></Redondo>}
      <button type="button" data-guia="listo" onClick={e.soltarLogo} className="h-11 shrink-0 rounded-full bg-marca px-5 text-[15px] font-semibold text-white active:brightness-125">Listo</button>
    </div>
  );
  if (modo === 'logos') return <div className="flex w-full px-3"><Titulo titulo="Logos" detalle={`Toca uno en ${e.t.el} o agrega el tuyo`} /></div>;
  if (modo === 'vistas') return <div className="flex w-full px-3"><Titulo titulo="Vistas" detalle={e.modelo ? `También ${e.t.lo} giras con el dedo` : 'También cambias de lado deslizando el dedo'} /></div>;
  const r = ruta.zonas.find((z) => z.id === zona?.id), n = ruta.zonas.findIndex((z) => z.id === zona?.id), otras = ruta.faltan.filter((z) => z.id !== zona?.id), sigue = otras.find((z) => ruta.zonas.indexOf(z) > n) ?? otras[0];
  if (!r || (!abierto && ruta.decididas === 0)) return <div className="flex w-full px-3"><Titulo titulo={`Toca una parte ${e.t.del}`} detalle="Aquí le cambias el color y el acabado" /></div>;
  return (
    <div className="flex w-full items-center gap-1 pr-1">
      <button type="button" onClick={() => pararEn(parada === 'completo' ? 'asomado' : 'completo')} aria-label={`${r.nombre}, ${r.color}, ${r.acabado}. Ver todas las partes`} data-cede-aqui className="flex h-[50px] min-w-0 flex-1 items-center gap-2 rounded-2xl pl-2 pr-0.5 text-left active:bg-white/10">
        <Muestra hex={r.hex} className="h-8 w-8" />
        <Titulo titulo={r.nombre} detalle={`${r.color} · ${r.acabado}`} cede={false} largo={e.nombreLargo} />
        <ChevronsUpDown size={18} className="shrink-0 text-texto-2" aria-hidden />
      </button>
      {/* Pasar a la que sigue es decir que ésta así está bien. */}
      {sigue && <Redondo etiqueta={`Siguiente parte: ${sigue.nombre}`} guia="siguiente" onClick={() => { marcarZona(r.id); irAZona(e.servicios, sigue.id); }} className="bg-panel-2"><ArrowRight size={22} strokeWidth={2.2} /></Redondo>}
    </div>
  );
}

const ICONO = { strokeWidth: 1.9 } as const;
/** El dock: lo que se le puede cambiar a lo que está elegido, y siempre deshacer y rehacer. */
export function Dock({ e, modo }: { e: EstadoEditor; modo: Modo }) {
  const h = useDeshacer(), abierto = useAbierto(), { logo, ui } = e;
  const fijos: ToolbarDockItem[] = [
    { id: 'deshacer', label: 'Deshacer', icon: <Undo2 {...ICONO} />, onClick: h.deshacer, disabled: !h.puedeDeshacer },
    { id: 'rehacer', label: 'Rehacer', icon: <Redo2 {...ICONO} />, onClick: h.rehacer, disabled: !h.puedeRehacer },
  ];
  if (logo) {
    const actual = pestanaDeLogo(e);
    const abrir = (p: PestanaLogo) => () => { if (abierto && actual === p) return pararEn('cerrado'); ui.setPestanaLogo(p); if (!abierto) pararEn('asomado'); };
    const items: ToolbarDockItem[] = [
      ...(logo.elemento ? [logo.elemento.tipo === 'texto' ? { id: 'propio', label: 'Texto', icon: <Type {...ICONO} />, onClick: abrir('propio') } : { id: 'propio', label: 'Imagen', icon: <Image {...ICONO} />, onClick: abrir('propio') }] : []),
      { id: 'aplicacion', label: 'Cómo va', icon: <Stamp {...ICONO} />, onClick: abrir('aplicacion'), guia: 'abrir-aplicaciones' },
      ...(logo.colorId !== undefined ? [{ id: 'color', label: 'Color', icon: <Palette {...ICONO} />, onClick: abrir('color') }] : []),
      { id: 'tamano', label: 'Tamaño', icon: <Scaling {...ICONO} />, onClick: abrir('tamano') },
    ];
    return <ToolbarDock key="logo" label="Qué cambiar del logo" items={items} active={abierto ? actual : null} pinned={fijos} />;
  }
  return (
    <ToolbarDock
      key="guante" label={`Qué cambiar ${e.t.del}`} active={abierto ? modo : null} pinned={fijos}
      items={[
        { id: 'color', label: 'Color', icon: <Palette {...ICONO} />, onClick: () => abrirModo('color'), guia: 'abrir-colores' },
        { id: 'acabado', label: 'Acabado', icon: <Contrast {...ICONO} />, onClick: () => abrirModo('acabado'), guia: 'abrir-acabados' },
        ...(e.modelo ? [{ id: 'logos', label: 'Logos', icon: <Shield {...ICONO} />, onClick: () => abrirModo('logos'), guia: 'paso-logos' }] : []),
        { id: 'vistas', label: 'Vistas', icon: <Rotate3d {...ICONO} />, onClick: () => abrirModo('vistas') },
      ]}
    />
  );
}
