# Correcciones de persistencia

28 de diciembre de 2026 · Corpus web y Capacitor · Rama `migration/web-ts-capacitor`

**Estado del cambio.** Se ha implementado y verificado en el árbol de trabajo. La instancia compartida sigue con el esquema anterior. Las migraciones, las funciones Edge y la web están pendientes de despliegue coordinado. Las pruebas sobre la instancia compartida se limitaron a la cuenta de ensayo T4 durante esta verificación.

El [informe del 27 de diciembre](AUDITORIA_PERSISTENCIA.md) y su [matriz de navegadores](MATRIZ_NAVEGADORES.csv) describen el estado anterior. Los resultados siguientes corresponden a la corrección.

## Qué se comprobó

| Prueba | Resultado |
| --- | --- |
| TypeScript, ESLint, compilación web con configuración de prueba y de producción | Correctos |
| Vitest | 88 pruebas aprobadas en 11 archivos |
| Playwright general | 509 aprobadas, 0 fallidas, 4 omisiones previstas. Dos casos de notificaciones requieren Chromium y se omiten en Firefox y WebKit |
| Playwright de persistencia | 12 escenarios por motor en Chromium, Firefox y WebKit móvil. 36 de 36 aprobados |
| PGlite | 71 migraciones procesadas, contratos de relaciones sociales, importaciones y push aprobados. 28 de 28 comprobaciones de persistencia |
| Publicaciones | 30 ejecuciones correctas del SQL original, sin alterar los tiempos entre transiciones |
| PostgreSQL nativo desechable | Actualización desde esquema previo con datos. Dos conciliaciones seguidas sin actividad nueva. Ocho conexiones importando el mismo juego produjeron una sola alta. De ocho editores con la misma versión se aceptó uno |
| Deno | Verificación de tipos de las cuatro funciones Edge modificadas |

**Navegador con Supabase remoto.** Con la compilación local y dos pestañas autenticadas de T4, una guardó el nombre y la otra la biografía. Tras recargar se conservaron ambos cambios. Se restauró el perfil y se volvió a leer. En una reseña propia se descartó la respuesta HTTP 201 de un comentario de texto. La interfaz reconoció la confirmación, vació el borrador y tras recargar había un solo comentario. Se eliminó, se comprobó su ausencia y se cerró sesión. En Rust se abrió la reseña sin fecha y se interceptó su PATCH antes de enviarlo. La petición llevaba la versión esperada en el filtro y omitía las fechas de creación y actualización en el cuerpo. El guardado de ese caso se cubrió de forma aislada.

**Alcance de las simulaciones.** Playwright usa HTTP, WebSocket y objetos de Storage simulados. Las pruebas de PostgreSQL usan el esquema de aplicación y sustitutos de Auth y Storage. El ejecutor omite las cuatro migraciones de trabajos externos, la programación de tareas y las dependencias de webhooks no disponibles. El escenario con foto y doble pérdida de respuesta pasó en los tres motores. La nueva cola aún debe comprobarse contra Storage desplegado. No se hicieron entregas reales de push, consultas al proveedor Steam ni sincronizaciones de ofertas compartidas.

## Seguimiento de los hallazgos

| Referencia | Cambio y evidencia |
| --- | --- |
| DB01 | Cada envío lógico de comentario conserva su UUID. Ante fallo se consulta el comentario por autor, publicación e identidad. W01 y W10 cubren pérdida de confirmación y fallo adicional de lectura |
| DB02–DB04 | La base incrementa la versión técnica incluso en cambios de texto. El borrado compara las versiones vistas y revierte si aparece otra partida. La última reseña retira la entrada en la misma transacción. Una entrada heredada sin reseñas también se puede retirar. W05, W08, W12, B04–B06, B09 y B10 |
| DB05, DB15 | La decisión de importar se serializa por cuenta y juego. Hay una transacción por lote de 25 y reintento con los mismos identificadores. Se omite la actividad desde el origen. Solo se corrigen portadas vacías con URL válida de IGDB. El alta idempotente del catálogo precede al lote y puede quedar una ficha sin añadir a la biblioteca si se cancela. W03 y C01–C03 |
| DB06 | La referencia se elige por creación descendente, fechas nulas al final e ID descendente. Las horas corresponden a esa partida y los minutos de Steam quedan separados. B02, B03 y ensayo de actualización |
| DB07, DB13 | Alta con perfil automático, nombre de reserva para conflictos o ausencia de nombre y recuperación del perfil propio limitada a ID y nombre. Registro y edición comparten validación. A01–A04 y W04 |
| DB08 | La ficha de Steam permite editar y retirar la partida si el identificador de Steam corresponde al ID negativo. W02 cubre las dos acciones |
| DB09 | El perfil envía solo campos modificados y comprueba su valor inicial. Los conflictos conservan el borrador. W07, W09 y comprobación remota |
| DB10–DB12 | Estantería guarda diferencias de forma atómica. Las notas y bajas comprueban filas afectadas. Reordenar actualiza las filas existentes sin reenviar nombres y comprueba el orden anterior. W06, W11, D04 y D05 |
| DB14 | Los puestos del Hall of Fame se guardan al instante y la interfaz lo explica. Retirar el juego quita el puesto y conserva la propiedad física y las colecciones. D03 comprueba expresamente esa decisión |
| DB16 | Los eventos del mismo instante se ordenan con una secuencia. Se conserva el escenario original de reacciones e hilos |
| DB17, DB18 | Se registra la ruta antes de subir. Los disparadores registran medios desvinculados y respuestas eliminadas por cascada. Se comprueban referencias vivas antes de retirar objetos. El sondeo programado procesa hasta 25 candidatos tras 24 horas y vuelve a comprobar al cabo de una hora los que intentó retirar. E03 prueba el ciclo SQL, incluido otro propietario |
| DB19, DB20 | Steam guarda una lista estable y páginas por trabajo, filtro, cuenta y enlace. Una página y su cursor se confirman juntos. Reintentar reproduce páginas desde el inicio. Una consulta nueva tras cerrar la pestaña comienza desde cero. Desvincular limpia la presencia, invalida trabajos y retira páginas. El sondeo condiciona las escrituras al enlace leído. F01 |
| DB21 | La sincronización de ofertas conserva las ausentes hasta 24 horas tras su caducidad conocida. Solo las inserciones nuevas generan avisos. Una oferta sin fecha no se retira por mera ausencia. F02 |
| DB22 | Se comprueba la baja del token. Si falla, se guarda una huella por proyecto y propietario y se reintenta con la misma cuenta. Las pruebas unitarias y F03 comprueban cambio de cuenta y rotación |
| DB23, DB24 | Se repuso el BEGIN ausente en la migración histórica de agosto y se retiró su exclusión. El selector de estado se identifica por rol accesible durante la transición. La suite general pasó en los tres motores |
| DB25 | Se paginan partidas y elementos de colecciones. La limpieza de cascadas ya no depende de enumerar todos los comentarios desde la web. B10 retira 501 partidas. Vitest comprueba límites entre 0 y 1001 filas |
| DB26 | El simulador incluye las nuevas operaciones. CI ejecuta las regresiones SQL y web. Se añadió un flujo manual para Auth, PostgREST y Storage desechables, pendiente de ejecutar con Docker |
| DB27 | El vaciado de desarrollo usa las mismas retiradas por juego, con versión y limpieza. Una interrupción conserva los juegos ya retirados fuera de la biblioteca. Puede repetirse con los pendientes. No se vaciaron cuentas compartidas |

## Despliegue y verificación pendiente

1. Restaurar una copia de ensayo y comprobar los disparadores existentes de `auth.users`, las políticas y la versión de las tablas de Storage. Revisar la duración del bloqueo al añadir la secuencia de `activity_feed`. La secuencia no reconstruye el orden histórico exacto de empates anteriores.
2. Aplicar [las operaciones transaccionales](../../../supabase/migrations/20261227215213_transactional_library_writes.sql) y después [la recuperación de medios y Steam](../../../supabase/migrations/20261227215214_storage_and_steam_recovery.sql). El arreglo de `20260804000014` es para restauraciones lineales. No volver a ejecutar esa migración antigua sobre bases en uso.
3. Coordinar la publicación de `resolve-steam-id`, `steam-library-import`, `steam-presence-poll` y `sync-bundles` con los clientes. La consulta nueva de Steam requiere identificador de trabajo y cursor. Evitar dejar clientes antiguos importando durante el cambio y comprobar la actualización de la PWA. Confirmar que el sondeo programado de presencia está activo incluso si no hay perfiles vinculados.
4. Verificar alta y primera reseña, corte tras subir una foto, sustitución de avatar, borrado en cascada, visita tras el barrido de Storage, dos importaciones simultáneas, cambio de enlace Steam y notificaciones en dispositivo físico. Comprobar tanto las filas como los objetos. Medir tiempos de las consultas de referencias y de la gamificación antes de aumentar lotes.
5. Para datos anteriores usar [la conciliación por cuenta](../../../supabase/maintenance/reconcile_library.sql) en una copia. Dentro de una transacción, fijar `corpus.reconcile_owner` con `SET LOCAL`, ejecutar el archivo y revisar los cambios antes de revertir la prueba con `ROLLBACK`. Solo recalcula entradas que ya tienen reseña. No deduplica historiales ni borra entradas antiguas sin reseñas. No se aplicó a las cuentas compartidas.

## Cómo repetir las pruebas

Desde la raíz, con las dependencias instaladas y los navegadores de Playwright disponibles, ejecutar las dos suites de navegador de manera secuencial.

```powershell
npm.cmd run typecheck
npm.cmd run lint
npm.cmd test
npm.cmd run test:sql -- --audit
npm.cmd run test:e2e -- --workers=3
node node_modules/@playwright/test/cli.js test -c tests/audit/playwright.config.ts --workers=3
```

Para la prueba concurrente ejecutar `node tests/sql/concurrent.mjs` con `psql` en PATH e `initdb` y `pg_ctl` en PATH o en la ruta indicada por `CORPUS_PG_BIN`. El script inicializa una instancia temporal en `scratch/postgres` y la detiene al terminar.

El flujo manual [Corpus local Supabase integration](../../../.github/workflows/persistence-local.yml) inicializa un proyecto local vacío y ejecuta [el contrato HTTP](../../../tests/sql/supabase-local.mjs). No se pudo ejecutar en este equipo por falta de Docker. El flujo no necesita secretos del proyecto compartido.
