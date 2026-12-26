"""Guarda lo que contestó OpenSearch con la muestra: la página debe contestar lo mismo.

Uso: python herramientas/grabar.py [resultados/muestra.json]
"""

from __future__ import annotations

import json
import sys
from pathlib import Path
from typing import Any

from atina.__main__ import MUESTRA
from atina.medir import leer_busquedas, leer_productos, medir
from atina.motor import PASOS, Motor

SALIDA = Path(__file__).parent.parent / "resultados" / "muestra.json"


def grabar(motor: Motor) -> dict[str, Any]:
    productos = list(leer_productos(MUESTRA / "productos.jsonl"))
    busquedas = leer_busquedas(MUESTRA / "busquedas.jsonl")
    lugar = {p.id: i for i, p in enumerate(productos)}
    motor.cargar(productos)
    textos = [b.texto for b in busquedas]
    corregidas = motor.corregir(textos)
    return {
        "pasos": medir(motor, busquedas),
        "corregidas": {str(b.id): c for b, c in zip(busquedas, corregidas, strict=True) if c != b.texto},
        # Por búsqueda, los diez primeros: [lugar del producto en la muestra, puntos].
        "ordenes": {
            p.id: [[[lugar[r.id], round(r.puntos, 4)] for r in rs] for rs in motor.buscar(textos, p)]
            for p in PASOS.values()
            if not p.difusa
        },
    }


if __name__ == "__main__":
    destino = Path(sys.argv[1]) if len(sys.argv) > 1 else SALIDA
    destino.write_text(
        json.dumps(grabar(Motor(indice="atina-muestra")), ensure_ascii=False, separators=(",", ":")) + "\n", "utf-8", newline="\n"
    )
    print(f"Listo: {destino}")
