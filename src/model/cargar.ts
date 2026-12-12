import type { z } from 'zod';

export class ErrorDeArchivo extends Error {
  constructor(
    public readonly archivo: string,
    detalle: string,
  ) {
    super(`No se pudo leer ${archivo}: ${detalle}`);
    this.name = 'ErrorDeArchivo';
  }
}

/** Descarga un JSON y lo valida. Nunca devuelve datos sin validar. */
export async function cargarJson<T extends z.ZodType>(url: string, esquema: T, fetchFn: typeof fetch = fetch): Promise<z.infer<T>> {
  let res: Response;
  try {
    res = await fetchFn(url);
  } catch {
    throw new ErrorDeArchivo(url, 'sin conexión y sin copia guardada.');
  }
  if (!res.ok) throw new ErrorDeArchivo(url, `el servidor respondió ${res.status}.`);
  let datos: unknown;
  try {
    datos = await res.json();
  } catch {
    throw new ErrorDeArchivo(url, 'no es un JSON válido.');
  }
  const r = esquema.safeParse(datos);
  if (!r.success) {
    const p = r.error.issues[0];
    throw new ErrorDeArchivo(url, p ? `${p.path.join('.') || 'raíz'} — ${p.message}` : 'formato inválido.');
  }
  return r.data;
}
