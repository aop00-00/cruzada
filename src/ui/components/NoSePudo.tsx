import { Component, type ReactNode } from 'react';

/** Algo no cargó. Instalada en el celular, la app no tiene otra forma de recargarse: por eso el botón. */
export const NoSePudo = ({ titulo, error }: { titulo: string; error: unknown }) => (
  <div role="alert" className="flex h-full flex-col items-center justify-center p-6 text-center">
    <p className="text-lg font-semibold">{titulo}</p>
    <p className="mt-2 max-w-sm text-sm text-neutral-300">Revisa tu conexión a internet o cierra otras apps. Tus diseños siguen guardados en este equipo.</p>
    {error instanceof Error && <p className="mt-2 max-w-sm text-xs text-texto-2 wrap-anywhere">{error.message}</p>}
    <button onClick={() => location.reload()} className="mt-5 h-12 shrink-0 rounded-xl bg-white px-6 font-semibold text-neutral-900">Volver a intentar</button>
  </div>
);

/** Si algo truena o no llega una parte de la app, un aviso en lugar de la página en blanco. */
export class Respaldo extends Component<{ children: ReactNode }, { error: unknown }> {
  override state: { error: unknown } = { error: null };
  static getDerivedStateFromError = (error: unknown) => ({ error });
  override render() {
    return this.state.error ? <NoSePudo titulo="No se pudo abrir el configurador" error={this.state.error} /> : this.props.children;
  }
}
