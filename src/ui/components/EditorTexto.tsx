import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { cargarLetra, fuenteCss, LARGO_MAXIMO, limpiarTexto } from '../../arte';
import { useUI } from '../../store/ui';
import { useServicios } from '../servicios';
import { AvisoBreve } from './AvisoBreve';
import { Avisos } from './Avisos';
import { useDialogo } from './Hoja';

interface Texto {
  texto: string;
  tipografiaId: string;
}

interface Props {
  /** Lo que ya dice, si se está cambiando. */
  actual?: Texto;
  /** Devuelve false si no se pudo: la pantalla sigue abierta. */
  onListo(t: Texto): Promise<boolean>;
  onCerrar(): void;
}

/** Escribir un texto y escoger su letra, viendo el texto real en cada una. */
export function EditorTexto({ actual, onListo, onCerrar }: Props) {
  const { catalogo, urlCatalogo } = useServicios(), letras = catalogo.tipografias.tipografias;
  const dialogo = useDialogo(onCerrar), campo = useRef<HTMLInputElement>(null);
  const [texto, setTexto] = useState(actual?.texto ?? '');
  const [tipografiaId, setTipografia] = useState(actual?.tipografiaId ?? letras[0]!.id);
  const [cargadas, setCargadas] = useState<ReadonlySet<string>>(new Set());
  const preparando = useUI((s) => s.preparando);
  const limpio = limpiarTexto(texto).trim();

  // Uno nuevo empieza por escribir; al cambiar uno puede que sólo se busque otra letra.
  const nuevo = !actual;
  useLayoutEffect(() => { if (nuevo) campo.current?.focus(); }, [nuevo]);
  useEffect(() => {
    for (const l of letras) cargarLetra(l.id, `${urlCatalogo}/${l.archivo}`).then(() => setCargadas((s) => new Set(s).add(l.id)), () => undefined);
  }, [letras, urlCatalogo]);

  const terminar = async () => {
    if (!limpio) return campo.current?.focus();
    if (useUI.getState().preparando) return; // un segundo toque lo agregaría dos veces
    if (await onListo({ texto: limpio, tipografiaId })) onCerrar();
  };

  return (
    <dialog {...dialogo} aria-label={actual ? 'Cambiar texto' : 'Agregar texto'} className="m-0 h-dvh max-h-none w-full max-w-none bg-tinta p-0 pb-(--teclado) text-inherit">
      <form
        className="pt-seguro mx-auto flex h-full max-w-md flex-col"
        onSubmit={(e) => {
          e.preventDefault();
          campo.current?.blur(); // «Listo» del teclado lo esconde, para ver las letras
        }}
      >
        <div className="flex min-h-14 items-center justify-between px-3">
          <button type="button" onClick={onCerrar} className="min-h-11 rounded-full px-3 text-base">Cancelar</button>
          <button type="button" onClick={() => void terminar()} aria-disabled={!limpio || preparando} className="min-h-11 rounded-full bg-white px-5 font-semibold text-neutral-900 aria-disabled:opacity-40">
            {preparando ? 'Un momento…' : actual ? 'Guardar' : 'Agregar'}
          </button>
        </div>
        <div className="px-4 pb-3">
          <input
            ref={campo} value={texto} maxLength={LARGO_MAXIMO} autoComplete="off" autoCorrect="off" spellCheck={false} enterKeyHint="done" aria-label="Texto" placeholder="Escribe un nombre o una frase"
            onChange={(e) => setTexto((e.nativeEvent as InputEvent).isComposing ? e.target.value : limpiarTexto(e.target.value))}
            className="h-14 w-full rounded-xl border border-borde bg-panel-2 px-4 text-lg"
          />
        </div>
        <div role="radiogroup" aria-label="Tipo de letra" className="pb-seguro min-h-0 flex-1 overflow-y-auto px-4">
          {letras.map((l) => {
            const activa = l.id === tipografiaId;
            return (
              <button
                key={l.id} type="button" role="radio" aria-checked={activa} onClick={() => setTipografia(l.id)}
                className={`mb-2 block w-full rounded-xl border px-4 py-2.5 text-left ${activa ? 'border-white bg-white text-neutral-900' : 'border-borde bg-panel-2'}`}
              >
                <span className={`block text-xs ${activa ? 'text-neutral-600' : 'text-texto-2'}`}>{l.estilo}</span>
                <span className={`block truncate text-[1.75rem] leading-tight transition-opacity ${cargadas.has(l.id) ? '' : 'opacity-30'}`} style={{ fontFamily: fuenteCss(l.id) }}>
                  {limpio || l.nombre}
                </span>
              </button>
            );
          })}
        </div>
      </form>
      <Avisos donde="top-31"><AvisoBreve /></Avisos> {/* debajo del campo */}
    </dialog>
  );
}
