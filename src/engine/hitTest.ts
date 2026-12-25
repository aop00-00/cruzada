import type { MapaZonas } from './zoneMasks';

/**
 * Zona bajo un punto (coordenadas en píxeles del mapa).
 * Si el punto cae en un hueco (logo fijo, costura) busca la zona más cercana
 * dentro de `radio` px, para que las zonas delgadas sean fáciles de tocar.
 */
export function zonaEnPunto(mapa: MapaZonas, x: number, y: number, radio = 0): string | null {
  const { ancho, alto, indice, zonas } = mapa;
  const cx = Math.round(x), cy = Math.round(y);
  const leer = (px: number, py: number) => (px < 0 || py < 0 || px >= ancho || py >= alto ? 0 : indice[py * ancho + px]!);
  const directo = leer(cx, cy);
  if (directo) return zonas[directo - 1]!;
  if (radio <= 0) return null;
  // Un hueco grande rodeado de piel (el caballero impreso) es de la zona que lo rodea.
  const hacia = (dx: number, dy: number) => { for (let x = cx, y = cy; x >= 0 && y >= 0 && x < ancho && y < alto; x += dx, y += dy) { const v = leer(x, y); if (v) return { v, d: Math.abs(x - cx) + Math.abs(y - cy) }; } return null; };
  const lados = [hacia(-1, 0), hacia(1, 0), hacia(0, -1), hacia(0, 1)];
  if (lados.every((l) => l !== null)) return zonas[lados.reduce((a, b) => (b.d < a.d ? b : a)).v - 1]!;
  let mejor = 0, mejorD = Infinity;
  const r = Math.ceil(radio), r2 = radio * radio;
  for (let dy = -r; dy <= r; dy++) {
    for (let dx = -r; dx <= r; dx++) {
      const d = dx * dx + dy * dy;
      if (d > r2 || d >= mejorD) continue;
      const v = leer(cx + dx, cy + dy);
      if (v) { mejor = v; mejorD = d; }
    }
  }
  return mejor ? zonas[mejor - 1]! : null;
}
