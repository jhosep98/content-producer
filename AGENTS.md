# Content Producer · Guía para agentes

Trabaja desde `content-producer/`. Documentación, mensajes, pruebas y material editorial en español. Identificadores de código en inglés. Conserva la variante de español de cada marca. La herramienta es general: los nombres, cuentas y ejemplos de marcas reales van solo en `brands/` y `campaigns/`. En código, skills y documentación usa marcas ficticias.

## Al recibir una tarea

- Para una campaña, consulta [el flujo editorial](docs/flujo-editorial.md). Busca `campaigns/<id>/estado.md`, la dirección y la última revisión. Si faltan, usa el material que exista y deja explícito qué dato cambia la decisión. Para una corrección puntual, limita la intervención al texto solicitado.
- Abre `.agents/skills/<rol>/SKILL.md` para el pedido actual. `content-producer` coordina, `content-writer` redacta, `content-editor` contrasta el borrador, `video-editor` prepara el montaje y `content-analyst` interpreta resultados. [Criterios y casos de prueba](docs/skills.md).
- La evidencia existente permite avanzar en el trabajo editorial. Para leer estadísticas usa `pnpm content meta report <marca>`. Ejecuta `meta connect` solo si el usuario lo pide: el token se pega en una terminal o ventana local. Nunca pidas tokens por chat. Omite credenciales, datos de clientes y enlaces de paginación en ejemplos, registros, memoria y archivos compartidos.
- Distingue borradores, aprobaciones y publicación. Solo registra la aprobación que el usuario dio para esa revisión. Antes de producir comprueba `direction.approval`. Para el final y el paquete exige `preview.approval` vigente. Publicación manual a cargo del usuario.
- Respeta `sources/`, las revisiones anteriores y el material privado de `brands/` y `campaigns/`. Usa datos ficticios en pruebas y ejemplos. El paquete incluye todo `project/`. Revisa los derechos de sus archivos.

## Al cambiar la herramienta

- Usa siempre pnpm. Node 24 o 26 ejecuta TypeScript directamente. Conserva imports con extensión, Zod para contratos y el flujo local. Consulta [el ADR local](docs/adr/0001-flujo-local.md) antes de añadir servicios y [el de Meta](docs/adr/0002-acceso-meta.md) antes de tocar credenciales.
- `src/cli.ts` define comandos, `src/contracts.ts` los manifiestos y `src/revisions.ts` las condiciones de salida. `src/stills.ts`, `src/video.ts` y `src/delivery.ts` comprueban la integridad de los finales. `src/meta.ts` consulta Graph API, `src/meta-report.ts` combina cortes, `src/meta-local.ts` resuelve los comandos por marca y `src/meta-keyring.ts` usa el llavero mediante `scripts/meta_keyring.py`. Ningún ID de marca va en el código. `scripts/transcribe.py` usa el entorno opcional de Whisper.
- Al cambiar comandos, actualiza [la guía de la CLI](docs/cli.md). Si cambia el flujo, actualiza la skill correspondiente en `.agents/skills/`. Claude comparte estos archivos mediante enlaces en `.claude/skills/`.
- Ejecuta `pnpm check`, `pnpm lint`, `pnpm format:check` y `pnpm test` para cambios de código. Si cambias imágenes o revisiones, añade `pnpm test:integration` con Chromium disponible. Comprueba enlaces y ejemplos al cambiar documentación. Informa qué controles manuales quedan pendientes.

## Reglas generales

Resumen de las reglas globales de jm-kit para los agentes que no las cargan, como Codex. Si algo de este archivo las contradice, manda este archivo.

- **Forma de trabajo.** Di qué estás suponiendo y pregunta si el pedido admite más de una lectura. Escribe el mínimo código necesario y toca solo lo que pide la tarea. Menciona los problemas ajenos sin corregirlos. Comprueba el resultado antes de darlo por terminado.
- **Terminal.** La shell es zsh: pon entre comillas los patrones y comodines. Busca y lee con `rg`, `jq` o las herramientas de archivos, y edita con las de edición. Usa Python solo para procesar datos, nunca para buscar o editar.
- **Git.** Haz commit solo cuando se pida. Nunca ejecutes `push`, `pull` o `fetch` sin aprobación explícita, ni uses `--no-verify`. Usa Conventional Commits en inglés y en una línea, `type(scope): summary`, sin `Co-Authored-By` ni otra atribución.
- **Dependencias.** Pregunta antes de añadir, quitar o actualizar una. Usa versiones exactas, sin `^` ni `~`.
- **Archivos y datos.** No leas, muestres ni modifiques archivos `.env`, salvo `.env.example`. No borres archivos que no creaste en la tarea sin aprobación. No edites resultados generados como `node_modules/`, `previews/` o `deliveries/`.
- **Comentarios.** Solo para una regla o un límite que el código no deja ver, en una línea y sin citar otros archivos ni tickets.
- **Pruebas.** Cubre comportamientos que alguien pueda romper, uno por prueba, sin perseguir cobertura. Separa preparación, acción y comprobación. Simula solo lo externo.
