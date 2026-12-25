import { useEffect, useRef, useState } from 'react';
import type { Arte } from '../arte';
import type { Ficha, Foto, VistaDeFicha } from '../engine/exportFicha';
import type { Plano, Retrato, Toma, Visor3D } from '../engine3d';
import { datosDeFicha, type LogoDeFicha } from '../model/ficha';
import { claveDeArte, nombreDeElemento, type Diseno } from '../model/diseno';
import { resolverEstilos, resolverEstilos3D, resolverLogos3D } from '../model/estilos';
import { loQueSeManda } from '../model/ruta';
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
  /** Nombres de los logos que no se pudieron dibujar: la ficha saldría sin ellos. */
  sinDibujo: string[];
  /** Hecha con el guante plano. */
  plana: boolean;
}

/** Se cerró la hoja o cambió el guante: lo que se estaba haciendo ya no sirve. */
class Cancelado extends Error {}

/** El guante 3D, en cuanto termine de cargar; null si este equipo no puede. */
async function visorListo({ modelo, visor }: Servicios, sigue: () => boolean): Promise<Visor3D | null> {
  while (modelo && visor.getState().actual === undefined) {
    if (!sigue()) throw new Cancelado();
    await espera(120);
  }
  return modelo ? (visor.getState().actual ?? null) : null;
}

/** Fotografía el diseño con el mismo motor de la pantalla: cada lado a tamaño completo y cada logo de cerca. */
async function fotografiar(s: Servicios, d: Diseno, avanzar: (parte: number) => void, sigue: () => boolean): Promise<Fotos> {
  const visor = await visorListo(s, sigue), { modelo, molde, catalogo, artes } = s;
  if (!visor || !modelo) return enPlano(s, d, avanzar, sigue);
  const dibujos = new Map<string, Arte>(), sinDibujo: string[] = [];
  await Promise.all(d.elementos.map(async (e) => {
    try { dibujos.set(claveDeArte(e), await artes!.obtener(e)); } catch { sinDibujo.push(nombreDeElemento(e)); }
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
    throw new Error('El guante no se dejó fotografiar');
  };
  const listo = async () => { avanzar(++hechos / pasos); await espera(0); };

  const vistas: Fotos['vistas'] = [];
  const agregar = async (v: (typeof modelo.vistas)[number]) => {
    const r = await tomar({ vista: v, alto: ALTO_VISTA, suelto: true });
    vistas.push({ id: v.id, nombre: v.nombre, guante: `guante ${v.guante}`, foto: enFoto(r.lienzo), plano: r.plano! });
  };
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
  const cerca: Fotos['logos'] = new Map();
  for (const id of todos) {
    cerca.set(id, { foto: enFoto((await tomar({ logo: id, alto: LADO_LOGO })).lienzo), ...visor.sobreElGuante(id, logos)! });
    await listo();
  }
  return { vistas, logos: cerca, marca: await leerMarca(s), sinDibujo, plana: false };
}

/** Un lado solo, con su sombra. */
async function unaVista(s: Servicios, d: Diseno, id: string, sigue: () => boolean): Promise<Foto | null> {
  const v = s.modelo?.vistas.find((x) => x.id === id);
  if (!v) return null;
  const visor = await visorListo(s, sigue), dibujos = new Map<string, Arte>();
  await Promise.allSettled(d.elementos.map(async (e) => dibujos.set(claveDeArte(e), await s.artes!.obtener(e))));
  for (let i = 0; visor && sigue() && i < 12; i++) {
    const r = await visor.retratar(resolverEstilos3D(d, s.molde, s.catalogo), resolverLogos3D(d, s.molde, s.catalogo, dibujos), { vista: v, alto: ALTO_VISTA, aire: true });
    if (r) return enFoto(r.lienzo);
    await espera(500);
  }
  throw sigue() ? new Error('El guante no se dejó fotografiar') : new Cancelado();
}

/** Sin 3D: los lados del guante plano. Ahí los logos van impresos en su lugar de siempre. */
async function enPlano(s: Servicios, d: Diseno, avanzar: (parte: number) => void, sigue: () => boolean): Promise<Fotos> {
  const { molde, catalogo, urlMolde } = s, { crearRenderizador, plataformaNavegador } = await import('../engine'), estilos = resolverEstilos(d, molde, catalogo), vistas: Fotos['vistas'] = [];
  for (const [i, v] of molde.vistas.entries()) {
    if (!sigue()) throw new Cancelado();
    // La grande no se guarda en el equipo: sin internet se usa la de la pantalla.
    const r = await crearRenderizador(plataformaNavegador, molde, urlMolde, v.id, 'completa').catch(() => crearRenderizador(plataformaNavegador, molde, urlMolde, v.id, 'preview'));
    const lienzo = document.createElement('canvas');
    lienzo.width = r.ancho;
    lienzo.height = r.alto;
    lienzo.getContext('2d')!.drawImage(r.render(estilos) as HTMLCanvasElement, 0, 0);
    const ancho = 220, alto = Math.round((ancho * r.alto) / r.ancho), cuadros = new Uint8Array(ancho * alto);
    for (let y = 0; y < alto; y++)
      for (let x = 0; x < ancho; x++) {
        const n = r.mapa.indice[Math.floor(((y + 0.5) * r.alto) / alto) * r.ancho + Math.floor(((x + 0.5) * r.ancho) / ancho)]!;
        cuadros[y * ancho + x] = n && n + 1;
      }
    vistas.push({ id: v.id, nombre: v.nombre, guante: '', foto: enFoto(lienzo), plano: { ancho, alto, cuadros, zonas: r.mapa.zonas, logos: [], dibujos: [] } });
    r.liberar();
    avanzar((i + 1) / (molde.vistas.length + 1));
  }
  // Los logos de este guante van pintados en su lugar de siempre: los del cliente, y los que se movieron o van de otra forma, no salen.
  const m = molde.modelo3d, original = (l: LogoDeFicha) => !l.propio && l.original && d.logos[l.id]?.aplicacionId === m?.logos[l.id]?.aplicacion;
  return { vistas, logos: new Map(), marca: await leerMarca(s), sinDibujo: datosDeFicha(d, molde, catalogo).logos.filter((l) => !original(l)).map((l) => l.nombre), plana: true };
}

const enFoto = (imagen: HTMLCanvasElement): Foto => ({ imagen, ancho: imagen.width, alto: imagen.height });
/** Los iPhone tienen poca memoria para lienzos, y no la regresan solos. */
const soltar = (c: Foto['imagen']) => { if (c instanceof HTMLCanvasElement) c.width = c.height = 0; };
const soltarFotos = (f: Fotos | null) => { f?.vistas.forEach((v) => soltar(v.foto.imagen)); f?.logos.forEach((l) => l.foto && soltar(l.foto.imagen)); };

/** Sin él la ficha lleva el nombre escrito: no vale la pena dejar de hacerla por eso. */
async function leerMarca({ molde, urlMolde }: Servicios): Promise<Foto | null> {
  const archivo = molde.modelo3d?.ficha?.marca, imagen = new Image();
  if (!archivo) return null;
  imagen.src = `${urlMolde}/${archivo}`;
  return imagen.decode().then(() => ({ imagen, ancho: imagen.naturalWidth, alto: imagen.naturalHeight }), () => null);
}

const aPng = async (c: HTMLCanvasElement, nombre: string): Promise<File> => {
  const b = await new Promise<Blob | null>((ok) => c.toBlob(ok, 'image/png'));
  soltar(c);
  if (!b) throw new Error('No se pudo guardar la imagen');
  return new File([b], `${nombre}.png`, { type: 'image/png' });
};

/** Una imagen lista para mandarse. `url`: la misma, para enseñarla. */
export interface Hoja { archivo: File; url: string }
/** Con qué nombre se pide la ficha completa; las demás, con el id de su vista. */
export const COMPLETA = 'ficha';

/**
 * Prepara las imágenes para el proveedor: la ficha completa y, cuando se pida, cada lado por separado. Todo queda hecho antes de que se
 * toque «Enviar»: el navegador sólo deja compartir en el momento del toque.
 */
export function useFicha(servicios: Servicios, diseno: Diseno, cual: string) {
  const [fotos, setFotos] = useState<Fotos | null>(null), [hojas, setHojas] = useState<Record<string, Hoja>>({}), [parte, setParte] = useState(0), [falla, setFalla] = useState(false), [intento, setIntento] = useState(0);
  const clave = loQueSeManda({ ...diseno, notas: undefined }), actual = useRef(diseno), { nombre, notas } = diseno;
  actual.current = diseno;
  const poner = (id: string, h: Hoja | null) => setHojas(({ [id]: antes, ...demas }) => {
    if (antes) setTimeout(() => URL.revokeObjectURL(antes.url), 1000); // la imagen de antes sigue a la vista hasta que llega la nueva
    return h ? { ...demas, [id]: h } : demas;
  });
  const fallar = (e: unknown) => {
    if (e instanceof Cancelado) return;
    console.error(e);
    setFalla(true);
  };

  useEffect(() => {
    let vivo = true, mias: Fotos | null = null;
    setFalla(false);
    setParte(0);
    (async () => {
      await espera(260); // que la hoja termine de subir
      mias = await fotografiar(servicios, actual.current, (p) => vivo && setParte(p), () => vivo);
      if (vivo) setFotos(mias);
      else soltarFotos(mias);
    })().catch((e: unknown) => vivo && fallar(e));
    return () => {
      vivo = false;
      soltarFotos(mias);
      setFotos(null);
      setHojas((h) => { for (const x of Object.values(h)) URL.revokeObjectURL(x.url); return {}; });
    };
  }, [servicios, clave, intento]);

  // La ficha se vuelve a armar al cambiar las notas, cuando se deja de escribir.
  const primera = useRef(true);
  useEffect(() => { primera.current = true; }, [fotos]);
  const [alDia, setAlDia] = useState('');
  const texto = `${nombre}\n${notas ?? ''}`;
  useEffect(() => {
    if (!fotos) return;
    let vivo = true;
    const t = setTimeout(() => {
      (async () => {
        const [{ componerFicha }, { plataformaNavegador }] = await Promise.all([import('../engine/exportFicha'), import('../engine'), ...[500, 600, 700, 800].map((g) => document.fonts.load(`${g} 40px "Saira Variable"`).catch(() => null))]);
        if (!vivo) return;
        const d = actual.current, hoja = componerFicha(plataformaNavegador, { datos: datosDeFicha(d, servicios.molde, servicios.catalogo), vistas: fotos.vistas, logos: fotos.logos, marca: fotos.marca, fecha: new Date() });
        const archivo = await aPng(hoja as HTMLCanvasElement, `${enLimpio(d.nombre)}-ficha`);
        if (!vivo) return;
        primera.current = false;
        poner(COMPLETA, { archivo, url: URL.createObjectURL(archivo) });
        setAlDia(texto);
      })().catch(fallar);
    }, primera.current ? 0 : 500);
    return () => { vivo = false; clearTimeout(t); };
  }, [fotos, texto, servicios]);

  // Un lado suelto se prepara hasta que se pide.
  const falta = !!fotos && cual !== COMPLETA && !hojas[cual];
  useEffect(() => {
    if (!falta) return;
    let vivo = true;
    (async () => {
      const [{ componerVista }, { plataformaNavegador }] = await Promise.all([import('../engine/exportFicha'), import('../engine')]);
      const hecha = fotos.plana ? fotos.vistas.find((v) => v.id === cual)?.foto : null, foto = hecha ?? (await unaVista(servicios, actual.current, cual, () => vivo));
      if (!vivo || !foto) return;
      const c = componerVista(plataformaNavegador, foto);
      if (!hecha) soltar(foto.imagen);
      const archivo = await aPng(c as HTMLCanvasElement, `${enLimpio(actual.current.nombre)}-${enLimpio(cual)}`);
      if (vivo) poner(cual, { archivo, url: URL.createObjectURL(archivo) });
    })().catch(fallar);
    return () => { vivo = false; };
  }, [falta, fotos, cual, servicios]);

  const hoja = hojas[cual] ?? null;
  return {
    /** Lo que se enseña. Mientras se vuelve a armar, la anterior. */
    hoja,
    /** Ya se puede mandar: es de este diseño, con estas notas. */
    lista: !!hoja && (cual !== COMPLETA || alDia === texto),
    /** Cuánto lleva la primera vez, de 0 a 1. */
    parte: fotos ? 0.95 : parte * 0.95,
    falla, reintentar: () => setIntento((n) => n + 1),
    sinDibujo: fotos?.sinDibujo ?? [], plana: !!fotos?.plana,
  };
}
