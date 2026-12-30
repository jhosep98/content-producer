# Producción editable

## Archivos y revisiones

Organiza cada campaña en `campaigns/<id>/`. Guarda el brief, la investigación y la dirección versionada junto a `sources/`, `project/`, `work/`, `previews/` y `deliveries/`. Crea cada carpeta cuando la campaña la necesite. Usa rutas relativas dentro de la campaña y conserva el vínculo entre la versión aprobada, la línea de tiempo o pieza editable y el archivo exportado. Registra dependencias, fuentes tipográficas, recursos externos y cómo repetir la exportación.

Lee los originales desde `sources/` y genera copias de trabajo en `work/`. Escribe archivos parciales en el área de trabajo y consolida las salidas cuando pasen sus comprobaciones. Mantén las entregas previas por revisión y limpia solo los derivados recuperables. Adjunta archivos utilizados con permiso de redistribución. Si una licencia limita la entrega, documenta cómo recuperar el recurso autorizado.

## Piezas estáticas

Usa componentes React y estilos CSS que compartan el perfil de marca. Define por pieza la jerarquía, proporción, encuadre y contenido. Reutiliza primitivas de composición cuando ayuden a sostener la identidad. Exporta con Playwright una vez cargadas las fuentes y decodificadas las imágenes. Entrega PNG por perfil, láminas numeradas en orden, una vista de conjunto y el código editable con sus datos.

## Grabaciones y demos

1. Inspecciona metadatos con FFprobe. Detecta orientación, pistas, desfases, tasa de cuadros variable y material sin audio. Crea proxies o normaliza a tasa constante cuando lo necesite la composición. Si cámara, voz y pantalla vienen separadas, alinea con una referencia audible o visual y comprueba la sincronía en varios puntos.
2. Transcribe el audio relevante localmente. Corrige a mano nombres, cifras, puntuación y texto técnico. Conserva segmentos con tiempo en milisegundos, vinculados al archivo fuente. Tras aprobar los cortes, traduce los tiempos al montaje y revisa subtítulos con el video. Entrega SRT editable y genera subtítulos incrustados si el perfil lo pide.
3. Guarda la edición en una línea de tiempo. Registra identificador de fuente, entrada y salida, inicio en el montaje, pista, encuadre y audio. Mide cortes y sincronía antes de renderizar. Usa FFmpeg para proxies, extracción de audio y medición. Usa Remotion para componer, animar y renderizar el montaje aprobado.
4. Para demos, describe los pasos de usuario que prueban el beneficio. Captura vistas de un entorno de prueba con Playwright o usa una grabación de pantalla aportada. Prepara los datos ficticios y espera el estado visible que quieres mostrar. Verifica iconos, campos y notificaciones antes de capturar. Añade zoom, cursor o resaltados como capas editables según el storyboard.
5. Produce una previsualización con el encuadre final y audio representativo. Revisa la cobertura visual y los cortes antes de crear las variantes finales.

[Capturas con Playwright](https://playwright.dev/docs/screenshots) · [Renderizado con Remotion](https://www.remotion.dev/docs/renderer/render-media) · [Filtros de FFmpeg](https://ffmpeg.org/ffmpeg-filters.html) · [Faster Whisper](https://github.com/SYSTRAN/faster-whisper)
