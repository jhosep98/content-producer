# ADR-0005 · Comprobar los cambios con un hook nativo y GitHub Actions

- Estado: aceptada por el responsable.
- Fecha: 2027-01-01
- Modificada por: [ADR-0006](0006-hooks-con-husky.md), que cambia el hook nativo por husky, lint-staged y commitlint.

## Contexto

Tipos, lint, formato y pruebas unitarias existían como comandos, pero nada obligaba a ejecutarlos antes de un commit. Una persona mantiene el proyecto y las cuatro comprobaciones tardan pocos segundos. En otros proyectos del responsable se usan husky, lint-staged y commitlint.

## Decisión

Un hook `pre-commit` en `.githooks/` ejecuta `pnpm check`, `pnpm lint`, `pnpm format:check` y `pnpm test`. El script `prepare` lo activa en cada copia con `git config core.hooksPath .githooks` al ejecutar `pnpm install`. Las pruebas de integración quedan fuera porque necesitan Chromium.

GitHub Actions repite esas comprobaciones en una copia limpia, en cada push a `main` y en cada pull request. En trabajos separados ejecuta `pnpm audit`, que falla desde la gravedad alta, y gitleaks sobre todo el historial. Las acciones y la imagen van fijadas por hash y el permiso es de solo lectura. El repositorio es público, así que los equipos estándar de GitHub [no consumen cuota](https://docs.github.com/en/actions/concepts/billing-and-usage).

## Alternativas

| Opción | Por qué no |
| --- | --- |
| husky, lint-staged y commitlint | Tres dependencias y su configuración para una persona y un paquete pequeño que se comprueba entero en segundos. |
| Solo CI | Avisa después del push, cuando el commit ya es público. |
| Solo recordarlo en la documentación | Depende de la memoria de quien hace el commit. |

## Consecuencias

- Un commit con errores de tipos, lint, formato o pruebas se detiene en el equipo.
- El hook revisa los archivos del directorio de trabajo, no solo los preparados para el commit.
- El formato del mensaje de commit no se comprueba. Los secretos se buscan en el CI, y GitHub bloquea al hacer push los que reconoce.
- Un aviso nuevo en una dependencia puede hacer fallar el CI sin que cambie el código.
- Las acciones y la imagen de gitleaks se actualizan a mano.
- Se revisará si colabora otra persona, si las comprobaciones se vuelven lentas o si el repositorio pasa a privado, porque entonces consumiría cuota.
