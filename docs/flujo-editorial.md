# Retomar una campaña sin reconstruir el brief

Guarda una copia de la [ficha de campaña](../templates/campana.md) en `campaigns/<id>/estado.md`. En una campaña iniciada, lee primero su dirección y los comentarios posteriores. Enlaza lo que ya está escrito. Completa las secciones a medida que haya decisiones. Para editar una frase suelta puedes trabajar en la conversación.

## Qué necesita quien sigue

| Etapa | Pregunta que debe quedar resuelta | Archivo o decisión que pasa a la siguiente etapa |
| --- | --- | --- |
| Estrategia | ¿A quién le pasa esto y qué queremos que haga? | Ficha, fuentes, indicador comercial y duda pendiente. |
| Redacción | ¿Qué podemos mostrar que justifique la promesa? | Dirección versionada con guion, plano o lámina, texto por canal y destino. |
| Edición de texto | ¿Qué frase puede inducir a error? | Texto corregido y evidencia. El responsable aprueba una revisión concreta de la dirección. |
| Producción | ¿Se entiende la demostración en el teléfono? | Proyecto editable y vista previa con identificador para revisar. |
| Entrega | ¿El responsable vio esta versión exacta? | Aprobación de la previsualización, archivos finales y control de calidad. |
| Aprendizaje | ¿Qué señal justifica el próximo cambio? | Tras la publicación manual, enlace, período, observación y una prueba para la siguiente campaña. |

Al cerrar una sesión, deja arriba de la ficha la última decisión, la próxima acción y su responsable. Al volver, verifica el estado contra la dirección y el manifiesto cuando exista. Si hay dos versiones contradictorias, señala el fragmento en conflicto y pide solo la decisión que permita continuar.

## Ejemplo de revisión

Nexo es una marca ficticia que registra gastos. En su demo se añaden dos gastos y la pantalla conserva una diferencia por revisar. Un cierre como «Tus cuentas ya cuadran» puede hacer que el usuario dé por terminada la revisión.

- **Redacción.** «Registramos los dos gastos que faltaban. Queda una diferencia por revisar».
- **Edición.** Verificar que se vean el registro de ambos gastos y el aviso pendiente. Si la toma termina antes del resultado, pedir ese plano o reducir la afirmación.
- **Montaje.** Mantener el aviso en el encuadre vertical y comprobar en el teléfono que se lea sin pausar.
- **Medición.** Para saber si la demo genera consultas, registrar el enlace publicado y el origen de la reserva cuando se conozca. El alcance de la cuenta solo indica exposición.

Usa este ejemplo para ensayar la revisión sin datos de una marca real.

## Cambios y aprobaciones

Si cambia la promesa, audiencia, concepto o alcance, presenta otra dirección. Para un ajuste de legibilidad dentro de la misma dirección, crea una nueva previsualización y pide conformidad con esa versión. Conserva la evidencia de cada decisión y usa los [campos de aprobación de la CLI](cli.md) al producir.

La ficha conserva las decisiones editoriales. El manifiesto valida las revisiones y los perfiles que consume la CLI. Mantén las notas internas fuera de `project/` porque la entrega copia esa carpeta. La estructura local se detalla en la [guía de producción](../.agents/skills/content-producer/references/produccion.md).
