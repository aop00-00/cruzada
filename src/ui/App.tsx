import { useEffect, useState } from 'react';
import { cargarMolde } from '../engine';
import { cargarCatalogo } from '../model/cargar';
import { registrarPWA } from '../pwa/registro';
import { useUI } from '../store/ui';
import { AvisoActualizacion } from './components/AvisoActualizacion';
import { AvisoBreve } from './components/AvisoBreve';
import { Avisos } from './components/Avisos';
import { NoSePudo, Respaldo } from './components/NoSePudo';
import { iniciarNavegacion } from './navegacion';
import { Editor } from './screens/Editor';
import { MisDisenos } from './screens/MisDisenos';
import { ContextoServicios, crearServicios, type Servicios } from './servicios';

const BASE = import.meta.env.BASE_URL;
const MOLDE_INICIAL = 'agujeta';

type Carga = { estado: 'cargando' } | { estado: 'error'; error: unknown } | { estado: 'listo'; servicios: Servicios };

export function App() {
  const [carga, setCarga] = useState<Carga>({ estado: 'cargando' });
  const pantalla = useUI((s) => s.pantalla);

  useEffect(() => {
    registrarPWA((actualizar) => useUI.setState({ actualizar }));
    const alTerminar: (() => void)[] = [];
    let vivo = true;
    (async () => {
      const urlMolde = `${BASE}moldes/${MOLDE_INICIAL}`, urlCatalogo = `${BASE}catalogo`;
      const [molde, catalogo] = await Promise.all([cargarMolde(urlMolde), cargarCatalogo(urlCatalogo)]);
      if (!vivo) return;
      const servicios = crearServicios({ molde, urlMolde, catalogo, urlCatalogo }), { biblioteca } = servicios;
      alTerminar.push(biblioteca.liberar);
      const inicio = await biblioteca.iniciar();
      if (!vivo) return;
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
    })().catch((e: unknown) => vivo && setCarga({ estado: 'error', error: e }));
    return () => {
      vivo = false;
      for (const f of alTerminar) f();
    };
  }, []);

  return (
    <Respaldo>
      {carga.estado === 'listo' ? (
        <ContextoServicios.Provider value={carga.servicios}>
          {/* El editor sigue montado debajo de la lista: así regresar es inmediato y él saca las miniaturas. */}
          <div className={`h-full ${pantalla === 'editor' ? '' : 'invisible'}`}>
            <Editor />
          </div>
          {pantalla === 'disenos' && <MisDisenos />}
        </ContextoServicios.Provider>
      ) : carga.estado === 'error' ? (
        <NoSePudo titulo="No se pudo abrir el configurador" error={carga.error} />
      ) : (
        <div className="grid h-full place-items-center text-sm tracking-[0.3em] text-neutral-500">CRUZADA</div>
      )}
      <Avisos donde={pantalla === 'editor' ? 'sobre-guante top-14' : undefined}>
        {pantalla === 'editor' && <AvisoActualizacion />}
        <AvisoBreve />
      </Avisos>
    </Respaldo>
  );
}
