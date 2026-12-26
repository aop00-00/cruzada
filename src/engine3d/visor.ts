import {
  AmbientLight, Box3, BufferAttribute, BufferGeometry, CanvasTexture, DataTexture, DirectionalLight, Group, LinearMipmapLinearFilter, Matrix4, Mesh, MeshBasicMaterial, NeutralToneMapping,
  NoColorSpace, PerspectiveCamera, PlaneGeometry, Raycaster, RepeatWrapping, Scene, SRGBColorSpace, TextureLoader, Vector2, Vector3, WebGLRenderer, type Intersection, type Texture,
} from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { anguloEntre, dot, ejeEstable, normalizarGiro, resta, suave, suma, unitario } from './colocacion';
import { crearEstudio } from './estudio';
import { Logos, type DatosLogo, type PielUnida } from './logos';
import { MapaDeZonas, type Camara3D } from './mapa';
import type { Plano } from './plano';
import { aplicarSuperficie, crearMaterial, type MaterialPieza, type TexturasPiel } from './materiales';
import type { Golpe } from './superficie';
import type { EstilosLogos3D, EstilosZonas3D, Lado, Modelo3D, Pieza3D, PoseLogo, Vec3, Vista3D } from './tipos';

const RAD = Math.PI / 180;
const FOV = 16;
/** Las medidas del guante, para los modelos que no traen `encuadre`: centro del cuerpo y tamaño que debe caber en pantalla (unidades). */
const GUANTE = { x: 0.55, y: 7.25, alto: 15.7, ancho: 8.9 }; // el eje de giro va al centro de la silueta, no al del puño
/** Separación entre centros en la vista de par, igual que en la referencia. */
const SEPARACION = 7.9;
/** Grados que se le perdonan a una vista: más que esto ya enseña otro lado. */
const CERCA = 12;
/** Con más acercamiento que éste ya no se ve completo. */
const ENTERO = 1.35;
/** Lo menos que se enseña al retratar un logo de cerca: de uno chico se ve también lo que tiene alrededor. */
const CERCANO = 3.2;
/** Lo menos que mide de ancho (en unidades) una parte donde se pone solo un logo. */
const TIRA = 2.3;

interface PiezaViva extends MaterialPieza {
  def: Pieza3D;
  mallas: Mesh[];
}

/**
 * Qué fotografiar: un lado del guante, completo, o un logo de frente, en el guante que se diga o en el que mejor se ve. `alto` en px. `suelto`: sólo el guante, sin su sombra en el piso, y además
 * dónde quedó cada cosa. `aire`: con espacio alrededor, para que la sombra salga completa.
 */
export type Toma = { vista: Vista3D; alto: number; suelto?: boolean; aire?: boolean } | { logo: string; alto: number; guante?: Lado };
export interface Retrato {
  lienzo: HTMLCanvasElement;
  plano: Plano | null;
}

/** Logo que lleva el dedo. */
interface Tomado {
  id: string;
  grupo: Group;
  /** Del dedo al centro del logo, en px: al tomarlo de una orilla no brinca. */
  dx: number;
  dy: number;
  x: number;
  y: number;
  inicial: PoseLogo;
  /** El dedo todavía no se mueve: el logo tampoco. */
  quieto: boolean;
  /** Desde cuándo está fuera de la silueta, para girar el guante. */
  fuera: number | null;
  /** Falta que el logo termine de voltear hacia su nueva cara. */
  volteando: boolean;
}

/**
 * Visor de un producto: el par de guantes, o una sola pieza (careta, protector). Dibuja sólo cuando algo cambia (no gasta batería en reposo).
 * El guante izquierdo es el espejo del derecho; en reposo muestra el dorso y el derecho la palma,
 * tal como la referencia de Cruzada. Una sola pieza ocupa el lugar del guante derecho y se ve por todos lados: no hay espejo.
 */
export class Visor3D {
  private renderer: WebGLRenderer;
  private escena = new Scene();
  private camara = new PerspectiveCamera(FOV, 1, 10, 200);
  private izq = new Group();
  private der = new Group();
  /** Es una sola pieza, no un par. */
  readonly unico: boolean;
  private medidas: typeof GUANTE;
  /** De abajo a arriba, con todas sus piezas. */
  private alto = 1;
  private piezas = new Map<string, PiezaViva>();
  /** Por dónde van el hilo de las costuras y los orificios: ahí no se imprime ni se borda. */
  private costuras: Vec3[] = [];
  private texturas: Texture[] = [];
  private rayo = new Raycaster();
  private estado: Camara3D = { giro: 0, inclinacion: 0, zoom: 1, mx: 0, my: 0, foco: -1, sep: 13 };
  private meta: Camara3D | null = null;
  /** La animación en curso sólo termina de centrar el guante. */
  private interrumpida = false;
  private origen: Camara3D | null = null;
  private inicioAnim = 0;
  private durAnim = 0;
  private pulsoZona: { zona: string; t0: number } | null = null;
  private raf = 0;
  private sucio = false;
  private vivo = true;
  private logos: Logos | null = null;
  /** Lo último que se pidió ver: después de un retrato se vuelve a poner. */
  private zonasActuales: EstilosZonas3D | null = null;
  private logosActuales: EstilosLogos3D | null = null;
  private seleccionado: string | null = null;
  private tomado: Tomado | null = null;
  /** Los logos que «Traer aquí» achicó para que cupieran: el tamaño que se le pidió y con el que quedaron. */
  private traidos = new Map<string, { pedia: number; quedo: number }>();
  private previo = 0;
  private tam = { w: 1, h: 1 };
  /** Milisegundos del último cuadro (CPU). */
  ultimoCuadroMs = 0;
  /** Se llama después de cada cuadro. */
  alDibujar: (() => void) | null = null;
  /** Dónde está cada zona en la pantalla y cuál es su orilla. */
  readonly mapa: MapaDeZonas;

  constructor(readonly canvas: HTMLCanvasElement, readonly modelo: Modelo3D, private urlBase: string) {
    const { encuadre: e } = modelo;
    this.unico = modelo.vistas[0]?.guante === 'unico';
    this.medidas = e ? { x: e.centro[0], y: e.centro[1], alto: e.alto, ancho: e.ancho } : GUANTE;
    if (this.unico) this.estado.foco = 1;
    this.renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
    this.renderer.toneMapping = NeutralToneMapping; // conserva el tono de los colores del catálogo
    this.renderer.toneMappingExposure = 0.86;
    canvas.addEventListener('webglcontextlost', this.alPerder);
    canvas.addEventListener('webglcontextrestored', this.alRecuperar);
    const v = this;
    this.mapa = new MapaDeZonas({
      renderer: this.renderer, escena: this.escena, camara: this.camara, piezas: this.piezas, izq: this.izq, der: this.der, unico: this.unico,
      get logos() { return v.logos; },
      get tam() { return v.tam; },
      get estado() { return v.estado; },
      set estado(e) { v.estado = e; },
      acomodar: () => this.acomodar(),
      aPantalla: (g, p) => this.aPantalla(g, p),
      rayoLocal: (g, x, y) => this.rayoLocal(g, x, y),
      golpePiel: (x, y) => this.golpePiel(x, y),
      pxPorUnidad: () => this.pxPorUnidad(),
      tocarEn: (x, y) => this.tocarEn(x, y),
      centroEnPantalla: (id) => this.centroEnPantalla(id),
    }, modelo);
  }

  static disponible(): boolean {
    try {
      return !!document.createElement('canvas').getContext('webgl2');
    } catch {
      return false;
    }
  }

  async cargar(): Promise<void> {
    const url = (r: string) => `${this.urlBase}/${r}`;
    const cargador = new TextureLoader();
    const aniso = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
    const tex = async (r: string, o: { color?: boolean; repite?: boolean; voltear?: boolean } = {}) => {
      const t = await cargador.loadAsync(url(r));
      t.colorSpace = o.color ? SRGBColorSpace : NoColorSpace;
      if (o.repite) t.wrapS = t.wrapT = RepeatWrapping;
      t.minFilter = LinearMipmapLinearFilter;
      t.anisotropy = aniso;
      this.texturas.push(t);
      return t;
    };
    const gltf = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
    const nombres = [...new Set([
      ...Object.values(this.modelo.piezas).flatMap((p) => (p.textura ? [p.textura] : [])),
      ...Object.values(this.modelo.logos).flatMap((l) => l.capas.map((c) => c.textura)),
    ])];
    const { pielDerecha, pielIzquierda, ventanaLados } = this.modelo;
    const [lados, glb, frente, atras, grano, trenza, ...extra] = await Promise.all([
      pielDerecha && pielIzquierda && ventanaLados ? Promise.all([tex(pielDerecha), tex(pielIzquierda)]).then(([derecha, izquierda]) => ({ derecha, izquierda, ventana: ventanaLados })) : undefined,
      gltf.loadAsync(url(this.modelo.glb)),
      tex(this.modelo.pielFrente),
      tex(this.modelo.pielAtras),
      tex(this.modelo.grano, { repite: true }),
      tex(this.modelo.trenza, { repite: true }),
      ...nombres.map((n) => tex(n)),
    ]);
    if (!this.vivo) return;
    const deTextura = new Map(nombres.map((n, i) => [n, extra[i]!]));
    const piel: TexturasPiel = { frente: frente!, atras: atras!, grano: grano!, trenza: trenza!, ventana: this.modelo.ventana, ...(lados && { lados }), ...(this.modelo.estudio && { estudio: this.modelo.estudio }) };

    const raiz = glb.scene;
    raiz.updateMatrixWorld(true);
    const caja = new Box3().setFromObject(raiz);
    this.alto = Math.max(0.1, caja.max.y - caja.min.y);
    const mallas: Mesh[] = [];
    raiz.traverse((o) => { if (o instanceof Mesh) mallas.push(o); });
    if (this.unico) this.medidas = queQuepa(this.medidas, mallas);
    const mallasDeLogo = new Map<string, { geo: BufferGeometry; mallas: Mesh[] } | null>(Object.values(this.modelo.logos).flatMap((l) => (l.malla ? [[l.malla, null] as const] : [])));
    const pielMallas: Mesh[] = [];
    for (const m of mallas) {
      const nombre = nombrePieza(m, this.modelo.piezas);
      const def = nombre ? this.modelo.piezas[nombre] : undefined;
      if (!nombre || !def) continue;
      const conVolumen = mallasDeLogo.has(nombre);
      const geo = conVolumen ? enEspacioDelGuante(m) : (m.geometry as BufferGeometry);
      const ao = geo.getAttribute('color');
      geo.setAttribute('aAO', ao ?? new BufferAttribute(new Uint8Array(geo.getAttribute('position').count * 4).fill(245), 4, true));
      geo.deleteAttribute('color');
      const matriz = conVolumen ? new Matrix4() : m.matrixWorld.clone();
      const mat = crearMaterial(def.tipo, matriz, piel, def.textura ? deTextura.get(def.textura) : undefined, def.escalaTextura);
      const viva: PiezaViva = { ...mat, def, mallas: [] };
      if (def.tipo === 'piel') pielMallas.push(m);
      if (def.tipo === 'hilo' || def.tipo === 'orificio') this.costuras.push(...ralos(geo, matriz));
      for (const grupo of this.grupos) {
        // El izquierdo es espejo: el óvalo se voltea para que se lea derecho.
        const copia = new Mesh(grupo === this.izq && def.tipo === 'hule' ? conUvVolteada(geo) : geo, mat.material);
        copia.applyMatrix4(matriz);
        copia.name = nombre;
        viva.mallas.push(copia);
        grupo.add(copia);
      }
      if (conVolumen) mallasDeLogo.set(nombre, { geo, mallas: viva.mallas });
      this.piezas.set(nombre, viva);
    }
    // El contenido se desplaza para girar sobre el centro de la silueta.
    for (const grupo of this.grupos) for (const h of grupo.children) h.position.x -= this.medidas.x;
    const vacia = new DataTexture(new Uint8Array(4), 1, 1);
    vacia.needsUpdate = true;
    this.texturas.push(vacia);
    this.logos = new Logos(
      this.modelo, unirPiel(pielMallas, (n) => this.modelo.piezas[nombrePieza(n, this.modelo.piezas)!]!.zona ?? ''), piel, deTextura, vacia,
      mallasDeLogo as Map<string, { geo: BufferGeometry; mallas: Mesh[] }>, this.grupos, (r) => tex(r), () => this.pedir(), this.medidas.x, aniso,
    );
    this.logos.marcar(this.seleccionado);
    this.izq.scale.x = -1;
    this.escena.add(this.izq, this.der);

    this.escena.environment = crearEstudio(this.renderer, this.modelo.estudio);
    const clave = new DirectionalLight(0xfffaf2, this.modelo.estudio?.clave ?? 1.0);
    clave.position.set(-9, 13, 14);
    this.escena.add(clave, new AmbientLight(0xffffff, 0.06));
    for (const g of this.grupos) sombraDePiso(g, this.medidas.x, this.unico ? this.medidas.ancho * 1.02 : 9.5, this.unico ? this.medidas.ancho * 0.92 : 7.5);
    for (const [, p] of this.piezas) if (!p.def.zona) aplicarSuperficie(p, p.def.tipo, p.def.tipo === 'hule' ? '#FFFFFF' : (p.def.color ?? '#222222'), null, this.modelo.estudio);
    this.pedir();
    setTimeout(() => void this.logos?.prepararToque(), 400);
  }

  aplicar(estilos: EstilosZonas3D) {
    this.zonasActuales = estilos;
    this.vestirZonas(estilos);
    this.pedir();
  }

  private vestirZonas(estilos: EstilosZonas3D) {
    for (const [, p] of this.piezas) {
      const e = p.def.zona ? estilos[p.def.zona] : undefined;
      if (e) aplicarSuperficie(p, p.def.tipo, e.color, e.superficie, this.modelo.estudio, p.def.pulido);
    }
    this.logos?.aplicarZonas(estilos);
  }

  /** Lugar, aplicación, colores y orden de todos los logos. Los de quien diseña que no estén en la lista se quitan. */
  aplicarLogos(estilos: EstilosLogos3D) {
    this.logosActuales = estilos;
    this.logos?.aplicar(estilos, this.tomado?.id ?? null);
    // Deshacer pudo quitar el logo que lleva el dedo.
    if (this.tomado && !this.logos?.pose(this.tomado.id)) this.tomado = null;
    this.pedir();
  }

  redimensionar(w: number, h: number, dpr = Math.min(window.devicePixelRatio || 1, 2)) {
    if (w < 2 || h < 2) return;
    this.tam = { w, h };
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(w, h, false);
    // Cambiar de tamaño borra el lienzo: se vuelve a dibujar antes de que se alcance a ver, para que no parpadee.
    if (this.piezas.size && !this.renderer.getContext().isContextLost()) {
      this.acomodar();
      this.renderer.render(this.escena, this.camara);
    }
    this.pedir();
  }

  /** Los grupos que se dibujan: los dos guantes, o la única pieza. */
  private get grupos() { return this.unico ? [this.der] : [this.izq, this.der]; }

  /** Hacia dónde mira el guante, en grados. */
  get giro() { return this.estado.giro; }

  /** Qué tan grande se vería el guante, sin acercar, en un lienzo de estas medidas (px por unidad). Para estirar la imagen antes de cambiarlo. */
  escalaEn(w: number, h: number): number {
    return Math.min(h / this.medidas.alto, w / this.anchoVisible());
  }

  /**
   * Cómo quedó puesto el guante. `clave` cambia con cada postura y es null mientras se mueve o lleva un logo en el dedo.
   * `vista` es la del molde en la que está, o a la que va; null si se giró a otro lado o se ve de cerca.
   */
  postura(): { clave: string | null; vista: string | null; cerca: boolean } {
    const e = this.estado, va = this.meta && !this.interrumpida ? this.meta : e, { w, h } = this.tam;
    const aparte = (v: Vista3D) => Math.max(Math.abs(normalizarGiro(va.giro - v.giro)), Math.abs(va.inclinacion - v.inclinacion));
    const vista = va.zoom > ENTERO ? undefined : this.modelo.vistas.filter((v) => Math.abs(focoDe(v) - va.foco) < 0.1).sort((a, b) => aparte(a) - aparte(b))[0];
    return {
      clave: this.meta || this.tomado || w <= 2 ? null : `${[e.giro, e.inclinacion, e.zoom, e.mx, e.my, e.foco].map((n) => n.toFixed(2)).join(' ')} ${w} ${h}`,
      vista: vista && aparte(vista) <= CERCA ? vista.id : null,
      cerca: va.zoom > ENTERO,
    };
  }

  irAVista(id: string, ms = 650) {
    const v = this.modelo.vistas.find((x) => x.id === id);
    if (!v) return;
    this.animarA(estadoDeVista(v), ms);
  }

  /** Se aleja hasta que se vea completo, sin girarlo. */
  verCompleto(ms = 650) {
    this.animarA({ ...(this.meta ?? this.estado), zoom: 1, mx: 0, my: 0 }, ms);
  }

  private animarA(meta: Camara3D, ms: number) {
    this.meta = meta;
    this.interrumpida = false;
    // Camino corto: que no dé vueltas de más.
    this.estado.giro = ((this.estado.giro + 180) % 360 + 360) % 360 - 180;
    if (this.meta.giro - this.estado.giro > 180) this.estado.giro += 360;
    if (this.estado.giro - this.meta.giro > 180) this.estado.giro -= 360;
    this.origen = { ...this.estado };
    this.inicioAnim = performance.now();
    this.durAnim = ms;
    if (ms <= 0) { this.estado = { ...this.meta }; this.meta = null; }
    this.pedir();
  }

  /**
   * La persona toma la cámara a media animación. Giro y acercamiento quedan en sus manos, pero se termina de
   * centrar el guante: si no, la vista se quedaría entre los dos. `grupo` = guante del logo que tomó.
   */
  private interrumpir(grupo?: Group) {
    if (!this.meta || (this.interrumpida && !grupo)) return;
    const foco = grupo && this.meta.foco !== 0 ? (grupo === this.izq ? -1 : 1) : this.meta.foco;
    this.animarA({ ...this.estado, foco, sep: this.meta.sep }, 300);
    this.interrumpida = true;
  }

  /** Arrastre del dedo en píxeles CSS. */
  girar(dx: number, dy: number) {
    this.interrumpir();
    this.estado.giro += dx * 0.5;
    this.estado.inclinacion = Math.max(-35, Math.min(75, this.estado.inclinacion + dy * 0.35));
    this.pedir();
  }

  acercar(factor: number, x = this.tam.w / 2, y = this.tam.h / 2) {
    this.interrumpir();
    const e = this.estado, antes = this.altoVisible(), zoom = e.zoom;
    e.zoom = Math.max(0.8, Math.min(5, e.zoom * factor));
    // Lo que está bajo los dedos se queda bajo los dedos.
    const k = (antes / this.tam.h) * (1 - zoom / e.zoom);
    this.desplazarA(e.mx + (x - this.tam.w / 2) * k, e.my + (this.tam.h / 2 - y) * k);
  }

  /** Mueve el encuadre junto con los dedos, en px CSS. Sólo hay a dónde moverse si está acercado. */
  desplazar(dx: number, dy: number) {
    this.interrumpir();
    const k = this.altoVisible() / this.tam.h;
    this.desplazarA(this.estado.mx - dx * k, this.estado.my + dy * k);
  }

  /** Dónde se ve el centro de un logo, en px CSS del canvas; null si no está a la vista. */
  centroEnPantalla(id: string): { x: number; y: number } | null {
    this.acomodar();
    const grupo = this.guanteALaVista(id);
    return grupo && this.aPantalla(grupo, this.logos!.pose(id)!.centro);
  }

  /** El encuadre nunca sale de lo que se ve sin acercar. */
  private desplazarA(mx: number, my: number) {
    const e = this.estado, alto = this.altoVisible(), libre = Math.max(0, (alto * e.zoom - alto) / 2);
    const lx = libre * (this.tam.w / this.tam.h);
    e.mx = Math.max(-lx, Math.min(lx, mx));
    e.my = Math.max(-libre, Math.min(libre, my));
    this.pedir();
  }

  /** Unidades del guante que caben de alto en la pantalla. */
  private altoVisible(): number {
    return Math.max(this.medidas.alto, this.anchoVisible() / (this.tam.w / this.tam.h)) / this.estado.zoom;
  }

  /** Lo que debe caber de ancho: un guante, o los dos. */
  private anchoVisible(): number {
    return this.medidas.ancho + (1 - Math.min(1, Math.abs(this.estado.foco))) * SEPARACION;
  }

  /**
   * Qué hay bajo un punto (px CSS dentro del canvas). Un logo gana sobre la piel que tiene debajo;
   * las piezas fijas (hilo, orificios) no bloquean.
   */
  tocarEn(x: number, y: number): { zona: string | null; logo: string | null } {
    this.acomodar();
    this.rayo.setFromCamera(this.ndc(x, y), this.camara);
    const golpes: Intersection[] = [];
    for (const g of [this.izq, this.der]) if (g.visible) this.rayo.intersectObject(g, true, golpes);
    const visibles = golpes.filter((h) => h.object.visible).sort((a, b) => a.distance - b.distance);
    const primero = visibles[0];
    const zonaDeLogo = (id: string) => this.logos!.def(id)!.zona;
    if (primero && this.logos) {
      const conVolumen = this.logos.deMalla(primero.object.name);
      if (conVolumen) return { zona: zonaDeLogo(conVolumen), logo: conVolumen };
      const g = this.golpePiel(x, y);
      const logo = g && g.t <= primero.distance + 0.25 ? this.logos.logoEn(g.punto, g.normal, 10 / this.pxPorUnidad(), g.grupo === this.izq) : null;
      if (logo) return { zona: zonaDeLogo(logo), logo };
    }
    for (const h of visibles) {
      const p = this.piezas.get(h.object.name);
      if (p?.def.zona && h.distance <= primero!.distance + 1.2) return { zona: p.def.zona, logo: null };
    }
    return { zona: null, logo: null };
  }

  /** Logo cuyo marco (con margen para el dedo) está bajo el punto. Con `id` sólo revisa ese. */
  logoBajo(x: number, y: number, id?: string, margenPx = 14): string | null {
    if (!this.logos) return null;
    this.acomodar();
    const g = this.golpePiel(x, y);
    if (!g) return null;
    const margen = margenPx / this.pxPorUnidad();
    // Sin id manda el dibujo: la caja del caballero cubre piel que no es logo.
    if (id === undefined) return this.logos.logoEn(g.punto, g.normal, margen, g.grupo === this.izq);
    return this.logos.distanciaACaja(id, g.punto, g.normal) <= margen ? id : null;
  }

  /** Dibuja el marco de selección sobre la piel. */
  seleccionarLogo(id: string | null) {
    this.seleccionado = id;
    this.logos?.marcar(id);
    this.pedir();
  }

  /** Empieza a mover un logo con el dedo en (x, y). */
  tomarLogo(id: string, x: number, y: number): boolean {
    const pose = this.logos?.pose(id);
    if (!pose) return false;
    this.acomodar();
    const grupo = this.golpePiel(x, y)?.grupo ?? this.guanteALaVista(id);
    if (!grupo) return false;
    this.interrumpir(grupo);
    const c = this.aPantalla(grupo, pose.centro);
    // Si el centro quedó del otro lado del guante, lo que sigue al dedo es el centro: así el logo viene a este lado.
    const [dx, dy] = this.deFrente(grupo, pose) ? [c.x - x, c.y - y] : [0, 0];
    this.tomado = { id, grupo, dx, dy, x, y, quieto: true, inicial: pose, fuera: null, volteando: false };
    return true;
  }

  arrastrarLogo(x: number, y: number) {
    if (!this.tomado) return;
    if (Math.hypot(x - this.tomado.x, y - this.tomado.y) > 0.5) this.tomado.quieto = false;
    this.tomado.x = x;
    this.tomado.y = y;
    this.pedir(); // se coloca en el siguiente cuadro: varios movimientos del dedo cuentan como uno
  }

  /** Dos dedos: agrandar y girar. Grados en el sentido que se ve en pantalla. */
  transformarLogo(factor: number, grados: number) {
    const t = this.tomado, def = t && this.logos!.def(t.id), pose = t && this.logos!.pose(t.id);
    if (!t || !def || !pose) return;
    pose.escala = Math.max(def.escala[0], Math.min(def.escala[1], pose.escala * factor));
    pose.giro = normalizarGiro(pose.giro + (t.grupo === this.izq ? -grados : grados));
    this.logos!.mover(t.id, pose);
    this.pedir();
  }

  /** Suelta el logo. Devuelve su nuevo lugar, o null si no cambió. */
  soltarLogo(): PoseLogo | null {
    const t = this.tomado;
    if (!t) return null;
    this.acomodar();
    this.llevar(0);
    this.tomado = null;
    this.pedir();
    const p = this.logos!.pose(t.id)!;
    if (!mismaPose(p, t.inicial)) return p;
    this.logos!.reponer(t.id); // el diseño pudo cambiar mientras estaba tomado (deshacer)
    return null;
  }

  /** Coloca el logo en el mejor espacio libre de lo que se está viendo, lo más al centro posible. Null si de ese lado no hay. */
  traerLogo(id: string): PoseLogo | null {
    const pose = this.logos?.pose(id);
    if (!pose) return null;
    // Si se achicó al traerlo y nadie le ha cambiado el tamaño, se parte del que tenía: si no, cada vez quedaría más chico.
    const antes = this.unico ? this.traidos.get(id) : undefined;
    if (antes && Math.abs(antes.quedo - pose.escala) < 1e-4) pose.escala = antes.pedia;
    const nueva = this.buscarLugar(this.logos!.def(id)!, pose, id);
    if (!nueva) return null;
    this.traidos.set(id, { pedia: pose.escala, quedo: nueva.escala });
    this.logos!.mover(id, nueva);
    this.pedir();
    return this.logos!.pose(id);
  }

  /** Dónde poner un logo que todavía no existe: un espacio libre de lo que se está viendo. Dice también sobre qué zona queda. Null si de ese lado no hay; `aunqueSea`: el menos malo. */
  lugarNuevo(medida: [number, number], escala: [number, number], aunqueSea = false): { pose: PoseLogo; zona: string | null } | null {
    if (!this.logos) return null;
    const def: DatosLogo = { medida, escala, base: null, zona: null };
    const pose = this.buscarLugar(def, { centro: [0, 0, 0], eje: [0, 0, -1], escala: 1, giro: 0 }, null, aunqueSea);
    return pose && { pose, zona: this.logos.zonaEn(pose.centro, pose.eje) };
  }

  private buscarLugar(def: DatosLogo, pose: PoseLogo, id: string | null, aunqueSea = false, alOtro = false): PoseLogo | null {
    if (this.meta) this.estado = { ...this.meta }; // a media animación: se coloca en la vista a la que iba
    this.meta = null;
    this.acomodar();
    const logos = this.logos!, otros = logos.ids.filter((o) => o !== id), libreDePiezas = this.unico ? this.mapa.despejada() : null;
    const px = this.pxPorUnidad(), { foco } = this.estado;
    /** En una sola pieza: las tiras, y donde la marca ya va grabada. Ahí un logo queda apretado aunque quepa. */
    const apretadas = this.unico ? this.mapa.angostas(TIRA) : new Set<string>();
    if (this.unico) for (const l of Object.values(this.modelo.logos)) if (l.aplicacion === 'grabado') apretadas.add(logos.zonaEn(l.centro, l.eje) ?? '');
    /** Orillas en pantalla de lo que se alcanza a ver de un guante. */
    const aLaVista = (g: Group) => {
      const { x } = this.aPantalla(g, [this.medidas.x, this.medidas.y, 0]), medio = (this.unico ? this.medidas.ancho / 3 : 3) * px;
      return [Math.max(0, x - medio), Math.min(this.tam.w, x + medio)] as const;
    };
    const cuanto = (g: Group) => { const [a, b] = aLaVista(g); return Math.max(0, b - a); };
    const [suyo, otro] = pose.eje[2] < 0 ? [this.izq, this.der] : [this.der, this.izq];
    // En el par se queda en su guante, salvo que se haya acercado al otro.
    const grupo = foco < -0.5 ? this.izq : foco > 0.5 ? this.der : (cuanto(otro) > 1.5 * cuanto(suyo)) !== alOtro ? otro : suyo;
    const [desde, hasta] = aLaVista(grupo), c = { x: (desde + hasta) / 2, y: this.tam.h / 2 };
    const [w, h] = def.medida.map((v) => v * pose.escala * px * 0.5) as [number, number], min = def.escala[0] / pose.escala;
    const abierto = (x: number, y: number) => !this.golpeEn(grupo, x, y) && this.dentro(grupo, x, y);
    // El giro es el que se ve en pantalla; en el guante izquierdo, que es un espejo, va al revés.
    const giro = pose.giro * RAD * (grupo === this.izq ? -1 : 1), cos = Math.cos(giro), sen = Math.sin(giro);
    /** Espacio que se le deja alrededor: pegado a otro logo o a una costura se ve apretado. */
    const AIRE = 0.2, aire = AIRE * px;
    /** Cortado, encimado o sobre otra zona, por punto; y lo que se suma por estorbar aunque sea en uno: ahí no se puede imprimir ni bordar. */
    const CORTADO = 8, OTRA_ZONA = 0.6, ESTORBA = 12;
    /** Qué tan malo es que el logo llegue a ese punto. `orilla`: es de los de afuera, que ya llevan el aire. `lado`: hacia dónde queda de su centro. */
    const costo = (x: number, y: number, orilla: boolean, lado: number, centro: Golpe, zona: string | null) => {
      if (!this.enPantalla(x, y)) return CORTADO;
      if (libreDePiezas && !libreDePiezas(x, y)) return CORTADO; // un ribete, una correa o las agujetas le pasan por encima
      const g = this.golpeEn(grupo, x, y);
      // Las agujetas y el vivo tapan además un poco de la piel que está junto a la abertura.
      if (!g ? this.dentro(grupo, x, y) : orilla && lado && abierto(x + lado * 0.25 * px, y)) return CORTADO;
      if (!g) return 4; // da la vuelta: no se vería completo
      const vecino = Math.min(9, ...otros.map((o) => logos.distanciaACaja(o, g.punto, g.normal)));
      if (vecino < 0.1) return vecino < (orilla ? -AIRE : 0) ? CORTADO : 4; // encimado, o sólo apretado
      if (!mismaCara(g.punto, centro.punto, centro.normal)) return 4; // cruza el pliegue del pulgar
      if (this.unico && escalon(g, centro)) return CORTADO;
      return logos.zonaDe(g.tri) !== zona ? OTRA_ZONA : g.frente < 0.45 ? 1.5 : 0;
    };
    const verlos = (ps: Vec3[]) => ps.map((p) => ({ p, ...this.aPantalla(grupo, p) }));
    // Un logo chico cabe entero entre dos de los puntos con que se revisa el nuevo: se ve también al revés, cuánto de él quedaría debajo.
    const hilos = verlos(this.costuras), ajenos = verlos(otros.flatMap((o) => logos.repartido(o, this.unico ? 0.3 : undefined))); // un letrero delgado pasaba entre dos puntos de la espada
    /** Con qué tamaño empezaría a tapar cada uno de esos puntos si se pusiera ahí. */
    const alcances = (puntos: typeof hilos, x: number, y: number, { punto, normal }: Golpe) => puntos.flatMap(({ p, x: hx, y: hy }) => {
      const dx = hx - x, dy = hy - y;
      return mismaCara(p, punto, normal) ? Math.max((Math.abs(dx * cos + dy * sen) - aire) / w, (Math.abs(dy * cos - dx * sen) - aire) / h) : [];
    });
    // Más chico es mejor que cortado o encimado. A uno que ya tenía tamaño no se le baja de la mitad.
    const tallas = (cada?: number, tope?: number) => {
      const t: { k: number; puntos: [number, number][] }[] = [];
      for (let k = 1; k >= Math.max(min, id === null ? 0.3 : 0.5); k -= 0.15) t.push({ k, puntos: repartir(def.medida[0] * pose.escala * k, def.medida[1] * pose.escala * k, cada, tope) });
      return t;
    };
    type Lugar = { x: number; y: number; g: Golpe; k: number; costo: number };
    const mejorDe = (lugares: [number, number][], opciones: ReturnType<typeof tallas>, mejor: Lugar | null = null) => {
      for (const [x, y] of lugares) {
        const g = this.enPantalla(x, y) ? this.golpeEn(grupo, x, y) : null;
        if (!g || g.frente < 0.6 || (libreDePiezas && !libreDePiezas(x, y))) continue;
        const lejos = Math.hypot(x - c.x, y - c.y) / px;
        const zona = logos.zonaDe(g.tri), base = 6 * (1 - g.frente) + lejos * 0.35 + (apretadas.has(zona ?? '') ? ESTORBA : 0); // de frente pesa más que centrado: en la orilla casi no se ve
        const libre = Math.min(...alcances(hilos, x, y, g)), debajo = alcances(ajenos, x, y, g), tope = this.unico ? 9 : Infinity; // sin tapar el hilo de una costura ni un orificio
        for (const { k, puntos } of opciones) {
          if (g.punto[1] < logos.piso(def, { ...pose, eje: g.normal, escala: pose.escala * k })) continue; // se subiría solo, quizá encima de otro
          let estorba = k > libre;
          let total = base + 5 * (1 - k) + 16 * (1 - k) ** 2 + (estorba ? ESTORBA : 0) + CORTADO * Math.min(tope, debajo.filter((d) => d < k).length); // achicarlo un poco casi no se nota; mucho, sí
          for (const [ox, oy] of puntos) {
            if (mejor && total >= mejor.costo) break;
            const X = ox * (w * k + aire), Y = oy * (h * k + aire), dx = X * cos - Y * sen, dy = X * sen + Y * cos;
            const este = costo(x + dx, y + dy, Math.max(Math.abs(ox), Math.abs(oy)) === 1, Math.sign(dx), g, zona);
            total += (9 / puntos.length) * este;
            if (!estorba && (este === CORTADO || este === OTRA_ZONA)) {
              estorba = true;
              total += ESTORBA;
            }
          }
          if (!mejor || total < mejor.costo) mejor = { x, y, g, k, costo: total };
        }
      }
      return mejor;
    };
    const espiral = Array.from({ length: 390 }, (_, i): [number, number] => { // hasta 7.5 unidades del centro: todo el alto del guante
      const r = 0.38 * Math.sqrt(i) * px, a = i * 2.39996;
      return [c.x + r * Math.cos(a), c.y - r * Math.sin(a)];
    });
    let mejor = mejorDe(espiral, tallas());
    // Esos lugares van salteados: se acomoda alrededor del mejor (un texto largo, centrado en el puño), ya revisándolo más a detalle.
    const finas = tallas(0.28, 10);
    mejor &&= mejorDe([[mejor.x, mejor.y]], finas);
    for (let paso = 0.32 * px; mejor && paso > 0.05 * px; paso /= 2) {
      const { x, y }: Lugar = mejor;
      mejor = mejorDe([[x + paso, y], [x - paso, y], [x, y + paso], [x, y - paso]], finas, mejor);
    }
    if (mejor && this.unico && !aunqueSea) { // de este lado casi no hay piel: mejor no ponerlo que dejarlo montado en correas y agujetas
      const { x, y, k, g } = mejor, puntos = finas.find((t) => t.k === k)!.puntos;
      const mal = puntos.filter(([ox, oy]) => {
        const X = ox * w * k, Y = oy * h * k, px = x + X * cos - Y * sen, py = y + X * sen + Y * cos, q = this.golpeEn(grupo, px, py);
        return !q || !libreDePiezas!(px, py) || escalon(q, g);
      });
      if (mal.length > puntos.length * 0.12 || (id === null && apretadas.has(logos.zonaDe(g.tri) ?? ''))) return null;
    }
    if (mejor) {
      // Si por eso no queda peor, alineado con los logos de la marca, que van sobre el eje de la mano.
      const { y, k, costo: suma }: Lugar = mejor;
      let x = mejor.x, g: Golpe | null = mejor.g;
      for (let i = 0; g && i < 3; i++) {
        const deLado = this.unico && Math.abs(g.normal[0]) > Math.abs(g.normal[2]);
        x = this.aPantalla(grupo, deLado ? [g.punto[0], g.punto[1], 0] : [0, g.punto[1], g.punto[2]]).x;
        g = this.golpeEn(grupo, x, y);
      }
      const recto = mejorDe([[x, y]], finas.filter((t) => t.k >= k));
      if (recto && recto.costo < suma + 0.6) mejor = recto;
      return this.poseEn(def, { ...pose, escala: pose.escala * mejor.k }, mejor.g);
    }
    return alOtro || Math.abs(foco) > 0.5 ? null : this.buscarLugar(def, pose, id, aunqueSea, true); // muy cerca del par puede verse sólo el otro
  }

  /** Gira el guante hasta que el logo quede de frente. Devuelve la vista a la que fue, o null si ya se veía. */
  enfocarLogo(id: string, ms = 650): string | null {
    const pose = this.logos?.pose(id);
    if (!pose || this.logoALaVista(id)) return null;
    const { guante, giro: g, alto } = this.haciaElLogo(pose.eje), aparte = (v: Vista3D) => Math.abs(normalizarGiro(g - v.giro));
    const cual = this.unico ? [...this.modelo.vistas].sort((a, b) => aparte(a) - aparte(b))[0]! : this.modelo.vistas.find((v) => v.guante === guante), recto = this.unico ? aparte(cual!) < 24 : Math.abs(g) < 30;
    this.animarA({ giro: recto ? (this.unico ? cual!.giro : 0) : g, inclinacion: Math.abs(alto) < 30 ? 0 : Math.max(-35, Math.min(75, alto)), zoom: 1, mx: 0, my: 0, foco: focoDe({ guante }), sep: 13 }, ms);
    return cual?.id ?? null;
  }

  /** ¿Se ve el centro del logo desde el ángulo actual? */
  logoALaVista(id: string): boolean {
    this.acomodar();
    return !!this.guanteALaVista(id) && !this.logos!.tapado(id);
  }

  resaltar(zona: string) {
    this.pulsoZona = { zona, t0: performance.now() };
    this.pedir();
  }

  /**
   * Foto de un diseño, del alto que se pida y sin que la pantalla parpadee: se dibuja por partes en el mismo lienzo, se copia cada una y se
   * vuelve a poner lo que estaba antes de que el navegador alcance a mostrarlo. Así una foto grande no gasta más memoria de video que la
   * pantalla. Null si ahora no se puede (cargando, o con un logo en la mano).
   */
  async retratar(zonas: EstilosZonas3D, logos: EstilosLogos3D, toma: Toma): Promise<Retrato | null> {
    await this.logos?.preparar(logos);
    const { alto } = toma;
    if (!this.logos || !this.vivo || this.tomado || this.tam.w < 2 || this.renderer.getContext().isContextLost()) return null;
    const antes = { estado: this.estado, tam: this.tam };
    this.vestirZonas(zonas);
    this.logos.aplicar(logos, null, false); // los del diseño abierto se vuelven a poner enseguida
    this.logos.marcar(null);
    for (const [, p] of this.piezas) p.pulso.value = 0;
    let foto: Retrato | null = null;
    try {
      if ('vista' in toma) {
        this.estado = { ...estadoDeVista(toma.vista), ...(toma.aire && { zoom: 0.9 }) };
        this.tam = { w: Math.round((alto * (this.anchoVisible() + (toma.aire ? 2.4 : 0))) / this.medidas.alto), h: alto };
      } else {
        this.tam = { w: alto, h: alto };
        this.estado = this.deCerca(toma.logo, toma.guante);
      }
      const suelto = 'suelto' in toma && !!toma.suelto;
      this.conPiso(!suelto && !('logo' in toma));
      const lienzo = this.revelar();
      this.acomodar();
      if (lienzo) foto = { lienzo, plano: suelto ? this.mapa.plano() : null };
    } finally {
      this.conPiso(true);
      this.estado = antes.estado;
      this.tam = antes.tam;
      if (this.zonasActuales) this.vestirZonas(this.zonasActuales);
      if (this.logosActuales) this.logos.aplicar(this.logosActuales, null);
      this.logos.marcar(this.seleccionado);
      this.acomodar();
      this.renderer.render(this.escena, this.camara);
      this.pedir();
    }
    return foto;
  }

  private conPiso(si: boolean) {
    for (const g of this.grupos) for (const c of g.children) if (c.name === 'sombra') c.visible = si;
  }

  /** Dibuja lo que se ve ahora al tamaño de `tam`, por partes del tamaño del lienzo. Si cabe de sobra, se dibuja más grande y se reduce. */
  private revelar(): HTMLCanvasElement | null {
    const { w, h } = this.tam, cw = this.canvas.width, ch = this.canvas.height, foto = document.createElement('canvas');
    foto.width = w;
    foto.height = h;
    const x = foto.getContext('2d');
    if (!x || !cw || !ch) return null;
    x.imageSmoothingQuality = 'high';
    const k = Math.max(1, Math.min(cw / w, ch / h));
    this.acomodar();
    for (let y0 = 0; y0 < h; y0 += ch)
      for (let x0 = 0; x0 < w; x0 += cw) {
        this.camara.setViewOffset(w * k, h * k, x0, y0, cw, ch);
        this.renderer.render(this.escena, this.camara);
        if (k > 1) x.drawImage(this.canvas, 0, 0, w * k, h * k, 0, 0, w, h);
        else x.drawImage(this.canvas, x0, y0);
      }
    this.camara.clearViewOffset();
    return foto;
  }

  /** La cámara de frente a un logo, con algo del guante alrededor para que se vea dónde va. */
  private deCerca(id: string, en?: Lado): Camara3D {
    const { eje, centro, escala } = this.logos!.pose(id)!, { medida } = this.logos!.def(id)!, { guante, giro, alto } = this.haciaElLogo(eje, en);
    const grupo = guante === 'izquierdo' ? this.izq : this.der, cabe = Math.max(CERCANO, (Math.max(...medida) * escala) / 0.7);
    this.estado = { giro, inclinacion: Math.max(-35, Math.min(75, alto)), zoom: Math.max(this.medidas.alto, this.medidas.ancho) / cabe, mx: 0, my: 0, foco: focoDe({ guante }), sep: 13 };
    if (this.unico) { // un logo puede quedar muy cerca de la cámara: también se corrige lo que lo agranda
      const { b } = this.logos!.marco(id)!;
      for (let i = 0; i < 8; i++) {
        this.acomodar();
        const p = this.aPantalla(grupo, centro), q = this.aPantalla(grupo, suma(centro, b)), px = Math.hypot(q.x - p.x, q.y - p.y);
        this.estado = { ...this.estado, zoom: this.estado.zoom * (this.tam.h / cabe / px) ** 0.7, mx: this.estado.mx + (p.x - this.tam.w / 2) / px, my: this.estado.my + (this.tam.h / 2 - p.y) / px };
      }
      return this.estado;
    }
    for (let i = 0; i < 3; i++) { // de cerca la perspectiva pesa: se apunta, se mide y se corrige
      this.acomodar();
      const p = this.aPantalla(grupo, centro), k = this.altoVisible() / this.tam.h;
      this.estado = { ...this.estado, mx: this.estado.mx + (p.x - this.tam.w / 2) * k, my: this.estado.my + (this.tam.h / 2 - p.y) * k };
    }
    return this.estado;
  }

  /** Un lado del producto que enseña un logo de frente, para cuando ninguno del molde lo hace. */
  vistaHacia(id: string, estilos: EstilosLogos3D): (Vista3D & { guante: Lado }) | null {
    const eje = estilos[id]?.pose.eje;
    if (!eje) return null;
    const { guante, giro, alto } = this.haciaElLogo(eje);
    return { id: `hacia-${id}`, nombre: 'Otro lado', guante, giro, inclinacion: Math.max(-35, Math.min(75, alto)) };
  }

  /** Ancho y alto de un logo como parte del alto del producto (el largo del guante), y la zona de piel sobre la que va. */
  sobreElGuante(id: string, estilos: EstilosLogos3D): { ancho: number; alto: number; zona: string | null } | null {
    const e = estilos[id], medida = e?.arte?.medida ?? this.modelo.logos[id]?.medida;
    if (!e || !medida || !this.logos) return null;
    const k = e.pose.escala / (this.unico ? this.alto : this.logos.largo);
    return { ancho: medida[0] * k, alto: medida[1] * k, zona: this.logos.zonaEn(e.pose.centro, e.pose.eje) };
  }

  /** Qué guante enseña un logo de frente (o la única pieza) y cuánto hay que girarlo e inclinarlo, en grados. */
  private haciaElLogo([nx, ny, nz]: Vec3, en?: Lado): { guante: Lado; giro: number; alto: number } {
    const guante = this.unico ? 'unico' : (en ?? (nz >= 0 ? 'derecho' : 'izquierdo'));
    return {
      guante, alto: Math.asin(Math.max(-1, Math.min(1, ny))) / RAD,
      giro: normalizarGiro(guante === 'izquierdo' ? -Math.atan2(-nx, nz) / RAD - 180 : -Math.atan2(nx, nz) / RAD),
    };
  }

  get triangulos() { return this.renderer.info.render.triangles; }

  liberar() {
    this.vivo = false;
    cancelAnimationFrame(this.raf);
    this.canvas.removeEventListener('webglcontextlost', this.alPerder);
    this.canvas.removeEventListener('webglcontextrestored', this.alRecuperar);
    for (const [, p] of this.piezas) {
      p.material.dispose();
      for (const m of p.mallas) m.geometry.dispose();
    }
    this.logos?.liberar();
    this.mapa.liberar();
    this.tomado = null;
    this.alDibujar = null;
    for (const g of this.grupos) for (const h of g.children) if (h instanceof Mesh && h.name === 'sombra') {
      h.geometry.dispose();
      (h.material as MeshBasicMaterial).map?.dispose();
      (h.material as MeshBasicMaterial).dispose();
    }
    for (const t of this.texturas) t.dispose();
    this.escena.environment?.dispose();
    this.renderer.dispose();
    // Al cambiar de producto llega otro lienzo: la memoria de éste se regresa ya, sin esperar a que el navegador lo recoja.
    setTimeout(() => { if (!this.canvas.isConnected) this.renderer.forceContextLoss(); });
  }

  private alPerder = (e: Event) => { e.preventDefault(); cancelAnimationFrame(this.raf); this.sucio = false; };
  private alRecuperar = () => { this.escena.environment = crearEstudio(this.renderer, this.modelo.estudio); this.pedir(); };

  private pedir() {
    if (this.sucio || !this.vivo) return;
    this.sucio = true;
    this.raf = requestAnimationFrame(this.cuadro);
  }

  private cuadro = (t: number) => {
    this.sucio = false;
    if (!this.vivo) return;
    let sigue = false;
    if (this.meta && this.origen) {
      const p = Math.min(1, Math.max(0, (t - this.inicioAnim) / this.durAnim));
      const k = 1 - (1 - p) ** 3;
      const o = this.origen, m = this.meta;
      const mezcla = (a: number, b: number) => a + (b - a) * k;
      const foco = mezcla(o.foco, m.foco), sep = mezcla(o.sep, m.sep);
      if (this.interrumpida) this.estado = { ...this.estado, foco, sep };
      else this.estado = { giro: mezcla(o.giro, m.giro), inclinacion: mezcla(o.inclinacion, m.inclinacion), zoom: mezcla(o.zoom, m.zoom), mx: mezcla(o.mx, m.mx), my: mezcla(o.my, m.my), foco, sep };
      if (p >= 1) this.meta = null;
      else sigue = true;
    }
    for (const [, p] of this.piezas) p.pulso.value = 0;
    if (this.pulsoZona) {
      const p = (t - this.pulsoZona.t0) / 1000;
      if (p < 1) {
        const v = Math.sin(Math.min(1, p * 1.05) * Math.PI) * 0.55;
        for (const [, q] of this.piezas) if (q.def.zona === this.pulsoZona.zona) q.pulso.value = Math.max(0, v);
        sigue = true;
      } else this.pulsoZona = null;
    }
    const t0 = performance.now();
    this.acomodar();
    if (this.tomado && this.llevar(Math.min(50, t - this.previo))) sigue = true;
    this.previo = t;
    this.renderer.render(this.escena, this.camara);
    this.ultimoCuadroMs = performance.now() - t0;
    if (sigue) this.pedir();
    this.alDibujar?.();
  };

  /**
   * Pone el logo tomado bajo el dedo. Si el dedo sale de la silueta, el logo se queda en la orilla y el
   * guante gira hacia ese lado, para poder llevarlo hasta atrás sin soltarlo. Devuelve true si sigue girando.
   */
  private llevar(ms: number): boolean {
    const t = this.tomado!;
    if (t.quieto) return false;
    const x = t.x + t.dx, y = t.y + t.dy;
    const pose = this.logos!.pose(t.id)!;
    const c = this.aPantalla(t.grupo, pose.centro);
    if (t.fuera === null && !t.volteando && Math.hypot(c.x - x, c.y - y) < 0.5) return false;
    const g = this.golpeEn(t.grupo, x, y);
    // En la abertura de la agujeta no hay piel, y pegado a ella se lo comerían las cintas: va por el lado más cercano.
    if (this.enAbertura(t.id, t.grupo, x, y, g)) {
      t.fuera = null;
      const alLado = this.junto(t, x, y);
      return !!alLado && this.apoyar(t, alLado, ms);
    }
    if (g && g.frente > 0.2) {
      t.fuera = null;
      return this.apoyar(t, g, ms);
    }
    // Con los dos guantes a la vista se pasa de uno al otro, y no hace falta girarlos para llegar al otro lado.
    const otro = t.grupo === this.izq ? this.der : this.izq;
    if (!g && otro.visible) {
      const h = this.golpeEn(otro, x, y);
      if (h && h.frente > 0.2 && !this.enAbertura(t.id, otro, x, y, h)) {
        t.grupo = otro;
        t.fuera = null;
        return this.apoyar(t, h, ms);
      }
    }
    const orilla = this.orilla(t.grupo, x, y);
    if (!orilla) return false;
    const gira = this.apoyar(t, orilla.g, ms);
    if (otro.visible) return gira;
    const ahora = performance.now();
    t.fuera ??= ahora;
    if (ahora - t.fuera < 160) return true;
    const vx = x - orilla.x, vy = y - orilla.y, v = ((35 + Math.min(1, Math.hypot(vx, vy) / 70) * 110) * ms) / 1000;
    const e = this.estado;
    if (Math.abs(vx) >= Math.abs(vy) * 0.8) e.giro -= Math.sign(vx) * v;
    else if (vy < 0) e.inclinacion = Math.min(75, e.inclinacion + v * 0.6); // hacia la punta de los dedos
    else e.inclinacion = Math.min(e.inclinacion, Math.max(0, e.inclinacion - v * 0.6)); // de regreso; abajo del puño no hay nada
    this.acomodar();
    const nueva = this.orilla(t.grupo, x, y);
    if (nueva) this.apoyar(t, nueva.g, 0.001);
    return true;
  }

  /** El mismo logo, apoyado en otro punto de la piel. */
  private poseEn(def: DatosLogo, p: PoseLogo, g: Golpe): PoseLogo {
    const r = Math.max(0.45, Math.min(1.3, Math.min(...def.medida) * 0.5 * p.escala));
    const n = ejeEstable(this.logos!.superficie.normalSuave(g.punto, r, g.normal), this.unico);
    // Cerca de su lugar original conserva el eje de la foto: así no da un tirón al empezar a moverlo.
    const b = def.base, k = b ? suave(0, 1.5, Math.hypot(g.punto[0] - b.centro[0], g.punto[1] - b.centro[1], g.punto[2] - b.centro[2])) : 1;
    return { ...p, centro: g.punto, eje: b && k < 1 ? mezclaEje(b.eje, n, k) : n };
  }

  /**
   * Lleva el logo tomado al punto `g`. El lugar sigue al dedo al instante; la inclinación se suaviza en unos
   * cuadros, porque al cruzar el pliegue del pulgar la piel cambia de dirección de golpe. `ms` 0 = sin suavizar.
   */
  private apoyar(t: Tomado, g: Golpe, ms: number): boolean {
    const antes = this.logos!.pose(t.id)!, p = this.poseEn(this.logos!.def(t.id)!, antes, g);
    if (this.unico && !this.logos!.seApoya(t.id, p) && this.logos!.seApoya(t.id, antes)) return false; // ahí no cabe: se queda donde iba
    t.volteando = ms > 0 && anguloEntre(antes.eje, p.eje) > 1;
    if (t.volteando) p.eje = mezclaEje(antes.eje, p.eje, 1 - Math.exp(-ms / 70));
    this.logos!.mover(t.id, p);
    return t.volteando;
  }

  private ndc(x: number, y: number) { return new Vector2((x / this.tam.w) * 2 - 1, 1 - (y / this.tam.h) * 2); }

  /** Píxeles CSS que mide una unidad del modelo a la distancia del guante. */
  private pxPorUnidad() { return this.tam.h / this.altoVisible(); }

  /** Punto del espacio del guante → px CSS en el canvas. */
  private aPantalla(grupo: Group, p: Vec3) {
    const v = grupo.localToWorld(new Vector3(p[0] - this.medidas.x, p[1], p[2])).project(this.camara);
    return { x: ((v.x + 1) / 2) * this.tam.w, y: ((1 - v.y) / 2) * this.tam.h };
  }

  /** Rayo de la cámara en el espacio del guante. */
  private rayoLocal(grupo: Group, x: number, y: number): { o: Vec3; d: Vec3 } {
    this.rayo.setFromCamera(this.ndc(x, y), this.camara);
    const inv = new Matrix4().copy(grupo.matrixWorld).invert();
    const o = this.rayo.ray.origin.clone().applyMatrix4(inv), d = this.rayo.ray.direction.clone().transformDirection(inv);
    return { o: [o.x + this.medidas.x, o.y, o.z], d: [d.x, d.y, d.z] };
  }

  /** Piel bajo el punto en un guante. `frente`: 1 = mira a la cámara, 0 = de canto. */
  private golpeEn(grupo: Group, x: number, y: number): (Golpe & { frente: number }) | null {
    const { o, d } = this.rayoLocal(grupo, x, y);
    const g = this.logos!.superficie.rayo(o, d);
    return g && { ...g, frente: -(d[0] * g.normal[0] + d[1] * g.normal[1] + d[2] * g.normal[2]) };
  }

  private golpePiel(x: number, y: number) {
    let mejor: (Golpe & { grupo: Group }) | null = null;
    for (const grupo of [this.izq, this.der]) {
      const g = grupo.visible && this.logos ? this.golpeEn(grupo, x, y) : null;
      if (g && (!mejor || g.t < mejor.t)) mejor = { ...g, grupo };
    }
    return mejor;
  }

  /** ¿Al llevar el logo ahí quedaría en la abertura de la agujeta, o tan pegado que se lo comerían las cintas? */
  private enAbertura(id: string, grupo: Group, x: number, y: number, g: (Golpe & { frente: number }) | null): boolean {
    if (!g) return this.dentro(grupo, x, y);
    const porDetras = (h: { frente: number } | null) => this.unico && !!h && h.frente <= 0; // por el hueco se alcanza a ver el otro lado, por dentro
    if (porDetras(g)) return true;
    const { t } = this.logos!.marco(id)!, d = Math.min(0.75, 0.3 + 0.5 * this.logos!.def(id)!.medida[0] * this.logos!.pose(id)!.escala);
    return (this.unico ? [-d, -d / 2, d / 2, d] : [-d, d]).some((k) => {
      const q = this.aPantalla(grupo, [g.punto[0] + t[0] * k, g.punto[1] + t[1] * k, g.punto[2] + t[2] * k]);
      const h = this.golpeEn(grupo, q.x, q.y);
      return h ? porDetras(h) : this.dentro(grupo, q.x, q.y);
    });
  }

  /** El lugar más cercano, a la misma altura, donde el logo cabe junto a la abertura. */
  private junto(t: Tomado, x: number, y: number): Golpe | null {
    const paso = 0.05 * this.pxPorUnidad();
    if (this.unico) return this.cercaDe(t, x, y);
    for (let i = 1; i <= 32; i++) {
      for (const s of [-1, 1]) {
        const g = this.golpeEn(t.grupo, x + s * i * paso, y);
        if (g && g.frente > 0.2 && !this.enAbertura(t.id, t.grupo, x + s * i * paso, y, g)) return g;
      }
    }
    return null;
  }

  /** Lo mismo, hacia cualquier lado: la abertura de la cara es ancha, y arriba o abajo puede haber piel más cerca. */
  private cercaDe(t: Tomado, x: number, y: number): Golpe | null {
    const paso = 0.14 * this.pxPorUnidad();
    for (let i = 1; i <= 34; i++)
      for (let k = 0, n = Math.min(20, 6 + i); k < n; k++) {
        const a = (k / n) * 2 * Math.PI, px = x + Math.cos(a) * i * paso, py = y + Math.sin(a) * i * paso, g = this.golpeEn(t.grupo, px, py);
        if (g && g.frente > 0.2 && !this.enAbertura(t.id, t.grupo, px, py, g)) return g;
      }
    return null;
  }

  /** ¿El punto cae dentro de la silueta aunque no haya piel de frente (la abertura)? */
  private dentro(grupo: Group, x: number, y: number): boolean {
    const { o, d } = this.rayoLocal(grupo, x, y);
    return !!this.logos!.superficie.rayo([o[0] + d[0] * 200, o[1] + d[1] * 200, o[2] + d[2] * 200], [-d[0], -d[1], -d[2]]);
  }

  /** Último punto de piel que se ve bien, yendo del dedo hacia el centro del guante. */
  private orilla(grupo: Group, x: number, y: number): { x: number; y: number; g: Golpe } | null {
    const { x: ex, y: ey, alto } = this.medidas, [sube, baja] = this.unico ? [alto * 0.34, alto * 0.38] : [5.95, 6.35];
    const arriba = this.aPantalla(grupo, [ex, ey + sube, 0]), abajo = this.aPantalla(grupo, [ex, ey - baja, 0]);
    const ay = Math.max(Math.min(arriba.y, abajo.y), Math.min(Math.max(arriba.y, abajo.y), y)), ax = (arriba.x + abajo.x) / 2;
    const en = (k: number) => {
      const px = x + (ax - x) * k, py = y + (ay - y) * k, g = this.golpeEn(grupo, px, py);
      return g && g.frente > 0.32 ? { x: px, y: py, g: g as Golpe } : null;
    };
    for (let i = 1; i <= 28; i++) {
      let bien = en(i / 28);
      if (!bien) continue;
      let a = (i - 1) / 28, b = i / 28;
      for (let j = 0; j < 4; j++) {
        const m = (a + b) / 2, r = en(m);
        if (r) { b = m; bien = r; } else a = m;
      }
      return bien;
    }
    return null;
  }

  /** Guante en el que se ve el centro del logo, sin nada enfrente. */
  private guanteALaVista(id: string): Group | null {
    const pose = this.logos?.pose(id);
    if (!pose) return null;
    for (const grupo of [this.izq, this.der]) {
      if (!grupo.visible) continue;
      const p = this.aPantalla(grupo, pose.centro);
      if (this.enPantalla(p.x, p.y) && this.deFrente(grupo, pose)) return grupo;
    }
    return null;
  }

  /** Dentro del lienzo y no pegado a su orilla. */
  private enPantalla(x: number, y: number): boolean {
    return x >= 8 && y >= 8 && x <= this.tam.w - 8 && y <= this.tam.h - 8;
  }

  /** ¿El centro del logo mira a la cámara, sin piel enfrente? */
  private deFrente(grupo: Group, pose: PoseLogo): boolean {
    const p = this.aPantalla(grupo, pose.centro), { o, d } = this.rayoLocal(grupo, p.x, p.y);
    if (-(d[0] * pose.eje[0] + d[1] * pose.eje[1] + d[2] * pose.eje[2]) < 0.22) return false;
    const g = this.logos!.superficie.rayo(o, d);
    const lejos = Math.hypot(pose.centro[0] - o[0], pose.centro[1] - o[1], pose.centro[2] - o[2]);
    return !g || g.t > lejos - 0.6;
  }

  private acomodar() {
    const e = this.estado;
    const { w, h } = this.tam;
    const giro = e.giro * RAD;
    this.izq.position.set(-e.sep / 2, -this.medidas.y, 0);
    this.der.position.set(e.sep / 2, -this.medidas.y, 0);
    this.izq.rotation.y = Math.PI + giro; // dorso al frente
    this.der.rotation.y = giro; // palma al frente
    this.izq.visible = !this.unico && e.foco < 0.98;
    this.der.visible = e.foco > -0.98;
    this.camara.aspect = w / h;
    const d = this.altoVisible() / 2 / Math.tan((FOV / 2) * RAD);
    const x = e.foco * (e.sep / 2) + e.mx;
    const inc = e.inclinacion * RAD, y = Math.cos(inc) * e.my, z = -Math.sin(inc) * e.my;
    this.camara.position.set(x, y + Math.sin(inc) * d, z + Math.cos(inc) * d);
    this.camara.lookAt(x, y, z);
    this.camara.near = Math.max(1, d - 30);
    this.camara.far = d + 40;
    this.camara.updateProjectionMatrix();
    this.camara.updateMatrixWorld();
    this.escena.updateMatrixWorld();
  }
}

/** Los vértices de una pieza en el espacio del guante, dejando sólo uno por cada cubito. */
function ralos(geo: BufferGeometry, matriz: Matrix4, cubito = 0.2): Vec3[] {
  const pos = geo.getAttribute('position'), v = new Vector3(), uno = new Map<string, Vec3>();
  for (let i = 0; i < pos.count; i++) {
    const p = v.fromBufferAttribute(pos, i).applyMatrix4(matriz).toArray() as Vec3;
    uno.set(p.map((c) => Math.round(c / cubito)).join(), p);
  }
  return [...uno.values()];
}

/** ¿Los dos puntos están en la misma cara del guante, sin un pliegue de por medio? */
function mismaCara(p: Vec3, centro: Vec3, normal: Vec3): boolean {
  const dx = p[0] - centro[0], dy = p[1] - centro[1], dz = p[2] - centro[2];
  return Math.abs(dx * normal[0] + dy * normal[1] + dz * normal[2]) <= 0.25 + 0.3 * Math.hypot(dx, dy, dz);
}

/** El encuadre, o más si no alcanza: girando, lo que queda cerca de la cámara se ve más grande de lo que mide. */
function queQuepa(m: typeof GUANTE, mallas: Mesh[]): typeof GUANTE {
  const AIRE = 0.35, t = Math.tan((FOV / 2) * RAD), v = new Vector3();
  let arriba = m.y + m.alto / 2, abajo = m.y - m.alto / 2, radio = 0;
  for (const { geometry, matrixWorld } of mallas) {
    const pos = geometry.getAttribute('position');
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(matrixWorld);
      const r = Math.hypot(v.x - m.x, v.z);
      radio = Math.max(radio, r);
      arriba = Math.max(arriba, v.y + r * t + AIRE);
      abajo = Math.min(abajo, v.y - r * t - AIRE);
    }
  }
  return { x: m.x, y: (arriba + abajo) / 2, alto: arriba - abajo, ancho: Math.max(m.ancho, 2 * (radio + AIRE)) };
}

/** ¿Uno está en una pieza y el otro en la que tiene abajo (una cinta y su panel)? Entre las dos hay un escalón. */
function escalon(g: Golpe, centro: Golpe): boolean {
  const d = resta(g.punto, centro.punto), sube = dot(d, centro.normal), r2 = dot(d, d);
  return sube > 0.3 + 0.05 * r2 || sube < -0.3 - 0.14 * r2;
}

/** Puntos repartidos por la caja de un logo (-1 a 1), para ver si cabe. Van más juntos que lo ancho de la abertura de la agujeta. */
function repartir(ancho: number, alto: number, cada = 0.55, tope = 5): [number, number][] {
  const [nx, ny] = [ancho, alto].map((v) => Math.max(2, Math.min(tope, Math.ceil(v / cada)))) as [number, number], p: [number, number][] = [];
  for (let i = 0; i <= nx; i++)
    for (let j = 0; j <= ny; j++) {
      const x = (2 * i) / nx - 1, y = (2 * j) / ny - 1, k = Math.abs(x) + Math.abs(y) > 1.99 ? 0.8 : 1; // casi ningún dibujo llega a las esquinas
      p.push([x * k, y * k]);
    }
  return p;
}

export const focoDe = ({ guante }: Pick<Vista3D, 'guante'>) => (guante === 'izquierdo' ? -1 : guante === 'par' ? 0 : 1);

function estadoDeVista(v: Vista3D): Camara3D {
  const foco = focoDe(v);
  return { giro: v.giro, inclinacion: v.inclinacion, zoom: 1, mx: 0, my: 0, foco, sep: foco === 0 ? SEPARACION : 13 };
}

/** GLTFLoader puede poner el nombre en la malla o en su nodo padre. */
function nombrePieza(m: Mesh, piezas: Record<string, Pieza3D>): string | null {
  for (const n of [m.name, m.parent?.name ?? '']) if (n in piezas) return n;
  return null;
}

/** Copia que comparte todo menos el mapeo. */
function conUvVolteada(geo: BufferGeometry): BufferGeometry {
  const g = new BufferGeometry();
  for (const [n, a] of Object.entries(geo.attributes)) g.setAttribute(n, a);
  g.setIndex(geo.getIndex());
  const uv = geo.getAttribute('uv');
  const datos = new Float32Array(uv.count * 2);
  for (let i = 0; i < uv.count; i++) {
    datos[i * 2] = 1 - uv.getX(i);
    datos[i * 2 + 1] = uv.getY(i);
  }
  g.setAttribute('uv', new BufferAttribute(datos, 2));
  return g;
}

/** Posiciones y normales sin comprimir y ya transformadas. */
function vertices(m: Mesh) {
  const geo = m.geometry as BufferGeometry, p = geo.getAttribute('position'), n = geo.getAttribute('normal');
  const pos = new Float32Array(p.count * 3), nor = new Float32Array(p.count * 3), v = new Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld).toArray(pos, i * 3);
    v.fromBufferAttribute(n, i).transformDirection(m.matrixWorld).toArray(nor, i * 3);
  }
  return { pos, nor };
}

/** Geometría editable de una pieza que se dobla con el logo. */
function enEspacioDelGuante(m: Mesh): BufferGeometry {
  const o = m.geometry as BufferGeometry, g = new BufferGeometry(), { pos, nor } = vertices(m);
  for (const [n, a] of Object.entries(o.attributes)) g.setAttribute(n, a);
  g.setAttribute('position', new BufferAttribute(pos, 3));
  g.setAttribute('normal', new BufferAttribute(nor, 3));
  g.setIndex(o.getIndex());
  return g;
}

/** Junta las piezas de piel en una sola malla para buscar puntos y dibujar los logos. */
function unirPiel(mallas: Mesh[], zonaDe: (m: Mesh) => string): PielUnida {
  const cuenta = (f: (g: BufferGeometry) => number) => mallas.reduce((s, m) => s + f(m.geometry as BufferGeometry), 0);
  const nv = cuenta((g) => g.getAttribute('position').count), ni = cuenta((g) => g.getIndex()!.count);
  const r: PielUnida = { pos: new Float32Array(nv * 3), nor: new Float32Array(nv * 3), idx: new Uint32Array(ni), ao: new Uint8Array(nv * 4), zonas: mallas.map(zonaDe) };
  let v = 0, k = 0;
  mallas.forEach((m, z) => {
    const g = m.geometry as BufferGeometry, { pos, nor } = vertices(m), ao = g.getAttribute('aAO'), idx = g.getIndex()!;
    r.pos.set(pos, v * 3);
    r.nor.set(nor, v * 3);
    for (let i = 0; i < ao.count; i++) {
      r.ao[(v + i) * 4] = Math.round(ao.getX(i) * 255);
      r.ao[(v + i) * 4 + 1] = z;
    }
    for (let i = 0; i < idx.count; i++) r.idx[k + i] = idx.getX(i) + v;
    v += ao.count;
    k += idx.count;
  });
  return r;
}

function mezclaEje(a: Vec3, b: Vec3, k: number): Vec3 {
  return unitario([a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k], b);
}

function mismaPose(a: PoseLogo, b: PoseLogo): boolean {
  const cerca = (x: number, y: number) => Math.abs(x - y) < 1e-4;
  return cerca(a.escala, b.escala) && cerca(a.giro, b.giro) && a.centro.every((v, i) => cerca(v, b.centro[i]!)) && a.eje.every((v, i) => cerca(v, b.eje[i]!));
}

function sombraDePiso(grupo: Group, ejeX: number, ancho: number, fondo: number) {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const x = c.getContext('2d')!;
  const g = x.createRadialGradient(64, 64, 8, 64, 64, 64);
  g.addColorStop(0, 'rgba(0,0,0,0.75)');
  g.addColorStop(0.45, 'rgba(0,0,0,0.42)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  x.fillStyle = g;
  x.fillRect(0, 0, 128, 128);
  const m = new Mesh(new PlaneGeometry(ancho, fondo), new MeshBasicMaterial({ map: new CanvasTexture(c), transparent: true, depthWrite: false, toneMapped: false }));
  m.rotation.x = -Math.PI / 2;
  m.position.set(-ejeX, -0.02, 0);
  m.name = 'sombra';
  grupo.add(m);
}
