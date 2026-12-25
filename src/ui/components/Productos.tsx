import { useState } from 'react';
import { abrirDiseno, porQueNoSeVe } from '../guante';
import { useServicios } from '../servicios';
import { Hoja } from './Hoja';

/** Lo que se puede diseñar, con su foto en blanco. Tocar uno empieza un diseño. */
export function Productos({ alElegir, guia }: { alElegir?(): void; guia?: string }) {
  const servicios = useServicios(), { productos } = servicios, negados = productos.filter((p) => p.negado);
  return (
    <>
      <div data-guia={guia} className="productos">
        {productos.map(({ molde, foto, t, negado }) => (
          <button key={molde.id} type="button" data-producto={molde.id} disabled={negado} aria-label={`Hacer ${t.un}`} onClick={() => { alElegir?.(); void abrirDiseno(servicios, { de: molde.id }); }} className="producto">
            {foto && <img src={foto} alt="" decoding="async" fetchPriority="low" draggable={false} />}
            <span>{t.Nombre}</span>
          </button>
        ))}
      </div>
      {negados.length > 0 && <p className="no-se-ve px-2 pt-2.5 text-sm leading-snug text-white/80">{porQueNoSeVe(negados)}</p>}
    </>
  );
}

/** «Nuevo diseño»: primero se dice de qué. Con un solo producto no hay nada que preguntar. */
export function useNuevo() {
  const servicios = useServicios(), [elige, setElige] = useState(false), { productos } = servicios;
  return {
    empezar: () => (productos.length > 1 ? setElige(true) : void abrirDiseno(servicios, { de: productos[0]!.molde.id })),
    hoja: elige && <Hoja titulo="¿Qué vas a diseñar?" onCerrar={() => setElige(false)}><div className="pb-1"><Productos alElegir={() => setElige(false)} /></div></Hoja>,
  };
}
