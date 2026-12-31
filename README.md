# Content Producer

Herramienta local para preparar y revisar contenido de cualquier producto de software. Sirve para varias marcas: cada una tiene su carpeta en `brands/` y sus piezas en `campaigns/`. Ambas quedan fuera de git. Trabajas con el asistente en español. La CLI valida los archivos y produce imágenes, videos y entregas editables. Tú apruebas la dirección, revisas el resultado y eliges cuándo publicar.

## Empieza o retoma una campaña

Abre esta carpeta en Codex o Claude Code. Puedes empezar con este pedido sin instalar las herramientas de video ni iniciar sesión en Meta.

> Retoma la campaña `<id>` de `<marca>`. Lee la última dirección y sus revisiones. Dime qué está aprobado, qué afirmación podemos mostrar en pantalla y qué decisión necesitas de mí para continuar.

Para una marca nueva, copia [templates/marca](templates/marca/) en `brands/<marca>/` y complétala. Para una idea nueva, usa la [ficha de campaña](templates/campana.md). Si acabas de copiar el proyecto, puedes practicar con el [ejemplo ficticio de Nexo](docs/flujo-editorial.md#ejemplo-de-revisión).

## Elige una tarea

| Quiero… | Skill | Pedido de ejemplo |
| --- | --- | --- |
| Planear una campaña o continuar una en curso | `content-producer` | «¿Qué pieza de `<marca>` conviene preparar primero y qué falta para producirla?» |
| Escribir un guion o texto | `content-writer` | «Escribe un Reel de 25 segundos que muestre cómo exportar un informe. Marca qué se ve y qué se escucha». |
| Revisar lo escrito | `content-editor` | «Revisa si el cierre promete algo que la pantalla no demuestra. Conserva la voz de la marca». |
| Editar un video | `video-editor` | «Revisa en qué segundo se deja de leer el importe al pasar a vertical». |
| Interpretar resultados | `content-analyst` | «Analiza las redes de `<marca>`. ¿Qué cambiarías en la siguiente pieza y cómo lo medirías?» |

Puedes pedir cada tarea en lenguaje natural. Para elegir una skill en particular, usa `$content-writer` en Codex o `/content-writer` en Claude Code. [Flujo de trabajo y revisiones](docs/flujo-editorial.md)

## Preparar la CLI

Usa Node.js 24 o 26 y la versión de pnpm fijada en [package.json](package.json). Instala FFmpeg y FFprobe para trabajar con medios.

```sh
pnpm install --frozen-lockfile
pnpm content doctor
pnpm content --help
```

`doctor` muestra las herramientas detectadas. Si `static.chromium` vale `null`, ejecuta `pnpm exec playwright install chromium` antes de capturar o renderizar. La [guía de la CLI](docs/cli.md) incluye transcripción opcional y comandos de producción.

## Qué funciona hoy

El piloto con datos ficticios produjo posts, carruseles, portadas y video vertical con subtítulos. Las estadísticas de Facebook e Instagram se leen por marca: conectas una vez, la credencial queda en el llavero de Linux y pides el análisis en la conversación. Cuando Meta caduca el acceso, normalmente a los 60 días, hay que reconectar. El recorrido se probó con una cuenta real. [Cómo conectar una marca](docs/cli.md#estadísticas-de-meta-por-marca)

## Para trabajar en el proyecto

- [Idea del producto](docs/product/00-idea.md) y [plan del piloto](docs/product/01-validate.md).
- [Prioridades](ROADMAP.md) y [decisiones sobre el flujo local](docs/adr/0001-flujo-local.md).
- [Instrucciones para agentes](AGENTS.md) y [criterios de selección de skills](docs/skills.md).

Ejecuta `pnpm check`, `pnpm lint`, `pnpm format:check` y `pnpm test` antes de cerrar un cambio. `pnpm test:integration` renderiza imágenes y necesita Chromium.
