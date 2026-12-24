import type { EstiloLogo3D, Modelo3D, Vista3D } from '../../engine3d/tipos';
import { nombreDeColor, type Catalogo } from '../../model/catalogo';
import { logoOriginal, type Diseno, type LogoDiseno } from '../../model/diseno';
import type { Molde } from '../../model/molde';
import { mismaPose, useDiseno } from '../../store/diseno';
import { useUI, type PestanaLogo } from '../../store/ui';
import { nombreCorto, sentidoDeGiro, zonaDeLogo } from '../logos';
import { AjustesLogo } from './AjustesLogo';
import { ColorGrid } from './ColorGrid';
import { ContenidoPanel } from './ContenidoPanel';
import { EncabezadoPanel } from './EncabezadoPanel';
import { Pestanas } from './Pestanas';
import { SelectorAplicacion } from './SelectorAplicacion';

const PESTANAS: { id: PestanaLogo; nombre: string }[] = [
  { id: 'aplicacion', nombre: 'Aplicación' },
  { id: 'color', nombre: 'Color' },
  { id: 'tamano', nombre: 'Tamaño' },
];

interface Props {
  molde: Molde;
  modelo: Modelo3D;
  catalogo: Catalogo;
  /** Con el cambio en vivo ya encima. */
  diseno: Diseno;
  logoId: string;
  estilo: EstiloLogo3D;
  guante: Vista3D['guante'] | undefined;
}

/** Panel de un logo de la marca: con qué aplicación va, de qué color, de qué tamaño y cómo está girado. */
export function PanelLogo({ molde, modelo, catalogo, diseno, logoId, estilo, guante }: Props) {
  const { cambiarLogo, cambiarZona, restablecerLogo } = useDiseno.getState();
  const { seleccionarLogo, previsualizarLogo, confirmarLogo, setPestanaLogo, enfocarLogo } = useUI.getState();
  const pestana = useUI((s) => s.pestanaLogo);
  const logo = modelo.logos[logoId]!;
  const original = logoOriginal(molde, logoId)!;
  const zonaId = zonaDeLogo(modelo, logoId);
  const zona = molde.zonas.find((z) => z.id === zonaId);
  const zd = zonaId ? diseno.zonas[zonaId] : undefined;
  const grabado = estilo.aplicacion.tecnica === 'grabado';
  const activa = pestana === 'propio' || (pestana === 'color' && !zd) ? 'aplicacion' : pestana;
  const puesto: LogoDiseno = { ...estilo.pose, aplicacionId: estilo.aplicacion.id };
  // El color se dice sólo si es el de todo el logo: del caballero nada más cambia el interior de la cruz.
  const color = grabado ? 'Sin color' : zd && logo.capas.every((c) => c.zona) && nombreDeColor(catalogo, zd.colorId);
  const detalle = [estilo.aplicacion.nombre, color].filter(Boolean).join(' · ');

  return (
    <>
      <EncabezadoPanel titulo={nombreCorto(logo.nombre)} detalle={detalle}>
        <button onClick={() => seleccionarLogo(null, zonaId)} className="h-11 shrink-0 rounded-full bg-white px-4 text-sm font-semibold text-neutral-900">
          Listo
        </button>
      </EncabezadoPanel>
      <Pestanas opciones={PESTANAS.filter((p) => zd || p.id !== 'color')} activa={activa} onCambiar={setPestanaLogo} etiqueta="Qué cambiar del logo" />
      <ContenidoPanel>
        {activa === 'aplicacion' ? (
          <SelectorAplicacion aplicaciones={modelo.aplicaciones} actual={estilo.aplicacion.id} onElegir={(aplicacionId) => cambiarLogo(logoId, { aplicacionId })} />
        ) : activa === 'tamano' ? (
          <AjustesLogo
            pose={estilo.pose}
            limites={logo.escala}
            sentido={sentidoDeGiro(guante, estilo.pose.eje)}
            alInicio={mismaPose(puesto, original)}
            textoInicio="Volver a su lugar"
            onVer={(cambios) => previsualizarLogo(logoId, cambios)}
            onGuardar={confirmarLogo}
            onInicio={() => {
              restablecerLogo(logoId, original);
              enfocarLogo(); // su lugar puede estar del otro lado del guante
            }}
          />
        ) : grabado ? (
          <p className="text-sm text-texto-2">El grabado se marca en la piel y no lleva color. Elige otra aplicación para darle color.</p>
        ) : zona && zd ? (
          <>
            {/* Sólo una parte del logo toma el color: se dice cuál. */}
            {logo.capas.some((c) => !c.zona) && <p className="mb-1 truncate text-xs text-texto-2">{zona.nombre}</p>}
            <ColorGrid catalogo={catalogo} materialId={zd.materialId} colorId={zd.colorId} onElegir={(colorId, gesto) => cambiarZona(zona.id, { colorId }, gesto)} />
          </>
        ) : null}
      </ContenidoPanel>
    </>
  );
}
