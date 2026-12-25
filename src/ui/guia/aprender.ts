import { useEffect } from 'react';
import type { Diseno } from '../../model/diseno';
import { useDiseno } from '../../store/diseno';
import { useUI } from '../../store/ui';
import { aprendio, useGuia, type Leccion } from './estado';

/** Lo que tarda en irse la despedida. */
const SE_VA = 6000;
/** Tocar cuenta aunque se elija lo que ya estaba: si así gusta, no se insiste. */
const AL_TOCAR: Record<string, Leccion> = { colores: 'color', acabados: 'acabado', aplicaciones: 'aplicacion', mandar: 'mandar' };

const cambio = (a: Diseno, b: Diseno, k: 'colorId' | 'acabadoId') => Object.keys(a.zonas).some((z) => a.zonas[z]![k] !== b.zonas[z]?.[k]);
const seguir = () => { if (useGuia.getState().pausa) useGuia.setState({ pausa: false }); };

/** Se fija en lo que se hace, no en lo que se pidió: así aprende aunque se haga antes de que la guía lo diga. */
export function useAprender() {
  useEffect(() => {
    const fin = [
      useUI.subscribe((s, a) => {
        if (s.pantalla !== a.pantalla && s.pantalla === 'editor') aprendio('empezar');
        if (s.pantalla !== a.pantalla && s.pantalla === 'revisar') aprendio('revisar');
        if (s.pulsoSeleccion !== a.pulsoSeleccion) aprendio('zona'); // en el guante, en una lista o con la flecha: ya sabe elegir una parte
        if (s.pantalla !== a.pantalla || s.pulsoSeleccion !== a.pulsoSeleccion || s.logoSeleccionado !== a.logoSeleccionado || s.pestana !== a.pestana) seguir();
      }),
      useDiseno.subscribe(({ diseno: d }, { diseno: a }) => {
        if (!d || !a || d.id !== a.id || d === a) return;
        seguir();
        if (useGuia.getState().cerradas) useGuia.setState({ cerradas: 0 }); // sigue diseñando: la × fue sólo para esa señal
        if (cambio(a, d, 'colorId')) aprendio('color');
        if (cambio(a, d, 'acabadoId')) aprendio('acabado');
        if (d.elementos.length > a.elementos.length) aprendio('logo');
        for (const e of d.elementos) {
          const v = a.elementos.find((x) => x.id === e.id);
          if (v && v.aplicacionId !== e.aplicacionId) aprendio('aplicacion');
          if (v?.centro.some((n, i) => n !== e.centro[i])) aprendio('mover');
        }
      }),
    ];
    const clic = (e: Event) => {
      const de = (e.target as Element).closest<HTMLElement>('[data-guia]')?.dataset.guia, l = de && AL_TOCAR[de];
      if (l) aprendio(l);
    };
    document.addEventListener('click', clic, true);
    return () => { fin.forEach((f) => f()); document.removeEventListener('click', clic, true); };
  }, []);

  const despedida = useGuia((s) => s.despedida);
  useEffect(() => {
    if (!despedida) return;
    const t = setTimeout(() => useGuia.setState({ despedida: false }), SE_VA);
    return () => clearTimeout(t);
  }, [despedida]);
}
