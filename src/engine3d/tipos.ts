/** Tipos del motor 3D. No depende de React ni del store: se puede llevar tal cual al sitio público. */

export type TipoPieza = 'piel' | 'vivo' | 'satin' | 'agujeta' | 'hule' | 'hilo' | 'orificio';

export interface Pieza3D {
  /** Zona a la que pertenece. Sin zona = pieza fija (hilo, óvalo, orificios). */
  zona?: string;
  tipo: TipoPieza;
  /** Color de las piezas fijas. */
  color?: string;
  /** Textura propia de la pieza (óvalo de hule). */
  textura?: string;
}

export type Vec3 = [number, number, number];

/** Cómo se construye un logo sobre la piel. */
export type Tecnica = 'plano' | 'bordado' | 'hule' | 'grabado';

/** Aplicación elegible para un logo (impreso, bordado, hule…). */
export interface Aplicacion3D {
  id: string;
  nombre: string;
  detalle: string;
  tecnica: Tecnica;
  superficie: Superficie;
}

export interface CapaLogo3D {
  /** RGBA. Con zona, el alfa es la máscara y el color lo pone la zona; sin zona, los colores son los de la imagen. */
  textura: string;
  zona?: string;
}

/** Logo que se puede mover por la piel del guante. Medidas en unidades del modelo, guante derecho. */
export interface Logo3D {
  nombre: string;
  capas: CapaLogo3D[];
  /** R: distancia al borde exterior (0.5 = borde). G: altura interior, para dar volumen. */
  relieve: string;
  /** Hilos del bordado. RG: normal. B: altura del hilo. */
  puntadas: string;
  /** Lugar original: punto sobre la piel, hacia dónde mira y ancho × alto a escala 1. */
  centro: Vec3;
  eje: Vec3;
  medida: [number, number];
  aplicacion: string;
  /** Pieza con volumen real que se usa con la técnica «hule». */
  malla?: string;
  /** Escala mínima y máxima. */
  escala: [number, number];
}

/** Imagen en memoria: RGBA sin premultiplicar, filas de arriba hacia abajo. */
export interface Dibujo {
  ancho: number;
  alto: number;
  datos: Uint8Array;
}

/** Logo o texto que no viene con el modelo: lo pone quien diseña. */
export interface ArteLogo {
  /** Cambia si cambia el dibujo, y sólo entonces. */
  clave: string;
  /** Ancho × alto a escala 1, en unidades del modelo. */
  medida: [number, number];
  escala: [number, number];
  color: Dibujo;
  /** Calado, para hacerlo de un solo color: transparente donde debe verse la piel. Null si ya es de uno solo. */
  unTono: (() => Promise<Dibujo>) | null;
  /** Se calculan hasta que una aplicación los necesita: del dibujo completo, o del calado. */
  relieve(calado: boolean): Promise<Dibujo>;
  bordado(calado: boolean): Promise<{ puntadas: Dibujo; color: Dibujo }>;
}

/** Lugar de un logo: punto sobre la piel, dirección de la que se proyecta, escala y giro en grados (horario visto de frente). */
export interface PoseLogo {
  centro: Vec3;
  eje: Vec3;
  escala: number;
  giro: number;
}

export interface EstiloLogo3D {
  pose: PoseLogo;
  aplicacion: Aplicacion3D;
  /** Color de cada capa; null = los colores de su imagen. */
  colores: (string | null)[];
  /** Dibujo de un logo que no viene con el modelo. */
  arte?: ArteLogo;
}
export type EstilosLogos3D = Record<string, EstiloLogo3D>;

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
  logos: Record<string, Logo3D>;
  aplicaciones: Aplicacion3D[];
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
