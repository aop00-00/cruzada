import { useUI } from '../../store/ui';

/** Hay una versión nueva. Si se deja para después, entra sola la próxima vez que se abra la app. */
export function AvisoActualizacion() {
  const actualizar = useUI((s) => s.actualizar);
  if (!actualizar) return null;
  return (
    <div className="aparece pointer-events-auto mx-auto flex w-full max-w-md flex-wrap items-center justify-end gap-x-1 rounded-xl bg-white py-2 pl-4 pr-2 text-sm text-neutral-900 shadow-lg" role="status">
      <span className="grow basis-32">Hay una versión nueva de la app.</span>
      <div className="flex flex-wrap justify-end">
        <button className="min-h-11 px-3 font-medium text-neutral-600" onClick={() => useUI.setState({ actualizar: null })}>Después</button>
        <button className="min-h-11 rounded-lg bg-neutral-900 px-4 font-semibold text-white" onClick={actualizar}>Actualizar</button>
      </div>
    </div>
  );
}
