import { Color, Mesh, MeshBasicMaterial, WebGLRenderTarget, type Camera, type Group, type Material, type Object3D, type Scene, type WebGLRenderer } from 'three';
import { dot, logoDeZona } from './colocacion';
import { adentro, dentro, enSuave, ensanchar, manchaCerca, medio, orillas, type Punto } from './manchas';
import type { Logos } from './logos';
import type { Plano } from './plano';
import type { Golpe } from './superficie';
import type { Modelo3D, Pieza3D, TipoPieza, Vec3 } from './tipos';

/** Cómo está puesto el guante: hacia dónde mira y qué tan cerca. `foco`: -1 el izquierdo, 1 el derecho, 0 los dos. */
export interface Camara3D { giro: number; inclinacion: number; zoom: number; mx: number; my: number; foco: number; sep: number }

/** Lo que el mapa usa del visor. */
export interface Interior {
  readonly renderer: WebGLRenderer;
  readonly escena: Scene;
  readonly camara: Camera;
  readonly piezas: ReadonlyMap<string, { def: Pieza3D; mallas: Mesh[] }>;
  readonly izq: Group;
  readonly der: Group;
  readonly unico: boolean;
  readonly logos: Logos | null;
  readonly tam: { w: number; h: number };
  estado: Camara3D;
  acomodar(): void;
  aPantalla(guante: Group, p: Vec3): Punto;
  rayoLocal(guante: Group, x: number, y: number): { o: Vec3; d: Vec3 };
  golpePiel(x: number, y: number): (Golpe & { grupo: Group }) | null;
  pxPorUnidad(): number;
  tocarEn(x: number, y: number): { zona: string | null; logo: string | null };
  centroEnPantalla(id: string): Punto | null;
}

/** Dónde tocar una zona (px del lienzo) y qué parte del lienzo ocupa, de 0 a 1. */
export interface Lugar extends Punto { area: number }

interface Dibujo { px: Uint8Array; w: number; h: number; zonas: string[] }
/** Qué recuadro de un logo ocupa un dibujo: de 0 a 1, desde abajo a la izquierda. */
interface Recuadro { x0: number; y0: number; x1: number; y1: number }
const ENTERO: Recuadro = { x0: 0, y0: 0, x1: 1, y1: 1 };

/** Ancho en px del dibujo con el que se busca dónde está cada zona. Así de chico, leerlo casi no cuesta. */
const ANCHO = 72;
/** Ancho del dibujo del que se saca una orilla: en partes del lienzo, y su tope en px. */
const FINO = 0.62, FINO_MAX = 300;
/** Ancho en px del dibujo con el que se numeran las partes de una foto. */
const PLANO = 220;
/** Cuadrícula con la que se busca la orilla de un dibujo. */
const TRAZOS = 13;
/** Aire que se le deja a los logos, en px de la pantalla: se intenta con el mayor y se cede si la zona es chica. */
const AIRE = [28, 16, 6, 0];
/** Un hueco de menos cuadros que éstos (unos 16 px de pantalla) es muy justo para un dedo. */
const HONDO = 3;
/** Si el rayo pega en la piel más lejos que esto de donde se esperaba, algo lo tapa. En unidades del guante. */
const CERCA = 0.6;
/** Lo que puede fallar un punto de un dibujo al llevarlo a la piel, como parte de su tamaño. */
const FALLA = 0.05;
/** Cuánto se le perdona al dedo junto a una parte delgada, en px. Qué tan delgada es ésa y desde cuánto mide un panel, en unidades. */
const FALLO = 5, DELGADA = 1.8, PANEL = 2.5;
/** Con menos que esta parte de su ancho, y menos que estas unidades, una zona se está viendo de canto. */
const DE_CANTO = 0.4, RAYITA = 1.4;
/** Holgura para el dedo alrededor de un dibujo chico, en px. */
const HOLGURA = 9;
/** Cuadros por lado con que se lee el dibujo de una capa. */
const N = 96;
/** Las piezas que tapan un logo si le pasan por encima. El hilo y los orificios van sobre la piel. */
const TAPA: ReadonlySet<TipoPieza> = new Set<TipoPieza>(['vivo', 'satin', 'agujeta', 'tela', 'herraje']);
/** Unidades que se le dejan alrededor a lo que tapa la piel. */
const AL_LADO = 0.3;
/** Con menos que esta parte del lienzo, una zona no se da por vista. */
const SE_VE = 0.0012;

/**
 * Dónde está cada zona en la pantalla, qué se pinta al tocar un punto y cuál es la orilla de una zona. No hay coordenadas
 * escritas en ningún lado: el guante se dibuja en chico, con cada zona de un color liso, y se lee lo que se ve.
 */
export class MapaDeZonas {
  private lisos = new Map<number, MeshBasicMaterial>();
  private destinos = new Map<number, WebGLRenderTarget>();
  private recuadros = new Map<string, Recuadro>();
  /** Por logo (y capa), un punto con dibujo: de 0 a 1, desde abajo a la izquierda. */
  private tintas = new Map<string, Punto>();
  private vistas: Map<string, string> | null = null;
  private mayor: string | null = null;
  /** Lo más ancha que se ve cada zona, en unidades, en la vista donde más. */
  private anchos: Map<string, number> | null = null;

  constructor(private v: Interior, private modelo: Modelo3D) {}

  /** Dónde tocar una zona tal como está el guante ahora; null si no se ve. El punto queda lejos de los logos. */
  dondeEsta(zona: string): Lugar | null {
    const logo = logoDeZona(this.modelo, zona);
    if (logo) {
      this.v.acomodar();
      if (!this.v.centroEnPantalla(logo.id)) return null; // del otro lado, o algo lo tapa
      const c = this.cajas(logo.id, this.recuadro(logo.id, logo.capa))[0], p = c && medio(c), { w, h } = this.v.tam;
      return p && p.x > 8 && p.y > 8 && p.x < w - 8 && p.y < h - 8 ? { ...p, area: 0.01 } : null;
    }
    const l = this.leer(undefined, zona).get(zona);
    return l && l.area > SE_VE ? l : null;
  }

  /**
   * Lo mismo, para señalarla con una flecha: en una sola pieza, un panel visto de canto es una rayita en la orilla, y señalarla confunde más que
   * decir que está del otro lado. Las que son delgadas de por sí, sí se señalan.
   */
  dondeSenalar(zona: string): Lugar | null {
    const l = this.dondeEsta(zona), { v } = this;
    if (!l || !v.unico || logoDeZona(this.modelo, zona)) return l;
    const m = this.dibujar(PLANO), n = m ? m.zonas.indexOf(zona) + 1 : 0;
    if (!m || !n) return l;
    this.anchos ??= this.medirAnchos();
    const ancho = (2 * (adentro(m.w, m.h, (k) => esDe(m, k, n))?.hondo ?? 0) * v.tam.w) / m.w / v.pxPorUnidad();
    return ancho < Math.min(RAYITA, DE_CANTO * (this.anchos.get(zona) ?? 0)) ? null : l;
  }

  /**
   * Qué zona se pinta al tocar un punto (px del lienzo). Un dibujo que toma su color de una zona es esa zona; en lo demás de un
   * logo de la marca, la piel de abajo. `propio`: se tocó un logo de quien diseña, que lleva su propio color.
   */
  quePinta(x: number, y: number): { zona: string | null; propio: string | null } {
    const q = this.v.tocarEn(x, y), { logos } = this.v;
    if (q.logo && !(q.logo in this.modelo.logos)) return { zona: null, propio: q.logo };
    const g = this.v.golpePiel(x, y);
    if (!g || !logos) return { zona: q.zona, propio: null };
    const piel = logos.zonaDe(g.tri);
    if (!q.logo && q.zona !== piel) return { zona: q.zona, propio: null }; // algo está enfrente de la piel
    const aire = HOLGURA / this.v.pxPorUnidad();
    for (const [id, l] of Object.entries(this.modelo.logos)) {
      const p = logos.enDibujo(id, g.punto, g.normal, g.grupo === this.v.izq);
      if (!p) continue;
      for (const [i, c] of l.capas.entries()) {
        if (!c.zona) continue;
        const r = this.recuadro(id, i), ax = aire / p.ancho, ay = aire / p.alto;
        if (p.u > r.x0 - ax && p.u < r.x1 + ax && p.v > r.y0 - ay && p.v < r.y1 + ay) return { zona: c.zona, propio: null };
      }
    }
    return { zona: piel ?? q.zona, propio: null };
  }

  /**
   * Qué se quiso tocar con el dedo: lo de `quePinta`, salvo que se haya fallado por poco a un ribete, una correa o una agujeta. En una sola pieza
   * son delgadas y están rodeadas de paneles grandes: el panel se puede tocar en cualquier otro lado, y ellas no.
   */
  tocada(x: number, y: number): { zona: string | null; propio: string | null } {
    const q = this.quePinta(x, y);
    if (!this.v.unico || q.propio || (q.zona && logoDeZona(this.modelo, q.zona))) return q;
    const m = this.dibujar(PLANO);
    if (!m) return q;
    // Un panel visto de canto también es una rayita: sólo cuentan las que son delgadas se vean por donde se vean.
    this.anchos ??= this.medirAnchos();
    if (q.zona && this.anchos.get(q.zona)! < PANEL) return q; // tampoco le sobra lugar: se le cree al dedo
    const px = m.w / this.v.tam.w, deUna = m.zonas.map((z) => (this.anchos!.get(z) ?? 0) < DELGADA);
    const cual = manchaCerca(m.w, m.h, (i) => (m.px[i * 4 + 2]! > 128 ? m.px[i * 4]! : 0), x * px, (1 - y / this.v.tam.h) * m.h, FALLO * px, (n) => !!deUna[n - 1]);
    return cual ? { zona: m.zonas[cual - 1]!, propio: null } : q;
  }

  private medirAnchos(): Map<string, number> {
    const { v } = this, salida = new Map<string, number>(), porUnidad = v.pxPorUnidad() / v.estado.zoom;
    for (const { giro, inclinacion } of this.modelo.vistas) {
      const m = this.dibujar(PLANO, { giro, inclinacion, zoom: 1, mx: 0, my: 0 });
      m?.zonas.forEach((z, i) => salida.set(z, Math.max(salida.get(z) ?? 0, (2 * (adentro(m.w, m.h, (k) => esDe(m, k, i + 1))?.hondo ?? 0) * v.tam.w) / m.w / porUnidad)));
    }
    return salida;
  }

  /**
   * Para poner un logo en una sola pieza: dice si en un punto de la pantalla se ve piel, sin nada que la tape. En la careta y el protector
   * hay ribetes, correas y agujetas por todos lados; en el guante sólo en la abertura, y ésa se reconoce por la forma.
   */
  despejada(): ((x: number, y: number) => boolean) | null {
    const m = this.dibujar(PLANO, undefined, (p) => (p.tipo === 'piel' ? 1 : TAPA.has(p.tipo) ? 2 : 0)), { w, h } = this.v.tam;
    if (!m) return null;
    // Lo que tapa se engruesa un poco: entre un cruce y otro de las agujetas no cabe un logo, aunque asome piel.
    const r = Math.max(1, Math.round((AL_LADO * this.v.pxPorUnidad() * m.w) / w)), tapa = new Uint8Array(m.w * m.h);
    for (let j = 0; j < m.h; j++) for (let i = 0; i < m.w; i++) if (m.px[(j * m.w + i) * 4 + 2]! > 128 && m.px[(j * m.w + i) * 4] === 2)
      for (let y = Math.max(0, j - r); y <= Math.min(m.h - 1, j + r); y++) tapa.fill(1, y * m.w + Math.max(0, i - r), y * m.w + Math.min(m.w, i + r + 1));
    return (x, y) => {
      const i = Math.floor((x / w) * m.w), j = Math.floor((1 - y / h) * m.h);
      return i < 0 || j < 0 || i >= m.w || j >= m.h || !tapa[j * m.w + i];
    };
  }

  /** Las zonas que, como se ven ahora, no llegan a tener `ancho` unidades de ancho en ningún lado. */
  angostas(ancho: number): Set<string> {
    const m = this.dibujar(PLANO), salida = new Set<string>();
    if (!m) return salida;
    const cuadro = this.v.tam.w / m.w / this.v.pxPorUnidad();
    m.zonas.forEach((id, i) => { if ((adentro(m.w, m.h, (k) => esDe(m, k, i + 1))?.hondo ?? 0) * 2 * cuadro < ancho) salida.add(id); });
    return salida;
  }

  /** Orilla de una zona tal como se ve ahora, como trazo SVG en px del lienzo. Vacío si no se ve. */
  contorno(zona: string): string {
    const logo = logoDeZona(this.modelo, zona);
    if (logo) {
      if (!this.dondeEsta(zona)) return '';
      return this.cajas(logo.id, this.recuadro(logo.id, logo.capa)).map((c) => `M${ensanchar(c, 4).map((p) => `${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join('L')}Z`).join('');
    }
    const m = this.dibujar(Math.round(Math.min(FINO_MAX, this.v.tam.w * FINO))), n = m ? m.zonas.indexOf(zona) + 1 : 0;
    if (!m || !n) return '';
    return orillas(m.w, m.h, (i) => esDe(m, i, n)).map((o) => enSuave(o, (x, y) => this.aLienzo(m, x, y))).join('');
  }

  /** La vista del molde que mejor enseña una zona. Se saca dibujando cada vista, no de una tabla. */
  vistaDe(zona: string): string | null {
    if (!this.vistas) {
      const areas = new Map<string, number>(), mejores = new Map<string, string>();
      for (const v of this.modelo.vistas) {
        if (v.guante === 'par') continue;
        for (const [z, { area }] of this.leer({ giro: v.giro, inclinacion: v.inclinacion, zoom: 1, mx: 0, my: 0, foco: v.guante === 'izquierdo' ? -1 : 1 }))
          if (area > (areas.get(z) ?? 0) * 1.15) { areas.set(z, area); mejores.set(z, v.id); } // sin una diferencia clara gana la primera
      }
      if (!mejores.size) return null; // todavía no se puede dibujar
      this.vistas = mejores;
    }
    return this.vistas.get(zona) ?? null;
  }

  /** Hacia dónde deslizar el dedo para que la zona aparezca: 1 a la derecha, -1 a la izquierda, null si girando no se alcanza. */
  haciaDonde(zona: string): 1 | -1 | null {
    const { giro, foco } = this.v.estado, logo = logoDeZona(this.modelo, zona);
    if (logo) {
      const eje = this.v.logos?.pose(logo.id)?.eje;
      if (!eje) return null;
      const s = foco < 0 ? -1 : 1, quiere = -Math.atan2(s * eje[0], s * eje[2]) * (180 / Math.PI);
      return ((((quiere - giro + 180) % 360) + 360) % 360) - 180 >= 0 ? 1 : -1;
    }
    for (const g of [50, -50, 100, -100, 150, -150]) if ((this.leer({ giro: giro + g }).get(zona)?.area ?? 0) > 0.004) return g > 0 ? 1 : -1;
    return null;
  }

  /** La zona que más se ve de frente, sumando los dos guantes. */
  zonaMayor(): string | null {
    if (this.mayor) return this.mayor;
    const suma = new Map<string, number>();
    for (const foco of this.v.unico ? [1] : [-1, 1]) for (const [z, { area }] of this.leer({ giro: 0, inclinacion: 0, zoom: 1, mx: 0, my: 0, foco })) suma.set(z, (suma.get(z) ?? 0) + area);
    return (this.mayor = [...suma].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null);
  }

  /** Qué hay en cada parte de lo que se ve ahora. Para numerar una foto. */
  plano(): Plano | null {
    const m = this.dibujar(PLANO), { v } = this, { logos } = v;
    if (!m || !logos) return null;
    const cuadros = new Uint8Array(m.w * m.h);
    for (let y = 0; y < m.h; y++) // el dibujo viene de abajo hacia arriba
      for (let x = 0; x < m.w; x++) {
        const o = ((m.h - 1 - y) * m.w + x) * 4;
        if (m.px[o + 3]! > 127) cuadros[y * m.w + x] = 1 + (m.px[o + 2]! > 128 ? m.px[o]! : 0);
      }
    const seVen = logos.ids.filter((id) => v.centroEnPantalla(id) && !logos.tapado(id));
    /** Dónde cae en la pantalla un punto del dibujo, y sobre qué zona de la piel. */
    const puntoEn = (id: string, { x, y }: Punto): (Punto & { piel: string | null }) | null => {
      const g = [v.izq, v.der].find((q) => q.visible && this.mira(q, logos.marco(id)!.c, logos.marco(id)!.n)), def = logos.def(id)!, { escala } = logos.pose(id)!;
      if (!g) return null;
      const en = logos.enPiel(id, (x - 0.5) * def.medida[0] * escala * (g === v.izq ? -1 : 1), (y - 0.5) * def.medida[1] * escala), p = v.aPantalla(g, en), da = v.golpePiel(p.x, p.y);
      if (da?.grupo !== g) return null;
      const ahi = logos.enDibujo(id, da.punto, da.normal, g === v.izq); // donde la piel se dobla, ese lugar del dibujo puede no existir
      return ahi && Math.abs(ahi.u - x) < FALLA && Math.abs(ahi.v - y) < FALLA && Math.hypot(da.punto[0] - en[0], da.punto[1] - en[1], da.punto[2] - en[2]) < CERCA ? { ...p, piel: logos.zonaDe(da.tri) } : null; // un logo que da la vuelta tiene partes que no se ven
    };
    // Un logo puede asomar sobre otra parte, como el pulgar: se señala donde está casi todo.
    const trazosEn = (id: string, capa?: number) => {
      const p = this.trazos(id, capa).flatMap((t) => puntoEn(id, t) ?? []), n = (z: string | null) => p.filter((q) => q.piel === z).length, mas = [...new Set(p.map((q) => q.piel))].sort((a, b) => n(b) - n(a))[0];
      return p.filter((q) => q.piel === mas).map(({ x, y }) => ({ x, y }));
    };
    return {
      ancho: m.w, alto: m.h, cuadros, zonas: m.zonas,
      logos: seVen.flatMap((id) => {
        const esquinas = this.cajas(id)[0], trazos = trazosEn(id), punto = puntoEn(id, this.tinta(id)) ?? trazos[trazos.length >> 1] ?? v.centroEnPantalla(id);
        return esquinas && punto ? [{ id, esquinas, punto, trazos }] : [];
      }),
      dibujos: seVen.flatMap((id) => (this.modelo.logos[id]?.capas ?? []).flatMap((c, i) => {
        const punto = c.zona ? puntoEn(id, this.tinta(id, i)) : null;
        return punto ? [{ zona: c.zona!, punto, trazos: trazosEn(id, i) }] : [];
      })),
    };
  }

  liberar() {
    for (const m of this.lisos.values()) m.dispose();
    for (const d of this.destinos.values()) d.dispose();
    this.lisos.clear();
    this.destinos.clear();
  }

  /* ---------- El guante, con cada zona de un color liso ---------- */

  /** Dibuja el guante en un lienzo aparte, como está o en otra postura, y lee qué zona cae en cada punto. */
  private dibujar(w: number, postura?: Partial<Camara3D>, numero?: (p: Pieza3D) => number): Dibujo | null {
    const { v } = this, { renderer, tam, piezas } = v, antes = v.estado;
    if (tam.w < 2 || !piezas.size || renderer.getContext().isContextLost()) return null;
    const h = Math.min(w * 2.8, Math.max(24, Math.round((w * tam.h) / tam.w))) | 0;
    let destino = this.destinos.get(w);
    if (destino?.height !== h) {
      destino?.dispose();
      this.destinos.set(w, (destino = new WebGLRenderTarget(w, h)));
    }
    const zonas = [...new Set([...piezas.values()].flatMap((p) => p.def.zona ?? []))];
    const ropa = new Map<Mesh, Material | Material[]>(), ocultos: Object3D[] = [];
    for (const p of piezas.values()) {
      const n = numero ? numero(p.def) : p.def.zona ? zonas.indexOf(p.def.zona) + 1 : 0;
      if (!this.lisos.has(n)) this.lisos.set(n, new MeshBasicMaterial({ color: new Color().setRGB(n / 255, 0, n ? 1 : 0), toneMapped: false }));
      for (const m of p.mallas) { ropa.set(m, m.material); m.material = this.lisos.get(n)!; }
    }
    if (postura) v.estado = { ...antes, ...postura };
    v.acomodar();
    v.escena.traverse((o) => { if (o instanceof Mesh && o.visible && !ropa.has(o)) { o.visible = false; ocultos.push(o); } });
    renderer.setRenderTarget(destino);
    renderer.clear();
    renderer.render(v.escena, v.camara);
    const px = new Uint8Array(w * h * 4);
    renderer.readRenderTargetPixels(destino, 0, 0, w, h, px);
    renderer.setRenderTarget(null);
    for (const [m, material] of ropa) m.material = material;
    for (const o of ocultos) o.visible = true;
    if (postura) { v.estado = antes; v.acomodar(); }
    return { px, w, h, zonas };
  }

  /** Las filas del dibujo van de abajo hacia arriba. */
  private aLienzo({ w, h }: Dibujo, x: number, y: number): Punto {
    return { x: (x / w) * this.v.tam.w, y: (1 - y / h) * this.v.tam.h };
  }

  /** `senalar`: la zona que se le va a enseñar a alguien; su punto queda lejos de los logos. */
  private leer(postura?: Partial<Camara3D>, senalar?: string): Map<string, Lugar> {
    const m = this.dibujar(ANCHO, postura), salida = new Map<string, Lugar>();
    m?.zonas.forEach((id, i) => {
      const l = id === senalar ? this.despejado(m, i + 1, id) : adentro(m.w, m.h, (k) => esDe(m, k, i + 1));
      if (l) salida.set(id, { ...this.aLienzo(m, l.x + 0.5, l.y + 0.5), area: l.n / (m.w * m.h) });
    });
    return salida;
  }

  /** Un dedo que falla por poco debe seguir atinándole a la zona: el punto se busca lejos de los logos, no sólo fuera de ellos. */
  private despejado(m: Dibujo, n: number, id: string) {
    const { v } = this, cajas = (v.logos?.ids ?? []).flatMap((l) => this.cajas(l)), es = (i: number) => esDe(m, i, n);
    const vale = (x: number, y: number) => {
      const p = this.aLienzo(m, x + 0.5, y + 0.5);
      return this.quePinta(p.x, p.y).zona === id; // lo mismo que se pregunta al tocar: alrededor de un dibujo chico gana el dibujo
    };
    for (const aire of AIRE) {
      const estorba = new Uint8Array(m.w * m.h);
      for (const c of cajas) {
        const g = ensanchar(c, aire).map((p) => ({ x: (p.x / v.tam.w) * m.w, y: (1 - p.y / v.tam.h) * m.h })), xs = g.map((p) => p.x), ys = g.map((p) => p.y);
        for (let y = Math.max(0, Math.floor(Math.min(...ys))); y < Math.min(m.h, Math.ceil(Math.max(...ys))); y++)
          for (let x = Math.max(0, Math.floor(Math.min(...xs))); x < Math.min(m.w, Math.ceil(Math.max(...xs))); x++) if (dentro(g, x + 0.5, y + 0.5)) estorba[y * m.w + x] = 1;
      }
      const l = adentro(m.w, m.h, es, vale, estorba);
      if (l && (l.hondo >= HONDO || !aire)) return l;
    }
    // Es muy chica, o casi toda está debajo de un logo: cuadro por cuadro. Si ni así, no hay dónde tocarla desde este lado.
    return adentro(m.w, m.h, es, vale, undefined, { intentos: 400, aparte: 0 });
  }

  /* ---------- Zonas que son un dibujo dentro de un logo ---------- */

  /** Qué parte del logo ocupa el dibujo de una capa: la cruz del caballero no está al centro de su logo. */
  private recuadro(id: string, capa: number): Recuadro {
    const llave = `${id} ${capa}`, listo = this.recuadros.get(llave);
    if (listo) return listo;
    const a = this.leerCapa(id, capa), r = { x0: 1, y0: 1, x1: 0, y1: 0 };
    a?.forEach((si, k) => {
      const i = k % N, j = (k / N) | 0;
      if (si) Object.assign(r, { x0: Math.min(r.x0, i / N), x1: Math.max(r.x1, (i + 1) / N), y0: Math.min(r.y0, 1 - (j + 1) / N), y1: Math.max(r.y1, 1 - j / N) });
    });
    if (r.x1 <= r.x0) return ENTERO;
    this.recuadros.set(llave, r);
    return r;
  }

  /** Dónde está lo más grueso del dibujo de un logo, o de una de sus capas: su centro puede ser un hueco. */
  private tinta(id: string, capa?: number): Punto {
    // Los de quien diseña no se conservan: pueden cambiar de dibujo sin cambiar de id.
    const propio = !(id in this.modelo.logos), llave = `${id} ${capa ?? ''}`, lista = propio ? undefined : this.tintas.get(llave);
    if (lista) return lista;
    const [w, h, es] = this.dibujo(id, capa), l = adentro(w, h, es);
    if (!l) return { x: 0.5, y: 0.5 };
    const p = { x: (l.x + 0.5) / w, y: 1 - (l.y + 0.5) / h };
    if (!propio) this.tintas.set(llave, p);
    return p;
  }

  /** Puntos repartidos por todo el dibujo de un logo, o de una de sus capas, para que una línea pueda llegar a su orilla. */
  private trazos(id: string, capa?: number): Punto[] {
    const [w, h, es] = this.dibujo(id, capa), hay: Punto[] = [];
    for (let j = 0; j < TRAZOS; j++)
      for (let i = 0; i < TRAZOS; i++) {
        const x = (i + 0.5) / TRAZOS, y = (j + 0.5) / TRAZOS;
        if (es(Math.floor(y * h) * w + Math.floor(x * w))) hay.push({ x, y: 1 - y });
      }
    return hay;
  }

  /** Tamaño de un dibujo, o de una de sus capas, y en qué puntos hay tinta. */
  private dibujo(id: string, capa?: number): [number, number, (i: number) => boolean] {
    const a = capa === undefined ? this.v.logos?.alfa(id) : null, c = capa === undefined ? null : this.leerCapa(id, capa);
    return a ? [a.ancho, a.alto, (i) => a.datos[i]! > 90] : [N, N, (i) => !!c?.[i]];
  }

  /** En qué cuadros de N × N hay dibujo, fila por fila desde arriba. Null si la imagen no ha llegado. */
  private leerCapa(id: string, capa: number): Uint8Array | null {
    const img = this.v.logos?.imagen(id, capa), c = document.createElement('canvas');
    c.width = c.height = N;
    const x = img && c.getContext('2d', { willReadFrequently: true });
    if (!x) return null;
    x.drawImage(img, 0, 0, N, N);
    const a = x.getImageData(0, 0, N, N).data;
    return Uint8Array.from({ length: N * N }, (_, i) => +(a[i * 4 + 3]! > 90));
  }

  /** Las esquinas en pantalla de un logo, o de una parte de él, en cada guante donde se ve de frente. */
  private cajas(id: string, r = ENTERO): Punto[][] {
    const { v } = this, m = v.logos?.marco(id), def = v.logos?.def(id), pose = v.logos?.pose(id);
    if (!m || !def || !pose) return [];
    const w = def.medida[0] * pose.escala, h = def.medida[1] * pose.escala;
    return [v.izq, v.der].filter((g) => g.visible && this.mira(g, m.c, m.n)).map((g) => {
      const s = g === v.izq ? -1 : 1; // el izquierdo es un espejo, y sus dibujos se leen derechos
      return ([[r.x0, r.y0], [r.x1, r.y0], [r.x1, r.y1], [r.x0, r.y1]] as const).map(([a, b]) => {
        return v.aPantalla(g, v.logos!.enPiel(id, (a - 0.5) * w * s, (b - 0.5) * h));
      });
    });
  }

  /** ¿Lo que está en ese punto mira a la cámara desde ese guante? */
  private mira(g: Group, en: Vec3, eje: Vec3): boolean {
    const p = this.v.aPantalla(g, en);
    return -dot(this.v.rayoLocal(g, p.x, p.y).d, eje) > 0.12;
  }
}

const esDe = ({ px }: Dibujo, i: number, n: number) => px[i * 4] === n && px[i * 4 + 2]! > 128;
