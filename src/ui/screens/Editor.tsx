import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import type { PoseLogo } from '../../engine3d/tipos';
import type { Catalogo } from '../../model/catalogo';
import { resolverEstilos, resolverEstilos3D, resolverLogos3D } from '../../model/estilos';
import type { Molde } from '../../model/molde';
import { useDiseno } from '../../store/diseno';
import { conLogoEnVivo, useUI } from '../../store/ui';
import { IndicadorVistas } from '../components/IndicadorVistas';
import { Logotipo } from '../components/Logotipo';
import { ListaLogos } from '../components/ListaLogos';
import { PanelLogo } from '../components/PanelLogo';
import { PanelZona } from '../components/PanelZona';
import { zonaDeLogo } from '../logos';
import { precargarModelo } from '../precargar';

// El motor 3D (three.js) se descarga aparte para que la app abra rápido.
const traer3D = () => import('../components/Guante3D');
const Guante3D = lazy(traer3D);
const Guante2D = lazy(() => import('../components/Guante2D'));

interface Props {
  molde: Molde;
  urlMolde: string;
  catalogo: Catalogo;
}

const HAY_WEBGL = (() => {
  try {
    return !!document.createElement('canvas').getContext('webgl2');
  } catch {
    return false;
  }
})();
if (HAY_WEBGL) traer3D().catch(() => undefined); // si falla, lazy lo reintenta y muestra el error

const vibrar = (ms: number) => navigator.vibrate?.(ms);

export function Editor({ molde, urlMolde, catalogo }: Props) {
  const guardado = useDiseno((s) => s.diseno)!;
  const cambiarLogo = useDiseno((s) => s.cambiarLogo);
  const ui = useUI();
  const modelo = HAY_WEBGL ? molde.modelo3d : undefined;
  useState(() => modelo && precargarModelo(modelo, urlMolde));

  // Lo que se ve incluye el cambio que un control está haciendo en este momento.
  const diseno = useMemo(() => conLogoEnVivo(guardado, ui.logoEnVivo), [guardado, ui.logoEnVivo]);
  const estilos = useMemo(() => resolverEstilos(guardado, molde, catalogo), [guardado, molde, catalogo]);
  const estilos3d = useMemo(() => resolverEstilos3D(guardado, molde, catalogo), [guardado, molde, catalogo]);
  const logos = useMemo(() => resolverLogos3D(diseno, molde, catalogo), [diseno, molde, catalogo]);
  const logoId = modelo && ui.logoSeleccionado && ui.logoSeleccionado in modelo.logos ? ui.logoSeleccionado : null;

  // Al cambiar de panel desaparece el botón que se tocó: con teclado o lector de pantalla se sigue desde el panel nuevo.
  const panel = useRef<HTMLElement>(null);
  const logoAntes = useRef(logoId);
  useEffect(() => {
    if (logoAntes.current !== logoId && document.activeElement === document.body) panel.current?.focus({ preventScroll: true });
    logoAntes.current = logoId;
  }, [logoId]);

  const elegirLogo = (id: string) => ui.seleccionarLogo(id, modelo ? zonaDeLogo(modelo, id) : null);
  const tocar = ({ zona, logo }: { zona: string | null; logo?: string | null }) => {
    if (logo) elegirLogo(logo);
    else if (zona) {
      ui.seleccionarZona(zona);
      if (ui.pestana === 'logos') ui.setPestana('color'); // tocó una zona: es lo que quiere cambiar
    } else {
      if (logoId) ui.seleccionarLogo(null, ui.zonaSeleccionada);
      return;
    }
    vibrar(8);
  };
  const moverLogo = (id: string, pose: PoseLogo) => {
    const antes = guardado.logos[id]?.centro;
    if (antes?.some((v, i) => v !== pose.centro[i])) ui.marcarArrastre();
    cambiarLogo(id, pose);
  };

  return (
    <div className="editor flex h-full flex-col">
      {/* Barra superior */}
      <header className="pt-seguro bg-tinta px-[13px]">
        {/* El margen de 13 px es el área de seguridad del manual para 120 px de ancho. */}
        <div className="flex items-center justify-between gap-4 py-[13px]">
          <Logotipo />
          <h1 className="titulo min-w-0 truncate text-lg">{guardado.nombre}</h1>
        </div>
      </header>

      {/* Guante */}
      <main className="escenario relative flex min-h-[38%] flex-1 flex-col">
        <Suspense fallback={<div className="grid h-full place-items-center text-sm text-neutral-300">Cargando guante…</div>}>
          {modelo ? (
            <>
              <div className="min-h-0 flex-1">
                <Guante3D
                  modelo={modelo}
                  urlBase={urlMolde}
                  estilos={estilos3d}
                  logos={logos}
                  vista={ui.vista3d}
                  pulsoVista={ui.pulsoVista}
                  zonaSeleccionada={ui.zonaSeleccionada}
                  pulso={ui.pulsoSeleccion}
                  logoSeleccionado={logoId}
                  pulsoEnfocar={ui.pulsoEnfocar}
                  pista={!ui.yaArrastro}
                  onTocar={tocar}
                  onLevantarLogo={(id) => { elegirLogo(id); vibrar(15); }}
                  onMoverLogo={moverLogo}
                  onTraerLogo={cambiarLogo}
                  onVista={ui.marcarVista3d}
                  etiqueta="Guante en 3D. Arrastra para girarlo, pellizca para acercarlo y toca una zona o un logo para elegirlo. El logo elegido se arrastra a su nuevo lugar. Con teclado, las flechas mueven el logo elegido o giran el guante."
                />
              </div>
              <IndicadorVistas vistas={modelo.vistas} actual={ui.vista3d} onCambiar={ui.setVista3d} />
            </>
          ) : (
            <Guante2D molde={molde} urlMolde={urlMolde} estilos={estilos} onTocar={(zona) => tocar({ zona })} />
          )}
        </Suspense>
      </main>

      {/* Panel inferior */}
      <section ref={panel} tabIndex={-1} className="pb-seguro min-h-0 overflow-y-auto rounded-t-2xl outline-none bg-panel px-4 pt-3 shadow-[0_-8px_24px_rgba(0,0,0,0.35)]" aria-label={logoId ? 'Edición del logo' : 'Edición de la zona'}>
        {modelo && logoId ? (
          <PanelLogo
            key={logoId}
            molde={molde}
            modelo={modelo}
            catalogo={catalogo}
            diseno={diseno}
            logoId={logoId}
            estilo={logos[logoId]!}
            guante={modelo.vistas.find((v) => v.id === ui.vista3d)?.guante}
          />
        ) : (
          <PanelZona
            molde={molde}
            catalogo={catalogo}
            diseno={diseno}
            logos={modelo ? <ListaLogos modelo={modelo} urlBase={urlMolde} estilos={logos} onElegir={(id) => { elegirLogo(id); ui.enfocarLogo(); }} /> : null}
          />
        )}
      </section>
    </div>
  );
}
