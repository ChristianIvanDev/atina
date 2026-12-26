"""Habla con OpenSearch: crea el índice, carga productos y arma las búsquedas."""

from __future__ import annotations

import json
import os
import re
import urllib.error
import urllib.request
from collections.abc import Iterable, Iterator, Sequence
from dataclasses import dataclass, field
from importlib.resources import files
from itertools import batched
from pathlib import Path
from typing import Any
from urllib.parse import quote, urlsplit

DATOS = Path(__file__).parent.parent / "datos"
_CIFRA = re.compile(r"\d")


class Fallo(Exception):
    """Algo que se le puede explicar a quien usa el programa."""


@dataclass(frozen=True)
class Producto:
    id: str
    titulo: str
    marca: str = ""


@dataclass(frozen=True)
class Paso:
    id: str
    nombre: str
    campos: dict[str, float]
    corrige: bool = False
    sinonimos: bool = False
    difusa: bool = False
    descartado: bool = False
    contra: str | None = None


@dataclass(frozen=True)
class Resultado:
    id: str
    puntos: float
    titulo: str = ""


def _json(nombre: str) -> Any:
    return json.loads(files("atina").joinpath(nombre).read_text("utf-8"))


PASOS: dict[str, Paso] = {p["id"]: Paso(**p) for p in _json("pasos.json")}
MEJOR = [p.id for p in PASOS.values() if not p.descartado][-1]


def renglones(archivo: Path) -> list[str]:
    return [r.strip() for r in archivo.read_text("utf-8").splitlines() if r.strip() and not r.startswith("#")]


def definicion(datos: Path = DATOS) -> dict[str, Any]:
    d: dict[str, Any] = _json("indice.json")
    filtros = d["settings"]["analysis"]["filter"]
    filtros["sinonimos"]["synonyms"] = renglones(datos / "sinonimos.txt")
    filtros["vacias"]["stopwords"] = " ".join(renglones(datos / "vacias.txt")).split()
    return d


def corregir(texto: str, sugerencias: Sequence[dict[str, Any]]) -> str:
    """Cambia cada palabra desconocida por la más parecida que sí existe. No toca números ni modelos."""
    for s in sorted(sugerencias, key=lambda s: -s["offset"]):
        buenas = [o["text"] for o in s["options"] if not _CIFRA.search(o["text"])]
        if buenas and not _CIFRA.search(s["text"]):
            texto = texto[: s["offset"]] + buenas[0] + texto[s["offset"] + s["length"] :]
    return texto


def consulta(paso: Paso, texto: str) -> dict[str, Any]:
    partes = []
    for campo, peso in paso.campos.items():
        m: dict[str, Any] = {"query": texto, "boost": peso}
        if paso.sinonimos:
            m["analyzer"] = "sinonimos"
        if paso.difusa:
            m |= {"fuzziness": "AUTO", "prefix_length": 1}
        partes.append({"match": {campo: m}})
    return {"bool": {"should": partes}}


@dataclass
class Motor:
    url: str = field(default_factory=lambda: os.environ.get("ATINA_URL", "http://127.0.0.1:9200"))
    indice: str = "atina"

    def __post_init__(self) -> None:
        if urlsplit(self.url).scheme not in ("http", "https"):
            raise Fallo("ATINA_URL debe empezar con http:// o https://.")
        if not re.fullmatch(r"[a-z0-9][a-z0-9_-]*", self.indice):
            raise Fallo("El nombre del índice solo lleva minúsculas, números, guiones y guiones bajos.")

    def _pedir(self, metodo: str, ruta: str, cuerpo: Any = None, tipo: str = "application/json") -> Any:
        datos = cuerpo.encode() if isinstance(cuerpo, str) else None if cuerpo is None else json.dumps(cuerpo).encode()
        p = urllib.request.Request(  # noqa: S310  (el esquema se revisa al crear el motor)
            f"{self.url.rstrip('/')}/{ruta}", datos, {"Content-Type": tipo}, method=metodo
        )
        try:
            with urllib.request.urlopen(p, timeout=60) as r:  # noqa: S310
                return json.loads(r.read() or b"{}")
        except urllib.error.HTTPError as e:
            with e:
                if e.code == 404 and metodo == "DELETE":
                    return {}
                raise Fallo(f"OpenSearch contestó {e.code}: {e.read()[:300].decode('utf-8', 'replace')}") from e
        except (urllib.error.URLError, TimeoutError, ConnectionError) as e:
            raise Fallo(f"No contesta OpenSearch en {self.url}.") from e

    def version(self) -> str:
        return str(self._pedir("GET", "")["version"]["number"])

    def cargar(self, productos: Iterable[Producto], datos: Path = DATOS) -> int:
        """Crea el índice desde cero. Borra el que hubiera con ese nombre."""
        d = definicion(datos)
        self._pedir("DELETE", quote(self.indice))
        self._pedir("PUT", quote(self.indice), d)
        n = 0
        for lote in batched(productos, 2000):
            lineas: list[str] = []
            for p in lote:
                lineas.append(json.dumps({"index": {"_id": p.id}}))
                lineas.append(json.dumps({"id": p.id, "titulo": p.titulo, "marca": p.marca}))
            r = self._pedir("POST", f"{quote(self.indice)}/_bulk", "\n".join(lineas) + "\n", "application/x-ndjson")
            if r["errors"]:
                malo = next(i["index"] for i in r["items"] if "error" in i["index"])
                raise Fallo(f"No se pudo guardar el producto {malo['_id']}: {malo['error']['reason']}")
            n += len(lote)
        self._pedir("POST", f"{quote(self.indice)}/_refresh")
        # Un solo segmento: así las frecuencias no dependen de cómo se repartió la carga.
        self._pedir("POST", f"{quote(self.indice)}/_forcemerge?max_num_segments=1")
        return n

    def _varias(self, cuerpos: Iterable[dict[str, Any]]) -> Iterator[Any]:
        for lote in batched(cuerpos, 200):
            texto = "".join("{}\n" + json.dumps(c) + "\n" for c in lote)
            for r in self._pedir("POST", f"{quote(self.indice)}/_msearch", texto, "application/x-ndjson")["responses"]:
                if "error" in r and r["error"]["type"] == "index_not_found_exception":
                    raise Fallo(f"No existe el índice «{self.indice}». Créalo con: atina --indice {self.indice} cargar")
                if "error" in r:
                    raise Fallo(f"OpenSearch rechazó una búsqueda: {r['error']['root_cause'][0]['reason']}")
                yield r

    def corregir(self, textos: Sequence[str]) -> list[str]:
        termino = {
            "field": "todo",
            "suggest_mode": "missing",
            "size": 5,
            "max_edits": 2,
            "prefix_length": 1,
            "min_word_length": 4,
            "accuracy": 0.66,
            "string_distance": "damerau_levenshtein",
        }
        cuerpos = ({"size": 0, "suggest": {"palabras": {"text": t, "term": termino}}} for t in textos)
        return [corregir(t, r["suggest"]["palabras"]) for t, r in zip(textos, self._varias(cuerpos), strict=True)]

    def buscar(self, textos: Sequence[str], paso: Paso, cuantos: int = 10) -> list[list[Resultado]]:
        if paso.corrige:
            textos = self.corregir(textos)
        # Los empates se deciden por la clave del producto: el orden no cambia de una carga a otra.
        orden = {"sort": [{"_score": "desc"}, {"id": "asc"}], "track_scores": True}
        cuerpos = ({"size": cuantos, "_source": ["titulo"], **orden, "query": consulta(paso, t)} for t in textos)
        return [[Resultado(h["_id"], h["_score"], h["_source"]["titulo"]) for h in r["hits"]["hits"]] for r in self._varias(cuerpos)]
