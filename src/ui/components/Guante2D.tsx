import type { EstilosZonas } from '../../engine';
import type { Molde } from '../../model/molde';
import type { Palabras } from '../../model/producto';
import { useUI } from '../../store/ui';
import { useRenderizador } from '../useRenderizadores';
import { GuanteCanvas } from './GuanteCanvas';
import { NoSePudo } from './NoSePudo';

/** Respaldo para equipos sin WebGL: el motor de capas 2D. */
export default function Guante2D({ nombre, molde, urlMolde, estilos, onTocar }: { nombre: Palabras; molde: Molde; urlMolde: string; estilos: EstilosZonas; onTocar(z: string | null): void }) {
  const { vista, setVista, zonaSeleccionada, pulsoSeleccion } = useUI();
  const { renderizador, error } = useRenderizador(molde, urlMolde, vista);
  const i = molde.vistas.findIndex((v) => v.id === vista);
  if (error) return <NoSePudo titulo={`No se pudo mostrar ${nombre.el}`} error={new Error(error)} />;
  return (
    <GuanteCanvas
      cargando={`Cargando ${nombre.nombre}…`}
      renderizador={renderizador}
      estilos={estilos}
      zonaSeleccionada={zonaSeleccionada}
      pulso={pulsoSeleccion}
      onTocarZona={onTocar}
      onDeslizar={(d) => { const s = molde.vistas[i + d]; if (s) setVista(s.id); }}
      etiqueta={`${nombre.Nombre}, vista ${molde.vistas[i]?.nombre ?? ''}. Toca una zona para elegirla.`}
    />
  );
}
