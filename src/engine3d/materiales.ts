import { Color, DoubleSide, Matrix4, MeshPhysicalMaterial, Vector4, type Texture } from 'three';
import type { Superficie, TipoPieza } from './tipos';

export interface TexturasPiel {
  frente: Texture;
  atras: Texture;
  grano: Texture;
  trenza: Texture;
  ventana: [number, number, number, number];
}

/** Material de una pieza, con los controles que cambian al vuelo sin recompilar. */
export interface MaterialPieza {
  material: MeshPhysicalMaterial;
  pulso: { value: number };
  relieve: { value: number };
}

/** Superficies de las piezas que no llevan acabado elegible. */
const FIJAS: Partial<Record<TipoPieza, Partial<Superficie>>> = {
  satin: { rugosidad: 0.30, metal: 0.45, barniz: 0, lustre: 1, relieve: 0 },
  agujeta: { rugosidad: 0.82, metal: 0, barniz: 0, lustre: 0.35, relieve: 1 },
  hilo: { rugosidad: 0.7, metal: 0, barniz: 0, lustre: 0.3, relieve: 0 },
  hule: { rugosidad: 0.42, metal: 0, barniz: 0.15, lustre: 0, relieve: 0 },
  orificio: { rugosidad: 0.95, metal: 0, barniz: 0, lustre: 0, relieve: 0 },
  calcomania: { rugosidad: 0.46, metal: 0, barniz: 0, lustre: 0, relieve: 0.8 },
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
const FRAG_PIEL = /* glsl */ `
{
  vec3 nO = normalize(vObjN);
  vec2 uvP = vec2((vObjP.x - uVentana.x) / (uVentana.y - uVentana.x), (vObjP.y - uVentana.z) / (uVentana.w - uVentana.z));
  vec3 arruga = nO.z > 0.0 ? texture2D(uFrente, uvP).xyz : texture2D(uAtras, uvP).xyz;
  float cara = smoothstep(0.10, 0.50, abs(nO.z));
  vec2 dA = (arruga.xy - 0.5) * 2.0 * cara;
  vec3 w = pow(abs(nO), vec3(4.0)); w /= (w.x + w.y + w.z);
  vec3 gX = texture2D(uGrano, vObjP.zy * 0.62).xyz - vec3(0.5);
  vec3 gY = texture2D(uGrano, vObjP.xz * 0.62).xyz - vec3(0.5);
  vec3 gZ = texture2D(uGrano, vObjP.xy * 0.62).xyz - vec3(0.5);
  vec3 dG = vec3(0.0, gX.y, gX.x) * w.x + vec3(gY.x, 0.0, gY.y) * w.y + vec3(gZ.x, gZ.y, 0.0) * w.z;
  altoGrano = (gX.z * w.x + gY.z * w.y + gZ.z * w.z);
  nO = normalize(nO + vec3(dA, 0.0) * 0.62 + dG * 0.13 * uRelieve);
  normal = normalize(normalMatrix * nO) * faceDirection;
  cavidad = clamp(1.0 + (arruga.z - 0.5) * 1.5 * cara + altoGrano * 0.10 * uRelieve, 0.35, 1.2);
}
`;

/** Trenza de la agujeta sobre su propio mapeo (u a lo largo, v alrededor). */
const FRAG_TRENZA = /* glsl */ `
{
  vec3 t = texture2D(uGrano, vec2(vUvPieza.x * 1.35, vUvPieza.y * 2.0)).xyz;
  vec3 q0 = dFdx(-vViewPosition), q1 = dFdy(-vViewPosition);
  vec2 s0 = dFdx(vUvPieza), s1 = dFdy(vUvPieza);
  vec3 T = normalize(q0 * s1.y - q1 * s0.y + vec3(1e-6)), B = normalize(-q0 * s1.x + q1 * s0.x + vec3(1e-6));
  normal = normalize(normal + (T * (t.x - 0.5) + B * (t.y - 0.5)) * 1.5);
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

const FRAG_OCLUSION = /* glsl */ `
{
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

export function crearMaterial(tipo: TipoPieza, matriz: Matrix4, tex: TexturasPiel, textura?: Texture): MaterialPieza {
  const pulso = { value: 0 };
  const relieve = { value: 1 };
  // clearcoat y sheen arrancan en >0 para que three compile una sola variante: cambiar de acabado no recompila.
  const material = new MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.55, clearcoat: 0.001, sheen: 0.001, sheenRoughness: 0.45, envMapIntensity: 1 });
  if (tipo === 'satin') {
    material.side = DoubleSide;
    // Vista de canto, la pared interior asomaba como una raya a través de la piel: se empuja hacia atrás según su pendiente.
    material.polygonOffset = true;
    material.polygonOffsetFactor = 4;
    material.polygonOffsetUnits = 4;
  }
  if (tipo === 'calcomania') {
    material.map = textura ?? null;
    material.transparent = true;
    material.depthWrite = false;
    material.polygonOffset = true;
    material.polygonOffsetFactor = -2;
    material.polygonOffsetUnits = -4;
  }
  if (tipo === 'hule') material.map = textura ?? null;
  const v = tex.ventana;
  const esPiel = tipo === 'piel' || tipo === 'calcomania' || tipo === 'vivo';
  const detalle = esPiel ? FRAG_PIEL : tipo === 'agujeta' ? FRAG_TRENZA : tipo === 'hule' ? FRAG_HULE : '';
  material.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, {
      uPieza: { value: matriz },
      uFrente: { value: tex.frente },
      uAtras: { value: tex.atras },
      uGrano: { value: tipo === 'agujeta' ? tex.trenza : tipo === 'hule' ? textura : tex.grano },
      uVentana: { value: new Vector4(...v) },
      uRelieve: relieve,
      uPulso: pulso,
    });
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
      .replace('#include <common>', `#include <common>\n${FRAG_DECL}`)
      .replace('#include <map_fragment>', tipo === 'hule' ? 'diffuseColor.rgb *= vec3(texture2D(map, vMapUv).r);' : '#include <map_fragment>')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${detalle}\ndiffuseColor.rgb *= cavidad;`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${FRAG_PULSO}`)
      .replace('#include <aomap_fragment>', FRAG_OCLUSION);
    // El detalle se calcula después de leer la rugosidad: el grano la varía un poco, como la piel real.
    if (esPiel) s.fragmentShader = s.fragmentShader.replace('#include <lights_physical_fragment>', 'roughnessFactor = clamp(roughnessFactor - altoGrano * 0.22 * uRelieve, 0.05, 1.0);\n#include <lights_physical_fragment>');
  };
  if (tipo === 'agujeta' || tipo === 'hule') material.defines = { ...material.defines, CON_UV: '' };
  if (tipo === 'satin') material.defines = { ...material.defines, ES_SATIN: '' };
  material.customProgramCacheKey = () => `cruzada-${tipo}`;
  if (tipo === 'vivo') relieve.value = 0.5;
  return { material, pulso, relieve };
}

const tmp = new Color();

export function aplicarSuperficie(m: MaterialPieza, tipo: TipoPieza, color: string, sup: Superficie | null) {
  const s = { rugosidad: 0.55, metal: 0, barniz: 0, rugosidadBarniz: 0.1, lustre: 0, relieve: 1, ...(sup ?? {}), ...(FIJAS[tipo] ?? {}) };
  const mat = m.material;
  mat.color.set(color);
  mat.roughness = s.rugosidad;
  mat.ior = tipo === 'piel' ? 1.75 : 1.5; // la piel acabada refleja más que un plástico: brillos suaves pero visibles
  mat.metalness = s.metal;
  mat.clearcoat = Math.max(0.001, s.barniz);
  mat.clearcoatRoughness = s.rugosidadBarniz;
  mat.sheen = Math.max(0.001, s.lustre);
  mat.sheenRoughness = tipo === 'satin' ? 0.3 : 0.45;
  // El lustre toma el tono de la zona, aclarado.
  mat.sheenColor.copy(tmp.set(color)).lerp(tmp.clone().setRGB(1, 1, 1), 0.35);
  m.relieve.value = s.relieve * (tipo === 'vivo' ? 0.5 : 1);
}
