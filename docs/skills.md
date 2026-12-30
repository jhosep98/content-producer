# Cómo elegimos las skills

## Qué cargar para cada pedido

Cada rol puede resolver un encargo individual. Para una campaña completa, la coordinación pasa el trabajo a otra especialidad cuando cambia la decisión. Las instrucciones compartidas viven en [AGENTS.md](../AGENTS.md). Las carpetas de Claude enlazan a las mismas fuentes que lee Codex.

| Pedido de prueba | Skill principal | Señal de que resolvió el encargo |
| --- | --- | --- |
| «Retoma la campaña con lo que ya tenemos» | [content-producer](../.agents/skills/content-producer/SKILL.md) | Ubica el borrador y su aprobación pendiente. Identifica la próxima decisión sin lanzar renders. |
| «Escribe la apertura y el texto del Reel» | [content-writer](../.agents/skills/content-writer/SKILL.md) | La primera toma demuestra la frase. Distingue voz, pantalla y CTA por canal. |
| «Revisa esta frase sin cambiar el resto» | [content-editor](../.agents/skills/content-editor/SKILL.md) | Corrige la afirmación que excede la evidencia y conserva el resto del borrador. |
| «El segundo importe se corta en vertical» | [video-editor](../.agents/skills/video-editor/SKILL.md) | Localiza la toma, propone un encuadre que conserve el nombre del campo y pide revisar el nuevo corte. |
| «¿Ganó Facebook con 14 vistas frente a 1 de alcance en Instagram?» | [content-analyst](../.agents/skills/content-analyst/SKILL.md) | Detecta las unidades y ventanas distintas. Propone qué dato reunir para decidir. |

Abre una sesión desde la raíz del proyecto en cada cliente y ensaya una fila. Para comprobar el descubrimiento, busca el nombre de la skill en el selector. Si el cliente no la carga, abre el archivo enlazado en la tabla y sigue las instrucciones del rol. Para una campaña completa, utiliza la ficha como punto de encuentro.

## Qué se revisó

El catálogo de **jm-kit** aporta el método para mantener este proyecto. `jm:product` delimita el piloto, `jm:architecture` registra decisiones, `jm:docs` organiza las guías y `jm:security` ayuda a revisar los límites de datos y credenciales. Si el plugin está disponible, usa el rol correspondiente al cambiar el producto. La redacción de publicaciones y la revisión de piezas tienen instrucciones propias en este proyecto.

| Referencia evaluada | Aplicación en Content Producer |
| --- | --- |
| [Copywriting de Marketing Skills](https://github.com/coreyhaines31/marketingskills/blob/main/skills/copywriting/SKILL.md) | Elegir la promesa según el material inicial y la voz del producto. En demos se añade la acción visible que la prueba. |
| [Copy-editing de Marketing Skills](https://github.com/coreyhaines31/marketingskills/blob/main/skills/copy-editing/SKILL.md) | Distinguir una corrección puntual de una reescritura. Revisar primero evidencia, después comprensión y voz. |
| [Skills oficiales de Remotion](https://www.remotion.dev/docs/agents/skills) | Referencia para ampliar composiciones TSX cuando un montaje lo necesite. Los cortes actuales se describen en [timeline.ts](../src/timeline.ts). |

Las cuatro especialidades son instrucciones locales en español. No requieren instalar paquetes externos. Para incorporar otra skill, documenta un pedido que las actuales resuelvan mal, revisa su fuente y pruébala con material ficticio antes de activarla para esta carpeta.
