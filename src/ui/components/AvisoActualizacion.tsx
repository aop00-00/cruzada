import { useEffect, useState } from 'react';
import { alHaberActualizacion } from '../../pwa/registro';

export function AvisoActualizacion() {
  const [actualizar, setActualizar] = useState<(() => void) | null>(null);
  useEffect(() => alHaberActualizacion((fn) => setActualizar(() => fn)), []);
  if (!actualizar) return null;
  return (
    <div className="fixed inset-x-3 top-3 z-50 flex items-center justify-between gap-3 rounded-xl bg-white px-4 py-3 text-sm text-neutral-900 shadow-lg" role="status">
      <span>Hay una versión nueva de la app.</span>
      <button className="min-h-11 rounded-lg bg-neutral-900 px-4 font-semibold text-white" onClick={actualizar}>
        Actualizar
      </button>
    </div>
  );
}
