export const IMAGENES = 'image/png,image/jpeg,image/webp,image/svg+xml,.svg';

/**
 * Abre el selector de archivos del equipo. `acepta`: tipos que ofrece; sin este dato, cualquiera.
 * El campo va en la página y no en un panel: si el panel cambiara mientras se escoge, el archivo se perdería.
 */
export function elegirArchivo(alElegir: (f: File) => void, acepta = '') {
  const campo = document.createElement('input');
  campo.type = 'file';
  campo.accept = acepta;
  campo.hidden = true;
  campo.onchange = () => {
    const f = campo.files?.[0];
    campo.remove();
    if (f) alElegir(f);
  };
  campo.oncancel = () => campo.remove();
  document.body.append(campo);
  campo.click();
}
