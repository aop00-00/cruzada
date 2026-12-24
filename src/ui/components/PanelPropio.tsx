import { useState } from 'react';
import { useStore } from 'zustand';
import type { Modelo3D, Vista3D } from '../../engine3d/tipos';
import { nombreDeColor } from '../../model/catalogo';
import { claveDeArte, nombreDeElemento, type ElementoGrafico } from '../../model/diseno';
import type { Artes } from '../../store/artes';
import { useDiseno } from '../../store/diseno';
import { useUI, type PestanaLogo } from '../../store/ui';
import { sentidoDeGiro } from '../logos';
import { accionesPropios } from '../propios';
import { useServicios } from '../servicios';
import { AjustesLogo } from './AjustesLogo';
import { ColorGrid } from './ColorGrid';
import { ContenidoPanel } from './ContenidoPanel';
import { EditorTexto } from './EditorTexto';
import { ElegirArchivo, IMAGENES } from './ElegirArchivo';
import { EncabezadoPanel } from './EncabezadoPanel';
import { Ficha } from './Ficha';
import { Pestanas } from './Pestanas';
import { SelectorAplicacion } from './SelectorAplicacion';

interface Props {
  modelo: Modelo3D;
  artes: Artes;
  /** Con el cambio en vivo ya encima. */
  elemento: ElementoGrafico;
  guante: Vista3D['guante'] | undefined;
}

/** Panel de un logo o texto propio: qué dice o qué imagen es, su aplicación, color, tamaño y giro. */
export function PanelPropio({ modelo, artes, elemento: e, guante }: Props) {
  const { catalogo, molde } = useServicios();
  const { cambiarLogo, cambiarElemento } = useDiseno.getState();
  const { seleccionarLogo, previsualizarLogo, confirmarLogo, setPestanaLogo } = useUI.getState();
  const pestana = useUI((s) => s.pestanaLogo), zona = useUI((s) => s.zonaSeleccionada);
  const clave = claveDeArte(e), arte = useStore(artes.estado, (s) => s.listos.get(clave)), falla = useStore(artes.estado, (s) => s.fallas.get(clave));
  const aplicacion = molde.modelo3d!.aplicaciones.find((a) => a.id === e.aplicacionId), grabado = aplicacion?.tecnica === 'grabado';
  const color = grabado ? 'Sin color' : e.colorId === null ? 'Colores originales' : nombreDeColor(catalogo, e.colorId);
  const pestanas: { id: PestanaLogo; nombre: string }[] = [
    { id: 'propio', nombre: e.tipo === 'texto' ? 'Texto' : 'Imagen' },
    { id: 'aplicacion', nombre: 'Aplicación' },
    { id: 'color', nombre: 'Color' },
    { id: 'tamano', nombre: 'Tamaño' },
  ];

  return (
    <>
      <EncabezadoPanel titulo={nombreDeElemento(e)} detalle={falla ?? [aplicacion?.nombre, color].filter(Boolean).join(' · ')}>
        <button onClick={() => seleccionarLogo(null, zona)} className="h-11 shrink-0 rounded-full bg-white px-4 text-sm font-semibold text-neutral-900">
          Listo
        </button>
      </EncabezadoPanel>
      <Pestanas opciones={pestanas} activa={pestana} onCambiar={setPestanaLogo} etiqueta="Qué cambiar del logo" />
      <ContenidoPanel>
        {pestana === 'propio' ? (
          <Contenido elemento={e} fondo={arte?.fondo ?? null} />
        ) : pestana === 'aplicacion' ? (
          <SelectorAplicacion aplicaciones={modelo.aplicaciones} actual={e.aplicacionId} onElegir={(aplicacionId) => cambiarLogo(e.id, { aplicacionId })} />
        ) : pestana === 'tamano' ? (
          <AjustesLogo
            pose={e}
            limites={molde.modelo3d!.propios!.escala}
            sentido={sentidoDeGiro(guante, e.eje)}
            alInicio={e.escala === 1 && e.giro === 0}
            textoInicio="Tamaño inicial"
            onVer={(cambios) => previsualizarLogo(e.id, cambios)}
            onGuardar={confirmarLogo}
            onInicio={() => cambiarLogo(e.id, { escala: 1, giro: 0 })}
          />
        ) : grabado ? (
          <p className="text-sm text-texto-2">El grabado se marca en la piel y no lleva color. Elige otra aplicación para darle color.</p>
        ) : (
          <ColorGrid
            catalogo={catalogo}
            materialId={aplicacion?.materialId}
            colorId={e.colorId}
            onElegir={(colorId, gesto) => cambiarElemento(e.id, { colorId }, gesto)}
            onOriginal={e.tipo === 'imagen' ? () => cambiarElemento(e.id, { colorId: null }) : undefined}
          />
        )}
      </ContenidoPanel>
    </>
  );
}

/** Cambiar la imagen o el texto, el fondo de la imagen, y quitar el logo. */
function Contenido({ elemento: e, fondo }: { elemento: ElementoGrafico; fondo: 'dejar' | 'orilla' | 'todo' | null }) {
  const { subir, escribir, cambiarFondo, eliminar } = accionesPropios(useServicios());
  const [escribiendo, setEscribiendo] = useState(false);
  return (
    <div className="sin-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 py-1">
      {e.tipo === 'texto' ? (
        <Ficha icono="lapiz" onClick={() => setEscribiendo(true)}>Cambiar texto</Ficha>
      ) : (
        <>
          <ElegirArchivo acepta={IMAGENES} onArchivo={(f) => void subir(f, e)}>
            {(abrir) => <Ficha icono="imagen" onClick={abrir}>Cambiar imagen</Ficha>}
          </ElegirArchivo>
          {fondo && (
            <>
              <Ficha icono="fondo" prendida={fondo !== 'dejar'} onClick={() => void cambiarFondo(e, fondo === 'dejar' ? 'orilla' : 'dejar')}>Quitar fondo</Ficha>
              <Ficha icono="huecos" prendida={fondo === 'todo'} apagada={fondo === 'dejar'} onClick={() => void cambiarFondo(e, fondo === 'todo' ? 'orilla' : 'todo')}>Quitar huecos</Ficha>
            </>
          )}
        </>
      )}
      <Ficha icono="basura" onClick={() => eliminar(e)}>Eliminar</Ficha>
      {escribiendo && e.tipo === 'texto' && <EditorTexto actual={e} onListo={(t) => escribir(t, e)} onCerrar={() => setEscribiendo(false)} />}
    </div>
  );
}
