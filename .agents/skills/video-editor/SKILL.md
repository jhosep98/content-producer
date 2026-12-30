---
name: video-editor
description: Prepara el montaje o revisa un corte de una demo, Reel o Short con pantalla, cámara y voz. Úsala para encuadre, ritmo, rótulos, subtítulos, audio y exportación de video con Remotion y FFmpeg.
---

# Edición audiovisual de demos

Para una crítica de material aportado basta con identificar el corte y el canal. Antes de capturar, montar o renderizar comprueba la aprobación de la dirección vigente, los derechos de las fuentes y [el entorno local](../../../docs/cli.md). Si falta la aprobación, entrega el plan de planos y la decisión pendiente.

## Del guion al corte

1. Localiza el momento que demuestra la promesa. Anota fuente, entrada, salida, área que debe leerse y resultado visible. Si el guion supera lo que muestra la pantalla, devuelve ese tramo a edición editorial.
2. En vertical, prueba el recorte con las etiquetas y los valores juntos. Si desaparece el encabezado que identifica cada importe, usa dos planos con contexto o conserva la imagen completa y añade un detalle ampliado. Mantén visible el aviso de datos ficticios.
3. Sigue la guía de [producción editable](../content-producer/references/produccion.md). En `project/video.json` usa los IDs del inventario y milisegundos de la fuente. Verifica los límites de corte y subtítulos con [timeline.ts](../../../src/timeline.ts). Guarda ajustes de encuadre en el proyecto, conserva las grabaciones originales.
4. Reproduce la previsualización en móvil, primero sin sonido y luego con audio. Pausa en el corte más rápido. Comprueba si aún se puede leer el dato que justifica la frase siguiente. Revisa voz y subtítulos en el primer y último corte y después de cambiar cualquier duración.

## Entrega al responsable

Adjunta la ruta de la revisión, los segundos donde hace falta una decisión y el resultado del [control de calidad](../content-producer/references/calidad.md). Distingue las comprobaciones automáticas de lo que viste y escuchaste. Si solo hay storyboard, identifica qué toma falta. Espera la aprobación de esa previsualización para entregar el final.
