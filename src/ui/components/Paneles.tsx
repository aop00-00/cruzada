import { Ban, Check, ChevronRight, CircleDotDashed, Image, ImageUp, Pencil, Scan, Shield, Type } from 'lucide-react';
import type { ReactNode } from 'react';
import { useStore } from 'zustand';
import { logoDeZona } from '../../engine3d/colocacion';
import { claveDeArte } from '../../model/diseno';
import type { Ruta } from '../../model/ruta';
import { asiVan, sinLogo } from '../../store/avance';
import { pararEn, type Modo } from '../../store/cajon';
import { elegirArchivo, IMAGENES } from '../elegirArchivo';
import { corregir, irAZona, useFotos } from '../guante';
import { usePostura } from '../postura';
import type { EstadoEditor } from '../useEditor';
import { AjustesLogo } from './AjustesLogo';
import { Ficha } from './Ficha';
import { Acabados, CaraLogo, Colores, Muestra } from './Piezas';

/** Cuánto enseña el cajón: una fila, todo lo de esa parte, o la lista completa. */
export type Nivel = 'fila' | 'todo' | 'lista';
interface Props { e: EstadoEditor; nivel: Nivel }

/** Lo que va dentro del cajón o, si hay lugar al lado, en la columna. */
export function Panel({ e, modo, nivel }: Props & { modo: Modo }) {
  if (modo === 'color' || modo === 'acabado') return <PanelZona e={e} nivel={nivel} primero={modo} />;
  if (modo === 'logos') return <PanelLogos e={e} nivel={nivel} />;
  if (modo === 'logo') return <PanelLogo e={e} nivel={nivel} />;
  if (modo === 'vistas') return <TiraVistas e={e} />;
  return <PanelRevisar e={e} nivel={nivel} />;
}

/* ---------- Color y acabado de una parte ---------- */

function PanelZona({ e, nivel, primero }: Props & { primero: 'color' | 'acabado' }) {
  const { zona, zd, ruta } = e;
  if (nivel === 'lista') return <ListaPartes e={e} />;
  if (!zona || !zd) return <p className="px-5 py-4 text-[15px] text-texto-2">Toca una parte {e.t.del} para darle color.</p>;
  const hex = ruta.zonas.find((z) => z.id === zona.id)?.hex ?? '#fff', todo = nivel === 'todo';
  const logo = e.modelo && logoDeZona(e.modelo, zona.id)?.id;
  const color = <Colores key={`${zona.id} ${nivel}`} forma={todo ? 'grid' : 'row'} colores={e.coloresDe(zd.materialId)} colorId={zd.colorId} onElegir={e.ponerColorZona} guia={primero === 'color' ? 'colores' : undefined} />;
  const acabado = <Acabados acabados={e.acabados} actual={zd.acabadoId} hex={hex} onElegir={e.ponerAcabado} onLogo={logo ? () => { e.elegirLogo(logo, true); e.ui.setPestanaLogo('aplicacion'); } : undefined} guia={primero === 'acabado' ? 'acabados' : undefined} />;
  return primero === 'color' ? <>{color}{todo && <div className="aparece mt-3">{acabado}</div>}</> : <>{acabado}{todo && <div className="aparece mt-3">{color}</div>}</>;
}

function ListaPartes({ e: { ruta, zona, servicios, t, nombreLargo } }: { e: EstadoEditor }) {
  return (
    <ul className="aparece px-2 pb-2" aria-label={`Partes ${t.del}`}>
      {ruta.zonas.map((z) => (
        <li key={z.id}>
          <button type="button" aria-pressed={z.id === zona?.id} data-guia={`parte:${z.id}`} onClick={() => { irAZona(servicios, z.id); pararEn('asomado'); }} className="group flex min-h-14 w-full items-center gap-3 rounded-2xl px-3 py-1.5 text-left active:bg-white/10 aria-pressed:bg-white/10">
            <Muestra hex={z.hex} />
            <span className="min-w-0 flex-1"><span className={`${nombreLargo ? 'line-clamp-2' : 'block truncate'} text-base font-semibold leading-5`}>{z.nombre}</span><span className="block truncate text-sm leading-5 text-texto-2">{z.color} · {z.acabado}</span></span>
            {z.decidida ? <Check size={20} strokeWidth={2.4} aria-label="Lista" /> : <span className="shrink-0 text-sm text-texto-2">Como venía</span>}
          </button>
        </li>
      ))}
    </ul>
  );
}

/* ---------- Logos ---------- */

function PanelLogos({ e: { ruta, propios, logos, elegirLogo, ui, nombreLargo }, nivel }: Props) {
  const elegir = (id: string) => { elegirLogo(id, true); pararEn('asomado'); };
  const agregar = (
    <div data-guia="agregar-logo" className="flex shrink-0 gap-2">
      <Agregar icono={<ImageUp size={24} strokeWidth={1.9} />} onClick={() => propios.cabeOtro() && elegirArchivo((f) => void propios.subir(f), IMAGENES)}>Subir imagen</Agregar>
      <Agregar icono={<Type size={24} strokeWidth={1.9} />} onClick={() => propios.cabeOtro() && ui.setEscribiendo({ id: null })}>Escribir texto</Agregar>
      {!ruta.propios && <Agregar icono={<Ban size={24} strokeWidth={1.9} />} puesto={ruta.sinLogo} onClick={() => sinLogo(!ruta.sinLogo)}>Sin más logos</Agregar>}
    </div>
  );
  if (nivel === 'fila') return (
    <div className="pan-x sin-scrollbar flex gap-3 overflow-x-auto px-4 pt-1">
      {agregar}
      <span className="my-3 w-px shrink-0 bg-white/15" aria-hidden />
      {ruta.logos.map((l) => (
        <button key={l.id} type="button" onClick={() => elegir(l.id)} className="flex w-20 shrink-0 flex-col gap-1.5 rounded-xl text-center active:opacity-70">
          <CaraLogo id={l.id} estilo={logos[l.id]} />
          <span className="w-full truncate text-[13px] leading-4 text-white/85">{l.nombre}</span>
        </button>
      ))}
    </div>
  );
  return (
    <div className="aparece px-2 pb-2">
      <div className="px-2 pb-2">{agregar}</div>
      {ruta.logos.map((l) => <RenglonLogo key={l.id} l={l} estilo={logos[l.id]} largo={nombreLargo} onClick={() => elegir(l.id)} />)}
    </div>
  );
}

const Agregar = ({ icono, children, puesto, onClick }: { icono: ReactNode; children: ReactNode; /** Es una elección que se queda marcada. */ puesto?: boolean; onClick(): void }) => (
  <button type="button" aria-pressed={puesto} onClick={onClick} className="flex h-[78px] w-[104px] flex-col items-center justify-center gap-1.5 rounded-2xl bg-panel-2 text-[14px] font-medium transition-colors active:bg-white/20 aria-pressed:bg-white aria-pressed:text-tinta">{icono}{children}</button>
);

function RenglonLogo({ l, estilo, largo, onClick }: { l: Ruta['logos'][number]; largo: boolean; estilo: EstadoEditor['logos'][string] | undefined; onClick(): void }) {
  return (
    <button type="button" onClick={onClick} className="flex min-h-[68px] w-full items-center gap-3 rounded-2xl px-3 text-left active:bg-white/10">
      <span className="w-20 shrink-0"><CaraLogo id={l.id} estilo={estilo} /></span>
      <span className="min-w-0 flex-1"><span className={`${largo ? 'line-clamp-2' : 'block truncate'} text-base font-semibold leading-5`}>{l.nombre}</span><span className="block truncate text-sm leading-5 text-texto-2">{l.aplicacion} · {l.color}</span></span>
      <ChevronRight size={20} className="shrink-0 text-texto-2" aria-hidden />
    </button>
  );
}

/* ---------- Un logo elegido ---------- */

function PanelLogo({ e, nivel }: Props) {
  const { logo, modelo } = e;
  if (!logo || !modelo) return null;
  const pestana = pestanaDeLogo(e);
  if (pestana === 'aplicacion') return (
    <div role="radiogroup" aria-label="Cómo va el logo" data-guia="aplicaciones" className={`grid gap-2 px-4 pt-0.5 ${nivel === 'fila' ? 'grid-cols-3' : 'grid-cols-2'}`}>
      {modelo.aplicaciones.map((a) => (
        <button key={a.id} type="button" role="radio" aria-checked={a.id === logo.aplicacion?.id} onClick={() => logo.ponerAplicacion(a.id)} className="group min-w-0 rounded-2xl bg-panel-2 px-3 text-[15px] font-medium leading-5 transition-colors duration-150 active:bg-white/20 aria-checked:bg-white aria-checked:font-semibold aria-checked:text-tinta">
          {nivel === 'fila' ? <span className="grid h-[46px] place-items-center">{a.nombre}</span> : <span className="block py-2.5 text-left"><span className="block">{a.nombre}</span><span className="block text-[13px] font-normal leading-4 text-texto-2 group-aria-checked:text-[#44474d]">{a.detalle}</span></span>}
        </button>
      ))}
    </div>
  );
  if (pestana === 'color') return logo.grabado ? (
    <p className="px-5 py-2 text-[15px] leading-snug text-texto-2">El grabado se marca en la piel y no lleva color. Elige otra aplicación para darle uno.</p>
  ) : (
    <Colores key={nivel} forma={nivel === 'fila' ? 'row' : 'grid'} colores={e.coloresDe(logo.materialId)} colorId={logo.colorId ?? null} onElegir={(c, g) => logo.ponerColor(c, g)} onOriginal={logo.elemento?.tipo === 'imagen' ? () => logo.ponerColor(null) : undefined} />
  );
  if (pestana === 'tamano') return (
    <div className="h-[92px] px-4">
      <AjustesLogo pose={logo.pose} limites={logo.limites} sentido={logo.sentido} alInicio={logo.enSuLugar} textoInicio={logo.elemento ? 'Al 100 %, sin giro' : 'Volver a su lugar'} onVer={logo.ver} onGuardar={logo.guardar} onInicio={logo.regresar} />
    </div>
  );
  return logo.elemento && <Propio elemento={logo.elemento} e={e} />;
}

/** Lo que sólo tienen los logos de quien diseña: cambiar la imagen o el texto, y quitar el fondo. */
function Propio({ elemento: propio, e: { ui, propios: { subir, cambiarFondo }, servicios } }: { elemento: NonNullable<NonNullable<EstadoEditor['logo']>['elemento']>; e: EstadoEditor }) {
  const fondo = useStore(servicios.artes!.estado, (s) => s.listos.get(claveDeArte(propio))?.fondo ?? null);
  return (
    <div className="pan-x sin-scrollbar flex gap-2 overflow-x-auto px-4">
      {propio.tipo === 'texto' ? <Ficha icono={<Pencil />} onClick={() => ui.setEscribiendo({ id: propio.id })}>Cambiar texto</Ficha> : (
        <>
          <Ficha icono={<Image />} onClick={() => elegirArchivo((f) => void subir(f, propio), IMAGENES)}>Cambiar imagen</Ficha>
          {fondo && <Ficha icono={<Scan />} prendida={fondo !== 'dejar'} onClick={() => cambiarFondo(propio, fondo === 'dejar' ? 'orilla' : 'dejar')}>Quitar fondo</Ficha>}
          {fondo && <Ficha icono={<CircleDotDashed />} prendida={fondo === 'todo'} apagada={fondo === 'dejar'} onClick={() => cambiarFondo(propio, fondo === 'todo' ? 'orilla' : 'todo')}>Quitar huecos</Ficha>}
        </>
      )}
    </div>
  );
}

/** La parte abierta del logo. Los de la marca no tienen imagen que cambiar, y algunos tampoco color. */
export function pestanaDeLogo(e: EstadoEditor) {
  const p = e.ui.pestanaLogo;
  return !e.logo ? p : (!e.logo.elemento && p === 'propio') || (p === 'color' && e.logo.colorId === undefined) ? 'aplicacion' : p;
}

/* ---------- Vistas y revisión ---------- */

/** El mismo guante por cada lado, en foto. La marcada es la que de verdad se está viendo: si se gira con el dedo, ninguna. Con `vistas`, lleva la cuenta. */
function TiraVistas({ e, vistas, guia }: { e: EstadoEditor; vistas?: string[]; guia?: boolean }) {
  const { fotos, de } = useFotos(), mias = de.startsWith(`${e.diseno.id} `), actual = usePostura((s) => s.vista);
  return (
    <div role="group" aria-label={`Vistas ${e.t.del}`} className="flex shrink-0 gap-1.5 px-3">
      {e.vistas.map((v) => {
        const vista = vistas?.includes(v.id);
        return (
          <button key={v.id} type="button" aria-pressed={v.id === actual} data-guia={guia ? `vista:${v.id}` : undefined} onClick={() => e.irAVista(v.id)} className={`vista ${e.modelo ? '' : 'sin-foto'}`}>
            <span className="relative w-full flex-1" hidden={!e.modelo}>
              {mias && fotos[v.id] && <img src={fotos[v.id]} alt="" className="aparece absolute inset-x-0.5 bottom-0 top-1.5 h-[calc(100%-6px)] w-[calc(100%-4px)] object-contain" />}
            </span>
            {v.nombre}
            {vista && <span className="absolute right-1 top-1 grid h-[18px] w-[18px] place-items-center rounded-full bg-tinta text-white shadow-[0_0_0_1.5px_#fff]" title="Ya la viste"><Check size={12} strokeWidth={3.4} aria-label="Ya vista" /></span>}
          </button>
        );
      })}
    </div>
  );
}

/** Las vistas y su renglón se quedan fijos; lo que se desliza es la lista. Lo que falta por decidir va primero. */
function PanelRevisar({ e, nivel }: Props) {
  const { ruta, nombreLargo, t: { lo } } = e, { vistasVistas, faltan, faltaLogo, cambio } = ruta, total = e.vistas.length;
  const fila = (z: Ruta['zonas'][number]) => (
    <li key={z.id}>
      <button type="button" onClick={() => corregir(e, { zona: z.id })} aria-label={`${z.nombre}: ${z.color}, ${z.acabado}. Cambiar`} className="flex min-h-14 w-full items-center gap-3 rounded-2xl px-3 py-1.5 text-left active:bg-white/10">
        <Muestra hex={z.hex} className="h-9 w-9" />
        <span className="min-w-0 flex-1"><span className={`${nombreLargo ? 'line-clamp-2' : 'block truncate'} text-base font-semibold leading-5`}>{z.nombre}</span><span className="block truncate text-sm leading-5 text-texto-2">{z.color} · {z.acabado}</span></span>
        <ChevronRight size={20} className="shrink-0 text-texto-2" aria-hidden />
      </button>
    </li>
  );
  const decididas = ruta.zonas.filter((z) => z.decidida);
  return (
    <>
      <TiraVistas e={e} vistas={vistasVistas} guia />
      {/* Aquí cae la frase de la guía mientras le falten lados o algo por decidir. */}
      {ruta.actual === 'mandar' ? <div className="h-2 shrink-0" /> : <p data-linea="vistas" className="linea flex h-[52px] shrink-0 items-center px-5 text-[15px] text-texto-2">{cambio ? `Cambiaste algo. Vuelve a ver${lo} por cada lado` : vistasVistas.length < total ? `${lo === 'la' ? 'La' : 'Lo'} has visto por ${vistasVistas.length} de ${total} lados` : `Ya ${lo} viste por todos lados`}</p>}
      <div data-desliza hidden={nivel === 'fila'} className="sin-scrollbar sigue-abajo min-h-0 flex-1 overflow-y-auto overscroll-contain px-2 pb-8">
        {faltan.length > 0 && (
          <section aria-label="Partes sin decidir" className="mb-2">
            <Cabeza titulo={faltan.length === 1 ? '1 parte sigue como venía' : `${faltan.length} partes siguen como venían`} accion="Así van bien" guia="asi-van" onAccion={asiVan} />
            <ul>{faltan.map(fila)}</ul>
          </section>
        )}
        {faltaLogo && (
          <section aria-label="Logo del cliente" className="mb-2">
            <Cabeza titulo="Sin logo de tu cliente" accion="No lleva" guia="sin-logo" onAccion={() => sinLogo(true)} />
            <button type="button" onClick={() => corregir(e, 'logos')} className="flex min-h-14 w-full items-center gap-3 rounded-2xl px-3 py-1.5 text-left active:bg-white/10">
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-panel-2"><Shield size={19} strokeWidth={2} aria-hidden /></span>
              <span className="min-w-0 flex-1 text-base font-semibold">Ponerle un logo o un nombre</span>
              <ChevronRight size={20} className="shrink-0 text-texto-2" aria-hidden />
            </button>
          </section>
        )}
        {decididas.length > 0 && <><Cabeza titulo={faltan.length ? 'Las que ya decidiste' : 'Partes'} /><ul>{decididas.map(fila)}</ul></>}
        {ruta.logos.length > 0 && <div className="mt-2"><Cabeza titulo="Logos" /></div>}
        {ruta.logos.map((l) => <RenglonLogo key={l.id} l={l} estilo={e.logos[l.id]} largo={nombreLargo} onClick={() => corregir(e, { logo: l.id })} />)}
      </div>
    </>
  );
}

/** Título de un grupo de la lista, con lo que se puede hacer con todo el grupo. */
const Cabeza = ({ titulo, accion, guia, onAccion }: { titulo: string; accion?: string; guia?: string; onAccion?(): void }) => (
  <div className="flex min-h-12 items-center gap-2 pl-3 pr-1">
    <h2 className="titulo min-w-0 flex-1 text-[16.5px] leading-5 max-[389px]:text-[15px]">{titulo}</h2>
    {accion && <button type="button" data-guia={guia} onClick={onAccion} className="h-11 shrink-0 rounded-full bg-panel-2 px-3.5 text-[15px] font-semibold active:bg-white/20">{accion}</button>}
  </div>
);
