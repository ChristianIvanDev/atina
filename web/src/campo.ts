/** Un índice invertido con la fórmula BM25 de OpenSearch, incluida la forma en que redondea el largo de cada texto. */
const B = 0.75;

/** Lucene guarda el largo en un byte: exacto hasta 39 y después con cuatro bits de precisión. */
export function largoGuardado(n: number): number {
  if (n < 40) return n;
  const x = n - 24;
  const corre = Math.max(0, 28 - Math.clz32(x));
  return 24 + ((x >>> corre) << corre);
}

export interface Lista { docs: number[]; veces: number[] }

export class Campo {
  readonly listas = new Map<string, Lista>();
  private readonly normas: number[] = [];
  private conTexto = 0;
  private total = 0;
  private readonly k1: number;

  /** Con `k1` chico, repetir una palabra casi no suma. */
  constructor(k1 = 1.2) {
    this.k1 = k1;
  }

  agregar(doc: number, palabras: string[]): void {
    this.normas[doc] = largoGuardado(palabras.length);
    if (!palabras.length) return;
    this.conTexto++;
    this.total += palabras.length;
    for (const p of palabras) {
      let l = this.listas.get(p);
      if (!l) this.listas.set(p, (l = { docs: [], veces: [] }));
      const u = l.docs.length - 1;
      if (l.docs[u] === doc) l.veces[u]!++;
      else { l.docs.push(doc); l.veces.push(1); }
    }
  }

  frecuencia = (p: string): number => this.listas.get(p)?.docs.length ?? 0;

  /** Suma a `puntos` lo que vale un término. Varias palabras juntas cuentan como una sola: son sinónimos. */
  sumar(sinonimos: string[], peso: number, puntos: Map<number, number>): void {
    const listas = [...new Set(sinonimos)].map((p) => this.listas.get(p)).filter((l) => l !== undefined);
    if (!listas.length) return;
    const n = Math.max(...listas.map((l) => l.docs.length));
    const idf = Math.log(1 + (this.conTexto - n + 0.5) / (n + 0.5));
    const medio = this.total / this.conTexto;
    let veces: Map<number, number>;
    if (listas.length === 1) veces = new Map(listas[0]!.docs.map((d, i) => [d, listas[0]!.veces[i]!]));
    else {
      veces = new Map();
      for (const l of listas) l.docs.forEach((d, i) => veces.set(d, (veces.get(d) ?? 0) + l.veces[i]!));
    }
    for (const [d, tf] of veces) {
      const v = (peso * (this.k1 + 1) * idf * tf) / (tf + this.k1 * (1 - B + (B * this.normas[d]!) / medio));
      puntos.set(d, (puntos.get(d) ?? 0) + v);
    }
  }
}
