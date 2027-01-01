# ADR-0006 · Usar husky, lint-staged y commitlint en los hooks

- Estado: aceptada por el responsable.
- Fecha: 2027-01-01
- Modifica: [ADR-0005](0005-controles-automaticos.md), solo en lo que respecta al hook. GitHub Actions no cambia.

## Contexto

El ADR-0005 eligió un hook nativo para no añadir dependencias. El mismo día, el responsable fijó las mismas herramientas para todos sus proyectos nuevos: Oxlint, Oxfmt, husky, lint-staged y commitlint. El hook nativo tampoco comprobaba el mensaje de commit y revisaba archivos fuera del commit.

Además, Node no respetaba la versión de `.nvmrc`: Vite+, que lo instala en el equipo del responsable, lee antes `engines.node`, y el rango elegía Node 26.

## Decisión

- `pre-commit`: lint-staged corrige lint y formato en los archivos preparados. Después se ejecutan `pnpm check` y `pnpm test` sobre todo el proyecto, porque tardan unos tres segundos y el repositorio es público.
- `commit-msg`: commitlint exige Conventional Commits.
- Node queda fijado solo en `.nvmrc`. Se quita `engines.node` de `package.json`.
- Python: Ruff revisa lint y formato de `scripts/` en el `pre-commit`, en `pnpm check:python` y en el CI. Se ejecuta con `uvx`, en la versión fijada en `ruff.toml`, `package.json` y el CI, sin instalarlo en el proyecto.

## Alternativas

| Opción | Por qué no |
| --- | --- |
| Mantener el hook nativo | Deja este proyecto distinto del resto y sin control del mensaje de commit. |
| Solo lint-staged, sin tipos ni pruebas | Los errores aparecerían en el CI, cuando el commit ya es público. |
| Pyright en los scripts | Son tres archivos sin anotaciones. Solo avisa de que no encuentra `gi`, que es un paquete del sistema. Se revisará si crece el código en Python. |

## Consecuencias

- Cuatro dependencias de desarrollo más, fijadas en versión exacta.
- El lint y el formato de un commit se corrigen solos cuando es posible.
- Commitear un cambio en Python requiere uv.
- Los tipos y las pruebas siguen leyendo el directorio de trabajo, no solo lo preparado.
- El desarrollo y el CI usan la misma versión de Node. Node 26 deja de ser una versión admitida.
