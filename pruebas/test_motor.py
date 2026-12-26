import json
from pathlib import Path

import pytest

from atina.__main__ import MUESTRA, main
from atina.medir import leer_busquedas, leer_productos
from atina.motor import PASOS, Fallo, Motor, Producto, consulta, corregir, definicion
from herramientas.grabar import SALIDA, grabar


def ids(m: Motor, texto: str, paso: str) -> list[str]:
    return [r.id for r in m.buscar([texto], PASOS[paso])[0]]


def test_cada_paso_arregla_lo_suyo(tienda: Motor) -> None:
    casos = [
        ("lamina", "basico", "acentos", "3"),
        ("niños", "basico", "acentos", "7"),
        ("láminas", "acentos", "raiz", "3"),
        ("camas", "raiz", "cortas", "1"),
        ("rojo", "raiz", "cortas", "7"),
        ("spigen", "repetidas", "marca", "6"),
        ("blutetooth", "marca", "errores", "4"),
        ("celular", "errores", "sinonimos", "8"),
    ]
    for texto, antes, despues, esperado in casos:
        assert esperado not in ids(tienda, texto, antes), (texto, antes)
        assert esperado in ids(tienda, texto, despues), (texto, despues)


def test_repetir_casi_no_suma(tienda: Motor) -> None:
    ventaja = {}
    for paso in ("cortas", "repetidas"):
        puntos = {r.id: r.puntos for r in tienda.buscar(["funda"], PASOS[paso])[0]}
        ventaja[paso] = puntos["5"] / puntos["6"]
    assert ventaja["repetidas"] < 1.1 < ventaja["cortas"]


def test_no_corrige_lo_que_existe_ni_los_numeros(tienda: Motor) -> None:
    assert tienda.corregir(["spigem", "funda sony", "blutetooth y fnda", "a4x5 128x", ""]) == [
        "spigen",
        "funda sony",
        "bluetooth y funda",
        "a4x5 128x",
        "",
    ]


def test_corregir_respeta_el_resto() -> None:
    s = [
        {"text": "uno", "offset": 0, "length": 3, "options": [{"text": "unos"}]},
        {"text": "dos2", "offset": 4, "length": 4, "options": [{"text": "dos"}]},
        {"text": "tres", "offset": 9, "length": 4, "options": [{"text": "tres3"}, {"text": "treses"}]},
        {"text": "x", "offset": 14, "length": 1, "options": []},
    ]
    assert corregir("Uno dos2 tres x!", s) == "unos dos2 treses x!"


def test_la_consulta_no_interpreta_lo_que_se_escribe(tienda: Motor) -> None:
    for raro in ['"}', "*:*", "titulo:cama", "cama) OR (*", "\\", "\n", "x" * 5000]:
        for paso in PASOS.values():
            assert len(tienda.buscar([raro], paso)[0]) <= 10
    assert ids(tienda, "*", "basico") == []
    assert consulta(PASOS["marca"], "a")["bool"]["should"][1] == {"match": {"marca": {"query": "a", "boost": 0.2}}}


def test_cargar_reemplaza(url: str) -> None:
    m = Motor(url, "atina-pruebas-2")
    m.cargar([Producto("1", "uno"), Producto("2", "dos")])
    assert m.cargar([Producto("3", "tres")]) == 1
    assert ids(m, "uno dos tres", "basico") == ["3"]


def test_contesta_lo_grabado(url: str) -> None:
    """Lo que enseña la página sale de aquí: si OpenSearch cambia, hay que volver a grabar."""
    nuevo = json.loads(json.dumps(grabar(Motor(url, "atina-pruebas-3"))))
    viejo = json.loads(SALIDA.read_text("utf-8"))
    assert nuevo["pasos"] == viejo["pasos"]
    assert nuevo["corregidas"] == viejo["corregidas"]
    for paso, listas in viejo["ordenes"].items():
        for a, b in zip(listas, nuevo["ordenes"][paso], strict=True):
            assert [x[0] for x in a] == [x[0] for x in b], paso
            assert [x[1] for x in a] == pytest.approx([x[1] for x in b], abs=2e-4), paso


def test_consola(tienda: Motor, capsys: pytest.CaptureFixture[str], tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("ATINA_URL", tienda.url)
    assert main(["--indice", "atina-pruebas", "buscar", "blutetooth"]) == 0
    assert capsys.readouterr().out == "Busqué «bluetooth».\n 1. Auriculares Bluetooth inalámbricos\n"
    b = tmp_path / "b.jsonl"
    b.write_text('{"id":1,"texto":"lamina","calificadas":{"3":"E"}}\n\n{"id":2,"texto":"cama","calificadas":{"1":"E"}}\n', "utf-8")
    assert main(["--indice", "atina-pruebas", "medir", str(b), "--json"]) == 0
    filas = json.loads(capsys.readouterr().out)
    assert [f["sin_aciertos"] for f in filas[:2]] == [0.5, 0.0]
    assert filas[1]["suben"] == 1 and filas[1]["bajan"] == 0
    assert main(["--indice", "atina-pruebas", "medir", str(b)]) == 0
    assert "Ignorar acentos" in capsys.readouterr().out
    assert main(["--indice", "no-existe", "buscar", "x"]) == 1
    assert "--indice no-existe cargar" in capsys.readouterr().err
    assert main(["--indice", "atina-pruebas", "cargar", str(tmp_path / "nada.jsonl")]) == 1
    assert ids(tienda, "bluetooth", "basico") == ["4"], "un archivo que no existe no debe borrar lo que ya había"


def test_archivos_malos(tmp_path: Path) -> None:
    a = tmp_path / "a.jsonl"
    with pytest.raises(Fallo, match="No existe"):
        list(leer_productos(a))
    for texto, leer in (
        ("{", leer_productos),
        ('{"id":1}', leer_productos),
        ("[1]", leer_productos),
        ('{"id":1,"texto":"x"}', leer_busquedas),
        ('{"id":1,"texto":"x","calificadas":{"a":"Z"}}', leer_busquedas),
    ):
        a.write_text(texto, "utf-8")
        with pytest.raises(Fallo):
            list(leer(a))


def test_direcciones_malas() -> None:
    with pytest.raises(Fallo):
        Motor("file:///etc/passwd")
    with pytest.raises(Fallo):
        Motor("http://127.0.0.1:9200", "../_all")
    with pytest.raises(Fallo, match="No contesta"):
        Motor("http://127.0.0.1:9").buscar(["x"], PASOS["basico"])


def test_los_datos_cuadran() -> None:
    productos = {p.id for p in leer_productos(MUESTRA / "productos.jsonl")}
    busquedas = leer_busquedas(MUESTRA / "busquedas.jsonl")
    assert (len(productos), len(busquedas)) == (9987, 400)
    assert all(set(b.calificadas) <= productos and "E" in b.calificadas.values() for b in busquedas)
    assert all(p.contra in PASOS or p.id == "basico" for p in PASOS.values())
    assert len(definicion()["settings"]["analysis"]["filter"]["sinonimos"]["synonyms"]) == 30
