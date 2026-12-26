/** Las mismas búsquedas que `atina/motor.py`, sin servidor. */
import { Campo } from './campo.ts';
import { lugares, pares, partir, raiz, sinAcentos } from './texto.ts';

export interface Producto { id: string; titulo: string; marca: string }
export interface Paso {
  id: string;
  nombre: string;
  campos: Record<string, number>;
  contra?: string;
  corrige?: boolean;
  sinonimos?: boolean;
  difusa?: boolean;
  descartado?: boolean;
}
export interface Hallado { doc: number; puntos: number }
export interface Respuesta { hallados: Hallado[]; total: number; corregida: string; palabras: string[][] }

const corta = (p: string) => p.replace(/^(\p{L}{3})[aeo]$/u, '$1');
const aRaiz = (p: string) => raiz(corta(p));

/** Cuántos cambios de una letra hay entre dos palabras; voltear dos letras vecinas cuenta como uno. */
export function distancia(a: string, b: string): number {
  let antes: number[] = [];
  let previa = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const fila = [i];
    for (let j = 1; j <= b.length; j++) {
      let d = Math.min(previa[j]! + 1, fila[j - 1]! + 1, previa[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d = Math.min(d, antes[j - 2]! + 1);
      fila[j] = d;
    }
    antes = previa;
    previa = fila;
  }
  return previa[b.length]!;
}

export const renglones = (t: string) => t.split('\n').map((r) => r.trim()).filter((r) => r && !r.startsWith('#'));

export class Buscador {
  private readonly campos = new Map<string, Campo>();
  private readonly titulos: string[][];
  private readonly marcas: string[][];
  private readonly vacias: Set<string>;
  private readonly grupos = new Map<string, Set<string>>();
  private readonly analizar: Record<string, (palabras: string[]) => string[]>;

  constructor(productos: Producto[], sinonimos: string, vacias: string) {
    this.vacias = new Set(renglones(vacias).flatMap((r) => r.split(/\s+/)));
    const cortas = (ps: string[]) => ps.map((p) => aRaiz(sinAcentos(p)));
    this.analizar = {
      titulo: (ps) => ps,
      'titulo.acentos': (ps) => ps.map(sinAcentos),
      'titulo.raiz': (ps) => ps.map((p) => raiz(sinAcentos(p))),
      'titulo.cortas': cortas,
      'titulo.repetidas': cortas,
      'titulo.vacias': (ps) => ps.map(sinAcentos).filter((p) => !this.vacias.has(p)).map(aRaiz),
      'titulo.pares': (ps) => pares(cortas(ps)),
      marca: cortas,
      todo: (ps) => ps.map(sinAcentos),
    };
    for (const r of renglones(sinonimos)) {
      const grupo = r.split(',').flatMap((p) => cortas(partir(p)));
      for (const p of grupo) this.grupos.set(p, new Set([...(this.grupos.get(p) ?? []), ...grupo]));
    }
    this.titulos = productos.map((p) => partir(p.titulo));
    this.marcas = productos.map((p) => partir(p.marca));
  }

  /** Cada campo se indexa la primera vez que alguien lo usa. */
  private campo(nombre: string): Campo {
    let c = this.campos.get(nombre);
    if (!c) {
      c = new Campo(nombre === 'titulo.repetidas' || nombre === 'titulo.vacias' ? 0.3 : 1.2);
      const analiza = this.analizar[nombre]!;
      const textos = nombre === 'marca' ? this.marcas : this.titulos;
      for (let doc = 0; doc < textos.length; doc++) c.agregar(doc, analiza(nombre === 'todo' ? [...textos[doc]!, ...this.marcas[doc]!] : textos[doc]!));
      this.campos.set(nombre, c);
    }
    return c;
  }

  /** La palabra más parecida que sí existe, o la misma si ya existe o no hay ninguna cerca. */
  private parecida(palabra: string): string {
    if (palabra.length < 4 || /\d/.test(palabra) || this.campo('todo').frecuencia(palabra)) return palabra;
    let mejor = { palabra, parecido: 0.66, frecuencia: 0 };
    for (const [otra, l] of this.campo('todo').listas) {
      if (otra[0] !== palabra[0] || Math.abs(otra.length - palabra.length) > 2 || /\d/.test(otra)) continue;
      const d = distancia(palabra, otra);
      if (d > 2) continue;
      const parecido = 1 - d / Math.min(palabra.length, otra.length);
      const frecuencia = l.docs.length;
      if (parecido > mejor.parecido || (parecido === mejor.parecido && (frecuencia > mejor.frecuencia || (frecuencia === mejor.frecuencia && otra < mejor.palabra))))
        mejor = { palabra: otra, parecido, frecuencia };
    }
    return mejor.palabra;
  }

  corregir(texto: string): string {
    let salida = '';
    let hasta = 0;
    for (const { palabra, desde } of lugares(texto)) {
      const plana = sinAcentos(palabra);
      const buena = this.parecida(plana);
      if (buena === plana) continue;
      salida += texto.slice(hasta, desde) + buena;
      hasta = desde + palabra.length;
    }
    return salida + texto.slice(hasta);
  }

  /** Si corregir solo cambió «felpudos» por «felpudo», no hay nada que avisar. */
  mismaRaiz = (a: string, b: string): boolean => this.analizar['titulo.cortas']!(partir(a)).join(' ') === this.analizar['titulo.cortas']!(partir(b)).join(' ');

  /** Separa un título en trozos y dice cuáles coinciden con lo buscado. */
  trozos(titulo: string, paso: Paso, buscadas: string[][]): [string, boolean][] {
    const campo = Object.keys(paso.campos)[0]!;
    const si = new Set(buscadas.flat());
    const salida: [string, boolean][] = [];
    let hasta = 0;
    for (const { palabra, desde } of lugares(titulo)) {
      if (!this.analizar[campo]!([palabra]).some((p) => si.has(p))) continue;
      if (desde > hasta) salida.push([titulo.slice(hasta, desde), false]);
      hasta = desde + palabra.length;
      salida.push([titulo.slice(desde, hasta), true]);
    }
    if (hasta < titulo.length) salida.push([titulo.slice(hasta), false]);
    return salida;
  }

  buscar(texto: string, paso: Paso, cuantos = 10): Respuesta {
    const corregida = paso.corrige ? this.corregir(texto) : texto;
    const palabras = partir(corregida);
    const puntos = new Map<number, number>();
    for (const [campo, peso] of Object.entries(paso.campos)) {
      for (const t of this.analizar[campo]!(palabras)) this.campo(campo).sumar([...((paso.sinonimos && this.grupos.get(t)) || [t])], peso, puntos);
    }
    const hallados = [...puntos].map(([doc, p]) => ({ doc, puntos: p })).sort((a, b) => b.puntos - a.puntos || a.doc - b.doc);
    const primero = Object.keys(paso.campos)[0]!;
    return { hallados: hallados.slice(0, cuantos), total: hallados.length, corregida, palabras: this.analizar[primero]!(palabras).map((t) => [...((paso.sinonimos && this.grupos.get(t)) || [t])]) };
  }
}
