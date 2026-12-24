import { useState, type ReactNode } from 'react';
import { useStore } from 'zustand';
import type { EstilosLogos3D, Modelo3D } from '../../engine3d/tipos';
import { claveDeArte, nombreDeElemento, type ElementoGrafico } from '../../model/diseno';
import type { Artes } from '../../store/artes';
import { nombreCorto } from '../logos';
import { accionesPropios } from '../propios';
import { useServicios } from '../servicios';
import { EditorTexto } from './EditorTexto';
import { ElegirArchivo, IMAGENES } from './ElegirArchivo';
import { Icono, type NombreIcono } from './Icono';
import { MiniaturaLogo } from './MiniaturaLogo';

interface Props {
  modelo: Modelo3D;
  elementos: ElementoGrafico[];
  estilos: EstilosLogos3D;
  onElegir(id: string): void;
}

/** Los logos del guante, para encontrarlos sin buscarlos en el modelo, y cómo agregar los propios. */
export function ListaLogos({ modelo, elementos, estilos, onElegir }: Props) {
  const servicios = useServicios(), { artes, urlMolde } = servicios;
  const [escribiendo, setEscribiendo] = useState(false);
  const { subir, escribir } = accionesPropios(servicios);
  return (
    <>
      <ul className="sin-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 py-1" aria-label="Logos del guante">
        {artes && (
          <>
            <Lugar>
              <ElegirArchivo acepta={IMAGENES} onArchivo={(f) => void subir(f)}>
                {(abrir) => <Azulejo nombre="Subir logo" onClick={abrir}><Agregar icono="subir" /></Azulejo>}
              </ElegirArchivo>
            </Lugar>
            <Lugar>
              <Azulejo nombre="Escribir" onClick={() => setEscribiendo(true)}><Agregar icono="texto" /></Azulejo>
            </Lugar>
            {/* Primero el último que se agregó: es el que se está acomodando. */}
            {[...elementos].reverse().map((e) => (
              <Lugar key={e.id}>
                <Azulejo nombre={nombreDeElemento(e)} onClick={() => onElegir(e.id)}><Propio artes={artes} elemento={e} color={estilos[e.id]?.colores[0] ?? null} /></Azulejo>
              </Lugar>
            ))}
          </>
        )}
        {Object.entries(modelo.logos).map(([id, logo]) => (
          <Lugar key={id}>
            <Azulejo nombre={nombreCorto(logo.nombre)} onClick={() => onElegir(id)}>
              <MiniaturaLogo medida={logo.medida} capas={logo.capas.map((c, i) => ({ imagen: `${urlMolde}/${c.textura}`, color: estilos[id]?.colores[i] ?? null }))} />
            </Azulejo>
          </Lugar>
        ))}
      </ul>
      {escribiendo && <EditorTexto onListo={(t) => escribir(t)} onCerrar={() => setEscribiendo(false)} />}
    </>
  );
}

const Lugar = ({ children }: { children: ReactNode }) => <li className="min-w-[4.75rem] max-w-24 shrink-0 basis-[calc((100%-1.5rem)/4)]">{children}</li>;

function Azulejo({ nombre, onClick, children }: { nombre: string; onClick(): void; children: ReactNode }) {
  return (
    <button onClick={onClick} className="flex w-full flex-col items-center gap-1 rounded-xl">
      {children}
      <span className="w-full truncate text-center text-[11px] leading-4 tracking-tight min-[380px]:text-xs text-neutral-200">{nombre}</span>
    </button>
  );
}

const Agregar = ({ icono }: { icono: NombreIcono }) => (
  <span className="grid h-14 w-full place-items-center rounded-xl border border-dashed border-neutral-500 bg-panel-2"><Icono nombre={icono} className="h-6 w-6" /></span>
);

/** Miniatura de un logo propio. Si falta su imagen, lo dice. */
function Propio({ artes, elemento, color }: { artes: Artes; elemento: ElementoGrafico; color: string | null }) {
  const clave = claveDeArte(elemento);
  const arte = useStore(artes.estado, (s) => s.listos.get(clave)), falla = useStore(artes.estado, (s) => s.fallas.has(clave));
  if (arte) return <MiniaturaLogo medida={arte.medida} capas={[{ imagen: arte.vista, color }]} />;
  return <span className={`grid h-14 w-full place-items-center rounded-xl bg-panel-2 text-lg font-bold ${falla ? 'text-amber-400' : 'text-texto-2'}`}>{falla ? '!' : '…'}</span>;
}
