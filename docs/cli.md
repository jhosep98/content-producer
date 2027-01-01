# CLI local

Ejecuta los comandos desde la raíz de Content Producer. Usa pnpm y la versión de Node indicada en `.nvmrc`. Instala FFmpeg y FFprobe para las operaciones multimedia. Para preparar una campaña en texto puedes empezar por la [ficha editorial](../templates/campana.md).

```sh
pnpm install --frozen-lockfile
pnpm exec playwright install chromium
pnpm content doctor
```

Comprueba que el diagnóstico detecte Chromium antes de producir. Si vas a transcribir audio, prepara Python y el modelo con uv.

```sh
uv venv --python 3.12 .venv
uv pip sync --python .venv/bin/python requirements.txt
.venv/bin/python -c 'from faster_whisper.utils import download_model; download_model("base", output_dir="models/base")'
```

Las descargas son parte de la preparación. Los renders y la transcripción se ejecutan localmente. Para la transcripción proporciona la ruta del modelo local. Indica otro intérprete con `CONTENT_PRODUCER_PYTHON` si ya tienes un entorno preparado. Si Chromium no puede arrancar en una sesión restringida, usa una ejecución local autorizada y conserva el mismo flujo de archivos.

## Estadísticas de Meta por marca

Cada marca guarda su página de Facebook, su Instagram vinculado, su credencial y su historial por separado. Conecta una vez y después pide el análisis en la conversación o usa la CLI.

### Conectar una marca

Necesitas Linux con un llavero de escritorio abierto (Secret Service), `gir1.2-secret-1` y, para conectar sin terminal, `zenity`.

1. En el [Explorador de la API Graph](https://developers.facebook.com/tools/explorer/), elige la app de la marca y genera un token de usuario con `pages_show_list`, `pages_read_engagement`, `read_insights`, `instagram_basic` e `instagram_manage_insights`. La persona debe poder consultar las estadísticas de la página.
2. Abre ese token en el [depurador de tokens](https://developers.facebook.com/tools/debug/accesstoken/) y amplíalo. El token inicial dura poco. El ampliado suele durar unos 60 días.
3. Conecta la marca. El ID de página solo hace falta la primera vez.

   ```sh
   pnpm content meta connect <marca> <id-pagina>
   ```

4. Pega el token ampliado en el campo oculto. Sin terminal interactiva se abre una ventana de escritorio.

La CLI verifica la cuenta, descarga el primer corte y guarda la credencial en el llavero. Revisa `expiresAt` en la respuesta. Es la fecha límite más próxima que informa Meta, o `null` si no hay una. Si faltan menos de siete días o no se pudo comprobar, aparece un aviso en `warnings`. Si `instagramId` es `null` y la página tiene Instagram, revisa el permiso `instagram_basic`. Después borra `brands/<marca>/meta.json` y vuelve a conectar.

### Consultar y desconectar

```sh
pnpm content meta list
pnpm content meta report <marca>
pnpm content meta report <marca> --refresh
pnpm content meta report <marca> --offline
pnpm content meta inventory <marca>
pnpm content meta disconnect <marca>
```

`report` reutiliza las lecturas de menos de seis horas y actualiza el resto. `--refresh` consulta todo y `--offline` usa solo lo guardado. Incluye el alcance diario de Instagram (`reach`), las visualizaciones diarias de Facebook (`page_media_view`) de 28 días y las últimas 12 publicaciones de cada red con sus interacciones disponibles. El alcance por publicación está en `inventory`.

| Campo | Significado |
| --- | --- |
| `status` | `actualizado`, `caché` (menos de seis horas), `histórico` (último corte guardado) o `sin datos`. |
| `checkedAt` | Momento de la última lectura correcta de esa sección. |
| `end_time` | Cierre de cada intervalo diario, en UTC. |
| `warnings` | Qué sección falló y por qué. Las demás siguen siendo válidas. |
| `reconnect` | Falta la credencial, caducó o fue revocada. Repite la conexión con un token nuevo. |

El historial conserva 90 días en `brands/<marca>/meta-history.json`, sin textos de publicaciones, credenciales ni enlaces de paginación. `disconnect` borra la credencial de este equipo y conserva el historial. Para revocar el acceso, quita la app desde la configuración de Facebook.

Las publicaciones de Facebook incluyen `comments` solo si el token tiene `pages_read_user_content`. Es opcional. Si el Explorador no lo ofrece, habilítalo antes en los casos de uso de la app de Meta. Sin ese permiso el campo no aparece, lo que significa «sin dato» y no cero.

### Inventario del perfil

`inventory` lee el perfil, los textos, las imágenes y las métricas de hasta 50 publicaciones por red. Usa los mismos permisos y no modifica las cuentas. Guarda `inventario.json` y las imágenes en `brands/<marca>/inventario/<fecha>/`. Repetirlo el mismo día (UTC) actualiza esa carpeta.

Guarda todas las láminas de los álbumes y carruseles. De cada video guarda la portada y el MP4 en `videos/`. Las portadas pueden venir recortadas: revisa el video antes de juzgar el encuadre. Los Reels de Facebook aparecen en `reels`, sin métricas. `null` en una métrica significa «sin dato», y `warnings` indica qué no se pudo leer. Los enlaces firmados de las imágenes no se guardan.

## Búsquedas de Google por marca

Lee Search Console con una cuenta de servicio de solo lectura. [Decisión y riesgos](adr/0003-acceso-search-console.md)

### Conectar una marca

1. En [Google Cloud](https://console.cloud.google.com/), crea un proyecto y habilita la [API de Search Console](https://console.cloud.google.com/apis/library/searchconsole.googleapis.com).
2. En [Cuentas de servicio](https://console.cloud.google.com/iam-admin/serviceaccounts), crea una sin roles del proyecto. En su pestaña de claves, crea una de tipo JSON.
3. En [Search Console](https://search.google.com/search-console), abre Configuración, Usuarios y permisos, y añade el correo de esa cuenta con permiso Restringido. Si la conexión falla por acceso, prueba con Completo. Si Search Console no encuentra el correo de una cuenta recién creada, puede ser un fallo de Google: conserva la cuenta y reinténtalo en uno o dos días. Mientras tanto, exporta los datos desde Rendimiento.
4. Conecta la marca. Una propiedad de dominio se escribe `sc-domain:ejemplo.pe`. Una de prefijo se escribe como la URL completa, con la barra final.

   ```sh
   pnpm content search connect <marca> <propiedad> <clave.json>
   ```

5. Borra el archivo de clave descargado. La copia de trabajo queda en el llavero.

### Consultar y desconectar

```sh
pnpm content search report <marca>
pnpm content search report <marca> --refresh
pnpm content search disconnect <marca>
```

`report` guarda un corte por día (UTC) en `brands/<marca>/busquedas/<fecha>.json` y lo reutiliza hasta el día siguiente. Pide los últimos 90 días de datos definitivos: totales, serie diaria, búsquedas, páginas, combinación de ambas, países, dispositivos y sitemaps. Los días más recientes pueden faltar.

`listedQueries` suma solo las búsquedas que Google detalla. La diferencia con `totals` son búsquedas que omite, no un error. La API no ofrece los totales de indexación ni Core Web Vitals: consúltalos en la web. `disconnect` borra la clave de este equipo. Para revocar el acceso, quita el usuario en Search Console y elimina la clave en Google Cloud.

## Campaña y permisos

Puedes ensayar la validación con el piloto ficticio si existe en el equipo.

```sh
CAMPAIGN=campaigns/nexo-piloto/campaign.json
BRAND=brands/nexo-piloto/brand.json
pnpm content validate "$CAMPAIGN" "$BRAND"
```

El resultado identifica la campaña, la marca y cuántas salidas son válidas. Para trabajar en una pieza real, cambia ambas rutas por las de tu campaña antes de continuar. Elige como `ASSET` un ID del inventario de esa campaña si necesitas procesar una grabación.

Copia [templates/marca](../templates/marca/) en `brands/<marca>/` y crea `campaigns/<id>/campaign.json`. Consulta [los contratos](../src/contracts.ts) para los campos y tipos admitidos. Los identificadores usan letras minúsculas, dígitos y guiones. Las rutas son relativas al manifiesto correspondiente. Inventaría los originales bajo `sources/` y activa `packageCopy` solo para los recursos autorizados para incluirse en el paquete editable. Conserva los archivos de marca junto a su manifiesto.

## Producir por etapas

Ejecuta solo las acciones de la etapa y del formato elegido. Para la captura y la producción registra en `direction.approval` la revisión que aprobó el usuario. Para producir una previsualización registra `preview.revision` y `preview.directionRevision`. Cada aprobación identifica la revisión con `revision` y la fecha con `on` en formato AAAA-MM-DD.

```sh
pnpm content validate "$CAMPAIGN" "$BRAND"
pnpm content ingest "$CAMPAIGN" "$BRAND" "$ASSET" models/base
pnpm content capture "$CAMPAIGN" "$BRAND"
pnpm content stills "$CAMPAIGN" "$BRAND" preview
pnpm content video "$CAMPAIGN" "$BRAND" preview
```

Abre los resultados de `previews/<revisión>/` y aplica el [control de calidad](../.agents/skills/content-producer/references/calidad.md). Si hay correcciones, asigna otra revisión. Cuando el usuario confirme la versión que vio, registra `preview.approval` y genera los finales correspondientes.

```sh
pnpm content stills "$CAMPAIGN" "$BRAND" final
pnpm content video "$CAMPAIGN" "$BRAND" final
pnpm content package "$CAMPAIGN" "$BRAND"
```

Ejecuta los comandos de imagen o video cuando haya perfiles de ese tipo en el manifiesto. `ingest` produce un informe con pistas, un proxy si hay video y PCM mono si hay audio. Si se proporciona un modelo, agrega la transcripción editable y el SRT cuando existe una pista de audio. Los resultados están en `work/ingest/<asset-id>/`. Para cambios de insumo, conserva una copia del resultado anterior o usa un identificador nuevo.

## Piezas estáticas

En `project/stills.json` indica `version: 1` y `pieces` como un objeto de IDs de perfil a listas ordenadas de rutas HTML. Usa una ruta por post o portada y al menos dos por carrusel. El HTML puede ser el resultado de renderizar componentes React con `renderToStaticMarkup`. Guarda el código y la salida HTML en `project/`. Usa CSS por campaña y las variables `--brand-background`, `--brand-foreground` y `--brand-accent`. Usa `data-fit` en los bloques de texto que deban caber completos en el encuadre.

Las piezas se renderizan sin JavaScript y con recursos locales. Las rutas relativas se resuelven dentro de la campaña. Las rutas que empiezan en `/brand/` leen los recursos locales de marca. Incluye cualquier recurso de `sources/` usado por los estáticos en el inventario. Abre `review.html` para revisar las láminas juntas.

## Capturas y video

`project/capture.json` admite `version: 1`, `id`, `url` del entorno de prueba, `viewport` con `width` y `height` y una lista `states`. Cada estado tiene `id`, selector `visible` y, si necesita interacción, selectores `click` y tiempo `holdMs`. Usa un entorno de prueba con datos ficticios y acciones permitidas para la demo. El resultado incluye un WebM y PNG numerados en `work/capture/<id>/`. Revisa qué datos se muestran antes de incorporar capturas a `sources/`.

En `project/video.json`, indica `version: 1` y `variants`, un objeto que relaciona cada perfil de video con una lista `scenes`. Consulta [la línea de tiempo](../src/timeline.ts) para las opciones. Cada escena referencia `video`, `sourceInMs` y `sourceOutMs`. Puede indicar encuadre, rótulo, narración separada, audio original y subtítulos corregidos. Los segmentos llevan `startMs` y `endMs` del recurso de voz elegido. La variante puede definir zonas para texto, título, cierre y música. El motor traduce los tiempos fuente al corte y exporta MP4 y SRT por perfil.

La previsualización se genera a la resolución final. La entrega vuelve a verificar los archivos y conserva los mismos bytes aprobados. El informe combina comprobaciones técnicas con la revisión visual y auditiva descrita en [control de calidad](../.agents/skills/content-producer/references/calidad.md). El paquete queda bajo `deliveries/<revisión>/`, con medios, textos por canal, informes y editables. Los recursos con permiso limitado se referencian por ruta y se recuperan desde la carpeta autorizada antes de volver a renderizar.
