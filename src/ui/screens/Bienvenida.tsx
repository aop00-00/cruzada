import { Logotipo } from '../components/Logotipo';
import { PRINCIPAL } from '../components/Piezas';
import { elegirArchivo } from '../elegirArchivo';
import { importar } from '../entregar';
import { abrirDiseno } from '../guante';
import { irA } from '../navegacion';
import { useServicios } from '../servicios';
import { useUI } from '../../store/ui';

/** El guante en blanco con el que se empieza, fotografiado con el mismo motor (`visor.retratar`). */
export const PORTADA = `${import.meta.env.BASE_URL}portada.webp`;

/** Lo primero que se ve cuando todavía no hay nada guardado. */
export function Bienvenida() {
  const servicios = useServicios(), { biblioteca } = servicios;
  // Si mientras se leía ya empezó un guante, ahí se queda.
  const traer = (f: File) => void importar(biblioteca, f, () => { if (useUI.getState().pantalla === 'bienvenida') irA('disenos'); });
  return (
    <main className="bienvenida absolute inset-0 z-10 flex flex-col overflow-hidden">
      <div className="portada absolute inset-0" aria-hidden><img src={PORTADA} alt="" fetchPriority="high" /></div>
      <div className="pb-seguro relative mt-auto px-5">
        {/* Debajo del guante, que es blanco: encima no se lee. */}
        <div className="firma pb-[13px]"><Logotipo /></div>
        <h1 className="titulo titular">Diseña tu guante tocándolo</h1>
        {/* Aquí cae la flecha de la guía. */}
        <div className="h-[108px] [@media(max-height:700px)]:h-[100px]" />
        <button type="button" data-guia="nuevo" onClick={() => void abrirDiseno(servicios, null)} className={PRINCIPAL}>Hacer un guante</button>
        {/* Sin filtro de tipo: varios celulares no reconocen los .json y los dejarían apagados. */}
        <button type="button" onClick={() => elegirArchivo(traer)} className="mb-1 mt-1 h-12 w-full rounded-[20px] text-base font-medium text-white/90 active:bg-white/10">Traer mis diseños de otro equipo</button>
      </div>
    </main>
  );
}
