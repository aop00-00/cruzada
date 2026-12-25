import type { Ctx2D } from '../types';

/** Baja la letra hasta que el texto quepa. Deja puesta la última y la devuelve. */
export function ajustar(x: Ctx2D, texto: string, w: number, de: number, a: number, letra: (px: number) => void): number {
  let px = de;
  for (letra(px); px > a && x.measureText(texto).width > w; letra(px)) px -= 2;
  return px;
}

/** El texto, o lo que quepa de él con puntos suspensivos. */
export function cortar(x: Ctx2D, texto: string, w: number): string {
  if (x.measureText(texto).width <= w) return texto;
  const letras = [...texto]; // no por unidades: partiría un emoji a la mitad
  let a = 0, b = letras.length;
  while (a < b) {
    const m = (a + b + 1) >> 1;
    if (x.measureText(`${letras.slice(0, m).join('').trimEnd()}…`).width <= w) a = m; else b = m - 1;
  }
  return `${letras.slice(0, a).join('').trimEnd()}…`;
}

/** Parte un texto en renglones que quepan. Respeta los saltos de línea y los espacios que no se parten; una palabra más larga que el renglón se parte. */
export function enRenglones(x: Ctx2D, texto: string, w: number): string[] {
  const cabe = (s: string) => x.measureText(s).width <= w;
  return texto.split(/\r?\n/).flatMap((parrafo) => {
    const lineas: string[] = [];
    let l = '';
    for (const palabra of parrafo.split(/[^\S\u00a0]+/).filter(Boolean)) {
      if (cabe(l ? `${l} ${palabra}` : palabra)) { l = l ? `${l} ${palabra}` : palabra; continue; }
      if (l) lineas.push(l);
      l = '';
      for (const c of palabra) {
        if (l && !cabe(l + c)) { lineas.push(l); l = ''; }
        l += c;
      }
    }
    return [...lineas, l];
  });
}

/** Traza un rectángulo de esquinas redondas. `roundRect` no existe en los iPhone de antes de iOS 16. */
export function redondo(x: Ctx2D, a: number, b: number, w: number, h: number, r: number) {
  const q = Math.min(r, w / 2, h / 2);
  x.beginPath();
  x.moveTo(a + q, b);
  x.arcTo(a + w, b, a + w, b + h, q);
  x.arcTo(a + w, b + h, a, b + h, q);
  x.arcTo(a, b + h, a, b, q);
  x.arcTo(a, b, a + w, b, q);
  x.closePath();
}
