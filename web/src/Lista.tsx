import type { Etiqueta } from './medir.ts';
import type { Lado } from './trabajador.ts';

const DICE: Record<Etiqueta, string> = { E: 'Es lo que buscaba', S: 'Podría sustituirlo', C: 'Lo acompaña', I: 'No tiene que ver' };

export function Nota({ lado }: { lado: Lado }) {
  const { aciertos, corregida, tarjetas } = lado;
  return (
    <>
      {aciertos !== undefined && (
        <p className="nota">
          <span className="puntos" aria-hidden="true">{Array.from({ length: 10 }, (_, i) => <i key={i} className={tarjetas[i]?.etiqueta === 'E' ? 'si' : ''} />)}</span>
          <span><b>{aciertos}</b> de 10 {aciertos === 1 ? 'es' : 'son'} lo que buscaba</span>
        </p>
      )}
      <p className="entendio">{corregida ? <>Entendió <b>{corregida}</b></> : 'Buscó tal como lo escribiste'}</p>
    </>
  );
}

export function Lista({ lado }: { lado: Lado }) {
  if (!lado.tarjetas.length) return <p className="aparte">No encontró nada.</p>;
  return (
    <ol className="lista">
      {lado.tarjetas.map((t, i) => (
        <li key={i} data-etiqueta={t.etiqueta ?? (lado.aciertos === undefined ? 'nada' : 'sin')}>
          <p className="titulo">{t.trozos.map(([s, si], j) => (si ? <mark key={j}>{s}</mark> : s))}</p>
          <p className="pie">
            {t.marca && <span className="marca">{t.marca}</span>}
            {lado.aciertos !== undefined && <span className="etiqueta">{t.etiqueta ? DICE[t.etiqueta] : 'Sin calificar'}</span>}
          </p>
        </li>
      ))}
    </ol>
  );
}
