import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import grabado from '../../resultados/muestra.json';
import pasosJson from '../../atina/pasos.json';
import { Buscador, distancia, type Paso, type Producto } from './buscar.ts';
import { largoGuardado } from './campo.ts';
import { aciertos, ndcg, type Etiqueta } from './medir.ts';
import { lugares, partir, raiz, sinAcentos } from './texto.ts';

const datos = (n: string) => readFileSync(new URL(`../../datos/${n}`, import.meta.url), 'utf8');
const filas = <T>(n: string) => datos(`muestra/${n}`).trim().split('\n').map((l) => JSON.parse(l) as T);
const productos = filas<Producto>('productos.jsonl');
const busquedas = filas<{ id: number; texto: string; calificadas: Record<string, Etiqueta> }>('busquedas.jsonl');
const pasos = (pasosJson as unknown as Paso[]).filter((p) => !p.difusa);
const buscador = new Buscador(productos, datos('sinonimos.txt'), datos('vacias.txt'));
const ordenes = grabado.ordenes as unknown as Record<string, [number, number][][]>;

describe('contesta lo mismo que OpenSearch', () => {
  test('corrige igual las 400 búsquedas', () => {
    const suyas = grabado.corregidas as Record<string, string>;
    for (const b of busquedas) expect(buscador.corregir(b.texto)).toBe(suyas[b.id] ?? b.texto);
  });

  test.each(pasos.map((p) => [p.id, p] as const))('%s: los mismos productos, en el mismo orden y con los mismos puntos', (id, paso) => {
    busquedas.forEach((b, i) => {
      const suyos = ordenes[id]![i]!;
      const mios = buscador.buscar(b.texto, paso, 60).hallados;
      expect(suyos.length, b.texto).toBe(Math.min(10, mios.length));
      const puntos = new Map(mios.map((h) => [h.doc, h.puntos]));
      suyos.forEach(([doc, p], k) => {
        // Cinco títulos con caracteres raros se separan distinto y mueven los puntos en milésimas.
        const margen = Math.max(0.002, p * 0.002);
        expect(Math.abs(mios[k]!.puntos - p), `${b.texto}, lugar ${k + 1}`).toBeLessThan(margen);
        expect(Math.abs((puntos.get(doc) ?? -1) - p), `${b.texto}, producto ${doc}`).toBeLessThan(margen);
      });
    });
  });

  test('y las notas salen iguales', () => {
    for (const p of pasos) {
      const suya = grabado.pasos.find((x) => x.id === p.id)!;
      const mias = busquedas.map((b) => ({ o: buscador.buscar(b.texto, p).hallados.map((h) => productos[h.doc]!.id), c: b.calificadas }));
      expect(mias.reduce((a, x) => a + ndcg(x.o, x.c), 0) / mias.length).toBeCloseTo(suya.ndcg, 2);
      expect(Math.abs(mias.reduce((a, x) => a + aciertos(x.o, x.c), 0) / mias.length - suya.aciertos)).toBeLessThan(0.02);
    }
  });
});

describe('texto', () => {
  test('separa palabras como Unicode', () => {
    expect(partir("Levi's 501, 3.5mm USB-C 1.000,5 a.C.")).toEqual(["levi's", '501', '3.5mm', 'usb', 'c', '1.000,5', 'a.c']);
    expect(partir('Taxi® 你好 __ 😀')).toEqual(['taxi', '®', '你', '好', '😀']);
    expect(partir('')).toEqual([]);
  });
  test('quita acentos, también los que vienen sueltos', () => {
    expect(['lámina', 'nin\u0303os', 'straße', 'plain', '5ª'].map(sinAcentos)).toEqual(['lamina', 'ninos', 'strasse', 'plain', '5ª']);
  });
  test('singular y plural dan la misma raíz', () => {
    for (const [a, b] of [['sombreros', 'sombrero'], ['luces', 'luz'], ['mochilas', 'mochila'], ['camiones', 'camione']] as const) expect(raiz(a).slice(0, 5)).toBe(raiz(b).slice(0, 5));
    expect(raiz('cama')).toBe('cama');
    expect(raiz('ingleses')).toBe('ingles');
  });
  test('sabe dónde empieza cada palabra', () => {
    expect(lugares('Funda de piel')).toEqual([{ palabra: 'funda', desde: 0 }, { palabra: 'de', desde: 6 }, { palabra: 'piel', desde: 9 }]);
    expect(lugares('İstanbul')).toEqual([]);
  });
});

describe('piezas', () => {
  test('la distancia cuenta letras cambiadas, de más, de menos y volteadas', () => {
    expect([['hombre', 'honbre'], ['mochila', 'mohcila'], ['silla', 'sila'], ['mesa', 'mesa'], ['', 'ab'], ['abc', 'xyz']].map(([a, b]) => distancia(a!, b!))).toEqual([1, 1, 1, 0, 2, 3]);
  });
  test('el largo se redondea como en Lucene', () => {
    expect([0, 1, 39, 40, 41, 42, 55, 56, 60, 100].map(largoGuardado)).toEqual([0, 1, 39, 40, 40, 42, 54, 56, 60, 96]);
  });
  test('no corrige números, palabras cortas ni las que ya existen', () => {
    expect(buscador.corregir('i77 usb hdmi 12345x')).toBe('i77 usb hdmi 12345x');
    expect(buscador.corregir('bluetoot3')).toBe('bluetoot3');
    expect(buscador.corregir('Auriculares blutetooth')).toBe('Auriculares bluetooth');
  });
  test('las marcas también sirven para corregir', () => {
    const chico = new Buscador([{ id: '1', titulo: 'Zapato negro', marca: 'Moschino' }], '', '');
    expect(chico.corregir('zapatto mochino')).toBe('zapato moschino');
  });
  test('los trozos arman de nuevo el título completo', () => {
    const paso = pasos.find((p) => p.id === 'sinonimos')!;
    const { palabras } = buscador.buscar('sombreros de piel', paso);
    for (const p of productos.slice(0, 800)) expect(buscador.trozos(p.titulo, paso, palabras).map((t) => t[0]).join('')).toBe(p.titulo);
    expect(buscador.trozos('Un Sombrero negro', paso, palabras)).toEqual([['Un ', false], ['Sombrero', true], [' negro', false]]);
  });
  test('una búsqueda vacía o rara no rompe nada', () => {
    for (const p of pasos) for (const t of ['', '   ', '***', '\u0000', 'constructor', '__proto__', 'ñ'.repeat(120)]) expect(buscador.buscar(t, p).hallados.length).toBeLessThanOrEqual(10);
  });
  test('la nota es 1 con el mejor orden y 0 sin aciertos', () => {
    const c: Record<string, Etiqueta> = { a: 'E', b: 'S', c: 'C', d: 'I' };
    expect(ndcg(['a', 'b', 'c', 'd'], c)).toBe(1);
    expect(ndcg(['d', 'x'], c)).toBe(0);
    expect(ndcg(['b', 'a'], c)).toBeCloseTo((0.1 + 1 / Math.log2(3)) / (1 + 0.1 / Math.log2(3) + 0.01 / 2), 10);
    expect(ndcg([], {})).toBe(0);
  });
});
