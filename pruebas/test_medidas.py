import random
from math import log2

import pytest

from atina.medidas import aciertos, diferencia, ndcg

C = {"a": "E", "b": "S", "c": "C", "d": "I"}


def test_ndcg() -> None:
    assert ndcg("abcd", C) == 1
    assert ndcg("dx", C) == 0
    assert ndcg([], C) == 0
    assert ndcg("a", {"d": "I"}) == 0
    assert ndcg("ba", C) == pytest.approx((0.1 + 1 / log2(3)) / (1 + 0.1 / log2(3) + 0.01 / 2))


def test_solo_cuentan_los_diez_primeros() -> None:
    buenas = {str(i): "E" for i in range(30)}
    assert ndcg([str(i) for i in range(10)], buenas) == 1
    assert ndcg([*"xxxxxxxxxx", "1"], buenas) == 0
    assert aciertos([str(i) for i in range(30)], buenas) == 10


def test_nunca_sale_de_cero_a_uno() -> None:
    azar = random.Random(7)
    for _ in range(500):
        c = {str(i): azar.choice("ESCI") for i in range(20)}
        assert 0 <= ndcg(azar.sample([str(i) for i in range(40)], 10), c) <= 1


def test_diferencia() -> None:
    d = diferencia([0.0, 0.0, 0.0, 0.0], [1.0, 1.0, 1.0, 0.0])
    assert d.media == 0.75
    assert d.margen == pytest.approx(1.96 * 0.5 / 2)
    assert d.veredicto == "mejora"
    assert diferencia([1.0, 1.0, 1.0, 0.0], [0.0] * 4).veredicto == "empeora"
    assert diferencia([0.0, 1.0], [1.0, 0.0]).veredicto == "no se nota"
    assert diferencia([0.5, 0.5], [0.5, 0.5]).veredicto == "no se nota"
    for a, b in (([1.0], [1.0]), ([1.0, 2.0], [1.0])):
        with pytest.raises(ValueError):
            diferencia(a, b)
