"""Mide con todo el catálogo en español y guarda el resumen que enseña la página.

Uso: python herramientas/completa.py carpeta   (la que escribió preparar.py)
"""

from __future__ import annotations

import json
import sys
from pathlib import Path

from atina.medir import leer_busquedas, leer_productos, medir
from atina.motor import Motor

if len(sys.argv) != 2:
    sys.exit(__doc__)
datos = Path(sys.argv[1])
motor = Motor(indice="atina-completa")
salida = {"motor": f"OpenSearch {motor.version()}", "productos": motor.cargar(leer_productos(datos / "productos.jsonl"))}
for parte in ("entrenamiento", "examen"):
    busquedas = leer_busquedas(datos / f"{parte}.jsonl")
    salida[parte] = {"busquedas": len(busquedas), "pasos": medir(motor, busquedas)}
destino = Path(__file__).parent.parent / "resultados" / "completa.json"
destino.write_text(json.dumps(salida, ensure_ascii=False, indent=1) + "\n", "utf-8", newline="\n")
print(f"Listo: {destino}")
