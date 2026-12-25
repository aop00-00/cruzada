import svg from '../../marca/cruzada-boxing.svg?raw';

/** Logotipo principal. El manual pide al menos 120 px de ancho y no deformarlo: sólo se elige el ancho. */
export function Logotipo({ ancho = 120 }: { ancho?: number }) {
  return <span role="img" aria-label="Cruzada Boxing" className="logotipo text-white" style={{ width: Math.max(120, ancho) }} dangerouslySetInnerHTML={{ __html: svg }} />;
}
