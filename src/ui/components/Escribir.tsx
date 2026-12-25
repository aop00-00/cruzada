import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { cargarLetra, fuenteCss, LARGO_MAXIMO, limpiarTexto } from '../../arte';
import { useUI } from '../../store/ui';
import { useServicios } from '../servicios';
import { AvisoBreve } from './AvisoBreve';
import { Avisos } from './Avisos';
import { useDialogo } from './Hoja';

interface Texto { texto: string; tipografiaId: string }

/** Tamaño con el que el texto cabe completo en su tarjeta, por ancha que sea la letra. */
const regla = document.createElement('canvas').getContext('2d');
function cuerpo(letra: string, t: string) {
  if (!regla) return 20;
  regla.font = `100px ${fuenteCss(letra)}`;
  return Math.max(13, Math.min(25, (108 / Math.max(1, regla.measureText(t).width)) * 100));
}

/** Escribir un nombre y escoger su letra sin perder de vista el guante: una hoja abajo, con «Agregar» junto al pulgar. */
export function Escribir({ actual, onListo, onCerrar }: { actual?: Texto; /** Devuelve false si no se pudo: la hoja sigue abierta. */ onListo(t: Texto): Promise<boolean>; onCerrar(): void }) {
  const { catalogo, urlCatalogo, t } = useServicios(), letras = catalogo.tipografias.tipografias, dialogo = useDialogo(onCerrar);
  const campo = useRef<HTMLInputElement>(null), fila = useRef<HTMLDivElement>(null), preparando = useUI((s) => s.preparando);
  const [texto, setTexto] = useState(actual?.texto ?? ''), [tipografiaId, setTipografia] = useState(actual?.tipografiaId ?? letras[0]!.id), [cargadas, setCargadas] = useState<ReadonlySet<string>>(new Set());
  const limpio = limpiarTexto(texto).trim(), nuevo = !actual;

  // Uno nuevo empieza por escribir; al cambiar uno puede que sólo se busque otra letra.
  useLayoutEffect(() => { if (nuevo) campo.current?.focus(); else fila.current?.querySelector('[aria-checked=true]')?.scrollIntoView({ inline: 'center', block: 'nearest' }); }, [nuevo]);
  useEffect(() => { for (const l of letras) cargarLetra(l.id, `${urlCatalogo}/${l.archivo}`).then(() => setCargadas((s) => new Set(s).add(l.id)), () => undefined); }, [letras, urlCatalogo]);

  const terminar = async () => {
    if (!limpio) return campo.current?.focus();
    if (useUI.getState().preparando) return; // un segundo toque lo agregaría dos veces
    if (await onListo({ texto: limpio, tipografiaId })) onCerrar();
  };

  return (
    <dialog {...dialogo} aria-label={actual ? 'Cambiar texto' : 'Escribir texto'} className="hoja escribir m-0 mx-auto mt-auto mb-(--teclado) w-full max-w-[480px] overflow-hidden rounded-t-[26px] bg-panel p-0 text-inherit" onClick={(e) => e.target === e.currentTarget && e.currentTarget.close()}>
      <form className="pb-seguro" onSubmit={(e) => { e.preventDefault(); campo.current?.blur(); /* «Listo» del teclado lo esconde, para ver las letras */ }}>
        <div className="px-4 pt-4">
          <input
            ref={campo} value={texto} maxLength={LARGO_MAXIMO} autoComplete="off" autoCorrect="off" spellCheck={false} enterKeyHint="done" aria-label="Texto" placeholder="Nombre o frase"
            onChange={(e) => setTexto((e.nativeEvent as InputEvent).isComposing ? e.target.value : limpiarTexto(e.target.value))}
            className="h-14 w-full rounded-[18px] bg-panel-2 px-4 text-[19px] font-medium outline-offset-0! placeholder:text-texto-2"
          />
          <p role="status" className="px-1 pt-1.5 text-sm text-texto-2 empty:hidden">{texto.length >= LARGO_MAXIMO && `Hasta aquí: caben ${LARGO_MAXIMO} letras.`}</p>
        </div>
        <div ref={fila} role="radiogroup" aria-label="Tipo de letra" className="sin-scrollbar orilla-libre mt-3 flex gap-2 overflow-x-auto px-4 pr-12">
          {letras.map((l) => (
            <button key={l.id} type="button" role="radio" aria-checked={l.id === tipografiaId} onClick={() => setTipografia(l.id)} className="group flex h-[92px] w-[136px] shrink-0 flex-col items-center justify-center gap-1.5 rounded-[18px] bg-panel-2 px-3 transition-colors duration-150 active:bg-white/20 aria-checked:bg-white aria-checked:text-tinta">
              <span className={`w-full truncate text-center leading-[34px] transition-opacity ${cargadas.has(l.id) ? '' : 'opacity-0'}`} style={{ fontFamily: fuenteCss(l.id), fontSize: cuerpo(l.id, limpio || l.nombre) }}>{limpio || l.nombre}</span>
              <span className="text-[13px] leading-4 text-texto-2 group-aria-checked:text-[#44474d]">{l.estilo}</span>
            </button>
          ))}
        </div>
        <div className="flex gap-2 px-4 pb-1 pt-3">
          <button type="button" onClick={onCerrar} className="h-[54px] rounded-[20px] px-5 text-[17px] font-medium text-white/90 active:bg-white/10">Cancelar</button>
          <button type="button" onClick={() => void terminar()} aria-disabled={!limpio || preparando} className="h-[54px] flex-1 rounded-[20px] bg-white text-[17px] font-semibold text-tinta transition-[background-color,color] duration-150 active:bg-white/80 aria-disabled:bg-panel-2 aria-disabled:text-white/60">{preparando ? 'Un momento…' : actual ? 'Guardar' : `Agregar ${t.al}`}</button>
        </div>
      </form>
      <Avisos donde="top-[66px]"><AvisoBreve /></Avisos>
    </dialog>
  );
}
