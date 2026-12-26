"""atina cargar | buscar | medir"""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

from .medir import leer_busquedas, leer_productos, medir
from .motor import DATOS, MEJOR, PASOS, Fallo, Motor

MUESTRA = DATOS / "muestra"


def _tabla(filas: list[dict[str, object]]) -> str:
    salida = [f"{'':38}{'nDCG':>7}{'buenos':>8}{'ninguno':>9}  cambio"]
    for f in filas:
        cambio = f"{f['cambio']:+.4f} ±{f['margen']:.4f}  {f['veredicto']}" if "cambio" in f else ""
        salida.append(f"{f['nombre']:38}{f['ndcg']:7.4f}{f['aciertos']:8.2f}{f['sin_aciertos']:9.1%}  {cambio}".rstrip())
    return "\n".join(salida)


def main(argv: list[str] | None = None) -> int:
    for salida in (sys.stdout, sys.stderr):
        if hasattr(salida, "reconfigure"):
            salida.reconfigure(encoding="utf-8")
    p = argparse.ArgumentParser(prog="atina", description="Un buscador de productos en español, medido paso por paso.")
    p.add_argument("--indice", default="atina", help="nombre del índice en OpenSearch")
    orden = p.add_subparsers(dest="orden", required=True)
    c = orden.add_parser("cargar", help="crea el índice; borra el anterior del mismo nombre")
    c.add_argument("productos", nargs="?", type=Path, default=MUESTRA / "productos.jsonl")
    b = orden.add_parser("buscar", help="busca y enseña los diez primeros")
    b.add_argument("texto")
    b.add_argument("--paso", choices=PASOS, default=MEJOR)
    m = orden.add_parser("medir", help="compara todos los pasos con búsquedas calificadas")
    m.add_argument("busquedas", nargs="?", type=Path, default=MUESTRA / "busquedas.jsonl")
    m.add_argument("--json", action="store_true")
    a = p.parse_args(argv)
    try:
        motor = Motor(indice=a.indice)
        if a.orden == "cargar":
            print(f"{motor.cargar(list(leer_productos(a.productos))):,} productos en «{a.indice}».")
        elif a.orden == "buscar":
            paso = PASOS[a.paso]
            if paso.corrige and (nuevo := motor.corregir([a.texto])[0]) != a.texto:
                print(f"Busqué «{nuevo}».")
            hallados = motor.buscar([a.texto], paso)[0]
            print("\n".join(f"{i:2}. {r.titulo}" for i, r in enumerate(hallados, 1)) or "Nada.")
        else:
            busquedas = leer_busquedas(a.busquedas)
            if len(busquedas) < 2:
                raise Fallo("Hacen falta al menos dos búsquedas calificadas.")
            filas = medir(motor, busquedas)
            print(json.dumps(filas, ensure_ascii=False, indent=1) if a.json else _tabla(filas))
    except Fallo as e:
        print(e, file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
