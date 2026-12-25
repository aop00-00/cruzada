import { Ellipsis, FileDown, FileUp, Plus } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useStore } from 'zustand';
import { hexDeColor } from '../../model/catalogo';
import type { Diseno } from '../../model/diseno';
import { calcularRuta, type PasoId } from '../../model/ruta';
import { avanceDe, useAvance } from '../../store/avance';
import { useUI } from '../../store/ui';
import { AvisoActualizacion } from '../components/AvisoActualizacion';
import { BarraAbajo } from '../components/Barras';
import { pinturaChica } from '../components/Escenario';
import { Accion, Hoja } from '../components/Hoja';
import { Logotipo } from '../components/Logotipo';
import { MenuDiseno } from '../components/MenuDiseno';
import { Muestra, PRINCIPAL, Redondo } from '../components/Piezas';
import { useNuevo } from '../components/Productos';
import { elegirArchivo } from '../elegirArchivo';
import { exportar, importar } from '../entregar';
import { abrirDiseno } from '../guante';
import { useServicios } from '../servicios';
import { PORTADA } from './Bienvenida';

/** iPhone con la app abierta en Safari, sin instalar. Ahí el sistema borra lo guardado si pasan siete días sin usarse. */
const EN_SAFARI = (navigator as { standalone?: boolean }).standalone === false;
const NOTA = 'mx-auto max-w-[560px] px-3 pt-5 text-sm leading-relaxed text-white/75';

/** Los diseños guardados en este equipo. `tono`: el color de cada uno, para pintar su escenario. */
export function MisDisenos({ tono }: { tono(d: Diseno): string }) {
  const servicios = useServicios(), { biblioteca, visor } = servicios, { disenos, guardado, ilegibles, sinBajar } = useStore(biblioteca.estado), cargado = useStore(visor, (s) => !!s.actual);
  const [menuDe, setMenuDe] = useState<Diseno | null>(null), [respaldo, setRespaldo] = useState(false), titulo = useRef<HTMLHeadingElement>(null), nuevo = useNuevo();
  useEffect(() => titulo.current?.focus({ preventScroll: true }), []); // con teclado o lector de pantalla se sigue desde aquí

  // Al salir del editor se guarda lo pendiente; después se actualizan las fotos que hagan falta.
  useEffect(() => void biblioteca.cerrar().catch(() => undefined), [biblioteca]);
  useEffect(() => {
    if (!cargado) return;
    let vivo = true;
    void biblioteca.retratos().then(() => {
      // Los de otro producto necesitan su modelo: se carga aquí detrás, sin tocar el diseño abierto. Al terminar regresa el suyo.
      if (vivo) useUI.setState({ retratandoDe: biblioteca.porRetratar() });
    });
    return () => { vivo = false; };
  }, [biblioteca, disenos, cargado]);
  useEffect(() => () => useUI.setState({ retratandoDe: null }), []);

  return (
    <div className="mis-disenos absolute inset-0 z-10 flex flex-col">
      <header className="pt-seguro">
        {/* 13 px alrededor del logotipo: el área de seguridad del manual para 120 px de ancho. */}
        <div className="mx-auto flex h-[74px] max-w-[1100px] items-center gap-[13px] pl-[13px] pr-2">
          <Logotipo />
          <h1 ref={titulo} tabIndex={-1} className="titulo min-w-0 flex-1 text-right text-[22px] leading-none outline-none! max-[359px]:text-[19px]">Mis diseños</h1>
          <Redondo etiqueta="Importar y exportar" onClick={() => setRespaldo(true)}><Ellipsis size={26} strokeWidth={2.4} /></Redondo>
        </div>
      </header>
      <main className="sin-scrollbar min-h-0 flex-1 overflow-y-auto px-3 pb-[156px]">
        <div className="pb-3 empty:hidden"><AvisoActualizacion /></div>
        {guardado === 'error' && <p className="mx-auto max-w-[560px] px-3 pb-4 text-[15px] font-medium">Este equipo no está dejando guardar. Exporta tus diseños para no perderlos al cerrar la app.</p>}
        {disenos.length ? (
          <ul className="mx-auto grid max-w-[1100px] grid-cols-[repeat(auto-fill,minmax(min(100%,21rem),1fr))] gap-2.5">
            {disenos.map((d) => <li key={d.id}><Banda d={d} hex={tono(d)} onAbrir={() => void abrirDiseno(servicios, d)} onMenu={() => setMenuDe(d)} /></li>)}
          </ul>
        ) : !ilegibles && !sinBajar && (
          <div className="grid h-full place-content-center justify-items-center gap-5 text-center">
            <img src={PORTADA} alt="" className="h-[38dvh]" />
            <p className="max-w-[260px] text-balance text-[17px] leading-snug text-white/85">Tu primer diseño va a aparecer aquí.</p>
          </div>
        )}
        {EN_SAFARI && disenos.length > 0 && <p className={NOTA}>Agrega Cruzada a tu pantalla de inicio (Compartir → Agregar a inicio) y úsala desde ahí: Safari puede borrar los diseños si pasa una semana sin abrirla. Para llevarte los que ya tienes, expórtalos e impórtalos allá.</p>}
        {sinBajar > 0 && (
          <div className={NOTA}>
            <p>{sinBajar === 1 ? 'Falta un diseño' : `Faltan ${sinBajar} diseños`} en la lista: no se pudo bajar el modelo de su producto. {sinBajar === 1 ? 'Sigue guardado' : 'Siguen guardados'} en este equipo. Revisa tu conexión.</p>
            <button type="button" onClick={() => location.reload()} className="mt-3 h-12 rounded-xl bg-white px-6 text-[15px] font-semibold text-tinta">Volver a intentar</button>
          </div>
        )}
        {ilegibles > 0 && <p className={NOTA}>{ilegibles === 1 ? 'Hay un diseño' : `Hay ${ilegibles} diseños`} que esta versión de la app no puede abrir. No se {ilegibles === 1 ? 'borró' : 'borraron'}: actualiza la app.</p>}
      </main>
      <BarraAbajo renglon={<p data-cede-aqui className="w-full px-3 text-[15px] text-texto-2">{disenos.length === 0 ? 'Se guardan solos en este equipo' : disenos.length === 1 ? '1 diseño guardado en este equipo' : `${disenos.length} diseños guardados en este equipo`}</p>}>
        <button type="button" data-guia="nuevo" onClick={nuevo.empezar} className={PRINCIPAL}><Plus size={23} strokeWidth={2.4} aria-hidden />Nuevo diseño</button>
      </BarraAbajo>

      {nuevo.hoja}
      {menuDe && <MenuDiseno diseno={menuDe} onCerrar={() => setMenuDe(null)} />}
      {respaldo && (
        <Hoja titulo="Respaldo de tus diseños" onCerrar={() => setRespaldo(false)}>
          {/* Sin filtro de tipo: varios celulares no reconocen los .json y los dejarían apagados. */}
          <Accion icono={<FileDown />} onClick={() => { setRespaldo(false); elegirArchivo((f) => void importar(biblioteca, f)); }}>Importar un respaldo</Accion>
          <Accion icono={<FileUp />} onClick={() => { setRespaldo(false); void exportar(biblioteca); }}>Exportar todos</Accion>
          <p className="px-3 pb-2 pt-1 text-sm leading-relaxed text-texto-2">Un respaldo es un archivo con tus diseños y sus logos. Sirve para pasarlos del celular a la computadora.</p>
        </Hoja>
      )}
    </div>
  );
}

const QUE_FALTA: Record<PasoId, string> = { colores: 'Falta pintar', logos: 'Falta el logo', revisar: 'Falta revisar', mandar: 'Listo para mandar' };

/** Cada diseño es su propio escenario: la misma luz con la que se ve al abrirlo, y en qué paso se quedó. */
function Banda({ d, hex, onAbrir, onMenu }: { d: Diseno; hex: string; onAbrir(): void; onMenu(): void }) {
  const servicios = useServicios(), { biblioteca, catalogo } = servicios, { molde, modelo, negado, t } = servicios.de(d.moldeId), avance = useAvance((s) => avanceDe(d.id, s)), foto = useStore(biblioteca.estado, (s) => s.miniaturas[d.id]?.imagen);
  const { actual, pasos, cambio, vistasVistas, mandado, fichaVieja } = calcularRuta(d, molde, catalogo, avance, !!modelo || negado), paso = actual === 'mandar' && mandado ? 'Ya tienes la ficha' : QUE_FALTA[actual];
  const detalle = fichaVieja ? 'Ficha sin actualizar' : actual === 'colores' || (actual === 'revisar' && (cambio || vistasVistas.length)) ? pasos.find((p) => p.id === actual)!.detalle : hace(d.editado);
  return (
    <div className="banda relative overflow-hidden rounded-[24px]" style={{ background: pinturaChica(hex) }}>
      <button type="button" onClick={onAbrir} aria-label={`Abrir ${d.nombre}, ${t.nombre}. ${paso}, ${detalle}`} className="flex h-[136px] w-full text-left active:bg-white/5">
        <span className="flex w-[46%] min-w-0 flex-col pb-4 pl-4 pt-4">
          <span className="titulo line-clamp-2 text-[19px] leading-[23px] wrap-anywhere max-[374px]:text-[17px]">{d.nombre}</span>
          <span className="mt-auto block text-[15px] font-medium leading-5">{paso}</span>
          <span className="block text-sm leading-5 text-white/80">{detalle}</span>
          <span className="mt-2 flex h-1 w-[104px] gap-1" aria-hidden>
            {pasos.map((p) => <span key={p.id} className="relative flex-1 overflow-hidden rounded-full bg-white/25"><span className="absolute inset-0 origin-left rounded-full bg-white" style={{ transform: `scaleX(${p.parte})` }} /></span>)}
          </span>
        </span>
        <span className="relative flex-1">
          {foto ? <img src={foto} alt="" className="aparece absolute right-11 top-2 h-[146px] max-w-none max-[389px]:right-9 max-[389px]:top-3 max-[389px]:h-[128px]" /> : (
            // Mientras no hay foto: los colores del diseño.
            <span className="absolute inset-y-0 right-14 flex items-center gap-1.5">
              {[...new Set(Object.values(d.zonas).map((z) => hexDeColor(catalogo, z.colorId) ?? '#ffffff'))].slice(0, 5).map((c) => <Muestra key={c} hex={c} className="h-6 w-6" />)}
            </span>
          )}
        </span>
      </button>
      <Redondo etiqueta={`Opciones de ${d.nombre}`} onClick={onMenu} className="absolute! right-0.5 top-0.5"><Ellipsis size={23} strokeWidth={2.4} /></Redondo>
    </div>
  );
}

const RELATIVO = new Intl.RelativeTimeFormat('es-MX', { numeric: 'auto' });
const mayuscula = (t: string) => t[0]!.toUpperCase() + t.slice(1);

/** «Hace 5 minutos», «Ayer», «3 de diciembre» */
function hace(iso: string): string {
  const min = (Date.now() - Date.parse(iso)) / 60_000;
  if (!(min >= 1)) return 'Ahora';
  if (min < 60) return mayuscula(RELATIVO.format(-Math.floor(min), 'minute'));
  if (min < 60 * 24) return mayuscula(RELATIVO.format(-Math.floor(min / 60), 'hour'));
  if (min < 60 * 24 * 7) return mayuscula(RELATIVO.format(-Math.floor(min / 60 / 24), 'day'));
  return new Date(iso).toLocaleDateString('es-MX', { day: 'numeric', month: 'long' });
}
