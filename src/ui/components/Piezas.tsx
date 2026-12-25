import { ChevronRight, Stamp } from 'lucide-react';
import { useRef, type CSSProperties, type ReactNode } from 'react';
import { useStore } from 'zustand';
import type { EstiloLogo3D, Superficie } from '../../engine3d/tipos';
import { colorPersonalizado, esColorPersonalizado, hexDeColor, type ColorCatalogo } from '../../model/catalogo';
import { claveDeArte } from '../../model/diseno';
import type { Acabado } from '../../model/molde';
import { useDiseno } from '../../store/diseno';
import { useServicios } from '../servicios';
import { ColorSelector, ColorSelectorItem, ColorSelectorList } from './21st/animated-color-selector';
import { MiniaturaLogo } from './MiniaturaLogo';

/** Botón principal: blanco, a todo lo ancho. */
export const PRINCIPAL = 'flex h-[58px] w-full items-center justify-center gap-2 rounded-[20px] bg-white text-[18px] font-semibold text-tinta transition-transform duration-150 active:scale-[0.98]';

export const Redondo = ({ children, etiqueta, onClick, className = '', guia }: { children: ReactNode; etiqueta: string; onClick(): void; className?: string; guia?: string }) => (
  <button type="button" data-guia={guia} aria-label={etiqueta} title={etiqueta} onClick={onClick} className={`grid h-11 w-11 shrink-0 place-items-center rounded-full transition-colors duration-150 active:bg-white/15 ${className}`}>{children}</button>
);

export const Muestra = ({ hex, className = 'h-7 w-7' }: { hex: string | null; className?: string }) => (
  <span aria-hidden className={`block shrink-0 rounded-full shadow-[inset_0_0_0_1px_rgb(255_255_255/0.22)] ${hex ? '' : 'sin-color'} ${className}`} style={hex ? { background: hex } : undefined} />
);

/** Bolita de piel con un acabado. El brillo sale de sus datos (rugosidad, barniz, metal), no de un dibujo por acabado. */
function Bolita({ hex, superficie: s }: { hex: string; superficie: Superficie }) {
  const barniz = s.barniz > 0.5, pulido = barniz ? s.rugosidadBarniz : s.rugosidad, tam = 9 + pulido * 52, fuerza = barniz ? 0.95 : Math.max(0.06, (1 - s.rugosidad) * 0.62);
  const b = (o: number) => `rgb(255 255 255 / ${o.toFixed(2)})`, n = (o: number) => `rgb(0 0 0 / ${o.toFixed(2)})`;
  const capas = [
    `radial-gradient(circle at 34% 27%, ${b(fuerza)} 0%, ${b(fuerza * 0.7)} ${tam * 0.45}%, transparent ${tam}%)`,
    s.metal > 0.5 && `linear-gradient(118deg, transparent 16%, ${b(0.62 * s.metal)} 36%, ${n(0.32 * s.metal)} 54%, ${b(0.4 * s.metal)} 72%, transparent 90%)`,
    s.lustre > 0.2 && `radial-gradient(circle at 50% 50%, transparent 48%, ${b(0.42 * s.lustre)} 82%, transparent 100%)`,
    `radial-gradient(circle at 36% 28%, ${b(0.14)} 0%, transparent 42%, ${n(0.5)} 100%)`,
  ].filter(Boolean).join(', ');
  return <span aria-hidden className="block h-10 w-10 rounded-full shadow-[inset_0_0_0_1px_rgb(255_255_255/0.16)]" style={{ background: `${capas}, ${hex}` }} />;
}

/** Por si el molde no dijera cómo se ve un acabado. */
const SIN_DATOS: Superficie = { rugosidad: 0.55, metal: 0, barniz: 0, rugosidadBarniz: 0.4, lustre: 0, relieve: 1 };

/** Los acabados que admite la zona, con su muestra en el color elegido. */
export function Acabados({ acabados, actual, hex, onElegir, onLogo, guia }: { acabados: Acabado[]; actual: string; hex: string; onElegir(id: string): void; /** La parte es un logo: en vez de acabado, se le cambia cómo va. */ onLogo?(): void; guia?: string }) {
  if (onLogo) return (
    <div className="px-3"><button type="button" onClick={onLogo} className="flex h-[52px] w-full items-center gap-3 rounded-2xl bg-panel-2 px-4 text-left text-[15px] font-medium active:bg-white/20"><Stamp size={21} strokeWidth={1.9} aria-hidden /><span className="min-w-0 flex-1 truncate">Cómo va, dónde y de qué tamaño</span><ChevronRight size={20} className="shrink-0 text-texto-2" aria-hidden /></button></div>
  );
  if (acabados.length < 2) return <p className="px-5 py-4 text-[15px] leading-snug text-texto-2">Esta parte sólo lleva color: su acabado es siempre {acabados[0]?.nombre.toLowerCase() ?? 'el mismo'}.</p>;
  return (
    <div role="radiogroup" aria-label="Acabado" data-guia={guia} className="flex gap-1 px-2.5">
      {acabados.map((a) => (
        <button
          key={a.id} type="button" role="radio" aria-checked={a.id === actual} onClick={() => onElegir(a.id)}
          className="group flex h-20 min-w-0 flex-1 flex-col items-center justify-center gap-1.5 rounded-2xl text-[13px] font-medium text-white/85 transition-colors duration-150 active:bg-white/10 aria-checked:bg-white aria-checked:font-semibold aria-checked:text-tinta"
        >
          <Bolita hex={hex} superficie={a.superficie ?? SIN_DATOS} />{a.nombre}
        </button>
      ))}
    </div>
  );
}

let aperturas = 0;
/** Los colores del catálogo que hay para ese material, y uno libre. */
export function Colores({ forma, colores, colorId, onElegir, onOriginal, guia }: {
  forma: 'row' | 'grid'; colores: ColorCatalogo[]; /** Null: los colores de la imagen. */ colorId: string | null;
  /** `gesto` es el mismo mientras el selector de color libre siga abierto. */ onElegir(colorId: string, gesto?: string): void;
  /** Si se da, ofrece dejarle a la imagen sus colores. */ onOriginal?(): void; guia?: string;
}) {
  const { catalogo } = useServicios(), campo = useRef<HTMLInputElement>(null), gesto = useRef(''), libre = !!colorId && esColorPersonalizado(colorId), hex = (colorId && hexDeColor(catalogo, colorId)) ?? '#FFFFFF';
  const abrir = () => { gesto.current = `libre-${++aperturas}`; campo.current?.click(); };
  const arcoiris: CSSProperties = { background: libre ? hex : 'conic-gradient(from 20deg, #e5484d, #f5a524, #f2e24b, #46a758, #12a594, #3e63dd, #8e4ec6, #e5484d)' };
  const redondo = <span aria-hidden className={`relative block h-10 w-10 rounded-full shadow-[inset_0_0_0_1px_rgb(255_255_255/0.22)] ${libre && forma === 'row' ? 'outline-[2.5px] outline-offset-[2.5px] outline-white' : ''}`} style={arcoiris} />;
  const original = onOriginal && (
    <button type="button" aria-pressed={colorId === null} onClick={onOriginal} className={`h-11 shrink-0 rounded-full bg-panel-2 px-4 text-[15px] font-medium aria-pressed:bg-white aria-pressed:font-semibold aria-pressed:text-tinta ${forma === 'grid' ? 'mx-4 mb-2' : ''}`}>Sus colores</button>
  );
  return (
    <ColorSelector value={colorId ?? ''} onValueChange={(id) => onElegir(id)} label="Color">
      {forma === 'grid' && original}
      <ColorSelectorList layout={forma} guia={guia}>
        {forma === 'row' && original}
        {colores.map((c) => <ColorSelectorItem key={c.id} value={c.id} color={c.hex} label={c.nombre} className={forma === 'row' ? 'h-11 w-11' : 'h-12 w-12 max-[389px]:w-11'} />)}
        {forma === 'row' ? (
          <button type="button" aria-label="Otro color" aria-pressed={libre} onClick={abrir} className="grid h-11 w-11 shrink-0 place-items-center rounded-full">{redondo}</button>
        ) : (
          <button type="button" aria-pressed={libre} onClick={abrir} style={{ gridColumn: `span ${7 - (colores.length % 7)}` }} className={`flex h-12 w-full items-center gap-2.5 rounded-full pl-1 text-[15px] font-medium active:bg-white/10 ${libre ? 'shadow-[inset_0_0_0_2px_#fff]' : ''}`}>{redondo}Otro color</button>
        )}
      </ColorSelectorList>
      <input ref={campo} type="color" className="sr-only" tabIndex={-1} aria-hidden value={hex.toLowerCase()} onChange={(e) => onElegir(colorPersonalizado(e.target.value), gesto.current)} />
    </ColorSelector>
  );
}

/** Miniatura de un logo, de la marca o propio, tal como va. */
export function CaraLogo({ id, estilo }: { id: string; estilo: EstiloLogo3D | undefined }) {
  const { artes, modelo, urlMolde } = useServicios(), marca = modelo!.logos[id];
  if (marca) return <MiniaturaLogo medida={marca.medida} capas={marca.capas.map((c, i) => ({ imagen: `${urlMolde}/${c.textura}`, color: estilo?.colores[i] ?? null }))} />;
  return artes ? <CaraPropia id={id} estilo={estilo} artes={artes} /> : null;
}
function CaraPropia({ id, estilo, artes }: { id: string; estilo: EstiloLogo3D | undefined; artes: NonNullable<ReturnType<typeof useServicios>['artes']> }) {
  const elemento = useDiseno((s) => s.diseno?.elementos.find((e) => e.id === id)), clave = elemento ? claveDeArte(elemento) : '';
  const arte = useStore(artes.estado, (s) => s.listos.get(clave)), falla = useStore(artes.estado, (s) => s.fallas.has(clave));
  const color = estilo?.aplicacion.tecnica === 'grabado' ? null : (estilo?.colores[0] ?? null); // el grabado no lleva color: marca el dibujo completo
  if (arte) return <MiniaturaLogo medida={arte.medida} capas={[{ imagen: color ? arte.vistaTono : arte.vista, color }]} />;
  return <span className="grid h-14 w-full place-items-center rounded-xl bg-panel-2 text-lg font-bold text-texto-2">{falla ? '!' : '…'}</span>;
}
