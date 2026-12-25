import { useEffect, useLayoutEffect, useState, type ReactNode } from 'react';
import { cargarProductos } from '../engine';
import { cargarCatalogo } from '../model/cargar';
import { registrarPWA } from '../pwa/registro';
import { guardarProductos } from '../pwa/sinConexion';
import { useDiseno } from '../store/diseno';
import { useUI } from '../store/ui';
import { Logotipo } from './components/Logotipo';
import { NoSePudo, Respaldo } from './components/NoSePudo';
import { deFrente } from './guante';
import { iniciarNavegacion } from './navegacion';
import { Escena } from './screens/Escena';
import { ContextoServicios, crearServicios, type Servicios } from './servicios';

const BASE = import.meta.env.BASE_URL;

type Carga = { estado: 'cargando' } | { estado: 'error'; error: unknown } | { estado: 'listo'; servicios: Servicios };

export function App() {
  const [carga, setCarga] = useState<Carga>({ estado: 'cargando' });

  useEffect(() => {
    registrarPWA((actualizar) => useUI.setState({ actualizar }));
    const alTerminar: (() => void)[] = [];
    let vivo = true;
    (async () => {
      const urlCatalogo = `${BASE}catalogo`;
      const [productos, catalogo] = await Promise.all([cargarProductos(BASE), cargarCatalogo(urlCatalogo)]);
      if (!vivo) return;
      const servicios = crearServicios({ productos, catalogo, urlCatalogo }), { biblioteca } = servicios;
      alTerminar.push(biblioteca.liberar);
      const inicio = await biblioteca.iniciar();
      if (!vivo) return;
      deFrente(servicios.de(useDiseno.getState().diseno!.moldeId));
      alTerminar.push(iniciarNavegacion(inicio));
      // Al salir de la app no hay segundo de espera que valga: se guarda ya.
      const alCambiar = () => void (document.visibilityState === 'hidden' ? biblioteca.vaciar() : biblioteca.refrescar()).catch(() => undefined);
      const alCerrar = () => void biblioteca.vaciar();
      document.addEventListener('visibilitychange', alCambiar);
      addEventListener('pagehide', alCerrar);
      alTerminar.push(() => {
        document.removeEventListener('visibilitychange', alCambiar);
        removeEventListener('pagehide', alCerrar);
      });
      setCarga({ estado: 'listo', servicios });
      // Los demás productos se bajan cuando el que se está viendo ya cargó, y un rato después.
      const dejar = servicios.visor.subscribe(({ actual }) => {
        if (actual === undefined) return;
        dejar();
        setTimeout(() => void guardarProductos(productos, () => vivo).catch(() => undefined), 6000);
      });
      alTerminar.push(dejar);
    })().catch((e: unknown) => vivo && setCarga({ estado: 'error', error: e }));
    return () => {
      vivo = false;
      for (const f of alTerminar) f();
    };
  }, []);

  return (
    <Respaldo>
      {carga.estado === 'listo' ? (
        <DelProducto servicios={carga.servicios}><Escena /></DelProducto>
      ) : carga.estado === 'error' ? (
        <NoSePudo marca titulo="No se pudo abrir el configurador" error={carga.error} />
      ) : (
        <div className="grid h-full place-items-center"><Logotipo ancho={200} /></div>
      )}
    </Respaldo>
  );
}

/** Las pantallas trabajan con el producto del diseño abierto: al abrir uno de otro, cambia para todas a la vez. */
function DelProducto({ servicios, children }: { servicios: Servicios; children: ReactNode }) {
  const actual = servicios.de(useDiseno((s) => s.diseno!.moldeId));
  // También cambia solo: al eliminar el diseño abierto, o para sacar las fotos de la lista. La vista elegida era del otro.
  useLayoutEffect(() => {
    const { vista, vista3d } = useUI.getState(), { modelo, molde } = actual;
    if (!(modelo ?? molde).vistas.some((v) => v.id === (modelo ? vista3d : vista))) deFrente(actual);
  }, [actual]);
  return <ContextoServicios.Provider value={actual}>{children}</ContextoServicios.Provider>;
}
