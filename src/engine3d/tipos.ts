/** Tipos del motor 3D. No depende de React ni del store: se puede llevar tal cual al sitio público. */

/** `vivo`: piel que no recibe logos. `tela`: resorte y correas. `herraje`: hebillas. */
export type TipoPieza = 'piel' | 'vivo' | 'satin' | 'agujeta' | 'hule' | 'hilo' | 'orificio' | 'tela' | 'herraje';

export interface Pieza3D {
  /** Zona a la que pertenece. Sin zona = pieza fija (hilo, óvalo, orificios). */
  zona?: string;
  tipo: TipoPieza;
  /** Color de las piezas fijas. */
  color?: string;
  /** Textura propia de la pieza: el óvalo de hule, o el tejido de una tela (RG normal, B altura). */
  textura?: string;
  /** Tela: cuántas veces se repite su textura en cada unidad. */
  escalaTextura?: number;
  /** De 0 a 1: cuánto brilla como vivo pulido, con un reflejo angosto de su mismo tono. En mate no se nota. Sólo si el producto trae su estudio. */
  pulido?: number;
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

/** Logo que se puede mover por la piel. Medidas en unidades del modelo; en un par, del guante derecho. */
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

/** De qué pieza se habla: una del par, o la única. */
export type Lado = 'izquierdo' | 'derecho' | 'unico';

export interface Vista3D {
  id: string;
  nombre: string;
  /** Qué guante del par se muestra al centro, o `unico` si el producto es una sola pieza. */
  guante: Lado | 'par';
  /** Giro en grados respecto a la cara principal de cada guante. En una sola pieza, 0 es de frente y 180, por atrás. */
  giro: number;
  inclinacion: number;
}

/** Caja de luz suave que mira al producto. Unidades del modelo, con el producto en el origen: `x` a la derecha de la cámara, `z` hacia ella. */
export interface CajaDeLuz {
  nombre: string;
  lugar: Vec3;
  /** Ancho y alto. */
  medida: [number, number];
  intensidad: number;
}

/** La luz propia de un producto. Se queda quieta: gira el producto, como en una mesa de fotos. */
export interface Estudio3D {
  /** Luz pareja de alrededor: la del piso, la del horizonte y la del techo. */
  fondo: Vec3;
  cajas: CajaDeLuz[];
  /** Qué parte de cada caja, de la orilla hacia adentro, se va apagando (0 a 1). */
  orilla: number;
  /** Fuerza de la lámpara principal, la que marca el volumen en los colores claros. */
  clave: number;
  /** Cuánto se multiplica la luz sobre el color, sin tocar los brillos: con las cajas a la fuerza que pide lo negro, lo blanco saldría gris. */
  difusa: number;
  /** Luz que un color claro recibe como mínimo, en cualquier giro: lo blanco sigue blanco del lado de la sombra. No cambia los brillos ni aclara lo negro. */
  claros: number;
  /** Cuánto apagan los brillos las sombras horneadas: 1, del todo; menos, para que lo negro no se vaya a negro puro en los pliegues. */
  sombra: number;
  /** Luz propia del pigmento en un negro metálico: sin ella no tendría qué reflejar y se vería como charol. */
  metalNegro: number;
}

export interface Modelo3D {
  glb: string;
  /** Rectángulo x0, x1, y0, y1 (unidades del modelo) que cubren los mapas de piel. */
  ventana: [number, number, number, number];
  pielFrente: string;
  pielAtras: string;
  /** El relieve de la piel visto de lado, desde -x y desde +x, y el rectángulo z0, z1, y0, y1 que cubre. */
  pielDerecha?: string;
  pielIzquierda?: string;
  ventanaLados?: [number, number, number, number];
  grano: string;
  trenza: string;
  piezas: Record<string, Pieza3D>;
  logos: Record<string, Logo3D>;
  aplicaciones: Aplicacion3D[];
  vistas: Vista3D[];
  /** Lo que debe caber en pantalla en cualquier giro. Sin él, las medidas del guante. */
  encuadre?: { centro: [number, number]; alto: number; ancho: number };
  /** Sin él, el estudio del guante. */
  estudio?: Estudio3D;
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
