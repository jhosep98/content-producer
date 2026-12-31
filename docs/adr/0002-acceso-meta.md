# ADR-0002 · Guardar una autorización de Meta por marca en el llavero local

- Estado: aceptada el 2026-12-31. Probada con una cuenta real.
- Fecha: 2026-12-30

## Contexto

La primera lectura de estadísticas pedía un token en cada ejecución, lo perdía al salir y tenía los IDs de una marca en el código. El operador quiere pedir un análisis desde la conversación y usar la herramienta con varias marcas. Trabaja solo, en un escritorio Linux. Meta limita la duración de los tokens de usuario: el inicial dura poco y el ampliado suele durar unos 60 días.

## Decisión

¿Puede otra sesión analizar cualquier marca con una sola autorización y saber de qué fecha son los datos?

1. Cada marca tiene su carpeta. `brands/<marca>/meta.json` guarda los IDs públicos y `meta-history.json` los cortes. Ningún ID de marca va en el código.
2. `meta connect` recibe un token de usuario ya ampliado, verifica la página y su Instagram, informa la caducidad y guarda la credencial en Secret Service, identificada por marca, página e Instagram. El token de página se obtiene en memoria en cada consulta.
3. `meta report` reutiliza las lecturas de menos de seis horas. Repetir una consulta reemplaza el mismo cierre diario. Se conservan 90 días.
4. `meta inventory` guarda una copia local fechada del perfil y las publicaciones, con textos e imágenes. Es una lectura a pedido, separada del historial.
5. Si falla una red, la otra se actualiza. Si Meta revoca el acceso, se muestra el último corte con su fecha y se pide reconectar. Si cambia el Instagram vinculado, la lectura se detiene.

## Alternativas

| Opción | Por qué no |
| --- | --- |
| Pegar un token por consulta | Repite el trabajo manual y pierde el historial. |
| Exportar desde Business Suite | Sigue disponible como respaldo. No permite pedir el análisis directamente. |
| Guardar el token en `.env` | Queda en texto plano junto al proyecto y puede acabar en una copia o entrega. |
| Ampliar el token desde la CLI | Exige custodiar también el secreto de la app. El depurador de Meta lo hace con un clic cada 60 días. |
| Token de usuario del sistema | Puede no caducar, pero requiere configurar la empresa en Meta. Queda sin probar. Reconsiderarlo si reconectar varias marcas resulta pesado. |
| Servicio remoto programado | Requiere custodiar secretos en otro entorno. Revisar si hacen falta lecturas con el equipo apagado. |

## Consecuencias

- Más fácil: analizar una marca desde cualquier sesión y añadir otra sin tocar el código.
- Coste aceptado: reconectar cada marca cuando caduque el token. Solo funciona en Linux con una sesión de escritorio abierta.
- Revisar la decisión si se usa otro sistema operativo, si hay varios operadores o si se necesita una agenda automática.

Comprobado con una cuenta real el 2026-12-30: `connect` obtiene ambas redes, `debug_token` acepta el propio token y otro proceso lee sin pedirlo. El conteo de comentarios de Facebook exige `pages_read_user_content`, por lo que se trata como opcional. Con un token ampliado, `expiresAt` quedó a 90 días.

## Amenazas

- **Activos.** El token de usuario y el de página dan lectura a las cuentas del operador.
- **Límites.** Meta devuelve errores y enlaces de paginación que pueden contener credenciales. Los archivos de `brands/` pueden estar alterados.
- **Controles.** El token viaja por entrada estándar y nunca por argumentos, archivos o salida. Las consultas con credencial van solo a `graph.facebook.com`, sin seguir redirecciones. Las imágenes se descargan sin credencial y solo desde los dominios de contenido de Meta. Los mensajes de Meta y la paginación se descartan. Los archivos locales se validan, se escriben con permisos `0600` y no se siguen enlaces simbólicos.
- **Riesgos aceptados.** `debug_token` recibe el token como parámetro de una URL HTTPS hacia Meta. Otros procesos de la misma sesión de escritorio pueden leer el llavero abierto. `disconnect` borra la copia local, no revoca el acceso en Meta.
