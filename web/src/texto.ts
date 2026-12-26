/** Parte y normaliza texto igual que los analizadores de `atina/indice.json`. */

// Las reglas de palabra de Unicode (UAX 29) que sigue el separador «standard». Un ideograma, un emoji o un ® van solos.
const JUNTO = String.raw`(?![\p{sc=Han}\p{sc=Hira}])[\p{L}\p{Nd}_][\p{M}\p{Cf}]*`;
const PALABRA = new RegExp(
  String.raw`(?:${JUNTO})(?:${JUNTO}|(?<=\p{L}\p{M}*)[.:·'’‘](?=\p{L})|(?<=\p{Nd})[.,;'’‘](?=\p{Nd}))*|[\p{sc=Han}\p{sc=Hira}]|\p{Extended_Pictographic}`,
  'gu',
);

/** Cada palabra con el lugar donde empieza, o nada si pasar a minúsculas mueve las letras de lugar. */
export const lugares = (texto: string): { palabra: string; desde: number }[] => {
  const bajo = texto.toLowerCase();
  return bajo.length === texto.length ? [...bajo.matchAll(PALABRA)].map((m) => ({ palabra: m[0], desde: m.index })).filter((p) => !/^_+$/.test(p.palabra)) : [];
};

export const partir = (texto: string): string[] => (texto.toLowerCase().match(PALABRA) ?? []).filter((p) => !/^_+$/.test(p));

const SUELTAS: Record<string, string> = { ß: 'ss', ə: 'a', æ: 'ae', œ: 'oe', ø: 'o', đ: 'd', ł: 'l', ð: 'd', þ: 'th', '’': "'", '‘': "'" };
export const sinAcentos = (p: string): string =>
  /^[\x00-\x7f]*$/.test(p) ? p : p.normalize('NFD').replace(/\p{M}/gu, '').replace(/[！-～]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0)).replace(/[ßəæœøđłðþ’‘]/g, (c) => SUELTAS[c]!);

/** La raíz ligera del español de Jacques Savoy, la misma que `light_spanish`. Recibe la palabra ya sin acentos. */
export function raiz(p: string): string {
  const n = p.length;
  if (n < 5) return p;
  const [c, d, e, f] = [p[n - 1], p[n - 2], p[n - 3], p[n - 4]];
  if (c === 'o' || c === 'a' || c === 'e') return p.slice(0, -1);
  if (c === 's') {
    if (d === 'e' && e === 's' && f === 'e') return p.slice(0, -2);
    if (d === 'e' && e === 'c') return p.slice(0, -3) + 'z';
    if (d === 'o' || d === 'a' || d === 'e') return p.slice(0, -2);
  }
  return p;
}

export const pares = (palabras: string[]): string[] => palabras.slice(1).map((p, i) => `${palabras[i]} ${p}`);
