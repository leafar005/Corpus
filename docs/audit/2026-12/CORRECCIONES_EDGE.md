# Contratos Edge, Steam y catálogo

Cambios del 29 de diciembre de 2026 para C09–C11 y C13–C18. El código y las pruebas están preparados en el repositorio. La disponibilidad de las funciones, las extensiones y los secretos en cada instancia requiere comprobación en ensayo.

## Orden de transición

1. Usar primero una copia desechable del esquema, con proveedores y receptor push simulados. Conservar una copia recuperable y anotar qué versiones SQL contiene. Revisar la rotación de claves antiguas antes de habilitar tráfico.
2. En la copia vacía, comprobar que Supabase admite pg_cron, pg_net, pg_trgm y Vault. En una actualización, verificar los trabajos y webhooks existentes y sus propietarios. Pausar los productores antiguos mientras se coordinan cambios. Eliminar desde el panel únicamente las suscripciones duplicadas que se hayan identificado y aprobado.
3. Aplicar las migraciones pendientes en orden en el ensayo. La versión `20261229132000_secure_edge_contracts.sql` reconcilia los cinco nombres de trabajo, establece los permisos y conserva las páginas de importación confirmadas. En restauraciones limpias, la baseline es SQL puro y los archivos históricos de programación conservan su versión sin lanzar HTTP. Las funciones antiguas de webhook son opcionales. En bases ya migradas no se repiten los archivos antiguos ni se modifica el historial.
4. Publicar en el ensayo todos los receptores y consumidores de cuota junto a `ensure-catalog` y la nueva web. La transición requiere una ventana sin escrituras de versiones incompatibles. Mantener el cliente Flutter en solo lectura y solicitar actualización antes de importar. Una solicitud anterior sin trabajo ni cursor obtiene HTTP 426 antes de consultar Steam. No continuar una página con otro usuario, vínculo o mínimo de minutos. El ID de Steam se resuelve en servidor como perfil público y no acredita propiedad de esa cuenta externa.
5. Comprobar la configuración de cada función en [config.toml](../../../supabase/config.toml). Los seis receptores internos validan en código la credencial de cron o de webhook. El catálogo admite consultas de invitados a través de `igdb-proxy`, con cuota y comprobación de sesión para modificar una ficha. Las otras once funciones exigen un JWT en la pasarela y comprueban los permisos del llamante. Verificar los valores efectivos de `verify_jwt` tras desplegar, ya que las funciones existentes pueden conservar la configuración anterior. Consultar [autenticación de funciones](https://supabase.com/docs/guides/functions/auth) y [programación con Vault](https://supabase.com/docs/guides/functions/schedule-functions).
6. Si falla la prueba, pausar los productores y las nuevas escrituras. Conservar páginas, registros y versiones de reseñas. No restaurar permisos generales de edición de catálogo, perfil o reseñas para habilitar clientes antiguos. Recuperar en copia aislada y ensayar una corrección hacia delante antes de reabrir el acceso.

| Valor de Vault | Uso y correspondencia en Edge |
|---|---|
| `project_url` | Origen HTTPS del proyecto de ensayo con dominio estándar de Supabase. Se rechazan rutas, puertos y hosts externos. |
| `cron_secret` | Debe coincidir con `CRON_SECRET` de `steam-presence-poll`, `sync-bundles`, `fetch-stash-feed` y `notify-bundle-expiring`. |
| `webhook_secret` | Debe coincidir con `WEBHOOK_SECRET` de `notify-comment` y `notify-friend-activity`. Usar un valor distinto del secreto de cron. |

El despachador devuelve NULL sin encolar mensajes si falta configuración. Comprobar el resultado de cada programa en `cron.job_run_details`, correlacionar el identificador de petición con la respuesta en `net._http_response` y verificar el efecto en el receptor de prueba. No copiar cabeceras, cuerpos privados ni credenciales. La purga de las 03:00 UTC respeta las mismas 24 horas de retención que la fusión y conserva ofertas sin fecha.

## Contratos y límites

- La web envía grupos de hasta 25 identificadores a `ensure-catalog`. Las fichas ausentes se resuelven desde IGDB. Una página Steam confirmada por el servicio puede aportar un juego con identificador negativo. El lote SQL comprueba propietario, trabajo completado, vínculo, juego y aplicación. Los clientes carecen de escritura directa en `games`.
- El enriquecimiento lee primero la copia de hasta 30 días. Usa el título del catálogo o resuelve el identificador con IGDB cuando falta la fila. Ignora títulos y slugs del navegador, verifica el título de la respuesta y conserva la copia anterior ante error, respuesta vacía, cambio de HTML, discrepancia o falta de cuota. Antes de abrir el servicio, contrastar las fichas históricas de procedencia incierta con el proveedor. No se purgan automáticamente datos existentes.
- El perfil permite editar nombre, presentación, biografía, imágenes, plataformas y marca de lectura. Solo el servidor enlaza y retira Steam. El cambio de vínculo invalida trabajos previos y limpia presencia mediante el disparador existente.
- Ambos webhooks validan la cabecera incluso con configuración ausente, releen el evento y reservan su identificador de forma única antes de enviar. Se ignoran eventos de más de una hora. Los recibos se retienen 48 horas como mínimo. La semántica es de **un intento como máximo**. Una caída tras la reserva puede perder el aviso. Verificar el efecto antes de cualquier reenvío manual.
- Los presupuestos iniciales de la tabla son decisiones de configuración para el ensayo. Medir llamadas, aciertos de caché, latencia y respuestas 429 antes de ajustarlos. Un 429 de estos proveedores registra una pausa compartida de entre 60 segundos y 24 horas. Los trabajos de sincronización masiva y el sondeo conservan sus propios límites operativos.

| Salidas por minuto | Por usuario | Compartidas |
|---|---:|---:|
| IGDB del proxy y del catálogo | 60 por usuario o IP del proxy, 60 de resolución autenticada | 180 |
| Metacritic | 12 | 48 |
| Duración de | 12 | 48 |
| Stash | 10 | 20, incluido el trabajo de feed |
| Vinculación de Steam | 5 | 60 |

## Reproducción sin tráfico a proveedores

Usar Deno 2.9.10. La primera comprobación necesita descargar los paquetes npm fijados si no existen en la caché. Los dobles de red de las pruebas se ejecutan sin permiso de red. Desde la raíz en PowerShell se puede ejecutar lo siguiente.

```powershell
node tests/sql/run.mjs --audit
Push-Location supabase/functions
deno check --no-config --lock=deno.lock --frozen */index.ts
deno check --no-config --lock=deno.lock --frozen --cached-only */index.ts
deno test --no-config --lock=deno.lock --frozen --cached-only --allow-env=SUPABASE_URL,SUPABASE_ANON_KEY,SUPABASE_SERVICE_ROLE_KEY,IGDB_CLIENT_ID,IGDB_CLIENT_SECRET,STEAM_WEB_API_KEY,WEBHOOK_SECRET --allow-read=. --deny-net ../tests/edge_test.ts delete-account/erase_test.ts
deno lint --no-config --json . ../tests/edge_test.ts
Pop-Location
```

La CI rechaza cualquier diagnóstico distinto de `no-explicit-any` y más de 80 apariciones de esa regla. Es deuda pendiente. La prueba `tests/sql/edge.sql` crea esquemas locales simulados para Vault, pg_net y pg_cron en una transacción. No ejecutarla en una instancia gestionada. El ensayo real de tareas, pasarela, servicio de notificaciones, tiempo de respuesta y actualización instalada sigue pendiente.
