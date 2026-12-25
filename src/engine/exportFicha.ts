import type { Plano } from '../engine3d/plano';
import type { ColorDeFicha, DatosFicha, LogoDeFicha } from '../model/ficha';
import { loQueSeVe, ponerMarcas, seNumera, type Marca, type Marco } from './ficha/marcas';
import { ajustar, cortar, enRenglones, redondo } from './ficha/letras';
import { ctx2d, type Ctx2D, type ImagenFuente, type Plataforma, type Superficie } from './types';

/** A4 a 300 dpi. */
export const FICHA = { ancho: 2480, alto: 3508 };

/** Imagen con su tamaño: el motor no sabe de qué está hecha. */
export interface Foto { imagen: ImagenFuente; ancho: number; alto: number }
export interface VistaDeFicha {
  nombre: string;
  /** Cuál de los dos guantes es. */
  guante: string;
  foto: Foto;
  plano: Plano;
}
export interface Ficha {
  datos: DatosFicha;
  /** De izquierda a derecha. */
  vistas: VistaDeFicha[];
  /** Cada logo visto de cerca, y cuánto mide y dónde está. */
  logos: Map<string, { foto: Foto | null; ancho: number; alto: number; zona: string | null }>;
  /** Logo blanco del encabezado. */
  marca: Foto | null;
  fecha: Date;
  letra?: string;
}

const M = 100, HUECO = 40;
/** Alto del nombre de cada vista, y de los títulos de la tabla. */
const TITULO = 96, CABEZA = 122;
const TINTA = '#101114', GRIS = '#50535a', RAYA = '#d5d7dc', FONDO = '#e3e5e9', TENUE = '#f3f4f6';
const LETRA = '"Saira Variable", system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif';

/** Dibuja la ficha completa, a su tamaño real. */
export function componerFicha(plataforma: Plataforma, f: Ficha): Superficie {
  const hoja = plataforma.crearCanvas(FICHA.ancho, FICHA.alto), x = ctx2d(hoja), letra = f.letra ?? LETRA;
  const t = (grueso: number, px: number) => { x.font = `${grueso} ${px}px ${letra}`; };
  x.imageSmoothingEnabled = true;
  x.imageSmoothingQuality = 'high';
  x.textBaseline = 'middle';
  x.fillStyle = '#fff';
  x.fillRect(0, 0, FICHA.ancho, FICHA.alto);
  const w = FICHA.ancho - 2 * M, { datos } = f;

  const techo = encabezado(x, f, t);
  // De abajo hacia arriba: lo que sobra es para el guante.
  const pie = notaAlPie(x, datos, t), notas = lasNotas(x, datos.notas, pie, t);
  // Las vistas no crecen más que su ancho: el alto que les sobraría es para que la tabla se lea mejor.
  const n = Math.max(1, f.vistas.length), alGuante = TITULO + 90 + Math.max(...f.vistas.map((v) => (v.foto.alto / v.foto.ancho) * (w / n - 48))), libre = notas - techo - 3 * HUECO - alGuante - CABEZA;
  const FILA = Math.max(78, Math.min(100, Math.floor(libre / datos.zonas.length))), tabla = CABEZA + datos.zonas.length * FILA, yTabla = notas - HUECO - tabla;
  lasZonas(x, datos, { x: M, y: yTabla, w: 1480, h: tabla }, FILA, t);
  losLogos(x, f, { x: M + 1480 + HUECO, y: yTabla, w: w - 1480 - HUECO, h: tabla }, t);
  lasVistas(x, f, { x: M, y: techo + HUECO, w, h: yTabla - 2 * HUECO - techo }, t);
  return hoja;
}

/** Una vista sola, sobre un fondo liso: sin él, un guante negro se pierde en el fondo oscuro de WhatsApp. */
export function componerVista(plataforma: Plataforma, { imagen, ancho, alto }: Foto): Superficie {
  const c = plataforma.crearCanvas(ancho, alto), x = ctx2d(c);
  x.fillStyle = FONDO;
  x.fillRect(0, 0, ancho, alto);
  x.drawImage(imagen, 0, 0);
  return c;
}

type Tipo = (grueso: number, px: number) => void;

/* ---------- Encabezado, notas y pie ---------- */

function encabezado(x: Ctx2D, { datos, marca, fecha }: Ficha, t: Tipo): number {
  const ALTO = 250, medio = ALTO / 2;
  x.fillStyle = TINTA;
  x.fillRect(0, 0, FICHA.ancho, ALTO);
  let izq = M;
  if (marca) {
    const h = 146, w = (h * marca.ancho) / marca.alto;
    x.drawImage(marca.imagen, izq, medio - h / 2, w, h);
    izq += w + 56;
  } else {
    x.fillStyle = '#fff';
    t(800, 76);
    x.fillText('CRUZADA', izq, medio);
    izq += x.measureText('CRUZADA').width + 56;
  }
  x.textAlign = 'right';
  const der = FICHA.ancho - M, dia = fecha.toLocaleDateString('es-MX', { day: 'numeric', month: 'long', year: 'numeric' }), hora = fecha.toLocaleTimeString('es-MX', { hour: 'numeric', minute: '2-digit' });
  t(600, 42);
  x.fillStyle = '#fff';
  x.fillText(dia, der, medio - 28);
  const ancho = x.measureText(dia).width;
  t(500, 36);
  x.fillStyle = '#b6b9c0';
  x.fillText(hora, der, medio + 36);
  x.textAlign = 'left';
  const cabe = der - ancho - 60 - izq;
  const px = ajustar(x, datos.nombre, cabe, 92, 60, (p) => t(700, p));
  let nombre = [datos.nombre];
  if (x.measureText(datos.nombre).width > cabe) { // muy largo: en dos renglones
    t(700, 52);
    nombre = enRenglones(x, datos.nombre, cabe);
    if (nombre.length > 2) nombre = [nombre[0]!, cortar(x, nombre.slice(1).join(' '), cabe)];
  }
  x.fillStyle = '#fff';
  nombre.forEach((l, i) => x.fillText(l, izq, nombre.length > 1 ? medio - 62 + i * 60 : medio - 30 + (92 - px) / 6));
  t(500, 38);
  x.fillStyle = '#b6b9c0';
  x.fillText(cortar(x, `Ficha para el proveedor · ${datos.molde}`, cabe), izq, medio + (nombre.length > 1 ? 66 : 48));
  return ALTO;
}

/** Devuelve dónde empieza. */
function notaAlPie(x: Ctx2D, { provisional }: DatosFicha, t: Tipo): number {
  t(500, 34);
  const texto = `Los dos guantes van iguales, en espejo; los logos se leen derechos en los dos. El tono puede cambiar en cada pantalla: el que manda es el nombre del color.${provisional ? ' Nombres de color por confirmar con la carta del proveedor.' : ''}`;
  const lineas = enRenglones(x, texto, FICHA.ancho - 2 * M), y = FICHA.alto - 62 - lineas.length * 46;
  x.fillStyle = GRIS;
  lineas.forEach((l, i) => x.fillText(l, M, y + 23 + i * 46));
  return y - 22;
}

/** Las notas siempre caben completas: si son largas, la letra baja un poco. Devuelve dónde empiezan. */
function lasNotas(x: Ctx2D, notas: string, piso: number, t: Tipo): number {
  const w = FICHA.ancho - 2 * M, dentro = w - 72, TOPE = 330;
  let px = 42, lineas: string[] = [];
  for (; px >= 30; px -= 2) {
    t(500, px);
    lineas = enRenglones(x, notas || 'Sin notas.', dentro);
    if (lineas.length * px * 1.3 <= TOPE) break;
  }
  if (lineas.length * px * 1.3 > TOPE) lineas = enRenglones(x, notas.replace(/\s*\n+\s*/g, ' · '), dentro); // muchos renglones cortos: van seguidos
  const caben = Math.floor(TOPE / (px * 1.3)), alto = 92 + Math.min(caben, lineas.length) * px * 1.3, y = piso - alto;
  x.fillStyle = TENUE;
  redondo(x, M, y, w, alto, 26);
  x.fill();
  t(700, 40);
  x.fillStyle = TINTA;
  x.fillText('Notas', M + 36, y + 42);
  t(500, px);
  x.fillStyle = notas ? TINTA : GRIS;
  lineas.slice(0, caben).forEach((l, i) => x.fillText(l, M + 36, y + 72 + (i + 0.5) * px * 1.3));
  return y;
}

/* ---------- Tabla de partes ---------- */

function lasZonas(x: Ctx2D, { zonas }: DatosFicha, m: Marco, FILA: number, t: Tipo) {
  const cols = { zona: 96, material: 655, acabado: 892, color: 1104 }, px = Math.min(42, Math.round(FILA * 0.48));
  t(700, 44);
  x.fillStyle = TINTA;
  x.fillText('Partes del guante', m.x, m.y + 26);
  t(600, 34);
  x.fillStyle = GRIS;
  const y0 = m.y + CABEZA;
  for (const [k, titulo] of [['zona', 'Parte'], ['material', 'Material'], ['acabado', 'Acabado'], ['color', 'Color']] as const) x.fillText(titulo, m.x + cols[k], y0 - 28);
  zonas.forEach((z, i) => {
    const y = y0 + i * FILA, medio = y + FILA / 2;
    x.fillStyle = RAYA;
    x.fillRect(m.x, y - 1, m.w, 2);
    numero(x, m.x + 40, medio, Math.min(33, FILA * 0.38), z.numero, z.color.hex, t);
    x.fillStyle = TINTA;
    renglon(x, z.nombre, m.x + cols.zona, medio, cols.material - cols.zona - 24, px, (p) => t(600, p));
    renglon(x, z.material, m.x + cols.material, medio, cols.acabado - cols.material - 20, px, (p) => t(500, p));
    x.fillStyle = z.acabado ? TINTA : GRIS;
    renglon(x, z.acabado ?? '—', m.x + cols.acabado, medio, cols.color - cols.acabado - 28, px, (p) => t(500, p));
    elColor(x, z.color, m.x + cols.color, medio, m.w - cols.color, px, t);
  });
}

/** Muestra y nombre. El personalizado lleva su código: no está en la carta de nadie. */
function elColor(x: Ctx2D, c: ColorDeFicha, izq: number, y: number, w: number, px: number, t: Tipo) {
  let a = izq;
  if (c.hex) {
    muestra(x, izq, y - 28, 84, 56, c.hex);
    a += 102;
  }
  x.fillStyle = TINTA;
  if (c.personalizado) {
    ajustar(x, c.nombre, w - (a - izq), 34, 26, (p) => t(600, p));
    x.fillText(c.nombre, a, y - 17);
    t(600, 32);
    x.fillStyle = GRIS;
    x.fillText(c.hex!.toUpperCase(), a, y + 20);
  } else renglon(x, c.nombre, a, y, w - (a - izq), px, (p) => t(600, p));
}

/** Un texto a la altura `y`: en un renglón, con la letra un poco más chica si hace falta, o en dos si ni así cabe. */
function renglon(x: Ctx2D, texto: string, izq: number, y: number, w: number, px: number, letra: (px: number) => void) {
  ajustar(x, texto, w, px, 36, letra);
  if (x.measureText(texto).width <= w) return x.fillText(texto, izq, y);
  letra(33);
  const l = enRenglones(x, texto, w);
  if (l.length > 2) l.splice(1, l.length, cortar(x, l.slice(1).join(' '), w));
  l.forEach((s, i) => x.fillText(s, izq, y + (i - (l.length - 1) / 2) * 36));
}

/* ---------- Logos ---------- */

function losLogos(x: Ctx2D, { datos, logos }: Ficha, m: Marco, t: Tipo) {
  t(700, 44);
  x.fillStyle = TINTA;
  x.fillText('Logos y textos', m.x, m.y + 26);
  const y0 = m.y + 70, n = datos.logos.length;
  if (!n) {
    t(500, 36);
    x.fillStyle = GRIS;
    return x.fillText('Sin logos.', m.x, y0 + 30);
  }
  // Con pocos logos cada uno lleva su foto grande y todos sus datos; con doce, lo indispensable.
  const fila = Math.min(310, (m.h - 70) / n), lado = Math.min(fila - 16, 226), cuantas = fila >= 270 ? 5 : fila >= 205 ? 4 : fila >= 150 ? 3 : 2;
  const chica = cuantas === 2, px = chica ? 34 : 38, r = chica ? 21 : 26, titulo = chica ? Math.min(48, fila * 0.45) : 58, alto = chica ? 38 : 46;
  datos.logos.forEach((l, i) => {
    const y = y0 + i * fila, medio = y + fila / 2, e = logos.get(l.id), foto = medio - lado / 2;
    x.fillStyle = RAYA;
    x.fillRect(m.x, y - 1, m.w, 2);
    if (e?.foto) {
      x.save();
      redondo(x, m.x, foto, lado, lado, 16);
      x.clip();
      x.fillStyle = FONDO;
      x.fillRect(m.x, foto, lado, lado);
      x.drawImage(e.foto.imagen, 0, 0, e.foto.ancho, e.foto.alto, m.x, foto, lado, lado);
      x.restore();
    }
    const a = e?.foto ? m.x + lado + 26 : m.x + 6, w = m.x + m.w - a, arriba = medio - (titulo + (cuantas - 1) * alto) / 2, zona = datos.zonas.find((z) => z.numero === l.numero);
    const cy = arriba + titulo / 2, linea = (k: number) => arriba + titulo + (k - 0.5) * alto;
    if (l.letra) letraDeLogo(x, a + r, cy, r, l.letra, t);
    else numero(x, a + r, cy, r - 4, l.numero!, zona?.color.hex ?? null, t);
    const b = a + 2 * r + 18;
    x.fillStyle = TINTA;
    ajustar(x, l.nombre, a + w - b, px + 2, 30, (p) => t(700, p));
    x.fillText(cortar(x, l.nombre, a + w - b), b, cy);
    /** Un renglón, con su muestra de color si la lleva. */
    const poner = (texto: string, k: number, color: string, hex: string | null = null) => {
      const c = hex ? a + 66 : a;
      if (hex) muestra(x, a, linea(k) - 17, 52, 34, hex);
      ajustar(x, texto, a + w - c, px - 2, 26, (p) => t(500, p));
      x.fillStyle = color;
      x.fillText(cortar(x, texto, a + w - c), c, linea(k));
    };
    const { hex } = l.color, suColor = hex ? `${l.insumo}: ${l.color.personalizado ? `personalizado ${hex.toUpperCase()}` : l.color.nombre}` : l.color.nombre, [donde, cuanto] = lugarYTamano(l, e, datos);
    if (cuantas === 5) { poner(l.tecnica, 1, TINTA); poner(suColor, 2, TINTA, hex); poner(donde, 3, GRIS); return poner(cuanto, 4, GRIS); }
    poner(`${l.tecnica} · ${suColor}`, 1, TINTA, hex);
    if (cuantas === 4) { poner(donde, 2, GRIS); poner(cuanto, 3, GRIS); } else if (cuantas === 3) poner(l.original ? donde : cuanto, 2, GRIS);
  });
}

/** El tamaño va contra el largo del guante: la app no sabe cuántos centímetros mide el de verdad. */
function lugarYTamano(l: LogoDeFicha, e: { ancho: number; alto: number; zona: string | null } | undefined, { zonas }: DatosFicha): [string, string] {
  const z = zonas.find((q) => q.id === e?.zona), giro = Math.round(l.giro), por = (v: number) => Math.max(1, Math.round(v * 100));
  const chueco = giro ? `, girado ${Math.abs(giro)}° a la ${giro > 0 ? 'derecha' : 'izquierda'}` : '';
  const cuanto = e ? `Mide ${por(e.ancho)} × ${por(e.alto)} % del largo del guante${chueco}` : '';
  return [l.original ? 'Lugar y tamaño estándar' : z ? `Sobre la parte ${z.numero}` : '', cuanto];
}

/* ---------- El guante ---------- */

function lasVistas(x: Ctx2D, f: Ficha, m: Marco, t: Tipo) {
  x.fillStyle = FONDO;
  redondo(x, m.x, m.y, m.w, m.h, 34);
  x.fill();
  const n = f.vistas.length, w = m.w / n, R = n > 3 ? 28 : 33, colorDe = new Map(f.datos.zonas.map((z) => [z.id, z])), letras = new Map(f.datos.logos.flatMap((l) => (l.letra ? [[l.id, l.letra] as const] : [])));
  // Cada parte se numera donde se ve bien, y al menos una vez: donde más se vea.
  const partes = f.vistas.map((v) => loQueSeVe(v.plano)), mejor = new Map<string, number>();
  for (const { id } of f.datos.zonas) partes.forEach((p, i) => { if ((p.get(id) ?? 0) > (partes[mejor.get(id)!]?.get(id) ?? 0)) mejor.set(id, i); });
  f.vistas.forEach((v, i) => {
    const celda: Marco = { x: m.x + i * w + 12, y: m.y + TITULO, w: w - 24, h: m.h - TITULO - 14 };
    const k = Math.min((celda.w - 24) / v.foto.ancho, (celda.h - 8) / v.foto.alto), fw = v.foto.ancho * k, fh = v.foto.alto * k;
    const foto: Marco = { x: celda.x + (celda.w - fw) / 2, y: celda.y + (celda.h - fh) / 2, w: fw, h: fh };
    if (i) { x.fillStyle = '#cdd0d6'; x.fillRect(m.x + i * w - 1, m.y + 34, 2, m.h - 68); }
    const cx = celda.x + celda.w / 2, titulo = v.nombre.toLocaleUpperCase('es');
    t(700, 40);
    const a = x.measureText(titulo).width;
    t(500, 34);
    const b = x.measureText(v.guante).width, izq = cx - (a + 18 + b) / 2;
    x.fillStyle = GRIS;
    x.fillText(v.guante, izq + a + 18, m.y + 54);
    t(700, 40);
    x.fillStyle = TINTA;
    x.fillText(titulo, izq, m.y + 53);
    x.drawImage(v.foto.imagen, 0, 0, v.foto.ancho, v.foto.alto, foto.x, foto.y, foto.w, foto.h);
    const zonas = new Set(f.datos.zonas.filter((z) => seNumera(partes[i]!.get(z.id) ?? 0) || mejor.get(z.id) === i).map((z) => z.id));
    const marcas = ponerMarcas(v.plano, { zonas, logos: new Set(letras.keys()) }, foto, { w: v.foto.ancho, h: v.foto.alto }, celda, R);
    for (const q of marcas) if (q.punta) linea(x, q, q.punta);
    for (const q of marcas) {
      if (q.de === 'logo') letraDeLogo(x, q.x, q.y, R, letras.get(q.id)!, t);
      else numero(x, q.x, q.y, R, colorDe.get(q.id)!.numero, colorDe.get(q.id)!.color.hex, t);
    }
  });
}

function linea(x: Ctx2D, m: Marca, p: { x: number; y: number }) {
  for (const [color, ancho, r] of [['#fff', 11, 14], [TINTA, 5, 9]] as const) {
    x.strokeStyle = x.fillStyle = color;
    x.lineWidth = ancho;
    x.lineCap = 'round';
    x.beginPath();
    x.moveTo(m.x, m.y);
    x.lineTo(p.x, p.y);
    x.stroke();
    x.beginPath();
    x.arc(p.x, p.y, r, 0, Math.PI * 2);
    x.fill();
  }
}

/* ---------- Piezas ---------- */

/** Texto negro o blanco, el que se lea mejor sobre ese color. */
function tintaSobre(hex: string): string {
  const c = (i: number) => { const v = parseInt(hex.slice(i, i + 2), 16) / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
  return c(1) * 0.2126 + c(3) * 0.7152 + c(5) * 0.0722 > 0.18 ? TINTA : '#fff';
}

/** Número de una parte: un círculo de su color. */
function numero(x: Ctx2D, cx: number, cy: number, r: number, n: number, hex: string | null, t: Tipo) {
  const color = hex ?? '#ffffff';
  for (const [c, d] of [[TINTA, 6], ['#fff', 3], [color, -2]] as const) {
    x.fillStyle = c;
    x.beginPath();
    x.arc(cx, cy, r + d, 0, Math.PI * 2);
    x.fill();
  }
  rotulo(x, cx, cy, r, String(n), tintaSobre(color), t);
}

/** Letra de un logo: un cuadro negro, para que no se confunda con una parte. */
function letraDeLogo(x: Ctx2D, cx: number, cy: number, r: number, l: string, t: Tipo) {
  for (const [c, d] of [['#fff', 4], [TINTA, 0]] as const) {
    x.fillStyle = c;
    redondo(x, cx - r - d, cy - r - d, 2 * (r + d), 2 * (r + d), 11 + d);
    x.fill();
  }
  rotulo(x, cx, cy, r, l, '#fff', t);
}

function rotulo(x: Ctx2D, cx: number, cy: number, r: number, texto: string, color: string, t: Tipo) {
  x.fillStyle = color;
  x.textAlign = 'center';
  t(700, Math.round(r * (texto.length > 1 ? 1.18 : 1.32)));
  x.fillText(texto, cx, cy + r * 0.07);
  x.textAlign = 'left';
}

function muestra(x: Ctx2D, a: number, y: number, w: number, h: number, hex: string) {
  redondo(x, a, y, w, h, 10);
  x.fillStyle = hex;
  x.fill();
  x.strokeStyle = 'rgba(16,17,20,0.45)';
  x.lineWidth = 2.5;
  x.stroke();
}
