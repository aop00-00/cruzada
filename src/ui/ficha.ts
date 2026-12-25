import { useEffect, useRef, useState } from 'react';
import type { Arte } from '../arte';
import type { Ficha, Foto, VistaDeFicha } from '../engine/exportFicha';
import type { Plano, Retrato, Toma, Visor3D } from '../engine3d';
import { datosDeFicha, type LogoDeFicha } from '../model/ficha';
import { claveDeArte, nombreDeElemento, type Diseno } from '../model/diseno';
import { resolverEstilos, resolverEstilos3D, resolverLogos3D } from '../model/estilos';
import { loQueSeManda } from '../model/ruta';
import logotipo from '../marca/cruzada-boxing.svg?raw';
import { enLimpio } from '../storage/respaldo';
import type { Servicios } from './servicios';

/** Alto de cada vista. Es también el que tiene cuando se manda sola. */
const ALTO_VISTA = 2048;
/** Lado de la foto de cerca de cada logo. */
const LADO_LOGO = 420;
/** Para saber qué se ve desde un lado no hace falta una foto grande. */
const PRUEBA = 480;
const espera = (ms: number) => new Promise<void>((ok) => setTimeout(ok, ms));

/** Lo que se fotografía una vez. Escribir una nota no obliga a repetirlo. */
export interface Fotos {
  vistas: (VistaDeFicha & { id: string })[];
  logos: Ficha['logos'];
  marca: Foto | null;
  /** Los logos que no salen como van, o no salen. */
  sinDibujo: { id: string; nombre: string }[];
  /** Hecha con el guante plano: este equipo no tiene 3D. */
  plana: boolean;
}

/** Se cerró la hoja o cambió el guante: lo que se estaba haciendo ya no sirve. */
class Cancelado extends Error {}
/** El guante 3D no terminó de cargar: hay que abrir la app otra vez, no repetir la foto. */
class SinModelo extends Error {}

/** El guante 3D, en cuanto termine de cargar. */
async function visorListo({ visor, modelo }: Servicios, sigue: () => boolean): Promise<Visor3D> {
  // El de otro producto todavía puede estar en pantalla.
  while (visor.getState().actual === undefined || (visor.getState().actual && visor.getState().actual!.modelo !== modelo)) {
    if (!sigue()) throw new Cancelado();
    await espera(120);
  }
  const { actual } = visor.getState();
  if (!actual) throw new SinModelo('El modelo 3D no terminó de cargar');
  return actual;
}

/** Fotografía el diseño con el mismo motor de la pantalla: cada lado a tamaño completo y cada logo de cerca. */
async function fotografiar(s: Servicios, d: Diseno, avanzar: (parte: number) => void, sigue: () => boolean): Promise<Fotos> {
  const { modelo, molde, catalogo, artes } = s;
  if (!modelo) return enPlano(s, d, avanzar, sigue);
  const visor = await visorListo(s, sigue), dibujos = new Map<string, Arte>(), sinDibujo: Fotos['sinDibujo'] = [];
  await Promise.all(d.elementos.map(async (e) => {
    try { dibujos.set(claveDeArte(e), await artes!.obtener(e)); } catch { sinDibujo.push({ id: e.id, nombre: nombreDeElemento(e) }); }
  }));
  const zonas = resolverEstilos3D(d, molde, catalogo), logos = resolverLogos3D(d, molde, catalogo, dibujos), todos = Object.keys(logos);
  const fijas = molde.modelo3d!.ficha?.vistas ?? modelo.vistas.filter((v) => v.guante !== 'par').map((v) => v.id), pasos = fijas.length + todos.length + 1;
  let hechos = 0;
  const tomar = async (toma: Toma): Promise<Retrato> => {
    for (let i = 0; i < 12; i++) {
      if (!sigue()) throw new Cancelado();
      const r = await visor.retratar(zonas, logos, toma);
      if (r) return r;
      await espera(500); // el equipo le quitó la tarjeta de video a la app por un momento
    }
    throw new Error('El modelo no se dejó fotografiar');
  };
  const listo = async () => { avanzar(++hechos / pasos); await espera(0); };

  const vistas: Fotos['vistas'] = [], cerca: Fotos['logos'] = new Map(), guantes = new Map<string, Exclude<(typeof modelo.vistas)[number]['guante'], 'par'>>();
  const agregar = async (v: (typeof modelo.vistas)[number]) => {
    const r = await tomar({ vista: v, alto: ALTO_VISTA, suelto: true });
    if (v.guante !== 'par') guantes.set(v.id, v.guante);
    vistas.push({ id: v.id, nombre: v.nombre, guante: v.guante === 'unico' ? '' : `guante ${v.guante}`, foto: enFoto(r.lienzo), plano: r.plano! });
  };
  try {
    for (const id of fijas) {
      const v = modelo.vistas.find((x) => x.id === id);
      if (v) await agregar(v);
      await listo();
    }
    // Un logo que no se vea desde esos lados obliga a uno más: el que enseñe más de los que faltan.
    const seVen = (p: Plano) => [...p.logos.map((l) => l.id), ...p.zonas.filter((_, i) => p.cuadros.includes(i + 2))];
    const vistos = new Set(vistas.flatMap((v) => seVen(v.plano))), faltan = [...todos, ...molde.zonas.map((z) => z.id)].filter((id) => !vistos.has(id) && (id in logos || Object.values(modelo.piezas).some((p) => p.zona === id)));
    if (faltan.length) {
      let mejor: { v: (typeof modelo.vistas)[number]; n: number } | null = null;
      for (const v of [...modelo.vistas.filter((x) => x.guante !== 'par' && !fijas.includes(x.id)), ...faltan.flatMap((id) => visor.vistaHacia(id, logos) ?? [])]) {
        const { lienzo, plano } = await tomar({ vista: v, alto: PRUEBA, suelto: true }), estos = seVen(plano!), n = faltan.filter((id) => estos.includes(id)).length;
        soltar(lienzo);
        if (n > (mejor?.n ?? 0)) mejor = { v, n };
      }
      if (mejor) await agregar(mejor.v);
    }
    for (const id of todos) {
      // De cerca, en el mismo guante donde lo señala la hoja: en el otro se ve girado al revés.
      const guante = guantes.get(vistas.find((v) => v.plano.logos.some((l) => l.id === id))?.id ?? '') ?? visor.vistaHacia(id, logos)!.guante;
      cerca.set(id, { foto: enFoto((await tomar({ logo: id, alto: LADO_LOGO, guante })).lienzo), ...visor.sobreElGuante(id, logos)!, espejo: guante === 'izquierdo' });
      await listo();
    }
    return { vistas, logos: cerca, marca: await leerMarca(), sinDibujo, plana: false };
  } catch (e) {
    soltarFotos({ vistas, logos: cerca });
    throw e;
  }
}

/** Un lado solo, con su sombra. */
async function unaVista(s: Servicios, d: Diseno, id: string, sigue: () => boolean): Promise<Foto | null> {
  const v = s.modelo?.vistas.find((x) => x.id === id);
  if (!v) return null;
  const visor = await visorListo(s, sigue), dibujos = new Map<string, Arte>();
  await Promise.allSettled(d.elementos.map(async (e) => dibujos.set(claveDeArte(e), await s.artes!.obtener(e))));
  for (let i = 0; sigue() && i < 12; i++) {
    const r = await visor.retratar(resolverEstilos3D(d, s.molde, s.catalogo), resolverLogos3D(d, s.molde, s.catalogo, dibujos), { vista: v, alto: ALTO_VISTA, aire: true });
    if (r) return enFoto(r.lienzo);
    await espera(500);
  }
  throw sigue() ? new Error('El modelo no se dejó fotografiar') : new Cancelado();
}

/** Sin 3D: los lados del guante plano. Ahí los logos van impresos en su lugar de siempre. */
async function enPlano(s: Servicios, d: Diseno, avanzar: (parte: number) => void, sigue: () => boolean): Promise<Fotos> {
  const { molde, catalogo, urlMolde } = s, { crearRenderizador, plataformaNavegador, rutaCapa } = await import('../engine'), estilos = resolverEstilos(d, molde, catalogo), vistas: Fotos['vistas'] = [];
  const enLogo = new Set(Object.values(molde.modelo3d?.logos ?? {}).flatMap((l) => l.capas.flatMap((c) => c.zona ?? [])));
  try {
    for (const [i, v] of molde.vistas.entries()) {
      if (!sigue()) throw new Cancelado();
      // La grande no se guarda en el equipo: sin internet se usa la de la pantalla.
      const r = await crearRenderizador(plataformaNavegador, molde, urlMolde, v.id, 'completa').catch(() => crearRenderizador(plataformaNavegador, molde, urlMolde, v.id, 'preview'));
      const lienzo = document.createElement('canvas');
      lienzo.width = r.ancho;
      lienzo.height = r.alto;
      lienzo.getContext('2d')!.drawImage(r.render(estilos) as HTMLCanvasElement, 0, 0);
      const ancho = 220, alto = Math.round((ancho * r.alto) / r.ancho), cuadros = new Uint8Array(ancho * alto);
      const fijo = await plataformaNavegador.cargarImagen(rutaCapa(urlMolde, v.id, 'fixed', 'preview')), impreso = conTinta(fijo, ancho, alto);
      plataformaNavegador.liberarImagen?.(fijo);
      for (let y = 0; y < alto; y++)
        for (let x = 0; x < ancho; x++) {
          const n = r.mapa.indice[Math.floor(((y + 0.5) * r.alto) / alto) * r.ancho + Math.floor(((x + 0.5) * r.ancho) / ancho)]!;
          cuadros[y * ancho + x] = n ? n + 1 : impreso[y * ancho + x]!; // los logos impresos no son de ninguna zona, pero son guante
          if (n && enLogo.has(r.mapa.zonas[n - 1]!)) impreso[y * ancho + x] = 1;
        }
      vistas.push({ id: v.id, nombre: v.nombre, guante: '', foto: enFoto(lienzo), plano: { ancho, alto, cuadros, zonas: r.mapa.zonas, impreso, logos: [], dibujos: [] } });
      r.liberar();
      avanzar((i + 1) / (molde.vistas.length + 1));
    }
  } catch (e) {
    soltarFotos({ vistas, logos: new Map() });
    throw e;
  }
  // Los logos de este guante van pintados en su lugar de siempre: los del cliente, y los que se movieron o van de otra forma, no salen.
  const m = molde.modelo3d, original = (l: LogoDeFicha) => !l.propio && l.original && d.logos[l.id]?.aplicacionId === m?.logos[l.id]?.aplicacion;
  return { vistas, logos: new Map(), marca: await leerMarca(), sinDibujo: datosDeFicha(d, molde, catalogo).logos.filter((l) => !original(l)), plana: true };
}

/** En qué cuadros de una cuadrícula tiene dibujo una imagen. */
function conTinta(imagen: CanvasImageSource, ancho: number, alto: number): Uint8Array {
  const c = document.createElement('canvas');
  c.width = ancho;
  c.height = alto;
  const x = c.getContext('2d', { willReadFrequently: true })!;
  x.drawImage(imagen, 0, 0, ancho, alto);
  const { data } = x.getImageData(0, 0, ancho, alto);
  soltar(c);
  return Uint8Array.from({ length: ancho * alto }, (_, i) => +(data[i * 4 + 3]! > 128));
}

const enFoto = (imagen: HTMLCanvasElement): Foto => ({ imagen, ancho: imagen.width, alto: imagen.height });
/** Los iPhone tienen poca memoria para lienzos, y no la regresan solos. */
const soltar = (c: Foto['imagen']) => { if (c instanceof HTMLCanvasElement) c.width = c.height = 0; };
const soltarFotos = (f: Pick<Fotos, 'vistas' | 'logos'> | null) => { f?.vistas.forEach((v) => soltar(v.foto.imagen)); f?.logos.forEach((l) => l.foto && soltar(l.foto.imagen)); };

/** Las que usa la ficha: en un lienzo no se cargan solas. Las comillas « » vienen en otro archivo, por eso se piden aparte. */
const LETRAS = [...[500, 600, 700, 800].map((g) => `${g} 40px "Hanken Grotesk Variable"`), '600 40px "Fraunces Suave"'];

/** El logotipo, en blanco y del tamaño al que se dibuja. Sin él la ficha lleva el nombre escrito: no vale la pena dejar de hacerla por eso. */
async function leerMarca(): Promise<Foto | null> {
  const [, w, h] = /viewBox="\S+ \S+ (\S+) (\S+)"/.exec(logotipo)!.map(Number) as [number, number, number], imagen = new Image();
  imagen.src = `data:image/svg+xml,${encodeURIComponent(logotipo.replace('currentColor', '#fff').replace('<svg ', `<svg width="${w}" height="${h}" `))}`;
  return imagen.decode().then(() => ({ imagen, ancho: imagen.naturalWidth, alto: imagen.naturalHeight }), () => null);
}

const aPng = async (c: HTMLCanvasElement, nombre: string): Promise<Hoja> => {
  const { width: ancho, height: alto } = c, b = await new Promise<Blob | null>((ok) => c.toBlob(ok, 'image/png'));
  soltar(c);
  if (!b) throw new Error('No se pudo guardar la imagen');
  const archivo = new File([b], `${nombre}.png`, { type: 'image/png' });
  return { archivo, url: URL.createObjectURL(archivo), ancho, alto };
};

/** Una imagen lista para mandarse. `url`: la misma, para enseñarla. */
export interface Hoja { archivo: File; url: string; ancho: number; alto: number }
/** Con qué nombre se pide la ficha completa; las demás, con el id de su vista. */
export const COMPLETA = 'ficha';
const FOTOS = 'fotos';

/**
 * Prepara las imágenes para el proveedor: la ficha completa y, cuando se pida, cada lado por separado. Todo queda hecho antes de que se
 * toque «Enviar»: el navegador sólo deja compartir en el momento del toque.
 */
export function useFicha(servicios: Servicios, diseno: Diseno, cual: string) {
  const [fotos, setFotos] = useState<Fotos | null>(null), [hojas, setHojas] = useState<Record<string, Hoja>>({}), [parte, setParte] = useState(0), [intento, setIntento] = useState(0);
  /** Qué no se pudo hacer: las fotos, o una imagen en particular. Una vista que falla no impide mandar la ficha. */
  const [fallas, setFallas] = useState<Partial<Record<string, 'otra vez' | 'sin modelo'>>>({});
  const clave = loQueSeManda({ ...diseno, notas: undefined }), actual = useRef(diseno), { nombre, notas } = diseno;
  actual.current = diseno;
  // También aquí: al cerrar la hoja ya no hay estado de dónde sacar las direcciones que hay que soltar.
  const dadas = useRef<Record<string, Hoja>>({});
  const poner = (id: string, h: Hoja) => {
    const antes = dadas.current[id];
    if (antes) setTimeout(() => URL.revokeObjectURL(antes.url), 1000); // la imagen de antes sigue a la vista hasta que llega la nueva
    dadas.current = { ...dadas.current, [id]: h };
    setHojas(dadas.current);
  };
  const fallar = (id: string, e: unknown) => {
    if (e instanceof Cancelado) return;
    console.error(e);
    setFallas((f) => ({ ...f, [id]: e instanceof SinModelo ? 'sin modelo' : 'otra vez' }));
  };
  const olvidar = (id: string) => setFallas((f) => (f[id] ? { ...f, [id]: undefined } : f));

  useEffect(() => {
    let vivo = true, mias: Fotos | null = null;
    setFallas({});
    setParte(0);
    (async () => {
      await espera(260); // que la hoja termine de subir
      mias = await fotografiar(servicios, actual.current, (p) => vivo && setParte(p), () => vivo);
      if (vivo) setFotos(mias);
      else soltarFotos(mias);
    })().catch((e: unknown) => vivo && fallar(FOTOS, e));
    return () => {
      vivo = false;
      soltarFotos(mias);
      setFotos(null);
      for (const h of Object.values(dadas.current)) URL.revokeObjectURL(h.url);
      setHojas((dadas.current = {}));
    };
  }, [servicios, clave, intento]);

  // La ficha se vuelve a armar al cambiar las notas, cuando se deja de escribir. Nunca dos a la vez: cada una pesa lo que una hoja completa.
  const primera = useRef(true), turno = useRef<Promise<unknown>>(Promise.resolve());
  useEffect(() => { primera.current = true; }, [fotos]);
  const [alDia, setAlDia] = useState('');
  const texto = `${nombre}\n${notas ?? ''}`;
  useEffect(() => {
    if (!fotos) return;
    let vivo = true;
    const armar = async () => {
      if (!vivo) return;
      primera.current = false;
      olvidar(COMPLETA);
      const [{ componerFicha }, { plataformaNavegador }] = await Promise.all([import('../engine/exportFicha'), import('../engine'), ...LETRAS.map((l) => document.fonts.load(l, 'a«»').catch(() => null))]);
      if (!vivo) return;
      const d = actual.current, { vistas, logos, marca } = fotos, hoja = componerFicha(plataformaNavegador, { datos: datosDeFicha(d, servicios.molde, servicios.catalogo), vistas, logos, marca, sinDibujo: fotos.sinDibujo.map((l) => l.id), fecha: new Date() });
      const lista = await aPng(hoja as HTMLCanvasElement, `${enLimpio(d.nombre)}-ficha`);
      if (!vivo) return URL.revokeObjectURL(lista.url);
      poner(COMPLETA, lista);
      setAlDia(texto);
    };
    const t = setTimeout(() => { turno.current = turno.current.then(armar).catch((e: unknown) => { if (vivo) fallar(COMPLETA, e); }); }, primera.current ? 0 : 500);
    return () => { vivo = false; clearTimeout(t); };
  }, [fotos, texto, servicios]);

  // Un lado suelto se prepara hasta que se pide.
  const falta = !!fotos && cual !== COMPLETA && !hojas[cual], [vuelta, setVuelta] = useState(0);
  useEffect(() => {
    if (!falta) return;
    let vivo = true;
    olvidar(cual);
    (async () => {
      const [{ componerVista }, { plataformaNavegador }] = await Promise.all([import('../engine/exportFicha'), import('../engine')]);
      const hecha = fotos.plana ? fotos.vistas.find((v) => v.id === cual)?.foto : null, foto = hecha ?? (await unaVista(servicios, actual.current, cual, () => vivo));
      if (!foto) throw new Error(`No hay vista «${cual}»`);
      const c = vivo ? componerVista(plataformaNavegador, foto) : null;
      if (!hecha) soltar(foto.imagen);
      if (!c) return;
      const lista = await aPng(c as HTMLCanvasElement, `${enLimpio(actual.current.nombre)}-${enLimpio(cual)}`);
      if (vivo) poner(cual, lista);
      else URL.revokeObjectURL(lista.url);
    })().catch((e: unknown) => vivo && fallar(cual, e));
    return () => { vivo = false; };
  }, [falta, fotos, cual, servicios, vuelta]);

  const hoja = hojas[cual] ?? null, falla = fallas[FOTOS] ?? fallas[cual] ?? null;
  return {
    /** Lo que se enseña. Mientras se vuelve a armar, la anterior. */
    hoja,
    /** Ya se puede mandar: es de este diseño, con estas notas. */
    lista: !!hoja && (cual !== COMPLETA || alDia === texto),
    /** Cuánto lleva la primera vez, de 0 a 1. */
    parte: fotos ? 0.95 : parte * 0.95,
    falla,
    reintentar: () => falla === 'sin modelo' ? location.reload() : fallas[FOTOS] || cual === COMPLETA ? setIntento((n) => n + 1) : setVuelta((n) => n + 1),
    sinDibujo: fotos?.sinDibujo ?? [], plana: !!fotos?.plana,
  };
}
