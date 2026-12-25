/** Tope del archivo original: se guarda completo, para mandárselo al proveedor. */
export const PESO_MAXIMO = 8 * 1024 * 1024;
export const TIPOS_DE_IMAGEN = ['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml'] as const;
export type TipoDeImagen = (typeof TIPOS_DE_IMAGEN)[number];

/** El texto de un SVG. CorelDRAW también los guarda en UTF-16. */
export const textoDeSvg = (b: Uint8Array) => new TextDecoder(b[0] === 0xff && b[1] === 0xfe ? 'utf-16le' : b[0] === 0xfe && b[1] === 0xff ? 'utf-16be' : 'utf-8').decode(b);

/** Tipo según el contenido: el nombre y lo que diga el celular no siempre son ciertos. */
export function tipoDeImagen(b: Uint8Array): TipoDeImagen | null {
  const es = (i: number, ...v: number[]) => v.every((x, k) => b[i + k] === x);
  if (es(0, 0x89, 0x50, 0x4e, 0x47)) return 'image/png';
  if (es(0, 0xff, 0xd8, 0xff)) return 'image/jpeg';
  if (es(0, 0x52, 0x49, 0x46, 0x46) && es(8, 0x57, 0x45, 0x42, 0x50)) return 'image/webp';
  const inicio = textoDeSvg(b.subarray(0, 16384)).replace(/^\uFEFF/, '').trimStart();
  return inicio.startsWith('<') && /<([\w-]+:)?svg[\s>]/i.test(inicio) ? 'image/svg+xml' : null;
}
