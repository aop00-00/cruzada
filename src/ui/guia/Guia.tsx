import { useEffect, useRef, useState } from 'react';
import { useStore } from 'zustand';
import type { Visor3D } from '../../engine3d';
import { useTurno } from '../../store/avance';
import { useCajon } from '../../store/cajon';
import { usePostura } from '../postura';
import { seVe } from '../seVe';
import type { EstadoEditor } from '../useEditor';
import { useAprender } from './aprender';
import { aprendio, useGuia } from './estado';
import { Reflector } from './Reflector';
import { senalDe, type Senal } from './senal';

export type Lado = 'arriba' | 'abajo' | 'izquierda' | 'derecha';
/** La señal ya con su lugar en la pantalla. */
export interface SenalPuesta extends Senal {
  /** Lo señalado (px de la ventana). En el guante es un punto. */
  caja: { x: number; y: number; w: number; h: number };
  /** Lo señalado quedó fuera de la vista: hacia dónde ir (deslizar la lista o girar el guante). */
  fuera: Lado | null;
  enGuante: boolean;
  /** La zona señalada, si se ve. */
  zona?: string;
}

/** Cada cuánto se vuelve a medir dónde está lo señalado (ms). */
const CADA = 120;
/** Grados que hay que girar el guante para dar por aprendido que se gira. */
const GIRO = 40;

/** Mientras se usa la app, una flecha señala sobre la pantalla real lo que sigue. Va una vez, hasta arriba de todo. */
export function Guia({ e }: { e: EstadoEditor }) {
  useAprender();
  const s = useSenalPuesta(useSenal(e), e), senalada = s?.zona ?? null;
  useEffect(() => useGuia.setState({ senalada }), [senalada]);
  return s && <div className="guia" data-leccion={s.id} data-discreta={s.discreta || undefined}><Reflector s={s} /></div>;
}

function useSenal({ ui, ruta, zona, logo, modelo, vistas, t }: EstadoEditor): Senal | null {
  const guia = useGuia(), turno = useTurno((s) => s.zona), cajon = useCajon(), vista = usePostura((p) => p.vista);
  if (ui.escribiendo || ui.preparando || ui.completa) return null;
  return senalDe({
    activa: guia.activa, pausa: guia.pausa, despedida: guia.despedida, sabe: guia.sabe,
    pantalla: ui.pantalla, ruta, con3D: !!modelo, t, vistas, vista, pestana: ui.pestana, viendoVistas: cajon.vistas, enLista: cajon.parada === 'completo',
    zona: zona && { id: zona.id, nombre: zona.nombre, acabados: zona.acabadosPermitidos.length }, turno: !!turno && turno === zona?.id,
    logo: logo && { id: logo.id, nombre: logo.nombre, propio: !!logo.elemento },
  });
}

/** La parte de la pantalla donde se vería: la de las cajas que se deslizan y lo contienen. */
function recorte(e: Element) {
  let c = { x0: 0, y0: 0, x1: innerWidth, y1: innerHeight };
  for (let p = e.parentElement; p; p = p.parentElement) {
    const s = getComputedStyle(p);
    if (!/(auto|scroll|hidden|clip)/.test(s.overflowX + s.overflowY)) continue;
    const r = p.getBoundingClientRect();
    c = { x0: Math.max(c.x0, r.left), y0: Math.max(c.y0, r.top), x1: Math.min(c.x1, r.right), y1: Math.min(c.y1, r.bottom) };
  }
  return c;
}

/** Le busca su lugar a la señal: el primer blanco que se pueda señalar. `pendientes`: las partes sin decidir, por si da igual cuál se toque. */
function ubicar(s: Senal, visor: Visor3D | null, lo: 'lo' | 'la', pendientes: string[]): SenalPuesta | null {
  for (const b of s.blancos) {
    if ('control' in b) {
      const e = [...document.querySelectorAll(`[data-guia="${CSS.escape(b.control)}"]`)].find((x) => seVe(x, true));
      if (!e) continue;
      const r = e.getBoundingClientRect(), c = recorte(e), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
      if (r.width < 2 || c.x1 - c.x0 < 2) continue;
      const fuera: Lado | null = cy < c.y0 ? 'arriba' : cy > c.y1 ? 'abajo' : cx < c.x0 ? 'izquierda' : cx > c.x1 ? 'derecha' : null;
      const x0 = Math.max(r.left, c.x0), y0 = Math.max(r.top, c.y0), x1 = Math.min(r.right, c.x1), y1 = Math.min(r.bottom, c.y1);
      const caja = fuera ? { x: Math.min(c.x1, Math.max(c.x0, cx)), y: Math.min(c.y1, Math.max(c.y0, cy)), w: 0, h: 0 } : { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
      return { ...s, dice: b.dice ?? s.dice, caja, fuera, enGuante: false };
    }
    const l = document.querySelector('[data-guante]')!.getBoundingClientRect(), punto = (x: number, y: number) => ({ x: l.left + x, y: l.top + y, w: 0, h: 0 });
    if ('guante' in b) return { ...s, caja: punto(l.width / 2, l.height / 2), fuera: null, enGuante: true };
    if (!visor) continue;
    // «Toca la parte que quieras»: en una sola pieza, si la primera está del otro lado sirve otra que se vea bien.
    const zonas = 'zona' in b ? [b.zona, ...(s.id === 'zona' && visor.unico ? pendientes : [])] : [];
    for (const zona of zonas) {
      const p = visor.mapa.dondeSenalar(zona);
      if (p) return { ...s, caja: punto(p.x, p.y), fuera: null, enGuante: true, zona };
    }
    const p = 'logo' in b && visor.centroEnPantalla(b.logo);
    if (p) return { ...s, caja: punto(p.x, p.y), fuera: null, enGuante: true };
    const giro = 'zona' in b && visor.mapa.haciaDonde(b.zona);
    if (giro) return { ...s, gesto: 'girar', ...(s.discreta ? { de: `${s.de}, del otro lado` } : { dice: `Está del otro lado: gíra${lo}` }), caja: punto(giro > 0 ? l.width - 44 : 44, l.height / 2), fuera: giro > 0 ? 'derecha' : 'izquierda', enGuante: true };
  }
  return null;
}

/** La señal, ya colocada. Se vuelve a medir sola cuando algo se mueve. */
function useSenalPuesta(s: Senal | null, { servicios, diseno, modelo, ruta, t: { lo } }: EstadoEditor): SenalPuesta | null {
  const visor = useStore(servicios.visor, (v) => v.actual) ?? null, [puesta, setPuesta] = useState<SenalPuesta | null>(null);
  const clave = s && JSON.stringify(s), ultima = useRef({ s, editado: diseno.editado, ruta });
  ultima.current = { s, editado: diseno.editado, ruta };
  useEffect(() => {
    if (!clave) return setPuesta(null);
    let medida = '', desde: number | null = null;
    const quitar = () => { medida = ''; setPuesta(null); };
    const medir = () => {
      const { s: q, editado } = ultima.current;
      if (!q || document.hidden) return;
      if (document.querySelector('dialog[open]')) return quitar(); // hay una hoja encima: que la atienda
      const enGuante = !('control' in q.blancos[0]!);
      if (enGuante && modelo && !visor) return quitar(); // todavía no carga
      if (q.id === 'girar' && visor && Math.abs(visor.giro - (desde ??= visor.giro)) > GIRO) return aprendio('girar');
      // Lo que está sobre el guante se busca una vez por postura, cuando se queda quieto. Los controles, a cada rato: medirlos no cuesta.
      if (enGuante && q.gesto !== 'girar') {
        const { quieto } = usePostura.getState();
        if (!quieto || useCajon.getState().moviendo || (visor && visor.postura().clave !== quieto)) return quitar();
        if (medida === `${quieto} ${editado}`) return;
        medida = `${quieto} ${editado}`;
      }
      const p = ubicar(q, visor, lo, ultima.current.ruta.faltan.map((z) => z.id));
      setPuesta((a) => (JSON.stringify(a) === JSON.stringify(p) ? a : p));
    };
    medir();
    const t = setInterval(medir, CADA);
    return () => clearInterval(t);
  }, [clave, visor, modelo, lo]);
  return s && puesta;
}
