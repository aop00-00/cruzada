import type { Biblioteca } from '../store/biblioteca';
import { nombreDeArchivo } from '../storage/respaldo';
import { useUI } from '../store/ui';

/** Exporta un diseño, o todos sin `id`: en celular abre la hoja de compartir y en computadora lo descarga. */
export async function exportar(biblioteca: Biblioteca, id?: string): Promise<void> {
  const { avisar } = useUI.getState();
  try {
    const r = await biblioteca.exportar(id);
    if (!r) return avisar(biblioteca.estado.getState().ilegibles ? 'Tus diseños son de una versión más nueva de la app. Actualízala para exportarlos.' : 'Todavía no hay diseños guardados.', 'mal');
    const como = await entregar(new File([r.texto], nombreDeArchivo(r.nombre), { type: 'application/json' }));
    const { fuera } = r, sinEllos = fuera ? `${fuera === 1 ? 'Un diseño no va' : `${fuera} diseños no van`} en el respaldo: ${fuera === 1 ? 'es' : 'son'} de una versión más nueva de la app.` : '';
    if (como !== 'cancelado' && (sinEllos || como === 'descargado')) avisar(`${como === 'descargado' ? 'El respaldo quedó en tus descargas. ' : ''}${sinEllos}`.trim(), fuera ? 'mal' : 'bien');
  } catch (e) {
    console.error(e);
    avisar('No se pudo crear el respaldo.', 'mal');
  }
}

/** `alEntrar`: ya se agregó algo y todavía no se avisa. Quien cambia de pantalla lo hace ahí, porque al cambiar se quita el aviso. */
export async function importar(biblioteca: Biblioteca, archivo: File, alEntrar?: () => void): Promise<void> {
  const { avisar } = useUI.getState();
  if (/^(image|video|audio)\//.test(archivo.type)) return avisar('Ese archivo no es un respaldo de Cruzada.', 'mal'); // leer un video entero trabaría el celular
  try {
    const { nuevos, repetidos, errores } = await biblioteca.importar(await archivo.text());
    const partes = [
      nuevos.length === 1 ? `Se agregó «${nuevos[0]!.nombre}».` : nuevos.length ? `Se agregaron ${nuevos.length} diseños.` : '',
      repetidos === 1 ? (nuevos.length ? 'Otro ya estaba.' : 'Ese diseño ya estaba.') : repetidos ? `${repetidos} ya estaban.` : '',
      ...errores.slice(0, 2),
      errores.length > 2 ? `Y ${errores.length - 2} problemas más.` : '',
    ];
    if (nuevos.length || repetidos) alEntrar?.();
    avisar(partes.filter(Boolean).join(' '), errores.length ? 'mal' : 'bien');
  } catch (e) {
    console.error(e);
    avisar('No se pudo importar: a tu equipo no le queda espacio o el navegador no deja guardar.', 'mal');
  }
}

/** ¿Este equipo abre su menú de compartir con un archivo así? En computadora estorba más de lo que ayuda. */
export const sePuedeCompartir = (f: File) => matchMedia('(pointer: coarse)').matches && !!navigator.canShare?.({ files: [f] });

/** Comparte el archivo o, si no se puede, lo descarga. Hay que llamarla en el toque: el navegador no deja compartir después. `bajar`: sin preguntar. */
export async function entregar(f: File, bajar = false): Promise<'compartido' | 'descargado' | 'cancelado'> {
  if (!bajar && sePuedeCompartir(f)) {
    try {
      await navigator.share({ files: [f] });
      return 'compartido';
    } catch (e) {
      if (e instanceof Error && (e.name === 'AbortError' || e.name === 'InvalidStateError')) return 'cancelado'; // se arrepintió, o el menú ya estaba abierto
      // Android no comparte archivos .json: se descarga.
    }
  }
  const a = document.createElement('a'), url = URL.createObjectURL(f);
  a.href = url;
  a.download = f.name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
  return 'descargado';
}
