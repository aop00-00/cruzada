import { adentro, dentro, ensanchar, type Punto } from '../../engine3d/manchas';
import type { Plano } from '../../engine3d/plano';

/** Rectángulo en px de la hoja. */
export interface Marco { x: number; y: number; w: number; h: number }

/** Un número o una letra junto al guante. */
export interface Marca {
  /** Id de la zona o del logo. */
  id: string;
  de: 'zona' | 'logo';
  /** Centro de la marca. */
  x: number;
  y: number;
  /** A dónde llega su línea; null si la marca va encima de lo que nombra. */
  punta: Punto | null;
}

/** Aire alrededor de una marca puesta sobre su zona. */
const AIRE = 5;
/** Lo más chico que se numera, como parte de la silueta: menos es una orilla que se ve mejor desde otro lado. */
const SE_VE = 0.003;
/** En un producto que da la vuelta: una parte que se ve menos que esto, y menos de la tercera parte que en otra vista, sólo se numera en la otra. */
const ASOMA = 0.01;
/** Lo que se apartan entre sí las puntas de dos líneas, para que se sepa qué toca cada una. */
const ENTRE_PUNTAS = 46;
/** Cuánto antes del primer trazo de un logo se detiene su línea. */
const ORILLA = 13;
/** Cada cuántos px se prueba un lugar afuera del guante. */
const PASO = 13;

const seg = (p: Punto, a: Punto, b: Punto) => { // distancia de un punto a un segmento
  const dx = b.x - a.x, dy = b.y - a.y, l = dx * dx + dy * dy, t = l ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l)) : 0;
  return Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy);
};
const lado = (a: Punto, b: Punto, c: Punto) => Math.sign((b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x));
const seCruzan = (a: Punto, b: Punto, c: Punto, d: Punto) => lado(a, b, c) !== lado(a, b, d) && lado(c, d, a) !== lado(c, d, b);

/** Cuánto se ve de cada zona en una vista, de 0 a 1 de la silueta. Las que son parte de un logo cuentan completas: o se ven o no. */
export function loQueSeVe({ cuadros, zonas, dibujos }: Plano): Map<string, number> {
  const n = new Uint32Array(zonas.length + 2);
  for (const c of cuadros) n[c]!++;
  const todo = cuadros.length - n[0]! || 1;
  return new Map([...zonas.map((z, i) => [z, n[i + 2]! / todo] as const).filter(([, a]) => a > 0), ...dibujos.map(({ zona }) => [zona, 1] as const)]);
}

/** ¿Se ve lo suficiente para numerarla en esa vista? `mejor`: lo que se ve en la vista donde más se ve, si importa. */
export const seNumera = (parte: number, mejor = 0) => parte >= SE_VE && !(parte < ASOMA && parte < mejor / 3);

/**
 * Dónde va cada número y cada letra. Si la zona tiene lugar, su número va encima; si es angosta, o es un logo, va afuera del guante con una
 * línea que llega hasta ella. Se prueban muchos lugares y gana el de menos costo: línea corta, sin tapar el guante ni cruzar otras líneas.
 * `foto`: dónde quedó el guante en la hoja. `celda`: de dónde no se puede salir ninguna marca. `r`: radio de una marca.
 * `par`: son los dos guantes. En lo demás los logos se ven más grandes y las partes angostas más juntas: ahí la línea se queda afuera del
 * logo completo, no sólo antes de su primer trazo, y las puntas se apartan entre sí.
 */
export function ponerMarcas(plano: Plano, que: { zonas: ReadonlySet<string>; logos: ReadonlySet<string> }, foto: Marco, tam: { w: number; h: number }, celda: Marco, r: number, par = true): Marca[] {
  const { ancho, alto, cuadros, zonas } = plano, cx = foto.w / ancho, cy = foto.h / alto, k = foto.w / tam.w;
  const aHoja = (p: Punto): Punto => ({ x: foto.x + p.x * k, y: foto.y + p.y * k });
  const cuadro = (x: number, y: number, de = cuadros) => { // qué hay en ese punto de la hoja
    const i = Math.floor((x - foto.x) / cx), j = Math.floor((y - foto.y) / cy);
    return i < 0 || j < 0 || i >= ancho || j >= alto ? 0 : de[j * ancho + i]!;
  };
  const cajas = plano.logos.map((l) => ensanchar(l.esquinas.map(aHoja), 8)), enLogo = (x: number, y: number) => cajas.some((c) => dentro(c, x, y)) || !!(plano.impreso && cuadro(x, y, plano.impreso));
  const alrededor = (f: number) => Array.from({ length: 16 }, (_, i) => [Math.cos((i * Math.PI) / 8) * f, Math.sin((i * Math.PI) / 8) * f] as const);
  /** Las letras van en un cuadro: su esquina llega más lejos que un círculo. */
  const orilla = (m: { de: Marca['de'] }) => (m.de === 'logo' ? 1.42 * (r + 4) : r);
  const disco = [[0, 0] as const, ...alrededor(r + AIRE), ...alrededor((r + AIRE) * 0.55)];

  /* ---------- A qué apunta cada una ---------- */
  const puestas: Marca[] = [], faltan: { id: string; de: Marca['de']; punta: Punto }[] = [];
  const estorba = new Uint8Array(ancho * alto);
  for (let j = 0; j < alto; j++) for (let i = 0; i < ancho; i++) if (cuadros[j * ancho + i] && enLogo(foto.x + (i + 0.5) * cx, foto.y + (j + 0.5) * cy)) estorba[j * ancho + i] = 1;
  const centro = (p: Punto) => ({ x: foto.x + (p.x + 0.5) * cx, y: foto.y + (p.y + 0.5) * cy }), angostas: { id: string; es: (n: number) => boolean }[] = [];
  for (const [i, id] of zonas.entries()) {
    if (!que.zonas.has(id) || plano.dibujos.some((d) => d.zona === id)) continue;
    const es = (n: number) => cuadros[n] === i + 2;
    const cabe = adentro(ancho, alto, es, (x, y) => { const p = centro({ x, y }); return disco.every(([dx, dy]) => cuadro(p.x + dx, p.y + dy) === i + 2 && !enLogo(p.x + dx, p.y + dy)); }, estorba, { intentos: 40, aparte: 3 });
    if (cabe) puestas.push({ id, de: 'zona', ...centro(cabe), punta: null });
    else angostas.push({ id, es });
  }
  const aparte = (x: number, y: number) => {
    const p = centro({ x, y });
    return puestas.every((o) => Math.hypot(o.x - p.x, o.y - p.y) > r + 20) && faltan.every((o) => Math.hypot(o.punta.x - p.x, o.punta.y - p.y) > ENTRE_PUNTAS);
  };
  for (const { id, es } of angostas) {
    const p = (par ? null : adentro(ancho, alto, es, aparte, estorba, { intentos: 60, aparte: 2 })) ?? adentro(ancho, alto, es, undefined, estorba) ?? adentro(ancho, alto, es);
    if (p) faltan.push({ id, de: 'zona', punta: centro(p) });
  }
  for (const d of plano.dibujos) if (que.zonas.has(d.zona)) faltan.push({ id: d.zona, de: 'zona', punta: aHoja(d.punto) });
  for (const l of plano.logos) if (que.logos.has(l.id)) faltan.push({ id: l.id, de: 'logo', punta: aHoja(l.punto) });

  /* ---------- Dónde caben las de afuera ---------- */
  const lugares: (Punto & { costo: number })[] = [];
  for (let y = celda.y + r + 3; y <= celda.y + celda.h - r - 3; y += PASO)
    for (let x = celda.x + r + 3; x <= celda.x + celda.w - r - 3; x += PASO) {
      let sobre = 0, tapa = 0;
      for (const [dx, dy] of disco) {
        if (!cuadro(x + dx, y + dy)) continue;
        sobre++;
        if (enLogo(x + dx, y + dy)) tapa++;
      }
      lugares.push({ x, y, costo: (260 * sobre + 4200 * tapa) / disco.length });
    }
  const fuera: Marca[] = [];
  /** La caja de cada logo con aire para el punto de su línea; y con lugar, además, para que entre la caja y su letra quepan el punto y un tramo de línea. */
  const conAire = (aire: number) => (par ? null : plano.logos.map((l) => ({ id: l.id, caja: ensanchar(l.esquinas.map(aHoja), aire) })));
  const sinTapar = conAire(20), pegado = conAire(20 + r + 24);
  const costo = (l: (typeof lugares)[number], m: (typeof faltan)[number], tope: number) => {
    const largo = Math.hypot(l.x - m.punta.x, l.y - m.punta.y);
    let c = l.costo + largo + (largo < r + 22 ? 400 : 0);
    if (m.de === 'logo' && pegado?.some((q) => q.id === m.id && dentro(q.caja, l.x, l.y))) c += 400;
    if (c >= tope) return c;
    for (const o of [...puestas, ...fuera]) {
      if (o.id === m.id && o.de === m.de) continue;
      const d = Math.hypot(o.x - l.x, o.y - l.y);
      if (d < 2 * r + 12) return Infinity;
      if (seg(o, l, m.punta) < orilla(o) + 7) c += 700;
      if (o.punta) {
        if (seg(o.punta, l, m.punta) < 16) c += 300;
        if (seg(l, o, o.punta) < orilla(m) + 7) c += 700;
        if (seCruzan(l, m.punta, o, o.punta)) c += 500;
      }
      if (c >= tope) return c;
    }
    for (const o of faltan) if (o !== m && Math.hypot(o.punta.x - l.x, o.punta.y - l.y) < orilla(m) + 12) return Infinity;
    // Que la línea no pase encima de otro logo.
    const pasos = Math.ceil(largo / 24);
    for (let i = 1; i < pasos; i++) if (cajas.some((q, n) => plano.logos[n]!.id !== m.id && dentro(q, l.x + ((m.punta.x - l.x) * i) / pasos, l.y + ((m.punta.y - l.y) * i) / pasos))) c += par ? 70 : 220;
    return c;
  };
  const acomodar = (m: (typeof faltan)[number]) => {
    let mejor: (typeof lugares)[number] | null = null, tope = Infinity;
    for (const l of lugares) {
      const c = costo(l, m, tope);
      if (c < tope) { tope = c; mejor = l; }
    }
    return mejor;
  };
  // Se ponen de una en una y luego se le da a cada una otra oportunidad, ya sabiendo dónde quedaron las demás.
  for (let vuelta = 0; vuelta < 3; vuelta++)
    for (const m of faltan) {
      const antes = fuera.findIndex((f) => f.id === m.id && f.de === m.de);
      if (antes >= 0) fuera.splice(antes, 1);
      const l = acomodar(m);
      if (l) fuera.push({ id: m.id, de: m.de, x: l.x, y: l.y, punta: m.punta });
    }
  // La línea hacia un dibujo no lo cruza: se queda en la orilla del primer trazo al que llega sin tocar otra marca. El punto no le tapa ni una letra.
  for (const f of fuera) {
    const suyos = f.de === 'logo' ? plano.logos.find((l) => l.id === f.id) : plano.dibujos.find((d) => d.zona === f.id), trazos = (suyos?.trazos ?? []).map(aHoja).filter((p) => cuadro(p.x, p.y)), lejos = (p: Punto) => Math.hypot(p.x - f.x, p.y - f.y);
    const otras = [...puestas, ...fuera].filter((o) => o !== f), libre = (p: Punto) => otras.every((o) => seg(o, f, p) >= orilla(o) + 7 && !(o.punta && seCruzan(f, p, o, o.punta)));
    trazos.sort((a, b) => lejos(a) - lejos(b));
    if (!trazos.length) continue;
    const suya = f.de === 'logo' ? sinTapar?.find((l) => l.id === f.id)?.caja : undefined;
    if (suya) {
      // Desde la marca, justo antes de entrar a su caja o de acercarse a un trazo: en una curva, el logo se sale de sus cuatro esquinas. El punto tampoco cae sobre otro logo.
      const llega = (p: Punto) => {
        const l = lejos(p);
        for (let d = Math.min(r + 14, l); d < l; d += 2) {
          const q = { x: f.x + ((p.x - f.x) * d) / l, y: f.y + ((p.y - f.y) * d) / l };
          if (dentro(suya, q.x, q.y) || trazos.some((t) => Math.hypot(t.x - q.x, t.y - q.y) < 20)) return q;
        }
        return p;
      };
      const solo = (p: Punto) => libre(p) && !sinTapar!.some((o) => o.id !== f.id && dentro(o.caja, p.x, p.y)), puntos = trazos.map(llega).sort((a, b) => lejos(a) - lejos(b));
      f.punta = puntos.find(solo) ?? puntos.find(libre) ?? puntos[0]!;
      continue;
    }
    const p = trazos.find(libre) ?? (libre(f.punta!) ? f.punta! : trazos[0]!), antes = Math.max(0, Math.min(ORILLA, lejos(p) - r - 14)) / lejos(p);
    f.punta = { x: p.x + (f.x - p.x) * antes, y: p.y + (f.y - p.y) * antes };
  }
  return [...puestas, ...fuera];
}
