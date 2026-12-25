import { TriangleAlert } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { hexDeColor, nombreDeColor } from '../../model/catalogo';
import { useFotos } from '../guante';
import { useServicios } from '../servicios';
import { useGuardado, type EstadoEditor } from '../useEditor';
import { useDialogo } from './Hoja';
import { PRINCIPAL } from './Piezas';

const GUARDADO = { nuevo: '', guardado: ' Tu diseño ya está guardado en este equipo.', pendiente: ' Tu diseño se está guardando.', error: '' };

/** Cómo será la ficha para el proveedor. Todavía no se manda nada, y se dice. */
export function HojaMandar({ e: { ruta, modelo, diseno, vistas }, onCerrar }: { e: EstadoEditor; onCerrar(): void }) {
  const titulo = useRef<HTMLHeadingElement>(null), dialogo = useDialogo(onCerrar), { de, fotos } = useFotos(), mias = de.startsWith(`${diseno.id} `);
  const par = modelo?.vistas.find((v) => v.guante === 'par'), otras = modelo?.vistas.filter((v) => v !== par) ?? [], { catalogo } = useServicios(), guardado = useGuardado(diseno.id);
  // Los de las partes y los de los logos del cliente. Una imagen con sus propios colores no es de ninguno del catálogo, y el grabado no lleva color.
  const grabado = (id: string) => modelo?.aplicaciones.find((a) => a.id === id)?.tecnica === 'grabado';
  const deLogos = diseno.elementos.flatMap((e) => (e.colorId && !grabado(e.aplicacionId) ? [[hexDeColor(catalogo, e.colorId) ?? '#ffffff', nombreDeColor(catalogo, e.colorId)] as const] : [])), colores = [...new Map([...ruta.zonas.map((z) => [z.hex, z.color] as const), ...deLogos]).entries()];
  const n = ruta.faltan.length, lados = vistas.length - ruta.vistasVistas.length;
  const pendiente = [n && (n === 1 ? '1 parte sigue como venía' : `${n} partes siguen como venían`), ruta.faltaLogo && 'no lleva logo de tu cliente', lados && `te ${lados === 1 ? 'falta ver 1 lado' : `faltan ver ${lados} lados`}`].filter((x) => typeof x === 'string');
  // Se empieza a leer desde arriba, no desde el primer botón.
  useEffect(() => {
    titulo.current?.focus({ preventScroll: true });
    const d = titulo.current?.closest('dialog');
    if (d) d.scrollTop = 0;
  }, []);
  return (
    <dialog {...dialogo} aria-label="Ficha para el proveedor" className="hoja m-0 mx-auto mt-auto w-full max-w-md overflow-y-auto rounded-t-[26px] bg-panel p-0 text-inherit" onClick={(x) => x.target === x.currentTarget && x.currentTarget.close()}>
      <div className="px-4 pt-5">
        <h2 ref={titulo} tabIndex={-1} className="text-[22px] font-semibold leading-tight outline-none!">La ficha llega en la siguiente entrega</h2>
        <p className="mt-1 text-[15px] leading-snug text-texto-2">Así se va a ver lo que le mandes al proveedor.{GUARDADO[guardado]}</p>
        {guardado === 'error' && <p role="alert" className="mt-2 text-[15px] font-medium leading-snug text-[#ffd0c7]">Este equipo no está dejando guardar. Desde el nombre del diseño, exporta un respaldo para no perderlo.</p>}
        {pendiente.length > 0 && <p className="mt-3 flex gap-2.5 text-[15px] leading-snug"><TriangleAlert size={20} strokeWidth={2} className="shrink-0" aria-hidden /><span>Antes de mandarlo: {new Intl.ListFormat('es-MX').format(pendiente)}.</span></p>}
        <div className="mt-4 rounded-[14px] bg-[#f3f3f1] p-4 text-tinta" aria-label="Vista previa de la ficha">
          <div className="flex items-baseline justify-between gap-3"><p className="truncate text-[17px] font-semibold">{diseno.nombre}</p><p className="shrink-0 text-[13px] text-[#55585e]">{new Date().toLocaleDateString('es-MX', { day: 'numeric', month: 'short', year: 'numeric' })}</p></div>
          {modelo && (
            <div className="mt-3 grid grid-cols-[1.9fr_1fr_1fr] gap-2">
              {par && <Foto src={mias ? fotos[par.id] : undefined} className="row-span-2 h-[164px] [@media(max-height:700px)]:h-[124px]" />}
              {otras.map((v) => <Foto key={v.id} src={mias ? fotos[v.id] : undefined} className="h-[78px] [@media(max-height:700px)]:h-[58px]" />)}
            </div>
          )}
          <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5">{colores.map(([hex, nombre]) => <li key={hex} className="flex items-center gap-1.5 text-[13px]"><span className="h-3.5 w-3.5 rounded-full shadow-[inset_0_0_0_1px_rgb(0_0_0/0.25)]" style={{ background: hex }} />{nombre}</li>)}</ul>
          <p className="mt-2.5 border-t border-black/10 pt-2.5 text-[13px] leading-5 text-[#3d4046]">{ruta.zonas.length} partes con su color y acabado{modelo ? `, ${ruta.logos.length} logos con su medida${ruta.propios ? ` (${ruta.propios} de tu cliente)` : ''}` : ''} y un espacio para tus notas.</p>
        </div>
        {/* La salida siempre se ve, aunque la hoja no quepa completa. */}
        <div className="pb-seguro sticky bottom-0 -mx-4 bg-panel px-4 pt-4">
          <button type="button" disabled className="h-[54px] w-full rounded-[20px] bg-panel-2 text-[17px] font-semibold text-white/60">Compartir por WhatsApp</button>
          <button type="button" onClick={(x) => x.currentTarget.closest('dialog')!.close()} className={`mt-2 ${PRINCIPAL}`}>Seguir viendo mi guante</button>
        </div>
      </div>
    </dialog>
  );
}

const Foto = ({ src, className }: { src: string | undefined; className: string }) => <span className={`relative block min-w-0 ${className}`}>{src && <img src={src} alt="" className="absolute inset-0 h-full w-full object-contain" />}</span>;
