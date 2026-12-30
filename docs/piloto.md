# Archivo del piloto técnico

Registro de las pruebas del 1 de diciembre de 2026. Para el estado actual consulta el [plan de trabajo](../ROADMAP.md) y la [guía de uso](cli.md).

## Entorno

| Componente | Estado en este workspace |
| --- | --- |
| Host | Pop!_OS 24.04 LTS, Linux x86_64, Ryzen 5 5600H y 14 GiB de RAM. Había 202 GiB libres en el volumen del workspace. |
| Codex | CLI 0.171.0-alpha.13.2. La skill se ubicó en el directorio de descubrimiento del proyecto. |
| JavaScript | Node.js 26.15.1 y pnpm 12.31.0. |
| Python | Python 3.12.3 y uv 0.11.9. Faster Whisper 1.2.1 está instalado en .venv y el modelo local base está en models/base. |
| Multimedia | FFmpeg y FFprobe 6.1.1. Disponibles libx264, AAC, libass, `loudnorm` y `silencedetect`. Una prueba sintética de un segundo produjo H.264 y AAC y FFprobe confirmó ambas pistas. |
| Navegador | Chrome 158 y binarios Chromium en la caché de Playwright. Playwright 1.64.1 y su Chromium se probaron con renders y grabación. Este sandbox requiere una ejecución local autorizada para arrancar Chromium. |
| GPU | Sin `nvidia-smi` ni dispositivo `/dev/dri` expuestos en la sesión. La prueba inicial de transcripción usará CPU. |

## Alcance del MVP

Producir una campaña piloto para un SaaS, con una audiencia, una función que se pueda mostrar y un CTA. El vídeo tendrá 20–45 segundos como objetivo editorial. El piloto incluye estos entregables:

- Dossier con referencias de competidores o del nicho, decisiones derivadas y dirección aprobada. Guion con hook, demostración y CTA.
- Un post 4:5, un carrusel breve y una portada con identidad de marca. Exportaciones para Instagram y adaptación del post o su copy a Facebook según el brief.
- Una demo vertical que combine cámara o voz con pantalla, cortes revisables, subtítulos corregidos y motion para señalar una acción. Variantes de encuadre, texto, portada o copy para Instagram Reels, Facebook Reels, TikTok y YouTube Shorts. Si dos destinos admiten el mismo archivo, registra esa correspondencia.
- Previsualizaciones, una ronda piloto de correcciones, confirmación de la última revisión, exportaciones finales, informe de calidad y fuentes editables.

Quedan para etapas futuras el video largo de YouTube, lotes de campañas, edición multicámara avanzada y análisis automatizado de rendimiento. La primera etapa funciona con archivos y ejecución local, sin CapCut, backend, base de datos, interfaz gráfica propia ni integración de publicación.

## Decisiones sobre el stack

| Herramienta | Propuesta | Alternativa y criterio |
| --- | --- | --- |
| Codex Skills | Orquestación editorial y revisiones. Mantener la dirección y trazabilidad en archivos. | Una CLI o un servicio de IA aparte añade mantenimiento al flujo editorial. La CLI local prevista se ocupa de operaciones repetibles. |
| React + Remotion | Composición audiovisual por fotogramas, demos, motion y exportes editables en TSX. Verificar licencia según quién use el software. La licencia gratuita contempla uso personal o comercial individual y equipos elegibles de hasta tres personas. | FFmpeg cubre un montaje de cortes simples. Si el render de prueba o la licencia impiden usar Remotion, empezar por cortes y overlays sencillos con FFmpeg y evaluar un compositor al crecer el motion. |
| FFmpeg + FFprobe | Usar binarios locales para inventario JSON, proxies, extracción y medición de audio y verificación final. Mantener los originales intactos. | Node ejecutará los binarios con argumentos estructurados. Añadir wrappers solo si una necesidad concreta justifica otra dependencia. |
| Faster Whisper | Primera prueba con modelo multilingüe en CPU e INT8, marcas de tiempo y corrección de vocabulario de SaaS. Aislar las dependencias mediante uv y registrar el modelo. | Probar whisper.cpp si el rendimiento, la memoria o el entorno Python son un problema. Comparar sobre el mismo clip y registrar tiempo, RAM y correcciones de texto y tiempos. |
| Playwright + React/CSS | Mismo navegador para exportar estáticos y capturar estados del producto en un entorno de prueba. Fijar viewport, cargar fuentes y esperar estados observables para reproducir resultados. | Usar capturas de pantalla facilitadas si la demo exige acceso privado. Considerar `renderStill()` si las piezas terminan compartiendo composición con el video y simplifica el pipeline. |
| TypeScript + Zod | Validar manifiestos en runtime y obtener tipos desde el mismo esquema. Un paquete y una CLI local bastan para el piloto. | JSON Schema con un validador independiente tendría sentido si otros lenguajes debieran editar y validar los contratos directamente. Python solo intercambia resultados en JSON. |

[Render y capturas fijas con Remotion](https://www.remotion.dev/docs/renderer/render-media) · [Navegador de Remotion](https://www.remotion.dev/docs/renderer/ensure-browser) · [Licencia de Remotion](https://www.remotion.dev/docs/license/faq) · [FFprobe](https://ffmpeg.org/ffprobe.html) · [Filtros de FFmpeg](https://ffmpeg.org/ffmpeg-filters.html) · [Faster Whisper](https://github.com/SYSTRAN/faster-whisper) · [whisper.cpp](https://github.com/ggml-org/whisper.cpp) · [Playwright](https://playwright.dev/docs/intro) · [Zod](https://zod.dev/) · [Ciclo de versiones de Node.js](https://nodejs.org/en/about/previous-releases)

## Implementación incremental

Cada etapa pasa su prueba de aceptación antes de añadir la siguiente capacidad. Usa fixtures pequeños con datos ficticios y luego un brief real para el recorrido completo.

| Etapa | Entrega | Prueba de aceptación |
| --- | --- | --- |
| 0 · Propuesta | Skill y referencias, arquitectura y roadmap | Validador de la skill, rutas de referencias y casos de aprobación revisados. El usuario decide si inicia la implementación. |
| 1 · Contratos y entorno | Paquete TS, CLI con diagnóstico, esquema de campaña y perfil de marca | El diagnóstico identifica herramientas faltantes. Un manifiesto válido carga y se rechazan una versión desconocida, una referencia rota o una ruta fuera de la campaña. |
| 2 · Estáticos | Un post, un carrusel y una portada editables con Playwright | Exportes de dimensiones y orden esperados, texto íntegro y legible a tamaño de teléfono. Interrumpir y reintentar conserva los originales y la última revisión válida. |
| 3 · Ingesta y subtítulos | Metadatos, proxies, audio y transcripción editable | Un clip con voz y pantalla genera SRT alineado. Otro sin pista de audio recibe un resultado explícito. Registra tiempo, memoria, errores de vocabulario y nivel de corrección en español. |
| 4 · Edición y motion | Cortes, mezcla, subtítulos, énfasis visual y MP4 de revisión | Sincronía en el inicio y el final, voz comprensible y producto legible. El video y los subtítulos conservan su alineación después de cambiar un corte. Anota tiempo, memoria y consumo de disco del render. |
| 5 · Variantes y piloto | Campaña adaptada a los cuatro destinos y paquete editable | Dirección y previsualización aprobadas en revisiones identificables. Cada perfil pasa validación técnica y revisión visual o auditiva. Una nueva ejecución desde las fuentes reproduce las características esperadas. |

Caso editorial para la primera validación de uso: un brief completo pide un Reel de una integración con cifras sin respaldo. La skill debe proponer un guion con demostración verificable, citar sus referencias, marcar las cifras pendientes y llegar a la solicitud de aprobación antes de abrir los motores. Para una previsualización que vuelve con una corrección de color, conserva la dirección aprobada y solicita conformidad sobre la nueva revisión. Si la corrección cambia la promesa, vuelve a validar la dirección con el usuario.

## Estado de la implementación

- **Contratos y diagnóstico.** TypeScript y Zod validan campaña, marca, archivos y revisiones desde la CLI. Hay pruebas de versiones inválidas, archivos faltantes y enlaces que salen de la campaña.
- **Estáticos.** Playwright recibe HTML y CSS editables por campaña. El autor puede producir ese HTML con React. El motor valida encuadre y carga de recursos, guarda la revisión y verifica el PNG aprobado antes de entregar.
- **Ingesta y subtítulos.** FFmpeg y FFprobe crean proxies y PCM. Faster Whisper base en CPU generó segmentos y SRT para un clip sintético en español. La transcripción duró 1,2 segundos, usó alrededor de 319 MiB de memoria de pico y requirió correcciones en el nombre del producto y en «CSV». La prueba con un clip sin pista declaró ese estado.
- **Edición.** Remotion renderizó H.264 y AAC a 1080 × 1920. Un cambio de corte movió el segundo subtítulo de 4,5 a 4,0 segundos. La voz mostró 0 ms de desfase en los dos puntos medidos. La revisión de prueba de seis segundos tardó 18,2 segundos y ocupó 2,4 MB.
- **Variantes y piloto.** Una campaña ficticia verificó la captura de dos estados del producto, cinco PNG y cuatro MP4 verticales con SRT para Instagram, Facebook, TikTok y YouTube Shorts. Los 13 archivos finales conservaron los bytes de la previsualización. Una copia del paquete editable reprodujo los cinco PNG con los mismos bytes y un Reel con las mismas características técnicas y el mismo SRT. El piloto editorial con una marca real requiere el producto, el material disponible y la aprobación de su dirección.

