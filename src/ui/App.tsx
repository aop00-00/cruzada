import { useEffect, useState } from 'react';
import { cargarMolde } from '../engine';
import { ColoresSchema, MaterialesSchema, type Catalogo } from '../model/catalogo';
import { cargarJson } from '../model/cargar';
import { crearDiseno } from '../model/diseno';
import type { Molde } from '../model/molde';
import { registrarPWA } from '../pwa/registro';
import { useDiseno } from '../store/diseno';
import { Logotipo } from './components/Logotipo';
import { AvisoActualizacion } from './components/AvisoActualizacion';
import { Editor } from './screens/Editor';

const BASE = import.meta.env.BASE_URL;
const MOLDE_INICIAL = 'agujeta';

type Carga = { estado: 'cargando' } | { estado: 'error'; mensaje: string } | { estado: 'listo'; molde: Molde; catalogo: Catalogo; urlMolde: string };

export function App() {
  const [carga, setCarga] = useState<Carga>({ estado: 'cargando' });
  const cargarDiseno = useDiseno((s) => s.cargar);

  useEffect(() => {
    registrarPWA();
    const urlMolde = `${BASE}moldes/${MOLDE_INICIAL}`;
    Promise.all([
      cargarMolde(urlMolde),
      cargarJson(`${BASE}catalogo/colores.json`, ColoresSchema),
      cargarJson(`${BASE}catalogo/materiales.json`, MaterialesSchema),
    ]).then(
      ([molde, colores, materiales]) => {
        const catalogo = { colores, materiales };
        cargarDiseno(crearDiseno(molde, catalogo));
        setCarga({ estado: 'listo', molde, catalogo, urlMolde });
      },
      (e: unknown) => setCarga({ estado: 'error', mensaje: e instanceof Error ? e.message : String(e) }),
    );
  }, [cargarDiseno]);

  return (
    <>
      <AvisoActualizacion />
      {carga.estado === 'listo' ? (
        <Editor molde={carga.molde} urlMolde={carga.urlMolde} catalogo={carga.catalogo} />
      ) : carga.estado === 'error' ? (
        <div className="grid h-full place-items-center p-8 text-center">
          <div>
            <div className="mb-8 flex justify-center"><Logotipo ancho={160} /></div>
            <p className="titulo mb-2 text-xl">No se pudo abrir el configurador</p>
            <p className="text-sm text-neutral-400">{carga.mensaje}</p>
          </div>
        </div>
      ) : (
        <div className="grid h-full place-items-center"><Logotipo ancho={200} /></div>
      )}
    </>
  );
}
