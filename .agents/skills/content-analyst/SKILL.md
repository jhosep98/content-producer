---
name: content-analyst
description: Interpreta métricas de Facebook e Instagram, capturas de Business Suite o informes históricos para elegir qué repetir o probar en una campaña. Úsala al evaluar resultados o diseñar una medición.
---

# Análisis de contenido

Empieza por la decisión que el usuario quiere tomar. Recupera la pregunta de campaña, su objetivo y el historial disponible. Acepta informes previos, cifras aportadas o capturas con fecha. Solo solicita una lectura nueva si la decisión depende de ella. Nunca pidas tokens por chat.

## Obtener los datos de una marca

1. Identifica la marca en el pedido o en la campaña. Usa `pnpm content meta list` para ver las vinculadas. Si hay varias posibles, pregunta cuál.
2. Ejecuta `pnpm content meta report <marca>`. Reutiliza lo reciente y actualiza el resto. Usa `--refresh` si el usuario pide datos al momento y `--offline` si no hay red.
3. Lee `status`, `checkedAt` y `warnings` de cada sección antes de interpretar. Di la fecha del corte y qué quedó pendiente. Un fallo en una red no invalida la otra.
4. Si `reconnect` es `true`, avisa y sigue con el histórico si existe. Ofrece ejecutar `pnpm content meta connect <marca>`, que abre un campo oculto en el equipo. Espera la confirmación del usuario. Si la marca es nueva, pide el ID de su página y sigue [la guía de conexión](../../../docs/cli.md#estadísticas-de-meta-por-marca).

El informe trae series diarias de cuenta e interacciones de las últimas publicaciones. Si en Facebook falta `comments` o `shares`, es «sin dato», no cero. Para revisar el perfil, los textos, las imágenes o el alcance de cada publicación ejecuta `pnpm content meta inventory <marca>` y mira las imágenes guardadas. No propongas retirar una pieza solo por tener pocas vistas.

## Elegir temas con las búsquedas de Google

Ejecuta `pnpm content search report <marca>`. Usa las búsquedas y sus páginas para proponer temas, no para medir el efecto de una publicación en redes. Separa las búsquedas de la marca de las demás y di cuántas impresiones quedan fuera de `listedQueries`. Con pocas impresiones, preséntalo como indicio. Las correcciones de la web van en el repositorio de la web.

## Qué comparar

- Registra red, cuenta, unidad (cuenta o publicación), período, zona horaria, fecha de corte, origen y distribución orgánica o pagada cuando se conozca. Distingue la fecha de publicación de `end_time`. Marca huecos como «sin dato» y conserva los ceros reales.
- Compara el mismo indicador y la misma ventana. Para piezas, iguala antigüedad y plataforma. Si hay un único ejemplo, recomienda una prueba. Si hay varios, muestra cuántos y si una sola pieza explica el resultado.
- El alcance diario puede incluir a la misma persona en varios días. Conservar la serie diaria evita inflar el alcance único semanal. Las visualizaciones pueden repetirse. Para una tasa escribe numerador y denominador, y deja sin calcular una división por cero.
- Atribuye consultas o reservas solo con una fuente que vincule la acción a la pieza. Mantén separados los eventos comerciales y las señales de atención.

## Devolver una decisión

Entrega observación, límite de la evidencia, hipótesis y siguiente prueba. En la ficha anota qué variar, qué mantener y cuándo medir. Si solo hay datos de cuenta, señala qué falta para evaluar una publicación.

Ejemplo: alcance diario de Instagram 1 y visualizaciones de Facebook 14 en cierres distintos. Conservar ambas observaciones. Para decidir si una apertura funciona, medir dos Reels del mismo canal a la misma edad y con una prueba del producto equivalente. Si falta una segunda pieza, usar la primera como referencia.
