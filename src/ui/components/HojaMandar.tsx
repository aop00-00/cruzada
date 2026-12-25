import { Check, Download, LoaderCircle, RotateCcw, Send, TriangleAlert, X, ZoomIn, ZoomOut } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type MouseEvent } from 'react';
import { NOTAS_MAXIMO } from '../../model/ficha';
import { marcarMandado } from '../../store/avance';
import { useDiseno } from '../../store/diseno';
import { useUI } from '../../store/ui';
import { entregar, sePuedeCompartir } from '../entregar';
import { COMPLETA, useFicha } from '../ficha';
import { useGuardado, type EstadoEditor } from '../useEditor';
import { useDialogo } from './Hoja';
import { PRINCIPAL, Redondo } from './Piezas';

const lista = (partes: string[]) => new Intl.ListFormat('es-MX').format(partes);

/** La ficha para el proveedor: se ve tal como va a llegar, se le ponen notas y se manda. */
export function HojaMandar({ e: { ruta, diseno, vistas, servicios }, onCerrar }: { e: EstadoEditor; onCerrar(): void }) {
  const dialogo = useDialogo(onCerrar), titulo = useRef<HTMLHeadingElement>(null), [cual, setCual] = useState(COMPLETA), ficha = useFicha(servicios, diseno, cual), guardado = useGuardado(diseno.id);
  const [escribe, setEscribe] = useState(false), { avisar } = useUI.getState();
  const n = ruta.faltan.length, lados = vistas.length - ruta.vistasVistas.length;
  const pendiente = [n && (n === 1 ? '1 parte sigue como venía' : `${n} partes siguen como venían`), ruta.faltaLogo && 'no lleva logo de tu cliente', lados && `te ${lados === 1 ? 'falta ver 1 lado' : `faltan ver ${lados} lados`}`].filter((x) => typeof x === 'string');
  // Se empieza a leer desde arriba, no desde el primer botón.
  useEffect(() => titulo.current?.focus({ preventScroll: true }), []);

  const comparte = useMemo(() => sePuedeCompartir(new File([''], 'ficha.png', { type: 'image/png' })), []);
  const mandar = async (bajar: boolean) => {
    if (!ficha.hoja || !ficha.lista) return;
    const completa = cual === COMPLETA, como = await entregar(ficha.hoja.archivo, bajar);
    if (como === 'cancelado') return;
    if (completa) marcarMandado();
    if (como === 'descargado') avisar(comparte ? 'Quedó en tus descargas.' : 'Quedó en tus descargas. Adjúntala en WhatsApp.');
  };
  const opciones = [{ id: COMPLETA, nombre: 'Ficha completa' }, ...vistas], aviso = guardado === 'error' ? 'Este equipo no está dejando guardar. Desde el nombre del diseño, exporta un respaldo para no perderlo.'
    : ficha.plana ? `Este equipo no puede dibujar el guante en 3D: la ficha lleva sólo el guante plano${ficha.sinDibujo.length ? `, y ahí no se ven ${lista(ficha.sinDibujo.map((x) => `«${x}»`))}. Ábrela en otro equipo para mandarla completa` : ''}.`
      : ficha.sinDibujo.length ? `No se pudo dibujar ${lista(ficha.sinDibujo.map((x) => `«${x}»`))}. Vuelve a subir la imagen antes de mandarla.` : null;

  return (
    <dialog {...dialogo} aria-labelledby="titulo-ficha" className="hoja mandar m-0 mx-auto mt-auto mb-(--teclado) w-full overflow-hidden rounded-t-[26px] bg-panel p-0 text-inherit" onClick={(x) => x.target === x.currentTarget && !escribe && x.currentTarget.close()}>
      <div className="mandar-caja" data-escribe={escribe || undefined}>
        <header className="area-titulo flex items-center gap-2 pl-4 pr-2 pt-2">
          <div className="min-w-0 flex-1">
            <h2 ref={titulo} id="titulo-ficha" tabIndex={-1} className="text-[19px] font-semibold leading-tight outline-none!">Ficha para el proveedor</h2>
            {ruta.mandado && <p className="flex items-center gap-1.5 text-sm leading-5 text-texto-2"><Check size={16} strokeWidth={2.6} aria-hidden />Ya la tienes, y el guante sigue igual</p>}
          </div>
          <Redondo etiqueta="Cerrar" onClick={() => dialogo.ref.current?.close()}><X size={24} strokeWidth={2} /></Redondo>
        </header>
        <Vista ficha={ficha} nombre={opciones.find((o) => o.id === cual)!.nombre} completa={cual === COMPLETA} />
        <div className="area-lado flex min-h-0 flex-col justify-end">
          <div role="radiogroup" aria-label="Qué mandar" className="sin-scrollbar flex shrink-0 gap-1.5 overflow-x-auto px-4 py-1.5">
            {opciones.map((o) => <button key={o.id} type="button" role="radio" aria-checked={o.id === cual} onClick={() => setCual(o.id)} className="h-11 shrink-0 rounded-full bg-panel-2 px-4 text-[15px] font-medium active:bg-white/20 aria-checked:bg-white aria-checked:font-semibold aria-checked:text-tinta">{o.nombre}</button>)}
          </div>
          <Notas key={diseno.id} valor={diseno.notas ?? ''} escribe={escribe} onEscribir={setEscribe} />
          {(aviso || pendiente.length > 0) && (
            <p role={aviso ? 'alert' : undefined} className={`flex shrink-0 gap-2.5 px-4 pt-2 text-sm leading-snug ${aviso ? 'font-medium text-[#ffd0c7]' : 'text-texto-2'}`}><TriangleAlert size={18} strokeWidth={2} className="mt-px shrink-0" aria-hidden /><span>{aviso ?? `Revisa antes de mandarla: ${lista(pendiente)}.`}</span></p>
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
      </div>
    </dialog>
  );
}

/** La imagen de verdad, la misma que se manda. Un toque la acerca para leerla. */
function Vista({ ficha: { hoja, lista: alDia, parte, falla }, nombre, completa }: { ficha: ReturnType<typeof useFicha>; nombre: string; completa: boolean }) {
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
  return (
    <div className="area-vista relative min-h-0 px-4 py-2">
      <div ref={caja} className={`h-full overflow-auto overscroll-contain rounded-xl ${cerca ? 'bg-[#fff]' : ''}`}>
        {hoja ? (
          <button type="button" onClick={tocar} aria-label={cerca ? `Alejar: ${nombre}` : `Acercar para leer: ${nombre}`} className={`block ${cerca ? 'w-[260%] cursor-zoom-out' : 'mx-auto h-full max-w-full cursor-zoom-in'}`}>
            <img src={hoja.url} alt={`${nombre} como le va a llegar al proveedor`} className={`rounded-md transition-opacity ${cerca ? 'w-full' : 'mx-auto h-full max-w-full object-contain'} ${alDia ? '' : 'opacity-50'}`} />
          </button>
        ) : (
          <div className="mx-auto grid h-full max-w-full place-items-center rounded-md bg-[#e3e5e9] text-center text-tinta" style={{ aspectRatio: completa ? '2480 / 3508' : '1161 / 2048' }}>
            {falla ? <p role="alert" className="px-6 text-[15px] font-medium leading-snug">No se pudo preparar la imagen.</p> : (
              <div className="w-3/4" role="status">
                <p className="text-[15px] font-medium leading-snug">{completa || parte < 0.95 ? 'Fotografiando tu guante…' : 'Preparando la imagen…'}</p>
                <div className="mx-auto mt-3 h-1.5 w-full max-w-44 overflow-hidden rounded-full bg-black/15" aria-hidden><div className="h-full rounded-full bg-tinta transition-[width] duration-300" style={{ width: `${Math.max(4, parte * 100)}%` }} /></div>
              </div>
            )}
          </div>
        )}
      </div>
      {hoja && (alDia ? (
        <span aria-hidden className="pointer-events-none absolute bottom-4 right-6 grid h-9 w-9 place-items-center rounded-full bg-tinta/80 text-white">{cerca ? <ZoomOut size={19} strokeWidth={2} /> : <ZoomIn size={19} strokeWidth={2} />}</span>
      ) : <span role="status" className="pointer-events-none absolute inset-x-0 top-1/2 mx-auto flex w-fit items-center gap-2 rounded-full bg-tinta px-4 py-2.5 text-[15px] font-medium"><LoaderCircle size={18} className="animate-spin" aria-hidden />Actualizando…</span>)}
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
