import { Check, Download, LoaderCircle, RotateCcw, Send, TriangleAlert, X, ZoomIn, ZoomOut } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type CSSProperties, type MouseEvent } from 'react';
import { NOTAS_MAXIMO } from '../../model/ficha';
import type { Palabras } from '../../model/producto';
import { marcarMandado } from '../../store/avance';
import { useDiseno } from '../../store/diseno';
import { useUI } from '../../store/ui';
import { entregar, sePuedeCompartir } from '../entregar';
import { COMPLETA, useFicha } from '../ficha';
import { useGuardado, type EstadoEditor } from '../useEditor';
import { AvisoBreve } from './AvisoBreve';
import { Avisos } from './Avisos';
import { useDialogo } from './Hoja';
import { PRINCIPAL, Redondo } from './Piezas';

const lista = (partes: string[]) => new Intl.ListFormat('es-MX').format(partes);

/** La ficha para el proveedor: se ve tal como va a llegar, se le ponen notas y se manda. */
export function HojaMandar({ e: { ruta, diseno, vistas, servicios, t }, onCerrar }: { e: EstadoEditor; onCerrar(): void }) {
  const dialogo = useDialogo(onCerrar), titulo = useRef<HTMLHeadingElement>(null), [cual, setCual] = useState(COMPLETA), ficha = useFicha(servicios, diseno, cual), guardado = useGuardado(diseno.id);
  const [escribe, setEscribe] = useState(false), { avisar } = useUI.getState();
  const n = ruta.faltan.length, lados = vistas.length - ruta.vistasVistas.length;
  const pendiente = [n && (n === 1 ? '1 parte sigue como venía' : `${n} partes siguen como venían`), ruta.faltaLogo && 'no lleva logo de tu cliente', lados && `te falta ver ${lados === 1 ? '1 lado' : `${lados} lados`}`].filter((x) => typeof x === 'string');
  // Se empieza a leer desde arriba, no desde el primer botón.
  useEffect(() => titulo.current?.focus({ preventScroll: true }), []);

  const comparte = useMemo(() => sePuedeCompartir(new File([''], 'ficha.png', { type: 'image/png' })), []);
  const ocupado = useRef(false); // dos toques seguidos abrirían el menú y además la descargarían
  const mandar = async (bajar: boolean) => {
    if (!ficha.hoja || !ficha.lista || ocupado.current) return;
    ocupado.current = true;
    const completa = cual === COMPLETA, como = await entregar(ficha.hoja.archivo, bajar);
    ocupado.current = false;
    if (como === 'cancelado') return;
    if (completa) marcarMandado();
    if (como === 'descargado') avisar(comparte ? 'Quedó en tus descargas.' : 'Quedó en tus descargas. Adjúntala en WhatsApp.');
  };
  // Tocar afuera la cierra. Si se estaba escribiendo, ese toque sólo baja el teclado; si empezó adentro (al seleccionar texto), tampoco cuenta.
  const toque = useRef({ afuera: false, escribia: false });
  const opciones = [{ id: COMPLETA, nombre: 'Ficha completa' }, ...vistas], { nombre } = opciones.find((o) => o.id === cual)!, noSeVen = ficha.sinDibujo.map((l) => `«${l.nombre}»`), aviso = guardado === 'error' ? 'Este equipo no está dejando guardar. Desde el nombre del diseño, exporta un respaldo para no perderlo.'
    : ficha.plana ? `Este equipo no puede dibujar ${t.el} en 3D: la ficha lleva sólo ${t.el} plan${t.o}${noSeVen.length ? `, y ahí no se ve cómo ${noSeVen.length > 1 ? 'van' : 'va'} ${lista(noSeVen)}` : ''}. Para mandarla completa, exporta un respaldo y ábrelo en otro equipo.`
      : noSeVen.length ? `No se pudo dibujar ${lista(noSeVen)}. Vuelve a subir la imagen antes de mandarla.` : null;

  return (
    <dialog {...dialogo} aria-labelledby="titulo-ficha" className="hoja mandar m-0 mx-auto mt-auto mb-(--teclado) w-full overflow-hidden rounded-t-[26px] bg-panel p-0 text-inherit" 
      onPointerDown={(x) => { toque.current = { afuera: x.target === x.currentTarget, escribia: escribe }; }}
      onClick={(x) => x.target === x.currentTarget && toque.current.afuera && !toque.current.escribia && x.currentTarget.close()}
    >
      <p role="status" className="sr-only">{ficha.lista ? `Ya está lista: ${nombre}` : ''}</p>
      <div className="mandar-marco"><div className="mandar-caja sin-scrollbar" data-escribe={escribe || undefined}>
        <header className="area-titulo flex items-center gap-2 pl-4 pr-2 pt-2">
          <div className="min-w-0 flex-1">
            <h2 ref={titulo} id="titulo-ficha" tabIndex={-1} className="titulo text-[19px] leading-tight outline-none!">Ficha para el proveedor</h2>
            {ruta.mandado && <p className="flex items-center gap-1.5 text-sm leading-5 text-texto-2"><Check size={16} strokeWidth={2.6} aria-hidden />Ya la tienes, y {t.el} sigue igual</p>}
            {ruta.fichaVieja && <p className="text-sm leading-5 text-texto-2">Cambió desde la última que sacaste</p>}
          </div>
          <Redondo etiqueta="Cerrar" onClick={() => dialogo.ref.current?.close()}><X size={24} strokeWidth={2} /></Redondo>
        </header>
        <Vista t={t} ficha={ficha} nombre={nombre} completa={cual === COMPLETA} escribe={escribe} />
        <div className="area-lado flex flex-col justify-end">
          <div role="radiogroup" aria-label="Qué mandar" className="sin-scrollbar flex shrink-0 gap-1.5 overflow-x-auto px-4 py-1.5">
            {opciones.map((o) => <button key={o.id} type="button" role="radio" aria-checked={o.id === cual} onClick={() => setCual(o.id)} className="h-11 shrink-0 rounded-full bg-panel-2 px-4 text-[15px] font-medium active:bg-white/20 aria-checked:bg-white aria-checked:font-semibold aria-checked:text-tinta">{o.nombre}</button>)}
          </div>
          <Notas key={diseno.id} valor={diseno.notas ?? ''} escribe={escribe} onEscribir={setEscribe} />
          {(aviso || pendiente.length > 0) && (
            <p role={aviso ? 'alert' : undefined} className={`aviso flex shrink-0 gap-2.5 px-4 pt-2 text-sm leading-snug ${aviso ? 'font-medium text-[#ffd0c7]' : 'text-texto-2'}`}><TriangleAlert size={18} strokeWidth={2} className="mt-px shrink-0" aria-hidden /><span>{aviso ?? `Revisa antes de mandarla: ${lista(pendiente)}.`}</span></p>
          )}
          <div className="botones pb-seguro shrink-0 px-4 pt-3">
            {ficha.falla ? (
              <button type="button" onClick={ficha.reintentar} className={PRINCIPAL}><RotateCcw size={21} strokeWidth={2.2} aria-hidden />Volver a intentar</button>
            ) : (
              <div className="flex gap-2">
                {comparte && <button type="button" aria-disabled={!ficha.lista} onClick={() => void mandar(false)} className={`${PRINCIPAL} min-w-0 flex-1 px-1.5 text-[16px]! aria-disabled:opacity-50 min-[390px]:text-[17px]!`}><Send size={20} strokeWidth={2.2} className="shrink-0 max-[374px]:hidden" aria-hidden />Enviar por WhatsApp</button>}
                <button type="button" aria-disabled={!ficha.lista} onClick={() => void mandar(true)} className={comparte ? 'flex h-[58px] shrink-0 items-center justify-center gap-2 rounded-[20px] bg-panel-2 px-3 text-[15px] font-semibold active:bg-white/20 aria-disabled:opacity-50 min-[390px]:px-4' : `${PRINCIPAL} aria-disabled:opacity-50`}><Download size={20} strokeWidth={2.2} className={comparte ? 'max-[374px]:hidden' : ''} aria-hidden />Descargar</button>
              </div>
            )}
            <p className="pt-2 text-center text-[13px] leading-4 text-texto-2">{comparte ? 'Elige WhatsApp en el menú. En HD llega más nítida.' : 'Descárgala y adjúntala en WhatsApp.'}</p>
          </div>
        </div>
      </div></div>
      <Avisos donde="top-[calc(6dvh+4.25rem)]"><AvisoBreve /></Avisos>
    </dialog>
  );
}

/** La imagen de verdad, la misma que se manda. Un toque la acerca para leerla. */
function Vista({ t, ficha: { hoja, lista: alDia, parte, falla }, nombre, completa, escribe }: { t: Palabras; ficha: ReturnType<typeof useFicha>; nombre: string; completa: boolean; escribe: boolean }) {
  const [cerca, setCerca] = useState(false), caja = useRef<HTMLDivElement>(null), punto = useRef({ x: 0.5, y: 0.2 });
  useEffect(() => setCerca(false), [nombre]);
  useEffect(() => { // lo que se tocó queda al centro
    const c = caja.current;
    if (cerca && c) c.scrollTo(punto.current.x * c.scrollWidth - c.clientWidth / 2, punto.current.y * c.scrollHeight - c.clientHeight / 2);
  }, [cerca]);
  const tocar = (x: MouseEvent<HTMLElement>) => {
    const r = x.currentTarget.querySelector('img')!.getBoundingClientRect();
    if (x.detail) punto.current = { x: (x.clientX - r.left) / r.width, y: (x.clientY - r.top) / r.height };
    setCerca(!cerca);
  };
  /** Tan grande como quepa, sin deformarse: el botón mide lo mismo que la imagen, y la lupa queda sobre ella. */
  const entera = (w: number, h: number): CSSProperties => ({ width: `min(100cqw, 100cqh * ${w / h})`, aspectRatio: `${w} / ${h}` });
  const lupa = alDia && !escribe && <span aria-hidden className="pointer-events-none absolute bottom-2 right-2 grid h-9 w-9 place-items-center rounded-full bg-tinta/80 text-white">{cerca ? <ZoomOut size={19} strokeWidth={2} /> : <ZoomIn size={19} strokeWidth={2} />}</span>;
  return (
    <div className="area-vista min-h-0 px-4 py-2">
      <div className="relative h-full">
      <div ref={caja} className={`caja-vista h-full overflow-auto overscroll-contain rounded-xl ${cerca ? 'bg-[#fff]' : 'grid place-items-center'}`}>
        {hoja ? (
          <button type="button" onClick={tocar} aria-label={cerca ? `Alejar: ${nombre}` : `Acercar para leer: ${nombre}`} className={`relative block ${cerca ? 'w-[260%] cursor-zoom-out' : 'cursor-zoom-in'}`} style={cerca ? undefined : entera(hoja.ancho, hoja.alto)}>
            <img src={hoja.url} width={hoja.ancho} height={hoja.alto} alt={`${nombre} como le va a llegar al proveedor`} className={`h-auto w-full rounded-md transition-opacity ${alDia ? '' : 'opacity-50'}`} />
            {!cerca && lupa}
          </button>
        ) : (
          <div className="grid place-items-center rounded-md bg-[#e3e5e9] text-center text-tinta" style={completa ? entera(2480, 3508) : entera(1161, 2048)}>
            {falla ? <p role="alert" className="px-4 text-[15px] font-medium leading-snug">{falla === 'sin modelo' ? `${t.El} no terminó de cargar. Revisa tu conexión a internet o cierra otras apps.` : 'No se pudo preparar la imagen.'}</p> : (
              <div className="w-3/4" role="status">
                <p className="text-[15px] font-medium leading-snug">{completa || parte < 0.95 ? `Fotografiando ${t.tu}…` : 'Preparando la imagen…'}</p>
                <div className="mx-auto mt-3 h-1.5 w-full max-w-44 overflow-hidden rounded-full bg-black/15" aria-hidden><div className="h-full rounded-full bg-tinta transition-[width] duration-300" style={{ width: `${Math.max(4, parte * 100)}%` }} /></div>
              </div>
            )}
          </div>
        )}
      </div>
      {cerca && lupa}
      {hoja && !alDia && <span role={falla ? 'alert' : 'status'} className="pointer-events-none absolute inset-x-0 top-1/2 mx-auto flex w-fit items-center gap-2 rounded-full bg-tinta px-4 py-2.5 text-[15px] font-medium">{falla ? 'No se pudo actualizar' : <><LoaderCircle size={18} className="animate-spin" aria-hidden />Actualizando…</>}</span>}
      </div>
    </div>
  );
}

/** Se guardan mientras se escribe, con el diseño. */
function Notas({ valor, escribe, onEscribir }: { valor: string; escribe: boolean; onEscribir(si: boolean): void }) {
  const [texto, setTexto] = useState(valor), quedan = NOTAS_MAXIMO - texto.length;
  return (
    <div className="shrink-0 px-4 pt-1.5">
      <div className="rounded-2xl bg-panel-2 px-3.5 py-2 focus-within:shadow-[inset_0_0_0_2px_#fff]">
        <div className="flex items-center justify-between gap-3">
          <label htmlFor="notas" className="text-[13px] leading-5 text-texto-2">Notas para el proveedor{quedan < 100 && <span className="tabular-nums"> · {quedan === 1 ? 'queda 1 letra' : `quedan ${quedan} letras`}</span>}</label>
          {escribe && <button type="button" onPointerDown={(x) => x.preventDefault()} onClick={() => (document.activeElement as HTMLElement | null)?.blur()} className="-my-2 -mr-2 h-11 px-3 text-[15px] font-semibold">Listo</button>}
        </div>
        <textarea
          id="notas" value={texto} maxLength={NOTAS_MAXIMO} rows={escribe ? 3 : 1} placeholder="Cantidad, talla, fecha de entrega…" onFocus={() => onEscribir(true)} onBlur={() => onEscribir(false)}
          onChange={(x) => { setTexto(x.target.value); useDiseno.getState().anotar(x.target.value); }}
          className="block w-full resize-none bg-transparent text-base leading-6 text-white outline-none! placeholder:text-white/55"
        />
      </div>
    </div>
  );
}
