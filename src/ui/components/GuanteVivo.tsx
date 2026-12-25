import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import type { ElementoTexto } from '../../model/diseno';
import { resolverEstilos, resolverEstilos3D } from '../../model/estilos';
import { pararEn } from '../../store/cajon';
import { useDiseno } from '../../store/diseno';
import type { Toque } from '../gestos';
import { corregir, elegirZona, vibrar } from '../guante';
import { precargarModelo } from '../precargar';
import { HAY_WEBGL } from '../servicios';
import type { EstadoEditor } from '../useEditor';

// El motor 3D (three.js) se descarga aparte para que la app abra rápido.
const traer3D = () => import('./Guante3D');
const Guante3D = lazy(traer3D);
const Guante2D = lazy(() => import('./Guante2D'));

const Cargando = () => <p className="grid h-full place-items-center text-[15px] text-white/80">Cargando guante…</p>;

/**
 * El guante del diseño abierto: girar, acercar, tocar partes y arrastrar logos. Llena a su contenedor. `quieto`: se está revisando; tocar
 * algo lo abre para corregirlo. `soloVer`: ni eso, sólo se gira y se acerca; avisa si se tocó algo.
 */
export function GuanteVivo({ e, quieto, soloVer }: { e: EstadoEditor; quieto: boolean; soloVer: (() => void) | null }) {
  const { modelo, logos, ui, logo, diseno, molde, catalogo, servicios: { urlMolde, artes, visor } } = e;
  const { zonas } = diseno, estilos = useMemo(() => modelo && resolverEstilos3D({ zonas }, molde, catalogo), [zonas, modelo, molde, catalogo]);
  useState(() => {
    if (!modelo) return;
    precargarModelo(modelo, urlMolde);
    if (HAY_WEBGL) traer3D().catch(() => undefined); // si falla, lazy lo reintenta y muestra el error
  });
  useEffect(() => void artes?.mostrar(diseno.elementos), [artes, diseno.elementos]);

  const tocar = ({ zona, logo: tocado, x, y }: Toque) => {
    if (soloVer) return zona || tocado ? soloVer() : undefined;
    if (quieto) {
      if (ui.pantalla !== 'revisar') return;
      const que = visor.getState().actual?.mapa.quePinta(x, y);
      return que?.zona ? corregir(e, { zona: que.zona }) : que?.propio ? corregir(e, { logo: que.propio }) : undefined;
    }
    if (!zona && !tocado) return logo ? e.soltarLogo() : pararEn('cerrado'); // donde no hay guante: queda el guante solo
    if (logo || ui.pestana === 'logos') { // con los logos en la mano, lo que se toca se elige para moverlo
      if (tocado) return e.elegirLogo(tocado);
      elegirZona(zona!);
      return ui.pestana === 'logos' ? ui.setPestana('color') : undefined;
    }
    const q = visor.getState().actual?.mapa.quePinta(x, y);
    if (q?.zona) elegirZona(q.zona);
    else if (q?.propio) {
      e.elegirLogo(q.propio);
      ui.setPestanaLogo('color');
    }
  };

  return (
    <Suspense fallback={<Cargando />}>
      {modelo && estilos ? (
        <Guante3D
          modelo={modelo} urlBase={urlMolde} estilos={estilos} logos={logos} vista={ui.vista3d} pulsoVista={ui.pulsoVista}
          zonaSeleccionada={ui.zonaSeleccionada} pulso={ui.pulsoSeleccion} logoSeleccionado={!quieto && !soloVer && logo && logo.id in logos ? logo.id : null} pulsoEnfocar={ui.pulsoEnfocar}
          onTocar={tocar}
          onLevantarLogo={(id) => {
            if (quieto || soloVer) return false;
            e.elegirLogo(id);
            vibrar(15);
            return true;
          }}
          onMoverLogo={(id, pose) => {
            if (logos[id]?.pose.centro.some((v, i) => v !== pose.centro[i])) ui.marcarArrastre();
            useDiseno.getState().cambiarLogo(id, pose);
          }}
          onTraerLogo={(id, pose) => useDiseno.getState().cambiarLogo(id, pose)}
          onVista={ui.marcarVista3d}
          onVisor={(actual) => visor.setState({ actual })}
          soloVer={!!soloVer}
          etiqueta={soloVer ? 'Guante en 3D, en pantalla completa. Arrastra para girarlo y pellizca para acercarlo. Con teclado, las flechas lo giran. Para cambiar algo, reduce la pantalla.' : 'Guante en 3D. Arrastra para girarlo, pellizca para acercarlo y toca una parte para pintarla. Con Logos abierto, toca un logo para moverlo. Con teclado, las flechas mueven el logo elegido o giran el guante.'}
        />
      ) : (
        <Guante2D molde={molde} urlMolde={urlMolde} estilos={resolverEstilos(diseno, molde, catalogo)} onTocar={(zona) => soloVer ? void (zona && soloVer()) : (!quieto ? (zona ? elegirZona(zona) : pararEn('cerrado')) : zona && ui.pantalla === 'revisar' && corregir(e, { zona }))} />
      )}
    </Suspense>
  );
}

/** El texto propio que se está cambiando, si es uno que ya estaba. */
export const textoQueSeEscribe = ({ diseno, ui }: EstadoEditor) => diseno.elementos.find((x) => x.id === ui.escribiendo?.id && x.tipo === 'texto') as ElementoTexto | undefined;
