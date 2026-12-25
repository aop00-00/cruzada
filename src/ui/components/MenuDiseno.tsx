import { useState } from 'react';
import { exportar } from '../entregar';
import { porQueNoGuarda, useServicios } from '../servicios';
import { useUI } from '../../store/ui';
import { Accion, Hoja } from './Hoja';
import { Icono } from './Icono';

export type PasoMenu = 'menu' | 'nombre' | 'eliminar';

interface Props {
  diseno: { id: string; nombre: string };
  inicio?: PasoMenu;
  /** En el editor, al duplicar se sigue con la copia. En la lista además se puede eliminar. */
  enEditor?: boolean;
  onCerrar(): void;
}

const NOMBRE_MAXIMO = 60;

/** Lo que se puede hacer con un diseño: cambiarle el nombre, duplicarlo, exportarlo o eliminarlo. */
export function MenuDiseno({ diseno: { id, nombre }, inicio = 'menu', enEditor = false, onCerrar }: Props) {
  const { biblioteca } = useServicios();
  const { avisar } = useUI.getState();
  const [paso, setPaso] = useState(inicio);
  const hacer = (accion: () => Promise<unknown>) => () => {
    onCerrar();
    accion().catch((e: unknown) => avisar(porQueNoGuarda(e), 'mal'));
  };

  if (paso === 'nombre') {
    return (
      <Hoja titulo="Nombre del diseño" onCerrar={onCerrar}>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const nuevo = String(new FormData(e.currentTarget).get('nombre'));
            hacer(() => biblioteca.renombrar(id, nuevo))();
          }}
        >
          <input
            name="nombre" defaultValue={nombre} maxLength={NOMBRE_MAXIMO} required autoFocus autoComplete="off" enterKeyHint="done" aria-label="Nombre del diseño"
            onFocus={(e) => e.currentTarget.select()}
            className="h-13 w-full rounded-xl border border-borde bg-panel-2 px-4 text-base"
          />
          <button className="mt-3 h-13 w-full rounded-xl bg-white font-semibold text-neutral-900">Guardar nombre</button>
        </form>
      </Hoja>
    );
  }

  if (paso === 'eliminar') {
    return (
      <Hoja titulo={`¿Eliminar «${nombre}»?`} onCerrar={onCerrar}>
        <p role="alert" className="mb-4 text-center text-sm text-texto-2">Se borra de este equipo y no se puede recuperar.</p>
        <button onClick={hacer(() => biblioteca.eliminar(id).then(() => avisar(`Se eliminó «${nombre}».`)))} className="h-13 w-full rounded-xl bg-red-600 font-semibold text-white">Eliminar</button>
        {/* El renglón que se tocó ya no está: con teclado o lector de pantalla se sigue desde aquí. */}
        <button autoFocus onClick={onCerrar} className="mt-2 h-13 w-full rounded-xl bg-panel-2 font-semibold">Cancelar</button>
      </Hoja>
    );
  }

  return (
    <Hoja titulo={nombre} onCerrar={onCerrar}>
      <Accion onClick={() => setPaso('nombre')}><Icono nombre="lapiz" />Cambiar nombre</Accion>
      <Accion
        onClick={hacer(async () => {
          const copia = await biblioteca.duplicar(id);
          if (!copia) return;
          if (enEditor) await biblioteca.abrir(copia.id);
          avisar(enEditor ? `Ahora editas «${copia.nombre}».` : `Se creó «${copia.nombre}».`);
        })}
      >
        <Icono nombre="copiar" />Duplicar
      </Accion>
      <Accion onClick={hacer(() => exportar(biblioteca, id))}><Icono nombre="subir" />Exportar respaldo</Accion>
      {!enEditor && <Accion peligro onClick={() => setPaso('eliminar')}><Icono nombre="basura" />Eliminar</Accion>}
    </Hoja>
  );
}
