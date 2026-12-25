import { useEffect, useMemo, useRef, useState } from 'react';
import { pararEn, useCajon, type Modo, type Parada } from '../../store/cajon';
import type { EstadoEditor } from '../useEditor';
import { MagneticDrawer } from './21st/magnetic-drawer';
import { Panel, pestanaDeLogo, type Nivel } from './Paneles';

/** Alto de la agarradera. */
const AGARRE = 26;
/** El guante nunca se queda con menos que esto. En pantallas bajitas cede un poco. */
const GUANTE_MINIMO = 176, GUANTE_MINIMO_BAJA = 158;
/** Pantalla bajita (px): todo se aprieta un poco. Es la misma medida que usan los estilos. */
const BAJITA = 700;
const ORDEN: Parada[] = ['cerrado', 'asomado', 'medio', 'completo'];

export interface Medidas {
  /** Alto de la ventana, de la barra de arriba y de la de abajo. */
  H: number; techo: number; barra: number;
}
interface Props extends Medidas {
  e: EstadoEditor;
  modo: Modo;
  onMover(visible: number): void;
  onQuieto(visible: number): void;
}

/** Lo que mide cada parada, según lo que enseña. */
function paradasDe(modo: Modo, pestanaLogo: string, { H, techo, barra }: Medidas, soloColor: boolean, listo: boolean, conFotos: boolean): { id: Parada; px: number }[] {
  const base = barra + AGARRE, chico = H < BAJITA, tope = H - techo - (chico ? GUANTE_MINIMO_BAJA : GUANTE_MINIMO), a = (id: Parada, contenido: number) => ({ id, px: Math.min(tope, base + contenido) });
  const tira = !conFotos ? 48 : chico ? 84 : 104, rejilla = 4 * 52, acabados = soloColor ? 58 : 80;
  if (modo === 'color' || modo === 'acabado') return [{ id: 'cerrado', px: 0 }, a('asomado', modo === 'color' ? 56 : acabados + 4), a('medio', rejilla + acabados + 22), a('completo', H)];
  if (modo === 'logos') return [{ id: 'cerrado', px: 0 }, a('asomado', 88), a('completo', H)];
  if (modo === 'vistas') return [{ id: 'cerrado', px: 0 }, a('asomado', tira + 4)];
  if (modo === 'revisar') {
    // Las vistas, su renglón y la lista: un título, los renglones que quepan y siempre medio más, para que se vea que sigue.
    const fijo = tira + (listo ? 8 : 52), titulo = 48, fila = 56, caben = Math.max(1, Math.floor((Math.min(tope, H * (chico ? 0.66 : 0.56)) - base - fijo - titulo - fila * 0.4) / fila));
    return [a('asomado', fijo), a('medio', fijo + titulo + fila * (caben + 0.5)), a('completo', H)];
  }
  if (pestanaLogo === 'aplicacion') return [{ id: 'cerrado', px: 0 }, a('asomado', 108), a('medio', 238)];
  if (pestanaLogo === 'color') return [{ id: 'cerrado', px: 0 }, a('asomado', 56), a('medio', rejilla + 58)];
  return [{ id: 'cerrado', px: 0 }, a('asomado', pestanaLogo === 'tamano' ? 96 : 82)];
}

/** Hoja que se jala con el dedo. Según lo alta que esté enseña una fila, todo lo de esa parte o la lista completa. */
export function Cajon({ e, modo, H, techo, barra, onMover, onQuieto }: Props) {
  const parada = useCajon((s) => s.parada), pestana = pestanaDeLogo(e), soloColor = modo !== 'logo' && e.acabados.length < 2, listo = e.ruta.actual === 'mandar', conFotos = !!e.modelo;
  const paradas = useMemo(() => paradasDe(modo, pestana, { H, techo, barra }, soloColor, listo, conFotos), [modo, pestana, H, techo, barra, soloColor, listo, conFotos]);
  // Lo que no tiene esa parada se queda en la anterior.
  const snap = Math.max(0, paradas.findLastIndex((p) => ORDEN.indexOf(p.id) <= ORDEN.indexOf(parada)));
  const px = (id: Parada) => paradas.find((p) => p.id === id)?.px;

  const [quieto, setQuieto] = useState<number | null>(null), [nivel, setNivel] = useState<Nivel>('fila'), caja = useRef<HTMLDivElement>(null);
  /** Lo que enseña detenida en una parada. No sale de su alto: en una pantalla bajita «medio» y «completo» miden lo mismo. */
  const enParada: Nivel = paradas[snap]!.id === 'completo' && modo !== 'revisar' ? 'lista' : paradas[snap]!.id === 'medio' || paradas[snap]!.id === 'completo' ? 'todo' : 'fila';
  /** Lo que enseña mientras se mueve, según por dónde va. */
  const nivelDe = (v: number): Nivel => {
    const asomado = px('asomado') ?? 0, medio = px('medio'), completo = px('completo'), m = medio ?? completo;
    if (modo !== 'revisar' && completo && (medio && completo - medio < 40 ? enParada === 'lista' && v > (asomado + completo) / 2 : v > (medio ? (medio + completo) / 2 : asomado + 40))) return 'lista';
    return m && v > asomado + Math.min(70, (m - asomado) * 0.4) ? 'todo' : 'fila';
  };
  const mover = (v: number) => {
    if (!useCajon.getState().moviendo) useCajon.setState({ moviendo: true });
    if (quieto !== null) setQuieto(null);
    setNivel(nivelDe(v));
    onMover(v);
  };
  const parar = (v: number) => {
    useCajon.setState({ moviendo: false });
    setNivel(enParada);
    setQuieto(v);
    onQuieto(v);
  };
  // Cambió lo que se enseña sin que la hoja se moviera.
  useEffect(() => { setNivel(enParada); if (caja.current) caja.current.scrollTop = 0; }, [modo, pestana]); // eslint-disable-line react-hooks/exhaustive-deps

  const alto = Math.max(0, (quieto ?? paradas.at(-1)!.px) - AGARRE - barra), desliza = nivel !== 'fila', revisa = modo === 'revisar';
  return (
    <MagneticDrawer
      etiqueta={revisa ? 'Lista para revisar' : 'Lo que eliges'} accion={snap === paradas.length - 1 ? 'Bajar el panel' : 'Subir el panel'}
      drawerHeight={H} snapPoints={paradas.map((p) => p.px)} snap={snap} onSnap={(i) => pararEn(paradas[i]!.id)} onMove={mover} onRest={parar}
      className="cajon z-20 rounded-t-[26px] bg-panel"
    >
      <div ref={caja} data-desliza={desliza && !revisa ? '' : undefined} className={`sin-scrollbar mt-[26px] ${revisa ? 'flex flex-col overflow-hidden' : desliza ? 'overflow-y-auto overscroll-contain' : 'overflow-hidden'}`} style={{ height: alto }}>
        <Panel e={e} modo={modo} nivel={nivel} />
      </div>
    </MagneticDrawer>
  );
}
