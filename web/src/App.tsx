import { useEffect, useRef, useState } from 'react';
import { Aviso, abrirDescargo } from './Aviso.tsx';
import { Cambios } from './Cambios.tsx';
import { Lista, Nota } from './Lista.tsx';
import pasos from '../../atina/pasos.json';
import type { Lado, Mensaje, Peticion } from './trabajador.ts';

const GANA = ['auriculares blutetooth', 'lámina a4 decorativa', 'sombreros piratas', 'ropa mochino'];
const FALLA = ['pc haming', 'silla con ruedas para oficina'];
const COMPLETO = 'sinonimos';
const REPO = 'https://github.com/ChristianIvanDev/atina';

interface Vista { texto: string; lados: [Lado, Lado]; calificada: boolean; posibles: number }

export function App() {
  const obrero = useRef<Worker | null>(null);
  const turno = useRef(0);
  const [estado, setEstado] = useState<'cargando' | 'listo' | 'fallo'>('cargando');
  const [productos, setProductos] = useState(0);
  const [ideas, setIdeas] = useState<string[]>([]);
  const [texto, setTexto] = useState(GANA[0]!);
  const [paso, setPaso] = useState(COMPLETO);
  const [vista, setVista] = useState<Vista | null>(null);
  const [cara, setCara] = useState(1);
  const resultados = useRef<HTMLElement>(null);

  useEffect(() => {
    const w = new Worker(new URL('./trabajador.ts', import.meta.url), { type: 'module' });
    w.onmessage = (e: MessageEvent<Mensaje>) => {
      const m = e.data;
      if (m.tipo === 'fallo') setEstado('fallo');
      else if (m.tipo === 'listo') { setProductos(m.productos); setIdeas(m.busquedas); setEstado('listo'); }
      else if (m.n === turno.current) setVista(m);
    };
    w.onerror = () => setEstado('fallo');
    obrero.current = w;
    return () => w.terminate();
  }, []);

  useEffect(() => {
    turno.current++;
    if (!texto.trim()) { setVista(null); return; }
    const p: Peticion = { n: turno.current, texto, pasos: ['basico', paso] };
    const t = setTimeout(() => obrero.current?.postMessage(p), 120);
    return () => clearTimeout(t);
  }, [texto, paso]);

  const probar = (id: string) => {
    setPaso(id);
    setCara(1);
    resultados.current?.scrollIntoView({ block: 'start' });
  };
  const nombre = paso === COMPLETO ? 'Atina' : pasos.find((p) => p.id === paso)!.nombre;
  const ejemplo = (t: string) => <button key={t} type="button" aria-pressed={t === texto} onClick={() => setTexto(t)}>{t}</button>;

  return (
    <>
      <header className="portada">
        <div className="ancho">
          <p className="nombre"><img src="./favicon.svg" alt="" width="34" height="34" /> Atina</p>
          <h1>¿Qué tan bien busca tu buscador?</h1>
          <p className="entrada">Haz la misma búsqueda en uno recién instalado y en uno afinado. Ya hay personas que calificaron qué productos sirven, así que se nota cuál atina.</p>
          <form role="search" onSubmit={(e) => { e.preventDefault(); resultados.current?.scrollIntoView({ block: 'start' }); }}>
            <label htmlFor="busca">Busca un producto</label>
            <input id="busca" type="search" value={texto} maxLength={120} autoComplete="off" spellCheck={false} onChange={(e) => setTexto(e.target.value)} />
          </form>
          <div className="ejemplos"><span id="gana">Prueba con</span><div role="group" aria-labelledby="gana">{GANA.map(ejemplo)}
            <button type="button" className="otra" disabled={!ideas.length} onClick={() => setTexto(ideas[Math.floor(Math.random() * ideas.length)]!)}>Otra al azar</button></div></div>
          <div className="ejemplos"><span id="falla">Aquí falla Atina</span><div role="group" aria-labelledby="falla">{FALLA.map(ejemplo)}</div></div>
        </div>
      </header>

      <main className="ancho">
        <section ref={resultados} className="resultados" aria-label="Resultados" data-cara={cara}>
          {estado === 'fallo' ? <p className="aparte" role="alert">No se pudo cargar el catálogo. Revisa tu conexión y recarga la página.</p>
            : !texto.trim() ? <p className="aparte">Escribe algo arriba para comparar.</p>
              : !vista ? <p className="aparte" role="status">Cargando el catálogo…</p>
                : (
                  <>
                    <p className="aviso-nota" role="status">
                      {vista.calificada
                        ? `Esta búsqueda está calificada. Hay ${vista.posibles === 10 ? 'al menos diez productos' : vista.posibles === 1 ? 'un producto' : `${vista.posibles} productos`} que sí son lo que se pedía.`
                        : 'Nadie ha calificado esta búsqueda. Aquí decides tú cuál lista sirve más.'}
                    </p>
                    <div className="lados">
                      {vista.lados.map((l, i) => (
                        <article key={i} className="lado" aria-labelledby={`lado-${i}`}>
                          <div className="cabeza">
                            <h2 id={`lado-${i}`}>{i ? nombre : 'Recién instalado'}</h2>
                            <button type="button" className="cambiar" aria-pressed={cara === i} onClick={() => setCara(i)}>Ver esta lista</button>
                            <Nota lado={l} />
                            {i === 1 && paso !== COMPLETO && <button type="button" className="enlace" onClick={() => setPaso(COMPLETO)}>Volver a Atina completo</button>}
                          </div>
                          <Lista lado={l} />
                        </article>
                      ))}
                    </div>
                  </>
                )}
        </section>

        <Cambios paso={paso} probar={probar} />

        <section className="detalle">
          <h2>Cómo se midió</h2>
          <p>Las búsquedas son de compradores reales y las calificaciones las hicieron personas. Las publicó Amazon en su colección Shopping Queries, con licencia Apache 2.0. Se midió con OpenSearch, 260,011 productos y 8,049 búsquedas en español: 5,632 para decidir cada cambio y 2,417 apartadas como examen. Los números de esta página son los del examen.</p>
          <p>La tienda de arriba es una muestra{productos ? ` de ${productos.toLocaleString('es-MX')} productos` : ''}. El buscador corre en tu navegador y una prueba revisa que conteste lo mismo que OpenSearch.</p>
          <p><strong>Lo que no se ve en la nota:</strong> más de la mitad de los resultados del examen nunca fueron calificados y cuentan como malos, aunque algunos sirvan. Por eso la nota compara un buscador con otro, pero no dice qué tan bueno es en total.</p>
        </section>
      </main>

      <footer className="ancho">
        <p>Hecho por <a href="https://christianivandev.github.io/">Christian Espinoza</a>. <a href={REPO}>Código en GitHub</a>. Lo que buscas no sale de tu navegador. <button type="button" className="enlace" onClick={abrirDescargo}>Descargo de responsabilidad</button></p>
        <p>Los títulos y las marcas son de sus dueños y vienen de esa colección. Atina no vende nada ni tiene relación con Amazon.</p>
      </footer>

      <Aviso
        clave="atina:descargo:v1"
        nombre="Atina"
        fuenteOficial="búsquedas y calificaciones de tu propia tienda"
        especificos={[
          <><strong>No es una tienda.</strong> Los productos vienen de una colección pública de investigación: pueden ya no existir o estar mal descritos, y no se recomienda ninguno.</>,
          <><strong>Las calificaciones son opiniones.</strong> Las dieron otras personas y pueden estar equivocadas.</>,
        ]}
      />
    </>
  );
}
