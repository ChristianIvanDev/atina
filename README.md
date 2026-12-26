# Atina

Un buscador de productos en español hecho con OpenSearch. Cada mejora se midió contra lo que calificaron personas, y las que no ayudaron se quitaron.

[Pruébalo en la página](https://christianivandev.github.io/atina/): haces la misma búsqueda en uno recién instalado y en Atina, y ves cuántos resultados de cada uno son lo que se buscaba. También hay búsquedas donde Atina pierde.

![La misma búsqueda mal escrita en los dos buscadores](docs/demo.png)

## Qué se ganó

De cada 100 búsquedas, 31 no traían nada bueno entre los diez primeros resultados. Ahora son 22.

La nota (nDCG@10) va de 0 a 100 y premia que lo bueno salga arriba. Son 2,417 búsquedas de examen sobre 260,011 productos.

| Cambio | Nota | Diferencia | |
|---|---|---|---|
| Recién instalado | 32.3 | | |
| Ignorar acentos | 34.6 | +2.3 ± 0.4 | Mejora |
| Juntar singular y plural | 37.4 | +2.9 ± 0.5 | Mejora |
| También en palabras de cuatro letras | 37.9 | +0.4 ± 0.2 | Mejora |
| Que repetir no dé tanta ventaja | 39.7 | +1.8 ± 0.3 | Mejora |
| Buscar en la marca | 40.1 | +0.4 ± 0.3 | Mejora |
| Corregir lo mal escrito | 40.4 | +0.3 ± 0.2 | Mejora |
| Entender sinónimos | 40.5 | +0.1 ± 0.2 | No se nota |

Tres consejos comunes empeoraron la nota y quedaron fuera: quitar «de», «para» y «con» (−0.3), premiar palabras que van juntas (−0.7) y aceptar parecidos en todas las palabras (−2.9).

## Úsalo

Necesitas Python 3.12 y un OpenSearch:

```sh
docker run -p 127.0.0.1:9200:9200 -e discovery.type=single-node -e DISABLE_SECURITY_PLUGIN=true opensearchproject/opensearch:2.19.9
```

```sh
git clone https://github.com/ChristianIvanDev/atina && cd atina
pip install -e .

atina cargar                          # la muestra de 9,987 productos
atina buscar "auriculares blutetooth"
atina medir                           # compara todos los cambios
```

Con tu propio catálogo, usa dos archivos con un JSON por renglón. En `calificadas`, `E` es lo que se buscaba, `S` podría sustituirlo, `C` lo acompaña e `I` no tiene que ver:

```json
{"id": "A1", "titulo": "Silla plegable de madera", "marca": "Nogal"}
{"id": 1, "texto": "sillas plegables", "calificadas": {"A1": "E", "B7": "I"}}
```

```sh
atina --indice mitienda cargar productos.jsonl
atina --indice mitienda medir busquedas.jsonl
```

`cargar` borra el índice anterior del mismo nombre. Los análisis de texto están en `atina/indice.json`, los cambios en `atina/pasos.json` y los sinónimos en `datos/sinonimos.txt`.

## Cómo se midió

Los datos son la parte en español de [Shopping Queries](https://github.com/amazon-science/esci-data), de Amazon: búsquedas reales con productos calificados por personas. Cada cambio se eligió con 5,632 búsquedas. Las otras 2,417 quedaron apartadas para el examen, y los números de arriba son los de ese examen.

La diferencia se calcula búsqueda por búsqueda, con un margen de 95 %. Los resultados completos están en `resultados/completa.json`. Para repetirlos hay que bajar 1.2 GB:

```sh
pip install -e ".[datos]"
python herramientas/preparar.py carpeta-con-los-parquet salida
python herramientas/completa.py salida
```

La página no usa servidor. El mismo buscador está escrito en TypeScript, y una prueba compara sus puntos con los de OpenSearch en las 400 búsquedas de la muestra. Las decisiones están en [DECISIONES.md](DECISIONES.md).

## Límites

- El 54 % de los resultados del examen nunca se calificó y cuenta como malo, aunque alguno sirva. La nota permite comparar, pero no dice qué tan bueno es el buscador en total.
- Corregir palabras también falla: «pc haming» acaba en «pc harina».
- Lo que mejora en este catálogo puede empeorar en el tuyo. Mídelo con tus búsquedas.
- Solo compara palabras. Si un título no dice lo que buscas ni un sinónimo de la lista, no sale.
- El ejemplo de Docker no pide contraseña: déjalo en tu computadora.

## Pruebas

```sh
pip install -e ".[pruebas]"
ATINA_URL=http://127.0.0.1:9200 pytest
cd web && npm ci --ignore-scripts && npm test && npm run build && npm run pagina
```

Las de Python crean y reemplazan índices que empiezan con `atina-pruebas`.

El código tiene licencia MIT. Los datos de `datos/muestra` son de Amazon, con licencia Apache 2.0.
