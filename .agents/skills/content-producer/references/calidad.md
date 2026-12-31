# Control de calidad

## Previsualización

Entrega imágenes en tamaño de lectura y, si hay carrusel, una vista conjunta en orden. Para video, adjunta un MP4 de revisión con el mismo encuadre y duración previstos y señala los momentos que requieren decisión. Indica versión, destino y correcciones aplicadas. Solicita conformidad antes de la exportación final.

## Validación de entrega

| Control | Evidencia esperada |
| --- | --- |
| Editorial y marca | La promesa se demuestra con el producto, el CTA tiene un destino correcto y tono, logo, fuentes y colores siguen el perfil. |
| Producto | Cada función, precio y límite figura en `producto.md`. La interfaz es una captura de la versión publicada, con sus rótulos y colores, sin pantallas dibujadas. |
| Visual y móvil | Revisión a tamaño de teléfono y en los recortes previstos. Textos y UI legibles, subtítulos dentro de la zona útil, jerarquía clara, desenlaces y portadas correctos. |
| Video y audio | FFprobe confirma contenedor, códecs, tamaño, duración, pistas y cuadros según el perfil. FFmpeg completa la decodificación y mide los niveles cuando hay audio. Una revisión de principio a fin confirma sincronía, cortes, claridad de voz y ausencia de silencios o clipping no previstos. |
| Subtítulos | Coinciden con el montaje final, conservan los nombres de marca y tienen tiempos válidos sin solapamientos no previstos. |
| Imágenes | Dimensiones, color y tamaño del archivo según el perfil. Orden correcto del carrusel, fuentes cargadas y ausencia de cortes de texto. |
| Recursos y datos | Las imágenes, tipografías y música tienen permiso de uso adecuado. Las capturas carecen de credenciales, datos de clientes y notificaciones privadas. |
| Reproducibilidad | El paquete vincula los finales con la versión aprobada, incluye fuentes editables y documenta cómo volver a renderizarlas. |

Registra qué se comprobó, sobre qué archivos y con qué resultado. Corrige antes de entregar cuando falle una prueba. Declara cualquier control que dependa de la cuenta del usuario o de una herramienta que no estuvo disponible y deja indicado qué archivo queda pendiente de ese control.
