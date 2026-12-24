const TRAZOS = {
  atras: 'M12.5 4.5 7 10l5.5 5.5',
  mas: 'M10 4v12M4 10h12',
  puntos: 'M4.5 10h.01M10 10h.01M15.5 10h.01',
  subir: 'M10 13V4M6.5 7.5 10 4l3.5 3.5M4 12.5V15a1 1 0 0 0 1 1h10a1 1 0 0 0 1-1v-2.5',
  bajar: 'M10 4v9M6.5 9.5 10 13l3.5-3.5M4 12.5V15a1 1 0 0 0 1 1h10a1 1 0 0 0 1-1v-2.5',
  texto: 'M4.5 6V4.5h11V6M10 4.5v11M8 15.5h4',
  imagen: 'M4.5 4h11a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1h-11a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1ZM3.8 14.2l3.7-3.7 3 3 2.2-2.2 3.5 3.5M12.8 7.7h.01',
  fondo: 'M3.5 7V4.5a1 1 0 0 1 1-1H7M13 3.5h2.5a1 1 0 0 1 1 1V7M16.5 13v2.5a1 1 0 0 1-1 1H13M7 16.5H4.5a1 1 0 0 1-1-1V13M10 13.2a3.2 3.2 0 1 0 0-6.4 3.2 3.2 0 0 0 0 6.4Z',
  huecos: 'M10 16.5a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13ZM10 12.6a2.6 2.6 0 1 0 0-5.2 2.6 2.6 0 0 0 0 5.2Z',
  basura: 'M4 6h12M8 6V4.5h4V6M5.5 6l.7 9.2a1 1 0 0 0 1 .9h5.6a1 1 0 0 0 1-.9L14.5 6M8.5 9v4M11.5 9v4',
  lapiz: 'M4 16l.8-3.3L13 4.5a1.3 1.3 0 0 1 1.8 0l.7.7a1.3 1.3 0 0 1 0 1.8L7.3 15.2 4 16Z',
  copiar: 'M7.5 7.5V5a1 1 0 0 1 1-1H15a1 1 0 0 1 1 1v6.5a1 1 0 0 1-1 1h-2.5M5 7.5h6.5a1 1 0 0 1 1 1V15a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V8.5a1 1 0 0 1 1-1Z',
  volver: 'M4 4v4h4M4.4 8A6.5 6.5 0 1 1 3.6 11.5',
} as const;

export type NombreIcono = keyof typeof TRAZOS;

export function Icono({ nombre, className = 'h-5 w-5' }: { nombre: NombreIcono; className?: string }) {
  return (
    <svg viewBox="0 0 20 20" className={className} fill="none" stroke="currentColor" strokeWidth={nombre === 'puntos' ? 2.6 : 1.6} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d={TRAZOS[nombre]} />
    </svg>
  );
}
