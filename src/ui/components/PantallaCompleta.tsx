import { Minimize2, ZoomOut } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useStore } from 'zustand';
import { useUI } from '../../store/ui';
import { duracionCamara } from '../guante';
import { reducir } from '../navegacion';
import { usePostura } from '../postura';
import type { EstadoEditor } from '../useEditor';

/** En el iPad, deslizar hacia abajo se sale de la pantalla completa del navegador: ahí girar el guante la cerraría. */
const IPAD = 'GestureEvent' in window && matchMedia('(pointer: coarse)').matches;

/** Entrar y salir tarda: cada petición espera a que termine la anterior, y al final manda cómo quedó la app. */
let turno: Promise<unknown> = Promise.resolve();
/** También esconde las barras del navegador, donde se puede. Si no, el guante llena lo que deja la página. */
function barrasDelNavegador() {
  if (IPAD || !document.fullscreenEnabled) return turno;
  return (turno = turno.then(() => {
    const { completa } = useUI.getState();
    if (completa === !!document.fullscreenElement) return;
    return completa ? document.documentElement.requestFullscreen({ navigationUI: 'hide' }) : document.exitFullscreen();
  }).catch(() => undefined));
}

/** Lo que va encima del guante a toda la pantalla: verlo por cada lado y reducir. Nada de aquí lo cambia. `toques`: cuántas veces se ha tocado el guante, por si se quería editar. */
export function PantallaCompleta({ e, toques }: { e: EstadoEditor; toques: number }) {
  const { vista, cerca } = usePostura(), visor = useStore(e.servicios.visor, (v) => v.actual), boton = useRef<HTMLButtonElement>(null), [dice, setDice] = useState(false);
  /** Los nombres de las vistas no caben a lo ancho de un celular chico. */
  const largos = e.vistas.reduce((n, v) => n + v.nombre.length, 0) > 26;
  useEffect(() => {
    boton.current?.focus({ preventScroll: true });
    let puesta = false;
    void barrasDelNavegador().then(() => { puesta = !!document.fullscreenElement; });
    // «Atrás» en Android y Esc en computadora primero le quitan la pantalla completa al navegador: con eso también se reduce aquí.
    const cambio = () => { if (puesta && !document.fullscreenElement) reducir(); };
    const tecla = (k: KeyboardEvent) => { if (k.key === 'Escape') reducir(); };
    document.addEventListener('fullscreenchange', cambio);
    document.addEventListener('keydown', tecla);
    return () => {
      document.removeEventListener('fullscreenchange', cambio);
      document.removeEventListener('keydown', tecla);
      void barrasDelNavegador();
      requestAnimationFrame(() => { if (document.activeElement === document.body) document.querySelector<HTMLElement>('[data-ampliar]')?.focus({ preventScroll: true }); }); // con teclado se sigue desde donde se entró
    };
  }, []);
  useEffect(() => {
    if (!toques) return;
    setDice(true);
    const t = setTimeout(() => setDice(false), 3200);
    return () => clearTimeout(t);
  }, [toques]);

  return (
    <section aria-label={`${e.t.Nombre} en pantalla completa`} className="completa pointer-events-none absolute inset-0 z-30">
      <div className="arriba flex items-start justify-end gap-2">
        {cerca && <button type="button" onClick={() => visor?.verCompleto(duracionCamara())} className="aparece pointer-events-auto flex h-12 items-center gap-2 rounded-full bg-panel px-4 text-[15px] font-medium active:bg-panel-2"><ZoomOut size={19} strokeWidth={2} aria-hidden />Alejar</button>}
        <div className="relative">
          <button ref={boton} type="button" onClick={reducir} className="pointer-events-auto flex h-12 items-center gap-2 rounded-full bg-white px-5 text-[16px] font-semibold text-tinta shadow-[0_4px_14px_rgb(0_0_0/0.35)] active:bg-white/80"><Minimize2 size={19} strokeWidth={2.2} aria-hidden />Reducir</button>
          <div role="status" className="absolute right-0 top-14 w-56">{dice && <p className="aparece rounded-2xl bg-panel px-4 py-2.5 text-right text-[15px] font-medium leading-snug">Para cambiar algo, reduce la pantalla</p>}</div>
        </div>
      </div>
      <div role="group" aria-label={`Vistas ${e.t.del}`} className="lados pointer-events-auto flex gap-1 rounded-[26px] bg-panel p-1">
        {e.vistas.map((v) => <button key={v.id} type="button" aria-pressed={v.id === vista} onClick={() => e.irAVista(v.id)} className={`h-11 rounded-full font-medium text-white/85 active:bg-white/10 aria-pressed:bg-white aria-pressed:font-semibold aria-pressed:text-tinta ${largos ? 'min-w-11 flex-auto px-0.5 text-[14px] min-[375px]:min-w-14 min-[375px]:px-2 min-[375px]:text-[15px]' : 'min-w-14 flex-1 px-2.5 text-[15px]'}`}>{v.nombre}</button>)}
      </div>
    </section>
  );
}
