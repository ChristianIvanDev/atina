"""Saca los datos en español de «Shopping Queries» (Amazon, Apache-2.0) y aparta la muestra que se publica.

Uso: python herramientas/preparar.py carpeta-con-los-parquet carpeta-de-salida
Los archivos están en https://github.com/amazon-science/esci-data (Git LFS, 1.2 GB).
"""

from __future__ import annotations

import hashlib
import json
import re
import sys
from collections.abc import Iterable
from pathlib import Path
from typing import Any

import pyarrow.dataset as ds  # type: ignore[import-untyped]
import pyarrow.parquet as pq  # type: ignore[import-untyped]

EN_MUESTRA = 400
# La muestra se ve en una página pública: fuera lo de adultos, tabaco y armas.
FUERA = re.compile(
    r"sex|er[oó]tic|porn|vibrador|dildo|consolador|lubricante|cond[oó]n|preservativo|masturb|lencer[ií]a|lancer[ií]a|tanga|bondage|"
    r"fetich|satisfyer|succionador|anal\b|pene\b|vagina|desnud|marihuana|cannabis|cbd\b|cogollo|grinder|vaper|cigarr|tabaco|"
    r"pistola|navaja|machete|catana|cuchillo|puñal|balines|airsoft|hitler|nazi|embarazo|ovulaci|nude|naked|adult toy",
    re.I,
)


def escribir(archivo: Path, renglones: Iterable[dict[str, Any]]) -> None:
    with archivo.open("w", encoding="utf-8", newline="\n") as f:
        f.writelines(json.dumps(r, ensure_ascii=False, separators=(",", ":")) + "\n" for r in renglones)


def al_azar(clave: object) -> bytes:
    return hashlib.sha256(str(clave).encode()).digest()


def main(origen: Path, salida: Path, muestra: Path) -> None:
    filas = pq.read_table(
        origen / "examples.parquet",
        columns=["query", "query_id", "product_id", "esci_label", "split"],
        filters=[("product_locale", "=", "es"), ("small_version", "=", 1)],
    ).to_pylist()
    partes: dict[str, dict[int, dict[str, Any]]] = {"train": {}, "test": {}}
    for f in filas:
        b = partes[f["split"]].setdefault(f["query_id"], {"id": f["query_id"], "texto": f["query"], "calificadas": {}})
        b["calificadas"][f["product_id"]] = f["esci_label"]
    escribir(salida / "entrenamiento.jsonl", partes["train"].values())
    escribir(salida / "examen.jsonl", partes["test"].values())

    productos: dict[str, dict[str, Any]] = {}
    lector = ds.dataset(origen / "products.parquet").scanner(
        columns=["product_id", "product_title", "product_brand"],
        filter=ds.field("product_locale") == "es",
        use_threads=False,
    )
    for lote in lector.to_batches():
        for p in lote.to_pylist():
            productos[p["product_id"]] = {"id": p["product_id"], "titulo": p["product_title"] or "", "marca": p["product_brand"] or ""}
    escribir(salida / "productos.jsonl", productos.values())

    elegidas: list[dict[str, Any]] = []
    for b in sorted(partes["test"].values(), key=lambda b: al_azar(b["id"])):
        textos = [b["texto"], *(productos[p]["titulo"] for p in b["calificadas"])]
        if len(elegidas) < EN_MUESTRA and "E" in b["calificadas"].values() and not any(FUERA.search(t) for t in textos):
            elegidas.append(b)
    escribir(muestra / "busquedas.jsonl", sorted(elegidas, key=lambda b: b["id"]))
    usados = {p for b in elegidas for p in b["calificadas"]}
    escribir(muestra / "productos.jsonl", (productos[p] for p in sorted(usados)))
    print(f"{len(productos)} productos, {len(partes['train'])} búsquedas de entrenamiento y {len(partes['test'])} de examen.")
    print(f"Muestra: {len(elegidas)} búsquedas y {len(usados)} productos.")


if __name__ == "__main__":
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    main(Path(sys.argv[1]), Path(sys.argv[2]), Path(__file__).parent.parent / "datos" / "muestra")
