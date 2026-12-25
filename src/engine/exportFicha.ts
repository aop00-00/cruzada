import type { Plano } from '../engine3d/plano';
import type { ColorDeFicha, DatosFicha, LogoDeFicha } from '../model/ficha';
import { palabras } from '../model/producto';
import { loQueSeVe, ponerMarcas, seNumera, type Marca, type Marco } from './ficha/marcas';
import { ajustar, cortar, enRenglones, redondo } from './ficha/letras';
import { ctx2d, type Ctx2D, type ImagenFuente, type Plataforma, type Superficie } from './types';

/** A4 a 300 dpi. */
export const FICHA = { ancho: 2480, alto: 3508 };

/** Imagen con su tamaño: el motor no sabe de qué está hecha. */
export interface Foto { imagen: ImagenFuente; ancho: number; alto: number }
export interface VistaDeFicha {
  nombre: string;
  /** Cuál de los dos guantes es. Vacío si no es un par. */
  guante: string;
  foto: Foto;
  plano: Plano;
}
export interface Ficha {
  datos: DatosFicha;
  /** De izquierda a derecha. */
  vistas: VistaDeFicha[];
  /** Cada logo visto de cerca, y cuánto mide y dónde está. `espejo`: la foto es del guante izquierdo. */
  logos: Map<string, { foto: Foto | null; ancho: number; alto: number; zona: string | null; espejo: boolean }>;
  /** Los que no salen en las vistas tal como van. La hoja lo dice. */
  sinDibujo?: string[];
  /** Logo blanco del encabezado. */
  marca: Foto | null;
  fecha: Date;
  /** Otra familia para toda la hoja. */
  letra?: string;
}

const M = 100, HUECO = 40;
/** Alto del nombre de cada vista, y de los títulos de la tabla. */
const TITULO = 96, CABEZA = 122, CABEZA_LOGOS = 70;
/** Lo más alto de un renglón de la tabla de partes, y la letra más chica que se lee sin esfuerzo. */
const FILA_MAXIMA = 100, LEGIBLE = 26;
const TINTA = '#000002', GRIS = '#50535a', RAYA = '#d5d7dc', FONDO = '#e3e5e9', TENUE = '#f3f4f6';
const LETRA = '"Hanken Grotesk Variable", system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif', TITULOS = '"Fraunces Suave", Georgia, "Times New Roman", serif';

/** Dibuja la ficha completa, a su tamaño real. */
export function componerFicha(plataforma: Plataforma, f: Ficha): Superficie {
  const hoja = plataforma.crearCanvas(FICHA.ancho, FICHA.alto), x = ctx2d(hoja), letra = f.letra ?? LETRA, titulos = f.letra ?? TITULOS;
  const t: Tipo = (grueso, px) => { x.font = grueso === 'titulo' ? `600 ${px}px ${titulos}` : `${grueso} ${px}px ${letra}`; };
  x.imageSmoothingEnabled = true;
  x.imageSmoothingQuality = 'high';
  x.textBaseline = 'middle';
  x.fillStyle = '#fff';
  x.fillRect(0, 0, FICHA.ancho, FICHA.alto);
  const w = FICHA.ancho - 2 * M, { datos } = f;

  const techo = encabezado(x, f, t);
  // De abajo hacia arriba: lo que sobra es para el guante.
  const pie = notaAlPie(x, f, t), notas = lasNotas(x, datos.notas, pie, t);
  // Las vistas no crecen más que su ancho: el alto que les sobraría es para que la tabla se lea mejor.
  const n = Math.max(1, f.vistas.length), alto = (cols: number) => Math.max(...f.vistas.map((v) => (v.foto.alto / v.foto.ancho) * (w / cols - 48)));
  // Lo que es ancho y se ve por cuatro lados va en dos filas; en una sola saldría a la mitad de su tamaño.
  const alGuante = datos.par || n < 3 ? TITULO + 90 + alto(n) : 2 * TITULO + 1.2 * alto(n), libre = notas - techo - 3 * HUECO - alGuante - CABEZA;
  let FILA = Math.max(78, Math.min(FILA_MAXIMA, Math.floor(libre / datos.zonas.length)));
  const altoTabla = () => CABEZA + datos.zonas.length * FILA, wLogos = w - 1480 - HUECO, lista = (minimo: number) => acomodarLogos(x, f, wLogos, altoTabla() - CABEZA_LOGOS, minimo, t);
  // Con muchos logos la tabla crece, aunque el guante salga un poco más chico: esos renglones se tienen que poder leer.
  let logos = lista(LEGIBLE);
  while (!logos && FILA < FILA_MAXIMA) { FILA = Math.min(FILA_MAXIMA, FILA + 5); logos = lista(LEGIBLE); }
  const tabla = altoTabla(), yTabla = notas - HUECO - tabla;
  lasZonas(x, datos, { x: M, y: yTabla, w: 1480, h: tabla }, FILA, t);
  losLogos(x, f, { x: M + 1480 + HUECO, y: yTabla, w: wLogos, h: tabla }, logos ?? lista(0)!, t);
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

type Tipo = (grueso: number | 'titulo', px: number) => void;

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
  const px = ajustar(x, datos.nombre, cabe, 92, 60, (p) => t('titulo', p));
  let nombre = [datos.nombre];
  if (x.measureText(datos.nombre).width > cabe) { // muy largo: en dos renglones
    for (let p = 52; p >= 44 && (p === 52 || nombre.length > 2); p -= 2) { // si no cabe, primero baja un poco la letra
      t('titulo', p);
      nombre = enRenglones(x, datos.nombre, cabe);
    }
    if (nombre.length > 2) nombre = [nombre[0]!, cortar(x, nombre.slice(1).join(' '), cabe)];
  }
  x.fillStyle = '#fff';
  nombre.forEach((l, i) => x.fillText(l, izq, nombre.length > 1 ? medio - 66 + i * 64 : medio - 30 + (92 - px) / 6));
  t(500, 38);
  x.fillStyle = '#b6b9c0';
  x.fillText(cortar(x, `Ficha para el proveedor · ${datos.molde}`, cabe), izq, medio + (nombre.length > 1 ? 66 : 48));
  return ALTO;
}

/** Devuelve dónde empieza. */
function notaAlPie(x: Ctx2D, { datos, logos }: Ficha, t: Tipo): number {
  t(500, 34);
  const { el, del } = palabras(datos.producto);
  const suyos = datos.logos.filter((l) => logos.has(l.id)), si = (hay: boolean, frase: string) => (hay ? ` ${frase}` : '');
  const texto = `${datos.par ? `Los dos ${datos.producto.nombre}s van iguales, en espejo: los logos se leen derechos en los dos.` : `La derecha y la izquierda son las de quien usa ${el}.`}${si(suyos.some(estaGirado), `El giro es como se ve en la foto de cada logo${datos.par ? `; en el otro ${datos.producto.nombre} va al revés` : ''}.`)}${si(suyos.length > 0, `Las medidas de los logos son ancho × alto, en % del ${datos.par ? 'largo' : 'alto'} ${del}.`)} El tono puede cambiar en cada pantalla: el que manda es el nombre del color.${si(datos.provisional, 'Nombres de color por confirmar con la carta del proveedor.')}`;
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
  t('titulo', 42);
  x.fillStyle = TINTA;
  x.fillText('Notas', M + 36, y + 42);
  t(500, px);
  x.fillStyle = notas ? TINTA : GRIS;
  lineas.slice(0, caben).forEach((l, i) => x.fillText(l, M + 36, y + 72 + (i + 0.5) * px * 1.3));
  return y;
}

/* ---------- Tabla de partes ---------- */

function lasZonas(x: Ctx2D, { zonas, producto }: DatosFicha, m: Marco, FILA: number, t: Tipo) {
  const cols = { zona: 96, material: 655, acabado: 892, color: 1104 }, px = Math.min(42, Math.round(FILA * 0.48));
  t('titulo', 46);
  x.fillStyle = TINTA;
  x.fillText(`Partes ${palabras(producto).del}`, m.x, m.y + 26);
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

type Medida = Omit<NonNullable<ReturnType<Ficha['logos']['get']>>, 'foto'>;
interface Renglon { texto: string; color: string; /** Su muestra, antes del texto. */ hex?: string | null }

/** De más a menos espacio: lo mismo, cada vez en menos renglones. */
const FORMAS: ((d: ReturnType<typeof loQueSeDice>) => Renglon[])[] = [
  (d) => [{ texto: d.tecnica, color: TINTA }, { texto: d.color, color: TINTA, hex: d.hex }, { texto: d.medida, color: TINTA }, { texto: d.lugar, color: GRIS }, { texto: d.giro, color: TINTA }],
  (d) => [{ texto: juntar(d.tecnica, d.color), color: TINTA, hex: d.hex }, { texto: juntar(d.medida, d.lugar), color: GRIS }, { texto: d.giro, color: TINTA }],
  (d) => [{ texto: juntar(d.tecnica, d.color), color: TINTA, hex: d.hex }, { texto: juntar(d.medida, d.lugarCorto, d.giro), color: GRIS }],
  (d) => [{ texto: juntar(d.tecnica, d.color, d.medida, d.lugarCorto, d.giroCorto), color: TINTA, hex: d.hex }],
];
const juntar = (...partes: string[]) => partes.filter(Boolean).join('\u00a0· ');
/** Que no quede un número en un renglón y su unidad en el otro. */
const pegado = (t: string) => t.replaceAll(' ', '\u00a0');
/** Letra y forma más apretada con que se intenta, de la mejor a la última. Todos los logos llevan la misma letra. */
const INTENTOS = [...[36, 34, 32, 30, 28, 26].map((px) => [px, 3] as const), ...[30, 28, 26, 24, 22, 20, 18].map((px) => [px, 4] as const)];
/** Lo que se achica la foto de cada logo para que quepa lo que se dice de él. */
const FOTOS = [1, 0.8, 0.62];
const estaGirado = (l: LogoDeFicha) => !l.original && Math.round(l.giro) !== 0;
/** Alto de un renglón, y del nombre, contra el tamaño de la letra. */
const INTERLINEA = 1.27, NOMBRE = 4;

/** Todo lo que el proveedor necesita de un logo. El tamaño va contra el largo del guante, o el alto de lo demás: la app no sabe cuántos centímetros mide el de verdad. */
function loQueSeDice(l: LogoDeFicha, e: Medida | undefined, { zonas }: DatosFicha) {
  const { hex } = l.color, z = zonas.find((q) => q.id === e?.zona), por = (v: number) => Math.max(1, Math.round(v * 100)), giro = e && estaGirado(l) ? Math.round(e.espejo ? -l.giro : l.giro) : 0, falta = 'Falta su tamaño y su lugar', rumbo = pegado(`${Math.abs(giro)}° a la ${giro > 0 ? 'derecha' : 'izquierda'}`);
  return {
    tecnica: l.tecnica, hex, color: hex ? `${l.insumo}: ${l.color.personalizado ? `personalizado ${hex.toUpperCase()}` : l.color.nombre}` : l.color.nombre,
    medida: e ? pegado(`${por(e.ancho)} × ${por(e.alto)} %`) : '',
    lugar: l.original ? 'Lugar y tamaño estándar' : !e ? falta : z ? `Sobre la parte ${z.numero}` : '', lugarCorto: l.original ? 'estándar' : !e ? falta : z ? pegado(`parte ${z.numero}`) : '',
    giro: giro ? `Girado ${rumbo}` : '', giroCorto: giro ? rumbo : '',
  };
}

interface Acomodo {
  /** Alto de cada fila, lado de la foto y radio de la marca. */
  filas: number[]; lado: number; r: number;
  partes: { l: LogoDeFicha; foto: Foto | null; /** Dónde empieza su texto. */ a: number; px: number; nombre: string[]; lineas: (Renglon & { partido: string[] })[]; cabeza: number; alto: number }[];
}

/**
 * Cómo se reparte la lista en ese alto, con la letra más grande que se pueda y nunca más chica que `minimo`. Todas las filas miden lo mismo si
 * así cabe todo; si no, cada una lo que necesita. Nada se corta: lo que no cabe a lo ancho, baja. Null si no cabe.
 */
function acomodarLogos(x: Ctx2D, { datos, logos }: Ficha, w: number, alto: number, minimo: number, t: Tipo): Acomodo | null {
  const n = datos.logos.length, pareja = Math.min(310, alto / Math.max(1, n));
  let ultimo: Acomodo | null = null;
  for (const [px, formas] of INTENTOS) {
    if (px < minimo) break;
    for (const k of FOTOS) {
      const lado = Math.min(226, (pareja - 16) * k), r = lado < 134 ? 19 : 26;
      const opciones = datos.logos.map((l) => {
        const e = logos.get(l.id), a = e?.foto ? lado + 26 : 6, dice = loQueSeDice(l, e, datos);
        t(700, px + NOMBRE);
        const nombre = enRenglones(x, l.nombre, w - a - 2 * r - 18), cabeza = Math.max(nombre.length * (px + NOMBRE) * INTERLINEA, 2 * r + 8); // la letra que lo marca es más alta que un renglón
        t(500, px);
        return FORMAS.slice(0, formas).map((forma) => {
          const lineas = forma(dice).filter((q) => q.texto).map((q) => ({ ...q, partido: enRenglones(x, q.texto, w - a - (q.hex ? px * 1.9 : 0)) }));
          return { l, foto: e?.foto ?? null, a, px, nombre, lineas, cabeza, alto: cabeza + lineas.reduce((s, q) => s + q.partido.length, 0) * px * INTERLINEA };
        });
      });
      const chica = opciones.map((o) => o.reduce((m, q) => (q.alto < m.alto ? q : m))), holgada = opciones.map((o, i) => o.find((q) => q.alto <= pareja - 6) ?? chica[i]!);
      if (holgada.every((q) => q.alto <= pareja - 6)) return { partes: holgada, filas: holgada.map(() => pareja), lado, r };
      for (const partes of [holgada, chica]) {
        const pide = partes.map((q) => Math.max(q.alto + 12, q.foto ? lado + 12 : 0)), sobra = alto - pide.reduce((s, q) => s + q, 0);
        if (sobra >= 0) return { partes, filas: pide.map((q) => q + sobra / n), lado, r };
        ultimo = { partes, filas: pide.map((q) => (q * alto) / (alto - sobra)), lado, r };
      }
    }
  }
  return minimo ? null : ultimo;
}

function losLogos(x: Ctx2D, { datos }: Ficha, m: Marco, { partes, filas, lado, r }: Acomodo, t: Tipo) {
  t('titulo', 46);
  x.fillStyle = TINTA;
  x.fillText('Logos y textos', m.x, m.y + 26);
  let y = m.y + CABEZA_LOGOS;
  if (!partes.length) {
    t(500, 36);
    x.fillStyle = GRIS;
    return x.fillText('Sin logos.', m.x, y + 30);
  }
  partes.forEach(({ l, foto, a: izq, px, nombre, lineas, cabeza, alto }, i) => {
    const a = m.x + izq, medio = y + filas[i]! / 2, zona = datos.zonas.find((z) => z.numero === l.numero);
    x.fillStyle = RAYA;
    x.fillRect(m.x, y - 1, m.w, 2);
    if (foto) {
      x.save();
      redondo(x, m.x, medio - lado / 2, lado, lado, 16);
      x.clip();
      x.fillStyle = FONDO;
      x.fillRect(m.x, medio - lado / 2, lado, lado);
      x.drawImage(foto.imagen, 0, 0, foto.ancho, foto.alto, m.x, medio - lado / 2, lado, lado);
      x.restore();
    }
    const deNombre = (px + NOMBRE) * INTERLINEA, deLinea = px * INTERLINEA, arriba = medio - alto / 2, cy = arriba + (cabeza - (nombre.length - 1) * deNombre) / 2;
    if (l.letra) letraDeLogo(x, a + r, cy, r, l.letra, t);
    else numero(x, a + r, cy, r - 4, l.numero!, zona?.color.hex ?? null, t);
    x.fillStyle = TINTA;
    t(700, px + NOMBRE);
    nombre.forEach((s, k) => x.fillText(s, a + 2 * r + 18, cy + k * deNombre));
    let en = arriba + cabeza + deLinea / 2;
    for (const q of lineas) {
      if (q.hex) muestra(x, a, en - px * 0.46, px * 1.5, px * 0.92, q.hex);
      t(500, px);
      x.fillStyle = q.color;
      for (const s of q.partido) { x.fillText(s, a + (q.hex ? px * 1.9 : 0), en); en += deLinea; }
    }
    y += filas[i]!;
  });
}

/* ---------- Las vistas ---------- */

function lasVistas(x: Ctx2D, f: Ficha, m: Marco, t: Tipo) {
  x.fillStyle = FONDO;
  redondo(x, m.x, m.y, m.w, m.h, 34);
  x.fill();
  const n = f.vistas.length, cols = columnas(f, m), filas = Math.ceil(n / cols), w = m.w / cols, R = cols > 3 ? 28 : 33, colorDe = new Map(f.datos.zonas.map((z) => [z.id, z])), letras = new Map(f.datos.logos.flatMap((l) => (l.letra ? [[l.id, l.letra] as const] : [])));
  // Cada parte se numera donde se ve bien, y al menos una vez: donde más se vea. Si no es un par, lo que en una vista apenas asoma se queda en la otra.
  const partes = f.vistas.map((v) => loQueSeVe(v.plano)), mejor = new Map<string, number>();
  for (const { id } of f.datos.zonas) partes.forEach((p, i) => { if ((p.get(id) ?? 0) > (partes[mejor.get(id)!]?.get(id) ?? 0)) mejor.set(id, i); });
  // Lo que no sale en ningún lado se dice: el proveedor no tiene cómo saber que falta.
  const perdidos = f.datos.logos.filter((l) => f.sinDibujo?.includes(l.id)), sinVer = f.datos.zonas.filter((z) => !mejor.has(z.id) || perdidos.some((l) => l.numero === z.numero)).map((z) => String(z.numero)), sinLetra = perdidos.flatMap((l) => l.letra ?? []);
  const AVISO = sinVer.length + sinLetra.length ? 52 : 0, varios = (uno: string, muchos: string, q: string[]) => (q.length ? [`${q.length > 1 ? muchos : uno} ${new Intl.ListFormat('es-MX').format(q)}`] : []);
  if (AVISO) {
    t(600, 34);
    x.fillStyle = TINTA;
    x.textAlign = 'center';
    x.fillText(`Este dibujo no enseña cómo ${sinVer.length + sinLetra.length > 1 ? 'van' : 'va'} ${[...varios('el logo', 'los logos', sinLetra), ...varios('la parte', 'las partes', sinVer)].join(' ni ')}.`, m.x + m.w / 2, m.y + m.h - 40);
    x.textAlign = 'left';
  }
  f.vistas.forEach((v, i) => {
    const col = i % cols, h = (m.h - AVISO) / filas, techo = m.y + Math.floor(i / cols) * h, solas = i - col + cols > n ? ((cols - (n % cols)) * w) / 2 : 0; // las que no llenan su fila van al centro
    const celda: Marco = { x: m.x + solas + col * w + 12, y: techo + TITULO, w: w - 24, h: h - TITULO - 14 };
    const k = Math.min((celda.w - 24) / v.foto.ancho, (celda.h - 8) / v.foto.alto), fw = v.foto.ancho * k, fh = v.foto.alto * k;
    const foto: Marco = { x: celda.x + (celda.w - fw) / 2, y: celda.y + (celda.h - fh) / 2, w: fw, h: fh };
    x.fillStyle = '#cdd0d6';
    if (col) x.fillRect(m.x + solas + col * w - 1, techo + 34, 2, h - 68);
    else if (i) x.fillRect(m.x + 34, techo - 1, m.w - 68, 2);
    const cx = celda.x + celda.w / 2, titulo = v.nombre.toLocaleUpperCase('es');
    t(700, 40);
    const a = x.measureText(titulo).width;
    t(500, 34);
    const b = x.measureText(v.guante).width, izq = cx - (a + (f.datos.par ? 18 : 0) + b) / 2;
    x.fillStyle = GRIS;
    x.fillText(v.guante, izq + a + 18, techo + 54);
    t(700, 40);
    x.fillStyle = TINTA;
    x.fillText(titulo, izq, techo + 53);
    x.drawImage(v.foto.imagen, 0, 0, v.foto.ancho, v.foto.alto, foto.x, foto.y, foto.w, foto.h);
    const zonas = new Set(f.datos.zonas.filter((z) => seNumera(partes[i]!.get(z.id) ?? 0, f.datos.par ? 0 : partes[mejor.get(z.id)!]?.get(z.id)) || mejor.get(z.id) === i).map((z) => z.id));
    const marcas = ponerMarcas(v.plano, { zonas, logos: new Set(letras.keys()) }, foto, { w: v.foto.ancho, h: v.foto.alto }, celda, R, f.datos.par);
    for (const q of marcas) if (q.punta) linea(x, q, q.punta);
    for (const q of marcas) {
      if (q.de === 'logo') letraDeLogo(x, q.x, q.y, R, letras.get(q.id)!, t);
      else numero(x, q.x, q.y, R, colorDe.get(q.id)!.numero, colorDe.get(q.id)!.color.hex, t);
    }
  });
}

/** En cuántas columnas salen más grandes; si da igual, las que llenan mejor sus filas (cuatro van de dos en dos, no tres y una). El par va siempre en una fila. */
function columnas({ datos, vistas }: Ficha, m: Marco): number {
  const n = Math.max(1, vistas.length);
  if (datos.par) return n;
  const cabe = (cols: number) => Math.min(...vistas.map((v) => Math.min((m.w / cols - 48) / v.foto.ancho, (m.h / Math.ceil(n / cols) - TITULO - 22) / v.foto.alto)));
  let mejor = n;
  for (let c = n - 1; c >= 1; c--) if (cabe(c) > cabe(mejor) * (Math.ceil(n / c) === Math.ceil(n / mejor) ? 0.97 : 1.05)) mejor = c;
  return mejor;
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
