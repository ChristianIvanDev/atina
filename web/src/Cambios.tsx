import completa from '../../resultados/completa.json';
import pasos from '../../atina/pasos.json';

/** Qué hace cada cambio, dicho para quien no programa buscadores. */
const EXPLICA: Record<string, string> = {
  acentos: '«lamina» encuentra «lámina», y al revés.',
  raiz: '«sombreros» encuentra «sombrero». Es la regla para español que trae OpenSearch.',
  cortas: 'Esa regla se salta las palabras de cuatro letras: «cama» no encontraba «camas», ni «rojo» encontraba «roja».',
  repetidas: 'Escribir «funda» cinco veces en el título ya casi no suma puntos.',
  marca: 'Hay productos que solo dicen la marca en su propio campo, no en el título.',
  errores: 'Si una palabra no existe en el catálogo, usa la más parecida: «blutetooth» pasa a «bluetooth».',
  sinonimos: '«móvil» también trae «teléfono». Ayudó al decidir, pero en el examen no alcanzó a notarse.',
  vacias: 'Es el consejo de siempre en los manuales. En esta tienda quitó más de lo que dio.',
  pares: 'Subir los títulos con las palabras pegadas acabó escondiendo mejores productos.',
  difusa: 'La opción «fuzziness» en todas las palabras, incluso las bien escritas. Fue la que más daño hizo.',
};
const TOPE = 4;
const examen = completa.examen.pasos;
const de = (id: string) => examen.find((p) => p.id === id)!;
const cien = (x: number) => Math.round(x * 100);
const signo = (x: number) => `${x < 0 ? '−' : '+'}${Math.abs(x * 100).toFixed(1)}`;

function Fila({ id, actual, probar }: { id: string; actual: boolean; probar: (id: string) => void }) {
  const f = de(id);
  const cambio = f.cambio! * 100;
  const margen = f.margen! * 100;
  const x = (v: number) => `${50 + (Math.max(-TOPE, Math.min(TOPE, v)) / TOPE) * 50}%`;
  return (
    <li className="cambio" data-veredicto={f.veredicto}>
      <div className="que">
        <h4>{f.nombre}</h4>
        <p>{EXPLICA[id]}</p>
      </div>
      <div className="cuanto">
        <p><b>{signo(f.cambio!)}</b> <span>{f.veredicto === 'no se nota' ? 'No se nota' : f.veredicto === 'mejora' ? 'Mejora' : 'Empeora'}</span></p>
        <svg viewBox="0 0 100 14" preserveAspectRatio="none" role="img" aria-label={`Cambio de ${signo(f.cambio!)} puntos, con un margen de ${margen.toFixed(1)}`}>
          <line x1="50%" x2="50%" y1="0" y2="14" className="cero" />
          <rect x={x(Math.min(0, cambio))} width={`${(Math.min(TOPE, Math.abs(cambio)) / TOPE) * 50}%`} y="3" height="8" className="barra" />
          <line x1={x(cambio - margen)} x2={x(cambio + margen)} y1="7" y2="7" className="margen" />
        </svg>
      </div>
      {id === 'difusa' ? <span className="solo">Solo en OpenSearch</span> : <button type="button" aria-pressed={actual} onClick={() => probar(id)}>{actual ? 'En uso' : 'Probar'}<span className="oculto"> {f.nombre}</span></button>}
    </li>
  );
}

export function Cambios({ paso, probar }: { paso: string; probar: (id: string) => void }) {
  const fila = (p: { id: string }) => <Fila key={p.id} id={p.id} actual={paso === p.id} probar={probar} />;
  return (
    <section className="cambios" aria-labelledby="cambios">
      <h2 id="cambios">Un cambio a la vez</h2>
      <p className="grande">De cada 100 búsquedas, <b>{cien(de('basico').sin_aciertos)}</b> no traían nada bueno entre los diez primeros. Ahora son <b>{cien(de('sinonimos').sin_aciertos)}</b>.</p>
      <p>Cada cambio se suma a los anteriores. La nota va de 0 a 100 y premia que lo bueno salga arriba: pasó de {(de('basico').ndcg * 100).toFixed(1)} a {(de('sinonimos').ndcg * 100).toFixed(1)}. La raya delgada es el margen de error de cada medida; si toca el centro, no se puede decir que haya cambiado.</p>
      <h3>Se quedaron</h3>
      <ol>{pasos.filter((p) => !p.descartado && p.contra).map(fila)}</ol>
      <h3>Se descartaron</h3>
      <ol>{pasos.filter((p) => p.descartado).map(fila)}</ol>
    </section>
  );
}
