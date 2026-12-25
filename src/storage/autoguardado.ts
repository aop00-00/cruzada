import type { Diseno } from '../model/diseno';

export type EstadoGuardado = 'guardado' | 'pendiente' | 'error';

/** Lo que se espera para volver a intentar cuando el equipo no dejó guardar. */
const REINTENTO = 5000;

/** Guarda un diseño un segundo después de su último cambio. De uno en uno: el que queda es siempre el más nuevo. */
export class Autoguardado {
  /** Lo último de cada diseño que falta por guardar. Sale de aquí hasta que ya quedó escrito. */
  private pendientes = new Map<string, Diseno>();
  private reloj: ReturnType<typeof setTimeout> | undefined;
  private fila: Promise<void> = Promise.resolve();

  constructor(
    private guardar: (d: Diseno) => Promise<void>,
    private avisar: (e: EstadoGuardado, error?: unknown) => void,
    private espera = 1000,
  ) {}

  get hayPendiente() { return this.pendientes.size > 0; }

  cambio(d: Diseno) {
    this.pendientes.set(d.id, d);
    this.programar(this.espera);
    this.avisar('pendiente');
  }

  /** Guarda ahora lo que falte. */
  vaciar(): Promise<void> {
    this.parar();
    return (this.fila = this.fila.then(() => this.escribir()));
  }

  /** El diseño se eliminó: que lo pendiente no lo reviva. */
  async olvidar(id: string): Promise<void> {
    const falta = this.pendientes.delete(id);
    await this.fila; // podía estarse escribiendo
    if (!falta || this.pendientes.size) return;
    this.parar();
    this.avisar('guardado');
  }

  private async escribir() {
    for (const [id, d] of [...this.pendientes]) {
      const sigue = () => this.pendientes.get(id) === d; // ni cambió otra vez ni se eliminó
      if (!sigue()) continue;
      try {
        await this.guardar(d);
        if (sigue()) this.pendientes.delete(id);
        if (!this.pendientes.size) this.avisar('guardado');
      } catch (e) {
        if (!sigue()) continue;
        this.avisar('error', e);
        if (this.reloj === undefined) this.programar(REINTENTO); // si ya iba a guardar algo, en ese turno van todos
      }
    }
  }

  private programar(ms: number) {
    clearTimeout(this.reloj);
    this.reloj = setTimeout(() => void this.vaciar(), ms);
  }

  private parar() {
    clearTimeout(this.reloj);
    this.reloj = undefined;
  }
}
