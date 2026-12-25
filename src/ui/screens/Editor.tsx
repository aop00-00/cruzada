import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { useStore } from 'zustand';
import { createStore } from 'zustand/vanilla';
import type { PoseLogo } from '../../engine3d/tipos';
import type { ElementoTexto } from '../../model/diseno';
import { resolverEstilos, resolverEstilos3D, resolverLogos3D } from '../../model/estilos';
import type { Artes } from '../../store/artes';
import { useDiseno } from '../../store/diseno';
import { conLogoEnVivo, useUI } from '../../store/ui';
import { BarraEditor } from '../components/BarraEditor';
import { EditorTexto } from '../components/EditorTexto';
import { IndicadorVistas } from '../components/IndicadorVistas';
import { ListaLogos } from '../components/ListaLogos';
import { PanelLogo } from '../components/PanelLogo';
import { PanelPropio } from '../components/PanelPropio';
import { PanelZona } from '../components/PanelZona';
import { zonaDeLogo } from '../logos';
import { precargarModelo } from '../precargar';
import { accionesPropios } from '../propios';
import { HAY_WEBGL, useServicios } from '../servicios';

// El motor 3D (three.js) se descarga aparte para que la app abra rápido.
const traer3D = () => import('../components/Guante3D');
const Guante3D = lazy(traer3D);
const Guante2D = lazy(() => import('../components/Guante2D'));
if (HAY_WEBGL) traer3D().catch(() => undefined); // si falla, lazy lo reintenta y muestra el error

const SIN_ARTES: Artes['estado'] = createStore(() => ({ listos: new Map(), fallas: new Map() }));

const vibrar = (ms: number) => navigator.vibrate?.(ms);

export function Editor() {
  const servicios = useServicios(), { molde, urlMolde, catalogo, modelo, artes, visor } = servicios;
  const guardado = useDiseno((s) => s.diseno)!;
  const cambiarLogo = useDiseno((s) => s.cambiarLogo);
  const ui = useUI();
  const listos = useStore(artes?.estado ?? SIN_ARTES, (s) => s.listos);
  useState(() => modelo && precargarModelo(modelo, urlMolde));
  useEffect(() => void artes?.mostrar(guardado.elementos), [artes, guardado.elementos]);

  // Lo que se ve incluye el cambio que un control está haciendo en este momento.
  const diseno = useMemo(() => conLogoEnVivo(guardado, ui.logoEnVivo), [guardado, ui.logoEnVivo]);
  const estilos = useMemo(() => resolverEstilos(guardado, molde, catalogo), [guardado, molde, catalogo]);
  const estilos3d = useMemo(() => resolverEstilos3D(guardado, molde, catalogo), [guardado, molde, catalogo]);
  const logos = useMemo(() => resolverLogos3D(diseno, molde, catalogo, listos), [diseno, molde, catalogo, listos]);

  // El logo elegido pudo desaparecer al deshacer.
  const elemento = artes && diseno.elementos.find((e) => e.id === ui.logoSeleccionado);
  const logoId = elemento ? elemento.id : modelo && ui.logoSeleccionado && ui.logoSeleccionado in modelo.logos ? ui.logoSeleccionado : null;
  const guante = modelo?.vistas.find((v) => v.id === ui.vista3d)?.guante;
  const texto = diseno.elementos.find((e) => e.id === ui.escribiendo?.id && e.tipo === 'texto') as ElementoTexto | undefined;

  // Al cambiar de panel o de pantalla, o al cerrar el texto, desaparece el botón que se tocó: con teclado o lector de pantalla se sigue desde el panel.
  const panel = useRef<HTMLElement>(null);
  const donde = `${ui.pantalla} ${logoId} ${!!ui.escribiendo}`, dondeAntes = useRef(donde);
  useEffect(() => {
    if (dondeAntes.current !== donde && document.activeElement === document.body) panel.current?.focus({ preventScroll: true });
    dondeAntes.current = donde;
  }, [donde]);

  const elegirLogo = (id: string) => ui.seleccionarLogo(id, modelo && id in modelo.logos ? zonaDeLogo(modelo, id) : ui.zonaSeleccionada);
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
    const antes = logos[id]?.pose.centro;
    if (antes?.some((v, i) => v !== pose.centro[i])) ui.marcarArrastre();
    cambiarLogo(id, pose);
  };

  return (
    <div className="editor flex h-full flex-col">
      <BarraEditor diseno={guardado} />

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
                  logoSeleccionado={logoId && logoId in logos ? logoId : null}
                  pulsoEnfocar={ui.pulsoEnfocar}
                  pista={!ui.yaArrastro}
                  onTocar={tocar}
                  onLevantarLogo={(id) => { elegirLogo(id); vibrar(15); }}
                  onMoverLogo={moverLogo}
                  onTraerLogo={cambiarLogo}
                  onVista={ui.marcarVista3d}
                  onVisor={(actual) => visor.setState({ actual })}
                  etiqueta="Guante en 3D. Arrastra para girarlo, pellizca para acercarlo y toca una zona o un logo para elegirlo. El logo elegido se arrastra a su nuevo lugar. Con teclado, las flechas mueven el logo elegido o giran el guante."
                />
              </div>
              {ui.preparando && (
                <p className="aparece pointer-events-none absolute left-1/2 top-3 -translate-x-1/2 whitespace-nowrap rounded-full bg-black/70 px-4 py-2 text-[13px] font-medium text-white" role="status">Preparando logo…</p>
              )}
              <IndicadorVistas vistas={modelo.vistas} actual={ui.vista3d} onCambiar={ui.setVista3d} />
            </>
          ) : (
            <Guante2D molde={molde} urlMolde={urlMolde} estilos={estilos} onTocar={(zona) => tocar({ zona })} />
          )}
        </Suspense>
      </main>

      {/* Panel inferior */}
      <section ref={panel} tabIndex={-1} className="pb-seguro min-h-0 overflow-y-auto rounded-t-2xl outline-none bg-panel px-4 pt-3 shadow-[0_-8px_24px_rgba(0,0,0,0.35)]" aria-label={logoId ? 'Edición del logo' : 'Edición de la zona'}>
        {modelo && artes && elemento ? (
          <PanelPropio key={elemento.id} modelo={modelo} artes={artes} elemento={elemento} guante={guante} />
        ) : modelo && logoId ? (
          <PanelLogo key={logoId} molde={molde} modelo={modelo} catalogo={catalogo} diseno={diseno} logoId={logoId} estilo={logos[logoId]!} guante={guante} />
        ) : (
          <PanelZona
            molde={molde}
            catalogo={catalogo}
            diseno={diseno}
            logos={modelo ? <ListaLogos modelo={modelo} elementos={diseno.elementos} estilos={logos} onElegir={(id) => { elegirLogo(id); ui.enfocarLogo(); }} /> : null}
          />
        )}
      </section>

      {/* Aquí y no en el panel: el panel cambia cuando termina de prepararse una imagen, y se perdería lo escrito. */}
      {ui.escribiendo && <EditorTexto actual={texto} onListo={(t) => accionesPropios(servicios).escribir(t, texto)} onCerrar={() => ui.setEscribiendo(null)} />}
    </div>
  );
}
