# ADR-0002 · Guardar una autorización de Meta por marca en el llavero local

- Estado: propuesta. Implementada, pendiente de probar con una cuenta real y de la aceptación del responsable.
- Fecha: 2026-12-30

## Contexto

La primera lectura de estadísticas pedía un token en cada ejecución, lo perdía al salir y tenía los IDs de una marca en el código. El operador quiere pedir un análisis desde la conversación y usar la herramienta con varias marcas. Trabaja solo, en un escritorio Linux. Meta limita la duración de los tokens de usuario: el inicial dura poco y el ampliado suele durar unos 60 días.

## Decisión

¿Puede otra sesión analizar cualquier marca con una sola autorización y saber de qué fecha son los datos?

1. Cada marca tiene su carpeta. `brands/<marca>/meta.json` guarda los IDs públicos y `meta-history.json` los cortes. Ningún ID de marca va en el código.
2. `meta connect` recibe un token de usuario ya ampliado, verifica la página y su Instagram, informa la caducidad y guarda la credencial en Secret Service, identificada por marca, página e Instagram. El token de página se obtiene en memoria en cada consulta.
3. `meta report` reutiliza las lecturas de menos de seis horas. Repetir una consulta reemplaza el mismo cierre diario. Se conservan 90 días.
4. Si falla una red, la otra se actualiza. Si Meta revoca el acceso, se muestra el último corte con su fecha y se pide reconectar. Si cambia el Instagram vinculado, la lectura se detiene.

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

Pendiente con una cuenta real: que `connect` obtenga ambas redes, que los permisos basten para las publicaciones de Facebook, que `debug_token` acepte el propio token y que una segunda sesión lea sin pedirlo.

## Amenazas

- **Activos.** El token de usuario y el de página dan lectura a las cuentas del operador.
- **Límites.** Meta devuelve errores y enlaces de paginación que pueden contener credenciales. Los archivos de `brands/` pueden estar alterados.
- **Controles.** El token viaja por entrada estándar y nunca por argumentos, archivos o salida. Las consultas van solo a `graph.facebook.com`, sin seguir redirecciones. Los mensajes de Meta y la paginación se descartan. Los archivos locales se validan, se escriben con permisos `0600` y no se siguen enlaces simbólicos.
- **Riesgos aceptados.** `debug_token` recibe el token como parámetro de una URL HTTPS hacia Meta. Otros procesos de la misma sesión de escritorio pueden leer el llavero abierto. `disconnect` borra la copia local, no revoca el acceso en Meta.
