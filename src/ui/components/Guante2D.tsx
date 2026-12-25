import type { EstilosZonas } from '../../engine';
import type { Molde } from '../../model/molde';
import { useUI } from '../../store/ui';
import { useRenderizador } from '../useRenderizadores';
import { GuanteCanvas } from './GuanteCanvas';
import { IndicadorVistas } from './IndicadorVistas';

/** Respaldo para equipos sin WebGL: el motor de capas 2D. */
export default function Guante2D({ molde, urlMolde, estilos, onTocar }: { molde: Molde; urlMolde: string; estilos: EstilosZonas; onTocar(z: string | null): void }) {
  const { vista, setVista, zonaSeleccionada, pulsoSeleccion } = useUI();
  const { renderizador, error } = useRenderizador(molde, urlMolde, vista);
  const i = molde.vistas.findIndex((v) => v.id === vista);
  return (
    <>
      <div className="min-h-0 flex-1">
        {error ? (
          <div className="grid h-full place-items-center p-6 text-center text-sm text-neutral-200">{error}</div>
        ) : (
          <GuanteCanvas
            renderizador={renderizador}
            estilos={estilos}
            zonaSeleccionada={zonaSeleccionada}
            pulso={pulsoSeleccion}
            onTocarZona={onTocar}
            onDeslizar={(d) => { const s = molde.vistas[i + d]; if (s) setVista(s.id); }}
            etiqueta={`Guante, vista ${molde.vistas[i]?.nombre ?? ''}. Toca una zona para elegirla.`}
          />
        )}
      </div>
      <IndicadorVistas vistas={molde.vistas} actual={vista} onCambiar={(v) => setVista(v as typeof vista)} />
    </>
  );
}
