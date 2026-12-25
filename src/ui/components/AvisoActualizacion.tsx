import { useEffect, useState } from 'react';
import { alHaberActualizacion } from '../../pwa/registro';

/** Hay una versión nueva. Si se deja para después, entra sola la próxima vez que se abra la app. */
export function AvisoActualizacion() {
  const [actualizar, setActualizar] = useState<(() => void) | null>(null);
  useEffect(() => alHaberActualizacion((fn) => setActualizar(() => fn)), []);
  if (!actualizar) return null;
  return (
    <div className="aparece pointer-events-auto flex w-full max-w-md items-center gap-1 rounded-xl bg-white py-2 pl-4 pr-2 text-sm text-neutral-900 shadow-lg" role="status">
      <span className="flex-1">Hay una versión nueva de la app.</span>
      <button className="min-h-11 px-3 font-medium text-neutral-600" onClick={() => setActualizar(null)}>Después</button>
      <button className="min-h-11 rounded-lg bg-neutral-900 px-4 font-semibold text-white" onClick={actualizar}>Actualizar</button>
    </div>
  );
}
