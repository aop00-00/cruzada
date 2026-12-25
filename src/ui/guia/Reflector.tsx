import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useCajon } from '../../store/cajon';
import { useUI } from '../../store/ui';
import { Tarjeta, Tour } from '../components/21st/product-tour';
import { seVe } from '../seVe';
import { cerrarSenal } from './estado';
import type { SenalPuesta } from './Guia';

const caja = (sel: string) => [...document.querySelectorAll(sel)].find((e) => seVe(e))?.getBoundingClientRect() ?? null;
/** Lo que se aparta del renglón de la barra, esté apartado o no. */
const hueco = () => [...document.querySelectorAll('[data-linea="barra"] [data-cede-aqui]')].map((e) => e.getBoundingClientRect()).find((r) => r.width > 0) ?? null;
const entre = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));
type P = { x: number; y: number };
/**
 * Cuánto se apaga lo demás la primera vez que se enseña algo. El guante nunca se oscurece mientras se le elige color, acabado o aplicación:
 * hay que verlo. Con estos valores el texto que queda en la sombra sigue leyéndose bien (4.5 a 1 o más).
 */
const SOMBRA: Partial<Record<SenalPuesta['id'], number>> = { zona: 0.22, girar: 0.22, mover: 0.22, logo: 0.26, color: 0.26, acabado: 0.26, aplicacion: 0.26, empezar: 0.22 };
/** Lugar en el renglón de la barra, en px: con menos de `ANGOSTO` la frase va sin decir de qué habla, y con menos de `MUY_ANGOSTO` queda sólo el aro. */
const ANGOSTO = 200, MUY_ANGOSTO = 150;
/** Lo más que mide de alto la frase: dos renglones y de qué habla. */
const ALTO = 70;
/** Éstas sólo llevan el aro: lo señalado ya dice qué hace, y no hay dónde poner la frase sin tapar algo. */
const SOLO_ARO = (s: SenalPuesta) => s.id === 'listo' || (s.id === 'sigue' && !s.enGuante);

/**
 * La señal de la guía, como un reflector: lo señalado queda en la luz y la frase nunca cae sobre un título o un botón. Tiene cuatro lugares:
 * arriba del cajón, en el renglón que está sobre el dock (que se aparta), en el renglón de las vistas o junto a la parte del guante. Con los
 * controles en su columna, lo del panel lleva la frase a un lado, sobre el escenario; lo demás, en su mismo renglón de siempre.
 */
export function Reflector({ s }: { s: SenalPuesta }) {
  const tarjeta = useRef<HTMLDivElement>(null), [t, setT] = useState({ w: 240, h: 44 }), medida = useRef({ s, veces: 0 });
  useLayoutEffect(() => {
    const r = tarjeta.current;
    if (medida.current.s !== s) medida.current = { s, veces: 0 };
    // Con tope: donde cae la frase depende de lo que mide, y lo que mide, de dónde cae.
    if (r && (r.offsetWidth !== t.w || r.offsetHeight !== t.h) && medida.current.veces++ < 5) setT({ w: r.offsetWidth, h: r.offsetHeight });
  });

  const { caja: c, discreta = false, enGuante } = s, alLado = useCajon((x) => x.alLado), revisa = useUI((x) => x.pantalla === 'revisar'), W = innerWidth, H = innerHeight, cx = c.x + c.w / 2, cy = c.y + c.h / 2;
  const barra = caja('[data-barra]'), cajon = caja('[data-cajon]'), lienzo = caja('[data-guante]'), pasos = caja('[data-pasos]'), ampliar = caja('[data-ampliar]');
  const deColumna = alLado && !enGuante && !!cajon && cx > cajon.left, enLaLista = revisa && (s.id === 'vistas' || s.id === 'faltan'), enBarra = !enGuante && !pasos && !!barra && cy > barra.top && cy < barra.bottom && cx > barra.left, enColumna = deColumna && !enLaLista && !enBarra, enLinea = enLaLista || (s.id === 'faltan' && !enBarra);

  // Donde cae la frase hay un renglón que dice algo menos urgente: mientras ella ocupa su lugar, se aparta.
  const soloAro = SOLO_ARO(s) || (enBarra && (hueco()?.width ?? W) < MUY_ANGOSTO);
  const cede = enColumna || (s.fuera && !enGuante) ? null : enLinea ? 'linea' : enBarra && !soloAro ? 'barra' : null;
  useEffect(() => {
    if (!cede) return;
    document.documentElement.dataset.cede = cede;
    return () => { delete document.documentElement.dataset.cede; };
  }, [cede]);

  // En el renglón de la barra, sin salirse de lo que se apartó: a la derecha pueden estar «Listo», quitar o la parte que sigue.
  const lugar = cede === 'barra' ? hueco() : null, orilla = alLado && !deColumna && lienzo ? lienzo.right : W;
  const izq = (x: number) => (lugar ? entre(x - t.w / 2, lugar.left, Math.max(lugar.left, lugar.right - t.w)) : entre(x - t.w / 2, (deColumna ? cajon.left : 0) + 10, orilla - t.w - 10));
  /** Que no tape el botón de ver en grande: a su altura, la frase sólo llega hasta él. Si lo señalado queda debajo del botón, sube. */
  const libre = (left: number, top: number, x: number) => {
    const b = ampliar;
    if (!b || top + t.h < b.top - 8 || top > b.bottom + 8) return { left, top };
    const ancho = b.left - 18; // el mismo límite quepa o no: si dependiera de lo que mide ahora, brincaría entre dos tamaños
    if (ancho >= 220 && x < b.left - 24) return { left: entre(left, 10, Math.max(10, b.left - 8 - t.w)), top, ancho };
    return left + t.w < b.left - 8 || left > b.right + 8 ? { left, top } : { left, top: b.top - 8 - t.h };
  };
  const frase = (izquierda: number, arriba: number, x = izquierda + t.w / 2) => {
    const { left, top, ancho } = libre(izquierda, entre(arriba, 8, H - t.h - 8), x);
    return <Tarjeta ref={tarjeta} ancho={lugar ? Math.floor(lugar.width) : ancho} left={Math.round(left)} top={Math.round(top)} discreta={discreta || !!cede} de={lugar && lugar.width < ANGOSTO ? undefined : s.de} onSkip={s.fija ? undefined : () => cerrarSenal(s.id)}>{s.dice}</Tarjeta>;
  };
  // En la portada manda el guante: ahí no se apaga nada. Con los colores a la vista, tampoco: en la sombra serían otros.
  const sombra = discreta || (s.id === 'empezar' && s.fija) || (s.id !== 'color' && caja('[data-paleta]')) ? 0 : (SOMBRA[s.id] ?? 0);

  /* ---------- Sobre el guante ---------- */
  if (enGuante) {
    const l = lienzo ?? { left: 0, top: 0, width: W, height: H, bottom: H, right: W };
    if (s.gesto === 'girar') {
      // Hacia dónde pasar el dedo: a los dos lados, o sólo al que enseña la parte que sigue.
      const rumbo = s.fuera === 'derecha' ? 1 : s.fuera === 'izquierda' ? -1 : 0, x = l.left + l.width / 2, y = l.top + l.height * 0.62;
      return (
        <Tour luz={[[l.top, l.bottom]]} sombra={sombra} aro={null}>
          <Giro x={x} y={y} rumbo={rumbo} />
          {frase(izq(x), y + 40)}
        </Tour>
      );
    }
    // La frase va abajo de lo que se señala si ahí cabe o hay más lugar. Se decide con lo más que puede medir, no con lo que mide: si no, brincaría de un lado al otro.
    const arrastra = s.gesto === 'arrastrar', aire = arrastra ? 62 : 20, largo = discreta ? 28 : 40, abajo = l.bottom - cy > Math.min(aire + largo + ALTO + 12, l.height / 2);
    const punta = { x: cx, y: cy + (abajo ? aire : -aire) }, cola = { x: entre(cx, 34, orilla - 34), y: punta.y + (abajo ? largo : -largo) }, r = arrastra ? 190 : 170;
    return (
      <Tour luz={{ x: cx, y: cy, rx: r, ry: r }} sombra={sombra} aro={null}>
        <span className="toque" style={{ transform: `translate(${cx}px, ${cy}px)` }}><i data-gesto={s.gesto} /></span>
        <Flecha de={cola} a={punta} />
        {frase(izq(cola.x), abajo ? cola.y - 1 : cola.y - t.h + 1, cola.x)}
      </Tour>
    );
  }

  /* ---------- Sobre un control ---------- */
  // Quedó fuera al deslizar la lista: si es la parte que sigue, la flecha dice hacia dónde; si no, se espera a que regrese.
  if (s.fuera) {
    if (s.id !== 'sigue' || !cajon || enColumna) return null;
    const baja = s.fuera === 'abajo', y = baja ? c.y - 8 : c.y + 8, x = W / 2, dy = baja ? -24 : 24;
    return <Tour luz={[]} sombra={0} aro={null}><Flecha de={{ x, y: y + dy }} a={{ x, y }} />{frase(izq(x), baja ? y + dy - t.h + 1 : y + dy - 1)}</Tour>;
  }
  const marco = { ...c, radio: c.h > 60 ? 18 : Math.min(28, c.h / 2) };
  if (enColumna && !soloAro) {
    // Nunca sobre la barra de arriba: si lo señalado queda a esa altura, la flecha sube desde abajo de ella.
    const y = Math.max(cy, (lienzo?.top ?? 0) + t.h / 2), a = { x: Math.max(c.x, cajon!.left) - 8, y: Math.min(y, c.y + c.h - 8) }, de = { x: cajon!.left - 34, y };
    return <Tour luz={[]} sombra={0} aro={marco}><Flecha de={de} a={a} />{frase(Math.max(10, de.x - t.w + 1), y - t.h / 2)}</Tour>;
  }
  // El guante y lo señalado quedan iluminados; baja lo demás.
  const luces: [number, number][] = [[c.y - 10, c.y + c.h + 10]];
  if (lienzo && barra && s.id !== 'empezar') luces.push([lienzo.top, lienzo.bottom]);
  if (soloAro) return <Tour luz={luces} sombra={0} aro={marco}><span className="sr-only" role="status">{s.de ? `${s.de}: ` : ''}{s.dice}</span></Tour>;
  // En la lista de los pasos el renglón ya dice a dónde va: basta con la flecha, que entra por la orilla libre.
  if (pasos) return <Tour luz={luces} sombra={0} aro={{ ...c, radio: 16 }}><Flecha de={{ x: c.x - 58, y: cy }} a={{ x: c.x - 10, y: cy }} /><span className="sr-only" role="status">{s.dice}</span></Tour>;

  let de: P, a: P, arriba: number;
  if (s.id === 'vistas') { // debajo de la foto, para no tapar el guante
    a = { x: cx, y: c.y + c.h + 5 }; de = { x: cx, y: a.y + 13 }; arriba = de.y - 1;
  } else if (enLinea) { // un botón de la lista: la frase cae en el renglón de arriba
    a = { x: cx, y: c.y - 5 }; de = { x: cx, y: a.y - 13 }; arriba = de.y - t.h + 1;
  } else if (enBarra) { // un botón del dock: la frase toma el lugar del renglón, también en la columna, donde el dock está arriba
    a = { x: cx, y: c.y - 5 }; de = { x: cx, y: a.y - 14 }; arriba = de.y - t.h + 1;
  } else if (cy < H * 0.3) { // lo de arriba
    a = { x: cx, y: c.y + c.h + 9 }; de = { x: cx, y: a.y + 28 }; arriba = de.y - 1;
  } else { // algo del cajón: la frase va arriba de él, sobre el escenario
    const techo = cajon && cy > cajon.top ? Math.min(cajon.top - 6, c.y - 40) : c.y - 48;
    a = { x: cx, y: c.y - 8 }; de = { x: cx, y: techo }; arriba = techo - t.h + 1;
  }
  return (
    <Tour luz={luces} sombra={sombra} aro={marco}>
      <Flecha de={de} a={a} />
      {frase(izq(cx), arriba, cx)}
    </Tour>
  );
}

/** Flecha de un punto a otro, que empuja hacia lo que señala. */
function Flecha({ de, a }: { de: P; a: P }) {
  const largo = Math.hypot(a.x - de.x, a.y - de.y), grados = (Math.atan2(a.y - de.y, a.x - de.x) * 180) / Math.PI, d = `M${-largo} 0H-3M-13 -10L-2 0L-13 10`;
  return (
    <span className="flecha" style={{ transform: `translate(${a.x}px, ${a.y}px) rotate(${grados}deg)` }}>
      <svg viewBox={`${-largo} -16 ${largo} 32`} width={largo} height="32" style={{ left: -largo }} aria-hidden><path className="orilla" d={d} /><path d={d} /></svg>
    </span>
  );
}

/** Un dedo que se desliza sobre el guante. `rumbo` 0: a los dos lados. */
function Giro({ x, y, rumbo }: { x: number; y: number; rumbo: -1 | 0 | 1 }) {
  const arco = 'M-92 -10C-52 20 52 20 92 -10', der = 'M80 -15L94 -11L89 4', izq = 'M-80 -15L-94 -11L-89 4', d = `${arco}${rumbo >= 0 ? der : ''}${rumbo <= 0 ? izq : ''}`;
  return (
    <span className="giro" data-rumbo={rumbo} style={{ transform: `translate(${x}px, ${y}px)` }}>
      <svg viewBox="-104 -28 208 56" width="208" height="56" aria-hidden><path className="orilla" d={d} /><path d={d} /></svg>
      <i />
    </span>
  );
}
