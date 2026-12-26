"""Qué tan bueno es un orden de resultados, según lo que calificaron personas."""

from __future__ import annotations

from collections.abc import Mapping, Sequence
from dataclasses import dataclass
from math import log2, sqrt

# E: es lo que se buscaba. S: podría sustituirlo. C: lo acompaña. I: no tiene que ver.
# La ganancia de cada una es la que propone quien publicó las calificaciones.
GANANCIA = {"E": 1.0, "S": 0.1, "C": 0.01, "I": 0.0}
HASTA = 10


def _suma(ganancias: Sequence[float]) -> float:
    return sum(g / log2(i + 2) for i, g in enumerate(ganancias))


def ndcg(orden: Sequence[str], calificadas: Mapping[str, str]) -> float:
    """1 es el mejor orden posible. Lo que nadie calificó cuenta como que no sirve."""
    ideal = _suma(sorted((GANANCIA[e] for e in calificadas.values()), reverse=True)[:HASTA])
    return _suma([GANANCIA[calificadas.get(p, "I")] for p in orden[:HASTA]]) / ideal if ideal else 0.0


def aciertos(orden: Sequence[str], calificadas: Mapping[str, str]) -> int:
    return sum(calificadas.get(p) == "E" for p in orden[:HASTA])


@dataclass(frozen=True)
class Diferencia:
    media: float
    margen: float

    @property
    def veredicto(self) -> str:
        if self.media - self.margen > 0:
            return "mejora"
        return "empeora" if self.media + self.margen < 0 else "no se nota"


def diferencia(antes: Sequence[float], despues: Sequence[float]) -> Diferencia:
    """Compara búsqueda por búsqueda, con un margen de 95 %."""
    if len(antes) != len(despues) or len(antes) < 2:
        raise ValueError("Hacen falta las mismas búsquedas en los dos lados, y al menos dos.")
    d = [b - a for a, b in zip(antes, despues, strict=True)]
    n = len(d)
    media = sum(d) / n
    return Diferencia(media, 1.96 * sqrt(sum((x - media) ** 2 for x in d) / (n - 1) / n))
