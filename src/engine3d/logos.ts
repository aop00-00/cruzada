import {
  BufferAttribute, BufferGeometry, Color, DataTexture, DynamicDrawUsage, LinearFilter, LinearMipmapLinearFilter, Mesh, MeshPhysicalMaterial, NoColorSpace, SRGBColorSpace,
  Vector2, Vector3, Vector4, type Group, type Texture,
} from 'three';
import { CapaDelLogo } from './capa';
import { aLogo, curvaturaDe, dot, marcoDe, por, suma, type Marco } from './colocacion';
import { colorDePiel, constantesDeLados, DECL_LADOS, FRAG_OCLUSION, fragPiel, uniformesDeLados, type TexturasPiel } from './materiales';
import { SuperficiePiel, type DatosPiel } from './superficie';
import type { ArteLogo, Dibujo, EstiloLogo3D, EstilosLogos3D, EstilosZonas3D, Modelo3D, PoseLogo, Tecnica, Vec3 } from './tipos';

/** Piel completa en una sola malla: sirve para buscar puntos y para dibujar los logos encima. */
export interface PielUnida extends DatosPiel {
  /** Cuatro bytes por vértice: sombra horneada, índice de la zona en `zonas`, y dos libres. */
  ao: Uint8Array;
  zonas: string[];
}

/** Lo que hace falta saber de un logo para moverlo, sea del modelo o de quien diseña. */
export interface DatosLogo {
  /** Ancho × alto a escala 1. */
  medida: [number, number];
  escala: [number, number];
  /** Lugar de fábrica; null si no tiene. */
  base: { centro: Vec3; eje: Vec3 } | null;
  /** Zona que le da color. */
  zona: string | null;
  /** Pieza con volumen real que usa con la técnica «hule». */
  malla?: string;
}

/** Desde qué tan lejos se busca la piel debajo de un punto del logo (unidades del guante). */
const SOBRE_LA_PIEL = 1.5;
/** Franja del borde del puño que tapa el vivo. */
const ORILLA = 0.5;
/** Margen alrededor del logo para la sombra de contacto y el marco de selección (unidades). */
const MARGEN = 0.42;
const MARCO = 0.14;

/** Volumen de cada técnica: ancho y pendiente del borde, altura interior, hilo, sombra al pie, arrugas que se notan. */
const VOLUMEN: Record<Tecnica, { ancho: number; borde: number; interior: number; hilo: number; sombra: number; arrugas: number }> = {
  plano: { ancho: 0.02, borde: 0, interior: 0, hilo: 0, sombra: 0, arrugas: 1 },
  bordado: { ancho: 0.05, borde: 0.75, interior: 0, hilo: 1, sombra: 0.5, arrugas: 0.45 },
  hule: { ancho: 0.075, borde: 1.25, interior: 0.03, hilo: 0, sombra: 0.6, arrugas: 0.3 },
  grabado: { ancho: 0.06, borde: -0.95, interior: 0.024, hilo: 0, sombra: 0, arrugas: 1 },
};

const VERT_DECL = /* glsl */ `
attribute vec4 aAO; // r: sombra horneada, g: índice de zona
varying vec3 vObjP;
varying vec3 vObjN;
varying float vAO;
varying float vZona;
varying float vEspejo;
`;

const FRAG_DECL = /* glsl */ `
uniform mat3 normalMatrix;
uniform sampler2D uFrente;
uniform sampler2D uAtras;
uniform sampler2D uGrano;
uniform vec4 uVentana;
uniform float uRelieve;
uniform sampler2D uCapa0;
uniform sampler2D uCapa1;
uniform sampler2D uRel;
uniform sampler2D uPuntadas;
uniform vec4 uColor0;      // a = 1: la capa toma este color
uniform vec4 uColor1;
uniform vec3 uCentro;
uniform vec3 uT;
uniform vec3 uB;
uniform vec3 uN;
uniform vec2 uMedida;      // ya escalada
uniform float uEscala;
uniform float uCurva;
uniform float uCuerpo;     // 0 = sólo sombra (el cuerpo es una malla aparte)
uniform vec4 uBorde;       // ancho, pendiente, altura interior, hilo
uniform float uSombra;
uniform float uArrugas;
uniform float uGrabado;
uniform vec2 uReflejo;     // brillo de lámpara: x en metal, y en película transparente
uniform vec3 uZonaColor[ZONAS];
uniform vec3 uZonaSup[ZONAS]; // rugosidad, metal, relieve
uniform float uMarco;
varying vec3 vObjP;
varying vec3 vObjN;
varying float vAO;
varying float vZona;
varying float vEspejo;
float cavidad = 1.0;
float altoGrano = 0.0;
float cubre = 0.0;
float sombraPie = 0.0;
vec2 pLogo;
vec3 tintaLogo = vec3(0.0);
vec2 pendiente = vec2(0.0);

// Igual que aLogo() en colocacion.ts: largo de arco sobre la piel, no proyección plana.
vec2 enLogo(vec3 p) {
  vec3 d = p - uCentro;
  vec2 q = vec2(dot(d, uT), dot(d, uB));
  float L = max(length(d), 1e-5);
  float s = clamp(abs(dot(d, uN)) / L, 1e-4, 0.9999);
  float r = length(q);
  vec2 arco = (r > 1e-5 ? q / r : vec2(1.0, 0.0)) * L * asin(s) / s;
  vec2 v = mix(q, arco, uCurva);
  v.x *= vEspejo; // en el guante izquierdo el dibujo se voltea para que se lea derecho
  return v;
}
`;

/**
 * El anillo de piel alrededor del óvalo de hule, como en las fotos: el óvalo va hundido, la piel hace un borde y afuera corre la costura.
 * Se dibuja con la misma piel, inclinada, así que sigue al óvalo a donde vaya. Sólo en productos con su estudio.
 */
const DECL_ANILLO = /* glsl */ `
uniform vec4 uAnillo; // puntadas en la vuelta (0 = sin anillo), y tres términos para repartirlas parejas

/** De un punto a la elipse: distancia (afuera, positiva), ángulo, y hacia dónde queda afuera. */
vec4 aElipse(vec2 q, vec2 ab) {
  vec2 p = abs(q), t = vec2(0.70710678);
  for (int i = 0; i < 3; i++) {
    vec2 e = vec2(ab.x * ab.x - ab.y * ab.y, ab.y * ab.y - ab.x * ab.x) * t * t * t / ab;
    vec2 r = ab * t - e, d = p - e;
    t = clamp((d * length(r) / max(length(d), 1e-5) + e) / ab, 0.0, 1.0);
    t /= length(t);
  }
  vec2 s = vec2(q.x < 0.0 ? -1.0 : 1.0, q.y < 0.0 ? -1.0 : 1.0);
  return vec4(length(p - ab * t) * sign(length(p / ab) - 1.0), atan(t.y * s.y, t.x * s.x), normalize(t / ab) * s);
}
`;

const FRAG_ANILLO = /* glsl */ `
  if (uAnillo.x > 0.0) {
    vec4 el = aElipse(pLogo, uMedida * 0.5);
    float x = el.x / uEscala, px = fwidth(x);
    // Perfil: baja al pie del óvalo, sube al borde, cae al surco de la costura y regresa a la piel.
    float sube = 1.0 - smoothstep(0.0, 0.055, x), cae = smoothstep(0.055, 0.095, x) * (1.0 - smoothstep(0.125, 0.15, x)), regresa = smoothstep(0.15, 0.17, x) * (1.0 - smoothstep(0.17, 0.27, x));
    float s = el.y + uAnillo.y * sin(2.0 * el.y) + uAnillo.z * sin(4.0 * el.y) + uAnillo.w * sin(6.0 * el.y);
    float vez = abs(fract(s * uAnillo.x / 6.28318531) - 0.5) * 2.0; // 0 a media puntada, 1 en el hoyo
    float lejos = smoothstep(0.02, 0.05, px); // de lejos las puntadas no caben en un pixel: queda el surco
    float hilo = (1.0 - smoothstep(0.62, 0.74, vez)) * (1.0 - smoothstep(0.014, 0.026, abs(x - 0.15))) * (1.0 - lejos);
    pendiente = el.zw * (0.9 * sube - 1.1 * cae + 0.45 * regresa) * (1.0 - hilo) + el.zw * hilo * clamp((x - 0.15) / 0.02, -1.0, 1.0) * -0.8;
    float surco = 1.0 - smoothstep(0.0, 0.045, abs(x - 0.15));
    cavidad = 1.0 - 0.34 * surco * (1.0 - 0.7 * hilo) - 0.4 * (1.0 - smoothstep(0.0, 0.03, x));
    tinta = uZonaColor[int(vZona + 0.5)];
    tinta += 0.03 * hilo * max(0.0, 1.0 - 4.0 * max(tinta.r, max(tinta.g, tinta.b))); // el hilo brilla: en piel negra se ve gris
    cubre = (1.0 - smoothstep(0.24, 0.32, x)) * deFrente;
  }
`;

const fragColor = (anillo: string) => /* glsl */ `
{
  pLogo = enLogo(vObjP);
  vec2 uvL = pLogo / uMedida + 0.5;
  vec4 c0 = texture2D(uCapa0, uvL), c1 = texture2D(uCapa1, uvL);
  vec3 rel = texture2D(uRel, uvL).xyz;
  vec2 fuera = abs(uvL - 0.5) * 2.0;
  float deFrente = step(-0.2, dot(vObjN, uN)); // no pasa al otro lado del guante
  float dentro = step(max(fuera.x, fuera.y), 1.0) * deFrente;
  vec3 t0 = mix(c0.rgb, uColor0.rgb, uColor0.a), t1 = mix(c1.rgb, uColor1.rgb, uColor1.a);
  float a1 = c1.a, a0 = c0.a * (1.0 - a1);
  cubre = (a0 + a1) * dentro;
  vec3 tinta = (t0 * a0 + t1 * a1) / max(a0 + a1, 1e-3);
  // Fuera de la imagen la distancia sigue creciendo, para que la sombra no se corte en la orilla.
  float dBorde = (rel.r - 0.5) * 0.5 * uEscala - length(max(fuera - 1.0, 0.0) * uMedida * 0.5);
  vec2 pBorde = vec2(0.0);
  if (uBorde.y != 0.0) {
    vec2 e = vec2(0.012) * uEscala / uMedida;
    vec2 dd = vec2(texture2D(uRel, uvL + vec2(e.x, 0.0)).r - texture2D(uRel, uvL - vec2(e.x, 0.0)).r, texture2D(uRel, uvL + vec2(0.0, e.y)).r - texture2D(uRel, uvL - vec2(0.0, e.y)).r);
    vec2 dg = vec2(texture2D(uRel, uvL + vec2(e.x, 0.0)).g - texture2D(uRel, uvL - vec2(e.x, 0.0)).g, texture2D(uRel, uvL + vec2(0.0, e.y)).g - texture2D(uRel, uvL - vec2(0.0, e.y)).g);
    pBorde = dd * 0.5 / 0.024 * uBorde.y * smoothstep(-0.012, 0.006, dBorde) * (1.0 - smoothstep(uBorde.x * 0.3, uBorde.x, dBorde));
    pendiente = pBorde + dg / (0.024 * uEscala) * uBorde.z;
  }
  if (uBorde.w > 0.0) {
    vec3 h = texture2D(uPuntadas, uvL).xyz;
    pendiente -= (h.xy - 0.5) * 2.0 * uBorde.w;
    cavidad = mix(0.5, 1.06, h.z);
    cubre = smoothstep(0.3, 0.62, cubre + (h.z - 0.5) * 0.35) * dentro; // orilla dentada por los hilos
  }
  if (uGrabado > 0.5) {
    int z = int(vZona + 0.5);
    tinta = uZonaColor[z];
    float hundido = smoothstep(-0.015, 0.03, dBorde) * (1.0 - 0.55 * rel.g * step(0.0001, uBorde.z));
    cavidad = 1.0 - 0.42 * hundido;
    cubre = smoothstep(-0.03, -0.004, dBorde) * dentro;
  }
  // La sombra larga es para el óvalo con volumen; en los demás ensuciaría los huecos de las letras.
  sombraPie = uSombra * exp(min(dBorde, 0.0) / (mix(0.055, 0.018, uCuerpo) * uEscala)) * smoothstep(-0.245, -0.2, dBorde / uEscala) * deFrente;
  cubre *= uCuerpo;${anillo}
  float marcoCerca = uMarco * step(max(abs(pLogo.x) - uMedida.x * 0.5, abs(pLogo.y) - uMedida.y * 0.5), ${(MARCO + 0.12).toFixed(2)}) * step(0.0, dot(vObjN, uN) + 0.2);
  if (max(max(cubre, sombraPie), marcoCerca) < 0.004) discard;
  tintaLogo = tinta;
  diffuseColor = vec4(tinta, 1.0);
}
`;

/** Inclina la normal con el volumen del logo, sobre la piel. */
const FRAG_VOLUMEN = /* glsl */ `
  {
    vec3 nG = normalize(vObjN);
    vec3 tC = normalize((uT - nG * dot(uT, nG)) * vEspejo + 1e-6), bC = normalize(uB - nG * dot(uB, nG) + 1e-6);
    nO = normalize(nO - tC * pendiente.x - bC * pendiente.y);
  }
`;

/**
 * El estudio deja el frente a oscuras para que la piel tenga contraste, y un metal plano de frente saldría negro.
 * Aquí se le ponen sus propias lámparas largas: las franjas de luz corren por el logo al girar el guante.
 */
const FRAG_REFLEJO = /* glsl */ `
if (uReflejo.x + uReflejo.y > 0.0) {
  vec3 vV = normalize(vViewPosition);
  vec3 rM = reflect(-vV, normal), rL = reflect(-vV, normalize(mix(nonPerturbedNormal, normal, 0.25)));
  float franja = 0.5 + 0.5 * sin(rM.y * 7.0 + rM.x * 3.5 + 0.9);
  float metal = 0.30 + 0.75 * franja * franja + 0.9 * smoothstep(0.80, 0.98, franja);
  // Un negro puro no reflejaría nada: el negro metálico es gris muy oscuro.
  vec3 tintaMetal = tintaLogo + 0.09 * (1.0 - smoothstep(0.0, 0.08, max(tintaLogo.r, max(tintaLogo.g, tintaLogo.b))));
  reflectedLight.indirectSpecular += tintaMetal * metal * uReflejo.x * mix(0.6, 1.0, clamp(vAO, 0.0, 1.0)) * cavidad;
  float ventana = smoothstep(0.10, 0.16, rL.y + rL.x * 0.45) * (1.0 - smoothstep(0.42, 0.50, rL.y + rL.x * 0.45));
  float borde = 0.04 + 0.96 * pow(1.0 - saturate(dot(vV, nonPerturbedNormal)), 5.0);
  reflectedLight.indirectSpecular += vec3(ventana * (0.035 + borde) + 0.4 * borde) * uReflejo.y;
}
`;

const FRAG_SALIDA = /* glsl */ `
{
  float total = cubre + sombraPie * (1.0 - cubre);
  gl_FragColor = vec4(outgoingLight * cubre / max(total, 1e-3), total);
}
`;
/** La piel del anillo también recibe la sombra del óvalo. */
const FRAG_SOMBRA_ANILLO = /* glsl */ `if (uAnillo.x > 0.0) gl_FragColor.rgb *= 1.0 - sombraPie;`;

/** Largo de una puntada con su hueco, y de su centro a la orilla del óvalo (unidades, a escala 1). */
const PUNTADA = 0.15, COSTURA = 0.15;
/** Cuántas puntadas caben alrededor de un óvalo, y cómo repartirlas: una elipse no se recorre pareja con el ángulo. */
export function puntadasAlrededor([ancho, alto]: [number, number]): [number, number, number, number] {
  const a = ancho / 2 + COSTURA, b = alto / 2 + COSTURA, n = 256, c = [0, 0, 0, 0];
  for (let i = 0; i < n; i++) {
    const t = ((i + 0.5) / n) * 2 * Math.PI, v = Math.hypot(a * Math.sin(t), b * Math.cos(t));
    for (let k = 0; k < 4; k++) c[k]! += ((k ? 2 : 1) * v * Math.cos(2 * k * t)) / n;
  }
  return [Math.round((2 * Math.PI * c[0]!) / PUNTADA), c[1]! / c[0]! / 2, c[2]! / c[0]! / 4, c[3]! / c[0]! / 6];
}

/** Marco de selección: línea blanca con orilla oscura, visible sobre cualquier color. Va después del tono: no es un objeto iluminado. */
const FRAG_MARCO = /* glsl */ `
if (uMarco > 0.0) {
  vec2 medio = uMedida * 0.5 + ${MARCO.toFixed(2)};
  vec2 k = abs(pLogo) - medio + 0.12;
  float dist = abs(length(max(k, 0.0)) + min(max(k.x, k.y), 0.0) - 0.12);
  vec2 esq = abs(pLogo) - medio;
  float px = max(length(vec2(dFdx(pLogo.x), dFdy(pLogo.x))), length(vec2(dFdx(pLogo.y), dFdy(pLogo.y))));
  float punto = length(esq) - 3.6 * px;
  float linea = min(dist - 0.95 * px, punto);
  float claro = 1.0 - smoothstep(-0.5 * px, 0.5 * px, linea);
  float oscuro = (1.0 - smoothstep(0.0, 1.8 * px, linea)) * 0.55;
  float m = max(claro, oscuro) * uMarco * step(-0.2, dot(vObjN, uN));
  vec3 c = mix(vec3(0.02), vec3(1.0), claro);
  float a = m + gl_FragColor.a * (1.0 - m);
  gl_FragColor = vec4((c * m + gl_FragColor.rgb * gl_FragColor.a * (1.0 - m)) / max(a, 1e-3), a);
}
`;

/** Máscara de un dibujo, fila por fila desde arriba. */
export interface Alfa { datos: Uint8Array; ancho: number; alto: number }

interface Uniformes {
  uCapa0: { value: Texture }; uCapa1: { value: Texture }; uRel: { value: Texture }; uPuntadas: { value: Texture };
  uColor0: { value: Vector4 }; uColor1: { value: Vector4 };
  uCentro: { value: Vector3 }; uT: { value: Vector3 }; uB: { value: Vector3 }; uN: { value: Vector3 };
  uMedida: { value: Vector2 }; uEscala: { value: number }; uCurva: { value: number }; uCuerpo: { value: number };
  uBorde: { value: Vector4 }; uSombra: { value: number }; uArrugas: { value: number }; uGrabado: { value: number }; uReflejo: { value: Vector2 };
  uRelieve: { value: number }; uMarco: { value: number }; uAnillo: { value: Vector4 };
}

/** Texturas que se piden hasta que una aplicación las usa. */
interface Extra { promesa: Promise<Texture[]>; listas: Texture[] | null }
/** `tono`: el dibujo calado, para hacerlo de un solo color. Los otros se sacan del dibujo completo o de ése. */
const TIPOS_DE_EXTRA = ['tono', 'relieve', 'bordado', 'relieve calado', 'bordado calado'] as const;
type TipoExtra = (typeof TIPOS_DE_EXTRA)[number];

/** Lo que hay que bajar o calcular para que un logo se vea completo. */
function extrasDe({ aplicacion: { tecnica }, colores, arte }: EstiloLogo3D): TipoExtra[] {
  const calado = !!arte?.unTono && !!colores[0];
  if (tecnica === 'plano') return calado ? ['tono'] : [];
  if (!calado || tecnica === 'grabado') return tecnica === 'bordado' ? ['relieve', 'bordado'] : ['relieve'];
  return tecnica === 'bordado' ? ['relieve calado', 'bordado calado'] : ['relieve calado', 'tono'];
}

interface LogoVivo {
  id: string;
  def: DatosLogo;
  /** Null si es un logo del modelo. */
  arte: ArteLogo | null;
  /** El dibujo impreso; bordado puede llevar otra textura, con el color de cada hilo. */
  capa: Texture;
  mallas: Mesh[];
  estilo: EstiloLogo3D | null;
  pose: PoseLogo;
  marco: Marco;
  curva: number;
  u: Uniformes;
  material: MeshPhysicalMaterial;
  geo: BufferGeometry;
  region: { c: Vec3; r: number; n: Vec3; enMano: boolean } | null;
  piso: CapaDelLogo;
  alfa: () => Alfa;
  malla: MallaCurva | null;
}

type PedirTextura = (ruta: string) => Promise<Texture>;

/** Dibujos quitados que se conservan, para que deshacer no los vuelva a calcular. */
const DIBUJOS_DE_MAS = 4;

/**
 * Los logos del guante. Cada uno se dibuja sobre los mismos triángulos de la piel que tiene debajo:
 * sigue la curva, no se despega y moverlo sólo cambia unos cuantos números y la lista de triángulos.
 */
export class Logos {
  readonly superficie: SuperficiePiel;
  private vivos = new Map<string, LogoVivo>();
  /** Color y superficie de cada pieza de piel: el grabado los toma de la que tiene debajo. */
  private zonaColor: Vector3[];
  private zonaSup: Vector3[];
  private zonas3d: EstilosZonas3D = {};
  private salida: Uint32Array<ArrayBuffer>;
  private extras = new Map<string, Extra>();
  /** Texturas de los logos de quien diseña, de la que lleva más tiempo a la más nueva. */
  private dibujos = new Map<string, { textura: Texture; alfa: () => Alfa }>();
  private atributos: Record<string, BufferAttribute>;
  private marcado: { id: string | null; fuerza: number } = { id: null, fuerza: 1 };
  private vivo = true;
  /** Altura de la orilla de la piel en el puño. */
  private suelo = Infinity;
  /** Lo que mide la piel de arriba a abajo. */
  readonly largo: number;

  /**
   * @param capas texturas de color ya cargadas
   * @param mallas piezas con volumen (óvalo) con su geometría en el espacio del guante, compartida por los dos guantes
   * @param ejeX el contenido de cada guante está corrido esto hacia la izquierda, para girar sobre el centro de la silueta
   */
  constructor(
    private modelo: Modelo3D,
    private piel: PielUnida,
    private tex: TexturasPiel,
    capas: Map<string, Texture>,
    private vacia: Texture,
    mallas: Map<string, { geo: BufferGeometry; mallas: Mesh[] }>,
    private grupos: Group[],
    private pedirTextura: PedirTextura,
    private pedirCuadro: () => void,
    private ejeX = 0,
    private aniso = 1,
  ) {
    this.zonaColor = piel.zonas.map(() => new Vector3(1, 1, 1));
    this.zonaSup = piel.zonas.map(() => new Vector3(0.5, 0, 1));
    this.superficie = new SuperficiePiel(piel);
    this.salida = new Uint32Array(piel.idx.length);
    let techo = -Infinity;
    for (let i = 1; i < piel.pos.length; i += 3) {
      this.suelo = Math.min(this.suelo, piel.pos[i]!);
      techo = Math.max(techo, piel.pos[i]!);
    }
    this.largo = techo - this.suelo;
    this.atributos = {
      position: new BufferAttribute(piel.pos, 3),
      normal: new BufferAttribute(piel.nor, 3),
      aAO: new BufferAttribute(piel.ao, 4, true),
    };
    for (const [id, def] of Object.entries(modelo.logos)) {
      const t = def.capas.map((c) => capas.get(c.textura) ?? vacia), pieza = def.malla ? mallas.get(def.malla) : undefined;
      const datos = { medida: def.medida, escala: def.escala, base: { centro: def.centro, eje: def.eje }, zona: def.capas.find((c) => c.zona)?.zona ?? null, malla: def.malla };
      this.agregar(id, datos, null, t, unaVez(() => unirAlfas(t.filter((x) => x !== vacia))), { ...datos.base, escala: 1, giro: 0 }, pieza ? new MallaCurva(pieza.geo, pieza.mallas, datos) : null);
    }
  }

  private agregar(id: string, def: DatosLogo, arte: ArteLogo | null, capas: Texture[], alfa: () => Alfa, pose: PoseLogo, malla: MallaCurva | null): LogoVivo {
    const { vacia } = this;
    const u: Uniformes = {
      uCapa0: { value: capas[0]! }, uCapa1: { value: capas[1] ?? vacia },
      uRel: { value: vacia }, uPuntadas: { value: vacia },
      uColor0: { value: new Vector4() }, uColor1: { value: new Vector4() },
      uCentro: { value: new Vector3() }, uT: { value: new Vector3() }, uB: { value: new Vector3() }, uN: { value: new Vector3() },
      uMedida: { value: new Vector2() }, uEscala: { value: 1 }, uCurva: { value: 0 }, uCuerpo: { value: 1 },
      uBorde: { value: new Vector4() }, uSombra: { value: 0 }, uArrugas: { value: 1 }, uGrabado: { value: 0 }, uReflejo: { value: new Vector2() },
      uRelieve: { value: 1 }, uMarco: { value: this.marcado.id === id ? this.marcado.fuerza : 0 }, uAnillo: { value: new Vector4() },
    };
    const material = materialLogo(u, this.tex, this.zonaColor, this.zonaSup), geo = new BufferGeometry();
    for (const [n, a] of Object.entries(this.atributos)) geo.setAttribute(n, a);
    const l: LogoVivo = {
      id, def, arte, capa: capas[0]!, mallas: [], estilo: null, pose, marco: marcoDe(pose), curva: 0, u, material, geo, region: null, piso: new CapaDelLogo(), alfa, malla,
    };
    for (const g of this.grupos) {
      const m = new Mesh(geo, material);
      m.name = `logo-${id}`;
      m.renderOrder = this.vivos.size + 1;
      m.frustumCulled = false; // la geometría cambia al moverlo
      m.raycast = () => undefined; // los toques se resuelven en logoEn()
      m.position.x = -this.ejeX;
      g.add(m);
      l.mallas.push(m);
    }
    this.vivos.set(id, l);
    this.colocar(l, pose);
    return l;
  }

  private quitar(l: LogoVivo) {
    for (const m of l.mallas) m.removeFromParent();
    // Los atributos son de todos los logos: soltarlos aquí obligaría a subirlos otra vez.
    for (const n of Object.keys(this.atributos)) l.geo.deleteAttribute(n);
    l.geo.dispose();
    l.material.dispose();
    this.vivos.delete(l.id);
  }

  get ids() { return [...this.vivos.keys()]; }
  def(id: string) { return this.vivos.get(id)?.def ?? null; }
  pose(id: string): PoseLogo | null {
    const p = this.vivos.get(id)?.pose;
    return p ? { centro: [...p.centro], eje: [...p.eje], escala: p.escala, giro: p.giro } : null;
  }
  marco(id: string): Marco | null { return this.vivos.get(id)?.marco ?? null; }

  aplicarZonas(e: EstilosZonas3D) {
    this.zonas3d = e;
    const c = new Color();
    this.piel.zonas.forEach((z, i) => {
      const s = e[z];
      if (!s) return;
      colorDePiel(c, s.color, s.superficie.metal, this.tex.estudio);
      this.zonaColor[i]!.set(c.r, c.g, c.b);
      this.zonaSup[i]!.set(s.superficie.rugosidad, s.superficie.metal, s.superficie.relieve);
    });
    for (const l of this.vivos.values()) this.vestir(l);
  }

  /**
   * Pone los logos como dice el diseño: agrega los que falten, quita los de quien diseña que ya no estén y los encima en ese orden.
   * `tomado` es el logo que se está arrastrando: conserva el lugar donde lo lleva el dedo.
   * `soltar`: aprovecha para liberar los dibujos que ya nadie usa.
   */
  aplicar(e: EstilosLogos3D, tomado: string | null, soltar = true) {
    for (const l of [...this.vivos.values()]) if (l.arte && e[l.id]?.arte?.clave !== l.arte.clave) this.quitar(l);
    let orden = 1;
    for (const [id, s] of Object.entries(e)) {
      const l = this.vivos.get(id) ?? (s.arte ? this.conArte(id, s.arte, s.pose) : null);
      if (!l) continue;
      l.estilo = s;
      for (const m of l.mallas) m.renderOrder = orden;
      orden++;
      if (id !== tomado) this.colocar(l, s.pose);
      this.vestir(l);
    }
    if (soltar) this.soltarDibujos();
  }

  /** Baja o calcula lo que esos logos necesitan para verse completos. */
  async preparar(e: EstilosLogos3D): Promise<void> {
    await Promise.allSettled(Object.entries(e).flatMap(([id, s]) => extrasDe(s).map((t) => this.extra(id, s.arte ?? null, t)?.promesa)));
  }

  private conArte(id: string, arte: ArteLogo, pose: PoseLogo): LogoVivo {
    const d = this.dibujos.get(arte.clave) ?? { textura: aTextura(voltear({ ...arte.color, datos: arte.color.datos.slice() }), true, this.aniso), alfa: unaVez(() => alfaDe(arte.color)) };
    this.dibujos.delete(arte.clave);
    this.dibujos.set(arte.clave, d); // al final de la fila: es el que se acaba de usar
    return this.agregar(id, { medida: arte.medida, escala: arte.escala, base: null, zona: null }, arte, [d.textura], d.alfa, pose, null);
  }

  private soltarDibujos() {
    const enUso = new Set([...this.vivos.values()].map((l) => l.arte?.clave));
    const libres = [...this.dibujos.keys()].filter((c) => !enUso.has(c));
    for (const c of libres.slice(0, Math.max(0, libres.length - DIBUJOS_DE_MAS))) {
      this.dibujos.get(c)!.textura.dispose();
      this.dibujos.delete(c);
      for (const tipo of TIPOS_DE_EXTRA) {
        const x = this.extras.get(`${c}|${tipo}`);
        this.extras.delete(`${c}|${tipo}`);
        x?.promesa.then((ts) => ts.forEach((t) => t.dispose()), () => undefined);
      }
    }
  }

  mover(id: string, pose: PoseLogo) {
    const l = this.vivos.get(id);
    if (l) this.colocar(l, pose, true);
  }

  /** Regresa el logo a donde dice el diseño. */
  reponer(id: string) {
    const l = this.vivos.get(id);
    if (l?.estilo) this.colocar(l, l.estilo.pose);
  }

  marcar(id: string | null, fuerza = 1) {
    this.marcado = { id, fuerza };
    for (const l of this.vivos.values()) l.u.uMarco.value = l.id === id ? fuerza : 0;
  }

  /** Lee las máscaras de toque de una en una. Son lentas: se llama cuando el guante ya se ve. */
  async prepararToque() {
    for (const l of [...this.vivos.values()]) {
      await new Promise((r) => setTimeout(r));
      if (!this.vivo) return;
      l.alfa();
    }
  }

  /** Logo cuya pieza con volumen es esta malla y se está usando. */
  deMalla(pieza: string): string | null {
    for (const l of this.vivos.values()) if (l.def.malla === pieza && l.malla?.visible) return l.id;
    return null;
  }

  /** Logo con dibujo en ese punto de la piel (o muy cerca: los trazos son finos y el dedo no). `espejo`: se tocó el guante izquierdo. */
  logoEn(p: Vec3, normal: Vec3, tolerancia: number, espejo = false): string | null {
    for (const l of this.deArribaAbajo()) {
      if (dot(normal, l.marco.n) < -0.2 || !l.piso.lleva(p)) continue;
      const [x, y] = aLogo(p, l.marco, l.curva);
      const w = l.def.medida[0] * l.pose.escala, h = l.def.medida[1] * l.pose.escala;
      // De un logo propio cuenta todo lo que se alcanza a ver, aunque sea a medias.
      if (alfaCerca(l.alfa(), (espejo ? -x : x) / w + 0.5, y / h + 0.5, tolerancia / w, tolerancia / h, l.arte ? 12 : 110)) return l.id;
    }
    return null;
  }

  /** Dónde cae un punto de la piel dentro del dibujo de un logo: 0 a 1 desde abajo a la izquierda, y lo que mide. Null si es la otra cara. */
  enDibujo(id: string, p: Vec3, normal: Vec3, espejo = false): { u: number; v: number; ancho: number; alto: number } | null {
    const l = this.vivos.get(id);
    if (!l || dot(normal, l.marco.n) < 0) return null;
    const [x, y] = aLogo(p, l.marco, l.curva), ancho = l.def.medida[0] * l.pose.escala, alto = l.def.medida[1] * l.pose.escala;
    return { u: (espejo ? -x : x) / ancho + 0.5, v: y / alto + 0.5, ancho, alto };
  }

  /** Al revés: el punto de la piel donde cae un punto del logo (x a la derecha, y arriba, desde su centro). */
  enPiel(id: string, x: number, y: number): Vec3 {
    const l = this.vivos.get(id)!, { c, t, b, n } = l.marco;
    let u = x, v = y, p = plano(0);
    // La piel es curva: se prueba, se mide cuánto falló y se corrige.
    for (let i = 0; i < 3; i++) {
      const g = this.superficie.rayo(plano(SOBRE_LA_PIEL), [-n[0], -n[1], -n[2]]);
      if (!g || dot(g.normal, n) < 0) return i ? p : plano(0);
      p = g.punto;
      const [px, py] = aLogo(p, l.marco, l.curva);
      u += x - px;
      v += y - py;
    }
    return p;
    function plano(k: number): Vec3 { return [c[0] + t[0] * u + b[0] * v + n[0] * k, c[1] + t[1] * u + b[1] * v + n[1] * k, c[2] + t[2] * u + b[2] * v + n[2] * k]; }
  }

  /** Dónde hay dibujo, a baja resolución. */
  alfa(id: string): Alfa | null { return this.vivos.get(id)?.alfa() ?? null; }

  /** La imagen de una capa de un logo del modelo; null si no la tiene o no ha llegado. */
  imagen(id: string, capa: number): CanvasImageSource | null {
    const u = this.vivos.get(id)?.u, img = (capa ? u?.uCapa1 : u?.uCapa0)?.value.image as (CanvasImageSource & { width?: number }) | undefined;
    return img?.width && !('data' in img) ? img : null;
  }

  private deArribaAbajo() {
    return [...this.vivos.values()].sort((a, b) => b.mallas[0]!.renderOrder - a.mallas[0]!.renderOrder);
  }

  /** Distancia del punto a la caja del logo (negativa = adentro), en unidades. */
  distanciaACaja(id: string, p: Vec3, normal: Vec3): number {
    const l = this.vivos.get(id);
    if (!l || dot(normal, l.marco.n) < -0.2 || !l.piso.lleva(p)) return Infinity;
    const [x, y] = aLogo(p, l.marco, l.curva);
    return Math.max(Math.abs(x) - (l.def.medida[0] * l.pose.escala) / 2, Math.abs(y) - (l.def.medida[1] * l.pose.escala) / 2);
  }

  /** Nueve puntos repartidos por el logo, en espacio del guante; con `cada`, los que hagan falta para que no queden más lejos que eso. */
  repartido(id: string, cada = Infinity): Vec3[] {
    const { marco: { c, t, b }, def: { medida: [w, h] }, pose: { escala } } = this.vivos.get(id)!;
    const en = (largo: number) => { const n = Math.max(2, Math.ceil((0.8 * largo * escala) / cada)); return Array.from({ length: n + 1 }, (_, i) => (0.8 * i) / n - 0.4); };
    return en(w).flatMap((x) => en(h).map((y): Vec3 => {
      const u = x * w * escala, v = y * h * escala;
      return [c[0] + t[0] * u + b[0] * v, c[1] + t[1] * u + b[1] * v, c[2] + t[2] * u + b[2] * v];
    }));
  }

  /** ¿Quedó escondido debajo de una pieza de hule? Ésas siempre van encima de lo demás. */
  tapado(id: string): boolean {
    const l = this.vivos.get(id);
    if (!l || l.malla?.visible) return false;
    const { c, t, b } = l.marco, [w, h] = l.def.medida, e = l.pose.escala * 0.35;
    for (const o of this.vivos.values()) {
      if (!o.malla?.visible || dot(o.marco.n, l.marco.n) < 0) continue;
      const rx = (o.def.medida[0] * o.pose.escala) / 2, ry = (o.def.medida[1] * o.pose.escala) / 2;
      const dentro = ([[0, 0], [w, 0], [-w, 0], [0, h], [0, -h]] as const).every(([x, y]) => {
        const p: Vec3 = [c[0] + (t[0] * x + b[0] * y) * e, c[1] + (t[1] * x + b[1] * y) * e, c[2] + (t[2] * x + b[2] * y) * e];
        const q = aLogo(p, o.marco, o.curva);
        return (q[0] / rx) ** 2 + (q[1] / ry) ** 2 < 1;
      });
      if (dentro) return true;
    }
    return false;
  }

  liberar() {
    this.vivo = false;
    for (const l of this.vivos.values()) {
      l.geo.dispose();
      l.material.dispose();
    }
    // Las texturas del modelo son del visor; éstas no.
    for (const d of this.dibujos.values()) d.textura.dispose();
    for (const [clave, x] of this.extras) if (clave.includes('|')) x.listas?.forEach((t) => t.dispose());
  }

  /** Lo más abajo que puede ir el centro para que el logo entero quede arriba de la orilla del puño: el hule colgaría en el aire y lo demás saldría cortado. */
  piso({ medida: [w, h] }: DatosLogo, pose: PoseLogo): number {
    const { t, b } = marcoDe(pose);
    return this.suelo + ORILLA + (Math.abs(t[1]) * w + Math.abs(b[1]) * h) * 0.5 * pose.escala;
  }

  /** ¿Hay piel a esa distancia del centro? En una curva queda más abajo que en el centro. */
  private hayPiel({ c, n }: Marco, eje: Vec3, a: number): boolean {
    const g = this.superficie.rayo(suma(suma(c, por(eje, a)), por(n, 1.2)), por(n, -1));
    return !!g && g.t < 3.8 && dot(g.normal, n) > 0;
  }

  /** ¿Se apoya en la piel? Falso si se saldría por los dos lados, como en una tira angosta, o si quedaría de tira en tira. */
  seApoya(id: string, pose: PoseLogo): boolean {
    const m = marcoDe(pose), { medida } = this.vivos.get(id)!.def;
    return [m.t, m.b].every((eje, i) => {
      const hay = [-1, -0.75, -0.5, -0.25, 0, 0.25, 0.5, 0.75, 1].map((s) => this.hayPiel(m, eje, s * 0.42 * medida[i]! * pose.escala));
      return (hay[0] || hay[8]) && hay.filter(Boolean).length > 6;
    });
  }

  /**
   * Lo mismo en todas las orillas de un producto que no es un par: si un extremo queda en el aire y el otro no, se recorre hasta apoyar los dos.
   * Se mueve a dejarle `HOLGURA`, pero sólo cuando ya le queda menos de `JUSTO`: donde quedó una vez, ahí se queda al volver a colocarlo.
   */
  private sinColgar({ medida }: DatosLogo, pose: PoseLogo): Vec3 {
    const m = marcoDe(pose), { c, t, b } = m, HOLGURA = 0.15, JUSTO = 0.05, hayPiel = (eje: Vec3, a: number) => this.hayPiel(m, eje, a);
    let centro = c;
    [t, b].forEach((eje, i) => {
      const mitad = medida[i]! * 0.5 * pose.escala, medio = mitad + HOLGURA, [mas, menos] = [hayPiel(eje, mitad + JUSTO), hayPiel(eje, -mitad - JUSTO)];
      if (mas === menos) return;
      const s = mas ? -1 : 1;
      let si = 0, no = medio;
      for (let k = 0; k < 7; k++) { const x = (si + no) / 2; if (hayPiel(eje, s * x)) si = x; else no = x; }
      if (hayPiel(eje, -s * (2 * medio - si))) centro = suma(centro, por(eje, -s * (medio - si))); // si del otro lado tampoco cabe, no se mueve
    });
    return centro;
  }

  /** `enMano`: lo lleva el dedo y no hace falta afinar la lista de triángulos en cada cuadro. */
  private colocar(l: LogoVivo, pose: PoseLogo, enMano = false) {
    const base = esOriginal(pose, l.def);
    let centro = pose.centro;
    if (!base) {
      const piso = this.piso(l.def, pose), unico = this.grupos.length === 1;
      // Al apoyarse en una piel curva puede volver a colgar un poco: se repite hasta que ya no se mueve. Si no, cada vez que se soltara caminaría.
      for (let i = 0; i < (unico ? 6 : 1); i++) {
        const antes = centro;
        if (centro[1] < piso) centro = [centro[0], piso, centro[2]];
        if (unico) centro = this.sinColgar(l.def, { ...pose, centro });
        // También si el modelo cambió de forma desde que se guardó el diseño, vuelve a apoyarse en la piel.
        const g = this.superficie.cercano(centro, pose.eje, 1.5);
        if (g && g.t > 0.03) centro = g.punto;
        if (Math.hypot(centro[0] - antes[0], centro[1] - antes[1], centro[2] - antes[2]) < 0.01) break;
      }
    }
    l.pose = { centro: [...centro], eje: [...pose.eje], escala: pose.escala, giro: pose.giro };
    l.marco = marcoDe(l.pose);
    l.curva = base ? 0 : l.def.base ? curvaturaDe(l.pose, l.def.base) : 1;
    const { u, marco: m, def } = l;
    u.uCentro.value.set(...m.c);
    u.uT.value.set(...m.t);
    u.uB.value.set(...m.b);
    u.uN.value.set(...m.n);
    u.uMedida.value.set(def.medida[0] * pose.escala, def.medida[1] * pose.escala);
    u.uEscala.value = pose.escala;
    u.uCurva.value = l.curva;
    const r = Math.hypot(def.medida[0], def.medida[1]) * 0.5 * pose.escala + MARGEN;
    const g = l.region;
    if (!g || (g.enMano && !enMano) || Math.hypot(g.c[0] - m.c[0], g.c[1] - m.c[1], g.c[2] - m.c[2]) + r > g.r || g.r > r * 1.8 + 0.6 || dot(g.n, m.n) < 0.96) {
      const radio = r + 0.4; // holgura: los movimientos cortos no recalculan la lista
      const cerca = this.superficie.indicesCerca(m.c, radio, m.n, -0.55, this.salida);
      const n = l.piso.filtrar(this.piel, this.salida, cerca, m, l.curva, radio);
      let idx = l.geo.getIndex();
      if (!idx || idx.array.length < n) {
        idx = new BufferAttribute(new Uint32Array(Math.min(this.salida.length, Math.ceil(n * 1.4) + 300)), 1).setUsage(DynamicDrawUsage);
        l.geo.setIndex(idx);
      }
      (idx.array as Uint32Array).set(this.salida.subarray(0, n));
      idx.clearUpdateRanges();
      idx.addUpdateRange(0, n);
      idx.needsUpdate = true;
      l.geo.setDrawRange(0, n);
      l.region = { c: [...m.c], r: radio, n: [...m.n], enMano };
    }
    if (l.malla?.visible) l.malla.doblar(l, this.superficie, base);
  }

  private vestir(l: LogoVivo) {
    const s = l.estilo;
    if (!s) return;
    const { u, material: m } = l;
    const tec = s.aplicacion.tecnica, sup = s.aplicacion.superficie, v = VOLUMEN[tec];
    const c = new Color();
    [u.uColor0, u.uColor1].forEach((uc, i) => {
      const hex = s.colores[i];
      if (hex) uc.value.set(c.set(hex).r, c.g, c.b, 1);
      else uc.value.set(0, 0, 0, 0);
    });
    const grabado = tec === 'grabado';
    const conMalla = tec === 'hule' && !!l.malla;
    u.uBorde.value.set(v.ancho, v.borde, v.interior, v.hilo);
    u.uArrugas.value = v.arrugas;
    u.uSombra.value = v.sombra;
    u.uGrabado.value = grabado ? 1 : 0;
    u.uCuerpo.value = conMalla ? 0 : 1;
    const anillo = conMalla && !!this.tex.estudio, dePiel = grabado || anillo;
    if (anillo) u.uAnillo.value.set(...puntadasAlrededor(l.def.medida));
    else u.uAnillo.value.set(0, 0, 0, 0);
    if (anillo) u.uArrugas.value = 1;
    // Grabado, y el anillo del óvalo: es la misma piel de la zona, sólo que hundida.
    const zona = dePiel ? this.zonaBajo(l) : null;
    const sz = (zona && this.zonas3d[zona]?.superficie) || sup;
    u.uRelieve.value = dePiel ? sz.relieve : sup.relieve;
    u.uReflejo.value.set(tec === 'plano' ? sup.metal : 0, tec === 'plano' ? sup.barniz : 0);
    m.roughness = sz.rugosidad;
    m.metalness = sz.metal;
    m.ior = dePiel ? 1.75 : 1.5;
    m.clearcoat = Math.max(0.001, sz.barniz);
    m.clearcoatRoughness = sz.rugosidadBarniz;
    m.sheen = Math.max(0.001, sz.lustre);
    m.sheenRoughness = 0.4;
    m.sheenColor.set((dePiel && zona && this.zonas3d[zona]?.color) || (s.colores[0] ?? '#FFFFFF')).lerp(new Color(1, 1, 1), 0.35);
    if (l.malla && l.malla.visible !== conMalla) {
      l.malla.visible = conMalla;
      if (conMalla) l.malla.doblar(l, this.superficie, esOriginal(l.pose, l.def));
    }
    this.completar(l);
  }

  private zonaBajo(l: LogoVivo): string | null { return this.zonaEn(l.marco.c, l.marco.n); }

  /** Zona de la piel más cercana a un punto. */
  zonaEn(p: Vec3, normal: Vec3): string | null {
    const g = this.superficie.cercano(p, normal, 1.5);
    return g && this.zonaDe(g.tri);
  }

  /** Zona de un triángulo de la piel. */
  zonaDe(tri: number): string | null {
    return this.piel.zonas[this.piel.ao[this.piel.idx[tri * 3]! * 4 + 1]!] ?? null;
  }

  /** Sin su mapa no hay volumen: con la textura vacía el borde saldría cuadrado. */
  private ajustarFaltantes(l: LogoVivo) {
    const { u } = l;
    const v = l.estilo ? VOLUMEN[l.estilo.aplicacion.tecnica] : VOLUMEN.plano;
    const hayRel = u.uRel.value !== this.vacia, hayHilo = u.uPuntadas.value !== this.vacia;
    u.uBorde.value.set(v.ancho, hayRel ? v.borde : 0, hayRel ? v.interior : 0, hayHilo ? v.hilo : 0);
    u.uSombra.value = hayRel ? v.sombra : 0;
    if (l.estilo?.aplicacion.tecnica === 'grabado') u.uGrabado.value = hayRel ? 1 : 0;
  }

  /** Los mapas de volumen se bajan, o se calculan, sólo cuando alguien elige una aplicación que los usa. */
  private extra(id: string, arte: ArteLogo | null, tipo: TipoExtra): Extra | null {
    const def = this.modelo.logos[id];
    if (!arte && !def) return null;
    const clave = arte ? `${arte.clave}|${tipo}` : tipo === 'relieve' ? def!.relieve : def!.puntadas, calado = tipo.endsWith('calado');
    const ya = this.extras.get(clave);
    if (ya) return ya;
    const pedir = async (): Promise<Texture[]> => {
      if (!arte) return [await this.pedirTextura(clave)];
      // Nadie más usa estos arreglos: se voltean ahí mismo, sin copiarlos.
      if (tipo === 'tono') return [aTextura(voltear(await arte.unTono!()), true, this.aniso)];
      if (tipo.startsWith('relieve')) return [aTextura(voltear(await arte.relieve(calado)), false, this.aniso)];
      const { puntadas, color } = await arte.bordado(calado);
      return [aTextura(voltear(puntadas), false, this.aniso), aTextura(voltear(color), true, this.aniso)];
    };
    const x: Extra = { listas: null, promesa: pedir() };
    this.extras.set(clave, x);
    x.promesa.then((t) => { x.listas = t; }, () => this.extras.delete(clave)); // sin conexión: se vuelve a intentar en el siguiente cambio
    return x;
  }

  /** Le pone las texturas que ya estén, y las demás conforme lleguen. */
  private completar(l: LogoVivo) {
    const { u } = l, estilo = l.estilo!, tipos = extrasDe(estilo), extras = tipos.map((t) => this.extra(l.id, l.arte, t));
    const calado = tipos.some((t) => t === 'tono' || t.endsWith('calado'));
    const poner = () => {
      // Calado va todo junto. Mientras, plano y con sus colores: entero y de un solo color sería una mancha.
      const espera = calado && extras.some((x) => !x?.listas);
      u.uCapa0.value = l.capa;
      u.uRel.value = u.uPuntadas.value = this.vacia;
      if (calado) u.uColor0.value.w = espera ? 0 : 1;
      if (!espera)
        extras.forEach((x, i) => {
          const [t, hilos] = x?.listas ?? [];
          if (!t) return;
          if (tipos[i] === 'tono') u.uCapa0.value = t;
          else if (tipos[i]!.startsWith('relieve')) u.uRel.value = t;
          else {
            u.uPuntadas.value = t;
            if (hilos) u.uCapa0.value = hilos;
          }
        });
      this.ajustarFaltantes(l);
    };
    poner();
    for (const x of extras)
      if (x && !x.listas)
        x.promesa.then(
          () => {
            // Mientras llegaban pudieron quitarlo o cambiarlo.
            if (!this.vivo || this.vivos.get(l.id) !== l || l.estilo !== estilo) return;
            poner();
            this.pedirCuadro();
          },
          () => undefined,
        );
  }
}

/** Rejilla sobre la que se dobla una pieza con volumen. */
const RX = 41, RY = 25;

/**
 * Pieza con volumen propio (el óvalo de hule) que se adapta a la piel donde se coloca.
 * Cada vértice guarda su lugar en el logo y su altura; al moverla se vuelve a apoyar sobre la piel nueva.
 */
class MallaCurva {
  private p0: Float32Array;
  private n0: Float32Array;
  /** Por vértice: x, y en el logo, altura sobre la piel, y la normal vista desde la piel. */
  private local: Float32Array | null = null;
  private rej = new Float32Array(RX * RY * 3);
  private llena = new Uint8Array(RX * RY);
  /** Coordenadas en el logo de cada vértice de la piel, y en qué vuelta se calcularon: los triángulos comparten vértices. */
  private q = new Float32Array(0);
  private sello = new Uint32Array(0);
  private vuelta = 0;
  private activa = false;
  private enBase = true;

  constructor(private geo: BufferGeometry, private mallas: Mesh[], private def: DatosLogo & { base: { centro: Vec3; eje: Vec3 } }) {
    this.p0 = Float32Array.from(geo.getAttribute('position').array);
    this.n0 = Float32Array.from(geo.getAttribute('normal').array);
    for (const m of mallas) {
      m.visible = false;
      m.frustumCulled = false;
    }
  }

  get visible() { return this.activa; }
  set visible(v: boolean) {
    this.activa = v;
    for (const m of this.mallas) m.visible = v;
  }

  doblar(l: LogoVivo, sup: SuperficiePiel, base: boolean) {
    const pos = this.geo.getAttribute('position') as BufferAttribute, nor = this.geo.getAttribute('normal') as BufferAttribute;
    if (base) {
      if (this.enBase) return;
      (pos.array as Float32Array).set(this.p0);
      (nor.array as Float32Array).set(this.n0);
      this.enBase = true;
    } else {
      this.local ??= this.medir(sup);
      const idx = l.geo.getIndex()!.array as Uint32Array;
      const mapa = this.calcar(l.marco, l.curva, l.pose.escala, sup.datos, idx, l.geo.drawRange.count);
      const L = this.local, P = pos.array as Float32Array, N = nor.array as Float32Array, e = l.pose.escala, k = nuevoPunto();
      for (let i = 0, j = 0; i < P.length; i += 3, j += 6) {
        mapa(L[j]!, L[j + 1]!, k);
        for (let a = 0; a < 3; a++) {
          P[i + a] = k.p[a]! + k.n[a]! * L[j + 2]! * e;
          N[i + a] = k.t[a]! * L[j + 3]! + k.b[a]! * L[j + 4]! + k.n[a]! * L[j + 5]!;
        }
      }
      this.enBase = false;
    }
    pos.needsUpdate = nor.needsUpdate = true;
    // Los toques la buscan por su esfera envolvente: sin esto la seguirían encontrando en el lugar anterior.
    for (const m of this.mallas) m.geometry.boundingSphere = m.geometry.boundingBox = null;
  }

  /** Separa la pieza original en «lugar sobre el logo» y «altura sobre la piel». */
  private medir(sup: SuperficiePiel): Float32Array {
    const m = marcoDe({ ...this.def.base, escala: 1, giro: 0 });
    const idx = new Uint32Array(sup.datos.idx.length);
    const n = sup.indicesCerca(m.c, Math.hypot(...this.def.medida) * 0.5 + 0.8, m.n, 0, idx);
    const mapa = this.calcar(m, 0, 1, sup.datos, idx, n), k = nuevoPunto();
    const L = new Float32Array((this.p0.length / 3) * 6);
    for (let i = 0, j = 0; i < this.p0.length; i += 3, j += 6) {
      const p: Vec3 = [this.p0[i]!, this.p0[i + 1]!, this.p0[i + 2]!], nn: Vec3 = [this.n0[i]!, this.n0[i + 1]!, this.n0[i + 2]!];
      const [x, y] = aLogo(p, m, 0);
      mapa(x, y, k);
      L[j] = x;
      L[j + 1] = y;
      L[j + 2] = (p[0] - k.p[0]) * k.n[0] + (p[1] - k.p[1]) * k.n[1] + (p[2] - k.p[2]) * k.n[2];
      L[j + 3] = dot(nn, k.t);
      L[j + 4] = dot(nn, k.b);
      L[j + 5] = dot(nn, k.n);
    }
    return L;
  }

  /** Muestrea la piel en una rejilla con las coordenadas del logo y devuelve (x, y) a escala 1 → punto y ejes. */
  private calcar(m: Marco, curva: number, escala: number, { pos }: DatosPiel, idx: Uint32Array, n: number) {
    const { rej, llena } = this;
    const W = this.def.medida[0] * 1.12 * escala, H = this.def.medida[1] * 1.12 * escala, dx = W / (RX - 1), dy = H / (RY - 1);
    llena.fill(0);
    if (this.sello.length * 3 !== pos.length) {
      this.q = new Float32Array((pos.length / 3) * 2);
      this.sello = new Uint32Array(pos.length / 3);
    }
    const { q, sello } = this, vuelta = ++this.vuelta, tope = Math.max(W, H) * 0.75, p: Vec3 = [0, 0, 0];
    for (let i = 0; i < n; i++) {
      const v = idx[i]!;
      if (sello[v] === vuelta) continue;
      sello[v] = vuelta;
      p[0] = pos[v * 3]!;
      p[1] = pos[v * 3 + 1]!;
      p[2] = pos[v * 3 + 2]!;
      const r = aLogo(p, m, curva);
      q[v * 2] = r[0] / dx + (RX - 1) / 2;
      q[v * 2 + 1] = r[1] / dy + (RY - 1) / 2;
    }
    for (let i = 0; i < n; i += 3) {
      const a = idx[i]!, b = idx[i + 1]!, c = idx[i + 2]!;
      const ax = q[a * 2]!, ay = q[a * 2 + 1]!, bx = q[b * 2]!, by = q[b * 2 + 1]!, cx = q[c * 2]!, cy = q[c * 2 + 1]!;
      const x0 = Math.max(0, Math.ceil(Math.min(ax, bx, cx))), x1 = Math.min(RX - 1, Math.floor(Math.max(ax, bx, cx)));
      const y0 = Math.max(0, Math.ceil(Math.min(ay, by, cy))), y1 = Math.min(RY - 1, Math.floor(Math.max(ay, by, cy)));
      if (x0 > x1 || y0 > y1 || (Math.max(ax, bx, cx) - Math.min(ax, bx, cx)) * dx > tope) continue;
      const area = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay);
      if (Math.abs(area) < 1e-9) continue;
      const A = a * 3, B = b * 3, C = c * 3;
      for (let y = y0; y <= y1; y++)
        for (let x = x0; x <= x1; x++) {
          const wb = ((x - ax) * (cy - ay) - (cx - ax) * (y - ay)) / area, wc = ((bx - ax) * (y - ay) - (x - ax) * (by - ay)) / area, wa = 1 - wb - wc;
          if (wa < -1e-4 || wb < -1e-4 || wc < -1e-4) continue;
          const g = y * RX + x;
          // Donde la piel se encima (pliegue del pulgar) manda la capa de afuera.
          const px = pos[A]! * wa + pos[B]! * wb + pos[C]! * wc, py = pos[A + 1]! * wa + pos[B + 1]! * wb + pos[C + 1]! * wc, pz = pos[A + 2]! * wa + pos[B + 2]! * wb + pos[C + 2]! * wc;
          if (llena[g] && (px - rej[g * 3]!) * m.n[0] + (py - rej[g * 3 + 1]!) * m.n[1] + (pz - rej[g * 3 + 2]!) * m.n[2] <= 0) continue;
          llena[g] = 1;
          rej[g * 3] = px;
          rej[g * 3 + 1] = py;
          rej[g * 3 + 2] = pz;
        }
    }
    this.rellenar(m, dx, dy);
    this.suavizar();
    this.suavizar();
    const en = (x: number, y: number, a: number) => rej[(y * RX + x) * 3 + a]!;
    return (lx: number, ly: number, k: PuntoCurvo) => {
      const fx = Math.max(0, Math.min(RX - 1.001, (lx * escala) / dx + (RX - 1) / 2)), fy = Math.max(0, Math.min(RY - 1.001, (ly * escala) / dy + (RY - 1) / 2));
      const x = Math.floor(fx), y = Math.floor(fy), u = fx - x, v = fy - y;
      const xm = Math.max(0, x - 1), xp = Math.min(RX - 1, x + 2), ym = Math.max(0, y - 1), yp = Math.min(RY - 1, y + 2);
      const T: Vec3 = [0, 0, 0], B: Vec3 = [0, 0, 0];
      for (let a = 0; a < 3; a++) {
        k.p[a] = (en(x, y, a) * (1 - u) + en(x + 1, y, a) * u) * (1 - v) + (en(x, y + 1, a) * (1 - u) + en(x + 1, y + 1, a) * u) * v;
        // Derivada suave: mezcla la de los dos lados de la celda.
        const tx = (Y: number) => ((en(x + 1, Y, a) - en(xm, Y, a)) / (x + 1 - xm)) * (1 - u) + ((en(xp, Y, a) - en(x, Y, a)) / (xp - x)) * u;
        const ty = (X: number) => ((en(X, y + 1, a) - en(X, ym, a)) / (y + 1 - ym)) * (1 - v) + ((en(X, yp, a) - en(X, y, a)) / (yp - y)) * v;
        T[a] = tx(y) * (1 - v) + tx(y + 1) * v;
        B[a] = ty(x) * (1 - u) + ty(x + 1) * u;
      }
      normalizar(T);
      k.n[0] = T[1] * B[2] - T[2] * B[1];
      k.n[1] = T[2] * B[0] - T[0] * B[2];
      k.n[2] = T[0] * B[1] - T[1] * B[0];
      normalizar(k.n);
      k.t[0] = T[0]; k.t[1] = T[1]; k.t[2] = T[2];
      k.b[0] = k.n[1] * T[2] - k.n[2] * T[1];
      k.b[1] = k.n[2] * T[0] - k.n[0] * T[2];
      k.b[2] = k.n[0] * T[1] - k.n[1] * T[0];
    };
  }

  /** Nodos fuera de la piel (orilla del guante): se continúa con el plano del vecino. */
  private rellenar(m: Marco, dx: number, dy: number) {
    const { rej, llena } = this;
    for (let vuelta = 0; vuelta < RX; vuelta++) {
      const antes = llena.slice();
      let faltan = false;
      for (let y = 0; y < RY; y++)
        for (let x = 0; x < RX; x++) {
          const g = y * RX + x;
          if (antes[g]) continue;
          let s = 0, a = 0, b = 0, c = 0;
          for (const [ox, oy] of VECINOS) {
            const X = x + ox, Y = y + oy;
            if (X < 0 || Y < 0 || X >= RX || Y >= RY) continue;
            const h = Y * RX + X;
            if (!antes[h]) continue;
            a += rej[h * 3]! - ox * dx * m.t[0] - oy * dy * m.b[0];
            b += rej[h * 3 + 1]! - ox * dx * m.t[1] - oy * dy * m.b[1];
            c += rej[h * 3 + 2]! - ox * dx * m.t[2] - oy * dy * m.b[2];
            s++;
          }
          if (!s) { faltan = true; continue; }
          rej[g * 3] = a / s;
          rej[g * 3 + 1] = b / s;
          rej[g * 3 + 2] = c / s;
          llena[g] = 1;
        }
      if (!faltan) return;
    }
    // Sin un solo punto de piel: plano liso, para no dibujar basura.
    for (let g = 0; g < RX * RY; g++) {
      if (llena[g]) continue;
      const x = ((g % RX) - (RX - 1) / 2) * dx, y = (Math.floor(g / RX) - (RY - 1) / 2) * dy;
      for (let a = 0; a < 3; a++) rej[g * 3 + a] = m.c[a]! + m.t[a]! * x + m.b[a]! * y;
    }
  }

  /** La goma no copia cada arruga: se apoya en la forma general. */
  private suavizar() {
    const o = this.rej.slice(), r = this.rej;
    for (let y = 1; y < RY - 1; y++)
      for (let x = 1; x < RX - 1; x++)
        for (let a = 0; a < 3; a++) {
          const g = (y * RX + x) * 3 + a;
          r[g] = o[g]! * 0.25 + (o[g - 3]! + o[g + 3]! + o[g - RX * 3]! + o[g + RX * 3]!) * 0.125 + (o[g - RX * 3 - 3]! + o[g - RX * 3 + 3]! + o[g + RX * 3 - 3]! + o[g + RX * 3 + 3]!) * 0.0625;
        }
  }
}

const VECINOS = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const;

interface PuntoCurvo { p: Vec3; t: Vec3; b: Vec3; n: Vec3 }
const nuevoPunto = (): PuntoCurvo => ({ p: [0, 0, 0], t: [1, 0, 0], b: [0, 1, 0], n: [0, 0, 1] });
/** Normaliza sin crear otro vector: corre por cada vértice de la pieza. */
function normalizar(v: Vec3) {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  v[0] /= l;
  v[1] /= l;
  v[2] /= l;
}

function esOriginal(p: PoseLogo, { base }: DatosLogo): boolean {
  const igual = (a: number, b: number) => Math.abs(a - b) < 1e-6;
  return !!base && p.escala === 1 && p.giro === 0 && p.centro.every((v, i) => igual(v, base.centro[i]!)) && p.eje.every((v, i) => igual(v, base.eje[i]!));
}

/** Pone la última fila primero, como la espera la tarjeta gráfica. Cambia el mismo arreglo. */
function voltear(d: Dibujo): Dibujo {
  const f = d.ancho * 4, fila = new Uint8Array(f);
  for (let a = 0, b = (d.alto - 1) * f; a < b; a += f, b -= f) {
    fila.set(d.datos.subarray(a, a + f));
    d.datos.copyWithin(a, b, b + f);
    d.datos.set(fila, b);
  }
  return d;
}

function aTextura({ ancho, alto, datos }: Dibujo, color: boolean, aniso: number): Texture {
  const t = new DataTexture(datos, ancho, alto);
  t.colorSpace = color ? SRGBColorSpace : NoColorSpace;
  t.magFilter = LinearFilter;
  t.minFilter = LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = aniso;
  t.needsUpdate = true;
  return t;
}

function materialLogo(u: Uniformes, tex: TexturasPiel, zonaColor: Vector3[], zonaSup: Vector3[]): MeshPhysicalMaterial {
  const m = new MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.46, clearcoat: 0.001, sheen: 0.001, sheenRoughness: 0.4, transparent: true, depthWrite: false });
  m.polygonOffset = true; // mismos triángulos que la piel: basta empujarlos un poco hacia la cámara
  m.polygonOffsetFactor = -1;
  m.polygonOffsetUnits = -16;
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u, {
      uFrente: { value: tex.frente },
      uAtras: { value: tex.atras },
      uGrano: { value: tex.grano },
      uVentana: { value: new Vector4(...tex.ventana) },
      uZonaColor: { value: zonaColor },
      uZonaSup: { value: zonaSup },
    }, uniformesDeLados(tex));
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>\n${VERT_DECL}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vObjP = position; vObjN = normal; vAO = aAO.r; vZona = aAO.g * 255.0;
        vEspejo = determinant(mat3(modelMatrix)) < 0.0 ? -1.0 : 1.0;`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\n${FRAG_DECL}${tex.lados ? DECL_LADOS : ''}${tex.estudio ? DECL_ANILLO : ''}`)
      .replace('#include <map_fragment>', fragColor(tex.estudio ? FRAG_ANILLO : ''))
      .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>
        if (${tex.estudio ? 'uGrabado + uAnillo.x' : 'uGrabado'} > 0.5) { vec3 zs = uZonaSup[int(vZona + 0.5)]; roughnessFactor = zs.x; metalnessFactor = zs.y; }`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        float cavLogo = cavidad;
        ${fragPiel(FRAG_VOLUMEN, 'uArrugas')}
        cavidad *= cavLogo;
        diffuseColor.rgb *= cavidad;`)
      .replace('#include <lights_physical_fragment>', 'roughnessFactor = clamp(roughnessFactor - altoGrano * 0.22 * uRelieve, 0.05, 1.0);\n#include <lights_physical_fragment>')
      .replace('#include <aomap_fragment>', `${FRAG_OCLUSION}\n${FRAG_REFLEJO}`)
      .replace('#include <opaque_fragment>', tex.estudio ? `${FRAG_SALIDA}${FRAG_SOMBRA_ANILLO}` : FRAG_SALIDA)
      .replace('#include <dithering_fragment>', `#include <dithering_fragment>\n${FRAG_MARCO}`);
  };
  m.defines = { ...m.defines, ...constantesDeLados(tex), ZONAS: Math.max(1, zonaColor.length) };
  m.customProgramCacheKey = () => 'cruzada-logo';
  return m;
}

/** La cuenta se hace la primera vez que se pide. */
function unaVez<T>(f: () => T): () => T {
  let v: T | undefined;
  return () => (v ??= f());
}

/** Máscara de toque de un dibujo en memoria: el punto más opaco de cada cuadro. */
function alfaDe(d: Dibujo): Alfa {
  const f = Math.min(1, 256 / Math.max(d.ancho, d.alto)), ancho = Math.max(1, Math.round(d.ancho * f)), alto = Math.max(1, Math.round(d.alto * f)), datos = new Uint8Array(ancho * alto);
  for (let y = 0; y < d.alto; y++)
    for (let x = 0; x < d.ancho; x++) {
      const i = Math.min(alto - 1, Math.floor(y * f)) * ancho + Math.min(ancho - 1, Math.floor(x * f)), a = d.datos[(y * d.ancho + x) * 4 + 3]!;
      if (a > datos[i]!) datos[i] = a;
    }
  return { datos, ancho, alto };
}

/** Máscara de toque: unión de las capas a baja resolución. */
function unirAlfas(capas: Texture[]): Alfa {
  const img = capas[0]?.image as HTMLImageElement | undefined;
  if (!img) return { datos: new Uint8Array(1), ancho: 1, alto: 1 };
  const f = 256 / Math.max(img.width, img.height), ancho = Math.max(1, Math.round(img.width * f)), alto = Math.max(1, Math.round(img.height * f));
  const c = document.createElement('canvas');
  c.width = ancho;
  c.height = alto;
  const ctx = c.getContext('2d', { willReadFrequently: true })!;
  for (const t of capas) ctx.drawImage(t.image as HTMLImageElement, 0, 0, ancho, alto);
  const px = ctx.getImageData(0, 0, ancho, alto).data;
  const datos = new Uint8Array(ancho * alto);
  for (let i = 0; i < datos.length; i++) datos[i] = px[i * 4 + 3]!;
  return { datos, ancho, alto };
}

function alfaCerca(a: Alfa, u: number, v: number, ru: number, rv: number, minimo: number): boolean {
  if (u < -ru || u > 1 + ru || v < -rv || v > 1 + rv) return false;
  const cx = u * a.ancho, cy = (1 - v) * a.alto, rx = Math.max(1, ru * a.ancho), ry = Math.max(1, rv * a.alto);
  for (let y = Math.max(0, Math.floor(cy - ry)); y <= Math.min(a.alto - 1, Math.ceil(cy + ry)); y++)
    for (let x = Math.max(0, Math.floor(cx - rx)); x <= Math.min(a.ancho - 1, Math.ceil(cx + rx)); x++) {
      if (((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1 && a.datos[y * a.ancho + x]! > minimo) return true;
    }
  return false;
}
