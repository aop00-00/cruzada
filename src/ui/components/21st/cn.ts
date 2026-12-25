/** Junta clases y descarta lo que no sea texto. */
export const cn = (...v: unknown[]) => v.filter((x) => typeof x === 'string' && x).join(' ');
