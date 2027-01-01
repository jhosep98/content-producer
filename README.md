# Content Producer

Herramienta local que ayuda a quien desarrolla software a mostrarlo en redes sin prometer más de lo que el producto hace. Un asistente de IA (Claude Code o Codex) redacta y revisa con roles definidos. Una CLI en TypeScript valida los archivos y produce imágenes, videos y entregas editables. Una persona aprueba cada paso y publica a mano.

![Dos láminas de un carrusel y una portada de Nexo, una marca ficticia, producidas con la herramienta](docs/assets/ejemplo-nexo.png)

*Piezas de Nexo, una marca ficticia, exportadas con la CLI.*

## Qué resuelve

- **Promesas comprobables.** Cada texto se contrasta con una ficha que indica qué se puede decir del producto, qué no y con qué fuente.
- **Aprobaciones por versión.** La CLI no exporta el final si la previsualización aprobada cambió.
- **Decisiones con datos.** Lee Facebook, Instagram y Search Console por marca. La lectura de Search Console aún no se ha probado con una propiedad real.
- **Credenciales fuera de los archivos.** Se guardan en el llavero de Linux. Los [ADR](docs/adr/) explican cada decisión y sus riesgos.

Está hecha con TypeScript, Zod, Playwright, Remotion, FFmpeg y Faster Whisper. Sirve para varias marcas: cada una tiene su carpeta en `brands/` y sus piezas en `campaigns/`, ambas fuera de git.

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

Usa la versión de Node.js indicada en [.nvmrc](.nvmrc) y la de pnpm fijada en [package.json](package.json). Instala FFmpeg y FFprobe para trabajar con medios.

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

Ejecuta `pnpm check`, `pnpm lint`, `pnpm format:check` y `pnpm test` antes de cerrar un cambio. Si cambias `scripts/*.py`, añade `pnpm check:python`, que requiere [uv](https://docs.astral.sh/uv/). Los hooks se activan con `pnpm install`: corrigen lint y formato de lo que se va a commitear, comprueban tipos y pruebas, y exigen [Conventional Commits](https://www.conventionalcommits.org/). GitHub Actions repite las comprobaciones en cada push a `main`. `pnpm test:integration` renderiza imágenes y necesita Chromium.

## Licencia

[MIT](LICENSE). Las dependencias conservan la suya. Remotion exige una [licencia de empresa](https://www.remotion.dev/docs/license) en algunos casos.
