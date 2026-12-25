import { useEffect, useRef, useState } from 'react';
import { useStore } from 'zustand';
import { hexDeColor } from '../../model/catalogo';
import type { Diseno } from '../../model/diseno';
import { useUI } from '../../store/ui';
import { AvisoActualizacion } from '../components/AvisoActualizacion';
import { Accion, Hoja } from '../components/Hoja';
import { Icono } from '../components/Icono';
import { MenuDiseno } from '../components/MenuDiseno';
import { elegirArchivo } from '../elegirArchivo';
import { exportar, importar } from '../entregar';
import { irAlEditor } from '../navegacion';
import { useServicios } from '../servicios';

/** iPhone con la app abierta en Safari, sin instalar. Ahí el sistema borra lo guardado si pasan siete días sin usarse. */
const EN_SAFARI = (navigator as { standalone?: boolean }).standalone === false;

/** Los diseños guardados en este equipo. */
export function MisDisenos() {
  const { biblioteca, visor, modelo, molde } = useServicios();
  const { disenos, ilegibles, guardado } = useStore(biblioteca.estado);
  const [menuDe, setMenuDe] = useState<Diseno | null>(null);
  const [opciones, setOpciones] = useState(false);
  const cargado = useStore(visor, (s) => !!s.actual);
  const titulo = useRef<HTMLHeadingElement>(null);
  useEffect(() => titulo.current?.focus({ preventScroll: true }), []); // con teclado o lector de pantalla se sigue desde aquí

  // Al salir del editor se guarda lo pendiente; después se actualizan las fotos que hagan falta.
  useEffect(() => void biblioteca.cerrar().catch(() => undefined), [biblioteca]);
  useEffect(() => { if (cargado) void biblioteca.retratos(); }, [biblioteca, disenos, cargado]);

  const abrir = async (id: string) => {
    if (await biblioteca.abrir(id)) entrar();
  };
  const entrar = () => {
    const ui = useUI.getState();
    ui.seleccionarLogo(null, molde.zonas[0]!.id); // la que se ve en la primera vista
    ui.setPestana('color');
    if (modelo) ui.setVista3d(modelo.vistas[0]!.id);
    irAlEditor();
  };

  return (
    <div className="absolute inset-0 flex flex-col bg-tinta">
      <header className="pt-seguro">
        <div className="mx-auto flex min-h-14 w-full max-w-3xl items-center pl-4">
          <h1 ref={titulo} tabIndex={-1} className="flex-1 text-xl font-bold outline-none">Mis diseños</h1>
          <button aria-label="Importar y exportar" onClick={() => setOpciones(true)} className="grid h-12 w-12 place-items-center">
            <Icono nombre="puntos" className="h-6 w-6" />
          </button>
        </div>
      </header>

      <main className="min-h-0 flex-1 overflow-y-auto">
        <div className="px-4 pb-3 empty:hidden"><AvisoActualizacion /></div>
        {guardado === 'error' && (
          <p className="mx-auto max-w-md px-6 pb-4 text-center text-sm font-medium text-amber-400">Este equipo no está dejando guardar. Exporta tus diseños para no perderlos al cerrar la app.</p>
        )}
        {disenos.length ? (
          <ul className="mx-auto grid max-w-3xl grid-cols-[repeat(auto-fill,minmax(8.25rem,1fr))] gap-3 px-4 pb-4 pt-1">
            {disenos.map((d) => <li key={d.id}><Tarjeta diseno={d} onAbrir={() => void abrir(d.id)} onMenu={() => setMenuDe(d)} /></li>)}
          </ul>
        ) : (
          <p className="grid h-full place-items-center px-10 text-center text-texto-2">Aquí se guardan solos los diseños que hagas en este equipo.</p>
        )}
        {EN_SAFARI && disenos.length > 0 && (
          <p className="mx-auto max-w-md px-6 pb-4 text-center text-xs leading-relaxed text-texto-2">
            Agrega Cruzada a tu pantalla de inicio (Compartir → Agregar a inicio) y úsala desde ahí: Safari puede borrar los diseños si pasa una semana sin abrirla. Para llevarte los que ya tienes, expórtalos e impórtalos allá.
          </p>
        )}
        {ilegibles > 0 && <p className="px-6 pb-4 text-center text-xs text-texto-2">{ilegibles === 1 ? 'Hay un diseño' : `Hay ${ilegibles} diseños`} que esta versión de la app no puede abrir. No se {ilegibles === 1 ? 'borró' : 'borraron'}: actualiza la app.</p>}
      </main>

      <footer className="pb-seguro px-4 pt-3">
        <button onClick={() => { biblioteca.nuevo(); entrar(); }} className="mx-auto mb-2 flex h-14 w-full max-w-md items-center justify-center gap-2 rounded-2xl bg-white text-base font-semibold text-neutral-900">
          <Icono nombre="mas" />Nuevo diseño
        </button>
      </footer>

      {menuDe && <MenuDiseno diseno={menuDe} onCerrar={() => setMenuDe(null)} />}
      {opciones && (
        <Hoja titulo="Respaldo de tus diseños" onCerrar={() => setOpciones(false)}>
          {/* Sin filtro de tipo: varios celulares no reconocen los .json y los dejarían apagados. */}
          <Accion onClick={() => { setOpciones(false); elegirArchivo((f) => void importar(biblioteca, f)); }}><Icono nombre="bajar" />Importar un respaldo</Accion>
          <Accion onClick={() => { setOpciones(false); void exportar(biblioteca); }}><Icono nombre="subir" />Exportar todos</Accion>
          <p className="px-3 pb-2 pt-1 text-xs leading-relaxed text-texto-2">Un respaldo es un archivo con tus diseños y sus logos. Sirve para pasarlos del celular a la computadora.</p>
        </Hoja>
      )}
    </div>
  );
}

function Tarjeta({ diseno: d, onAbrir, onMenu }: { diseno: Diseno; onAbrir(): void; onMenu(): void }) {
  const { biblioteca } = useServicios();
  const imagen = useStore(biblioteca.estado, (s) => s.miniaturas[d.id]?.imagen);
  return (
    <div className="relative">
      <button onClick={onAbrir} className="block w-full rounded-2xl text-left">
        <span className="block aspect-[1.07] overflow-hidden rounded-2xl bg-[#2b2e33]">
          {imagen ? <img src={imagen} alt="" className="h-full w-full object-cover" /> : <Colores diseno={d} />}
        </span>
        <span className="mt-2 line-clamp-2 pl-1 pr-11 text-sm font-semibold wrap-anywhere">{d.nombre}</span>
        <span className="block pl-1 pr-11 text-xs text-texto-2">{hace(d.editado)}</span>
      </button>
      {/* Colgado de la foto, para que quede en el primer renglón aunque el nombre ocupe dos. */}
      <div className="pointer-events-none absolute inset-x-0 top-0 aspect-[1.07]">
        <button aria-label={`Opciones de ${d.nombre}`} onClick={onMenu} className="pointer-events-auto absolute right-0 top-full grid h-11 w-11 place-items-center rounded-full">
          <Icono nombre="puntos" />
        </button>
      </div>
    </div>
  );
}

/** Mientras no hay foto: los colores del guante. */
function Colores({ diseno }: { diseno: Diseno }) {
  const { catalogo } = useServicios();
  const colores = [...new Set(Object.values(diseno.zonas).map((z) => hexDeColor(catalogo, z.colorId) ?? '#ffffff'))].slice(0, 6);
  return <span className="flex h-full items-center justify-center gap-1.5">{colores.map((c) => <span key={c} className="h-6 w-6 rounded-full border border-white/20" style={{ background: c }} />)}</span>;
}

const RELATIVO = new Intl.RelativeTimeFormat('es-MX', { numeric: 'auto' });

/** «hace 5 minutos», «ayer», «3 de diciembre» */
function hace(iso: string): string {
  const min = (Date.now() - Date.parse(iso)) / 60_000;
  if (!(min >= 1)) return 'ahora';
  if (min < 60) return RELATIVO.format(-Math.floor(min), 'minute');
  if (min < 60 * 24) return RELATIVO.format(-Math.floor(min / 60), 'hour');
  if (min < 60 * 24 * 7) return RELATIVO.format(-Math.floor(min / 60 / 24), 'day');
  return new Date(iso).toLocaleDateString('es-MX', { day: 'numeric', month: 'long' });
}
