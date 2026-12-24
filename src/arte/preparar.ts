import type { Dibujo } from '../engine3d/tipos';
import { luz } from './colores';
import { cajaVisible, extender, recortar, redimensionar } from './dibujo';
import { fondoLiso, quitarFondo } from './fondo';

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

/** Quita el fondo, recorta lo que sobra y le da tamaño al dibujo. Sin `fondo`, decide: uno claro se quita solo. */
export function preparar(d: Dibujo, reglas: ReglasDeTamano, fondo?: Fondo | null): Preparado {
  const liso = fondoLiso(d);
  let hecho: Fondo | null = liso && (fondo ?? (luz(liso) > 0.88 ? 'orilla' : 'dejar')), limpio = d;
  if (liso && hecho && hecho !== 'dejar') {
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
  return { color: extender(aLado(k)), chico: aLado(Math.min(1, CHICO / Math.max(W, H))), medida: [W * u, H * u], fondo: hecho };
}
