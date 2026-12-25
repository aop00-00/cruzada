import type { ReactNode } from 'react';
import { nombreDeColor, type Catalogo } from '../../model/catalogo';
import type { Diseno } from '../../model/diseno';
import type { Molde } from '../../model/molde';
import { useDiseno } from '../../store/diseno';
import { useUI, type Pestana } from '../../store/ui';
import { ColorGrid } from './ColorGrid';
import { ContenidoPanel } from './ContenidoPanel';
import { EncabezadoPanel } from './EncabezadoPanel';
import { Pestanas } from './Pestanas';
import { SelectorAcabado } from './SelectorAcabado';

const PESTANAS: { id: Pestana; nombre: string }[] = [
  { id: 'color', nombre: 'Color' },
  { id: 'acabado', nombre: 'Acabado' },
  { id: 'logos', nombre: 'Logos' },
];

interface Props {
  molde: Molde;
  catalogo: Catalogo;
  diseno: Diseno;
  /** Lista de logos; null si el equipo no tiene vista 3D. */
  logos: ReactNode;
}

/** Panel cuando no hay logo elegido: color y acabado de la zona, y la lista de logos. */
export function PanelZona({ molde, catalogo, diseno, logos }: Props) {
  const cambiarZona = useDiseno((s) => s.cambiarZona);
  const zonaSeleccionada = useUI((s) => s.zonaSeleccionada);
  const pestana = useUI((s) => s.pestana);
  const setPestana = useUI((s) => s.setPestana);
  const zona = molde.zonas.find((z) => z.id === zonaSeleccionada) ?? null;
  const zd = zona ? diseno.zonas[zona.id] : undefined;
  const soloColor = !!zona && zona.acabadosPermitidos.length < 2;
  const activa = soloColor && pestana === 'acabado' ? 'color' : pestana;

  return (
    <>
      {activa === 'logos' ? (
        <EncabezadoPanel titulo="Logos" detalle={logos && 'Elige un logo o tócalo en el guante'} />
      ) : zona && zd ? (
        <EncabezadoPanel
          titulo={<><span className="mr-1.5 font-mono text-neutral-400">{String(zona.numero).padStart(2, '0')}</span>{zona.nombre}</>}
          detalle={`${nombreDeColor(catalogo, zd.colorId)} · ${soloColor ? 'Solo color' : (molde.acabados.find((a) => a.id === zd.acabadoId)?.nombre ?? '')}`}
        />
      ) : (
        <EncabezadoPanel titulo="Toca una zona del guante" detalle="Ahí cambias su color y acabado" />
      )}
      <Pestanas opciones={PESTANAS.filter((p) => !(soloColor && p.id === 'acabado'))} activa={activa} onCambiar={setPestana} etiqueta="Qué cambiar" />
      <ContenidoPanel>
        {activa === 'logos' ? (
          (logos ?? <p className="text-sm text-texto-2">Para mover los logos y ver o agregar los tuyos hace falta un equipo con vista 3D.</p>)
        ) : zona && zd && activa === 'color' ? (
          <ColorGrid catalogo={catalogo} materialId={zd.materialId} colorId={zd.colorId} onElegir={(colorId, gesto) => cambiarZona(zona.id, { colorId }, gesto)} />
        ) : zona && zd ? (
          <SelectorAcabado acabados={molde.acabados} permitidos={zona.acabadosPermitidos} actual={zd.acabadoId} onElegir={(acabadoId) => cambiarZona(zona.id, { acabadoId })} />
        ) : null}
      </ContenidoPanel>
    </>
  );
}
