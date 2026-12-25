import { useEffect, useState } from 'react';
import { useStore } from 'zustand';
import { useGuia } from '../guia/estado';
import { usePostura } from '../postura';
import { useServicios } from '../servicios';

/**
 * La orilla de una parte, dibujada sobre el guante: así «Bases y borde de la abertura» se ve, no se adivina. Marca la que está elegida
 * mientras se le escoge color, o la que sigue cuando la guía la señala. Se calcula una vez por postura y se esconde mientras el guante se mueve.
 */
export function Contorno({ elegida }: { elegida: string | null }) {
  const visor = useStore(useServicios().visor, (v) => v.actual);
  const senalada = useGuia((s) => s.senalada), quieto = usePostura((s) => s.quieto), zona = senalada ?? elegida, clave = quieto && zona && `${zona} ${quieto}`;
  const [trazo, setTrazo] = useState<{ clave: string; d: string } | null>(null);
  useEffect(() => {
    if (!clave || !zona || !visor) return;
    // Un respiro: primero responde el toque, luego se dibuja la orilla. Si mientras tanto el guante empezó a girar, ésa ya no sería.
    const t = setTimeout(() => { if (visor.postura().clave === quieto) setTrazo({ clave, d: visor.mapa.contorno(zona) }); }, 30);
    return () => clearTimeout(t);
  }, [clave, zona, quieto, visor]);
  const listo = !!clave && trazo?.clave === clave && !!trazo.d;
  return (
    <svg className="contorno pointer-events-none absolute inset-0 h-full w-full" data-listo={listo || undefined} data-sigue={(senalada && listo) || undefined} aria-hidden>
      {trazo && <g key={trazo.clave}><path className="sombra" d={trazo.d} /><path d={trazo.d} /></g>}
    </svg>
  );
}
