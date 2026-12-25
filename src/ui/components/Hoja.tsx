import { useLayoutEffect, useRef, type ReactNode } from 'react';

interface Props {
  titulo: string;
  onCerrar(): void;
  children: ReactNode;
}

/** Hoja que sube desde abajo, al alcance del pulgar. Se cierra tocando afuera, con Esc o con «atrás». */
export function Hoja({ titulo, onCerrar, children }: Props) {
  const hoja = useDialogo(onCerrar), desde = useRef<EventTarget | null>(null);
  return (
    <dialog
      {...hoja} aria-label={titulo} className="hoja m-0 mx-auto mt-auto mb-(--teclado) w-full max-w-md rounded-t-[26px] bg-panel p-0 text-inherit"
      onPointerDown={(e) => { desde.current = e.target; }}
      // Seleccionar un texto con el ratón y soltarlo afuera también manda un clic: ése no cierra.
      onClick={(e) => e.target === e.currentTarget && desde.current === e.currentTarget && e.currentTarget.close()}
    >
      <div className="pb-seguro px-4 pt-4">
        <p className="mb-3 text-center text-[15px] font-semibold wrap-anywhere text-texto-2">{titulo}</p>
        {children}
      </div>
    </dialog>
  );
}

/**
 * Abre un <dialog> al montarse. El navegador se encarga del foco, de Esc y de lo que queda atrás.
 * El teclado del celular tapa la parte de abajo sin cambiar el alto de la página: cuánto tapa queda en `--teclado`.
 */
export function useDialogo(onCerrar: () => void) {
  const ref = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const d = ref.current!, vista = window.visualViewport;
    const medir = () => {
      const tapa = vista && Math.abs(vista.scale - 1) < 0.01 ? innerHeight - vista.offsetTop - vista.height : 0;
      d.style.setProperty('--teclado', `${Math.max(0, Math.round(tapa))}px`);
    };
    d.showModal();
    medir();
    vista?.addEventListener('resize', medir);
    vista?.addEventListener('scroll', medir);
    return () => {
      vista?.removeEventListener('resize', medir);
      vista?.removeEventListener('scroll', medir);
      d.close();
    };
  }, []);
  return { ref, onClose: () => { if (!ref.current?.open) onCerrar(); } };
}

/** Renglón de acción dentro de una hoja. */
export function Accion({ icono, children, onClick, peligro = false }: { icono: ReactNode; children: ReactNode; onClick(): void; peligro?: boolean }) {
  return (
    <button onClick={onClick} className={`flex min-h-14 w-full items-center gap-3 rounded-2xl px-3 text-left text-base font-medium active:bg-white/10 ${peligro ? 'text-red-400' : ''}`}>
      <span aria-hidden className="[&>svg]:h-[22px] [&>svg]:w-[22px] [&>svg]:stroke-[1.9]">{icono}</span>
      {children}
    </button>
  );
}
