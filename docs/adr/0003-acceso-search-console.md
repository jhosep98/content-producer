# ADR-0003 · Leer Search Console con una cuenta de servicio por marca

- Estado: propuesta. Implementada, pendiente de probar con una propiedad real y de la aceptación del responsable.
- Fecha: 2026-12-30

## Contexto

Las búsquedas de Google ayudan a elegir temas. Hoy se copian a mano desde la web. Se quiere leerlas por marca, junto a las estadísticas de Meta, sin volver a autorizar cada semana.

## Decisión

1. Cada marca usa una cuenta de servicio con permiso de lectura en su propiedad. La CLI pide solo el alcance `webmasters.readonly`.
2. `search connect` lee el archivo de clave, comprueba el acceso y la guarda en Secret Service. El usuario borra el archivo.
3. `search report` guarda un corte por día en `brands/<marca>/busquedas/`.
4. La firma usa `node:crypto`. No se añaden dependencias.

## Alternativas

| Opción | Por qué no |
| --- | --- |
| OAuth con la cuenta personal | En modo de prueba, el permiso caduca a los 7 días. Publicar la app añade configuración. Es la alternativa si no se admite la cuenta de servicio. |
| Exportar desde la web | Repite trabajo manual. Sigue como respaldo. |
| Exportación a BigQuery | Exige más infraestructura para pocas filas. |

## Consecuencias

- La clave no caduca sola por defecto: hay que revocarla si el equipo se pierde.
- Google documenta una cuenta de servicio como propietaria en la [API de indexación](https://developers.google.com/search/apis/indexing-api/v3/prereqs), no de forma expresa para esta API. Falta confirmar que baste el permiso Restringido.
- Las organizaciones de Google Cloud creadas desde el 3 de mayo de 2024 [bloquean por defecto la creación de claves](https://docs.cloud.google.com/resource-manager/docs/organization-policy/restricting-service-accounts).

## Amenazas

- **Activos.** La clave permite leer los datos de búsqueda de la propiedad.
- **Controles.** Cuenta sin roles en el proyecto. La clave pasa por entrada estándar al llavero y nunca se muestra. Las consultas van a direcciones fijas de Google, sin seguir redirecciones ni usar las del archivo. Los mensajes de error de Google se descartan.
- **Riesgos aceptados.** El archivo descargado queda en disco hasta que el usuario lo borre. Otros procesos de la sesión pueden leer el llavero abierto.
