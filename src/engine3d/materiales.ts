import { Color, DoubleSide, Matrix4, MeshPhysicalMaterial, Vector4, type Texture } from 'three';
import type { Estudio3D, Superficie, TipoPieza } from './tipos';

export interface TexturasPiel {
  frente: Texture;
  atras: Texture;
  grano: Texture;
  trenza: Texture;
  ventana: [number, number, number, number];
  /** La piel vista de lado, si el producto la trae: desde -x, desde +x y su ventana (z0, z1, y0, y1). */
  lados?: { derecha: Texture; izquierda: Texture; ventana: [number, number, number, number] };
  /** La luz propia del producto, si la trae. */
  estudio?: Estudio3D;
}

/** Material de una pieza, con los controles que cambian al vuelo sin recompilar. */
export interface MaterialPieza {
  material: MeshPhysicalMaterial;
  pulso: { value: number };
  relieve: { value: number };
  /** Cuánto se refuerza el reflejo de la lámpara en un vivo pulido (ver `Pieza3D.pulido`). */
  pulido: { value: number };
}

/** Superficies de las piezas que no llevan acabado elegible. */
const FIJAS: Partial<Record<TipoPieza, Partial<Superficie>>> = {
  satin: { rugosidad: 0.30, metal: 0.45, barniz: 0, lustre: 1, relieve: 0 },
  agujeta: { rugosidad: 0.82, metal: 0, barniz: 0, lustre: 0.35, relieve: 1 },
  hilo: { rugosidad: 0.7, metal: 0, barniz: 0, lustre: 0.3, relieve: 0 },
  hule: { rugosidad: 0.42, metal: 0, barniz: 0.15, lustre: 0, relieve: 0 },
  orificio: { rugosidad: 0.95, metal: 0, barniz: 0, lustre: 0, relieve: 0 },
  tela: { rugosidad: 0.88, metal: 0, barniz: 0, lustre: 0.45, relieve: 1 },
  herraje: { rugosidad: 0.34, metal: 0, barniz: 0.3, rugosidadBarniz: 0.18, lustre: 0, relieve: 0 },
};

const VERT_DECL = /* glsl */ `
attribute vec4 aAO;
uniform mat4 uPieza;
varying vec3 vObjP;
varying vec3 vObjN;
varying float vAO;
varying vec2 vUvPieza;
`;

const FRAG_DECL = /* glsl */ `
uniform mat3 normalMatrix;
uniform mat4 uPieza;
uniform sampler2D uFrente;
uniform sampler2D uAtras;
uniform sampler2D uGrano;
uniform vec4 uVentana;
uniform float uRelieve;
uniform float uPulso;
varying vec3 vObjP;
varying vec3 vObjN;
varying float vAO;
varying vec2 vUvPieza;
float cavidad = 1.0;
float altoGrano = 0.0;
`;

/**
 * Normal de la piel en el espacio del guante: arrugas reales tomadas de la referencia
 * (proyección frente/atrás, exacta porque el modelo calca su silueta) + grano repetible.
 */
/** `relieve` puede inclinar más la normal `nO` (los logos con volumen) y `arrugas` atenuar las de la piel de abajo. */
export function fragPiel(relieve = '', arrugas = '1.0') {
  return /* glsl */ `
{
  vec3 nO = normalize(vObjN);
  vec2 uvP = vec2((vObjP.x - uVentana.x) / (uVentana.y - uVentana.x), (vObjP.y - uVentana.z) / (uVentana.w - uVentana.z));
  vec3 arruga = nO.z > 0.0 ? texture2D(uFrente, uvP).xyz : texture2D(uAtras, uvP).xyz;
  float cara = smoothstep(0.10, 0.50, abs(nO.z)) * ${arrugas};
  vec2 dA = (arruga.xy - 0.5) * 2.0 * cara;
  #ifdef CON_LADOS
    // De frente manda el mapa de frente; de lado, el de lado. En la esquina se reparten: ni se suman ni se nota dónde cambia uno por otro.
    vec2 uvL_ = vec2((vObjP.z - uVentanaLados.x) / (uVentanaLados.y - uVentanaLados.x), (vObjP.y - uVentanaLados.z) / (uVentanaLados.w - uVentanaLados.z));
    vec3 deLado = nO.x < 0.0 ? texture2D(uDerecha, uvL_).xyz : texture2D(uIzquierda, uvL_).xyz;
    vec2 fuerza = smoothstep(vec2(0.10), vec2(0.50), abs(nO.xz)).yx;
    vec2 cual = nO.zx * nO.zx + 1e-4;
    cual = pow(cual / (cual.x + cual.y), vec2(3.0));
    cual = cual / (cual.x + cual.y) * fuerza * ${arrugas};
    vec3 dLado = vec3(0.0, (deLado.y - 0.5) * 2.0, (deLado.x - 0.5) * 2.0) * cual.y;
    dA = (arruga.xy - 0.5) * 2.0 * cual.x;
    float hundido = (arruga.z - 0.5) * cual.x + (deLado.z - 0.5) * cual.y;
  #endif
  vec3 w = pow(abs(nO), vec3(4.0)); w /= (w.x + w.y + w.z);
  vec3 gX = texture2D(uGrano, vObjP.zy * 0.62).xyz - vec3(0.5);
  vec3 gY = texture2D(uGrano, vObjP.xz * 0.62).xyz - vec3(0.5);
  vec3 gZ = texture2D(uGrano, vObjP.xy * 0.62).xyz - vec3(0.5);
  vec3 dG = vec3(0.0, gX.y, gX.x) * w.x + vec3(gY.x, 0.0, gY.y) * w.y + vec3(gZ.x, gZ.y, 0.0) * w.z;
  altoGrano = (gX.z * w.x + gY.z * w.y + gZ.z * w.z);
  #ifdef CON_LADOS
    nO = normalize(nO + (vec3(dA, 0.0) + dLado) * 0.62 + dG * 0.13 * uRelieve);
    cavidad = clamp(1.0 + hundido * 1.5 + altoGrano * 0.10 * uRelieve, 0.35, 1.2);
  #else
  nO = normalize(nO + vec3(dA, 0.0) * 0.62 + dG * 0.13 * uRelieve);
  cavidad = clamp(1.0 + (arruga.z - 0.5) * 1.5 * cara + altoGrano * 0.10 * uRelieve, 0.35, 1.2);
  #endif
  ${relieve}
  normal = normalize(normalMatrix * nO) * faceDirection;
}
`;
}

/** Con estudio propio, el cordón es trenza brillante: sus hilos se ven uno por uno aunque sea negro. Sin él, el del guante. */
const CORDON: Partial<Superficie> = { rugosidad: 0.42, metal: 0, barniz: 0, lustre: 0.1, relieve: 1 };

/** Trenza de la agujeta sobre su propio mapeo (u a lo largo, v alrededor). */
const fragTrenza = (fuerza: string) => /* glsl */ `
{
  vec3 t = texture2D(uGrano, vec2(vUvPieza.x * 1.35, vUvPieza.y * 2.0)).xyz;
  vec3 q0 = dFdx(-vViewPosition), q1 = dFdy(-vViewPosition);
  vec2 s0 = dFdx(vUvPieza), s1 = dFdy(vUvPieza);
  vec3 T = normalize(q0 * s1.y - q1 * s0.y + vec3(1e-6)), B = normalize(-q0 * s1.x + q1 * s0.x + vec3(1e-6));
  normal = normalize(normal + (T * (t.x - 0.5) + B * (t.y - 0.5)) * ${fuerza});
  cavidad = 0.62 + 0.45 * t.z;
}
`;

/** Óvalo de hule: relieve entre lo negro y lo blanco del logo. */
const FRAG_HULE = /* glsl */ `
{
  vec2 e = vec2(1.0 / 1290.0, 1.0 / 621.0) * 2.0;
  float hx = texture2D(uGrano, vUvPieza + vec2(e.x, 0.0)).g - texture2D(uGrano, vUvPieza - vec2(e.x, 0.0)).g;
  float hy = texture2D(uGrano, vUvPieza + vec2(0.0, e.y)).g - texture2D(uGrano, vUvPieza - vec2(0.0, e.y)).g;
  vec3 q0 = dFdx(-vViewPosition), q1 = dFdy(-vViewPosition);
  vec2 s0 = dFdx(vUvPieza), s1 = dFdy(vUvPieza);
  float giroUv = sign(s0.x * s1.y - s1.x * s0.y);
  vec3 T = normalize(q0 * s1.y - q1 * s0.y + vec3(1e-6)) * giroUv, B = normalize(-q0 * s1.x + q1 * s0.x + vec3(1e-6)) * giroUv;
  normal = normalize(normal + (T * hx + B * hy) * 0.5);
}
`;

/** Tejido del resorte y de las correas, sobre su propio mapeo en unidades. */
const FRAG_TELA = /* glsl */ `
{
  vec3 t = texture2D(uGrano, vUvPieza * ESCALA_TELA).xyz;
  vec3 q0 = dFdx(-vViewPosition), q1 = dFdy(-vViewPosition);
  vec2 s0 = dFdx(vUvPieza), s1 = dFdy(vUvPieza);
  vec3 T = q0 * s1.y - q1 * s0.y, B = -q0 * s1.x + q1 * s0.x;
  float k = sign(s0.x * s1.y - s1.x * s0.y) / max(max(length(T), length(B)), 1e-9);
  normal = normalize(normal + (T * (t.x - 0.5) + B * (t.y - 0.5)) * k * 1.6);
  cavidad = 0.6 + 0.5 * t.z;
}
`;

/**
 * Lo que la piel necesita para verse también de lado. El guante no lo lleva, y su sombreador queda igual que siempre: por eso va con
 * una constante de compilación y no con un `if`.
 */
export const DECL_LADOS = /* glsl */ `
#ifdef CON_LADOS
uniform sampler2D uDerecha;
uniform sampler2D uIzquierda;
uniform vec4 uVentanaLados;
#endif
`;
export const uniformesDeLados = ({ lados }: TexturasPiel) => (lados ? { uDerecha: { value: lados.derecha }, uIzquierda: { value: lados.izquierda }, uVentanaLados: { value: new Vector4(...lados.ventana) } } : {});
export const constantesDeLados = ({ lados, estudio }: TexturasPiel): Record<string, string> => ({ ...(lados && { CON_LADOS: '', CLAROS_ESTUDIO: (estudio?.claros ?? 0.9).toFixed(4) }), ...(estudio && { DIFUSA_ESTUDIO: estudio.difusa.toFixed(4), SOMBRA_ESTUDIO: estudio.sombra.toFixed(4) }) });

export const FRAG_OCLUSION = /* glsl */ `
{
  #ifdef DIFUSA_ESTUDIO
    reflectedLight.directDiffuse *= DIFUSA_ESTUDIO;
    reflectedLight.indirectDiffuse *= DIFUSA_ESTUDIO;
  #endif
  #ifdef CON_LADOS
    // El estudio alumbra desde arriba a la izquierda. En un producto que da la vuelta, un letrero blanco se iba haciendo gris hacia la derecha:
    // lo que recibe menos luz que el frente se acerca a él. Va por el color de la pieza, así que lo negro no se lava, y los brillos no cambian.
    const vec3 LUZ_ = vec3(0.2126, 0.7152, 0.0722);
    float recibe = dot(reflectedLight.directDiffuse + reflectedLight.indirectDiffuse, LUZ_) / max(dot(material.diffuseColor, LUZ_), 1e-4);
    reflectedLight.indirectDiffuse += material.diffuseColor * max(0.0, CLAROS_ESTUDIO - recibe) * 0.6;
  #endif
  // Oclusión horneada con rebote de color (Jimenez et al. 2016): la piel clara no se ensucia de gris.
  float ao = clamp(vAO, 0.0, 1.0);
  #ifdef ES_SATIN
    ao = 0.38 + 0.62 * ao;
  #endif
  vec3 alb = diffuseColor.rgb;
  vec3 a = 2.0404 * alb - 0.3324, b = -4.7951 * alb + 0.6417, c = 2.7552 * alb + 0.6903;
  vec3 aoC = max(vec3(ao), ((ao * a + b) * ao + c) * ao);
  reflectedLight.indirectDiffuse *= aoC;
  reflectedLight.directDiffuse *= mix(vec3(1.0), aoC, 0.75);
  float ndv = saturate(dot(normal, normalize(vViewPosition)));
  float so = saturate(pow(ndv + ao, exp2(-16.0 * material.roughness - 1.0)) - 1.0 + ao);
  #ifdef SOMBRA_ESTUDIO
    so = mix(1.0, so, SOMBRA_ESTUDIO);
  #endif
  reflectedLight.indirectSpecular *= so * mix(1.0, cavidad, 0.6);
  reflectedLight.directSpecular *= mix(1.0, so, 0.7);
  #ifdef USE_CLEARCOAT
    clearcoatSpecularIndirect *= so;
  #endif
  #ifdef USE_SHEEN
    sheenSpecularIndirect *= ao;
  #endif
}
`;

const FRAG_PULSO = /* glsl */ `
{
  float borde = pow(1.0 - saturate(dot(normal, normalize(vViewPosition))), 1.6);
  totalEmissiveRadiance += vec3(0.62, 1.0, 0.10) * uPulso * (0.10 + 0.9 * borde);
}
`;

/** `escala`: repeticiones por unidad de la textura de una tela. */
export function crearMaterial(tipo: TipoPieza, matriz: Matrix4, tex: TexturasPiel, textura?: Texture, escala = 1): MaterialPieza {
  const pulso = { value: 0 };
  const relieve = { value: 1 }, pulido = { value: 0 };
  // clearcoat y sheen arrancan en >0 para que three compile una sola variante: cambiar de acabado no recompila.
  const material = new MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.55, clearcoat: 0.001, sheen: 0.001, sheenRoughness: 0.45, envMapIntensity: 1 });
  if (tipo === 'satin') {
    material.side = DoubleSide;
    // Vista de canto, la pared interior asomaba como una raya a través de la piel: se empuja hacia atrás según su pendiente.
    material.polygonOffset = true;
    material.polygonOffsetFactor = 4;
    material.polygonOffsetUnits = 4;
  }
  if (tipo === 'hule') material.map = textura ?? null;
  const v = tex.ventana;
  const esPiel = tipo === 'piel' || tipo === 'vivo';
  const brilla = esPiel && !!tex.estudio;
  const detalle = esPiel ? fragPiel() : tipo === 'agujeta' ? fragTrenza(tex.estudio ? '2.6' : '1.5') : tipo === 'hule' ? FRAG_HULE : tipo === 'tela' && textura ? FRAG_TELA : '';
  material.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, {
      uPieza: { value: matriz },
      uFrente: { value: tex.frente },
      uAtras: { value: tex.atras },
      uGrano: { value: tipo === 'agujeta' ? tex.trenza : tipo === 'hule' || (tipo === 'tela' && textura) ? textura : tex.grano },
      uVentana: { value: new Vector4(...v) },
      uRelieve: relieve,
      uPulso: pulso,
    }, esPiel ? uniformesDeLados(tex) : {}, brilla ? { uPulido: pulido } : {});
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>\n${VERT_DECL}`)
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vObjP = (uPieza * vec4(position, 1.0)).xyz; vObjN = mat3(uPieza) * normal; vAO = aAO.r;
        #if defined(USE_UV) || defined(USE_MAP) || defined(CON_UV)
        vUvPieza = uv;
        #else
        vUvPieza = vec2(0.0);
        #endif`,
      );
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\n${FRAG_DECL}${esPiel && tex.lados ? DECL_LADOS : ''}${brilla ? 'uniform float uPulido;\n' : ''}`)
      .replace('#include <map_fragment>', tipo === 'hule' ? 'diffuseColor.rgb *= vec3(texture2D(map, vMapUv).r);' : '#include <map_fragment>')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${detalle}\ndiffuseColor.rgb *= cavidad;`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${FRAG_PULSO}`)
      .replace('#include <aomap_fragment>', brilla ? `${FRAG_OCLUSION}\nreflectedLight.directSpecular *= 1.0 + uPulido * 7.0;` : FRAG_OCLUSION);
    // El detalle se calcula después de leer la rugosidad: el grano la varía un poco, como la piel real.
    if (esPiel) s.fragmentShader = s.fragmentShader.replace('#include <lights_physical_fragment>', 'roughnessFactor = clamp(roughnessFactor - altoGrano * 0.22 * uRelieve, 0.05, 1.0);\n#include <lights_physical_fragment>');
  };
  if (tipo === 'agujeta' || tipo === 'hule') material.defines = { ...material.defines, CON_UV: '' };
  if (tipo === 'satin') material.defines = { ...material.defines, ES_SATIN: '' };
  material.defines = { ...material.defines, ...constantesDeLados(tex) };
  if (tipo === 'tela') {
    material.defines = { ...material.defines, CON_UV: '', ESCALA_TELA: escala.toFixed(4) };
    material.side = DoubleSide; // una cinta puede venir sin grueso
  }
  material.customProgramCacheKey = () => `cruzada-${tipo}${textura ? '-t' : ''}`;
  if (tipo === 'vivo') relieve.value = 0.5;
  return { material, pulso, relieve, pulido };
}

const tmp = new Color(), blanco = new Color(1, 1, 1);

/** El color con el que refleja una piel. Un negro metálico no es negro puro sino gris muy oscuro: sólo si el producto trae su estudio. */
export function colorDePiel(c: Color, color: string, metal: number, estudio?: Estudio3D): Color {
  c.set(color);
  if (!estudio || !metal) return c;
  const oscuro = Math.max(0, 1 - Math.max(c.r, c.g, c.b) / 0.08), k = estudio.metalNegro * metal * oscuro;
  return c.setRGB(c.r + k, c.g + k, c.b + k);
}

export function aplicarSuperficie(m: MaterialPieza, tipo: TipoPieza, color: string, sup: Superficie | null, estudio?: Estudio3D, pulido = 0) {
  const s: Superficie = { rugosidad: 0.55, metal: 0, barniz: 0, rugosidadBarniz: 0.1, lustre: 0, relieve: 1, ...(sup ?? {}), ...((tipo === 'agujeta' && estudio ? CORDON : FIJAS[tipo]) ?? {}) };
  const mat = m.material;
  colorDePiel(mat.color, color, s.metal, estudio);
  mat.roughness = s.rugosidad;
  // La piel acabada refleja más que un plástico: brillos suaves pero visibles. El tejido, más: son miles de hilos que brillan cada uno.
  mat.ior = tipo === 'tela' ? 2.1 : tipo === 'piel' || (tipo === 'vivo' && estudio) ? 1.75 : 1.5;
  if (estudio) {
    if (tipo === 'agujeta') mat.ior = 1.75;
    // Pulido: refleja más y en una franja angosta, teñida como el cuero rojo de las fotos. No cambia el color ni toca a las demás pieles.
    // En mate no hay pulido, y en un vivo negro va a la cuarta parte: con todo se vería gris.
    const tono = tmp.set(color).clone(), max = Math.max(tono.r, tono.g, tono.b, 1e-3);
    const k = pulido * Math.max(0, Math.min(1, (0.66 - s.rugosidad) / 0.06)) * (1 - s.metal) * (0.25 + 0.75 * Math.min(1, max / 0.3));
    if (k) {
      tono.multiplyScalar(1 / max).lerp(blanco, 0.2);
      s.relieve *= 1 - 0.6 * k; // el grano partiría el reflejo en manchas
      mat.roughness = Math.min(s.rugosidad, s.rugosidad + (0.3 - s.rugosidad) * k);
      mat.ior += (2.333 - mat.ior) * k;
    }
    mat.specularColor.copy(blanco).lerp(tono, k);
    m.pulido.value = k;
  }
  mat.metalness = s.metal;
  mat.clearcoat = Math.max(0.001, s.barniz);
  mat.clearcoatRoughness = s.rugosidadBarniz;
  mat.sheen = Math.max(0.001, s.lustre);
  mat.sheenRoughness = tipo === 'satin' ? 0.3 : 0.45;
  // El lustre toma el tono de la zona, aclarado. En una tela, tanto como lo clara que sea: en una negra, un lustre blanquecino la hace verse gris.
  tmp.set(color);
  const claro = tipo === 'tela' ? Math.sqrt(0.2126 * tmp.r + 0.7152 * tmp.g + 0.0722 * tmp.b) : 1;
  mat.sheenColor.copy(tmp).lerp(tmp.clone().setRGB(1, 1, 1), 0.35 * claro);
  m.relieve.value = s.relieve * (tipo === 'vivo' ? 0.5 : 1);
}
