import { opacidadesBrillo, SIN_ACABADO } from './finishes';
import { zonaEnPunto } from './hitTest';
import type { Caja, Ctx2D, EstiloZona, EstilosZonas, ImagenFuente, Plataforma, Superficie } from './types';
import { ctx2d } from './types';
import { bordeDeZona, mascarasSuaves, type MapaZonas } from './zoneMasks';

export interface CapasVista {
  shading: ImagenFuente;
  highlights: ImagenFuente;
  fixed: ImagenFuente;
}

interface CacheZona {
  id: string;
  caja: Caja;
  mascara: Superficie;
  /** Color plano recortado con la máscara. Se recalcula sólo si cambia el color. */
  tinte: Superficie;
  colorTinte: string | null;
  /** highlights.png recortado con la máscara. */
  brillo: Superficie;
  /** Brillo teñido con el color de la zona (metálico); se crea al usarse. */
  brilloTenido?: { color: string; c: Superficie };
  /** shading.png recortado (charol); se crea al usarse. */
  sombra?: Superficie;
  /** Degradado recortado (metálico); se crea al usarse. */
  degradado?: Superficie;
}

export interface Contorno {
  superficie: Superficie;
  caja: Caja;
}

const BLANCO_MATE: EstiloZona = { color: '#FFFFFF', acabado: SIN_ACABADO };

/** Ganchos para dibujar logos y textos entre los brillos y las capas fijas (H4). */
export type DibujarGraficos = (ctx: Ctx2D, ancho: number, alto: number) => void;

/**
 * Compone una vista del guante:
 *   colores por zona (máscaras) → × shading → + highlights (según acabado)
 *   → logos y textos → fixed.png
 *
 * Todo lo costoso (leer zones.png, máscaras, recortes) se hace una vez en el
 * constructor. Cambiar el color de una zona sólo vuelve a teñir esa zona y
 * repite ~2 drawImage por zona.
 */
export class RenderizadorVista {
  readonly ancho: number;
  readonly alto: number;
  readonly mapa: MapaZonas;
  /** Duración de la última composición, en ms. */
  ultimoTiempoMs = 0;

  private readonly zonas: CacheZona[] = [];
  private readonly salida: Superficie;
  private readonly contornos = new Map<string, Contorno | null>();
  private liberado = false;

  constructor(
    private readonly plataforma: Plataforma,
    private readonly capas: CapasVista,
    mapa: MapaZonas,
    /** 1 si el píxel está fuera del guante (para difuminar el contorno). */
    exterior?: Uint8Array,
  ) {
    this.mapa = mapa;
    this.ancho = mapa.ancho;
    this.alto = mapa.alto;
    this.salida = plataforma.crearCanvas(this.ancho, this.alto);

    for (const m of mascarasSuaves(mapa, exterior)) {
      const { caja } = m;
      const mascara = plataforma.crearCanvas(caja.ancho, caja.alto);
      const mctx = ctx2d(mascara);
      const img = mctx.createImageData(caja.ancho, caja.alto);
      for (let i = 0, o = 0; i < m.alfa.length; i++, o += 4) {
        img.data[o] = 255;
        img.data[o + 1] = 255;
        img.data[o + 2] = 255;
        img.data[o + 3] = m.alfa[i]!;
      }
      mctx.putImageData(img, 0, 0);

      const brillo = plataforma.crearCanvas(caja.ancho, caja.alto);
      const bctx = ctx2d(brillo);
      bctx.drawImage(capas.highlights, -caja.x, -caja.y, this.ancho, this.alto);
      bctx.globalCompositeOperation = 'destination-in';
      bctx.drawImage(mascara as CanvasImageSource, 0, 0);

      this.zonas.push({
        id: m.zona,
        caja,
        mascara,
        tinte: plataforma.crearCanvas(caja.ancho, caja.alto),
        colorTinte: null,
        brillo,
      });
    }
  }

  /** Ids de las zonas que aparecen en esta vista. */
  get zonasPresentes(): string[] {
    return this.zonas.map((z) => z.id);
  }

  /** Zona en coordenadas del renderizador (px). */
  zonaEn(x: number, y: number, radio = Math.round(this.alto * 0.012)): string | null {
    return zonaEnPunto(this.mapa, x, y, radio);
  }

  /** Caja envolvente de una zona, o null si no aparece en esta vista. */
  cajaDe(zona: string): Caja | null {
    const i = this.mapa.zonas.indexOf(zona);
    return i >= 0 ? (this.mapa.cajas[i] ?? null) : null;
  }

  /** Contorno blanco de la zona (para resaltar la selección), recortado a su caja. */
  contorno(zona: string): Contorno | null {
    if (this.contornos.has(zona)) return this.contornos.get(zona)!;
    const b = bordeDeZona(this.mapa, zona, Math.max(1, Math.round(this.alto / 500)));
    let res: Contorno | null = null;
    if (b) {
      const c = this.plataforma.crearCanvas(b.caja.ancho, b.caja.alto);
      const cctx = ctx2d(c);
      const img = cctx.createImageData(b.caja.ancho, b.caja.alto);
      for (let i = 0, o = 0; i < b.alfa.length; i++, o += 4) {
        img.data[o] = img.data[o + 1] = img.data[o + 2] = 255;
        img.data[o + 3] = b.alfa[i]!;
      }
      cctx.putImageData(img, 0, 0);
      res = { superficie: c, caja: b.caja };
    }
    this.contornos.set(zona, res);
    return res;
  }

  /**
   * Compone la vista con los estilos dados y devuelve el canvas resultante
   * (propiedad del renderizador: cópialo si necesitas conservarlo).
   */
  render(estilos: EstilosZonas, graficos?: DibujarGraficos): Superficie {
    if (this.liberado) throw new Error('Renderizador liberado');
    const t0 = ahora();
    const ctx = ctx2d(this.salida);
    const { ancho, alto } = this;
    ctx.save();
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.clearRect(0, 0, ancho, alto);

    // 1. Color de cada zona. 'lighter' suma: las máscaras suaves de zonas
    //    vecinas suman 1, así la costura no se aclara ni oscurece.
    ctx.globalCompositeOperation = 'lighter';
    for (const z of this.zonas) {
      const e = estilos[z.id] ?? BLANCO_MATE;
      this.teñir(z, e.color);
      ctx.drawImage(z.tinte as CanvasImageSource, z.caja.x, z.caja.y);
    }

    // 2. Volumen y grano del cuero.
    ctx.globalCompositeOperation = 'multiply';
    ctx.drawImage(this.capas.shading, 0, 0, ancho, alto);
    for (const z of this.zonas) {
      const k = (estilos[z.id] ?? BLANCO_MATE).acabado.contrasteSombra;
      if (k <= 0) continue;
      ctx.globalAlpha = k;
      ctx.drawImage(this.sombraDe(z) as CanvasImageSource, z.caja.x, z.caja.y);
    }
    ctx.globalAlpha = 1;

    // 3. Degradado del metálico.
    ctx.globalCompositeOperation = 'overlay';
    for (const z of this.zonas) {
      const g = (estilos[z.id] ?? BLANCO_MATE).acabado.gradiente;
      if (g <= 0) continue;
      ctx.globalAlpha = g;
      ctx.drawImage(this.degradadoDe(z) as CanvasImageSource, z.caja.x, z.caja.y);
    }
    ctx.globalAlpha = 1;

    // 4. Brillos según el acabado.
    ctx.globalCompositeOperation = 'screen';
    for (const z of this.zonas) {
      const e = estilos[z.id] ?? BLANCO_MATE;
      const { blanco, tenido } = opacidadesBrillo(e.acabado);
      if (blanco > 0) {
        ctx.globalAlpha = Math.min(1, blanco);
        ctx.drawImage(z.brillo as CanvasImageSource, z.caja.x, z.caja.y);
      }
      if (tenido > 0) {
        ctx.globalAlpha = Math.min(1, tenido);
        ctx.drawImage(this.brilloTenidoDe(z, e.color) as CanvasImageSource, z.caja.x, z.caja.y);
      }
    }
    ctx.globalAlpha = 1;

    // 5. Logos y textos.
    ctx.globalCompositeOperation = 'source-over';
    if (graficos) {
      ctx.save();
      graficos(ctx, ancho, alto);
      ctx.restore();
    }

    // 6. Capas que nunca cambian.
    ctx.drawImage(this.capas.fixed, 0, 0, ancho, alto);
    ctx.restore();
    this.ultimoTiempoMs = ahora() - t0;
    return this.salida;
  }

  /** Libera todos los canvas (Safari iOS tiene poca memoria para canvas). */
  liberar(): void {
    if (this.liberado) return;
    this.liberado = true;
    const libre = (c?: Superficie | null) => {
      if (!c) return;
      if (this.plataforma.liberarCanvas) this.plataforma.liberarCanvas(c);
      else { c.width = 0; c.height = 0; }
    };
    for (const z of this.zonas) {
      libre(z.mascara); libre(z.tinte); libre(z.brillo); libre(z.brilloTenido?.c); libre(z.sombra); libre(z.degradado);
    }
    for (const c of this.contornos.values()) libre(c?.superficie);
    libre(this.salida);
    for (const img of [this.capas.shading, this.capas.highlights, this.capas.fixed]) this.plataforma.liberarImagen?.(img);
  }

  private teñir(z: CacheZona, color: string): void {
    if (z.colorTinte === color) return;
    const c = ctx2d(z.tinte);
    c.globalCompositeOperation = 'source-over';
    c.clearRect(0, 0, z.caja.ancho, z.caja.alto);
    c.fillStyle = color;
    c.fillRect(0, 0, z.caja.ancho, z.caja.alto);
    c.globalCompositeOperation = 'destination-in';
    c.drawImage(z.mascara as CanvasImageSource, 0, 0);
    z.colorTinte = color;
  }

  private sombraDe(z: CacheZona): Superficie {
    if (z.sombra) return z.sombra;
    const s = this.plataforma.crearCanvas(z.caja.ancho, z.caja.alto);
    const c = ctx2d(s);
    // Fuera de la máscara queda blanco: multiply con blanco no cambia nada.
    c.fillStyle = '#FFFFFF';
    c.fillRect(0, 0, z.caja.ancho, z.caja.alto);
    c.drawImage(this.capas.shading, -z.caja.x, -z.caja.y, this.ancho, this.alto);
    c.globalCompositeOperation = 'destination-in';
    c.drawImage(z.mascara as CanvasImageSource, 0, 0);
    z.sombra = s;
    return s;
  }

  private degradadoDe(z: CacheZona): Superficie {
    if (z.degradado) return z.degradado;
    const s = this.plataforma.crearCanvas(z.caja.ancho, z.caja.alto);
    const c = ctx2d(s);
    const g = c.createLinearGradient(0, 0, z.caja.ancho, z.caja.alto);
    g.addColorStop(0, '#FFFFFF');
    g.addColorStop(0.45, '#808080');
    g.addColorStop(0.55, '#808080');
    g.addColorStop(1, '#000000');
    c.fillStyle = g;
    c.fillRect(0, 0, z.caja.ancho, z.caja.alto);
    c.globalCompositeOperation = 'destination-in';
    c.drawImage(z.mascara as CanvasImageSource, 0, 0);
    z.degradado = s;
    return s;
  }

  private brilloTenidoDe(z: CacheZona, color: string): Superficie {
    if (z.brilloTenido?.color === color) return z.brilloTenido.c;
    const s = z.brilloTenido?.c ?? this.plataforma.crearCanvas(z.caja.ancho, z.caja.alto);
    const c = ctx2d(s);
    c.globalCompositeOperation = 'source-over';
    c.clearRect(0, 0, z.caja.ancho, z.caja.alto);
    c.drawImage(z.brillo as CanvasImageSource, 0, 0);
    c.globalCompositeOperation = 'multiply';
    c.fillStyle = color;
    c.fillRect(0, 0, z.caja.ancho, z.caja.alto);
    c.globalCompositeOperation = 'destination-in';
    c.drawImage(z.mascara as CanvasImageSource, 0, 0);
    z.brilloTenido = { color, c: s };
    return s;
  }
}

function ahora(): number {
  return typeof performance !== 'undefined' ? performance.now() : Date.now();
}
