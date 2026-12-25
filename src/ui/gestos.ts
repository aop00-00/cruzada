import type { PoseLogo } from '../engine3d/tipos';

export interface Punto {
  x: number;
  y: number;
}

/* ---------- Cuentas ---------- */

export const distancia = (a: Punto, b: Punto) => Math.hypot(b.x - a.x, b.y - a.y);
/** Grados en pantalla: horario positivo, porque la y crece hacia abajo. */
export const angulo = (a: Punto, b: Punto) => (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI;
export const medio = (a: Punto, b: Punto): Punto => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });

/** Deja los grados entre -180 y 180, por el camino corto. */
export function envolver(grados: number): number {
  if (grados >= -180 && grados <= 180) return grados;
  return ((((grados + 180) % 360) + 360) % 360) - 180;
}

/** Cuánto creció y giró la pareja de dedos entre dos momentos. */
export function cambioPellizco(antes: [Punto, Punto], ahora: [Punto, Punto]): { factor: number; giro: number } {
  const d0 = distancia(...antes), d1 = distancia(...ahora);
  // Dedos casi juntos: el ángulo y la proporción no dicen nada.
  if (d0 < 1 || d1 < 1) return { factor: 1, giro: 0 };
  return { factor: d1 / d0, giro: envolver(angulo(...ahora) - angulo(...antes)) };
}

/** Pega el valor al múltiplo de `paso` más cercano si está a `margen` o menos. */
export function iman(valor: number, paso: number, margen: number): number {
  const m = Math.round(valor / paso) * paso;
  return Math.abs(valor - m) <= margen ? m : valor;
}

/* ---------- Gestos sobre el guante ---------- */

/** Lo que los gestos usan del visor. */
export interface VisorGestos {
  tocarEn(x: number, y: number): { zona: string | null; logo: string | null };
  /** `margen`: a cuántos px del logo todavía cuenta. */
  logoBajo(x: number, y: number, id?: string, margen?: number): string | null;
  centroEnPantalla(id: string): Punto | null;
  tomarLogo(id: string, x: number, y: number): boolean;
  arrastrarLogo(x: number, y: number): void;
  transformarLogo(factorEscala: number, deltaGrados: number): void;
  soltarLogo(): PoseLogo | null;
  girar(dx: number, dy: number): void;
  acercar(factor: number, x: number, y: number): void;
  desplazar(dx: number, dy: number): void;
}

export interface Toque extends Punto {
  zona: string | null;
  logo: string | null;
}

export interface AvisosGestos {
  logoSeleccionado(): string | null;
  /** Un toque, y dónde fue. */
  tocar(que: Toque): void;
  /** Se dejó el dedo sobre un logo sin elegir: queda elegido y tomado, salvo que devuelva false. */
  levantar(logo: string): boolean | void;
  /** true mientras hay un logo tomado. */
  moviendo(si: boolean): void;
  /** Fin del gesto. `pose` es lo que hay que guardar; null si nada cambió. */
  soltar(logo: string, pose: PoseLogo | null): void;
}

/** Quieto este tiempo sobre un logo = levantarlo. Con menos, quien quiere girar el guante se lleva el logo sin querer. */
export const ESPERA_LEVANTAR = 450;
/** Más que esto ya no es un toque. */
const TOQUE_MAX = 600;
/** Pausa de la rueda del ratón que cierra el cambio de tamaño. */
export const PAUSA_RUEDA = 300;

/** Al pellizcar alrededor de un logo chico nadie centra los dedos con exactitud. */
const MARGEN_PELLIZCO = 30;

type Modo = 'nada' | 'teclas' | 'espera' | 'logo' | 'girar' | 'zoom' | 'rueda';

/**
 * Traduce dedos y ratón a acciones del visor. Con un logo elegido, arrastrarlo lo
 * mueve y dos dedos lo escalan y giran; en cualquier otro caso se mueve la cámara.
 * Coordenadas en px CSS dentro del canvas.
 */
export class Gestos {
  private modo: Modo = 'nada';
  private dedos = new Map<number, Punto>();
  private inicio = { x: 0, y: 0, t: 0, umbral: 8 };
  /** Logo elegido sobre el que empezó el dedo, y el logo tomado. */
  private candidato: string | null = null;
  private logo: string | null = null;
  /** Punto que sigue el logo y su distancia al centro de los dedos: así no brinca al poner o quitar uno. */
  private guia: Punto = { x: 0, y: 0 };
  private margen: Punto = { x: 0, y: 0 };
  /** Tras levantar el logo, o al quitar un dedo de dos, hay que moverse a propósito para arrastrar. */
  private rearme: Punto | null = null;
  private reloj: ReturnType<typeof setTimeout> | undefined;

  constructor(private visor: VisorGestos, private avisos: AvisosGestos) {}

  abajo(id: number, p: Punto, esRaton = false) {
    if (this.modo === 'rueda' || this.modo === 'teclas') this.terminar();
    if (this.dedos.size >= 2 || this.dedos.has(id)) return;
    this.dedos.set(id, p);
    const elegido = this.avisos.logoSeleccionado();
    if (this.dedos.size === 1) {
      this.modo = 'espera';
      this.inicio = { ...p, t: performance.now(), umbral: esRaton ? 3 : 8 };
      this.candidato = elegido && this.visor.logoBajo(p.x, p.y, elegido);
      if (!this.candidato) this.reloj = setTimeout(this.levantar, ESPERA_LEVANTAR);
      return;
    }
    clearTimeout(this.reloj);
    if (this.modo === 'logo') return this.anclar();
    if (elegido && this.tomar(elegido, this.dondeTomar(elegido, p))) this.anclar();
    else this.modo = 'zoom';
  }

  mover(id: number, p: Punto) {
    const antes = this.dedos.get(id);
    if (!antes) return;
    const pareja = this.pareja();
    this.dedos.set(id, p);
    if (this.modo === 'espera') {
      if (distancia(this.inicio, p) < this.inicio.umbral) return;
      clearTimeout(this.reloj);
      if (this.candidato && this.tomar(this.candidato, this.inicio)) this.anclar(this.inicio);
      else this.modo = 'girar';
    }
    const ahora = this.pareja();
    if (this.modo === 'girar') this.visor.girar(p.x - antes.x, p.y - antes.y);
    else if (this.modo === 'zoom' && pareja && ahora) {
      const de = medio(...pareja), a = medio(...ahora);
      this.visor.desplazar(a.x - de.x, a.y - de.y);
      this.visor.acercar(cambioPellizco(pareja, ahora).factor, a.x, a.y);
    }
    else if (this.modo === 'logo') {
      if (pareja && ahora) {
        const c = cambioPellizco(pareja, ahora);
        this.visor.transformarLogo(c.factor, c.giro);
      } else if (this.rearme) {
        if (distancia(this.rearme, p) < this.inicio.umbral) return;
        this.anclar();
      }
      const c = this.centro();
      this.guia = { x: c.x + this.margen.x, y: c.y + this.margen.y };
      this.visor.arrastrarLogo(this.guia.x, this.guia.y);
    }
  }

  arriba(id: number, p: Punto) {
    if (!this.dedos.delete(id)) return;
    clearTimeout(this.reloj);
    if (this.quedaUno()) return;
    const toque = this.modo === 'espera' && performance.now() - this.inicio.t <= TOQUE_MAX;
    this.terminar();
    if (toque) this.avisos.tocar({ ...this.visor.tocarEn(p.x, p.y), ...p });
  }

  /** El sistema quitó el dedo (llamada, gesto del celular): se guarda lo que haya, nunca cuenta como toque. */
  cancelar(id: number) {
    if (this.dedos.delete(id) && !this.quedaUno()) this.terminar();
  }

  /** Flechas del teclado: mueven el logo elegido o, si no hay, giran el guante. Se guarda en `terminar`, al soltar la tecla. */
  empujar(dx: number, dy: number) {
    if (this.modo !== 'nada' && this.modo !== 'teclas') return;
    const id = this.avisos.logoSeleccionado();
    if (this.modo === 'nada') {
      if (!id) return this.visor.girar(dx, dy);
      if (!this.tomar(id, this.visor.centroEnPantalla(id))) return;
      this.modo = 'teclas';
    }
    this.guia = { x: this.guia.x + dx, y: this.guia.y + dy };
    this.visor.arrastrarLogo(this.guia.x, this.guia.y);
  }

  rueda(p: Punto, delta: number) {
    const factor = Math.exp(-delta * 0.0012);
    if (this.modo !== 'nada' && this.modo !== 'rueda') return;
    if (this.modo === 'nada') {
      const elegido = this.avisos.logoSeleccionado();
      const sobre = elegido && this.visor.logoBajo(p.x, p.y, elegido);
      if (!sobre || !this.tomar(sobre, p)) return this.visor.acercar(factor, p.x, p.y);
      this.modo = 'rueda';
    }
    this.visor.transformarLogo(factor, 0);
    clearTimeout(this.reloj);
    this.reloj = setTimeout(() => this.terminar(), PAUSA_RUEDA);
  }

  /** Se soltó la flecha, o el canvas perdió el foco con ella apretada. */
  soltarTeclas() {
    if (this.modo === 'teclas') this.terminar();
  }

  /** Cierra el gesto en curso y avisa para guardar. Seguro de llamar siempre. */
  terminar() {
    clearTimeout(this.reloj);
    this.dedos.clear();
    this.modo = 'nada';
    this.candidato = null;
    this.rearme = null;
    const id = this.logo;
    if (!id) return;
    this.logo = null;
    const pose = this.visor.soltarLogo();
    this.avisos.moviendo(false);
    this.avisos.soltar(id, pose);
  }

  private levantar = () => {
    const { x, y } = this.inicio;
    const id = this.visor.tocarEn(x, y).logo;
    if (!id || this.modo !== 'espera') return;
    if (this.avisos.levantar(id) === false) return;
    // Dejar el dedo puesto y soltarlo sólo elige: el logo no se corre por el temblor del dedo.
    if (this.tomar(id, this.inicio)) this.rearme = { x, y };
  };

  /** Con dos dedos: el que cayó en el logo o, si es chico y quedó entre los dos, el punto medio. */
  private dondeTomar(id: string, segundo: Punto): Punto | null {
    if (this.candidato) return this.inicio;
    if (this.visor.logoBajo(segundo.x, segundo.y, id)) return segundo;
    const m = this.centro();
    return this.visor.logoBajo(m.x, m.y, id, MARGEN_PELLIZCO) ? m : null;
  }

  private tomar(id: string, p: Punto | null): boolean {
    if (!p || !this.visor.tomarLogo(id, p.x, p.y)) return false;
    this.modo = 'logo';
    this.logo = id;
    this.guia = { x: p.x, y: p.y };
    this.avisos.moviendo(true);
    return true;
  }

  /** Si queda un dedo de dos, sigue el mismo gesto sin brincos. */
  private quedaUno(): boolean {
    const [queda] = this.dedos.values();
    if (!queda) return false;
    if (this.modo === 'logo') this.rearme = queda;
    else if (this.modo === 'zoom') this.modo = 'girar';
    return true;
  }

  private anclar(desde: Punto = this.centro()) {
    this.margen = { x: this.guia.x - desde.x, y: this.guia.y - desde.y };
    this.rearme = null;
  }

  private pareja(): [Punto, Punto] | null {
    const [a, b] = this.dedos.values();
    return a && b ? [a, b] : null;
  }

  private centro(): Punto {
    const [a, b] = this.dedos.values();
    return a && b ? medio(a, b) : (a ?? this.guia);
  }
}
