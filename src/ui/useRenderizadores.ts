import { useEffect, useRef, useState } from 'react';
import { crearRenderizador, plataformaNavegador, type RenderizadorVista } from '../engine';
import type { Molde, VistaId } from '../model/molde';

/** Máximo de vistas compuestas en memoria (Safari iOS limita la memoria de canvas). */
const MAX_VISTAS = 3;

/**
 * Renderizador de la vista activa. Carga las vistas bajo demanda, precarga las
 * demás cuando el navegador está libre y libera las menos usadas.
 */
export function useRenderizador(molde: Molde, urlBase: string, vista: VistaId) {
  const cache = useRef(new Map<VistaId, Promise<RenderizadorVista>>());
  const uso = useRef<VistaId[]>([]);
  const [estado, setEstado] = useState<{ vista: VistaId; r: RenderizadorVista } | { vista: VistaId; error: string } | null>(null);

  const obtener = (v: VistaId) => {
    let p = cache.current.get(v);
    if (!p) {
      p = crearRenderizador(plataformaNavegador, molde, urlBase, v, 'preview');
      cache.current.set(v, p);
      p.catch(() => cache.current.delete(v));
    }
    uso.current = [v, ...uso.current.filter((x) => x !== v)];
    while (uso.current.length > MAX_VISTAS) {
      const fuera = uso.current.pop()!;
      const pf = cache.current.get(fuera);
      cache.current.delete(fuera);
      void pf?.then((r) => r.liberar());
    }
    return p;
  };

  useEffect(() => {
    let vivo = true;
    obtener(vista).then(
      (r) => {
        if (!vivo) return;
        setEstado({ vista, r });
        // Precarga de las otras vistas cuando el navegador esté libre.
        const otras = molde.vistas.map((v) => v.id).filter((v) => v !== vista && !cache.current.has(v));
        const idle = (cb: () => void) => ('requestIdleCallback' in window ? window.requestIdleCallback(cb, { timeout: 2000 }) : setTimeout(cb, 600));
        for (const v of otras.slice(0, MAX_VISTAS - 1)) {
          idle(() => {
            if (!vivo || cache.current.has(v)) return;
            const p = crearRenderizador(plataformaNavegador, molde, urlBase, v, 'preview');
            cache.current.set(v, p);
            uso.current = [...uso.current.filter((x) => x !== v), v];
            p.catch(() => cache.current.delete(v));
          });
        }
      },
      (e: unknown) => vivo && setEstado({ vista, error: e instanceof Error ? e.message : String(e) }),
    );
    return () => {
      vivo = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [molde, urlBase, vista]);

  useEffect(() => {
    const c = cache.current;
    return () => {
      for (const p of c.values()) void p.then((r) => r.liberar(), () => {});
      c.clear();
      uso.current = [];
    };
  }, [molde, urlBase]);

  if (!estado || estado.vista !== vista) return { renderizador: null, error: null, cargando: true };
  if ('error' in estado) return { renderizador: null, error: estado.error, cargando: false };
  return { renderizador: estado.r, error: null, cargando: false };
}
