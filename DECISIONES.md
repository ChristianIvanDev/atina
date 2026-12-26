# Decisiones

## Primero la medida

Cambiar un buscador probando cinco búsquedas a mano engaña: siempre hay una que mejora. Aquí un cambio se queda solo si sube la nota en miles de búsquedas, más allá del margen de error.

La nota es nDCG@10 con los valores que propone quien publicó los datos: 1 para lo que se buscaba, 0.1 para un sustituto y 0.01 para un complemento.

## Un examen aparte

Ajustar y medir con las mismas búsquedas infla la nota. Todo se eligió con las de entrenamiento y el examen se corrió con la receta ya cerrada.

Se repitió dos veces por correcciones, no para elegir: los acentos escritos como carácter suelto no se encontraban, y los empates salían en distinto orden en cada carga. Las notas se movieron en centésimas de punto.

## Los sinónimos se quedaron

En el entrenamiento ayudaron. En el examen subieron 0.1, menos que su margen, así que la tabla dice «No se nota». Quitarlos después de ver el examen sería usarlo para elegir.

## Lo que trae OpenSearch para español no basta

El analizador `light_spanish` no toca palabras de menos de cinco letras: «cama» queda como «cama», pero «camas» queda como «cam». El filtro `cortas` quita la última vocal a las de cuatro.

## Repetir no debe ganar

Los vendedores escriben la misma palabra varias veces en el título. Con `k1` en 0.3, en vez de 1.2, la segunda vez casi no suma.

## Corregir solo lo que no existe

Si la palabra está en el catálogo, no se toca, aunque haya otra más común. Tampoco se tocan números ni modelos. La primera letra debe coincidir, porque buscar parecidos sin esa regla cuesta mucho más.

Aceptar parecidos en todas las palabras (`fuzziness`) fue lo que más daño hizo: también cambia las que estaban bien escritas.

## El mismo buscador dos veces

Un OpenSearch público cuesta dinero y hay que cuidarlo. La página usa una versión en TypeScript con la misma fórmula BM25, incluida la forma en que Lucene redondea el largo de cada texto.

Dos versiones pueden separarse. Por eso las respuestas de OpenSearch están guardadas en `resultados/muestra.json`: las pruebas de Python revisan que OpenSearch siga contestando eso, y las de TypeScript, que la página también. Cinco títulos con caracteres raros se separan distinto y mueven algunos puntos en milésimas.

## La muestra

Son 400 búsquedas del examen, elegidas al azar, con los productos que alguien calificó para ellas. Como faltan los demás, la nota de la muestra es más alta que la del catálogo completo. La página enseña las del catálogo completo.

Se quitaron las de adultos, tabaco y armas, porque la página es pública.
