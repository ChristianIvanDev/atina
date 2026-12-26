"""Mide cada paso con las mismas búsquedas y lo compara con el anterior."""

from __future__ import annotations

import json
from collections.abc import Iterator, Sequence
from dataclasses import dataclass
from pathlib import Path
from typing import Any

from .medidas import HASTA, aciertos, diferencia, ndcg
from .motor import PASOS, Fallo, Motor, Producto


@dataclass(frozen=True)
class Busqueda:
    id: int
    texto: str
    calificadas: dict[str, str]


def _renglones(archivo: Path) -> Iterator[tuple[int, Any]]:
    try:
        with archivo.open(encoding="utf-8") as f:
            for n, r in enumerate(f, 1):
                if r.strip():
                    yield n, json.loads(r)
    except FileNotFoundError as e:
        raise Fallo(f"No existe {archivo}.") from e
    except (UnicodeDecodeError, json.JSONDecodeError) as e:
        raise Fallo(f"{archivo} no es un archivo con un JSON por renglón.") from e


def leer_productos(archivo: Path) -> Iterator[Producto]:
    for n, r in _renglones(archivo):
        try:
            yield Producto(str(r["id"]), str(r["titulo"]), str(r.get("marca") or ""))
        except (KeyError, TypeError, AttributeError) as e:
            raise Fallo(f"{archivo}, renglón {n}: cada producto lleva «id» y «titulo».") from e


def leer_busquedas(archivo: Path) -> list[Busqueda]:
    salida = []
    for n, r in _renglones(archivo):
        try:
            b = Busqueda(int(r["id"]), str(r["texto"]), {str(k): str(v) for k, v in r["calificadas"].items()})
        except (KeyError, TypeError, ValueError, AttributeError) as e:
            raise Fallo(f"{archivo}, renglón {n}: cada búsqueda lleva «id», «texto» y «calificadas».") from e
        if malas := set(b.calificadas.values()) - set("ESCI"):
            raise Fallo(f"{archivo}, renglón {n}: las calificaciones son E, S, C o I, no {sorted(malas)[0]!r}.")
        salida.append(b)
    return salida


def medir(motor: Motor, busquedas: Sequence[Busqueda]) -> list[dict[str, Any]]:
    textos = [b.texto for b in busquedas]
    notas: dict[str, list[float]] = {}
    salida: list[dict[str, Any]] = []
    for paso in PASOS.values():
        ordenes = [[r.id for r in rs] for rs in motor.buscar(textos, paso, HASTA)]
        pares = list(zip(ordenes, busquedas, strict=True))
        notas[paso.id] = [ndcg(o, b.calificadas) for o, b in pares]
        buenos = [aciertos(o, b.calificadas) for o, b in pares]
        vistos = sum(len(o) for o in ordenes)
        fila: dict[str, Any] = {
            "id": paso.id,
            "nombre": paso.nombre,
            "ndcg": round(sum(notas[paso.id]) / len(pares), 4),
            "aciertos": round(sum(buenos) / len(pares), 3),
            "sin_aciertos": round(buenos.count(0) / len(pares), 4),
            "sin_calificar": round(sum(p not in b.calificadas for o, b in pares for p in o) / max(vistos, 1), 4),
        }
        if paso.contra:
            d = diferencia(notas[paso.contra], notas[paso.id])
            fila |= {
                "contra": paso.contra,
                "cambio": round(d.media, 4),
                "margen": round(d.margen, 4),
                "veredicto": d.veredicto,
                "suben": sum(b > a + 1e-9 for a, b in zip(notas[paso.contra], notas[paso.id], strict=True)),
                "bajan": sum(b < a - 1e-9 for a, b in zip(notas[paso.contra], notas[paso.id], strict=True)),
            }
        salida.append(fila)
    return salida
