# ADR-0004 · Mantener `node:test` para las pruebas

- Estado: aceptada por el responsable.
- Fecha: 2026-12-31

## Contexto

Las pruebas unitarias y de integración usan el ejecutor incluido en Node. Vitest es la opción habitual en otros proyectos del responsable y se valoró cambiar.

## Decisión

Mantener `node:test`. Node 24 y 26 ejecutan TypeScript directamente, así que las pruebas corren igual que la CLI, sin transformación ni dependencias añadidas.

Las pruebas se quedan en `test/`, separadas de `src/`: son pocas y varias cubren más de un módulo.

## Alternativas

| Opción | Por qué no |
| --- | --- |
| Vitest | Añade una dependencia y su configuración, y obliga a migrar las pruebas, sin resolver un problema actual. |

## Consecuencias

- `pnpm test` y `pnpm test:integration` no cambian.
- Se revisará si hacen falta pruebas de componentes en navegador o simulaciones de módulos que `node:test` no cubra bien.
