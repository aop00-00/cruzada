import { useMemo, useState } from 'react';
import { nombreDeColor, type Catalogo } from '../../model/catalogo';
import { resolverEstilos } from '../../model/estilos';
import type { Molde, VistaId } from '../../model/molde';
import { useDiseno, useHistorial } from '../../store/diseno';
import { useUI, type Pestana } from '../../store/ui';
import { ColorGrid } from '../components/ColorGrid';
import { GuanteCanvas } from '../components/GuanteCanvas';
import { IndicadorVistas } from '../components/IndicadorVistas';
import { SelectorAcabado } from '../components/SelectorAcabado';
import { useRenderizador } from '../useRenderizadores';

interface Props {
  molde: Molde;
  urlMolde: string;
  catalogo: Catalogo;
}

const DEPURAR = typeof location !== 'undefined' && new URLSearchParams(location.search).has('debug');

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
  const { vista, setVista, zonaSeleccionada, seleccionarZona, pulsoSeleccion, pestana, setPestana } = useUI();
  const { renderizador, error } = useRenderizador(molde, urlMolde, vista);
  const [ms, setMs] = useState(0);

  const estilos = useMemo(() => resolverEstilos(diseno, molde, catalogo), [diseno, molde, catalogo]);
  const zona = molde.zonas.find((z) => z.id === zonaSeleccionada) ?? null;
  const zonaDiseno = zona ? diseno.zonas[zona.id] : undefined;
  const vistas = molde.vistas;
  const indiceVista = vistas.findIndex((v) => v.id === vista);

  const cambiarVista = (v: VistaId) => setVista(v);
  const deslizar = (dir: 1 | -1) => {
    const sig = vistas[indiceVista + dir];
    if (sig) cambiarVista(sig.id);
  };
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
        {molde.provisional && (
          <span className="rounded-full border border-amber-400/40 px-2 py-0.5 text-[11px] text-amber-300" title={molde.notaProvisional}>
            Molde provisional
          </span>
        )}
      </header>

      {/* Guante */}
      <main className="escenario relative flex min-h-0 flex-1 flex-col">
        <div className="min-h-0 flex-1">
          {error ? (
            <div className="grid h-full place-items-center p-6 text-center text-sm text-red-700">{error}</div>
          ) : (
            <GuanteCanvas
              renderizador={renderizador}
              estilos={estilos}
              zonaSeleccionada={zonaSeleccionada}
              pulso={pulsoSeleccion}
              onTocarZona={tocar}
              onDeslizar={deslizar}
              onTiempo={setMs}
              etiqueta={`Guante, vista ${vistas[indiceVista]?.nombre ?? ''}. Toca una zona para elegirla.`}
            />
          )}
        </div>
        <IndicadorVistas vistas={vistas} actual={vista} onCambiar={cambiarVista} />
        {DEPURAR && renderizador && (
          <div className="absolute left-2 top-2 rounded bg-black/70 px-2 py-1 font-mono text-[11px] text-white">
            componer+dibujar {ms.toFixed(1)} ms · motor {renderizador.ultimoTiempoMs.toFixed(1)} ms · {renderizador.ancho}×{renderizador.alto}
          </div>
        )}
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
                  {zonaDiseno && ` · ${molde.acabados.find((a) => a.id === zonaDiseno.acabadoId)?.nombre ?? ''}`}
                  {!zona.vistas.includes(vista) && ' · no se ve en esta vista'}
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
          {PESTANAS.map((p) => (
            <button
              key={p.id}
              role="tab"
              aria-selected={pestana === p.id}
              onClick={() => setPestana(p.id)}
              className={`min-h-10 flex-1 rounded-lg text-sm font-medium ${pestana === p.id ? 'bg-white text-neutral-900' : 'text-neutral-300'}`}
            >
              {p.nombre}
            </button>
          ))}
        </div>

        <div className="min-h-[4.5rem] py-3">
          {zona && zonaDiseno ? (
            pestana === 'color' ? (
              <ColorGrid catalogo={catalogo} materialId={zonaDiseno.materialId} colorId={zonaDiseno.colorId} onElegir={(colorId) => cambiarZona(zona.id, { colorId })} />
            ) : pestana === 'acabado' ? (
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
