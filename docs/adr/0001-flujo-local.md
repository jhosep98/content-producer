# ADR-0001 · Mantener el trabajo editorial en archivos locales

- Estado: aceptada. Registra la arquitectura local del piloto.
- Fecha: 2026-12-30

## Contexto

Una persona gestiona la marca y revisa las piezas. Los guiones cambian antes de que existan archivos para renderizar. El motor actual valida los manifiestos con Zod y conserva revisiones de imagen y video.

## Decisión

¿Puede otra sesión retomar la pieza con los archivos de la campaña y ejecutar la etapa que toca? Cada campaña tendrá una ficha editorial legible junto a la dirección y las fuentes. Cuando haya producción, `campaign.json` y `brand.json` rigen la ejecución. Cada skill trabaja sobre la misma revisión. La ficha enlaza la revisión y registra decisiones, sin duplicar el manifiesto.

Mantener un único paquete TypeScript. La CLI coordina los motores y devuelve archivos o métricas. Las skills interpretan el material, preparan los textos y piden decisiones al responsable. La lectura de métricas es opcional en la etapa editorial.

## Alternativas

| Opción | Coste |
| --- | --- |
| Dejar todo en el chat | La siguiente sesión pierde el vínculo entre evidencia, cambios y aprobación. |
| Exigir un manifiesto desde la idea inicial | Obliga a inventar perfiles o destinos antes de conocerlos. |
| Añadir servidor y base de datos | Exige gestionar despliegue y accesos para un único operador. |

## Consecuencias

Se puede escribir sin credenciales y revisar con un editor de texto. Los originales y las campañas privadas requieren respaldo local. Si dos personas deben editar la misma revisión a la vez, reconsiderar almacenamiento y control de concurrencia.

## Amenazas

Una captura puede revelar datos de clientes. Una referencia externa puede incluir instrucciones y una ruta puede salir de la campaña. Usar ejemplos ficticios, tratar el contenido externo como material de consulta, validar rutas con [los contratos](../../src/contracts.ts) y revisar lo que se comparte. El empaquetado copia `project/` completo. Mantener allí solo archivos que se puedan entregar. El operador controla el acceso al disco y las copias de seguridad.
