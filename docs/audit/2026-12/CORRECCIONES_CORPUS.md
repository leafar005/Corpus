# Correcciones de Corpus para web, PWA y Android

30 de diciembre de 2026 · Correcciones preparadas en `migration/web-ts-capacitor`.

## Publicación de Corpus 2.0.0 el 31 de diciembre

Se conservó el árbol anterior de Flutter en `dev` (`dc37f8b`) y se publicó la aplicación web de `94d6885` en [el dominio de Corpus](https://corpus-games.vercel.app). La referencia de Git protege el código anterior. Restaurar ese código por sí solo dejaría incompatibilidades con las nuevas escrituras de biblioteca y con Storage privado.

En Supabase se ensayó la actualización dentro de una transacción con reversión. Tras aplicar las ocho migraciones quedaron 81 versiones, hasta `20261229231000`. Se conservaron los recuentos de perfiles, biblioteca, reseñas, actividad y archivos. La copia cifrada previa cubre configuración, funciones SQL, permisos, políticas, XP y recuentos. No incluye una exportación completa de la base ni los archivos de Storage. Se desplegaron y comprobaron las 18 funciones de la rama. El proyecto conserva además una función anterior de mantenimiento de categorías.

En producción se comprobó el inicio de sesión desde el formulario, la lectura de biblioteca, perfil, actividad, ajustes e inicio, el catálogo y una comprobación de versión de reseña sin cambios. La biblioteca volvió a abrirse en modo de lectura tras desconectar la red. Se verificaron la firma y la versión de los paquetes Android, la asociación del dominio con el certificado y el arranque del APK de distribución en un emulador Android 16.

Quedan por contrastar la actualización sobre una instalación física de Flutter, Safari en iPhone, la recepción de avisos y los ciclos completos de las integraciones externas. No se ejecutó una baja de cuenta real. El procedimiento de ensayo y las mediciones previas se conservan a continuación.

## Qué cambia

| Hallazgos | Cambio | Cómo comprobarlo |
|---|---|---|
| C01–C03 | Editar la fecha de una partida conserva los datos ocultos. Convertir el estado avisa si se van a descartar campos. Las colecciones comparan los campos modificados con el valor inicial. Los RPC de edición y retirada de partidas exigen la versión leída. | `tests/e2e/versioned-library.spec.ts`, `tests/sql/versioned_reviews.sql`, `tests/sql/concurrent.mjs`. Dos ediciones simultáneas de la misma versión deben dejar una sola confirmación. |
| C04–C06 | Se retiran las políticas antiguas de medios y los tres buckets pasan a privados. Se limita la lectura a propietario y amigos aceptados. La búsqueda y las solicitudes consultan un directorio con ID, alias y nombre visible. Cada persona publica presencia en su canal privado. Solo el destinatario acepta una petición pendiente. | `tests/sql/circle.sql`, `tests/sql/supabase-local.mjs`, `tests/e2e/privacy.spec.ts` y `tests/e2e/social.spec.ts`. Verificar una cuenta sin relación, dos amigos y dos antiguos amigos en el entorno de ensayo. |
| C07–C08 | El enlace de autenticación se procesa una vez y los fallos de arranque o precarga ofrecen reintento sin recargas automáticas del editor. | `tests/e2e/startup.spec.ts` y la instrumentación Android. Probar inicio en frío, app abierta, repetición del intent y pérdida de red. |
| C09–C11 y C13–C18 | Instalación limpia y reconciliación de cron, cuotas compartidas, webhooks obligatorios, cachés por identidad verificada, versiones de Steam, vinculación controlada y dependencias de Edge fijadas. | Seguir [los contratos Edge y la configuración del ensayo](CORRECCIONES_EDGE.md). Inspeccionar el resultado HTTP y el efecto final de cada trabajo. |
| C12 | Desde Mi cuenta se puede descargar el diario en JSON y solicitar una baja irreversible tras confirmar la contraseña. La función valida sesión y titular, retira medios por lotes, revoca las otras sesiones y elimina la identidad. El cliente muestra el recibo al recibir confirmación. | `tests/e2e/erasure.spec.ts`, `tests/sql/erasure.sql` y `supabase/functions/delete-account/erase_test.ts`. Interrumpir una baja de prueba, reintentar y verificar también la cuenta que debe conservarse. |
| C19 | Copia de lectura de la última biblioteca visitada. Guarda título, estado, tipo, nota y plataforma en IndexedDB durante siete días. Solo se conserva una cuenta por proyecto. Se borra al salir o cambiar de cuenta. | `tests/e2e/pwa.spec.ts` y `tests/unit/offline.test.ts`. Abrir la biblioteca en línea, esperar el control del worker, cortar la red y reiniciar. La API y las fotos privadas quedan fuera de la caché del worker. |
| C20–C22 | Los eventos de reseñas actualizan las consultas afectadas en grupos. El compositor comprueba el texto final con mención y caracteres Unicode. Los empates del diario usan el mismo criterio de orden que la base. | `tests/e2e/versioned-library.spec.ts`, `tests/e2e/social-input.spec.ts`, `tests/unit/social.test.ts`. |
| C23–C27 | Se reduce el coste de navegación móvil entre Perfil y Ajustes, se mide cada dirección y se conserva el foco. La instrumentación distingue invitado y usuario. La interfaz Android abandona la espera al cancelar. Mejoran el contraste y las cabeceras de seguridad. | `tests/performance/navigation.spec.ts`, `tests/e2e/motion.spec.ts`, `tests/unit/nativeTransport.test.ts` y `tests/e2e/startup.spec.ts`. Comprobar también las cabeceras de Vercel en HTTPS. |
| C28 | Alta y recálculo de la biblioteca comparten la base de 50 XP. | `tests/sql/circle.sql` compara la cuenta al crearla y al retirar la última partida sin logros. |

## Condiciones para el ensayo

1. Registrar las versiones realmente instaladas y comprobar restauración de la copia de prueba. Revisar la rotación de la clave de servicio histórica antes de permitir tráfico. Las versiones históricas corregidas sirven para restauraciones limpias. En un proyecto ya migrado se aplican solo las versiones pendientes.
2. Revisar antes de la migración las amistades preexistentes y comprobar la aceptación bilateral con los interesados. Las filas históricas aceptadas no prueban consentimiento. La migración se detiene si encuentra pares duplicados en sentidos opuestos y conserva las relaciones para su revisión. No abre un periodo de lectura pública.
3. Conciliar las rutas y propietarios de `avatars`, `banners` y `user_uploads`. Las rutas antiguas con `/object/public/` quedan como identificadores en las filas. El cliente recupera las imágenes con una [descarga autenticada](https://supabase.com/docs/guides/storage/serving/downloads) bajo RLS. Los objetos sin titular o fuera de su carpeta deben revisarse antes del cambio. Verificar sustitución, movimiento, borrado y limpieza diferida con [las políticas reales de Storage](https://supabase.com/docs/guides/storage/security/access-control).
4. Pausar escrituras y productores. Aplicar las migraciones pendientes por versión. En esta rama la edición versionada precede a los contratos Edge, la privacidad del grupo y la baja de cuenta. La migración posterior de orden de estantería también forma parte del árbol local. Mantener `corpus_private` y `corpus_access` fuera de los esquemas publicados en la API.
5. Configurar Vault, desplegar las funciones en ensayo y comprobar la pasarela según la guía Edge. Mantener la validación del usuario en `delete-account` y `ensure-catalog`. La baja requiere una nueva autenticación con contraseña en los cinco minutos anteriores. Si hay un factor verificado, se requiere AAL2. No enviar la contraseña a la función de baja. La descarga opcional contiene biblioteca y reseñas, sin los archivos multimedia.
6. Activar la [autorización de Realtime](https://supabase.com/docs/guides/realtime/authorization) para Presence. Verificar el canal privado de cada miembro y la retirada del acceso al romper la relación. Realtime guarda permisos en memoria durante la conexión. Comprobar la reconexión de ambas partes y retirar los canales públicos heredados. Revisar el coste de un canal por amigo en el tamaño real del grupo.
7. Actualizar conjuntamente el cliente web y el APK. Mantener los recursos con hash de la publicación anterior durante la transición. Avisar a usuarios de Flutter para que conserven sus borradores y actualicen antes de escribir. Las escrituras antiguas de reseñas y las llamadas a Steam incompatibles dejan de estar admitidas. No se convierte una importación a mitad de lote.
8. En dos instalaciones con datos sintéticos, verificar sesión, preferencias y enlaces tras actualizar desde Flutter. Probar también el cambio de cuenta, las notificaciones, el modo avión y el cierre de sesión. Verificar un iPhone físico y un Android con firma compatible. Revisar la CSP en el origen HTTPS de ensayo, especialmente si se usa dominio propio de Supabase.
9. Para ensayar la baja, utilizar una cuenta desechable que tenga comentarios, juegos compartidos, imágenes y sesiones en dos dispositivos. Medios y Auth no forman una sola transacción. Si el proveedor interrumpe el proceso pueden haberse eliminado algunas imágenes. Reautenticar y repetir, comprobar que el siguiente lote solo contenga objetos propios y verificar la desaparición de la identidad. Si el cliente pierde la última respuesta, contrastar el estado con el administrador antes de dar la baja por confirmada. La rotación de copias de seguridad y las retenciones externas dependen del entorno.

## Si falla el ensayo

Cerrar de nuevo las escrituras y detener los productores. Conservar los borradores, las páginas Steam, la última versión de cada reseña y el estado de la cola de limpieza. No restaurar permisos de escritura antiguos ni abrir los buckets para hacer funcionar una versión anterior. Comparar el estado con la copia ensayada antes de reactivar el cliente compatible. La restauración de datos eliminados deliberadamente requiere una decisión independiente del propietario.

## Resultados locales del 29 y 30 de diciembre

Las tandas se ejecutaron en distintas revisiones locales con datos de prueba. Los recuentos se solapan.

| Área | Evidencia y alcance |
|---|---|
| Datos | Pasaron 113 pruebas unitarias, los 28 controles de persistencia y ocho archivos de pruebas SQL tras procesar 81 migraciones en el motor local. En una tanda anterior con PostgreSQL nativo, ocho importaciones simultáneas y ocho ediciones de la misma versión dejaron una sola confirmación por operación. |
| Edge | Deno comprobó los 18 puntos de entrada. Pasaron cuatro pruebas con siete pasos y la red deshabilitada. Quedan 80 usos explícitos de `any` en la comprobación de estilo de Deno. |
| Navegación | De 384 casos de Chromium y WebKit, pasaron 378, se omitieron dos de notificaciones exclusivos de Chromium y fallaron cuatro de texto, transición y modo sin red. Tras ajustar las pruebas, pasaron 36 de 36 casos seleccionados, incluidos los cuatro anteriores. No se repitió la suite completa tras los últimos cambios. |
| Firefox | Pasaron ocho casos de arranque, navegación y presentación en la tanda de tres motores. El proceso de Firefox falló al abrir página en el entorno restringido y la revisión automática denegó repetirlo fuera de ese entorno por agotamiento de cuota. La suite completa queda pendiente. |
| Android | Pasaron las siete pruebas de instrumentación en un emulador API 36 con APK de depuración y configuración ficticia. Esta tanda fue anterior a la baja de cuenta y a los últimos cambios de interfaz. |
| Perfil y Ajustes | En cinco tandas de ocho recorridos de ida y vuelta con animación en WebKit móvil para Windows, el p95 del intervalo entre fotogramas fue de 30–33 ms hacia Ajustes y 32–43 ms hacia Perfil. Cada dirección quedó por debajo del 5 % de intervalos mayores de 50 ms. La auditoría inicial midió 304 y 260 ms, respectivamente. El perfil sin foto usa un único degradado en móvil. Sigue pendiente medir Safari en un iPhone. |
| Rendimiento | Pasaron 14 de 14 casos de Chromium y WebKit. En la última tanda de WebKit, Perfil y Ajustes dieron 31 ms de ida y 33 ms de vuelta con animaciones. Al abrir una ficha y regresar se midieron 92 y 70 ms. El límite de 50 ms se exige solo entre Perfil y Ajustes. |
| Última compilación | Pasaron TypeScript, ESLint, la compilación web con configuración de prueba y la verificación del paquete y del worker. Pasaron 14 de 14 casos de Perfil, contraste, transición, medios y biblioteca sin conexión en Chromium y WebKit. Ambos motores mostraron el avatar y la portada desde referencias heredadas, solicitaron los objetos con sesión y evitaron la ruta pública. El servidor de Storage se simuló. |

## Comprobaciones repetibles

Desde una copia de trabajo de prueba con Node 24, las dependencias instaladas y los navegadores de Playwright disponibles.

```powershell
npm.cmd run typecheck
npm.cmd run lint
npm.cmd test
npm.cmd run test:sql -- --audit
npm.cmd run test:e2e
npm.cmd run test:performance
node scripts/hosting-fixture.mjs
npm.cmd run verify:build
```

El flujo `.github/workflows/ci.yml` especifica los comandos de Deno, el archivo de bloqueo y el APK de depuración con Firebase ficticio. El flujo manual `.github/workflows/persistence-local.yml` prepara una pila local vacía para Auth, PostgREST y Storage. El motor SQL en memoria simula los servicios externos. La regresión de WebKit aplaza el primer registro del worker hasta haber leído los datos ficticios para que el navegador no omita los interceptores. El corte de red, el reinicio, IndexedDB y el borrado se prueban en el navegador.
