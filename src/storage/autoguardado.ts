import type { Diseno } from '../model/diseno';

export type EstadoGuardado = 'guardado' | 'pendiente' | 'error';

/** Lo que se espera para volver a intentar cuando el equipo no dejó guardar. */
const REINTENTO = 5000;

/** Guarda un diseño un segundo después de su último cambio. De uno en uno: el que queda es siempre el más nuevo. */
export class Autoguardado {
  private pendiente: Diseno | null = null;
  private reloj: ReturnType<typeof setTimeout> | undefined;
  private fila: Promise<void> = Promise.resolve();

  constructor(
    private guardar: (d: Diseno) => Promise<void>,
    private avisar: (e: EstadoGuardado, error?: unknown) => void,
    private espera = 1000,
  ) {}

  get hayPendiente() { return !!this.pendiente; }

  cambio(d: Diseno) {
    // Se abrió otro antes de que pasara el segundo: el anterior se guarda ya.
    if (this.pendiente && this.pendiente.id !== d.id) void this.vaciar();
    this.pendiente = d;
    this.programar(this.espera);
    this.avisar('pendiente');
  }

  /** Guarda ahora lo que falte. */
  vaciar(): Promise<void> {
    clearTimeout(this.reloj);
    const d = this.pendiente;
    this.pendiente = null;
    if (d) this.fila = this.fila.then(() => this.escribir(d));
    return this.fila;
  }

  /** El diseño se eliminó: que lo pendiente no lo reviva. */
  async olvidar(id: string): Promise<void> {
    const quitar = () => {
      if (this.pendiente?.id !== id) return;
      clearTimeout(this.reloj);
      this.pendiente = null;
      this.avisar('guardado');
    };
    quitar();
    await this.fila;
    quitar(); // lo que se estaba escribiendo pudo fallar y quedar otra vez en espera
  }

  private async escribir(d: Diseno) {
    try {
      await this.guardar(d);
      if (!this.pendiente) this.avisar('guardado');
    } catch (e) {
      this.avisar('error', e);
      if (this.pendiente) return; // hay un cambio más nuevo esperando su turno
      this.pendiente = d;
      this.programar(REINTENTO);
    }
  }

  private programar(ms: number) {
    clearTimeout(this.reloj);
    this.reloj = setTimeout(() => void this.vaciar(), ms);
  }
}
