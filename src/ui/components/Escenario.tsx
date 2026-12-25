import { useEffect, useMemo, useState } from 'react';
import { useStore } from 'zustand';
import { hexDeColor } from '../../model/catalogo';
import type { Diseno } from '../../model/diseno';
import { useServicios } from '../servicios';

/* ---------- El color del escenario ---------- */

const lineal = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
/** Hex a OKLCH: luz 0-1, croma y tono en grados. */
function aOklch(hex: string): [number, number, number] {
  const [r, g, b] = [1, 3, 5].map((i) => lineal(parseInt(hex.slice(i, i + 2), 16) / 255)) as [number, number, number];
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b), m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b), s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const a = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, c = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, Math.hypot(a, c), ((Math.atan2(c, a) * 180) / Math.PI + 360) % 360];
}
const suave = (a: number, b: number, x: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/**
 * El escenario toma el tono del guante, muy oscurecido. Un guante oscuro (negro, azul marino, vino) lleva la luz de atrás
 * más clara que él; uno claro, más oscura: así la silueta se separa siempre del fondo.
 */
function ambiente(hex: string) {
  const [L, C, h] = aOklch(hex), oscuro = 1 - suave(0.28, 0.6, L), c = Math.min(C, 0.13), tono = h.toFixed(1);
  const de = (l: number, k: number) => `oklch(${l.toFixed(3)} ${(c * k).toFixed(4)} ${tono})`;
  return { luz: de(0.32 + 0.21 * oscuro, 0.52), medio: de(0.215 + 0.085 * oscuro, 0.46), orilla: de(0.13 + 0.02 * oscuro, 0.3) };
}
const pintura = (hex: string) => { const a = ambiente(hex); return `radial-gradient(82% 50% at 50% 38%, ${a.luz} 0%, ${a.medio} 52%, ${a.orilla} 100%)`; };
/** El mismo escenario en chico, para la foto de un diseño: la luz cae donde está el guante. */
export const pinturaChica = (hex: string) => { const a = ambiente(hex); return `radial-gradient(62% 120% at 72% 46%, ${a.luz} 0%, ${a.medio} 62%, ${a.orilla} 130%)`; };

/* ---------- De qué zona se toma ---------- */

const NEUTRO = '#4A4D52';
/** Por molde. */
const mayores = new Map<string, string>();
/** El color de un diseño: el de la zona que más se ve, medida sobre el guante. Antes de que cargue, la primera del molde. */
export function useTono(): (d: Pick<Diseno, 'moldeId' | 'zonas'>) => string {
  const { productos, catalogo, visor: caja } = useServicios(), visor = useStore(caja, (s) => s.actual), [, otraVez] = useState(0);
  useEffect(() => {
    const suyo = productos.find((p) => visor && p.modelo === visor.modelo)?.molde.id;
    if (!visor || !suyo || mayores.has(suyo)) return;
    const mayor = visor.mapa.zonaMayor();
    if (!mayor) return;
    mayores.set(suyo, mayor);
    otraVez((n) => n + 1);
  }, [visor, productos]);
  return ({ moldeId, zonas }) => hexDeColor(catalogo, zonas[mayores.get(moldeId) ?? productos.find((p) => p.molde.id === moldeId)?.molde.zonas[0]!.id ?? '']?.colorId ?? '') ?? NEUTRO;
}

/** Luz de ring: el color del diseño detrás del guante. Al cambiar, la nueva entra encima; no se repinta en cada cuadro. */
export function Escenario({ hex }: { hex: string }) {
  const [capas, setCapas] = useState([{ hex, k: 0 }]);
  useEffect(() => {
    setCapas((c) => (c.at(-1)!.hex === hex ? c : [...c.slice(-2), { hex, k: c.at(-1)!.k + 1 }]));
    const t = setTimeout(() => setCapas((c) => c.slice(-1)), 1100);
    return () => clearTimeout(t);
  }, [hex]);
  return useMemo(() => (
    <div className="absolute inset-0 overflow-hidden" aria-hidden>
      {capas.map((c) => <div key={c.k} className={`absolute inset-0 ${c.k ? 'entra-luz' : ''}`} style={{ background: pintura(c.hex) }} />)}
      <div className="grano absolute inset-0" />
    </div>
  ), [capas]);
}
