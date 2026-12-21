# Migración del cliente de Corpus

**20 de diciembre de 2026 · [Auditoría de paridad y rendimiento](PARITY_AUDIT.md) e [índice de controles Flutter](PARITY_CONTROLS.md). Pendientes el objetivo de fluidez en WebKit, la validación física, las integraciones reales y la aceptación del corte.**

La referencia funcional es Corpus `1.3.2+12` en `dc37f8b71031b3a86ec5c34aa15b8f6c21d1cec5`. La rama local `migration/web-ts-capacitor` nació en ese commit, verificado también como punta remota de `main`. El commit posterior `76196cd` recoge tres borrados de documentación que ya estaban en el checkout al comenzar. Los informes originales se pueden consultar con `git show dc37f8b:AUDIT_REPORT.md`, `AUDIT_IMPLEMENTATION_PLAN.md` y `USE_CASES_ROADMAP.md` usando la misma revisión. El alcance corresponde al cliente activo en esa revisión y a la aclaración del propietario del 10 de diciembre.

## Evidencia de partida

| Superficie auditada | Qué fija para la migración |
|---|---|
| [Manifiesto Flutter](pubspec.yaml), `pubspec.lock`, [README](README.md), [changelog](CHANGELOG.md) y [SRS](docs/SRS_Corpus.md) | 19 dependencias directas de ejecución y 6 de desarrollo. El SRS documenta objetivos y casos de uso. Para resolver discrepancias se usan las pantallas, llamadas y pruebas de la revisión fijada. |
| [ADR de navegación](docs/adr/001-custom-navigation-system.md) y [ADR de división de pantallas](docs/adr/002-god-file-splitting-pattern.md) | El primer ADR exige preservar el contexto por pestaña, la URL y el destino del botón Atrás. El código vigente sitúa Mis juegos en la cuarta pestaña y los bundles en Explorar. El segundo ADR propone pantallas de composición de hasta 300 líneas, controladores independientes de la vista y componentes con entradas explícitas. |
| [Auditoría de noviembre](docs/audit/2026-11/) y tres informes históricos de raíz | Pruebas de regresión prioritarias para `to_play`, fechas del feed, propiedad de objetos en Storage, aislamiento de hilos, permisos de notificación y preservación de la descripción de grupos. Los estados de despliegue de esos informes son históricos. |
| [Cliente](lib/) | 221 archivos Dart. Hay 95 en pantallas y sus componentes, 48 en widgets, 27 en utilidades, 14 en modelos, 12 repositorios con 2 fuentes de datos compartidas, 9 en rutas, 7 servicios, 3 de tema, 1 de estado y 3 de arranque/configuración en raíz. |
| [Assets](assets/), [entrada web](web/index.html) y [manifest](web/manifest.json) | 69 archivos versionados en `assets/`. Solo el escaparate de invitado ocupa 2,31 MB en 21 imágenes. Hay 46 splash en `web/splash/` y un archivo de audio de 3,18 MB fuera de los assets declarados por Flutter. La lista de precarga debe ser explícita. |
| [Backend](supabase/), [entorno de ejemplo](.env.json.example) y [configuración Dart](lib/env.dart) | 73 migraciones SQL, 16 Edge Functions, 4 módulos Deno compartidos y un test SQL de invariantes de publicaciones. El esquema versionado se reconstruye desde las migraciones. El directorio `supabase/schema/` mencionado por el README no figura en esta revisión. |
| [Pruebas del cliente](test/), [integración](integration_test/) y [CI](.github/workflows/) | 77 archivos `*_test.dart` en `test/`, incluidos 18 de integración con arnés. Fuera de ese árbol hay dos ejecutables de integración. El E2E web contiene 11 escenarios. El flujo de dispositivo tiene datos y requisitos de ejecución distintos. |

**Baseline ejecutada.** `flutter test --no-pub --reporter expanded` terminó con **521 pruebas aprobadas, 2 omitidas y 0 fallos**. Las dos omisiones están declaradas en `test/screens/auth_gate_test.dart`. Esta ejecución cubre la VM. Las pruebas específicas de navegador, los dispositivos, el SQL de integración y el despliegue quedan identificados por separado más abajo. La fase 0 es documental.

**Comprobación del inventario.** Se cotejaron automáticamente los 25 paquetes directos con el manifiesto, los 16 nombres de funciones con `supabase/functions/*/index.ts` y los enlaces relativos de este documento con el árbol de trabajo. La equivalencia con producción se verificará sobre un entorno de prueba con la misma revisión de contratos. La auditoría no accedió a los datos del proyecto desplegado.

## Propuesta técnica para aprobación

**Una SPA de React y TypeScript estricto compilada con Vite, en la raíz del repositorio.** Las cinco pestañas comparten sesión, catálogo y mutaciones. El mismo `dist/` puede servirse con la configuración SPA de Vercel o empaquetarse dentro de Android. Supabase ya realiza autorización y cálculo de datos. Una segunda aplicación servidor añadiría otro contrato y dos rutas de despliegue para los mismos flujos.

| Decisión | Aplicación concreta a Corpus |
|---|---|
| React Router en modo datos, History API y módulos de ruta diferidos | Rutas anidadas por pestaña, enlaces reales, carga en frío y errores por ruta. Un registro mínimo guarda última ubicación y posición por pestaña/sesión. La entrada de historial del navegador representa el recorrido efectivo, también al cerrar un diálogo. Los loaders delegan en la misma caché que las vistas. [React Router](https://reactrouter.com/start/data/installation) |
| TanStack Query para estado remoto, React para estado local | Claves con usuario, recurso, filtros y orden. Cancelación al cambiar de búsqueda o de cuenta, paginación con fin explícito, deduplicación, precarga tras interacción y límites de memoria. Las mutaciones y Realtime invalidan las claves afectadas. Editores, selección y overlays viven en su pantalla. Un contexto pequeño gestiona sesión y preferencias. [TanStack Query](https://tanstack.com/query/latest/docs/framework/react/overview) |
| `@supabase/supabase-js`, DTO tipados y validación de entradas externas con Zod | Generar `Database` desde una copia local del esquema de referencia. Los repositorios convierten filas, RPC, JSON y respuestas de funciones en modelos de dominio. Uniones discriminadas para estados, deep links, trabajos de importación y errores. `strict: true`, entradas externas de tipo `unknown`, validación antes de la escritura. Un único cliente por contexto de sesión. [Supabase JS](https://supabase.com/docs/reference/javascript/initializing) |
| CSS Modules, propiedades CSS, HTML semántico y Tabler SVG | Extraer de `app_theme`, `corpus_theme_extension`, `corpus_typography` y de las siete secciones de Diseño la paleta, escalas, radios, espaciado y tipografía Syne local. Modos sistema/claro/oscuro, acento, 2/3/4 columnas y menú flotante. Usar grid, flex, elementos de formulario, diálogos accesibles y controles con foco visible. Punto de partida responsive de 800 px medido en `globals.dart`. |
| TanStack Virtual más paginación en origen | Virtualizar filas de juegos con número de columnas adaptable, biblioteca, perfil, actividad, estantería grande y preview del importador. ID estable al filtrar o reordenar, restauración de ancla y de foco. Reservar espacio de portada, decodificar imágenes a demanda y pausar animaciones fuera de vista. La vista móvil parte de superficies opacas y respeta movimiento reducido. [TanStack Virtual](https://tanstack.com/virtual/latest/docs/introduction) |
| Web Workers de módulo creados bajo demanda | Mover el parseo CSV/Stash JSON/HAR, la decodificación de JSON IGDB voluminoso y la preparación de imágenes. `isolate_runner.dart` ejecuta esas tareas en el hilo del navegador en Flutter Web. Transferir buffers, identificar cada trabajo, informar progreso y descartar resultados cancelados. Para imagen, probar `createImageBitmap` y `OffscreenCanvas` en el worker y disponer de codec diferido en worker para plataformas sin soporte. Medir también agrupación de actividad y cálculo de sagas/radar con bibliotecas grandes. [OffscreenCanvas](https://developer.mozilla.org/en-US/docs/Web/API/OffscreenCanvas) |
| PWA con `vite-plugin-pwa`, Workbox `injectManifest` y un solo SW web en el ámbito de la app | Lista cerrada de HTML, entrada, CSS y recursos mínimos de arranque. Rutas secundarias e imágenes públicas bajo demanda, con límites de entradas, caducidad y cuota. Solo navegación HTML usa el shell offline. Auth, respuestas por usuario, API, mutaciones y subidas quedan fuera de Cache Storage. Actualización con aviso y activación al terminar la edición/importación. El mismo registro recibe push y se entrega a FCM. El APK sirve el bundle local empaquetado. [Workbox con Vite](https://vite-pwa-org.netlify.app/guide/inject-manifest) · [Firebase Messaging](https://firebase.google.com/docs/cloud-messaging/web/receive-messages) |
| Vitest, Testing Library, MSW, Playwright y pruebas del APK | Reglas puras y codecs con vectores Dart, componentes por rol/etiqueta, contratos HTTP deterministas en tests, integración con Supabase aislado y E2E Chromium/WebKit/Firefox. Probar permisos, intents y proceso Android en emulador y dispositivo. El proyecto de Playwright WebKit ayuda a detectar regresiones entre cambios y se complementa con iPhone instalado. [Playwright](https://playwright.dev/docs/browsers) |

**Estructura propuesta.** `index.html`, `package.json`, el lock de npm y las configuraciones de Vite, TypeScript y Capacitor vivirán en raíz. `src/app/` contendrá router, arranque y sesión. `src/features/<dominio>/` agrupará páginas, componentes, hooks de caso de uso y repositorio de ese dominio. `src/domain/` alojará reglas compartidas sin dependencias de navegador, `src/data/` el cliente y tipos de transporte, `src/ui/` el sistema de diseño, `src/platform/` los adaptadores y `src/workers/` los procesos pesados. `public/` contendrá manifest, iconos y estáticos públicos seleccionados. Las pantallas reciben los servicios a través de hooks y los componentes reciben sus datos por propiedades. El build importará los recursos compartidos desde `assets/` de forma selectiva.

**Actualización desde el cliente publicado.** `vercel_build.sh` compila con `--pwa-strategy=none` y el repositorio mantiene un SW específico para mensajería. Conservar origen, URL de arranque e identidad de la PWA existente. El nuevo SW debe reconocer los clics pendientes, revalidar el documento y dejar que una pestaña abierta termine sus escrituras con la versión que la inició. Verificar en iPhone una actualización desde la PWA Flutter instalada, además de la instalación limpia.

### Contratos de plataforma

| Capacidad | Web, PWA iOS y escritorio | Android Capacitor |
|---|---|---|
| Sesión, preferencias y ciclo de vida | Storage de Auth del SDK en el mismo origen, preferencias pequeñas persistentes y lectura de claves Flutter existentes. Ajustes pendientes asociados al usuario. Reconciliar al reconectar y al volver a primer plano. | Adaptador de sesión respaldado por almacenamiento protegido con Android Keystore y `@capacitor/preferences` para preferencias ordinarias. Probar una actualización sobre una instalación Flutter firmada, identificando claves, prefijos, namespace y formato antes de copiar. Migración local idempotente y reautenticación explícita si el token expiró. [Preferences](https://capacitorjs.com/docs/apis/preferences) |
| Enlaces, retorno y medios | URL, atrás/adelante, apertura en nueva pestaña, `http`, `https` y `mailto` validados. Conservar callback de recuperación y parámetros de autenticación hasta que los consuma el SDK. Enlaces externos de tiendas y vídeo según la preferencia del usuario. Audio/vídeo con sonido tras interacción, reproducción con controles y manejo del rechazo de `play()`. [WebKit](https://webkit.org/blog/6784/new-video-policies-for-ios/) | `@capacitor/app` para `getLaunchUrl`, `appUrlOpen`, ciclo de vida y botón atrás. Un destino pendiente se consume una vez cuando sesión y router están listos. `@capacitor/browser` para webs externas e intent del sistema para correo. Mantener el retorno HTTPS de Auth actual. Verificar App Links, asociación del dominio y fallback web en instalación real. [Capacitor App](https://capacitorjs.com/docs/apis/app) |
| Selección, recorte y subida | `input[type=file]` con `multiple` cuando procede, `File` y `Blob`. Cropper.js diferido para avatar 1:1 y banner 3:1. Preparar MIME, dimensiones y extensión reales, quitar metadatos y preservar transparencia. | Selector de fotos del sistema con `@capacitor/camera` para imagen y selector de documentos para CSV/JSON/HAR. Consumir URI como archivo/flujo, evitar grandes copias base64 en el puente. Recuperar selección tras recreación de la actividad. La captura por cámara se ofrece únicamente en flujos que la admitan. |
| Notificaciones | SDK modular de Firebase y VAPID, detección de soporte, permiso solicitado desde un botón. En iOS/iPadOS, Web Push para PWA añadida a Inicio desde 16.4. Conservar el feed interno cuando el permiso esté denegado. Un solo aviso por evento y una sola navegación al pulsarlo con la app abierta, cerrada o en segundo plano. [WebKit](https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/) · [FCM web](https://firebase.google.com/docs/cloud-messaging/web/get-started) | `@capacitor/push-notifications` con FCM, `@capacitor/local-notifications` para primer plano cuando corresponda, canal `corpus_default`, permisos y token por usuario/dispositivo, rotación y baja en logout. Conservar `com.rafaelcasado.corpus.corpus`, firma y secuencia de `versionCode`. [Capacitor Push](https://capacitorjs.com/docs/apis/push-notifications) |
| Transporte al backend | SDK sobre HTTPS al dominio existente. Las Edge Functions validan origen en preflight. Desarrollo y preview deben usar un origen admitido por el código versionado. | El origen predeterminado `https://localhost` difiere de los orígenes locales admitidos en `supabase/functions/_shared/cors.ts`. Probar en F2 con fixtures el adaptador Android acotado a las peticiones JSON hacia las Edge Functions propias mediante `CapacitorHttp`, conservando URL, apikey, JWT del usuario, estado HTTP y cuerpo. Auth, PostgREST, Storage binario y WebSocket se verifican por sus transportes propios. [Configuración Capacitor](https://capacitorjs.com/docs/config) · [CapacitorHttp](https://capacitorjs.com/docs/apis/http) |
| Viewport y navegación táctil | `viewport-fit=cover`, `env(safe-area-inset-*)` en los cuatro bordes, `dvh` con fallback, scroll nativo, selección, zoom, autocompletado semántico y teclado. Probar rotación, campos al pie de modales y restauración de scroll. | Respetar barras e insets del sistema, teclado y back. Validar scroll con listas reales en gama media/baja y perfil de renderizado de WebView. El menú flotante vigente conserva su opción de usuario. |

## Mapeo completo de pubspec

Cada fila corresponde a una dependencia directa del manifiesto fijado. Las versiones concretas de npm, Node, Capacitor, sus plugins y la cadena Android se fijarán juntas mediante lockfile y un build reproducible en la fase correspondiente.

| Paquete Dart | Uso observado → decisión web y Android |
|---|---|
| `flutter` | Widgets Material, estado y navegación → React, DOM, CSS, React Router. Eliminar motor, canvas, puente Dart/JS y transiciones simuladas. |
| `cupertino_icons` | Declarado. El catálogo visible de iconos usa Tabler. La fuente Cupertino se retira del bundle. |
| `supabase_flutter` | Auth, PostgREST, RPC, Realtime, Storage y funciones → `@supabase/supabase-js` detrás de los repositorios. |
| `http` | Importado por el backend falso del arnés y soporte E2E. `fetch`, `Request` y `Response` para transporte y pruebas. |
| `image_picker` | Avatar, banner, comentarios y reseñas → selector HTML / Photo Picker del sistema mediante adaptador. |
| `url_launcher` | Enlaces externos validados → anclas, navegador Android e intent según esquema. |
| `shared_preferences` | Tema, columnas, navegación y sincronización pendiente → adaptador de preferencias por plataforma y conciliación con `user_settings`. |
| `file_picker` | Importadores desde bytes o ruta → File API y selector de documentos Android, incluidos cancelación y archivo vacío. |
| `csv` | CSV delimitado por comas con comillas y saltos → Papa Parse dentro del worker, sin convertir automáticamente los tipos. Normalización propia de Corpus. |
| `flutter_image_compress` | Compresión, alfa PNG, sanitización de metadatos y formato real → pipeline del worker y pruebas binarias. |
| `firebase_core` | Inicialización pública → `firebase/app` diferido en web y configuración nativa Google Services en Android. |
| `firebase_messaging` | Token, VAPID, mensajes, clic y ciclo de vida → `firebase/messaging` y plugin Push de Capacitor. |
| `flutter_local_notifications` | Avisos locales, foreground y prueba → Notifications API/SW cuando proceda y Local Notifications en Android. |
| `web` | History, enlaces, permisos y mensajería al SW → APIs DOM tipadas en TS y router. Retirar wrappers condicionales y stubs de Dart. |
| `image_cropper` | Edición de perfil → Cropper.js local y diferido, recorte con proporción bloqueada. Retirar cargador JS externo y actividad uCrop de Flutter. |
| `cross_file` | `XFile` en media compartida → `File`/`Blob` y URI resuelta en el adaptador Android. |
| `cached_network_image` | Portadas y avatares → `img` responsiva, caché HTTP, carga diferida y fallback por error. |
| `flutter_svg` | SVG de estadísticas de perfil → SVG declarativo de la aplicación con tamaño y nombre accesible. |
| `tabler_icons_next` | Diccionario `CorpusIconKind` → imports individuales de `@tabler/icons-react`, conservando significado, trazo y etiquetas. |
| `flutter_test` (dev) | Modelos, repositorios, widgets y flujos → Vitest, Testing Library y cobertura V8/LCOV. |
| `integration_test` (dev) | Flutter Driver, navegador y dispositivo → Playwright y suite de interacción del APK con Maestro. |
| `flutter_lints` (dev) | Análisis Dart → TypeScript estricto y ESLint con reglas de TypeScript, React Hooks y accesibilidad. |
| `flutter_launcher_icons` (dev) | Aprovechar logos, iconos PWA y maskable existentes. Generar densidades y adaptive icons con `@capacitor/assets` y verificar el manifest. |
| `mocktail` (dev) | Dobles en tests → `vi.fn`, repositorios inyectables y MSW para respuestas HTTP de prueba. |
| `path` (dev) | Rutas de archivos del runner E2E → `node:path` en herramientas. En la app, URL y File API. |

También se retiran `web_viewport_sync*`, la mutación del meta viewport y del DPR, el arrastre de ratón que simula scroll, `EdgeSwipeBackDetector`, la sincronización manual de tokens de historial y los parches de scroll específicos del motor. Sus pruebas se traducen a comportamientos observables como volver al diálogo correcto, mantener la posición, usar rueda/teclado y mostrar contenido sobre el teclado.

## Inventario funcional y criterios de paridad

Cada fila tiene una fase responsable. **Pendiente** significa que todavía se ejecuta en Flutter. Para cerrarla, anotar el commit TS, las pruebas equivalentes y su resultado. Las rutas de esta tabla son relativas a `lib/` salvo indicación expresa.

| Fase | Estado | Área y fuentes principales | Comportamiento que debe poder verificar el usuario |
|---|---|---|---|
| 1 | Verificada · `bb06fb7` | Diseño y shell · `theme/`, `widgets/design/`, `screens/design/`, `screens/main_screen.dart` | Siete secciones de diseño operativas en `/design`. Navegación móvil y escritorio, foco, selección, reducción de movimiento, historial y restauración de scroll comprobados en navegador. La conexión de cada pestaña de producto sigue el calendario de su módulo. |
| 1–5, 7 | Verificadas en web · enlaces nativos simulados | Rutas · `routes/`, `services/deep_link_service.dart` | Raíces `/`, `/inicio`, `/buscar`, `/actividad`, `/mis-juegos`, `/perfil`. Bajo la raíz activa, ID entero de juego, UUID de perfil, `resena/:id`, `post/:id`, `bundle/:id`, `amigos`, `notificaciones`, `logros[/id]` y `:userId/logros[/id]`. Aceptar `/bundles` y `/bundles/:id` históricos. Diferenciar rutas internas de URLs públicas. Probar enlace frío, recarga, destino ausente, cambio y reselección de pestaña, modal, atrás y adelante. Cada destino entra en servicio con su módulo. |
| 2 | Verificada con fixtures y login real | Sesión y cuenta · `main.dart`, `state/session_state.dart`, `screens/auth/`, `repositories/auth_repository.dart` | Visitante con acceso a descubrimiento y llamadas a iniciar sesión en áreas privadas. Registro con username, confirmación por correo o sesión inmediata, login, reset, nueva contraseña, cambio de email y logout. Cambiar de usuario cancela suscripciones, reinicia badges, pestañas y datos privados, incluso si hay respuestas anteriores en vuelo. |
| 2 | Implementada · pruebas con fixtures | Preferencias · `services/user_settings_service.dart`, `utils/appearance_sections_config.dart`, `screens/settings_screen.dart`, `screens/appearance_screen.dart` y `screens/settings/*appearance*` | Las 13 claves sincronizadas incluyen modo/acento, columnas, barra flotante, enlaces de tiendas, fuente de tiempos, orden y ocultación de Inicio/Información, dos estilos de cuenta atrás y días para ofertas. Conservar defaults, claves obsoletas, ajustes previos y cambios pendientes offline en reconexión. Pantalla de información, versión y créditos. La acción de vaciado de datos está condicionada a debug en el original. |
| 3 | Verificada con fixtures | Inicio y bundles · `screens/home/`, `screens/bundles/`, `repositories/home_repository.dart` | Hero y escaparate oficial de invitado, bundles próximos a vencer, actividad global Stash, próximos de wishlist y anticipados. Orden, ocultación y countdown configurables. Bundle con tienda, niveles, juegos, expiración y enlace de salida. Fallo de una sección permite seguir usando las demás. |
| 3 | Verificada con fixtures | Explorar y catálogo · `screens/library/{search,filter,filter_option,group_games}_screen.dart`, `services/igdb_service.dart`, `repositories/game_catalog_repository.dart` | Popularidad, búsqueda normal y modo selector, bundles, paginación y cancelación de búsquedas antiguas. Ordenar y filtrar por género, tema, modo, perspectiva, plataforma y categoría. Preservar alias, inclusión de padres/versiones y badges del estado propio. Explorar por empresa, colección, franquicia y juegos relacionados. |
| 3 | Verificada con fixtures | Ficha de juego · `screens/library/game_details/`, `screens/library/game_details_screen.dart`, `services/duracionde_service.dart` | Hero, información y tiempos IGDB/DuracionDe, crítica Metacritic, pestañas de medios, enlaces localizados, relacionados y comunidad Stash. Galería, vídeo, imágenes ausentes, reseñas por juego y «quién lo tiene». Conservar identificadores de catálogo, también los juegos exclusivos de Steam con ID negativo. |
| 4 | Implementada · lecturas reales y fixtures | Biblioteca y reseña · `models/{game_status,user_game,review,rating_utils}.dart`, `repositories/review_repository.dart`, `screens/library/{library_screen,review_modal*}.dart` | Añadir, editar, borrar y retirar de la biblioteca. Persistir `wishlist`, `to_play`, `playing`, `beaten`, `completed`, `abandoned`, `on_hold` y sus alias de entrada. Reglas de campos por estado, media de subnotas, comentario, fotos, progreso, horas, fechas manuales, tipo de finalización, replay y compañeros. Conservar fecha en ediciones y tratar los cambios de estado con las reglas vigentes. |
| 4 | Implementada · lecturas reales y fixtures | Mis juegos y estantería · `screens/my_games/`, `screens/profile/collection_shelf_screen.dart`, `repositories/{collection,game_group}_repository.dart`, `utils/shelf_platforms.dart` | Juegos en curso y por jugar con filtro rápido. Estantería física por edición/plataforma, lomos y cajas de cada familia, incorporación individual o en lote, cambio y eliminación de plataforma. CRUD de colecciones y listas clasificadas, portada, notas por juego, orden de colecciones y elementos. Conservar descripción en el fallback histórico de `is_ranked`. |
| 4 | Implementada · lecturas reales y fixtures | Perfil y logros · `screens/profile/`, `repositories/{profile,achievements}_repository.dart`, `utils/{achievement_utils,level_calculator,genre_radar_calculator}.dart` | Perfil propio y ajeno, edición de identidad, bio, plataformas, avatar/banner. Juegos filtrados, reseñas, diario por año, amigos, estantería, estadísticas, histograma y radar. Hall of Fame de hasta 5 posiciones. Progreso XP, rareza, logros de saga y juegos asociados con deduplicación y umbrales coherentes con BD. Presencia y actividad de Steam cuando existen. |
| 5 | Implementada · fixtures y SQL aislado | Amigos · `screens/social/{friends,user_friends}_screen.dart`, `repositories/social_repository.dart`, `repositories/shared/` | Buscar usuarios, solicitudes recibidas/enviadas, enviar, aceptar, rechazar, cancelar, eliminar amistad, ver amigos de otro perfil y estado de relación. Propiedad de la acción, presencia, contadores y perfiles parciales. |
| 5 | Implementada · fixtures y SQL aislado | Actividad · `screens/activity/`, `repositories/activity_repository.dart`, `models/post_stats.dart` | Feed paginado e incremental, grupos de cambios de estado, detalle individual/agrupado, historias y vistas. Likes, comentarios, hilos, respuesta al comentario, mención, cita de juego, fotos, borrado y co-op. Conservar aislamiento de interacciones por `post_id` aunque compartan `review_id`, offset y lectura. |
| 5/7 | Bandeja verificada · push simulado en F7 | Notificaciones · `screens/social/notifications_feed_screen.dart`, `screens/settings/notifications_screen.dart`, `repositories/notifications_repository.dart`, `services/notification_service.dart` | Preferencias de amigos, wishlist, bundles, comentarios y respuestas. Contadores en vivo, lectura individual/global, paginación estable `created_at,id`, aviso de prueba y selección del destino y comentario correctos. F5 cierra el flujo interno. F7 comprueba entrega de sistema. |
| 4–6 | Perfil, reseñas y comentarios verificados con fixtures | Medios · `services/media_upload_service.dart`, `utils/{image_compressor,storage_utils}.dart` | Recorte, formatos reales, transparencia y metadatos. Subida múltiple con orden de selección, máximo actual de 3 en paralelo y eliminación compensatoria si falla el lote. Renovar perfil y limpiar el objeto sustituido después de guardar. La reseña y el comentario conservan sus propios adjuntos. |
| 6 | Implementada · muestras reales y escritura verificada | Importación de archivos · `services/import_service.dart`, `utils/stash_json_to_csv_converter.dart`, `screens/settings/{integrations,import_preview}_screen.dart` | CSV, JSON Stash y HAR con respuestas JSON o base64. Límite actual de 25 MiB. UTF-8/BOM y Windows-1252, comillas, saltos, alias de columnas, decimales, horas, notas 0–10/100 y fechas. Deduplicar Stash por juego y modificación más reciente. Coincidencias IGDB exactas/ambiguas/ausentes, corrección manual, selección y edición previa. Cancelar, mostrar progreso y reintentar sin duplicar reseñas ni borrar actividad manual. El conversor Stash alimenta el importador. En la UI vigente no se encontró una acción de exportación general. |
| 6 | Implementada · fixtures y SQL local | Steam · `repositories/integrations_repository.dart`, `screens/settings/steam_import_*` | Vincular por URL o ID, desvincular, filtrar por minutos jugados, gestionar perfil privado. Trabajo por lotes, progreso Realtime, `done`, `catalogGames` y `userGames`. Conservar minutos, última partida e ID exclusivo de Steam al llegar a la misma vista previa que Stash. |
| 7–8 | PWA y build web verificados en local · Capacitor sincronizado · dispositivos y distribución pendientes | PWA, Android y distribución · `web/`, `android/`, `ios/Runner/`, `vercel*`, `.github/workflows/`, `tool/` | Instalación, actualización sobre instalaciones existentes, arranque en frío, reanudación, permisos rechazados, edición con teclado y pérdida de red. Distribución web y APK/AAB reproducibles, firma, notas y checksums. Escritorio e iOS pasan a distribución PWA. |

### Contratos del backend que consume el cliente

El límite de compatibilidad incluye nombres, tipos, proyecciones públicas, claves de conflicto, ordenación, paginación, propietarios, triggers y errores. La fuente para selectores compartidos es [postgrest_utils.dart](lib/utils/postgrest_utils.dart). La verificación de mutaciones se hará con dos usuarios aislados y un visitante en un entorno de prueba.

| Dominio | Tablas, RPC y condiciones |
|---|---|
| Identidad y configuración | Supabase Auth con metadata `username`, `users` con proyección pública distinta de la propia y `user_settings` con caché local, dirty flag y JSON pendiente. Presencia en el canal `online-users`. Conservar `APP_REDIRECT_URL` con el valor por defecto de `env.dart`. La plantilla también incluye `IGDB_CLIENT_ID`. El cliente de catálogo llama al proxy y las credenciales de Twitch/Steam y del emisor FCM pertenecen al backend. |
| Catálogo y colección | `games.igdb_id`, `user_games(user_id,game_id)`, `reviews`, `user_game_platforms`, `game_groups`, `game_group_items`, `hall_of_fame`, `achievements`, `user_achievements`. Mantener nulabilidad, orden y proyecciones parciales. Las reseñas alimentan triggers de biblioteca, actividad y XP. El cliente calcula presentación y progreso de saga. |
| Social y actividad | `friendships`, `v_friend_pairs`, `partner_ids`, `activity_feed`, `feed_posts`, `review_likes`, `review_comments`, `story_views`. RPC `current_post_for_review`, `ensure_review_post`, `get_post_stats`, `get_review_post_stats`, `get_unread_activity_summary`, `mark_activity_read`. Mantener lecturas sin efectos secundarios al resolver enlaces y el aislamiento de posts agrupados. Verificar con [la suite SQL](supabase/tests/feed_posts_test.sql). |
| Mensajería | `notifications`, `notification_preferences`, `push_tokens` (upsert por `token`, `platform=web/android`), `client_error_log` en el manejo de errores actual. RPC `get_unread_notifications_count`, `mark_notification_read(p_notification_id)`, `mark_all_notifications_read`. Realtime de actividad, solicitudes, notificaciones y `steam_import_jobs`, con limpieza y recarga tras reconexión. |
| Enriquecimiento y Storage | `active_bundles`, `stash_community_reviews`, `stash_game_stats`, `stash_sync_metadata`. Buckets `avatars`, `banners`, `user_uploads`, rutas del propietario y URL públicas existentes. Verificar cargas, sustitución y borrados solo de objetos propios, incluido un fallo parcial. |

| Edge Functions versionadas | Contrato del cliente |
|---|---|
| `igdb-proxy` | Consulta `{endpoint,query}`, control de 429 y resultados como JSON o texto. El backfill autenticado usa `{endpoint: 'backfill_game',game}`. El servicio Flutter deduplica solicitudes en vuelo y conserva hasta 150 consultas durante 10 minutos. |
| `fetch-duracionde-time`, `fetch-stash-game-stats`, `fetch-stash-reviews`, `get-metacritic-score` | DuracionDe recibe `igdb_id,title`. Ambas funciones de Stash reciben `igdb_id`. Metacritic recibe `gameId` como cadena, `gameTitle` y `metacriticSlug` opcional. Probar la ficha con enriquecimiento parcial o caducado. |
| `resolve-steam-id`, `steam-library-import` | Conservar `urlOrId`, respuesta `success/steamId/steamName` y `minPlaytimeMinutes`. El progreso del trabajo se correlaciona con el usuario y el resultado pasa por confirmación en preview. |
| `send-test-notification`, `send-push-notification` | Para la prueba se envía el token propio. El cliente actual admite fallback al remitente con `data.type=test` ante 404. Preservar propiedad, payload, canal Android y comportamiento cuando solo funciona el aviso local. |
| `backfill-covers`, `fetch-stash-feed`, `sync-bundles`, `steam-presence-poll`, `notify-bundle-expiring`, `notify-comment`, `notify-friend-activity` | Procesos de servidor y productores de datos o avisos. Probar sus efectos observables en catálogo, feed, presencia y destino de notificación con el contrato existente. |

**Límites de las fuentes.** El SRS describe Drift, una cola general de escrituras offline y el borrado definitivo de cuenta (CU-14). En este cliente se observa persistencia de ajustes pendientes y una utilidad de limpieza solo de depuración. Para paridad se probarán esos comportamientos, los errores de red recuperables y la conservación del borrador mientras se reintenta. La entrega de una nueva cola global o de una API de eliminación definitiva sería una decisión de producto separada.

## Plan de ejecución y retirada de Flutter

Cada fase de implementación concluye con un commit revisable, actualización de este archivo y aprobación antes de la siguiente. La evidencia común será `npm ci`, typecheck, lint, pruebas del módulo y build de producción, con comandos, resultados y cobertura por comportamiento. Toda pantalla conectada debe probar carga, contenido, vacío y error recuperable con datos del contrato. Los dobles están circunscritos a las pruebas. Las fases incorporan las pruebas de sus flujos desde el primer cambio.

| Fase | Entrega | Definición de terminado |
|---|---|---|
| **0 · Auditoría** | Rama, inventario, mapeo, contratos y propuesta | Base remota contrastada, baseline VM y revisión del alcance registradas. Cierre documental. |
| **1 · Cimientos y diseño** | Proyecto TS en raíz, entrada DOM, guía de diseño operativa, tokens, router, recursos selectivos, CI web de la rama y manifest básico | Guía navegable por teclado y lector, claro/oscuro y zoom. Rutas probadas con historial real y fichas de prueba solo en el arnés del router. Verificar 390, 800 y 1280 px, iOS con safe areas, columnas, foco y selección. Medir bundle comprimido, primera carga y scroll Flutter/TS con el mismo equipo y datos. Registrar dispositivo, navegador y umbrales antes de la expansión. |
| **2 · Datos, sesión y preferencias** | Tipos y repositorios iniciales, auth real, invitado, recuperación, persistencia por cuenta, presencia y conciliación de ajustes | Contratos locales reproducibles con visitante y dos cuentas. Probar limpieza al cambiar cuenta, tokens refrescados, enlaces de correo, pérdida de red con ajustes pendientes y upgrade desde preferencias Flutter. Verificar los contratos con fixtures HTTP y WebSocket en Chromium y WebKit móvil. Probar la carga binaria en el adaptador simulado. La ejecución en Android real corresponde a la fase final por decisión del propietario. |
| **3 · Lecturas de catálogo y navegación pública** | Inicio, filtros y selector, catálogo/agrupaciones, fichas y bundles, enriquecimiento y enlaces | Recarga directa en URLs vigentes y alias, atrás/adelante al filtrar y scroll por pestaña. Aserciones sobre parámetros IGDB, solicitud deduplicada, 429, respuesta vacía, backfill autenticado y fallo de proveedor. Comprobar celdas virtualizadas y portadas lazy con listas largas. |
| **4 · Biblioteca, perfil y edición** | Reseñas, medios y co-op, Mi biblioteca, Mis juegos, colecciones y estantería, perfil/diario, Hall of Fame y logros | Dos clientes sobre el mismo esquema leen las mismas escrituras. Validar siete estados, fechas y subnotas, transiciones de feed, rollback de fotos, permisos, rankings y reemplazo de slot. Ejecutar regresiones de perfil público, estantería, orden, XP y sagas. Medir una biblioteca larga restaurada desde caché. |
| **5 · Actividad, amigos y avisos internos** | Relaciones, presencia, historias, feed agrupado, likes, comentarios, badges, preferencias y bandeja | Dos sesiones ven los cambios. Probar reanudación sin dobles listeners, hilos separados por post y enlaces a comentarios de posts históricos. Ejecutar las invariantes SQL en base aislada y comprobar que las operaciones por visitante o usuario distinto respetan RLS. |
| **6 · Importaciones y trabajo pesado** | Workers CSV/Stash JSON/HAR, match IGDB, Steam y preview virtualizada | Comparar resultados con los parsers Dart sobre archivos representativos. Verificar tamaño límite, codificación, duplicados, coincidencias ambiguas, fechas y puntuación, perfil privado y juegos Steam sin IGDB. Conservar lotes actuales de 25 escrituras y máximo de cuatro búsquedas simultáneas como referencia. Interrumpir después de una escritura parcial, reintentar y verificar reseñas, biblioteca y feed. Medir respuesta de cancelar y scroll durante el proceso. |
| **7 · PWA iOS/escritorio y Android** | SW de producción, cache/update/offline, FCM web/nativo y proyecto Capacitor definitivo en `android/` | Probar instalación limpia y upgrade de PWA y APK, arranque profundo, push real en primer/segundo plano y proceso cerrado, permisos denegados, rotación, teclado y back. Validar firma e ID sobre la instalación Flutter previa. El informe de red de primera visita y la lista del precaché excluyen galerías, splash masivos y audio. Login/logout no deja respuestas privadas en el SW. Ensayar recambio del SW FCM conservando registros/tokens o renovándolos y verificar una sola entrega. |
| **8 · Paridad final y corte** | Matriz E2E completa, workflows/hosting de reemplazo, retirada de legado de la rama | E2E Chromium/WebKit/Firefox, iPhone instalado y Android real de gama media/baja, pruebas de contrato y CI verdes. Build limpio desde clon nuevo, Vercel con fallback solo de navegación y recursos con hash, APK/AAB con firma y checksums. Registrar versión, artefactos, métricas frente a F1 y ensayo de vuelta al último cliente compatible. La publicación y el cambio de tráfico se deciden después de aceptar estos resultados. |

**Momento de retirada.** En F1–F6 el proyecto raíz TS convive con el código de referencia. Los builds escriben en salidas distintas. En F7 se sustituye el host Flutter de `android/` tras conservar identidad, firma, Firebase, iconos, permisos y comprobaciones de release. La referencia Android anterior sigue compilándose desde `dc37f8b` en un checkout separado. En F8, con la matriz aceptada, se retiran de la rama `lib/`, `pubspec.*`, metadatos/análisis Flutter, runners nativos de iOS/macOS/Linux/Windows, el shell Flutter `web/`, tests/drivers Dart y herramientas exclusivamente Flutter. Antes se trasladan los estáticos, pruebas, herramientas y obligaciones de distribución que tengan sucesor. `supabase/`, `assets/`, `docs/` y el historial contienen los contratos y fuentes compartidas.

## Matriz de verificación para reanudar

| Base vigente | Sustitución y evidencia esperada |
|---|---|
| `test/models`, `test/utils`, `test/services`, `test/repositories`, `test/state`, `test/routes`, `test/igdb_service_test.dart`, `test/level_calculator_test.dart` | Vitest con las entradas y salidas observables de cada caso. Tests HTTP contra MSW para proyecciones/payloads, local Supabase para permisos, triggers y RPC. Incluir JSON parcial/nulo, importaciones antiguas, 401/403/429, timeouts, errores de red, fechas y concurrencia. |
| `test/screens`, `test/widgets`, `test/widget_test.dart` | Testing Library y navegador real para teclado/foco, scroll, formularios, modal de reseña, imágenes, persistencia y renders responsive. Reemplazar expectativas sobre clases y árboles de Flutter por resultados accesibles al usuario. Revisar individualmente los dos casos de AuthGate omitidos frente al arranque de invitado vigente. |
| 18 archivos `test/integration/*_test.dart` | **F1–2** smoke móvil, resiliencia/responsive, arranque escalonado, auth y rutas profundas/perfil/ajustes/diseño. **F3–4** inicio/explorar/filtros, filtros E2E, inicio/biblioteca/grupos límite, ficha/reseña, mis juegos/estantería, perfil/diario/HOF/logros. **F5** amigos/perfil público, social/colecciones, actividad/historias/notificaciones, búsqueda/reseña/comentario y co-op/comentarios ricos/aislamiento de posts. **F6** ajustes/apariencia/avisos/Steam e importación/preview Stash. Un flujo que cruza fases se cierra cuando pasa de extremo a extremo. |
| 11 escenarios de `integration_test/web_app_e2e_test.dart` y `test/utils/web_js_chrome_test.dart` | Playwright reproduce los filtros de Explorar, perfil propio y perfil ajeno, auth, reseña con Atrás, actividad social, colecciones, perfil/HOF, enlace frío, enlace roto móvil y apariencia/importación. Además verifica callback PKCE, estado del historial y mensaje de clic del SW. Los 11 actuales usan navegador real y arnés con backend de prueba. |
| `integration_test/app_test.dart`, `test_driver/` y `tool/run_web_e2e.dart` | Ensayar registro, reseña y biblioteca con cuenta efímera en entorno de prueba, y actualización de APK firmado con datos preexistentes. Los recorridos de dispositivo incluyen handoff de archivo, permiso de notificaciones, enlace de correo y reanudación del proceso. |
| `.github/workflows/{ci,web-e2e,release-android}.yml` y Vercel | Mantener escaneo de secretos, validación de funciones y SW, LCOV, CI de PR y E2E programado. Sustituir los comandos Flutter por scripts npm, Playwright, Capacitor sync y Gradle. Conservar release etiquetada, dry-run con firma efímera, APK/AAB, SHA256 y notas desde CHANGELOG. Configuración de frontend y SW derivada de variables públicas con fallo explícito ante valores requeridos ausentes. |

**Medición propuesta.** Registrar build y red en frío y caliente por plataforma. Medir en la misma biblioteca el tiempo hasta tarjetas utilizables, p95 de duración de frame en scroll, tareas de más de 50 ms, nodos DOM montados y memoria tras cambiar de pestaña. Repetir con 1.000 elementos y con un archivo cercano a 25 MiB. Como objetivos de aceptación iniciales, biblioteca caliente en menos de 200 ms, búsqueda bajo 1,5 s y actualización del feed bajo 2 s en las condiciones del SRS. Separar tiempo de red y tiempo de render. Para WebView a 60 Hz se propone p95 de frame de hasta 20 ms y que el DOM montado dependa del viewport. Los umbrales se contrastarán con las trazas de F1 y son objetivos, no mediciones ya obtenidas.

## Entrega de la fase 1

Implementación en `bb06fb7`. La entrada de revisión de la rama abre la guía pública local `/design`. Las fichas de prueba viven en `tests/router/`. Los destinos de producto se registrarán cuando se entregue su módulo. La ruta Diseño de Flutter estaba restringida a debug. Por decisión del propietario del 11 de diciembre, la web conserva `/design` como guía permanente de componentes.

| Archivos | Entrega |
|---|---|
| `package*.json`, `tsconfig.json`, `vite.config.ts`, `eslint.config.mjs`, `index.html`, `public/` | SPA React en raíz, TS estricto, lockfile, CSS y secciones diferidas, manifest básico e iconos. El service worker de instalación, actualización y mensajería corresponde a F7. |
| `src/app/`, `src/ui/`, `src/features/design/`, `src/main.tsx` | Guía HTML de Fundamentos, Botones, Campos, Selección, Navegación, Feedback y Superficies. Syne local, temas sistema/claro/oscuro, ocho acentos y cuadrícula configurable. Shell de pestañas adaptable, enlace directo, atrás/adelante, diálogo con foco y recuperación ante fallo de carga de un módulo. Las preferencias de la guía tienen un namespace local propio. |
| `.github/workflows/web-ts.yml`, `playwright.config.ts`, `tests/`, `.gitignore` | CI de rama, pruebas unitarias, recorridos Chromium/WebKit, auditorías de accesibilidad y benchmark reproducible de la guía Flutter/TS. Los resultados siguientes son ejecuciones locales. |

| Verificación | Resultado |
|---|---|
| `npm ci`, `npm run typecheck`, `npm run lint`, `npm run build` | Correctos con Node 24.18.0 y npm 11.16.0. JS de entrada de 105,11 kB gzip. ESLint 9 es la versión admitida por el peer de `eslint-plugin-jsx-a11y` en este lockfile. npm avisa de fin de soporte de esa rama del linter. |
| `npm test` | 11 pruebas aprobadas de rutas y preferencias, incluidos valores antiguos o corruptos. |
| `npm run test:e2e` | 14 pruebas aprobadas, siete en Chromium y siete en WebKit con perfil iPhone 13. Historial, recarga y scroll entre pestañas, alias de bundles, retorno de foco desde diálogo, teclas de pestaña, validación, tema, manifest, selección y reintento tras error de red. Anchos de 320, 390, 800 y 1280 px y ampliación de texto al 200 %. |
| Accesibilidad | Axe comprobó siete secciones × dos temas × dos motores, sin infracciones para las reglas WCAG 2 A/AA y 2.1 AA ejecutadas. Lighthouse móvil dio 100/100 en accesibilidad para Fundamentos. Se revisó la presentación en móvil y escritorio. VoiceOver y safe areas físicas quedan para la comprobación en iPhone. |

### Comparación de Fundamentos en el mismo equipo

Builds release con los mismos tokens de la guía, datos locales y sin sesión. Windows x64, Ryzen 7 7435HS, 24 GiB, Chromium headless 159.0.8154.6, viewport 390 × 520 CSS px y DPR 1. Servidor local con gzip para ambos clientes. Cinco contextos nuevos por cliente, orden alterno y recarga caliente dentro de cada contexto. El tiempo incluye primer contenido de la guía, fuentes listas y dos frames. Flutter usa su evento de primer frame. El p95 se toma durante el mismo gesto de rueda y se muestra la mediana de las cinco pasadas.

| Mediana | Flutter | TypeScript |
|---|---:|---:|
| Apertura en frío | 1.028 ms | 148 ms |
| Apertura con caché | 513 ms | 80 ms |
| Transferencia hasta contenido en frío, según Resource Timing | 3.241.607 B | 197.309 B |
| Intervalo p95 entre frames durante scroll | 16,8 ms | 16,8 ms |

La guía TS transfirió un 93,9 % menos en frío. Para detectar regresiones en este mismo ensayo se proponen 225 kB de transferencia, 115 kB gzip de JS de entrada y 20 ms de intervalo p95. La biblioteca real, el coste de red del backend y el rendimiento en Android WebView requieren mediciones por separado en sus fases.

La medición se puede repetir desde la raíz del proyecto con los SDK instalados.

```sh
npm ci
npm run build
npx playwright install chromium
flutter build web --no-pub --release --pwa-strategy=none --no-web-resources-cdn --target tests/performance/flutter_guide.dart --output scratch/phase1/flutter-build
node tests/performance/guide.ts
```

**Aprobación de F2.** El propietario autorizó la fase con pruebas contra fixtures, navegación móvil en Chromium/WebKit y validación física de Android en la fase final.

## Entrega de la fase 2

La entrada de esta fase abre `/cuenta`. El visitante puede editar sus ajustes en `/ajustes`, consultar los créditos en `/informacion` y entrar en `/design`. La guía mantiene su propia apariencia y se conserva como destino permanente para futuras revisiones visuales. Los enlaces privados a Perfil, Mis juegos y Actividad ofrecen acceso a la cuenta. El contenido de estas pestañas entra en sus fases de producto.

| Archivos | Comportamiento |
|---|---|
| `src/features/account/`, `src/app/routes.tsx`, `src/main.tsx`, `index.html`, `src/features/design/Guide.tsx` | Registro con nombre, confirmación por correo o sesión inmediata, login, recuperación PKCE, contraseña nueva, cambio de correo y cierre de la sesión del dispositivo. El router consume los enlaces y limpia la URL. Cada cuenta tiene su propia caché de consultas, formularios y suscripción de presencia en `online-users`. |
| `src/data/` | DTO acotado a las columnas utilizadas de `user_settings` y validación con Zod. Las trece preferencias conservan sus nombres y tipos. IndexedDB guarda los cambios pendientes por proyecto y usuario. La sincronización respeta las ediciones en vuelo, preserva las columnas ajenas y se reintenta al recuperar la red, volver a primer plano o pulsar Reintentar. |
| `src/platform/transport.ts` | Fetch web para Auth, PostgREST y Storage. El adaptador Android dirige los POST JSON a las Edge Functions del proyecto mediante CapacitorHttp. Pruebas de contrato con respuestas simuladas para errores, cabeceras, cuerpos y bytes de Storage. Realtime usa el WebSocket del SDK. |
| `.env.local.example`, `vite.config.ts`, `package*.json`, `playwright.config.ts`, `tests/` | Configuración pública explícita, build de pruebas independiente y fixtures de Auth, PostgREST y Realtime. Playwright bloquea las peticiones y sockets externos que carecen de fixture. El CI ejecuta los mismos scripts npm. |

**Compatibilidad con Flutter web.** En el mismo origen, el SDK reutiliza la sesión guardada en `sb-<proyecto>-auth-token`. La importación identifica al propietario previo y lee las claves `flutter.*`, incluido el JSON de cambios pendientes. Los cambios se vinculan a su propietario original. Los verificadores de recuperación de Flutter se convierten al formato del SDK web. La recuperación de sesión tras actualizar el APK se comprobará en la fase final.

| Verificación local de F2 | Resultado |
|---|---|
| `npm run typecheck`, `npm run lint`, `npm run build` | Correctos. El JS de entrada pesa 105,90 kB gzip. Rollup descartó dos anotaciones de comentarios de Zod durante el build. |
| `npm test` | 22 pruebas aprobadas. Cubren rutas, validación de preferencias, compatibilidad Flutter y transporte simulado. |
| `npm run test:e2e` | 30 pruebas aprobadas, 15 en Chromium y 15 en WebKit con perfil iPhone 13. Dos cuentas y dos pestañas, refresco de token, confirmación y recuperación, preferencias tras recarga sin red, reconexión y cambio de cuenta con una lectura en vuelo. |
| Accesibilidad y build sin claves | Axe verificó las siete secciones de Diseño en dos temas y las pantallas de cuenta, preferencias y contraseña a 320 px en ambos motores. Cero infracciones en las reglas WCAG ejecutadas. Una prueba adicional abrió el build local sin claves, entró en los ajustes de invitado y en la guía, y registró cero solicitudes externas. |

**Prueba manual del login.** Copiar [la plantilla](.env.local.example) a `.env.local` en la raíz y completar los valores con los del mismo proyecto. El archivo local está excluido de Git. La configuración de Flutter en `.env.json` pertenece al cliente anterior.

```dotenv
VITE_SUPABASE_URL=https://<referencia-del-proyecto>.supabase.co
VITE_SUPABASE_ANON_KEY=<clave-publica-publishable-o-JWT-anon>
VITE_APP_REDIRECT_URL=http://localhost:5173/auth/confirmar
```

Iniciar o reiniciar Vite con `npm run dev -- --port 5173 --strictPort` y abrir `http://localhost:5173/cuenta/entrar`. Para probar confirmación de cuenta y recuperación, añadir la URL exacta de retorno a **Authentication → URL Configuration → Redirect URLs** en el proyecto de prueba y abrir el correo en el mismo navegador. [Retornos de Supabase](https://supabase.com/docs/guides/auth/redirect-urls) · [Flujo PKCE](https://supabase.com/docs/guides/auth/sessions/pkce-flow)

**Alcance de la evidencia.** La verificación utiliza fixtures. La entrega de correo, las políticas RLS desplegadas y la conectividad del WebView requieren un entorno real. El SDK Android configurado en el equipo carece de plataformas y herramientas de compilación. El ensayo físico del APK, el almacenamiento nativo y la actualización de la instalación Flutter quedan para la fase final. La acción de depuración de vaciado de biblioteca pertenece al módulo de reseñas de F4.

**Aprobación de F3.** El propietario autorizó continuar con las lecturas del catálogo y la navegación pública.

## Entrega de la fase 3

La entrada de Corpus abre `/inicio`. Las fichas de juego y de bundle conservan su pestaña de origen y admiten recarga directa. La cabecera da acceso a Cuenta, Ajustes y a la guía permanente `/design`.

| Archivos | Comportamiento |
|---|---|
| `src/features/catalog/Home.tsx`, `Bundle.tsx`, `homeRepository.ts` | Escaparate de invitado con 21 imágenes oficiales, carrusel de juegos en curso, bundles próximos a vencer, próximos lanzamientos y actividad de Stash. Inicio respeta el orden, la visibilidad y las dos cuentas atrás de Ajustes. Los bundles históricos conservan niveles, fecha, tienda y juegos pendientes de identificación. |
| `src/features/catalog/Explore.tsx`, `GameGrid.tsx`, `queries.ts`, `filterOptions.ts` | Búsqueda con alias, seis filtros multiselección, ordenación, agrupaciones y selector reutilizable. El historial conserva búsqueda y scroll. Páginas de 35 juegos con carga incremental, filas virtualizadas y portadas diferidas. |
| `src/features/catalog/Detail.tsx`, `DetailInfo.tsx`, `model.ts`, `detailRepository.ts` | Información, galería ampliable, vídeos, enlaces localizados, relacionados, notas y tiempos. Una cuenta puede consultar sus reseñas, la comunidad Stash y los amigos que tienen el juego. La ficha admite datos parciales y formatos guardados por Flutter. Los AppID de Steam sin identificador IGDB usan una ruta negativa. Si el título solo figura en un bundle, la URL conserva el bundle necesario para reconstruir la ficha al recargar. |
| `src/app/`, `src/features/account/AccountLayout.tsx`, `src/data/`, `src/platform/catalogResponse.ts`, `src/workers/catalogJson.worker.ts` | El catálogo comparte sesión y preferencias. Las consultas duplicadas reutilizan la petición en curso, las antiguas admiten cancelación y las respuestas 429 de IGDB tienen dos reintentos. Un worker analiza las respuestas JSON de IGDB a partir de 10 kB. El cliente solo solicita completar registros de catálogo cuando hay sesión. |
| `tests/fixtures/catalog.ts`, `tests/unit/catalog.test.ts`, `tests/e2e/catalog.spec.ts` | Contratos locales de PostgREST y Edge Functions, sesión simulada y portadas interceptadas. El arnés bloquea el tráfico externo sin fixture. |

| Verificación local de F3 | Resultado |
|---|---|
| `npm run typecheck`, `npm run lint`, `npm run build` | Correctos. El JS de entrada pesa 106,31 kB gzip. Las pantallas del catálogo se cargan por ruta. Rollup muestra dos avisos de anotaciones en la dependencia Zod. |
| `npm test` | 28 pruebas unitarias aprobadas. Cubren, entre otros contratos, alias romanos, filtros, agrupaciones, fechas, identificadores con signo y los formatos de metadatos de Flutter. |
| `npm run test:e2e` | 44 pruebas aprobadas, 22 en Chromium y 22 en WebKit con perfil iPhone 13. El catálogo añade siete escenarios por motor. Incluyen una lista de 143 resultados, restauración del scroll, 429 y reintento, caché al volver, respuesta tardía, enlaces directos de juegos y bundles, backfill autenticado y pérdida de un proveedor. |
| Accesibilidad | Axe comprobó Inicio, Explorar, la ficha y el bundle a 320 px en ambos motores. Cero infracciones en las reglas WCAG 2 A/AA y 2.1 AA ejecutadas. También pasaron las pruebas anteriores de cuenta y de las siete secciones de Diseño. |

**Validación posterior a F3.** El propietario comprobó el login real en su navegador. La instalación PWA en iOS y la ejecución del APK en un teléfono Android corresponden a la fase final.

**Aprobación de F4.** El propietario confirmó el inicio de sesión desde su navegador con `.env.local` y autorizó las comprobaciones con cuentas de prueba.

## Entrega de la fase 4

La ficha permite registrar o editar partidas y retirar un juego. Las rutas `/mis-juegos` y `/perfil` abren la biblioteca y el perfil de la cuenta activa. Los enlaces a perfiles por UUID, reseñas y logros conservan la pestaña de origen. La guía de diseño sigue en `/design`.

| Archivos | Comportamiento |
|---|---|
| `src/features/library/ReviewEditor.tsx`, `reviewModel.ts`, `reviewRepository.ts` | Siete estados, alias, notas y subnotas, horas, progreso, fechas, tipo de partida, rejugadas, compañeros y fotos. Una edición conserva la fecha salvo cambio de estado o fecha manual. La reseña tiene un UUID estable durante los reintentos. Se comprueba la versión al editar y se avisa de nuevos logros. Los triggers existentes gestionan la biblioteca, la actividad y la XP. |
| `Library.tsx`, `Shelf.tsx`, `platforms.ts`, `Groups.tsx`, `collections.ts` | Filtro rápido, cuadrícula virtualizada, seis filtros de catálogo y ordenación. Estantería por edición con 38 plataformas, lomos, carátulas y altas en lote. Colecciones, rankings, portada, notas y orden. Los esquemas anteriores a `is_ranked` conservan la descripción con el marcador histórico. |
| `Profile.tsx`, `ProfileEdit.tsx`, `HallOfFame.tsx`, `Stats.tsx`, `profileModel.ts`, `Achievements.tsx`, `sagas.ts`, `sagaProgress.ts` | Perfiles propios y públicos, identidad, biografía, presencia, actividad Steam, amigos, juegos, reseñas, diario anual, histograma y radar. Cinco puestos de honor, XP, rareza, hitos y juegos asociados. La biblioteca y las reseñas se deduplican por IGDB para calcular las sagas. |
| `media.ts`, `imageEncoding.ts`, `src/workers/{image,sagas}.worker.ts` | Recorte 1:1 y 3:1 mediante controles de posición y ampliación. Se eligieron controles HTML y canvas para compartir la geometría con el worker. Recodificación de imagen con alternativa DOM si falla el decodificador del worker. Hasta tres subidas simultáneas, orden de selección, compensación de fallos y limpieza de objetos propios tras guardar. El cálculo de sagas pasa a un worker desde 150 juegos terminados. |
| `src/app/routes.tsx`, `src/features/{account,catalog}/`, `src/data/database.ts`, `src/features/library/{data,cache,tables}.ts`, `DebugClear.tsx`, `library.module.css` | Consultas por cuenta en páginas de 500, claves compartidas e invalidación entre pestañas. Se reutilizan las amistades del catálogo. La acción de vaciar la biblioteca requiere confirmación y solo se incluye en desarrollo. |

### Verificación de F4 · 13 de diciembre de 2026

| Comprobación local | Resultado |
|---|---|
| `npm run typecheck`, `npm run lint`, `npm test` | TypeScript y ESLint correctos. 35 pruebas unitarias aprobadas, incluidas las de `tests/unit/library.test.ts`. |
| `npm run build` | Compilación de producción correcta. Entrada de 106,73 kB gzip. Módulos diferidos de biblioteca, perfil, logros y editor de 6,89, 5,74, 5,84 y 3,98 kB gzip, respectivamente. Rollup omitió dos anotaciones de Zod. Se comprobó que la acción de vaciado y el host de fixtures quedan fuera de producción. |
| Supabase real | Inicio de sesión y consultas de solo lectura con una cuenta de prueba. Se verificaron las proyecciones de 32 juegos, 30 reseñas, 10 logros de 129 definiciones, 5 puestos de honor y el perfil. Las consultas de grupos y estantería devolvieron listas vacías. La sesión de prueba se cerró al terminar. |
| `tests/fixtures/library.ts` y `tests/e2e/library.spec.ts` | Dos contextos con cuentas distintas comparten el estado simulado. La segunda cuenta lee la reseña, las fotos y los compañeros. Pruebas de reintento, conflicto, cambios de estado y fechas, borrado, lote de cuatro imágenes, recorte del banner, sustitución de avatar y de puesto, listas antiguas y actuales, notas, orden, diario y progreso de saga. |
| Desarrollo con fixtures | Vaciado de 114 reseñas y 115 juegos en lotes de hasta 50. La otra cuenta conservó su reseña y su juego. |
| `npm run test:e2e` | 64 de 64 pruebas aprobadas en la ejecución final. 32 en Chromium y 32 en WebKit con perfil iPhone 13. Diez escenarios nuevos por motor. Axe comprobó el perfil, la estantería y el formulario de reseña a 320 px con las reglas WCAG 2 A/AA y 2.1 AA seleccionadas. |
| Biblioteca en caché | 1.201 juegos simulados en páginas de 500, 500 y 201. Desde Estantería hasta ver el recuento en Mi biblioteca, incluido el clic automatizado, se midieron 116 ms en Chromium y 179 ms en WebKit móvil. Una muestra local por motor en la ejecución final, sin repetir las consultas de la biblioteca. |

**Alcance de las pruebas.** Las escrituras, las eliminaciones, Storage y los efectos sobre el feed se ejercitaron con fixtures. Queda por comprobar su integración con las políticas RLS y los triggers reales en una base aislada. El cliente compara la reseña guardada con la versión abierta y envía el filtro de fecha disponible. Con el esquema actual dos peticiones simultáneas pueden coincidir entre la lectura y la escritura. La PWA instalada en iOS y el APK en un teléfono Android se validarán en la fase final.

**Aprobación de F5.** El propietario autorizó la migración de actividad, amigos y avisos internos tras la entrega de F4 en `f83ea29`.

## Entrega de la fase 5

La pestaña **Actividad** permite recorrer las publicaciones y las historias, gestionar amistades y abrir la bandeja. Los enlaces a `amigos`, `notificaciones`, `resena/:reviewId` y `post/:postId` funcionan bajo las cinco pestañas. En **Ajustes → Notificaciones** se pueden cambiar las siete preferencias y probar un aviso dentro de la aplicación. La guía de diseño sigue en `/design`.

| Archivos | Comportamiento |
|---|---|
| `src/features/social/Friends.tsx`, `sync.ts`, `src/features/account/`, `src/app/` | Búsqueda por nombre de usuario, perfiles parciales, presencia, solicitudes recibidas y enviadas, aceptación, rechazo, cancelación y eliminación confirmada. Contadores en Actividad y Perfil. Un canal social por sesión para actividad, reseñas, amistades y notificaciones. Se libera al salir y se actualizan las consultas al reconectar o volver al primer plano. |
| `src/features/social/Feed.tsx`, `PostCard.tsx`, `Stories.tsx`, `activity.ts`, `model.ts` | Páginas de 30 filas ordenadas por fecha e identificador. Se agrupan los juegos del mismo post incluso al cruzar páginas. Los cambios recientes del mismo juego conservan accesos a los hilos anteriores. Historias de los últimos siete días, hasta 15 por amigo, avance, pausa y vistas idempotentes de todos los elementos agrupados. |
| `Thread.tsx`, `Composer.tsx`, `interactions.ts`, `src/features/library/` | Cada publicación usa su propio `post_id` para likes, comentarios, respuestas, citas de juego y fotos. Menciones heredadas, compañeros de partida y borrado con comprobación del autor. Si falla el guardado se intenta retirar la foto recién subida. La consulta de una reseña no crea publicaciones. Se llama a `ensure_review_post` únicamente al interactuar si aún falta el hilo. |
| `Notices.tsx`, `WindowList.tsx`, `social.module.css`, `tables.ts`, `src/data/database.ts`, `src/features/catalog/routes.ts` | Lectura al abrir un aviso, lectura individual sin abrir y acción global explícita. Los enlaces históricos priorizan el post del aviso y enfocan el comentario indicado. Listas virtualizadas a partir de 45 entradas. Ajustes por cuenta para actividad de amigos, wishlist, bundles, comentarios y respuestas. |

### Verificación de F5 · 14 de diciembre de 2026

| Prueba | Resultado |
|---|---|
| `npm run typecheck`, `npm run lint` y `npm test` | TypeScript y ESLint correctos. 42 pruebas unitarias aprobadas, incluidas siete en `tests/unit/social.test.ts`. |
| `npm run test:e2e` | 86 de 86 pruebas aprobadas en 2,9 minutos. 43 en Chromium y 43 en WebKit con perfil iPhone 13. Once escenarios nuevos por motor en `tests/e2e/social.spec.ts`. Las pruebas de navegador utilizan HTTP, Storage y WebSocket simulados en `tests/fixtures/`. |
| Pruebas sociales | Dos cuentas intercambiaron solicitudes. Se probaron reanudación sin dobles suscripciones, vistas de historias, reintento de fotos, aislamiento de hilos, avisos en directo, paginación con fechas iguales, rutas entre pestañas, un perfil incompleto y foco en el comentario 516. Axe comprobó Actividad a 320 px y las preferencias de avisos con las reglas WCAG 2 A/AA y 2.1 AA seleccionadas. |
| `npm run build` | Compilación de producción correcta. Entrada de 105,94 kB gzip. Los módulos diferidos de actividad, hilos, amigos y avisos ocupan 3,69, 4,74, 2,32 y 2,33 kB gzip respectivamente. Rollup omitió dos anotaciones de Zod. |
| `tests/sql/social_rls.sql` | Transacción con dos usuarios y visitante. Se comprobaron los permisos de solicitudes, avisos y preferencias, la visibilidad de la actividad antes y después de aceptar, los contadores, la lectura individual y global, los avisos de like y respuesta, las vistas, la suplantación y el borrado ajeno. Prueba aprobada con reversión de la transacción. |

**Incidencia SQL reproducida.** La suite original `supabase/tests/feed_posts_test.sql` pasó 16 de 20 ejecuciones en la serie de diagnóstico. El caso 7 inserta un like de cliente antiguo con solo `review_id`. Si los eventos de dos estados comparten `created_at`, `current_post_for_review` desempata por UUID y puede elegir el post anterior. En cuatro ejecuciones se repitió la clave de `review_likes`. Al separar los estados dos segundos en una copia en memoria pasaron 20 de 20. La aplicación comprueba el estado antes de abrir el hilo desde la reseña. Si no coincide, ofrece acceder a las publicaciones por separado. El problema del cliente antiguo sigue pendiente en el backend. Se conservaron intactos el esquema y la suite originales.

**Entorno y límites.** Se utilizó PostgreSQL en memoria con PGlite 0.3.16, roles y funciones mínimas de Auth y Storage. Para cargar las migraciones locales se excluyeron los trabajos de cron, dos ajustes de webhooks ausentes y la migración `20260804000014`, que carece de `BEGIN` y está sustituida por la siguiente. La instalación de PostgreSQL del equipo carecía de `postgres.bki`. La comprobación de lectura en Supabase desplegado no pudo completarse por una restricción de acceso al terminal. El cliente se probó con datos simulados sin cambiar cuentas reales. Los likes y comentarios no figuran en la publicación Realtime del repositorio. El hilo abierto se actualiza al recibir avisos y cada 20 segundos en primer plano. La entrega de notificaciones del sistema corresponde a F7. La prueba de la PWA instalada y la del teléfono Android siguen reservadas para la fase final.

**Aprobación de F6.** El propietario autorizó las importaciones tras la entrega de F5 en `3b024a9`, facilitó dos archivos de Stash para validar los formatos y permitió modificar las cuentas de prueba.

## Entrega de la fase 6

**Alcance.** Desde Ajustes → Importar juegos se accede a `/ajustes/integraciones` con sesión iniciada. Se mantiene la pestaña Diseño. La rama sigue siendo `migration/web-ts-capacitor`. Las migraciones, funciones de Supabase y fuentes de Flutter se conservan intactas.

| Archivos | Resultado |
|---|---|
| `src/features/imports/{parser,parse.worker,read}.ts` | El worker lee CSV, JSON de Stash y cuerpos HAR en texto o base64. Aplica el límite de 25 MiB, detecta UTF-8 y Windows-1252 y conserva la última revisión de cada juego de Stash. El archivo, las cabeceras y los datos de sesión del HAR permanecen en el dispositivo. |
| `match.ts`, `Preview.tsx`, `Imports.tsx`, `useImport.ts`, `imports.module.css`, `src/app/routes.tsx` y `Settings.tsx` | Consultas por grupos de 200 identificadores y hasta cuatro búsquedas simultáneas por título único. Corrección manual, filtros por título, estado y coincidencia, selección por juego, edición en memoria y lista virtualizada. |
| `steam.ts`, `library/tables.ts`, `src/data/backend.ts` y `src/platform/transport.ts` | Vinculación por URL o ID, filtro en minutos, perfil privado, seguimiento Realtime de la cuenta y acumulación de respuestas hasta `done`. Las respuestas JSON grandes se decodifican en un worker. El transporte Android reserva 130 segundos para la función de Steam, cuyo presupuesto interno es de 120 segundos. |
| `save.ts`, `library/{ReviewEditor.tsx,reviewModel.ts,reviewRepository.ts}` y `catalog/api.ts` | Lotes de 25, UUID estable por reseña y relectura antes de reintentar. Se conservan las partidas existentes y las horas manuales. Steam actualiza sus propios campos. Los IDs negativos se aceptan al importar si corresponden al AppID de Steam. El cliente intenta retirar solo la actividad asociada a sus propias inserciones y comprueba el resultado. |
| `tests/unit/imports.test.ts`, `tests/e2e/imports.spec.ts`, `tests/fixtures/library.ts` y `tests/sql/imports.sql` | Casos reproducibles con datos sintéticos. Se cubren formatos, errores, selección, interrupción después de insertar reseñas, reintento, cancelación, Realtime, juegos exclusivos de Steam y permisos. |

### Comprobaciones de F6

**Comparación con Flutter.** Se ejecutaron las pruebas originales de `test/services/import_service_test.dart` y una prueba diferencial local con los dos archivos facilitados. Pasaron 14 pruebas en total. Coincidieron por orden las huellas SHA-256 de las columnas de título, identificador, año, estado, nota, comentario, plataforma, horas, tipo de finalización y fecha. Para la comparación, notas y horas se expresaron con dos decimales. Los archivos personales se excluyeron del repositorio y de las llamadas reales.

| Muestra | Juegos únicos en Dart y TypeScript | Chromium | WebKit móvil |
|---|---:|---|---|
| JSON de Stash | 254 | 254 reseñas, cancelar en 8 ms, p95 de 18 ms | 254 reseñas, cancelar en 35 ms, p95 de 42 ms |
| HAR de Stash | 223 | 223 reseñas, cancelar en 10 ms, p95 de 18 ms | 223 reseñas, cancelar en 26 ms, p95 de 40 ms |

Cada muestra se abrió con Playwright, IGDB y Supabase simulados y tráfico externo bloqueado. Se midió desde la pulsación de cancelar con la consulta IGDB retenida hasta el siguiente fotograma con el aviso. El percentil 95 corresponde a los intervalos entre 60 fotogramas de desplazamiento programado por la lista. Hubo un máximo de 15 filas montadas y ninguna página desbordó el ancho de la pantalla. Las cuatro ejecuciones terminaron sin actividad residual. Estas cifras corresponden al equipo de desarrollo.

**Supabase desplegado.** En Chromium se usó una cuenta de prueba autorizada y un CSV sintético con un juego existente en el catálogo, ausente de la cuenta. La primera importación y la repetición devolvieron una reseña en estado `to_play`, un juego en biblioteca y cero filas de actividad. Después se retiraron las filas de prueba y se verificó que los totales de reseñas, juegos, actividad y logros coincidieran con los iniciales. Se cerró esa sesión.

**PostgreSQL local.** Pasó la transacción de `tests/sql/imports.sql` en PGlite con la preparación descrita en F5. Se comprobaron los permisos de trabajos de Steam, el guardado de un ID negativo, el estado, la nota, los minutos y la fecha, así como la conservación de actividad manual. El esquema local publica `steam_import_jobs` en Realtime y carece de una política de borrado de `activity_feed` para el cliente. La vista previa avisa de la posible visibilidad y el resumen señala si no se pudo confirmar la retirada.

**Límites.** Al cancelar un guardado, el lote iniciado puede terminar. El reintento mantiene el progreso mientras siga abierta la pantalla. El servicio de Steam puede continuar en el servidor con el filtro original y omitir en la reanudación un lote cuya respuesta se perdió. En ese caso hay que repetir la descarga completa. Se validó Steam con respuestas simuladas. El teléfono Android y la PWA instalada en iPhone quedan pendientes de la validación física final.

| Verificación final | Resultado |
|---|---|
| `npm run typecheck` y `npm run lint` | Ambas terminaron sin errores. |
| `npm test` | 51 pruebas aprobadas en seis archivos. |
| `npm run test:e2e` | 94 pruebas aprobadas, 47 por motor. Tras añadir el aviso previo sobre actividad se repitieron los ocho casos de importación en Chromium y WebKit móvil. Pasaron los ocho, incluida la comprobación de accesibilidad de la vista previa con Axe. |
| `npm run build` | Compilación correcta. Entrada de 106,08 kB gzip, módulo diferido de importaciones de 7,98 kB gzip y worker de lectura de 5,95 kB sin comprimir. Rollup omitió dos anotaciones de Zod. |

**Aprobación de F7.** El propietario autorizó la fase tras la entrega de las importaciones en `90f0938`. Las pruebas con teléfonos siguen reservadas para el cierre de la migración.

## Entrega de la fase 7

| Superficie | Implementación y funcionamiento |
|---|---|
| PWA de iOS y escritorio | `public/manifest.webmanifest`, `index.html`, `vite.config.ts` y `src/platform/{Install.tsx,pwa.ts,firebase-messaging-sw.ts}`. Instalación desde Ajustes, instrucciones para Safari, detección del modo instalado y aviso de actualización. La activación manual espera a salir del importador y los editores. Se mantiene la pestaña Diseño. |
| Caché y desconexión | Un único registro en `/` sirve el HTML de las rutas de Corpus y recibe avisos. Se guardan los módulos públicos visitados, con un máximo de 80 recursos durante 14 días. Se excluyen llamadas a servicios, datos de sesión, imágenes remotas y mutaciones. Se indica si falta la conexión. Una pantalla aún sin descargar o que necesite datos remotos puede requerir reconectar. |
| Avisos del sistema | `src/platform/{push.ts,webPush.ts,android.ts,targets.ts,PushSettings.tsx}`. Permiso desde Ajustes → Notificaciones, bandeja disponible sin permiso, actualización del token por propietario y dispositivo, migración del registro FCM anterior, limpieza al salir y navegación al destino validado. La prueba usa `send-test-notification`, recurre a `send-push-notification` ante un 404 y distingue un aviso solo local de un envío remoto. |
| Android | `android/`, `capacitor.config.ts`, `scripts/android.mjs` y los workflows de Android. Capacitor 8 conserva el paquete `com.rafaelcasado.corpus.corpus`, los iconos, la configuración de firma y el canal `corpus_default`. Se mantiene la versión visible 1.3.2 y sube el código de 12 a 13. Se usan Java 21 y SDK 36, con mínimo 24. Los scripts de sincronización, depuración y release generan los recursos antes de llamar a Capacitor. El paquete de producción Android se sirve localmente sin service worker. |
| Sesión y navegación | `CorpusSessionPlugin.java`, `src/platform/session.ts`, `src/data/` y `src/features/account/`. Protección de sesión y verificador PKCE mediante AES-GCM con Android Keystore. Se copia desde Flutter antes de retirar el original. Preferencias ordinarias por proyecto y cuenta, con cambios pendientes reservados a su dueño. Enlaces HTTPS y `corpus://app`, inicio en frío, reanudación, botón Atrás y cierre de diálogos. Solo HTTPS permite el retorno de Auth. |

**Decisiones de plataforma.** Para los flujos existentes se conservan el navegador externo y los selectores de Android integrados en Capacitor. Se reciben archivos directamente como `File`. En el importador nativo se valida CSV, JSON o HAR tras la elección para que los proveedores sin tipo MIME para HAR permitan seleccionarlo. La recreación de la actividad durante una selección requiere prueba física. Los permisos y el ciclo de vida se probaron con navegadores o dobles de los plugins.

**Configuración local.** Para probar instalación y avisos web se usan `npm run build` y `npm run preview` sobre localhost o un origen HTTPS admitido. Las variables públicas se enumeran en `.env.local.example`. Si no se indican las de Firebase, el build admite las claves públicas de `.env.json` cuando coincide el proyecto de Supabase. Se comprobó la presencia de la configuración de mensajería en la salida de producción, su aislamiento de los fixtures y la ausencia del secreto local de IGDB en los paquetes JS. Los tests no enviaron notificaciones reales.

| Verificación | Resultado |
|---|---|
| `npm run typecheck`, `npm run lint` y `npm test` | Sin errores y 59 pruebas aprobadas en ocho archivos. Incluyen migración de preferencias, protección del propietario, rotación, cambio de cuenta, destinos, recepción en primer plano, navegación y prueba de avisos. |
| `npm run test:e2e` | 104 pruebas aprobadas en 3,1 minutos. Pasaron 53 en Chromium y 51 en WebKit móvil. Se omitieron en WebKit las dos inyecciones de push y FCM específicas de Chromium. Una ejecución anterior perdió la conexión con el servidor local al abrir la estantería. La repetición completa terminó sin fallos. |
| `tests/sql/push.sql` | Transacción aprobada en PostgreSQL local con PGlite y la preparación descrita en F5. Dos usuarios, alta idempotente, rotación, aislamiento frente a lectura, borrado y reasignación ajenos y conservación del móvil al retirar la web. |
| `npm run build` | Entrada de 112,32 kB gzip y worker de 8,87 kB gzip. Rollup omitió dos anotaciones de Zod. Precaché de 398,69 KiB en siete archivos, compuestos por HTML, manifiesto, icono de 192 px, favicon, CSS y dos módulos JS. |
| Chromium sobre producción local | Cero errores de instalación y del manifiesto en el protocolo de DevTools. Los cuatro iconos tienen las dimensiones declaradas. Primera visita a `/ajustes` con 15 recursos distintos, sin galerías, pantallas de arranque pesadas, audio ni vídeo. |
| `npm run android:sync -- --fixture` y `npm run android:sync` | Ambas sincronizaciones correctas con App, Preferences, Push Notifications y Local Notifications. Se revisó la sintaxis de los dos workflows modificados. Los trabajos remotos de GitHub Actions quedan pendientes. |
| Gradle 8.14.3 | `:app:verifyCorpusRelease` validó paquete, versión, coincidencia con Firebase, alias y vigencia del certificado local. Generó `android/app/build/outputs/links/assetlinks.json` fuera de Git. El análisis sintáctico local también leyó las dos clases Java y diez XML. Gradle avisó de repositorios `flatDir` y APIs obsoletas de la cadena Android. `:app:assembleDebug` se detuvo con `SDK location not found`. La ruta de SDK local no existe. No se generaron APK ni AAB. |

**Validación pendiente en F8.** Probar instalación limpia y actualización sobre Flutter firmado, comparar el certificado de distribución y verificar App Links en el dominio antes de publicar la asociación. En iPhone instalado y Android real quedan la entrega FCM en primer y segundo plano y con la app cerrada, el clic único, la sesión tras actualizar, permisos, selector de documentos y fotos, teclado, rotación y botón Atrás. El control de instalación de Chromium y la emulación WebKit no cubren la instalación física.

**Aprobación de F8.** Tras la entrega de F7 en `c607884`, el propietario indicó continuar y confirmó que el SDK de Android y los teléfonos siguen sin estar disponibles.

## Entrega de la fase 8

Corpus 1.3.2, código de versión Android 13. La referencia de Flutter sigue en `dc37f8b`. Para esta fase se usaron datos locales, servicios simulados y PostgreSQL en memoria. Las comprobaciones con cuentas y archivos de usuario de fases anteriores se documentan en sus respectivos apartados.

### Cambios y verificación local

| Área | Trabajo y evidencia |
|---|---|
| Navegación y compatibilidad | `src/platform/targets.ts` y `src/features/catalog/` resuelven los avisos de bundles con ID de texto o solo título. Una coincidencia activa abre la ficha, varias permiten elegir y una oferta caducada muestra un aviso. `src/ui/Primitives.tsx` conserva el nombre accesible de cada sección en Firefox. La pestaña Diseño permanece en `/design`. El favicon se sirve desde `src/` de forma independiente al shell Flutter. |
| Biblioteca | `GameGrid.tsx` reutiliza las tarjetas que permanecen visibles. `Library.tsx` conserva el índice, los filtros y los estados mientras siga en caché la misma lista inmutable. El cambio de lista vuelve a calcularlos. |
| Calidad | `npm run typecheck` y `npm run lint` pasaron. `npm run test:coverage` pasó 61 pruebas en nueve archivos y generó LCOV. El 44 % de líneas (781 de 1.775) corresponde a los módulos cargados por Vitest. No mide la cobertura de todo el cliente ni la de Playwright. |
| Contratos SQL | `tests/sql/run.mjs` y `setup.sql` reproducen el entorno de F5. `npm run test:sql` procesó 68 migraciones y pasaron los cuatro grupos de permisos sociales, importaciones, dispositivos y publicaciones. Se excluyen cuatro archivos de cron, operaciones de cron y red no disponibles, dos ajustes de webhooks ausentes y el trigger sustituido de `20260804000014`. Para CI se separan dos transiciones por dos segundos solo en memoria. La ejecución adicional con `-- --original` pasó una vez. El empate de fecha y UUID documentado en F5 sigue siendo posible en la suite original. |
| Build de producción | `npm run build` y `npm run verify:build` pasaron. La entrada pesa 112.367 B gzip y el worker 8,96 kB gzip. El precaché contiene siete recursos y ocupa 398,86 KiB. Se verificaron los iconos, el manifiesto, el worker y la lista de salidas. Se escribieron 88 sumas en `artifacts/web-SHA256SUMS.txt`, fuera de `dist/`. Esbuild procesó 20 archivos de funciones y código compartido. Quedan fuera el chequeo de tipos Deno y la ejecución de funciones remotas. |
| Clon local sin credenciales | Clon independiente de F7 con el parche de F8 y `npm ci` desde el lockfile. Se contrastaron los árboles Git antes de redactar este informe. `npm run android:sync -- --fixture` copió los recursos y sincronizó los cuatro plugins. `npm run build:hosting` sin variables rechazó la compilación. Dos ejecuciones de `node scripts/hosting-fixture.mjs` y `npm run verify:build` produjeron las mismas 89 sumas, incluida la asociación Android de prueba. El SHA-256 del listado fue `1b3f9ac1af7fd11ac93cf7f1e412769cdabaa7dfc8a9a2f49143855eb2edbdff`. |
| Hosting | `vercel.json`, `vite.config.ts`, `scripts/hosting.mjs`, `vercel_build.sh` y `README.md` especifican la compilación, las variables públicas nuevas y heredadas y la huella opcional `ANDROID_APP_LINKS_SHA256`. Las pruebas con `@vercel/routing-utils` contrastan las rutas de navegación con el worker. API, funciones y recursos ausentes quedan fuera del fallback. Solo los recursos con hash reciben caché inmutable. |
| Integración continua | `.github/workflows/ci.yml` integra el trabajo de `web-ts.yml` y conserva Gitleaks. Ejecuta las comprobaciones del cliente, SQL, LCOV, build web y APK de depuración. `web-e2e.yml` cubre tres motores en cambios y semanalmente. `release-android.yml` comprueba etiqueta, paquete, versión, firmas de APK/AAB y sumas SHA-256, con notas de CHANGELOG. Se revisó la sintaxis local de los tres workflows. La ejecución en GitHub Actions queda pendiente. |

En el clon limpio se repitieron también TypeScript, lint, cobertura y SQL con los mismos resultados. Se recalcularon y contrastaron todas las sumas de ambas salidas. Se comprobó con Bash la sintaxis de los 23 pasos de shell de los workflows y de `vercel_build.sh`, sin ejecutar tareas remotas.

### Matriz de paridad web

`npm run test:e2e` terminó en 5,3 minutos con 161 casos aprobados, cuatro omisiones previstas y cero fallos. Las columnas cuentan pruebas aprobadas en cada proyecto de `playwright.config.ts`. WebKit usa el perfil iPhone 13 en Windows. Las pruebas de cuenta, catálogo y actividad interceptan HTTP y WebSocket. El navegador y el service worker se ejecutan localmente.

| Suite de `tests/e2e/` | Comportamientos verificados | Chromium | WebKit móvil | Firefox |
|---|---|---:|---:|---:|
| `guide` y `navigation` | Diseño, tema, teclado, zoom, selección, áreas seguras, historial, pestañas, recuperación tras error de red | 7 | 7 | 7 |
| `account` | Visitante, registro, PKCE, sesión heredada, cambios de usuario, dos pestañas y conciliación sin conexión | 8 | 8 | 8 |
| `catalog` | Inicio, filtros, selector, ficha, Stash, avisos por título, caducidad y enlaces históricos | 8 | 8 | 8 |
| `library` | Biblioteca, partidas, fotos, colecciones actuales e históricas, estantería, perfil, diario, Salón de la Fama y logros | 10 | 10 | 10 |
| `social` | Amigos, actividad, historias, co-op, avisos, comentarios históricos, aislamiento de hilos y paginación | 11 | 11 | 11 |
| `imports` | CSV, HAR, Steam, vista previa, corrección, cancelación, escritura parcial y reintento | 4 | 4 | 4 |
| `pwa` | Caché pública, reinicio sin conexión, datos privados, actualización, permisos y sesión revocada | 5 | 5 | 5 |
| `pwa` con inyección en Chromium | Un clic por aviso y ciclo de vida del token FCM simulado | 2 | Omitidas | Omitidas |
| **Total** | | **55** | **53** | **53** |

En Firefox se retiran los interceptores de red tras activar la desconexión para que el worker atienda la recarga. El aislamiento de la caché tras el cierre de sesión se comprueba por separado en los tres motores. La matriz agrupa comportamientos del inventario y se complementa con las verificaciones de F1 a F7.

### Rendimiento de los flujos principales

`npm run test:performance` pasó los tres escenarios. Cada motor recorrió 5.850 px en una biblioteca de 1.201 juegos, descargada en tres páginas locales. La columna de vuelta recoge la mediana de cinco cambios desde Estantería hasta el recuento visible y el siguiente frame, incluido el clic automatizado. La importación mide desde la selección de un JSON de 26.214.399 B hasta la vista previa de 1.000 coincidencias con IGDB simulado.

| Motor | Biblioteca en frío | Vuelta | Intervalo p95 en scroll | Máx. tarjetas | Búsqueda | Apertura de Actividad | Vista previa |
|---|---:|---:|---:|---:|---:|---:|---:|
| Chromium | 661 ms | 75 ms | 16,7 ms | 70 | 117 ms | 401 ms | 231 ms |
| WebKit móvil | 1.246 ms | 130 ms | 34 ms | 30 | 269 ms | 563 ms | 382 ms |
| Firefox | 1.396 ms | 110 ms | 34,7 ms | 70 | 209 ms | 502 ms | 294 ms |

Los tres motores quedaron por debajo de 200 ms al volver a la biblioteca. Solo se montaron de seis a siete filas de vista previa. Chromium registró cero tareas de más de 50 ms durante el desplazamiento. Tras recoger basura, la memoria JS pasó de 6,10 a 6,98 MB en cinco cambios. WebKit y Firefox superaron la referencia de 20 ms por frame para 60 Hz. Falta medirla en WebView real. Los tiempos incluyen la respuesta local y el renderizado. La latencia en producción y la llegada de actividad en tiempo real se deben medir por separado.

### Comparación de Diseño con F1

`node tests/performance/guide.ts` repitió las cinco parejas de mediciones de F1 con la guía de referencia y la ruta actual `/design`. Se usó Chromium 159.0.8154.6 en Windows con 390 × 520 px, DPR 1 y gzip local. Se muestran medianas.

| Medida | TypeScript en F1 | TypeScript en F8 | Flutter medido en F8 |
|---|---:|---:|---:|
| Apertura en frío | 148 ms | 158 ms | 1.160 ms |
| Apertura con caché | 80 ms | 95 ms | 530 ms |
| Transferencia en frío | 197.309 B | 199.187 B | 3.305.371 B |
| Intervalo p95 entre frames | 16,8 ms | 16,7 ms | 16,8 ms |

La guía web transfirió un 94 % menos que la referencia Flutter en esta ejecución. Se mantienen los tres objetivos de F1 para esta pantalla, con menos de 225 kB transferidos, menos de 115 kB gzip de entrada y menos de 20 ms de intervalo p95. Esta comparación se limita a la guía sin sesión.

### Reversión y aceptación pendiente

Se compiló Flutter web en un checkout separado de `dc37f8b`, con `.env.json.example`, recursos locales y sin el worker de precaché de Flutter. `scripts/prepare-rollback.mjs` prepara una copia independiente. `tests/performance/rollback.mjs` cambió el contenido del mismo origen local de TypeScript a esa copia en Chromium. Se verificaron la retirada del registro raíz y de las cachés de Corpus, la conservación de otra caché y de un valor de almacenamiento local y el primer frame de Flutter. Se usaron módulos Firebase locales. Quedan por comprobar la sesión real tras la vuelta y el procedimiento en el dominio de distribución.

- En iPhone, instalar desde Safari, probar la apertura desde Inicio, la actualización, el teclado y las áreas seguras. En Android de gama media o baja, instalar desde cero y actualizar sobre Flutter firmado, revisar la migración de la sesión, la reanudación, Atrás, los enlaces, la rotación, el selector y la fluidez.
- En ambos, comprobar permisos y entrega única de FCM en primer y segundo plano y con el proceso cerrado. Validar el destino tras el clic. En CI con SDK 36, generar APK y AAB firmados, verificar sus sumas y contrastar el certificado de distribución y los App Links con el dominio.
- Revisar la matriz antes de retirar el cliente Flutter de la rama. Se conservan el código y las pruebas de referencia. No se modificaron `main`, el backend, los recursos compartidos ni `docs/`. La publicación y el cambio de tráfico se deciden por separado.

## Revisión visual tras la fase 8 · 15 de diciembre de 2026

El propietario pidió recuperar la identidad de la aplicación Flutter y simplificar los controles siguiendo el estilo de GNOME Adwaita. Se tomó como referencia el cliente de `dc37f8b`. La revisión sigue en la rama de migración, con la pestaña Diseño y sus siete secciones disponibles en `/design`.

### Cambios de interfaz

- `src/app/AppBar.tsx`, `TabLayout.tsx` y `src/ui/tokens.css` recuperan el logotipo original, el acento violeta y los títulos en Syne. Se usa la fuente del sistema para textos, formularios y controles. Desde 800 px las cinco pestañas comparten cabecera. En móvil se mantiene la preferencia de barra inferior flotante o fija y se respetan las áreas seguras.
- `src/features/catalog/` recupera el destacado de Inicio a todo el ancho, el saludo, la portada y el acceso a editar la partida actual. Se conservan las 21 imágenes de invitado y el orden y la visibilidad configurables. Las ofertas, los próximos lanzamientos, Explorar y la ficha dan prioridad a las imágenes y a las acciones principales.
- `src/features/library/`, `src/features/social/` y `src/features/account/` agrupan filtros, estado, nota, actividad y preferencias. Se revisaron las tarjetas de perfil y del Salón de la Fama, la edición de reseñas, el acceso a la cuenta y los estilos compartidos con importaciones e instalación.
- `src/ui/SectionNav.tsx` mantiene visible la sección activa al entrar por enlace directo y al cambiar el ancho. `src/ui/windowOffset.ts` toma la posición actual al volver a montar una lista virtual. Se corrigieron los saltos de desplazamiento en Chromium y el contraste de Cerrar aviso en WebKit.

### Comprobación local

Se comparó el Inicio de invitado de la compilación original de Flutter con la web de `c35b464` y el rediseño. Para Explorar y Preferencias también se capturó la web anterior. La galería local `artifacts/Corpus-visual.html` reúne 26 capturas de nueve vistas a 390 y 1280 px. La apertura y ampliación de las capturas se comprobaron sin red en Chromium y WebKit. Se usaron datos simulados y algunas portadas ilustrativas de los recursos del proyecto. La galería queda fuera de Git y de la aplicación distribuida. La revisión visual incluyó además anchos de 320 y 800 px. Se comprobó que los cinco puestos del Salón de la Fama, con y sin portada, permanecen dentro de sus tarjetas a 320, 390, 840 y 1280 px.

- TypeScript y ESLint sin errores. Vitest pasó 62 pruebas en nueve archivos. La cobertura de líneas de los módulos importados fue del 44,1 % (790 de 1.791).
- Playwright pasó 167 pruebas en Chromium, WebKit móvil y Firefox. Se mantienen las cuatro omisiones de inyección de avisos de la fase 8. Tras el ajuste de las secciones y del Salón de la Fama pasaron los 63 casos de catálogo y biblioteca, con tres nuevos para enlaces directos y cambios de ancho. En total se verificaron 170 casos distintos. Los servicios externos se simularon.
- Se repitieron 30 casos de búsqueda, historial, accesibilidad y diseño adaptable después del ajuste final de las tarjetas. En WebKit una búsqueda lanzada justo al abrir Explorar quedó vacía. Se sincroniza el campo con la URL antes del primer pintado. El recorrido de rendimiento con búsqueda inmediata pasó tres veces seguidas en WebKit tras el cambio.
- La compilación de producción y `verify:build` pasaron con 112.671 B gzip en la entrada, seis recursos en precaché, 104 archivos y 20 módulos de funciones verificados.

### Rendimiento de la biblioteca

En una primera medición de `npm run test:performance` con 1.201 juegos, el intervalo p95 entre fotogramas llegó a 257 ms en WebKit móvil y 194,5 ms en Firefox. Se aisló el coste de repetir sombras difuminadas en cada tarjeta. Se sustituyeron por contornos finos en la cuadrícula y en la barra inferior flotante. Las tarjetas sin portada usan el icono de estado como imagen de sustitución y conservan la etiqueta de texto.

| Motor | Vuelta a la biblioteca | Intervalo p95 en desplazamiento | Máximo de tarjetas montadas |
|---|---:|---:|---:|
| Chromium | 78 ms | 16,8 ms | 70 |
| WebKit móvil | 212 ms | 45 ms | 33 |
| Firefox | 146 ms | 17,1 ms | 70 |

Los tres escenarios pasaron, con 5.850 px recorridos y una vista previa de 1.000 coincidencias. En dos repeticiones de WebKit se midieron 180 y 179 ms de vuelta, con intervalos p95 de 47 y 66 ms. El objetivo de 200 ms al volver no se cumple en todas las ejecuciones de WebKit y sigue pendiente la referencia de 20 ms por fotograma en ese motor. Las pruebas de navegador con datos locales no permiten dar por validada la fluidez en iPhone o Android.

Quedan pendientes la valoración visual del propietario y las pruebas físicas de la fase 8. Se conservan el código Flutter y los recursos originales. Sin cambios en el backend ni en `main`, sin publicación y sin cambio de tráfico.

## Segunda revisión visual tras la fase 8 · 15 de diciembre de 2026

Se revisaron las 19 capturas de Flutter facilitadas por el propietario para recuperar la organización del contenido en las fichas, las reseñas, la actividad y los perfiles. La interfaz mantiene los controles y la tipografía de la versión web. Esta revisión sustituye la ubicación y el acceso a Diseño descritos en las entregas previas.

### Cambios

- En `src/features/catalog/`, Inicio solicita los juegos activos al montar la página. El título, los enlaces y la carátula se pueden utilizar aunque las capturas de IGDB sigan pendientes. El fondo se desplaza hacia la derecha y cambia con un fundido. Las barras marcan intervalos de siete segundos. Se puede cambiar de juego por los laterales y con el teclado. Se respeta la reducción de movimiento.
- Explorar y Mis juegos comparten el selector de filtros por familias de plataformas con los logos de Corpus. Las carátulas enlazan con las fichas. Para los bundles históricos sin identificador se busca por nombre al pulsar la portada. Si no se encuentra una única coincidencia exacta, se ofrece la búsqueda y el enlace disponible a la tienda. La tarjeta anticipa cuánto tiempo queda y la ficha indica la fecha y adapta las columnas al escritorio.
- La ficha de juego separa el registro de partida, los amigos que tienen el juego, la información, la comunidad, los medios, los enlaces y las relaciones. El editor de `src/features/library/` reúne el estado, la nota global o desglosada, las fechas, el progreso, el comentario, la selección de compañeros y la vista previa de fotos. También conserva los borradores del importador.
- En la biblioteca se separan los juegos en curso, por jugar y en wishlist. Se conserva el mismo cálculo de columnas que en la biblioteca completa. Las colecciones usan mosaicos de dos columnas en móvil. El perfil recupera la cabecera con nivel, el Salón de la Fama, las estadísticas y las filas por estado con accesos a la lista filtrada. El diario agrupa por meses.
- En `src/features/social/`, el feed recupera los márgenes de las demás pantallas. Los accesos a amigos y avisos se sitúan en la parte superior derecha. Se revisaron las publicaciones, los hilos y el editor de comentarios. Se puede actualizar al deslizar hacia abajo al comienzo de la página. Los avatares de historias, de la lista de amigos y de los perfiles abren el visor. Se conservan los siete días de actividad y se tratan los eventos antiguos sin publicación asociada.
- La barra de `src/app/` se alinea a la izquierda. Ajustes se abre desde la esquina superior izquierda del perfil e incluye Cuenta. La guía de siete secciones se mantiene en `/design`. El cliente restringe el acceso a las tres cuentas de prueba indicadas por el propietario y redirige el resto a Ajustes. Es un control de presentación del cliente. El ajuste de títulos viene desactivado y se guarda por cuenta y navegador en almacenamiento local. No requiere migraciones de Supabase.

### Comprobaciones

- `npm run typecheck`, `npm run lint`, `npm run test:coverage`, `npm run build` y `npm run verify:build` completados. Las 62 pruebas unitarias pasaron. La entrada pesa 112.931 bytes gzip y la PWA precarga seis recursos.
- La batería de Playwright en Chromium, WebKit móvil y Firefox pasó 194 casos. Cuatro se omiten porque simulan notificaciones exclusivas de Chromium. Una segunda ejecución centrada en los cambios finales pasó 42 casos de 42, incluida la resolución de una carátula de bundle sin identificador. Se probaron las rutas restringidas, la animación de Inicio, la carga con IGDB en espera, el gesto de refresco simulado, las historias, la edición de reseñas y las columnas de juegos y colecciones.
- La galería local `artifacts/Corpus-revision.html` contiene 34 vistas del rediseño y referencias de Flutter y la web anterior. Se comprobó sin conexión en Chromium y WebKit. Queda fuera del repositorio porque contiene capturas facilitadas por el propietario.

### Rendimiento y límites

`npm run test:performance` pasó en los tres motores con 1.201 juegos y una vista previa de 1.000 coincidencias. Se repitieron los dos motores que superaron el objetivo de 20 ms por fotograma. La vuelta a la biblioteca quedó por debajo de 200 ms en todos los casos.

| Motor | Mediana de vuelta a la biblioteca | Intervalo p95 entre fotogramas | Máximo de tarjetas montadas |
|---|---:|---:|---:|
| Chromium | 68 ms | 16,7 ms | 77 |
| WebKit móvil | 116 ms | 48 ms | 33 |
| Firefox | 139 ms | 32,9 ms | 77 |

La repetición dio 115 ms de vuelta y 49 ms de intervalo p95 en WebKit, y 152 ms y 33 ms en Firefox. Queda margen de mejora en el desplazamiento de ambos motores. Las mediciones proceden de Playwright en este equipo.

Las verificaciones usaron datos simulados sin cambiar cuentas reales ni el backend. Falta validar en iPhone con la PWA instalada y en Android físico la interacción táctil, las áreas seguras y la fluidez. El código Flutter y los recursos originales siguen intactos. Sin despliegue ni cambios en `main`.

## Tercera revisión visual tras la fase 8 · 16 de diciembre de 2026

### Cambios del cliente

- En `src/app/` la navegación de escritorio pasa a la derecha. En móvil se oculta la barra superior del logotipo y se conservan la navegación inferior y las áreas seguras. En `src/features/account/` Ajustes organiza las preferencias por pantallas con enlaces propios. Design sigue disponible para las cuentas de prueba.
- En `src/features/catalog/` el fondo de Inicio espera en negro a las capturas, se desplaza más despacio y deja la tarjeta algo más abajo. El carrusel de Stash difumina cada borde si hay más contenido en esa dirección. Los filtros y las etiquetas usan tonos de las plataformas. Las portadas de los bundles se elevan sin cambiar el orden de superposición.
- La ficha ocupa todo el ancho superior. El fondo alterna capturas cada 8,5 segundos si la página está visible y se permite el movimiento. La fecha tiene su propia fila. Debajo de la acción de registro aparecen las reseñas propias y los amigos que tienen el juego, en dos columnas en móvil. Las notas de crítica y usuarios de Metacritic se completan por separado a partir de la respuesta y la caché. Los valores ausentes se dejan sin rellenar.
- En `src/features/social/` y `src/features/library/ReviewSummary.tsx` las tarjetas abren la publicación y mantienen separados los enlaces al perfil y al juego. La reseña muestra puntuación, desglose, datos de partida e imágenes. El hilo permite responder y adjuntar imágenes o juegos desde el editor compacto.
- En `src/features/library/` el editor destaca la nota global independiente y ofrece un desplegable de plataformas y un buscador de compañeros. Platino se elige como tipo de partida terminada. Se mantiene la lectura de registros antiguos con estado `completed`.
- `LibraryPicker.tsx` comparte el mosaico con búsqueda entre la estantería y las colecciones. Las portadas verticales de cada colección abren la colección completa. El detalle conserva las notas anteriores y sitúa la descripción bajo el título. Las cajas y los lomos usan los datos disponibles de IGDB, marcas y proporciones según el formato. Las [medidas de cajas](https://www.trevortylerlee.com/posts/39-video-game-case-dimensions/) y la [caja PAL de PlayStation](https://www.psxpaldb.com/case-types/full-jewel-pal/) sirven de referencia. El ancho mínimo del lomo es de 26 px para que el título sea legible.
- El perfil recupera el banner a todo el ancho, el favorito central, los cinco contadores y la fila de platinos. La edición tiene pantalla propia. Ajustes está en la esquina superior derecha. El diario muestra el día a la izquierda. Se renovaron las tarjetas de amigos y se retiraron las pestañas de estadísticas y estantería del perfil. La barra de nivel abre Progresión y logros en `/perfil/logros`, con experiencia, hitos y juegos de cada saga. Los estilos de logros y reseñas se separaron en `awards.module.css` y `summary.module.css`.

### Fechas de las reseñas

Se contrastaron `review_modal.dart`, `review_repository.dart` y la sincronización de `user_games` antes de aplicar las reglas aprobadas por el propietario.

- La fecha de publicación sitúa la reseña en Actividad. Se usa el momento de guardado para una partida nueva o un cambio de estado. Una edición normal conserva la fecha y hora originales. Volver al estado inicial antes de guardar recupera la fecha anterior.
- La fecha manual prevalece. Si cambia el día se guarda el mediodía local en creación y modificación. Si se mantiene, se conserva la hora. Inicio y fin son días independientes y opcionales. Se rechaza un inicio posterior al fin y se limpian ambos campos en Wishlist y Por jugar.
- El diario emplea la fecha efectiva del servidor, después el fin, el inicio o la creación. Si la columna opcional no existe se repite la consulta sin ella. Para elegir la última partida y el platino, el perfil y la biblioteca usan el fin o, si falta, la creación. Los empates se resuelven por creación e identificador, como en la sincronización de la base de datos.

### Verificación local

- Pasaron `npm run typecheck`, `npm run lint`, `npm run test:coverage`, `npm run build` y `npm run verify:build`. Se aprobaron las 63 pruebas unitarias. Las ocho de biblioteca también pasaron con `Europe/Paris` y `America/Los_Angeles`. La entrada de producción ocupa 113.048 bytes gzip y la PWA precarga seis recursos.
- En la ejecución general de Playwright pasaron 205 casos en Chromium, WebKit móvil y Firefox. Se omitieron las cuatro simulaciones de avisos exclusivas de Chromium en los otros motores. Una comprobación de ancho en Firefox recibió 390,43 px para una vista de 390 px. Se ajustó la tolerancia a medio píxel y se añadió una comprobación de que la página no desborda horizontalmente.
- Después del ajuste y de añadir la prueba del último platino y del diario sin columna opcional, se repitieron `library.spec.ts` y `revision.spec.ts` en los tres motores. Pasaron 69 de 69. El conjunto de las dos ejecuciones cubre 209 casos distintos aprobados y cuatro omitidos. La actualización de la PWA pasó tres veces en aislamiento y en la ejecución general tras esperar a que Preferencias estuviera lista.
- La galería local `artifacts/Corpus-interfaz.html` permite revisar 30 pantallas en móvil y escritorio. Incluye referencias de Flutter y de la web anterior donde están disponibles. Queda fuera de Git porque contiene capturas facilitadas por el propietario.

### Rendimiento y límites

`npm run test:performance` completó los tres motores con una biblioteca de 1.201 juegos y una vista previa de importación de 1.000 coincidencias.

| Motor | Mediana de vuelta a la biblioteca | Intervalo p95 entre fotogramas | Máximo de tarjetas montadas |
|---|---:|---:|---:|
| Chromium | 78 ms | 16,7 ms | 77 |
| WebKit móvil | 118 ms | 35 ms | 33 |
| Firefox | 124 ms | 34,7 ms | 77 |

En la repetición WebKit móvil registró 117 ms de vuelta y 34 ms de intervalo p95. Firefox registró 125 ms y 34,7 ms. Ambos motores superan el objetivo de 20 ms por fotograma. Las cifras corresponden a Playwright en este equipo.

Las pruebas usaron datos simulados. No se modificaron cuentas, el backend, los recursos de Flutter ni la rama principal. Quedan pendientes las pruebas de la PWA instalada en iPhone y del cliente Capacitor en Android físico. Sin despliegue.

## Arranque y recuperación de la sesión · 16 de diciembre de 2026

El HTML inicial, el enrutador y la restauración de la sesión comparten la presentación de `src/app/Startup.tsx` y `src/ui/startup.css`. El logo de la barra superior se precarga también para el arranque sin conexión. Se usa el tema del sistema mientras se recuperan las preferencias. La barra indica actividad sin estimar un porcentaje y se queda quieta si se prefiere reducir el movimiento. No se añade tiempo mínimo de espera.

La pantalla de error ofrece reintento inmediato en la misma ruta. Si el arranque se atasca, se ofrece reintentar a los 12 segundos, incluso si no ha llegado el JavaScript inicial. La aplicación continúa esperando la sesión y puede abrirse en cuanto termine.

Pasaron TypeScript, lint, las 63 pruebas unitarias, la compilación y `verify:build`. La entrada pesa 113.114 bytes gzip y se precargan siete recursos. Las pruebas de cuenta, diseño y PWA con datos simulados pasaron 65 casos en Chromium, WebKit móvil y Firefox. Se omitieron las cuatro simulaciones de avisos exclusivas de Chromium en los otros motores. Se revisaron las capturas de carga y error a 320, 390 y 1.280 px en temas claro y oscuro.

## Carga de pantallas, historias, reseñas y logros · 16 de diciembre de 2026

- `src/ui/Skeleton.tsx` y los componentes de catálogo, biblioteca y comunidad reservan espacio durante la primera carga. Los mosaicos comparten el cálculo de columnas con las carátulas. Inicio y la ficha usan la disposición de la vista final. Se mantienen los datos visibles durante las actualizaciones en segundo plano.
- Inicio de invitado conserva la rotación automática sin controles de historias. Ajustes mantiene las pestañas principales y ofrece una flecha para volver. El tema de sistema conserva el gris oscuro. «Negro puro» guarda la variante por cuenta en el dispositivo y sincroniza `dark` con el esquema actual.
- `CoverMarks` reúne nota, estado, subestado y categoría siguiendo las reglas de las tarjetas de Flutter. La ficha consulta las reseñas propias en paralelo con el catálogo y usa el estado de la última por fecha de creación, con desempate por identificador.
- El visor de historias muestra la carátula sobre un fondo difuminado. Admite toque, deslizamiento, teclado, pausa, reacciones y comentarios. Se detiene al escribir y empieza en pausa con movimiento reducido.
- Las páginas de publicación y de reseña comparten navegación y acciones de autor. La confirmación de borrado usa la operación existente para una sola reseña.
- El perfil incorpora el degradado del banner. Al pasar el ratón, la portada se eleva 3 px junto con la nota y los indicadores. Se conserva el foco de teclado y se respeta la preferencia de movimiento reducido. Los trofeos distinguen las 42 sagas y estudios del catálogo con emblemas y colores. El metal refleja el avance en los hitos.
- `tests/e2e/polish.spec.ts` compara las posiciones antes y después de resolver las consultas y comprueba la elevación de las carátulas, la navegación, el tema, los gestos y el borrado. Se amplían las pruebas de la biblioteca y las reglas de los subestados.

TypeScript, lint, las 64 pruebas unitarias, compilación y `verify:build` correctos. La entrada pesa 113.374 bytes gzip y la PWA precarga siete recursos. La suite completa pasó 230 casos y omitió las cuatro simulaciones de avisos exclusivas de Chromium en los otros motores. Tras los ajustes finales de navegación, tamaño y elevación de las carátulas, pasaron los 21 casos específicos en Chromium, WebKit móvil y Firefox.

La prueba de desplazamiento de 1.201 juegos registró intervalos p95 de 16,7 ms en Chromium, 44 ms en WebKit móvil y 41,7 ms en Firefox. Estos dos últimos superan el objetivo de 20 ms en este equipo.

La galería local `artifacts/Corpus-pulido.html` incluye 56 capturas con datos de prueba en móvil y escritorio. Los tamaños de los textos y la cantidad de elementos dependen de cada cuenta. Sin cambios en Supabase ni en Flutter. Quedan pendientes las pruebas de la PWA instalada en iPhone y del cliente Capacitor en Android físico.

## Barra lateral y accesos directos · 16 de diciembre de 2026

- `src/app/TabLayout.tsx` comparte destinos, historial por pestaña y contadores entre la barra inferior de móvil y la nueva barra lateral de escritorio. `Sidebar.tsx` abre por defecto la versión compacta entre 800 y 1.099 px y la completa desde 1.100 px. La elección manual se guarda en `corpus.sidebar` en el navegador.
- La barra lateral permite plegar grupos, previsualizar atajos al pasar el puntero por los iconos y navegar con el teclado. Ajustes se mantiene al pie. Los destinos privados solo se despliegan con sesión iniciada. «Saltar al contenido» pasa al panel principal.
- Explorar incorpora enlaces a bundles y juegos populares. Actividad da acceso a amigos y notificaciones. Mis juegos enlaza sus cuatro vistas. Perfil incluye Logros, Diario, Reseñas y Amigos.
- Inicio, catálogo, perfil y fichas se ajustan al espacio disponible a la derecha del menú mediante consultas de contenedor. Se conserva un ancho de lectura limitado en formularios y reseñas. `SectionNav.tsx` anima la selección entre pestañas internas en escritorio. Las transiciones respetan la preferencia del sistema de reducir movimiento.
- Se actualizó `tests/e2e/catalog.spec.ts` y se añadió `tests/e2e/sidebar.spec.ts`. Pasaron TypeScript, lint, las 64 pruebas unitarias, compilación y `verify:build`. La entrada pesa 113.406 bytes gzip y la PWA precarga siete recursos. La suite general pasó 242 casos en Chromium, WebKit móvil y Firefox, con cuatro simulaciones de avisos exclusivas de Chromium omitidas en los otros motores. Tras ajustar la ruta del puntero, el salto al contenido y las pruebas de accesibilidad con axe, pasaron los 27 casos específicos de la última verificación.

La grabación local `artifacts/Corpus-lateral.webm` muestra el cambio de tamaño, las transiciones y la navegación directa a Logros con datos simulados. Sin cambios en Supabase ni en Flutter. Las pruebas en iPhone y Android físicos siguen pendientes.

## Fase 9 · Paridad funcional e interacciones · 16 de diciembre de 2026

Se conservan el gráfico de géneros por número de juegos y las colecciones abiertas a toda la biblioteca. Solo la estantería limita las altas a terminados y platinados.

- En `src/features/catalog/`, «Quién lo tiene» busca entre las diez actividades más recientes del amigo para ese juego y abre la reseña asociada o explica su ausencia. «Mis reseñas» permite editar y eliminar con confirmación sin abandonar la ficha. `src/ui/Gallery.tsx` comparte visor a pantalla completa con zoom de hasta 4×, desplazamiento, gestos y teclado entre fichas, reseñas, publicaciones y comentarios.
- En `src/features/library/`, la estantería permite añadir varias ediciones por juego o varios juegos por plataforma. Filtra por compatibilidad y propiedad, sugiere la última plataforma de reseña y Steam y permite seleccionar el resultado de la búsqueda. Las colecciones, sus juegos y las plataformas favoritas admiten reordenación mediante arrastre y teclado.
- El perfil reacciona a cambios de Steam y resuelve la ficha por identificador de aplicación. El Hall of Fame permite buscar por título. El diario muestra plataforma y rejugada, las reseñas muestran las reacciones y el histograma usa la última nota registrada por juego. Cada logro nuevo tiene un aviso animado con acceso a su saga y el catálogo asociado prioriza los juegos completados.
- En `src/features/social/`, la pulsación larga en historias abre el perfil. Se muestran las horas y rejugadas y el acceso a comentarios enfoca el editor. Al entrar en notificaciones se guardan los identificadores sin leer, incluidas las páginas posteriores, antes de marcar la bandeja como leída. Los avisos que llegan durante la visita siguen pendientes. `src/platform/push.ts` registra los errores de persistencia del token mediante un código limitado, sin incluir el token ni la respuesta del proveedor.
- En `src/app/` y `src/ui/` se recuperan la última pestaña al abrir la raíz en escritorio, la compactación de la barra flotante al bajar y las flechas de carrusel. Inicio, Explorar, Mis juegos y Amigos comparten el gesto de actualización con Actividad.

### Verificación local

- Pasaron TypeScript, lint, 68 pruebas unitarias, compilación y `verify:build`. La entrada ocupa 113.605 bytes gzip y se precargan siete recursos.
- La regresión de Chromium y WebKit móvil pasó 162 casos. Se omitieron en WebKit dos simulaciones de avisos exclusivas de Chromium. Los 14 recorridos de `tests/e2e/parity.spec.ts` pasaron en Chromium, WebKit móvil y Firefox. Firefox necesitó ejecutarse fuera del aislamiento porque falló al crear la página. Después del ajuste de accesibilidad del selector pasaron 12 comprobaciones de perfil, colecciones y estantería en Chromium y WebKit móvil.
- Se amplió el simulador de Supabase para mantener suscripciones simultáneas. Las pruebas usaron datos simulados. No se modificaron cuentas, esquemas, Flutter ni el tráfico de producción.

Quedan pendientes la entrega real de avisos, la comprobación de Steam en vivo, el rendimiento en dispositivos y las pruebas físicas de la PWA en iPhone y de Capacitor en Android, incluido el gesto de volver y la actualización desde la aplicación instalada.

## 17 de diciembre de 2026 · Corpus 1.3.2 en Android 16

Se instaló el SDK 36 en el perfil local de Windows y se creó el Pixel 6 virtual `Corpus_API_36` con Android 16 AOSP x86_64, WebView 133 y aceleración WHPX. El APK de depuración se compiló con Java 21 y Gradle 8.14.3 en una copia de pruebas, con `--fixture` y la configuración ficticia de Firebase del CI. Se verificó la firma de depuración, la instalación limpia y la reinstalación. Los datos de cuentas y los servicios reales quedaron intactos.

- `CorpusAndroidTest.java` pasó los cinco casos en claro y los cinco en oscuro con AndroidJUnitRunner. Se probaron enlaces en frío y en caliente, Atrás, reanudación del formulario, tema del WebView, barras de Android, canal de notificaciones y migración de una sesión ficticia de Flutter a Android Keystore con lectura y borrado posteriores.
- Se corrigieron los iconos de sistema con poco contraste al arrancar y al cambiar de tema. Se recuperó el historial de Corpus cuando el WebView indicaba que no podía volver tras abrir enlaces consecutivos.
- Se comprobó el gesto de volver en el emulador y se ajustó el desplazamiento del campo activo al girar con el teclado abierto. En horizontal quedaron visibles el correo y, al tocar Siguiente, la contraseña. Las pruebas usaron 1080 × 2400 y 720 × 1600. Se restablecieron las dimensiones originales.
- Pasaron 68 pruebas unitarias, TypeScript, ESLint, el build web y `verify:build`. El informe local `artifacts/Corpus-Android-16.html` incluye siete capturas y el SHA-256 del APK. Se verificó su apertura sin conexión a 390 y 1280 px. El README documenta cómo repetir las pruebas nativas.

Quedan pendientes el rendimiento y la interacción en un teléfono físico, la actualización sobre Flutter con firma de distribución, la entrega real de FCM y la verificación de App Links con el dominio publicado. Las pruebas de navegación usaron el esquema `corpus://app`. Las API de pruebas no sirven datos de catálogo fuera de Playwright. No hubo despliegue.

## 17 de diciembre de 2026 · Auditoría de paridad y rendimiento

La [matriz de paridad](PARITY_AUDIT.md) contrasta el cliente de esta rama con Flutter en `dc37f8b`. El [índice de controles](PARITY_CONTROLS.md) enlaza 722 referencias de las 95 unidades de pantallas y 48 de widgets. El inventario local `artifacts/Corpus-auditoria-paridad.html` reúne 221 archivos Dart y 130 de TypeScript, 740 referencias de Flutter, 608 de JSX, resultados de ejecución y mediciones. Son referencias estáticas y pueden corresponder a distintas partes de un mismo control.

- Cuenta y catálogo recuperan visibilidad de contraseña, arrastre y restauración en ajustes, lectura completa en Inicio, tienda desde la oferta, presentación progresiva de Stash y borrado de una categoría de filtros. Se corrigió la restauración de las casillas al volver en WebKit.
- La biblioteca reutiliza datos filtrables e insignias. Se resolvió la espera indefinida del filtro Platino sin historial. Las colecciones admiten búsqueda por nombre, descripción y título. En estantería se recuperaron filtros, recuentos, acceso por lomo, pulsación larga y edición conjunta de las plataformas de un juego.
- Actividad recupera gestos entre personas, cierre hacia abajo, comentarios de 500 caracteres e Intro en escritorio. La vista previa se limita a ocho juegos por grupo y el detalle conserva todos. La paginación de avisos espera al marcado de lectura. Se mantiene el deslizamiento entre publicaciones cuando solo hay un perfil.
- Pasaron TypeScript, ESLint, 68 pruebas unitarias, compilación y verificación de paquete. La entrada pesa 113.690 bytes gzip y hay siete recursos de precarga. Playwright cubrió 216 combinaciones en Chromium y WebKit móvil. Pasaron 211 a la primera, tres se confirmaron al repetir y se omitieron dos simulaciones exclusivas de Chromium. Las 12 repeticiones de Platino y actualización de PWA pasaron. Se documenta el tiempo de espera intermitente de la actualización en Chromium.
- En la referencia de 1.201 juegos se pasó de 66 a 54 tarjetas montadas en Chromium y de 33 a 27 en WebKit. Explorar empieza con cero casillas ocultas frente a 103. Las medianas de intervalo p95 finales fueron 16,7 ms y 46 ms respectivamente. Falta alcanzar el objetivo de WebKit, verificar dispositivos, actualización firmada y servicios externos. La matriz recoge las diferencias de géneros, tráileres y perfiles vacíos.

El original Flutter, las cuentas, el backend y los recursos compartidos siguen intactos. Las pruebas usaron datos simulados y no hubo despliegue.

## 20 de diciembre de 2026 · Revisión de diferencias de la auditoría

- En Perfil, `ProfileGenres` conserva el recuento por género y permite filtrar por año local o consultar los juegos ordenados por horas. En perfiles propios y ajenos, Colecciones aparece cuando hay listas. La primera se sigue creando desde Mis juegos.
- En las tarjetas de colecciones, el propietario puede editar o eliminar con confirmación. El cuadro de ordenación de colecciones y juegos enseña la lista completa y conserva la búsqueda al cerrar. Se comprobaron los puestos reales, el teclado y la separación de cuentas.
- En Medios, los tráileres tienen miniatura, icono y enlace externo disponible aun si la imagen falla. En Historias, los toques avanzan por las publicaciones y el gesto horizontal salta de persona. Avanzar desde el último perfil cierra el visor.
- `GameGrid` mide las filas iniciales, actualiza sus posiciones directamente y reserva la altura para volver a la posición anterior. En Explorar, la restauración del formulario al recorrer el historial se cancela si el usuario ya ha empezado a escribir.
- La compilación de producción y `verify:build` pasaron con 112.262 bytes gzip de entrada y siete recursos de precarga. También pasaron TypeScript, ESLint y las 68 pruebas unitarias. La [matriz de paridad](PARITY_AUDIT.md) detalla las comprobaciones en navegador y la comparación de rendimiento.
- En la ejecución final de Chromium y WebKit móvil pasaron 232 casos y se omitieron dos simulaciones de avisos exclusivas de Chromium. Las 12 pruebas de rendimiento pasaron. Con 1.201 juegos, el intervalo p95 de WebKit bajó de 47 a 32 ms en el recorrido original y quedó en 46 ms con carátulas simuladas. El objetivo sigue siendo 20 ms.

Esta revisión usó datos locales. Quedan pendientes los dispositivos físicos, la actualización sobre Flutter con firma de distribución, la entrega de avisos y los servicios externos. La revisión no modificó Flutter, el backend ni las cuentas reales.

## 20 de diciembre de 2026 · Barra de estado en la PWA de iPhone

- La prueba en un iPhone mostró que la barra de estado tapaba los botones superiores. En `index.html` se desactivó la barra translúcida. En `src/ui/tokens.css`, el contenedor principal reserva una sola vez el espacio superior que comunica el dispositivo y mantiene el fondo del tema al desplazarse. Se conserva el degradado inferior del perfil.
- Se ajustaron las cabeceras, la navegación, el arranque, la portada de invitado, los avisos, las historias, la galería y los diálogos. Las pantallas a altura completa descuentan el espacio reservado.
- `tests/e2e/safe-area.spec.ts` comprueba la posición y la recepción de pulsaciones en Perfil, Ajustes, Actividad e Historias, además de la altura de Inicio con 59 y 0 píxeles de margen simulado. En Chromium y WebKit móvil pasaron 52 pruebas seleccionadas. Se omitieron en WebKit dos simulaciones de avisos exclusivas de Chromium.
- Pasaron TypeScript, ESLint, las 68 pruebas unitarias, la compilación y `verify:build` con 112.260 bytes gzip de entrada. Se actualizó la copia temporal de prueba y se verificó el acceso por HTTPS. En WebKit local se probó la actualización desde la compilación anterior. Falta confirmar los toques y el aspecto de la barra en el iPhone físico con la nueva versión.

## 20 de diciembre de 2026 · Pantalla completa y carga inicial de invitado

- Se recuperó la barra translúcida de iOS a petición del usuario. La imagen de Inicio, el banner de Perfil, el fondo de la ficha y las historias llegan al borde superior. El área segura protege los controles y el logotipo. Se retiró la franja opaca fija y se mantuvo el degradado inferior de Perfil.
- En una visita web a la portada sin sesión ni dispositivo de notificaciones pendiente, `GuestEntry` muestra el inicio público. Las pantallas de cuenta, las pestañas y el inicio personal esperan hasta que se necesitan. Se comprobó el inicio de sesión desde otra pestaña. Las sesiones existentes, la recuperación de cuentas y Android mantienen su entrada habitual.
- Se precarga Syne en WOFF2. La primera imagen utiliza WebP horizontal o vertical y la siguiente se prepara a los 7,5 segundos si el carrusel sigue activo y no se solicita ahorro de datos. Para reproducir las copias web se usaron wawoff2 2.0.1 sobre la fuente variable y sharp 0.35.6 sobre `cyberpunk01.jpg`, con calidad 79, esfuerzo 6 y recorte centrado a 480 × 720 para la variante vertical. Los originales compartidos se conservan.
- En tres arranques locales en frío por versión, con Chromium a 390 × 844, CPU limitada a 4×, 1,6 Mbit/s de descarga, 150 ms de latencia y sin service worker, la mediana del LCP del titular pasó de 3.596 a 2.036 ms y el CLS de 0,038 a 0. Los módulos de JavaScript iniciales pasaron de 24 a 7 (243.724 a 117.275 bytes gzip). Los fondos descargados al entrar pasaron de 219.065 a 39.002 bytes.
- Se añadieron la descripción pública y las reglas de rastreo de la portada y sus recursos. Lighthouse móvil local midió 100 en accesibilidad, buenas prácticas y SEO. El túnel de prueba añade `X-Robots-Tag: none` y modifica `robots.txt`. Las mediciones locales no sustituyen una nueva ejecución de PageSpeed en el dominio definitivo.
- Pasaron TypeScript, ESLint, 68 pruebas unitarias, la compilación y `verify:build` (112.561 bytes gzip de entrada). En la repetición final pasaron los 26 casos seleccionados en Chromium y WebKit, incluida la recuperación de cuenta con el retorno de prueba en el puerto aislado. Se comprobó la actualización sobre la versión anterior en WebKit y la carga del enlace HTTPS. Queda la confirmación visual en el iPhone físico.

## 20 de diciembre de 2026 · Capturas con sesión y borde superior de la PWA

- Se reprodujo el fondo negro con sesión en el enlace temporal. El navegador rechazaba las respuestas de `igdb-proxy` porque la política CORS de Corpus admite localhost y los dominios previstos de Vercel. El dominio efímero de la prueba quedaba fuera. Las carátulas procedían de la biblioteca y se veían igualmente.
- Para repetir la prueba, compilar con `npm run build -- --mode iphone`, ejecutar `npm run verify:build`, copiar la salida verificada a `scratch/iphone-pwa/dist` y servirla con `node scripts/iphone-preview.mjs <origen-https-del-túnel> 4173`. Al actualizar la copia, transferir los recursos antes del HTML y dejar el service worker para el final. El servidor escucha en 127.0.0.1. Solo admite el envío de JSON al destino fijo de IGDB desde el origen configurado y reenvía la autorización del usuario a la función existente. El inicio de sesión sigue siendo directo. El backend y su lista de orígenes permanecen intactos.
- Inicio reintenta los errores transitorios de consulta una vez. Si una captura no se puede descargar, prueba otras del juego y, en último lugar, una ilustración. Se mantiene el negro durante la carga sin usar la carátula de fondo.
- Las pantallas con imagen superior comienzan en la coordenada cero. Los controles reciben el margen seguro directamente. En Perfil se retiró el sombreado superior y se conservó el inferior. La prueba de navegador comprueba los píxeles del banner en dos posiciones de la franja, además del área de pulsación. El efecto que compone el sistema sobre la barra de estado requiere verificación física.
- Se inició sesión en el enlace HTTPS de prueba con dos cuentas de test y se verificaron las capturas en Chromium de escritorio y WebKit móvil tras recargar. También se ensayó la actualización desde la compilación previa en WebKit. Pasaron 22 pruebas de navegador, 68 unitarias, TypeScript, ESLint y la verificación de ambas compilaciones. La entrada de producción ocupa 112.560 bytes gzip y no incluye la ruta del túnel.

## 20 de diciembre de 2026 · Sensibilidad de la barra inferior

- En las pestañas principales, la barra flotante cambia de tamaño tras 48 píxeles de recorrido desde el último extremo. Conserva los 80 píxeles de margen al empezar a bajar desde arriba y vuelve a mostrarse completa al llegar al inicio. El cálculo se limita al recorrido real del documento para ignorar el rebote de iOS en ambos extremos. Se mantienen las animaciones y el desplazamiento nativo.
- Pasaron 20 comprobaciones de navegador en Chromium y WebKit, 68 pruebas unitarias, TypeScript y ESLint. Se simularon movimientos breves, inversión de sentido y rebote de 130 píxeles. Se verificaron la actualización de la PWA en WebKit y los archivos servidos por el enlace HTTPS. Falta valorar la sensibilidad en el iPhone físico.

## 20 de diciembre de 2026 · Franja inicial de la PWA

- Se eliminó el relleno superior del contenedor raíz. La ruta decide si la página empieza con una imagen. En Inicio, Perfil y las fichas, la foto se extiende hacia arriba una distancia igual al margen seguro y los controles permanecen por debajo de la barra de estado. Los avisos de conexión y actualización absorben ese margen mientras están visibles. El color comunicado al navegador sigue el fondo del tema de Corpus.
- La prueba de Perfil comprueba los píxeles de la foto al simular 59 px adicionales por encima de la página. En Inicio se comprueba la posición al refrescar, cambiar de pestaña, volver y desplazarse. Pasaron 40 pruebas en Chromium y WebKit, 68 unitarias, TypeScript, ESLint y la verificación de las compilaciones de producción y de prueba en una copia aislada de estos cambios.
- Se verificó la actualización desde la PWA anterior en WebKit y se comprobaron los archivos del enlace temporal por HTTPS. Con una cuenta de prueba y un margen simulado de 59 px, las cabeceras de Inicio y Perfil empezaron en 0, sus imágenes en −59 px y el botón de edición en 72 px. Queda comprobar la composición de la barra de estado en el iPhone físico.

## 21 de diciembre de 2026 · Espacio bajo la barra de estado

- Tras confirmar en el iPhone que el fondo llega al borde superior, se bajaron 8 px los botones de Perfil y las barras de progreso de Inicio en pantallas con área segura superior. El ajuste conserva la posición del fondo, del avatar y del contenido en escritorio.
- Con 59 px de área segura, los botones empiezan a unos 80 px y las barras a 83 px. Se comprobó el cambio de juego y el regreso al tamaño de escritorio. Pasaron 14 pruebas de navegador en Chromium y WebKit, 68 unitarias, TypeScript, ESLint y la verificación de la compilación de prueba. Se ensayó la actualización en WebKit y se verificó la nueva dirección temporal por HTTPS.
