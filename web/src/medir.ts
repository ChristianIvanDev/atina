/** Las medidas. La ganancia de cada etiqueta es la que propone quien publicó las calificaciones. */
export type Etiqueta = 'E' | 'S' | 'C' | 'I';
export const GANANCIA: Record<Etiqueta, number> = { E: 1, S: 0.1, C: 0.01, I: 0 };

const suma = (g: number[]) => g.reduce((s, x, i) => s + x / Math.log2(i + 2), 0);

export function ndcg(orden: string[], calificadas: Record<string, Etiqueta>, k = 10): number {
  const ideal = suma(Object.values(calificadas).map((e) => GANANCIA[e]).sort((a, b) => b - a).slice(0, k));
  return ideal ? suma(orden.slice(0, k).map((id) => (calificadas[id] ? GANANCIA[calificadas[id]!] : 0))) / ideal : 0;
}
export const aciertos = (orden: string[], calificadas: Record<string, Etiqueta>, k = 10) => orden.slice(0, k).filter((id) => calificadas[id] === 'E').length;
