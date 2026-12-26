import busquedasUrl from '../../datos/muestra/busquedas.jsonl?url';
import productosUrl from '../../datos/muestra/productos.jsonl?url';
import sinonimos from '../../datos/sinonimos.txt?raw';
import vacias from '../../datos/vacias.txt?raw';
import pasos from '../../atina/pasos.json';
import { Buscador, type Paso, type Producto } from './buscar.ts';
import { aciertos, type Etiqueta } from './medir.ts';

export interface Tarjeta { trozos: [string, boolean][]; marca: string; etiqueta?: Etiqueta }
export interface Lado { tarjetas: Tarjeta[]; total: number; corregida?: string; aciertos?: number }
export interface Peticion { n: number; texto: string; pasos: [string, string] }
export type Mensaje = { tipo: 'listo'; productos: number; busquedas: string[] } | { tipo: 'fallo' } | { tipo: 'lados'; n: number; texto: string; lados: [Lado, Lado]; calificada: boolean; posibles: number };

const decir = (m: Mensaje) => postMessage(m);
const leer = async <T>(url: string): Promise<T[]> => {
  const r = await fetch(url);
  if (!r.ok) throw new Error(String(r.status));
  return (await r.text()).trim().split('\n').map((l) => JSON.parse(l) as T);
};
const clave = (t: string) => t.trim().toLowerCase().replace(/\s+/g, ' ');

const PASOS = new Map((pasos as unknown as Paso[]).map((p) => [p.id, p]));

const preparar = async () => {
  const [productos, busquedas] = await Promise.all([leer<Producto>(productosUrl), leer<{ texto: string; calificadas: Record<string, Etiqueta> }>(busquedasUrl)]);
  const buscador = new Buscador(productos, sinonimos, vacias);
  const calificadas = new Map(busquedas.map((b) => [clave(b.texto), b.calificadas]));
  buscador.buscar('mesa', PASOS.get('basico')!);
  buscador.buscar('mesaa', PASOS.get('sinonimos')!);
  decir({ tipo: 'listo', productos: productos.length, busquedas: busquedas.map((b) => b.texto) });
  return { productos, buscador, calificadas };
};
const todo = preparar();
todo.catch(() => decir({ tipo: 'fallo' }));

addEventListener('message', async (e: MessageEvent<Peticion>) => {
  const { n, texto, pasos: dos } = e.data;
  const { productos, buscador, calificadas } = await todo;
  const notas = calificadas.get(clave(texto));
  const lados = dos.map((id): Lado => {
    const paso = PASOS.get(id)!;
    const r = buscador.buscar(texto, paso);
    const ids = r.hallados.map((h) => productos[h.doc]!.id);
    return {
      total: r.total,
      corregida: buscador.mismaRaiz(texto, r.corregida) ? undefined : r.corregida,
      aciertos: notas && aciertos(ids, notas),
      tarjetas: r.hallados.map((h) => {
        const p = productos[h.doc]!;
        return { trozos: buscador.trozos(p.titulo, paso, r.palabras), marca: p.marca, etiqueta: notas?.[p.id] };
      }),
    };
  }) as [Lado, Lado];
  decir({ tipo: 'lados', n, texto, lados, calificada: !!notas, posibles: notas ? Math.min(10, Object.values(notas).filter((x) => x === 'E').length) : 0 });
});
