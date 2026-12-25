import { Component, type ReactNode } from 'react';
import { Logotipo } from './Logotipo';

/**
 * Algo no cargó. Instalada en el celular, la app no tiene otra forma de recargarse: por eso el botón. `marca`: con el logotipo, cuando el aviso
 * es toda la pantalla; dentro del editor taparía el botón.
 */
export const NoSePudo = ({ titulo, error, marca = false }: { titulo: string; error: unknown; marca?: boolean }) => (
  <div role="alert" className="flex h-full flex-col items-center justify-center p-6 text-center">
    {marca && <div className="firma pb-7"><Logotipo ancho={160} /></div>}
    <p className="titulo text-lg leading-snug">{titulo}</p>
    <p className="mt-2 max-w-sm text-sm text-neutral-300">Revisa tu conexión a internet o cierra otras apps. Tus diseños siguen guardados en este equipo.</p>
    {error instanceof Error && <p className="mt-2 max-w-sm text-xs text-texto-2 wrap-anywhere">{error.message}</p>}
    <button onClick={() => location.reload()} className="mt-5 h-12 shrink-0 rounded-xl bg-white px-6 font-semibold text-neutral-900">Volver a intentar</button>
  </div>
);

/** Para lo que ayuda pero no hace falta (la guía): si truena, se quita y la app sigue. Cuando cambia `intento`, se vuelve a probar. */
export class SinEstorbar extends Component<{ intento: number; children: ReactNode }, { mal: boolean }> {
  override state = { mal: false };
  static getDerivedStateFromError = () => ({ mal: true });
  override componentDidUpdate(antes: { intento: number }) {
    if (this.state.mal && antes.intento !== this.props.intento) this.setState({ mal: false });
  }
  override render() {
    return this.state.mal ? null : this.props.children;
  }
}

/** Si algo truena o no llega una parte de la app, un aviso en lugar de la página en blanco. */
export class Respaldo extends Component<{ children: ReactNode }, { error: unknown }> {
  override state: { error: unknown } = { error: null };
  static getDerivedStateFromError = (error: unknown) => ({ error });
  override render() {
    return this.state.error ? <NoSePudo marca titulo="No se pudo abrir el configurador" error={this.state.error} /> : this.props.children;
  }
}
