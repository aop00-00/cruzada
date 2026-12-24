import { useState } from 'react';
import { useStore } from 'zustand';
import type { Diseno } from '../../model/diseno';
import { irAMisDisenos } from '../navegacion';
import { useServicios } from '../servicios';
import { Icono } from './Icono';
import { MenuDiseno, type PasoMenu } from './MenuDiseno';

/** Barra superior: volver a la lista, nombre editable, si ya se guardó y menú. */
export function BarraEditor({ diseno }: { diseno: Diseno }) {
  const { biblioteca } = useServicios();
  const guardado = useStore(biblioteca.estado, (s) => (s.guardado !== 'guardado' ? s.guardado : s.disenos.some((d) => d.id === diseno.id) ? 'guardado' : 'nuevo'));
  const [menu, setMenu] = useState<PasoMenu | null>(null);

  return (
    <header className="pt-seguro bg-tinta">
      <div className="flex min-h-12 items-center">
        <button aria-label="Mis diseños" onClick={irAMisDisenos} className="grid h-12 w-12 shrink-0 place-items-center">
          <Icono nombre="atras" className="h-6 w-6" />
        </button>
        <h1 className="min-w-0 flex-1">
          <button onClick={() => setMenu('nombre')} aria-label={`Cambiar nombre: ${diseno.nombre}`} className="block min-h-12 max-w-full truncate text-left text-base font-semibold">
            {diseno.nombre}
          </button>
        </h1>
        <span className={`shrink-0 pl-2 text-xs ${guardado === 'error' ? 'font-semibold text-amber-400' : 'text-texto-2'}`}>{TEXTO[guardado]}</span>
        <button aria-label="Opciones del diseño" onClick={() => setMenu('menu')} className="grid h-12 w-12 shrink-0 place-items-center">
          <Icono nombre="puntos" className="h-6 w-6" />
        </button>
      </div>
      {menu && <MenuDiseno diseno={diseno} inicio={menu} enEditor onCerrar={() => setMenu(null)} />}
    </header>
  );
}

const TEXTO = { nuevo: '', guardado: 'Guardado', pendiente: 'Guardando…', error: 'Sin guardar' };
