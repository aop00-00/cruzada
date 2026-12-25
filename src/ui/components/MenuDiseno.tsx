import { Copy, FileUp, Pencil, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { exportar } from '../entregar';
import { porQueNoGuarda, useServicios } from '../servicios';
import { useUI } from '../../store/ui';
import { Accion, Hoja } from './Hoja';
import { PRINCIPAL } from './Piezas';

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
  const [paso, setPaso] = useState(inicio), [lleno, setLleno] = useState(false);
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
            onFocus={(e) => e.currentTarget.select()} onInput={(e) => setLleno(e.currentTarget.value.length >= NOMBRE_MAXIMO)}
            className="h-14 w-full rounded-[18px] bg-panel-2 px-4 text-[19px] font-medium"
          />
          <p role="status" className="px-1 pt-1.5 text-sm text-texto-2 empty:hidden">{lleno && `Hasta aquí: caben ${NOMBRE_MAXIMO} letras.`}</p>
          <button className={`mt-3 ${PRINCIPAL}`}>Guardar nombre</button>
        </form>
      </Hoja>
    );
  }

  if (paso === 'eliminar') {
    return (
      <Hoja titulo={`¿Eliminar «${nombre}»?`} onCerrar={onCerrar}>
        <p role="alert" className="mb-4 text-center text-[15px] text-texto-2">Se borra de este equipo y no se puede recuperar.</p>
        <button onClick={hacer(() => biblioteca.eliminar(id).then(() => avisar(`Se eliminó «${nombre}».`)))} className="h-[58px] w-full rounded-[20px] bg-red-600 text-[18px] font-semibold text-white">Eliminar</button>
        {/* El renglón que se tocó ya no está: con teclado o lector de pantalla se sigue desde aquí. */}
        <button autoFocus onClick={onCerrar} className="mt-2 h-[58px] w-full rounded-[20px] bg-panel-2 text-[18px] font-semibold">Cancelar</button>
      </Hoja>
    );
  }

  return (
    <Hoja titulo={nombre} onCerrar={onCerrar}>
      <Accion icono={<Pencil />} onClick={() => setPaso('nombre')}>Cambiar nombre</Accion>
      <Accion
        icono={<Copy />}
        onClick={hacer(async () => {
          const copia = await biblioteca.duplicar(id);
          if (!copia) return;
          if (enEditor) await biblioteca.abrir(copia.id);
          avisar(enEditor ? `Ahora editas «${copia.nombre}».` : `Se creó «${copia.nombre}».`);
        })}
      >
        Duplicar
      </Accion>
      <Accion icono={<FileUp />} onClick={hacer(() => exportar(biblioteca, id))}>Exportar respaldo</Accion>
      {!enEditor && <Accion peligro icono={<Trash2 />} onClick={() => setPaso('eliminar')}>Eliminar</Accion>}
    </Hoja>
  );
}
