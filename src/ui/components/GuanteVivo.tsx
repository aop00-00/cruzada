import { lazy, Suspense, useEffect, useMemo } from 'react';
import { crearDiseno, type ElementoTexto } from '../../model/diseno';
import { resolverEstilos, resolverEstilos3D, resolverLogos3D } from '../../model/estilos';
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

const Cargando = ({ que }: { que: string }) => <p className="grid h-full place-items-center text-[15px] text-white/80">Cargando {que}…</p>;

/**
 * El guante (o la careta, o el protector) del diseño abierto: girar, acercar, tocar partes y arrastrar logos. Llena a su contenedor. `quieto`: se está revisando; tocar
 * algo lo abre para corregirlo. `soloVer`: ni eso, sólo se gira y se acerca; avisa si se tocó algo.
 */
export function GuanteVivo({ e, quieto, soloVer }: { e: EstadoEditor; quieto: boolean; soloVer: (() => void) | null }) {
  const { modelo, logos, ui, logo, diseno, molde, catalogo, t, servicios } = e, { urlMolde, artes, visor } = servicios;
  const { zonas } = diseno, estilos = useMemo(() => modelo && resolverEstilos3D({ zonas }, molde, catalogo), [zonas, modelo, molde, catalogo]);
  useMemo(() => {
    if (!modelo) return;
    precargarModelo(modelo, urlMolde);
    if (HAY_WEBGL) traer3D().catch(() => undefined); // si falla, lazy lo reintenta y muestra el error
  }, [modelo, urlMolde]);
  useEffect(() => void artes?.mostrar(diseno.elementos), [artes, diseno.elementos]);
  useEffect(() => () => artes?.soltar(), [artes]); // al pasar a otro producto

  // En la lista, detrás puede estar el modelo de otro producto, sólo para sacar sus fotos. Al abrir un diseño vuelve a mandar el abierto.
  const deFoto = ui.pantalla === 'disenos' && ui.retratandoDe && ui.retratandoDe !== molde.id ? ui.retratandoDe : null;
  const otro = useMemo(() => {
    const s = deFoto ? servicios.de(deFoto) : null;
    if (!s?.modelo) return null;
    const d = crearDiseno(s.molde, catalogo);
    return { id: s.molde.id, nombre: s.t, modelo: s.modelo, urlBase: s.urlMolde, estilos: resolverEstilos3D(d, s.molde, catalogo), logos: resolverLogos3D(d, s.molde, catalogo, new Map()), vista: s.modelo.vistas[0]!.id };
  }, [deFoto, servicios, catalogo]);

  const tocar = ({ zona, logo: tocado, x, y }: Toque) => {
    if (soloVer) return zona || tocado ? soloVer() : undefined;
    if (quieto) {
      if (ui.pantalla !== 'revisar') return;
      const que = visor.getState().actual?.mapa.tocada(x, y);
      return que?.zona ? corregir(e, { zona: que.zona }) : que?.propio ? corregir(e, { logo: que.propio }) : undefined;
    }
    if (!zona && !tocado) return logo ? e.soltarLogo() : pararEn('cerrado'); // donde no hay guante: queda el guante solo
    if (logo || ui.pestana === 'logos') { // con los logos en la mano, lo que se toca se elige para moverlo
      if (tocado) return e.elegirLogo(tocado);
      elegirZona(zona!);
      return ui.pestana === 'logos' ? ui.setPestana('color') : undefined;
    }
    const q = visor.getState().actual?.mapa.tocada(x, y);
    if (q?.zona) elegirZona(q.zona);
    else if (q?.propio) {
      e.elegirLogo(q.propio);
      ui.setPestanaLogo('color');
    }
  };

  return (
    <Suspense fallback={<Cargando que={t.nombre} />}>
      {modelo && estilos ? (
        // Un lienzo por producto: así la memoria de video del anterior se regresa completa.
        <Guante3D
          key={otro?.id ?? molde.id} nombre={otro?.nombre ?? t}
          modelo={otro?.modelo ?? modelo} urlBase={otro?.urlBase ?? urlMolde} estilos={otro?.estilos ?? estilos} logos={otro?.logos ?? logos} vista={otro?.vista ?? ui.vista3d} pulsoVista={ui.pulsoVista}
          zonaSeleccionada={otro ? null : ui.zonaSeleccionada} pulso={ui.pulsoSeleccion} logoSeleccionado={!quieto && !soloVer && logo && logo.id in logos ? logo.id : null} pulsoEnfocar={ui.pulsoEnfocar}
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
          onTraerLogo={(id, pose) => pose ? useDiseno.getState().cambiarLogo(id, pose) : ui.avisar(`De este lado no hay lugar para el logo. Gira ${t.el} un poco.`, 'mal')}
          onVista={ui.marcarVista3d}
          onVisor={(actual) => visor.setState({ actual })}
          soloVer={!!soloVer}
          etiqueta={soloVer ? `${t.Nombre} en 3D, en pantalla completa. Arrastra para girar${t.lo} y pellizca para acercar${t.lo}. Con teclado, las flechas ${t.lo} giran. Para cambiar algo, reduce la pantalla.` : `${t.Nombre} en 3D. Arrastra para girar${t.lo}, pellizca para acercar${t.lo} y toca una parte para pintarla. Con Logos abierto, toca un logo para moverlo. Con teclado, las flechas mueven el logo elegido o giran ${t.el}.`}
        />
      ) : (
        <Guante2D nombre={t} molde={molde} urlMolde={urlMolde} estilos={resolverEstilos(diseno, molde, catalogo)} onTocar={(zona) => soloVer ? void (zona && soloVer()) : (!quieto ? (zona ? elegirZona(zona) : pararEn('cerrado')) : zona && ui.pantalla === 'revisar' && corregir(e, { zona }))} />
      )}
    </Suspense>
  );
}

/** El texto propio que se está cambiando, si es uno que ya estaba. */
export const textoQueSeEscribe = ({ diseno, ui }: EstadoEditor) => diseno.elementos.find((x) => x.id === ui.escribiendo?.id && x.tipo === 'texto') as ElementoTexto | undefined;
