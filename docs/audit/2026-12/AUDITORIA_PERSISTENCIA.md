# Auditoría de escrituras y persistencia de Corpus

> Este informe recoge la situación anterior a las correcciones. Consulta [los cambios, sus pruebas y el despliegue pendiente](CORRECCIONES_PERSISTENCIA.md) para el estado del 28 de diciembre.

27 de diciembre de 2026 · Rama `migration/web-ts-capacitor` · Base `8f2c155` · Cliente web 1.3.2

**Decisión recomendada. Priorizar la integridad de las reseñas, los comentarios y la biblioteca antes de dar por cerrada la migración.** En Supabase se reprodujeron pérdidas de cambios, duplicados y estados contradictorios. Las rutas habituales funcionan en muchos casos, incluso con dos usuarios. Las averías más importantes aparecen cuando las operaciones se solapan, una respuesta se pierde o se edita historial antiguo.

Se audita el árbol de trabajo recibido, incluidos los cambios locales previos de interfaz y de `round-three.spec.ts`. Esta entrega añade diagnósticos y documentación. No modifica la aplicación, funciones remotas, políticas ni migraciones.

## Cómo usar el informe

- **P1** indica pérdida de datos, bloqueo de una operación esencial o incoherencia persistente. **P2** cubre fallos recuperables, riesgos de sincronización o diferencias de entorno. **P3** agrupa mejoras y deuda de pruebas.
- **Real** indica una operación observada en la web compilada localmente, conectada al Supabase configurado, con las cuentas de prueba autorizadas. Las lecturas de contraste se hicieron con clientes autenticados y respuestas de la web. Los cortes indicados fueron controlados desde el navegador.
- **SQL** indica PostgreSQL aislado con PGlite 0.3.16, roles y las migraciones que admite el ejecutor del proyecto. **Simulado** indica la web real con respuestas HTTP y WebSocket de prueba. **Revisión** indica un riesgo deducido del código que necesita confirmación. Los casos con una decisión de producto pendiente se señalan expresamente.
- La [matriz por navegador](MATRIZ_NAVEGADORES.csv) identifica archivo, línea, escenario, motor y resultado. Los códigos W corresponden a [pruebas de navegador](../../../tests/audit/persistence.spec.ts) y A–E a [diagnósticos SQL](../../../tests/sql/audit-persistence.mjs). No se incluyen credenciales, sesiones, fotos ni textos privados.

## Resultados

| Verificación | Resultado | Interpretación |
|---|---|---|
| Compilación web, TypeScript y ESLint | Correctos | Se usó una salida temporal para la web conectada |
| Vitest | 77 de 77 en 10 archivos | Modelos, contratos y utilidades |
| SQL habitual | 68 migraciones procesadas, cuatro suites aprobadas | Incluye roles, actividad, importaciones y push. Hay exclusiones y un caso temporal ajustado |
| Chromium, suite base | 170 pasan, 1 falla | El fallo se repite en los tres motores |
| WebKit móvil, suite base | 168 pasan, 1 falla, 2 omitidas | Emulación de iPhone 13 |
| Firefox, suite base | 168 pasan, 1 falla, 2 omitidas | Se repitió el proyecto completo por cierre del motor al crear la pestaña en el entorno aislado |
| Total base | **506 pasan, 3 fallan y 4 se omiten de 513** | 171 escenarios en tres motores. Dos pruebas de push solo corren en Chromium |
| Diagnóstico W01–W08 | **8 desviaciones en cada motor** | 24 ejecuciones que reproducen problemas. Se consolidó la última ejecución de cada prueba, incluido el selector corregido de W06 |
| Diagnóstico SQL | **9 conformes y 9 desviaciones de 18** | Incluye una matriz de 36 transiciones. D03 es una expectativa por decidir |
| SQL original de publicaciones, 30 repeticiones | 21 pasan, 9 fallan | Sin el ajuste temporal del ejecutor. Colisión en `review_likes_pkey` |

Las cuentas se designan T1 a T4, con T1 para la primera cuenta y el número correspondiente para las demás. Se inició sesión en las cuatro. La mayor parte de las escrituras reales se concentró en T1 y T4, que solo tenían amistades dentro del conjunto de prueba. Chrome DevTools se utilizó para introducir datos, recargar, inspeccionar peticiones y contrastar el estado final. Playwright permitió sincronizar pestañas y descartar respuestas después de recibir confirmación del servidor.

### Conciliación de las cuentas al cierre

| Cuenta | Juegos antes y después | Reseñas antes y después | Juegos con historial | Reseñas sin created_at | Estado diferente | Nota diferente | Horas en reseña y ausentes en biblioteca |
|---|---:|---:|---:|---:|---:|---:|---:|
| T1 | 32 | 30 | 28 | 0 | 1 | 1 | 2 |
| T2 | 228 | 228 | 228 | 0 | 0 | 0 | 0 |
| T3 | 118 | 123 | 118 | 112 | 0 | 0 | 1 |
| T4 | 65 | 67 | 65 | 31 | 0 | 0 | 3 |
| **Total** | **443** | **448** | **439** | **143** | **1** | **1** | **6** |

Se compararon las respuestas de `reviews` y `user_games` del perfil, tomando por juego la última creación válida y desempatando por UUID descendente. Ninguna reseña quedó sin juego de biblioteca en la muestra final. Los cuatro juegos sin historial en T1 pueden ser entradas antiguas legítimas. Se contó un juego con ID negativo en T3. Las columnas de discrepancias pueden solaparse. Los datos históricos se midieron al cierre y no se atribuyen a las pruebas.

Se retiraron los juegos y reseñas creados por la auditoría, los comentarios, el me gusta, la colección y las ediciones de prueba. Se verificaron la vuelta del perfil editado a sus valores anteriores, el puesto original, la relación de amistad aceptada y los recuentos de juegos y reseñas. Se revirtieron los cambios de tema y preferencias. Se cerraron las sesiones. Las pruebas generaron actividad real. Pueden permanecer avisos, marcas de lectura, marcas temporales, efectos sobre XP y logros o cachés. No se verificó la igualdad de cada fila ni el inventario completo de Storage tras la limpieza.

## Prioridad de corrección

| Orden | Hallazgo | Evidencia | Riesgo |
|---|---|---|---|
| 1 | DB01 · Comentar con foto tras una respuesta perdida | Real, W01 | Imagen rota y texto duplicado |
| 2 | DB02 · Ediciones simultáneas y borrado con una versión antigua | Real, SQL B04, W05 | Pérdida silenciosa de cambios |
| 3 | DB03 · Reseñas históricas sin fecha | Real, W08 | Falso conflicto, 143 filas candidatas |
| 4 | DB04 · Retirar un juego requiere varias escrituras | Real, SQL B05–B06 | Reseña perdida con juego y actividad aún presentes |
| 5 | DB05 · Dos importaciones concurrentes | Real, W03 | Duplicados y posible doble cómputo |
| 6 | DB06 · Distinta partida vigente según la capa | Real, SQL B02–B03 | Estado, horas y puntos incoherentes |
| 7 | DB07 · Alta en instalación limpia | SQL A01–A02 | Cuenta sin perfil utilizable en el esquema reproducido |
| 8 | DB08 · Juego exclusivo de Steam | Simulado, W02 | No se puede editar ni retirar individualmente desde las rutas revisadas |
| 9 | DB09 · Edición concurrente del perfil | Simulado, W07 | Cambio ajeno al formulario sobrescrito |

### DB01 · P1 · Comentario confirmado, imagen borrada y duplicado al reintentar

**Reproducción real.** T4 abrió la reseña de T1, publicó texto con una imagen y se dejó completar el POST de `review_comments` en el servidor. Playwright descartó únicamente la respuesta antes de entregarla al cliente. La consulta independiente encontró una fila con URL, la aplicación envió DELETE de la foto y el GET de esa URL devolvió 400. Al pulsar Publicar de nuevo quedaron dos comentarios. Ambos se retiraron. El control equivalente sobre una reseña de Minecraft conservó una sola fila, cerró el editor y la foto devolvió 200.

**Origen.** `src/features/social/interactions.ts`, función `publish`, inserta sin identidad estable y elimina el adjunto ante cualquier excepción. El flujo de `saveReview` ya distingue respuestas perdidas mediante relectura.

**Corregir y aceptar.** Generar una identidad por envío lógico y conservarla en el reintento. Consultar por identidad y autor después de un resultado incierto. Si la lectura también falla, preservar el archivo y registrar limpieza pendiente. Verificar rechazo previo, confirmación sin respuesta, caída de la relectura y doble toque. En todos los casos debe haber como máximo un comentario y cada foto referenciada debe poder descargarse. Repetir W01 y el reintento real.

### DB02 · P1 · La versión de la reseña no protege todas las escrituras

**Reproducción real.** Abrir la misma reseña de Undertale en dos pestañas. Si A guarda antes de iniciar el guardado en B, B detecta el conflicto. Para la carrera, detener ambos PATCH después de las lecturas previas y soltar A y B con 250 ms de separación. Ambos devolvieron 200, los dos diálogos se cerraron y solo quedó el texto de B. `updated_at` no cambió. En el caso W05, abrir la confirmación de borrado y editar la fila desde otra sesión antes de confirmar también elimina la versión nueva, incluso si cambia la marca de tiempo.

**Origen.** `src/features/library/reviewRepository.ts`, líneas 99–113 y 145–186. La lectura y la escritura son pasos separados. `20260818000012_cleanup_triggers.sql` elimina el disparador de versión. `reviewModel.ts` puede asignar la fecha elegida por el usuario a `updated_at`. El borrado no exige la versión que vio el usuario. El simulador de `tests/fixtures/library.ts` actualiza la fecha en cada escritura y disimula parte del problema.

**Corregir y aceptar.** Separar fecha del diario y versión técnica. Incrementar una revisión en la base en cada modificación. Exigir la versión esperada al editar y borrar, comprobar filas afectadas y conservar el borrador cuando haya conflicto. Para retirada completa, detectar partidas incorporadas después de abrir la confirmación. B04 y W05 deben pasar. En dos escrituras simultáneas, una se confirma y la otra solicita resolución.

### DB03 · P1 · Edición imposible cuando created_at es nulo

**Reproducción real.** T4, Rust, juego 3277, abrir `/mis-juegos/3277?editar=actual`. Cambiar solo el comentario y guardar. La web muestra «Esta reseña ha cambiado en otra sesión» sin enviar PATCH de la reseña. Reabrir no lo resuelve. Guardar sin modificar nada puede cerrar el editor por la reconciliación posterior. Se verificó una fila real y la prueba W08. Las 143 filas con fecha nula son candidatas, no 143 ediciones individuales ensayadas.

**Origen.** `reviewRepository.ts`, función `sameReview`. Tanto el valor guardado como el anterior se convierten en una fecha inválida. Dos resultados `NaN` se consideran diferentes. El editor presenta la fecha de hoy cuando falta la original.

**Corregir y aceptar.** Comparar nulos de forma explícita, conservar la ausencia de fecha salvo cambio voluntario y basar los conflictos en la versión técnica. Probar nulo frente a nulo, nulo frente a fecha, empates, microsegundos y edición de partidas heredadas. No fechar masivamente el historial con la hora actual.

### DB04 · P1 · Borrado parcial tras interrumpir la red

**Reproducción real.** Con Rocket League, juego 11198, pasar por Wishlist, Por jugar, Jugando, En pausa, Abandonado y Terminado. Borrar la última reseña y bloquear únicamente el DELETE de `user_games`. Quedaron cero reseñas, una fila de biblioteca en Terminado y seis eventos de cambio de estado sin referencia de reseña. La interfaz mostró error. Al recargar y retirar el juego explícitamente quedaron cero filas en las tres consultas.

**Origen.** `removeReview` elimina reseñas, relee las restantes y decide después si elimina el juego. La función SQL de sincronización retorna sin borrar la fila cuando no quedan reseñas. Una nueva partida creada entre la relectura y el último DELETE añade otra carrera.

**Corregir y aceptar.** Encapsular la operación de usuario en una transacción con control de versión y exclusión por propietario y juego. Definir qué hacer con entradas importadas sin reseña. Registrar las rutas de archivos que se deben liberar tras confirmar. Reintentar de manera segura. Al interrumpir cualquier paso, el resultado debe ser el anterior o el final completo. B05 modela el corte y B06 la ruta completa.

### DB05 · P1 · Reimportación simultánea del mismo CSV

**Reproducción real.** Importar en T1 un CSV de The Legend of Zelda, ID 1022, nota 7,5 y 9 horas. Dos pestañas leen la ausencia del juego antes de iniciar los POST del catálogo. Liberar ambas, dejando 400 ms de separación. Cada una anuncia una reseña nueva. Se verificaron dos reseñas con la misma fecha, una fila de biblioteca y cero eventos finales. En el control secuencial con Stardew Valley y Undertale, el primer intento añadió una reseña y conservó el juego existente. Repetirlo añadió cero.

**Origen.** `src/features/imports/match.ts` genera una clave aleatoria por fila y ejecución. `save.ts`, función `saveBatch`, consulta antes de insertar. El identificador se reutiliza en el mismo plan, pero cambia al volver a leer el fichero.

**Corregir y aceptar.** Garantizar en el servidor la decisión de importar si sigue ausente, con bloqueo por cuenta y juego e identidad de importación persistente. Permitir múltiples reseñas manuales legítimas. Evitar una restricción de unicidad indiscriminada sobre el historial. W03 y una carrera real deben producir una reseña, una incorporación y un resultado de ya registrado. Verificar XP y actividad.

### DB06 · P1 · La ficha y PostgreSQL eligen distintas reseñas

**Reproducción real.** En Undertale, guardar una reseña de 8,5 con 12,5 horas, Platino, creada en diciembre de 2026 y con fin de partida el 15 de agosto de 2023. Añadir otra reseña Jugando de 6 con fecha de reseña del 1 de febrero de 2025, sin fecha de fin. Tras recargar, el botón de la ficha mostraba Platino y `user_games` contenía Jugando y 6. Al borrar la reseña de 2025 volvió Terminado con 8,5. En la primera partida manual las 12,5 horas permanecían en `reviews` y eran nulas en `user_games`. El CSV de control sí guardó las 11 horas en ambas.

**Origen.** `src/features/library/reviewModel.ts`, `latestByGame` y `referenceGames`, prioriza creación, microsegundos e ID. La función de `20260818000003_fix_partner_id_typo.sql` ordena antes por fin de partida o creación. Tampoco copia `play_time_hours`. Varias vistas del cliente compensan esta diferencia al leer el historial. `userBadges` de `homeRepository.ts` consulta directamente la biblioteca.

**Corregir y aceptar.** Formalizar una sola regla de vigencia, preferentemente la de creación ya documentada por la web, con nulos al final y desempate estable. Definir si las horas representan la partida o un total, separándolas de los minutos de Steam. Reconciliar filas históricas en una copia antes de cualquier migración. Comparar ficha, perfil, distintivos, biblioteca, actividad y XP tras cada alta, edición y borrado. Conservar los nulos de la partida elegida y los metadatos externos. B02 y B03 cubren las dos diferencias.

### DB07 · P1 en instalación limpia · Alta de Auth sin perfil

**SQL A01 y A02.** Con el esquema reproducido, insertar en `auth.users` con nombre en los metadatos no crea la fila pública. La recuperación de `readProfile` en `src/features/library/data.ts` intenta insertar como la nueva cuenta y obtiene 42501. El baseline define `handle_new_user`, pero el conjunto ejecutado no deja un disparador en `auth.users` ni una política que permita esa inserción. Las cuentas reales existentes sí tienen perfil. Queda por comprobar cómo está configurada el alta en la instancia remota.

**Corregir y aceptar.** Verificar el inventario de disparadores en un proyecto de ensayo restaurado. Aprovisionar el perfil una sola vez, contemplar usuario repetido y alta simultánea y definir una recuperación acotada para perfiles ausentes. Si toda la creación corresponde al servidor, sustituir la expectativa A02 por una comprobación de ese mecanismo. No ampliar permisos generales por hacer pasar la prueba. Probar alta, confirmación, primera edición y primera reseña. [Guía oficial de Supabase sobre datos de usuarios](https://supabase.com/docs/guides/auth/managing-user-data).

### DB08 · P1 para importaciones afectadas · Juego de Steam sin controles

**Simulado W02 y revisión.** Importar un juego de Steam sin correspondencia en IGDB crea un ID negativo. La ficha de `/mis-juegos/-42` muestra el juego de prueba, sin botón para gestionarlo. `ReviewEditor.tsx` retorna antes de pintar el editor, `ReviewToolbar.tsx` exige ID positivo y `reviewModel.ts` impide guardarlo manualmente. El caso habitual de Steam comprueba la importación y la desvinculación, pero termina antes de editar el resultado. T3 contiene un juego con ID negativo.

**Corregir y aceptar.** Permitir como mínimo retirar individualmente una partida propia y editar sus datos locales. Validar la correspondencia Steam sin enviar el identificador negativo a IGDB. Cubrir reimportación, cambio posterior de correspondencia e historial existente.

### DB09 · P1 · Sobrescritura entre dos ediciones del perfil

**Simulado W07.** Abrir Editar perfil, cambiar biografía y modificar desde otra sesión el nombre visible. Guardar la biografía restaura el nombre antiguo. `ProfileEdit.tsx` envía nombre, nombre visible, biografía y plataformas completos sin versión esperada. El perfil normal sí pasó la edición y posterior restauración con emoji, eñes y caracteres japoneses en T4.

**Corregir y aceptar.** Enviar únicamente campos modificados y detectar ediciones concurrentes del mismo campo. Probar dos pestañas con cambios complementarios y con cambios incompatibles. Incluir sustituciones de avatar y banner, cancelación, respuesta perdida y relectura fallida.

## Otros hallazgos y optimizaciones

| ID | Prioridad y evidencia | Resultado, intervención y prueba de cierre |
|---|---|---|
| DB10 | P2 · Real | En Estantería, cambiar Stardew Valley de PS3 a PS4 y cortar el DELETE deja ambas ediciones. El reintento conserva solo PS4. Se retiró después. En `ShelfPicker.tsx`, `EditPlatforms.save`, agrupar altas y bajas en una operación atómica que respete las ediciones añadidas por otra sesión. |
| DB11 | P2 · Simulado W06 | Al retirar otro cliente el juego mientras se escribe una nota, el diálogo se cierra sin guardarla. `collections.ts`, `updateGroupItemNote`, verifica el grupo pero acepta una actualización sin filas. Pedir la identidad modificada y conservar el texto ante conflicto. Extender a bajas de ediciones, puestos y elementos. [Retorno de filas de una actualización en Supabase](https://supabase.com/docs/reference/javascript/update). |
| DB12 | P2 · Revisión | `reorderGroups` y `reorderItems` leen, validan y hacen upsert. Una baja intermedia puede recrear el grupo o el elemento, y un cambio de nombre puede perderse. Usar una actualización por lote de filas existentes con versión y recuento en una transacción. Probar eliminación justo después de la lectura. |
| DB13 | P2 · Simulado W04 | Registro envía al proveedor un nombre de una letra. Editar perfil solo admite entre 3 y 30 caracteres de su conjunto permitido. Unificar normalización, longitud y caracteres entre `AccountPages.tsx`, `ProfileEdit.tsx` y el mecanismo de alta. Probar espacios, duplicados, mayúsculas y cuentas heredadas. No se creó una cuenta real nueva. |
| DB14 | P2 · Real y SQL D03, decisión de producto | Guardar un puesto del Hall of Fame y después cancelar la edición del perfil conserva el puesto. Se restauró el anterior. Tras retirar el juego, SQL aún conserva el puesto y la edición física. Definir qué es independiente de la biblioteca. Explicar el guardado inmediato o diferirlo. Evitar eliminar propiedad física sin una decisión explícita. |
| DB15 | P2 · SQL C01 y C02 | En local, el DELETE de actividad importada deja un evento y la corrección de portada nula afecta cero filas. El cliente verifica la primera situación y avisa, pero no verifica la segunda. En el despliegue la importación real dejó cero eventos. Contrastar políticas y permisos efectivos. Evitar generar actividad de importación desde el origen, pues eliminarla después puede llegar tarde para Realtime o push. |
| DB16 | P2 · SQL y revisión | En 30 repeticiones del SQL original hubo 9 colisiones en la clave primaria de likes. El ejecutor habitual añade dos segundos al caso de transición. `current_post_for_review` desempata actividad por UUID cuando coinciden fechas. Mantener el caso original, reproducir dos cambios en el mismo instante y resolver el episodio vigente por una secuencia inequívoca. Comprobar likes, respuestas e hilos históricos. |
| DB17 | P2 · SQL E02 y revisión | Al borrar un comentario padre desaparecen las respuestas por cascada. `removeComment` solo obtiene la URL del padre. `removeReview` recoge adjuntos de comentarios propios y puede perder de vista respuestas ajenas o históricas. Diseñar limpieza de servidor que compruebe referencias vivas, respete al propietario y pueda reintentarse. Verificar los objetos además de las filas. No se midió el número real de archivos huérfanos. |
| DB18 | P2 · Revisión | `media.ts` conoce las rutas antes de subir pero solo registra éxitos reconocidos. Una subida confirmada sin respuesta puede dejar un objeto sin vincular. Un error de limpieza tras guardar genera un aviso sin cola persistente. Guardar operaciones pendientes, distinguir subida, vinculación y retirada, y repetir con cortes en las tres fases. |
| DB19 | P2 · Revisión | `steam-library-import/index.ts`, líneas 75–88 y 302–330, reanuda por usuario y posición, ignora errores de varias escrituras y adelanta el cursor antes de que el cliente reciba el lote. `useImport.ts` conserva la selección en memoria. Tras cerrar la pestaña puede faltar la primera parte. Persistir lotes y parámetros por cuenta y Steam ID, confirmar cada lote y no avanzar si falló la escritura. Probar orden variable, cancelación, dos trabajos y cambio de cuenta vinculada. |
| DB20 | P2 · Revisión | `imports/steam.ts` desvincula ID y nombre. No limpia presencia, fecha ni trabajo activo. El sondeo de `steam-presence-poll` excluye cuentas sin ID y actualiza por usuario aunque cambie la vinculación durante la petición. Limpiar campos derivados y condicionar el resultado a la vinculación original. Probar desvincular mientras se juega y volver a vincular. |
| DB21 | P2 · Revisión | `sync-bundles/index.ts` evita purgar un resultado vacío pero trata un resultado parcial no vacío como completo. Puede retirar ofertas vigentes. Validar completitud antes de retirar, usar una generación de sincronización, comprobar errores y evitar avisos duplicados ante una lectura previa fallida. No se lanzó este trabajo compartido. |
| DB22 | P2 · Revisión | En `platform/push.ts`, si falla la retirada del token, el cierre continúa y se borra la asociación local. La rotación también puede dejar el anterior pendiente. Verificar revocación en servidor, reintento y cambio de usuario con red interrumpida. Las pruebas SQL de propiedad y rotación pasaron. Falta entrega real en dispositivo. |
| DB23 | P2 · SQL | Al ejecutar sin parche `20260804000014_sync_user_games_trigger.sql` se obtuvo 42601 cerca de INSERT. Falta BEGIN en el cuerpo PL/pgSQL. La migración posterior no evita que se detenga una restauración lineal. Preparar una ruta de instalación limpia versionada y probarla desde cero y desde una copia previa, sin reescribir a ciegas el historial aplicado. |
| DB24 | P3 · Tres motores | `tests/e2e/revision.spec.ts:176` usa `getByLabel('Estado')` durante una transición que deja dos selectores en el DOM. El modo estricto aborta antes de aplicar el filtro. Acotar a la sección activa y comprobar las columnas. No hay evidencia de corrupción en este fallo. |
| DB25 | P3 · Revisión | `data.ts` pagina el historial general, pero `gameReviews` y el preanálisis de borrado no paginan, `ownReviews` limita a 200 y los elementos anidados de grupos no tienen paginación propia. Revisar recuentos en los límites de la API. Añadir 201 partidas, colecciones grandes y borrado con adjuntos repartidos entre páginas. |
| DB26 | P3 · Simulador | `tests/fixtures/library.ts` mezcla estructuras de tablas, actualiza siempre la marca temporal y simula la propagación de estado y borrados sin reproducir todos los disparadores. Añadir una capa de integración con PostgREST y Storage desechables en CI, además de la suite rápida. |
| DB27 | P3 · Desarrollo | `DebugClear.tsx` borra reseñas y juegos por bloques de 50 sin pasar por la limpieza de medios. Solo está disponible en desarrollo. Ensayar interrupción entre bloques con cientos de elementos en un entorno desechable y especificar qué ocurre con puestos, fotos, colecciones y XP. No se vaciaron las cuentas reales. |

### Coste de las escrituras

En PGlite se insertaron 25 reseñas Jugando en una sola sentencia después de preparar 0, 100 y 300 reseñas del mismo usuario. Con `EXPLAIN (ANALYZE, FORMAT JSON)` se observaron respectivamente unos 104, 130 y 150 ms de tiempo local para la llamada. En los tres tamaños hubo 25 ejecuciones del disparador de gamificación de reseñas y 25 del de sincronización de biblioteca. La función de gamificación de `user_games` añade trabajo por fila. Es una medición exploratoria local, sin equivalencia directa a latencia remota.

Antes de optimizar, medir en ensayo la duración por lote, las esperas, las llamadas a funciones y los percentiles 50 y 95. Evaluar recálculo una vez por propietario tras el lote y límites de concurrencia. Conservar igualdad de XP y logros después de insertar, borrar, repetir y revertir. En la web, medir las consultas de logros y las invalidaciones de `library/cache.ts` por acción. Una edición exclusivamente de texto no debería obligar a releer todas las colecciones y la estantería.

## Cobertura y límites

| Área | Comprobaciones realizadas | Falta para cerrar |
|---|---|---|
| Cuenta y sesión | Inicio y salida de las cuatro cuentas, recarga, dos pestañas, preferencias, sesión caducada y recuperación simulada, PKCE, cambio de correo y contraseña simulado | Alta efectiva en proyecto limpio, enlaces de correo reales, caducidad en pleno guardado, recuperación y cambios de credenciales con buzón controlado |
| Perfil y medios | Nombre ocupado con HTTP 409, avatar y banner subidos y retirados tras el rechazo, edición de nombre visible y biografía Unicode con restauración, puesto y cancelación, foto de reseña, compañero | Sustitución válida de avatar y banner con verificación final de objetos en servidor. En real el caso de perfil con fotos fue el rechazo. La sustitución aceptada se cubrió con simulación |
| Biblioteca y reseñas | Seis estados reales, matriz SQL de 36 pares, Platino, notas parciales, horas, plataforma, comentario, foto, historia, fecha manual, conflicto, pérdida de respuesta y retirada | Pruebas masivas en una copia representativa, fallos durante renovación de sesión y reintentos tras cerrar el proceso |
| Colecciones y estantería | Alta clasificada, dos juegos, orden, nota, recarga y eliminación sin hijos. Alta de edición física, corte intermedio, reintento y baja. Esquema histórico y portada simulados | Conflictos reales de reordenación y política de conservación al retirar un juego |
| Actividad y amistades | Alta y retirada de like, comentario, respuesta, borrado, lectura de otro usuario, cancelación, rechazo, aceptación y actualización en directo, preferencias de avisos | Propagación con más de dos dispositivos, entrega push efectiva y limpieza de adjuntos en cascada |
| Importación | CSV real secuencial y concurrente. Simulación de CSV, Stash, HAR, Steam privado y por lotes, cancelación y reintento. SQL sobre horas y propiedad de trabajos | Steam real autorizado, reconexión entre lotes y revisión de jobs remotos. No se vinculó una cuenta externa |
| Backend compartido | Análisis de funciones de catálogo, presencia, importación y bundles. Se observaron llamadas de ficha a IGDB, Metacritic, DuraciónDe y Stash. SQL de roles, logros, notificaciones y feed | Validar por separado cron, webhooks, cuotas de proveedor y fallos de Edge Functions en ensayo. Sin cambios administrativos ni envíos a terceros |
| Dispositivos | Navegadores de escritorio, WebKit móvil y pruebas PWA del proyecto | Instalación real en iOS y Android, procesos suspendidos, almacenamiento del dispositivo y entrega FCM |

**Límite de Storage.** Tras retirar la reseña de Undertale, el DELETE de Storage devolvió 200 y una lectura inmediata de la URL pública previamente consultada también devolvió 200. No se pudo distinguir entre caché y objeto persistente. Verificar en servidor y tras la expiración de caché. Este resultado es distinto de DB01, donde la URL de un comentario aún existente devolvió 400.

**Límite de infraestructura.** Las pruebas SQL usan `tests/sql/setup.sql`, roles y sustitutos mínimos de Auth y Storage. El ejecutor omite cuatro migraciones de trabajos programados y la migración inválida DB23. También adapta el baseline, cron, extensiones y referencias a webhooks. No equivale a reinstalar todo Supabase. Los resultados remotos corresponden a esta rama servida localmente contra el proyecto configurado, sin comprobar la versión publicada ni la app Flutter anterior. No se puede certificar la ausencia total de errores.

## Reproducción para el siguiente agente

Desde la raíz, con las dependencias del repositorio y los motores de Playwright disponibles. La compilación fixture emplea los datos de prueba del proyecto. Ningún comando de este bloque requiere las credenciales de las cuentas remotas.

```powershell
npm.cmd run typecheck
npm.cmd run lint
npm.cmd test
npm.cmd run test:sql
npm.cmd run test:sql -- --audit
npm.cmd run test:sql -- --original
node node_modules/vite/bin/vite.js build --mode fixture
node node_modules/@playwright/test/cli.js test --reporter=line
node node_modules/@playwright/test/cli.js test -c tests/audit/playwright.config.ts --reporter=line
```

Ejecutar los dos conjuntos de navegador de forma consecutiva porque comparten el puerto 4173. La base también utiliza 4174. Los diagnósticos son optativos y devuelven un código de error mientras incumplan sus expectativas. El caso original de publicaciones puede pasar una vez y fallar después. W06 se repitió tras acotar el selector del grupo y W08 se incorporó al final. Las 24 observaciones de diagnóstico usan las últimas ejecuciones válidas por motor.

**Orden sugerido de trabajo.** Conservar estos casos antes de corregir. Empezar por DB01–DB04. Continuar con la importación y la proyección de biblioteca. Comparar el esquema remoto con una restauración limpia antes de cambiar permisos o reparar datos históricos. Resolver después los flujos de Steam, perfiles y colecciones. Convertir cada diagnóstico acordado en prueba obligatoria al corregirlo. Para cerrar cada incidencia, registrar el resultado antes y después, la lectura desde otra sesión, los efectos secundarios y la recuperación tras reintento.
