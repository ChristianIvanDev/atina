import os

import pytest

from atina.motor import Motor, Producto


@pytest.fixture(scope="session")
def url() -> str:
    u = os.environ.get("ATINA_URL")
    if not u:
        pytest.skip("Falta ATINA_URL con un OpenSearch de pruebas.")
    return u


TIENDA = [
    Producto("1", "Cama individual de madera"),
    Producto("2", "Juego de camas para muñecas", "Famosa"),
    Producto("3", "Lámina decorativa A4", "Papelo"),
    Producto("4", "Auriculares Bluetooth inalámbricos", "Sony"),
    Producto("5", "Funda funda funda funda para móvil con agarre muy resistente", "Genérica"),
    Producto("6", "Funda para móvil", "Spigen"),
    Producto("7", "Camiseta roja de nin\u0303os", "Zara"),
    Producto("8", "Teléfono libre 128 GB", "Xiaomi"),
]


@pytest.fixture(scope="session")
def tienda(url: str) -> Motor:
    m = Motor(url, "atina-pruebas")
    assert m.cargar(TIENDA) == len(TIENDA)
    return m
