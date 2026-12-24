import {
  AmbientLight, BufferAttribute, CanvasTexture, DirectionalLight, Group, LinearMipmapLinearFilter, Mesh, MeshBasicMaterial, NeutralToneMapping, NoColorSpace, PerspectiveCamera,
  PlaneGeometry, Raycaster, RepeatWrapping, Scene, SRGBColorSpace, TextureLoader, Vector2, WebGLRenderer, type BufferGeometry, type Intersection, type Texture,
} from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { crearEstudio } from './estudio';
import { aplicarSuperficie, crearMaterial, type MaterialPieza, type TexturasPiel } from './materiales';
import type { EstilosZonas3D, Modelo3D, Pieza3D, Vista3D } from './tipos';

const RAD = Math.PI / 180;
const FOV = 16;
/** Centro del cuerpo del guante y tamaño que debe caber en pantalla (unidades del modelo). */
const CENTRO_Y = 7.25;
const ALTO = 15.7;
const ANCHO = 8.9;
/** Separación entre centros en la vista de par, igual que en la referencia. */
const SEPARACION = 7.9;
/** El eje de giro va al centro de la silueta, no al del puño. */
const EJE_X = 0.55;

interface PiezaViva extends MaterialPieza {
  def: Pieza3D;
  mallas: Mesh[];
  alfa?: { datos: Uint8ClampedArray; ancho: number; alto: number };
}

interface Estado {
  giro: number;
  inclinacion: number;
  zoom: number;
  /** -1 = guante izquierdo al centro, 0 = par, 1 = derecho. */
  foco: number;
  sep: number;
}

/**
 * Visor del par de guantes. Dibuja sólo cuando algo cambia (no gasta batería en reposo).
 * El guante izquierdo es el espejo del derecho; en reposo muestra el dorso y el derecho la palma,
 * tal como la referencia de Cruzada.
 */
export class Visor3D {
  private renderer: WebGLRenderer;
  private escena = new Scene();
  private camara = new PerspectiveCamera(FOV, 1, 10, 200);
  private izq = new Group();
  private der = new Group();
  private piezas = new Map<string, PiezaViva>();
  private texturas: Texture[] = [];
  private rayo = new Raycaster();
  private estado: Estado = { giro: 0, inclinacion: 0, zoom: 1, foco: -1, sep: 13 };
  private meta: Estado | null = null;
  private origen: Estado | null = null;
  private inicioAnim = 0;
  private durAnim = 0;
  private pulsoZona: { zona: string; t0: number } | null = null;
  private raf = 0;
  private sucio = false;
  private vivo = true;
  private tam = { w: 1, h: 1 };
  /** Milisegundos del último cuadro (CPU). */
  ultimoCuadroMs = 0;

  constructor(readonly canvas: HTMLCanvasElement, private modelo: Modelo3D, private urlBase: string) {
    this.renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
    this.renderer.toneMapping = NeutralToneMapping; // conserva el tono de los colores del catálogo
    this.renderer.toneMappingExposure = 0.86;
    canvas.addEventListener('webglcontextlost', this.alPerder);
    canvas.addEventListener('webglcontextrestored', this.alRecuperar);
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
    const nombres = [...new Set(Object.values(this.modelo.piezas).flatMap((p) => (p.textura ? [p.textura] : [])))];
    const [glb, frente, atras, grano, trenza, ...extra] = await Promise.all([
      gltf.loadAsync(url(this.modelo.glb)),
      tex(this.modelo.pielFrente),
      tex(this.modelo.pielAtras),
      tex(this.modelo.grano, { repite: true }),
      tex(this.modelo.trenza, { repite: true }),
      ...nombres.map((n) => tex(n)),
    ]);
    if (!this.vivo) return;
    const deTextura = new Map(nombres.map((n, i) => [n, extra[i]!]));
    const piel: TexturasPiel = { frente: frente!, atras: atras!, grano: grano!, trenza: trenza!, ventana: this.modelo.ventana };

    const raiz = glb.scene;
    raiz.updateMatrixWorld(true);
    const mallas: Mesh[] = [];
    raiz.traverse((o) => { if (o instanceof Mesh) mallas.push(o); });
    for (const m of mallas) {
      const nombre = nombrePieza(m, this.modelo.piezas);
      const def = nombre ? this.modelo.piezas[nombre] : undefined;
      if (!nombre || !def) continue;
      const geo = m.geometry as BufferGeometry;
      const ao = geo.getAttribute('color');
      geo.setAttribute('aAO', ao ?? new BufferAttribute(new Uint8Array(geo.getAttribute('position').count * 4).fill(245), 4, true));
      geo.deleteAttribute('color');
      const textura = def.textura ? deTextura.get(def.textura) : undefined;
      const mat = crearMaterial(def.tipo, m.matrixWorld.clone(), piel, textura);
      const viva: PiezaViva = { ...mat, def, mallas: [] };
      if (def.tipo === 'calcomania' && textura) viva.alfa = leerAlfa(textura);
      for (const grupo of [this.izq, this.der]) {
        const espejo = grupo === this.izq;
        let g = geo;
        // El izquierdo es espejo: los logos se voltean para que se lean derechos.
        if (espejo && (def.tipo === 'calcomania' || def.tipo === 'hule')) g = conUvVolteada(geo);
        const copia = new Mesh(g, mat.material);
        copia.applyMatrix4(m.matrixWorld);
        copia.name = nombre;
        copia.renderOrder = def.tipo === 'calcomania' ? (def.zona === undefined ? 1 : 2) : 0;
        viva.mallas.push(copia);
        grupo.add(copia);
      }
      this.piezas.set(nombre, viva);
    }
    // El contenido se desplaza para girar sobre el centro de la silueta.
    for (const grupo of [this.izq, this.der]) for (const h of grupo.children) h.position.x -= EJE_X;
    this.izq.scale.x = -1;
    this.escena.add(this.izq, this.der);

    this.escena.environment = crearEstudio(this.renderer);
    const clave = new DirectionalLight(0xfffaf2, 1.0);
    clave.position.set(-9, 13, 14);
    this.escena.add(clave, new AmbientLight(0xffffff, 0.06));
    for (const g of [this.izq, this.der]) sombraDePiso(g);
    for (const [, p] of this.piezas) if (!p.def.zona) aplicarSuperficie(p, p.def.tipo, p.def.tipo === 'hule' || p.def.tipo === 'calcomania' ? '#FFFFFF' : (p.def.color ?? '#222222'), null);
    this.pedir();
  }

  aplicar(estilos: EstilosZonas3D) {
    for (const [, p] of this.piezas) {
      const e = p.def.zona ? estilos[p.def.zona] : undefined;
      if (e) aplicarSuperficie(p, p.def.tipo, e.color, e.superficie);
    }
    this.pedir();
  }

  redimensionar(w: number, h: number, dpr = Math.min(window.devicePixelRatio || 1, 2)) {
    if (w < 2 || h < 2) return;
    this.tam = { w, h };
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(w, h, false);
    this.pedir();
  }

  irAVista(id: string, ms = 650) {
    const v = this.modelo.vistas.find((x) => x.id === id);
    if (!v) return;
    this.meta = estadoDeVista(v);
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

  /** Arrastre del dedo en píxeles CSS. */
  girar(dx: number, dy: number) {
    this.meta = null;
    this.estado.giro += dx * 0.5;
    this.estado.inclinacion = Math.max(-35, Math.min(75, this.estado.inclinacion + dy * 0.35));
    this.pedir();
  }

  acercar(factor: number) {
    this.meta = null;
    this.estado.zoom = Math.max(0.8, Math.min(5, this.estado.zoom * factor));
    this.pedir();
  }

  /** Zona bajo un punto (px CSS dentro del canvas). Las piezas fijas no bloquean: se toma lo que está debajo. */
  zonaEn(x: number, y: number): string | null {
    this.acomodar();
    this.rayo.setFromCamera(new Vector2((x / this.tam.w) * 2 - 1, 1 - (y / this.tam.h) * 2), this.camara);
    const golpes: Intersection[] = [];
    for (const g of [this.izq, this.der]) if (g.visible) this.rayo.intersectObject(g, true, golpes);
    golpes.sort((a, b) => a.distance - b.distance);
    const primero = golpes[0];
    if (!primero) return null;
    // Una calcomanía queda pegada a la piel: gana si el punto cae en su dibujo.
    for (const h of golpes) {
      const p = this.piezas.get(h.object.name);
      if (!p || h.distance > primero.distance + 1.2) continue;
      if (p.def.tipo === 'calcomania') {
        if (p.def.zona && p.alfa && h.uv && alfaEn(p.alfa, h.uv.x, h.uv.y)) return p.def.zona;
        continue;
      }
      if (p.def.zona) return p.def.zona;
    }
    return null;
  }

  resaltar(zona: string) {
    this.pulsoZona = { zona, t0: performance.now() };
    this.pedir();
  }

  /** Imagen de una vista a cualquier tamaño (para la ficha). Determinista. */
  async capturar(vista: string, ancho: number, alto: number, tipo = 'image/png'): Promise<Blob> {
    const v = this.modelo.vistas.find((x) => x.id === vista);
    if (!v) throw new Error(`Vista desconocida: ${vista}`);
    const previo = { estado: this.estado, tam: this.tam, dpr: this.renderer.getPixelRatio() };
    this.estado = estadoDeVista(v);
    this.tam = { w: ancho, h: alto };
    this.renderer.setPixelRatio(1);
    this.renderer.setSize(ancho, alto, false);
    this.acomodar();
    this.renderer.render(this.escena, this.camara);
    const blob = await new Promise<Blob | null>((ok) => this.canvas.toBlob(ok, tipo));
    this.estado = previo.estado;
    this.tam = previo.tam;
    this.renderer.setPixelRatio(previo.dpr);
    this.renderer.setSize(previo.tam.w, previo.tam.h, false);
    this.pedir();
    if (!blob) throw new Error('No se pudo generar la imagen');
    return blob;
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
    for (const t of this.texturas) t.dispose();
    this.escena.environment?.dispose();
    this.renderer.dispose();
  }

  private alPerder = (e: Event) => { e.preventDefault(); cancelAnimationFrame(this.raf); this.sucio = false; };
  private alRecuperar = () => { this.escena.environment = crearEstudio(this.renderer); this.pedir(); };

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
      this.estado = { giro: mezcla(o.giro, m.giro), inclinacion: mezcla(o.inclinacion, m.inclinacion), zoom: mezcla(o.zoom, m.zoom), foco: mezcla(o.foco, m.foco), sep: mezcla(o.sep, m.sep) };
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
    this.renderer.render(this.escena, this.camara);
    this.ultimoCuadroMs = performance.now() - t0;
    if (sigue) this.pedir();
  };

  private acomodar() {
    const e = this.estado;
    const { w, h } = this.tam;
    const giro = e.giro * RAD;
    this.izq.position.set(-e.sep / 2, -CENTRO_Y, 0);
    this.der.position.set(e.sep / 2, -CENTRO_Y, 0);
    this.izq.rotation.y = Math.PI + giro; // dorso al frente
    this.der.rotation.y = giro; // palma al frente
    const par = 1 - Math.min(1, Math.abs(e.foco));
    this.izq.visible = e.foco < 0.98;
    this.der.visible = e.foco > -0.98;
    this.camara.aspect = w / h;
    const anchoVisible = ANCHO + par * SEPARACION;
    const altoNecesario = Math.max(ALTO, anchoVisible / this.camara.aspect) / e.zoom;
    const d = altoNecesario / 2 / Math.tan((FOV / 2) * RAD);
    const x = e.foco * (e.sep / 2);
    const inc = e.inclinacion * RAD;
    this.camara.position.set(x, Math.sin(inc) * d, Math.cos(inc) * d);
    this.camara.lookAt(x, 0, 0);
    this.camara.near = Math.max(1, d - 30);
    this.camara.far = d + 40;
    this.camara.updateProjectionMatrix();
    this.camara.updateMatrixWorld();
    this.escena.updateMatrixWorld();
  }
}

function estadoDeVista(v: Vista3D): Estado {
  const foco = v.guante === 'izquierdo' ? -1 : v.guante === 'derecho' ? 1 : 0;
  return { giro: v.giro, inclinacion: v.inclinacion, zoom: 1, foco, sep: foco === 0 ? SEPARACION : 13 };
}

/** GLTFLoader puede poner el nombre en la malla o en su nodo padre. */
function nombrePieza(m: Mesh, piezas: Record<string, Pieza3D>): string | null {
  for (const n of [m.name, m.parent?.name ?? '']) if (n in piezas) return n;
  return null;
}

function conUvVolteada(geo: BufferGeometry): BufferGeometry {
  const g = geo.clone();
  const uv = g.getAttribute('uv');
  const datos = new Float32Array(uv.count * 2);
  for (let i = 0; i < uv.count; i++) {
    datos[i * 2] = 1 - uv.getX(i);
    datos[i * 2 + 1] = uv.getY(i);
  }
  g.setAttribute('uv', new BufferAttribute(datos, 2));
  return g;
}

function leerAlfa(t: Texture) {
  const img = t.image as HTMLImageElement;
  const ancho = 256, alto = Math.max(1, Math.round((256 * img.height) / img.width));
  const c = document.createElement('canvas');
  c.width = ancho;
  c.height = alto;
  const ctx = c.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(img, 0, 0, ancho, alto);
  return { datos: ctx.getImageData(0, 0, ancho, alto).data, ancho, alto };
}

/** Busca dibujo en un pequeño radio: los logos son finos y el dedo no. */
function alfaEn(a: NonNullable<PiezaViva['alfa']>, u: number, v: number): boolean {
  const cx = Math.round(u * a.ancho), cy = Math.round((1 - v) * a.alto);
  const r = 5;
  for (let y = cy - r; y <= cy + r; y++)
    for (let x = cx - r; x <= cx + r; x++) {
      if (x < 0 || y < 0 || x >= a.ancho || y >= a.alto) continue;
      if (a.datos[(y * a.ancho + x) * 4 + 3]! > 110) return true;
    }
  return false;
}

function sombraDePiso(grupo: Group) {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const x = c.getContext('2d')!;
  const g = x.createRadialGradient(64, 64, 8, 64, 64, 64);
  g.addColorStop(0, 'rgba(0,0,0,0.75)');
  g.addColorStop(0.45, 'rgba(0,0,0,0.42)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  x.fillStyle = g;
  x.fillRect(0, 0, 128, 128);
  const m = new Mesh(new PlaneGeometry(9.5, 7.5), new MeshBasicMaterial({ map: new CanvasTexture(c), transparent: true, depthWrite: false, toneMapped: false }));
  m.rotation.x = -Math.PI / 2;
  m.position.set(-EJE_X, -0.02, 0);
  m.name = 'sombra';
  grupo.add(m);

}
