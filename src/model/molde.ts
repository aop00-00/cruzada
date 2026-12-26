import { z } from 'zod';

export const VistaIdSchema = z.string().min(1);
export type VistaId = z.infer<typeof VistaIdSchema>;

const hex = z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Debe ser un color hex como #FF0000');
const dimensiones = z.object({ ancho: z.number().int().positive(), alto: z.number().int().positive() });

/** Cómo se llama lo que se diseña. De aquí salen todos los textos de la app: ver `producto.ts`. */
export const ProductoSchema = z.object({
  /** En minúsculas y singular: guante, careta, protector. */
  nombre: z.string().regex(/^[a-záéíóúñü ]+$/, 'Va en minúsculas: «guante»'),
  genero: z.enum(['m', 'f']),
});
export type Producto = z.infer<typeof ProductoSchema>;

/** Lado del producto con capas 2D. Los productos sólo 3D no llevan ninguno. */
export const VistaSchema = z.object({
  id: VistaIdSchema,
  nombre: z.string().min(1),
  /** Tamaño de los PNG de {vista}/ (exportación). */
  completa: dimensiones,
  /** Tamaño de los PNG de {vista}/1024/ (pantalla). */
  preview: dimensiones,
});
export type Vista = z.infer<typeof VistaSchema>;

export const ZonaSchema = z.object({
  id: z.string().min(1),
  numero: z.number().int().positive(),
  nombre: z.string().min(1),
  /** Color plano que identifica la zona en zones.png. */
  colorId: hex,
  /** Desde dónde se ve: ids de `vistas` (2D) o de `modelo3d.vistas`. */
  vistas: z.array(VistaIdSchema).min(1),
  acabadosPermitidos: z.array(z.string().min(1)).min(1),
  colorPorDefecto: z.string().min(1),
  materialPorDefecto: z.string().min(1).optional(),
  acabadoPorDefecto: z.string().min(1).optional(),
});
export type Zona = z.infer<typeof ZonaSchema>;

const SuperficieSchema = z.object({
  rugosidad: z.number().min(0).max(1),
  metal: z.number().min(0).max(1),
  barniz: z.number().min(0).max(1),
  rugosidadBarniz: z.number().min(0).max(1),
  lustre: z.number().min(0).max(1),
  relieve: z.number().min(0).max(2),
});

/** Parámetros de simulación de un acabado (ver engine/finishes.ts). */
export const AcabadoSchema = z.object({
  id: z.string().min(1),
  nombre: z.string().min(1),
  /** Opacidad de highlights.png en modo screen (0-1). */
  brillo: z.number().min(0).max(1),
  /** Pasada extra de shading en multiply para más contraste (0-1). */
  contrasteSombra: z.number().min(0).max(1).default(0),
  /** Cuánto del brillo se tiñe con el color de la zona (0-1). */
  tinteBrillo: z.number().min(0).max(1).default(0),
  /** Intensidad de un degradado sutil sobre la zona (0-1). */
  gradiente: z.number().min(0).max(1).default(0),
  /** Propiedades físicas para el modelo 3D. */
  superficie: SuperficieSchema.optional(),
});
export type Acabado = z.infer<typeof AcabadoSchema>;

export const AreaLogoSchema = z.object({
  id: z.string().min(1),
  nombre: z.string().min(1),
  vista: VistaIdSchema,
});
export type AreaLogo = z.infer<typeof AreaLogoSchema>;

const ruta = z.string().min(1);
const grados = z.number().min(-360).max(360);
const vec3 = z.tuple([z.number(), z.number(), z.number()]);

/** Aplicación de un logo: impreso, bordado, hule… */
export const AplicacionSchema = z.object({
  id: z.string().min(1),
  nombre: z.string().min(1),
  detalle: z.string().min(1),
  tecnica: z.enum(['plano', 'bordado', 'hule', 'grabado']),
  /** Material del catálogo que limita sus colores (el hilo). Sin este dato, van todos. */
  materialId: z.string().min(1).optional(),
  /** De qué es su color: hilo, tinta… Sin este dato, sólo «color». */
  insumo: z.string().min(1).optional(),
  superficie: SuperficieSchema,
});
export type Aplicacion = z.infer<typeof AplicacionSchema>;

export const LogoSchema = z.object({
  nombre: z.string().min(1),
  /** El visor mezcla hasta dos imágenes por logo. */
  capas: z.array(z.object({ textura: ruta, zona: z.string().min(1).optional() })).min(1).max(2),
  relieve: ruta,
  puntadas: ruta,
  centro: vec3,
  eje: vec3,
  medida: z.tuple([z.number().positive(), z.number().positive()]),
  aplicacion: z.string().min(1),
  malla: z.string().min(1).optional(),
  escala: z.tuple([z.number().positive(), z.number().positive()]),
});

/** La luz propia de un producto. Cada valor se explica en `Estudio3D` (engine3d/tipos.ts). */
const EstudioSchema = z.object({
  fondo: z.tuple([z.number().min(0), z.number().min(0), z.number().min(0)]),
  cajas: z.array(z.object({ nombre: z.string().min(1), lugar: vec3, medida: z.tuple([z.number().positive(), z.number().positive()]), intensidad: z.number().positive() })),
  orilla: z.number().min(0).max(1),
  clave: z.number().min(0),
  difusa: z.number().positive(),
  claros: z.number().min(0),
  sombra: z.number().min(0).max(1),
  metalNegro: z.number().min(0).max(1),
});

/** Reglas para los logos y textos que agrega quien diseña. */
export const PropiosSchema = z.object({
  /** Aplicación con la que llegan. */
  aplicacion: z.string().min(1),
  /** Raíz del área y largo máximo de un logo recién puesto, en unidades del modelo. */
  tamano: z.number().positive(),
  largo: z.number().positive(),
  escala: z.tuple([z.number().positive(), z.number().positive()]),
  /** Cuántos se pueden poner en un diseño. */
  maximo: z.number().int().positive(),
});
export type Propios = z.infer<typeof PropiosSchema>;

export const Modelo3DSchema = z.object({
  glb: ruta,
  ventana: z.tuple([z.number(), z.number(), z.number(), z.number()]),
  pielFrente: ruta,
  pielAtras: ruta,
  /** La piel vista de lado, para lo que se ve por todos lados: desde -x (derecha de quien lo usa) y desde +x. Las tres van juntas. */
  pielDerecha: ruta.optional(),
  pielIzquierda: ruta.optional(),
  /** z0, z1, y0, y1 */
  ventanaLados: z.tuple([z.number(), z.number(), z.number(), z.number()]).optional(),
  grano: ruta,
  trenza: ruta,
  /** Nombre de la malla en el GLB → zona y tipo de material. */
  piezas: z.record(
    z.string(),
    z.object({
      zona: z.string().min(1).optional(),
      tipo: z.enum(['piel', 'vivo', 'satin', 'agujeta', 'hule', 'hilo', 'orificio', 'tela', 'herraje']),
      color: hex.optional(),
      textura: ruta.optional(),
      /** Tela: repeticiones de su textura por unidad. */
      escalaTextura: z.number().positive().optional(),
      /** Qué tanto brilla como vivo pulido (ver `Pieza3D`). */
      pulido: z.number().min(0).max(1).optional(),
    }),
  ),
  /** Logos que se pueden mover por la piel. */
  logos: z.record(z.string(), LogoSchema).default({}),
  aplicaciones: z.array(AplicacionSchema).default([]),
  /** Si falta, no se pueden agregar logos ni textos. */
  propios: PropiosSchema.optional(),
  vistas: z.array(z.object({ id: z.string().min(1), nombre: z.string().min(1), guante: z.enum(['izquierdo', 'derecho', 'par', 'unico']), giro: grados, inclinacion: grados })).min(1),
  /** Centro y tamaño de lo que debe caber en pantalla en cualquier giro. Sin él, las medidas del guante. */
  encuadre: z.object({ centro: z.tuple([z.number(), z.number()]), alto: z.number().positive(), ancho: z.number().positive() }).optional(),
  /** Sin él, el estudio del guante. */
  estudio: EstudioSchema.optional(),
  /** La hoja para el proveedor: qué vistas lleva siempre. */
  ficha: z.object({ vistas: z.array(z.string().min(1)).min(1) }).optional(),
});

/** El mismo modelo con cada ruta de archivo cambiada por `f`. */
export const conRutas = (m: z.infer<typeof Modelo3DSchema>, f: (ruta: string) => string): z.infer<typeof Modelo3DSchema> => ({
  ...m, glb: f(m.glb), pielFrente: f(m.pielFrente), pielAtras: f(m.pielAtras), grano: f(m.grano), trenza: f(m.trenza),
  ...(m.pielDerecha && { pielDerecha: f(m.pielDerecha) }), ...(m.pielIzquierda && { pielIzquierda: f(m.pielIzquierda) }),
  piezas: Object.fromEntries(Object.entries(m.piezas).map(([k, p]) => [k, p.textura ? { ...p, textura: f(p.textura) } : p])),
  logos: Object.fromEntries(Object.entries(m.logos).map(([k, l]) => [k, { ...l, capas: l.capas.map((c) => ({ ...c, textura: f(c.textura) })), relieve: f(l.relieve), puntadas: f(l.puntadas) }])),
});

/** `public/moldes/index.json`: qué se puede diseñar, en el orden en que se ofrece. */
export const IndiceSchema = z.object({
  moldes: z.array(z.object({ id: z.string().min(1), nombre: z.string().min(1), ruta, /** Su foto en blanco, para elegirlo. */ foto: ruta.optional() })).min(1),
});

export const MoldeSchema = z
  .object({
    id: z.string().min(1),
    nombre: z.string().min(1),
    producto: ProductoSchema.default({ nombre: 'guante', genero: 'm' }),
    provisional: z.boolean().default(false),
    notaProvisional: z.string().optional(),
    /** Capas 2D, para los equipos sin WebGL. */
    vistas: z.array(VistaSchema).default([]),
    zonas: z.array(ZonaSchema).min(1),
    acabados: z.array(AcabadoSchema).min(1),
    areasLogo: z.array(AreaLogoSchema).default([]),
    /** Modelo 3D. Si falta, la app usa las capas 2D. */
    modelo3d: Modelo3DSchema.optional(),
  })
  .superRefine((m, ctx) => {
    const unicos = (lista: string[], campo: string) => {
      const vistos = new Set<string>();
      for (const v of lista) {
        if (vistos.has(v)) ctx.addIssue({ code: 'custom', message: `${campo} repetido: ${v}` });
        vistos.add(v);
      }
    };
    unicos(m.zonas.map((z) => z.id), 'id de zona');
    unicos(m.zonas.map((z) => z.colorId.toUpperCase()), 'colorId de zona');
    unicos(m.vistas.map((v) => v.id), 'vista');
    if (!m.vistas.length && !m.modelo3d) ctx.addIssue({ code: 'custom', message: 'Sin vistas 2D ni modelo 3D no hay qué enseñar' });
    const lados = new Set([...m.vistas, ...(m.modelo3d?.vistas ?? [])].map((v) => v.id));
    for (const { id, vista } of [...m.zonas.flatMap((z) => z.vistas.map((vista) => ({ id: `La zona ${z.id}`, vista }))), ...m.areasLogo.map((a) => ({ id: `El área ${a.id}`, vista: a.vista }))])
      if (!lados.has(vista)) ctx.addIssue({ code: 'custom', message: `${id} usa una vista que no existe: ${vista}` });
    if (m.modelo3d) {
      const { vistas, pielDerecha, pielIzquierda, ventanaLados } = m.modelo3d;
      unicos(vistas.map((v) => v.id), 'vista 3D');
      if (new Set(vistas.map((v) => v.guante === 'unico')).size > 1) ctx.addIssue({ code: 'custom', message: 'Un producto es un par o una sola pieza: «unico» va en todas sus vistas o en ninguna' });
      if (new Set([pielDerecha, pielIzquierda, ventanaLados].map((v) => v === undefined)).size > 1) ctx.addIssue({ code: 'custom', message: 'pielDerecha, pielIzquierda y ventanaLados van juntas' });
      const zonas = new Set(m.zonas.map((z) => z.id));
      const conPieza = new Set<string>();
      for (const [nombre, p] of Object.entries(m.modelo3d.piezas)) {
        if (!p.zona) continue;
        if (!zonas.has(p.zona)) ctx.addIssue({ code: 'custom', message: `La pieza 3D ${nombre} apunta a una zona que no existe: ${p.zona}` });
        conPieza.add(p.zona);
      }
      unicos(m.modelo3d.aplicaciones.map((a) => a.id), 'aplicación');
      const aplicaciones = new Set(m.modelo3d.aplicaciones.map((a) => a.id));
      for (const [id, l] of Object.entries(m.modelo3d.logos)) {
        for (const { zona } of l.capas) {
          if (!zona) continue;
          if (!zonas.has(zona)) ctx.addIssue({ code: 'custom', message: `El logo ${id} apunta a una zona que no existe: ${zona}` });
          conPieza.add(zona);
        }
        if (!aplicaciones.has(l.aplicacion)) ctx.addIssue({ code: 'custom', message: `El logo ${id} usa una aplicación que no existe: ${l.aplicacion}` });
        if (l.malla && !(l.malla in m.modelo3d.piezas)) ctx.addIssue({ code: 'custom', message: `El logo ${id} usa una pieza que no existe: ${l.malla}` });
        if (l.escala[0] > 1 || l.escala[1] < 1) ctx.addIssue({ code: 'custom', message: `La escala del logo ${id} debe incluir su tamaño original (1)` });
      }
      for (const v of m.modelo3d.ficha?.vistas ?? []) if (!m.modelo3d.vistas.some((x) => x.id === v)) ctx.addIssue({ code: 'custom', message: `La ficha usa una vista que no existe: ${v}` });
      const p = m.modelo3d.propios;
      if (p && !aplicaciones.has(p.aplicacion)) ctx.addIssue({ code: 'custom', message: `Los logos propios usan una aplicación que no existe: ${p.aplicacion}` });
      if (p && (p.escala[0] > 1 || p.escala[1] < 1)) ctx.addIssue({ code: 'custom', message: 'La escala de los logos propios debe incluir su tamaño original (1)' });
      for (const z of zonas) if (!conPieza.has(z)) ctx.addIssue({ code: 'custom', message: `La zona ${z} no tiene pieza ni logo en el modelo 3D` });
    }
    const acabados = new Set(m.acabados.map((a) => a.id));
    for (const z of m.zonas) {
      for (const a of z.acabadosPermitidos) {
        if (!acabados.has(a)) ctx.addIssue({ code: 'custom', message: `La zona ${z.id} usa un acabado que no existe: ${a}` });
      }
    }
  });
export type Molde = z.infer<typeof MoldeSchema>;

export function zonasDeVista(molde: Molde, vista: VistaId): Zona[] {
  return molde.zonas.filter((z) => z.vistas.includes(vista));
}
