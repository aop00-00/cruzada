import type { Dibujo } from '../engine3d/tipos';
import { cajaVisible, extender, recortar, redimensionar, VISIBLE } from './dibujo';
import { fondoLiso, quitarFondo, type Color } from './fondo';
import { elegirTinta, pintarTono, type Tono } from './tono';

/** Qué hacer con el fondo liso de una imagen: dejarlo, quitar el de alrededor, o también el encerrado en los huecos. */
export type Fondo = 'dejar' | 'orilla' | 'todo';

/** Tamaño de un logo recién puesto, en unidades del modelo. */
export interface ReglasDeTamano {
  /** Raíz del área: uno ancho y uno alto ocupan lo mismo. */
  tamano: number;
  /** Lo más largo que puede ser de fábrica. */
  largo: number;
}

export interface Preparado {
  color: Dibujo;
  /** El mismo dibujo, para las listas. */
  chico: Dibujo;
  /** Cómo se pinta con una sola tinta, y así para las listas. Null si ya es de un solo color. */
  tono: Tono | null;
  chicoTono: Dibujo | null;
  medida: [number, number];
  /** Lo que se hizo con el fondo. Null: la imagen no trae un fondo que se pueda quitar. */
  fondo: Fondo | null;
}

/** Aire alrededor del dibujo, en unidades: los hilos y la sombra salen un poco de la orilla. */
const AIRE = 0.04;
/** Tope de la textura de color. */
const AREA = 1024 * 1024, LADO = 2048;
/** Lado mayor en las listas. */
const CHICO = 144;

export class ErrorDeImagen extends Error {
  override name = 'ErrorDeImagen';
}

/**
 * Una imagen que viene toda a medias (una marca de agua) se lleva a opaca: no hay hilo ni tinta a medias.
 * Si trae partes opacas se queda como está; esas partes a medias son sombras o transparencias del dibujo.
 */
export function opaca(d: Dibujo): Dibujo {
  const { datos } = d, cuantos = new Uint32Array(256);
  for (let p = 3; p < datos.length; p += 4) cuantos[datos[p]!]!++;
  const visibles = cuantos.reduce((s, n, a) => (a > VISIBLE ? s + n : s), 0);
  let tope = 255;
  for (let suma = cuantos[tope]!; suma < visibles * 0.005; suma += cuantos[tope]!) tope--; // unos cuantos píxeles sueltos no cuentan
  if (!visibles || tope > 250) return d;
  const s = Uint8Array.from(datos);
  for (let p = 3; p < s.length; p += 4) s[p] = Math.min(255, Math.round((s[p]! * 255) / tope));
  return { ...d, datos: s };
}

/** De aquí para arriba, los tres canales: el papel blanco de una foto con poca luz sale algo gris. */
const PAPEL = 214;

/** Color del fondo y qué hacer con él. Si no se ha decidido (`pedido`), uno blanco se quita solo. */
export function decidirFondo(d: Dibujo, pedido?: Fondo | null): { liso: Color | null; fondo: Fondo | null } {
  const f = fondoLiso(d);
  return { liso: f && f.color, fondo: f && (pedido ?? (f.seguro && Math.min(...f.color) >= PAPEL ? 'orilla' : 'dejar')) };
}

/** Quita el fondo, recorta lo que sobra y le da tamaño al dibujo. */
export function preparar(original: Dibujo, reglas: ReglasDeTamano, pedido?: Fondo | null): Preparado {
  const d = opaca(original), { liso, fondo } = decidirFondo(d, pedido);
  let hecho = fondo, limpio = d;
  if (liso && hecho !== 'dejar') {
    limpio = quitarFondo(d, liso, hecho === 'todo');
    // Un logo del mismo color que su fondo desaparecería completo.
    if (!cajaVisible(limpio)) {
      limpio = d;
      hecho = 'dejar';
    }
  }
  const caja = cajaVisible(limpio);
  if (!caja) throw new ErrorDeImagen('La imagen está vacía: todo es transparente.');
  const [x, y, w, h] = caja;
  const u = Math.min(reglas.tamano / Math.sqrt(w * h), reglas.largo / Math.max(w, h)); // unidades por píxel
  const m = Math.ceil(AIRE / u), W = w + 2 * m, H = h + 2 * m;
  const k = Math.min(1, LADO / Math.max(W, H), Math.sqrt(AREA / (W * H)));
  const recorte = recortar(limpio, x - m, y - m, W, H), aLado = (f: number) => redimensionar(recorte, Math.max(4, Math.round(W * f)), Math.max(4, Math.round(H * f)));
  const aTope = (lado: number) => aLado(Math.min(1, lado / Math.max(W, H))), chico = aTope(CHICO);
  const medio = aTope(CHICO * 2), tono = elegirTinta(medio), chicoTono = tono && redimensionar(pintarTono(medio, tono, 0.5), chico.ancho, chico.alto);
  return { color: extender(aLado(k)), chico, tono, chicoTono, medida: [W * u, H * u], fondo: hecho };
}
