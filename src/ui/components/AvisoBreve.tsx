import { useEffect } from 'react';
import { useUI } from '../../store/ui';

/** Mensaje corto arriba de la pantalla. Se quita solo o al tocarlo. */
export function AvisoBreve() {
  const aviso = useUI((s) => s.aviso);
  const { quitarAviso } = useUI.getState();
  useEffect(() => {
    if (!aviso) return;
    const t = setTimeout(quitarAviso, aviso.tono === 'mal' ? 9000 : 4500);
    return () => clearTimeout(t);
  }, [aviso, quitarAviso]);
  return (
    // La región existe desde antes: si apareciera junto con el texto, los lectores de pantalla no lo dirían.
    <div role="status" className="pt-seguro pointer-events-none fixed inset-x-3 top-14 z-40 flex justify-center">
      {aviso && (
        <button onClick={quitarAviso} className={`aparece pointer-events-auto max-w-md rounded-xl px-4 py-3 text-left text-sm font-medium shadow-lg ${aviso.tono === 'mal' ? 'bg-amber-300 text-neutral-900' : 'bg-white text-neutral-900'}`}>
          {aviso.texto}
        </button>
      )}
    </div>
  );
}
