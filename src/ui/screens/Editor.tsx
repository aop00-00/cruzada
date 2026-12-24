import { lazy, Suspense, useMemo, useState } from 'react';
import { nombreDeColor, type Catalogo } from '../../model/catalogo';
import { resolverEstilos, resolverEstilos3D } from '../../model/estilos';
import type { Molde } from '../../model/molde';
import { useDiseno, useHistorial } from '../../store/diseno';
import { useUI, type Pestana } from '../../store/ui';
import { ColorGrid } from '../components/ColorGrid';
import { IndicadorVistas } from '../components/IndicadorVistas';
import { SelectorAcabado } from '../components/SelectorAcabado';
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

const PESTANAS: { id: Pestana; nombre: string }[] = [
  { id: 'color', nombre: 'Color' },
  { id: 'acabado', nombre: 'Acabado' },
  { id: 'logos', nombre: 'Logos y texto' },
];

export function Editor({ molde, urlMolde, catalogo }: Props) {
  const diseno = useDiseno((s) => s.diseno)!;
  const cambiarZona = useDiseno((s) => s.cambiarZona);
  const { undo, redo } = useDiseno.temporal.getState();
  const puedeDeshacer = useHistorial((s) => s.pastStates.length > 0);
  const puedeRehacer = useHistorial((s) => s.futureStates.length > 0);
  const { vista3d, pulsoVista, setVista3d, zonaSeleccionada, seleccionarZona, pulsoSeleccion, pestana, setPestana } = useUI();
  const modelo = HAY_WEBGL ? molde.modelo3d : undefined;
  useState(() => modelo && precargarModelo(modelo, urlMolde));

  const estilos = useMemo(() => resolverEstilos(diseno, molde, catalogo), [diseno, molde, catalogo]);
  const estilos3d = useMemo(() => resolverEstilos3D(diseno, molde, catalogo), [diseno, molde, catalogo]);
  const zona = molde.zonas.find((z) => z.id === zonaSeleccionada) ?? null;
  const zonaDiseno = zona ? diseno.zonas[zona.id] : undefined;
  const soloColor = !!zona && zona.acabadosPermitidos.length < 2;
  const pestanaActiva = soloColor && pestana === 'acabado' ? 'color' : pestana;

  const tocar = (id: string | null) => {
    if (!id) return;
    seleccionarZona(id);
    navigator.vibrate?.(8);
  };

  return (
    <div className="flex h-full flex-col">
      {/* Barra superior */}
      <header className="pt-seguro flex items-center gap-2 bg-tinta px-3">
        <div className="flex min-h-12 flex-1 items-center gap-2 overflow-hidden">
          <span className="text-xs font-bold tracking-[0.2em] text-neutral-400">CRUZADA</span>
          <h1 className="truncate text-base font-semibold">{diseno.nombre}</h1>
        </div>
      </header>

      {/* Guante */}
      <main className="escenario relative flex min-h-0 flex-1 flex-col">
        <Suspense fallback={<div className="grid h-full place-items-center text-sm text-neutral-300">Cargando guante…</div>}>
          {modelo ? (
            <>
              <div className="min-h-0 flex-1">
                <Guante3D
                  modelo={modelo}
                  urlBase={urlMolde}
                  estilos={estilos3d}
                  vista={vista3d}
                  pulsoVista={pulsoVista}
                  zonaSeleccionada={zonaSeleccionada}
                  pulso={pulsoSeleccion}
                  onTocarZona={tocar}
                  etiqueta="Guante en 3D. Arrastra para girarlo, pellizca para acercarlo y toca una zona para elegirla."
                />
              </div>
              <IndicadorVistas vistas={modelo.vistas} actual={vista3d} onCambiar={setVista3d} />
            </>
          ) : (
            <Guante2D molde={molde} urlMolde={urlMolde} estilos={estilos} onTocar={tocar} />
          )}
        </Suspense>
      </main>

      {/* Panel inferior */}
      <section className="pb-seguro rounded-t-2xl bg-panel px-4 pt-3 shadow-[0_-8px_24px_rgba(0,0,0,0.35)]" aria-label="Edición de la zona">
        <div className="flex items-center gap-2">
          <div className="min-w-0 flex-1">
            {zona ? (
              <>
                <p className="truncate text-base font-semibold">
                  <span className="mr-1.5 font-mono text-neutral-400">{String(zona.numero).padStart(2, '0')}</span>
                  {zona.nombre}
                </p>
                <p className="truncate text-xs text-texto-2">
                  {zonaDiseno && nombreDeColor(catalogo, zonaDiseno.colorId)}
                  {zonaDiseno && !soloColor && ` · ${molde.acabados.find((a) => a.id === zonaDiseno.acabadoId)?.nombre ?? ''}`}
                  {soloColor && ' · Solo color'}
                </p>
              </>
            ) : (
              <p className="text-sm text-texto-2">Toca una zona del guante</p>
            )}
          </div>
          <button aria-label="Deshacer" disabled={!puedeDeshacer} onClick={() => undo()} className="grid h-11 w-11 place-items-center rounded-full bg-panel-2 text-xl disabled:opacity-30">
            ↶
          </button>
          <button aria-label="Rehacer" disabled={!puedeRehacer} onClick={() => redo()} className="grid h-11 w-11 place-items-center rounded-full bg-panel-2 text-xl disabled:opacity-30">
            ↷
          </button>
        </div>

        <div className="mt-3 flex gap-1 rounded-xl bg-panel-2 p-1" role="tablist">
          {PESTANAS.filter((p) => !(soloColor && p.id === 'acabado')).map((p) => (
            <button
              key={p.id}
              role="tab"
              aria-selected={pestanaActiva === p.id}
              onClick={() => setPestana(p.id)}
              className={`min-h-10 flex-1 rounded-lg text-sm font-medium ${pestanaActiva === p.id ? 'bg-white text-neutral-900' : 'text-neutral-300'}`}
            >
              {p.nombre}
            </button>
          ))}
        </div>

        <div className="min-h-[4.5rem] py-3">
          {zona && zonaDiseno ? (
            pestanaActiva === 'color' ? (
              <ColorGrid catalogo={catalogo} materialId={zonaDiseno.materialId} colorId={zonaDiseno.colorId} onElegir={(colorId) => cambiarZona(zona.id, { colorId })} />
            ) : pestanaActiva === 'acabado' ? (
              <SelectorAcabado acabados={molde.acabados} permitidos={zona.acabadosPermitidos} actual={zonaDiseno.acabadoId} onElegir={(acabadoId) => cambiarZona(zona.id, { acabadoId })} />
            ) : (
              <p className="text-sm text-texto-2">Logos y texto llegan en la siguiente etapa.</p>
            )
          ) : null}
        </div>
      </section>
    </div>
  );
}
