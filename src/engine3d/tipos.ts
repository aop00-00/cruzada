/** Tipos del motor 3D. No depende de React ni del store: se puede llevar tal cual al sitio público. */

export type TipoPieza = 'piel' | 'vivo' | 'satin' | 'agujeta' | 'calcomania' | 'hule' | 'hilo' | 'orificio';

export interface Pieza3D {
  /** Zona a la que pertenece. Sin zona = pieza fija (hilo, óvalo, orificios). */
  zona?: string;
  tipo: TipoPieza;
  /** Color de las piezas fijas. */
  color?: string;
  /** Textura con transparencia (calcomanías) o de relieve (óvalo). */
  textura?: string;
}

export interface Vista3D {
  id: string;
  nombre: string;
  /** Qué guante del par se muestra al centro. */
  guante: 'izquierdo' | 'derecho' | 'par';
  /** Giro en grados respecto a la cara principal de cada guante. */
  giro: number;
  inclinacion: number;
}

export interface Modelo3D {
  glb: string;
  /** Rectángulo x0, x1, y0, y1 (unidades del modelo) que cubren los mapas de piel. */
  ventana: [number, number, number, number];
  pielFrente: string;
  pielAtras: string;
  grano: string;
  trenza: string;
  piezas: Record<string, Pieza3D>;
  vistas: Vista3D[];
}

/** Propiedades físicas de un acabado. */
export interface Superficie {
  rugosidad: number;
  metal: number;
  /** Capa de barniz transparente (0-1) y qué tan pulida está. */
  barniz: number;
  rugosidadBarniz: number;
  /** Reflejo suave de tela o piel satinada en los bordes. */
  lustre: number;
  /** Cuánto se nota el grano de la piel. */
  relieve: number;
}

export interface EstiloZona3D {
  color: string;
  superficie: Superficie;
}
export type EstilosZonas3D = Record<string, EstiloZona3D>;
