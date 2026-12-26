    # Corpus · Auditoría de paridad del cliente

17 de diciembre de 2026 · Flutter 1.3.2+12 en `dc37f8b` · Punto de partida de la web en `bbbab37`. Revisión de diferencias el 20 de diciembre sobre `fbd05f9`.

**Conclusión.** Los recorridos principales de cuenta, catálogo, biblioteca, perfil, actividad e importación tienen implementación web. El repaso por acción ha encontrado diferencias dentro de pantallas que ya existían, como el alcance de un gesto, la restauración de un filtro y la paginación durante una escritura. Las correcciones de esta revisión se identifican en la matriz. Quedan diferencias visibles y validaciones externas. No se puede certificar equivalencia total en dispositivos físicos con estas pruebas.

## Cómo leer la evidencia

- El [índice permanente de pantallas y controles](PARITY_CONTROLS.md) enlaza las 722 referencias de la interfaz Flutter con sus líneas originales y los componentes web del área. Permite revisar un gesto concreto aunque se clone el repositorio sin los archivos locales.
- Se comparó `lib/` con la revisión de referencia de Git sin diferencias. Se analizaron los 221 archivos Dart con el analizador de Dart. Los 95 de pantallas y sus componentes y los 48 de widgets contienen 722 argumentos de interacción o construcción. En todo el árbol hay 740. Incluyen delegaciones, controladores, validadores, listas y gestos. Varios pueden pertenecer a un mismo botón.
- El [inventario local interactivo](artifacts/Corpus-auditoria-paridad.html) incluye archivos, líneas, métodos, controles, fragmentos de las acciones, referencias JSX y resultados de Playwright. Funciona sin red. En **Acciones** se puede filtrar el área y comparar Flutter y Web. En **Archivos** figuran también controladores y componentes sin eventos propios. **Pruebas** permite consultar cada caso por motor y resultado. Se genera en `artifacts/`, excluido del repositorio.
- El emparejamiento es por función y área. La matriz resume el contraste manual. El índice de Flutter recoge argumentos nombrados y el de TypeScript recoge elementos JSX y manejadores declarados. Los índices no detectan por sí solos todos los efectos, gestos nativos o ramas condicionales. Una fila de código no demuestra que se haya ejecutado.
- Las pruebas dinámicas de esta revisión se ejecutaron sobre la web compilada con datos ficticios. El original se examinó en código. No se ejecutó en paralelo una segunda app Flutter contra las mismas cuentas. Los nombres de pruebas de las tablas se refieren a `tests/e2e/<nombre>.spec.ts`. Las referencias a Dart son relativas a `lib/` y las de TypeScript a `src/`, principalmente `features/`.

## Diferencias que siguen abiertas

| Prioridad | Diferencia constatada o riesgo | Cómo comprobarlo |
|---|---|---|
| Alta | Falta comprobar la interacción y el rendimiento en iPhone instalado y Android físico. Los eventos sintéticos y WebKit de escritorio tienen límites. | Instalar la PWA, alternar entre apps, teclado, gesto Atrás, modo sin red, subida desde fotos y desplazamiento de una biblioteca grande. En Android comprobar también la actualización sobre Flutter con firma de distribución. |
| Alta | La entrega externa de avisos y la asociación de enlaces dependen de la configuración publicada. Steam en vivo, permisos y recuperación de cuenta también dependen de terceros. | Probar permiso denegado y aceptado, cambio de cuenta, aviso en segundo plano, enlace a comentario, App Links verificados, importación real y cambio de juego en Steam. Las rutas locales y respuestas simuladas no acreditan esta entrega. |
| Media | WebKit supera el objetivo de 20 ms en el percentil 95 del intervalo entre fotogramas de la rejilla. | Repetir el recorrido al final del documento en Safari instalado. Medir por separado desplazamiento, imágenes y entrada de filas nuevas. |

## Diferencias revisadas el 20 de diciembre

| Recorrido | Comportamiento recuperado y criterio de la web | Evidencia |
|---|---|---|
| Perfil y géneros | Se conservan las cinco barras por número de juegos distintos de la biblioteca, incluidos los estados pendientes e Indie. El año local procede de la última partida o, en su defecto, de la actualización. Los registros sin fecha se ven en Todos los años. Cada barra abre el desglose por horas y título con portada, horas registradas y enlace a la ficha. Las tarjetas se muestran de doce en doce. | `widgets/genre_radar_section.dart`, `repositories/profile_repository.dart`, `library/ProfileGenres.tsx`, prueba `audit`. El filtro reutiliza la biblioteca cargada. Flutter clasificaba por horas de juegos terminados y excluía Indie. |
| Medios | Miniatura 16:9, icono de reproducción y enlace externo en Todo y Tráilers. La etiqueta y el enlace se mantienen aunque falle la miniatura. | `screens/library/game_details/game_media_tab.dart`, `catalog/Detail.tsx`, prueba `catalog` con imagen local y error simulado. |
| Colecciones del perfil | Se consulta como máximo un identificador para decidir si mostrar la pestaña. Al faltar colecciones, los enlaces directos vuelven a Resumen. Mis juegos sigue permitiendo crear la primera. El menú de la tarjeta permite editar o eliminar con confirmación solo al propietario. | `screens/profile/profile_screen.dart`, `screens/my_games/groups_tab.dart`, `library/Profile.tsx`, `library/Groups.tsx`, pruebas `audit` y `library`. |
| Orden y búsqueda | El cuadro de ordenación muestra el listado completo y conserva la búsqueda al cerrar. Los resultados del mosaico siguen mostrando el puesto real. Se puede ordenar por arrastre, teclado o botones. | `screens/my_games/groups_tab.dart`, `group_detail_screen.dart`, `library/Groups.tsx`, `ui/DragHandle.tsx`, pruebas `audit` y `parity`. |
| Historias | Los toques recorren publicaciones y el gesto horizontal cambia de persona. Al retroceder desde la primera se reinicia la publicación. Al avanzar desde la última se cierra el visor, incluso con un solo perfil. | `screens/activity/activity_story_controller.dart`, `social/Stories.tsx`, `social/StorySlide.tsx`, pruebas `polish` y `social-navigation`. |

El inventario HTML y las cifras originales de las secciones siguientes corresponden al 17 de diciembre. La revisión posterior también incorpora la navegación de invitado de `fbd05f9`. Sin sesión, Inicio solo presenta el fondo automático y el acceso a la cuenta. Las pruebas `guest` comprueban los enlaces directos y el aislamiento de la sesión.

## Matriz de pantallas y comportamientos

### Entrada, navegación y ajustes

| Origen Flutter | Web y comportamientos contrastados | Evidencia y observación |
|---|---|---|
| `main.dart`, `state/session_state.dart`, `services/deep_link_service.dart` | `app/Startup`, `account/AccountLayout`, `platform/session`. Arranque con logotipo, espera, error, reintento, restauración de sesión, token caducado y entrada por enlace. | `account`, `guide`, `navigation`. La migración real entre aplicaciones firmadas sigue pendiente. |
| `routes/`, `screens/main_screen.dart` y su controlador | `app/routes`, `navigation`, `TabLayout`, `Sidebar`, `platform/android`. Inicio, Explorar, Actividad, Mis juegos y Perfil. Última pestaña, pila del navegador, selección repetida, volver arriba, rutas internas, contadores y enlace de retorno. | `navigation`, `sidebar`, `parity`. Se verifica el cambio real a navegación móvil antes de medir la compactación. |
| `widgets/edge_swipe_back_detector.dart`, `desktop_horizontal_scroll_wrapper.dart` | Historial del navegador, Atrás de Android, desplazamiento horizontal, carruseles, flechas, foco, teclado y movimiento reducido. | `navigation`, `guide`, `parity`. El detector original estaba condicionado a iOS/macOS nativos. |
| `screens/auth/`, `widgets/guest_login_prompt.dart` | `account/AccountPages` y `auth`. Invitado, entrar, alta, olvidé la clave, enlace inválido, nueva contraseña con confirmación, correo y cerrar sesión. | `account`, `audit`. **Recuperado** mostrar u ocultar cada campo sin perder su contenido ni enviar el formulario. |
| `screens/settings_screen.dart`, `appearance_screen.dart`, `info_screen.dart` | `account/Settings`, `AccountPages`, `account/display`. Volver, cuenta, tema, color, columnas, barra flotante, carátulas, localización de tiendas, fuente de tiempos, créditos y versión. | `account`, `polish`, `revision`. Modo negro opcional, oscuro gris predeterminado con el sistema. |
| `screens/settings/home_appearance_screen.dart`, `info_tab_appearance_screen.dart`, `widgets/reorderable_sections_editor.dart` | `account/Settings`, `ui/DragHandle`, `data/settingsModel`. Visibilidad, orden, plazos de ofertas y cuentas atrás. Persistencia por cuenta, conflicto entre pestañas, cambios pendientes y reconexión. | `audit`, `account`. **Recuperados** arrastre y teclado en las dos listas, y restauración conjunta de orden y visibilidad en Información. |
| `screens/design/`, `widgets/design/`, `theme/` | `design/Guide`, `ui/`. Fundamentos, navegación, superficies, botones, entradas, selección, mensajes, estados de carga y error. | `guide`, `revision`. La guía se conserva detrás del control de cuenta de prueba. El vaciado de cuenta es solo de desarrollo y no se ejecutó. |

### Inicio, Explorar y juego

| Origen Flutter | Web y comportamientos contrastados | Evidencia y observación |
|---|---|---|
| `screens/home/hero_showcase.dart` y `widgets/hero_backdrop_carousel.dart` | `catalog/Home` y `Showcase`. Invitado, iniciar sesión, usuario sin partidas, partida en curso, pausa, fondo progresivo, navegación entre juegos, abrir ficha y editar la partida. | `catalog`, `revision`, `polish`. El invitado recibe fondos automáticos sin barras ni controles. |
| `home_screen.dart`, `anticipated_games_section.dart`, `horizontal_game_row.dart` | Secciones independientes, navegación de carrusel, favoritos próximos, tiempo restante, actividad de Stash, refresco, error aislado y reintento. | `catalog`, `audit`. **Recuperado** leer una reseña completa de Stash desde Inicio y entrar en el juego. |
| `screens/library/search_screen.dart`, `group_games_screen.dart` | `catalog/Explore`, `queries` y `GameGrid`. Entrada por título y alias, números romanos, consulta diferida y cancelación, populares, paginación, carga fallida, selector de juego, retorno a la pestaña, estudio, editor, saga y franquicia. | `catalog`, `sidebar`. Carga progresiva y rejilla virtual a partir de 35 juegos. |
| `filter_screen.dart` y `filter_option_screen.dart` | `catalog/FilterChoices`, `Explore`, `library/Library`. Plataforma por familias, género, tema, modo, perspectiva, categoría, sentido y orden. Limpiar, aplicar y recuperar la URL. | `catalog`, `audit`, `library`. **Recuperado** borrar una categoría. Los controles se crean al primer despliegue. En WebKit se reconcilian los valores al navegar por el historial. |
| `widgets/explore_bundle_row.dart` y `screens/bundles/bundle_details_screen.dart` | `catalog/CatalogUI` y `Bundle`. Previsualización, enlace de tienda, tiempo restante, aviso por nombre, niveles y precios, fecha final, oferta caducada y juego con identificador alternativo. | `catalog`, `revision`, `audit`. **Recuperado** ir a la tienda sin abrir antes el detalle. Se valida el destino del enlace sin comprar ni abrir el sitio externo. |
| `game_details_screen.dart` y `game_details/game_hero_section.dart` | `catalog/Detail` y `library/ReviewEditor`. Portada, cambio de fondo, estado de la última partida, estudio, distribuidora, fecha, juego original, elegir otro, nueva reseña, modificar, borrar y retirar de biblioteca con confirmación. | `catalog`, `revision`, `library`, `parity`. Las acciones del menú de Flutter se reparten entre el gestor de partidas y las acciones directas. |
| `game_info_tab.dart` y `game_details_controller.dart` | `catalog/DetailInfo`, `detailRepository`. Saga, franquicias, género, tema, sistemas, notas de crítica y usuarios, comunidad Stash, sinopsis, tiempo y motor. Datos parciales, caché y actualización. | `catalog`, `audit`. Se contrastó IGDB y Duración de en código. Las respuestas en vivo quedan fuera de esta prueba. |
| `game_media_tab.dart`, `game_links_tab.dart`, `game_related_tab.dart` y `full_screen_gallery.dart` | `catalog/Detail`, `ui/Gallery`. Selector Todo, Capturas, Tráilers e Ilustraciones, visor, anterior y siguiente, zoom, arrastre, cierre, tiendas y enlaces externos, versiones y juegos relacionados. | `catalog`, `parity`, `guide`. Miniaturas recuperadas el 20 de diciembre. |
| `game_reviews_card.dart`, `game_stash_tab.dart` y panel de amigos de `game_hero_section.dart` | `catalog/Detail` y `detailRepository`. Mis reseñas, fotos, editar y eliminar, autor, fecha y nota externa. Quién lo tiene, búsqueda entre diez actividades y caso sin reseña asociada. | `parity`, `audit`. **Recuperados** avatar externo si existe y expansión de cinco en cinco dentro del máximo original de 20. Se evita interpretar un identificador de Stash como reseña de Corpus. |

### Reseñas, biblioteca y colecciones

| Origen Flutter | Web y comportamientos contrastados | Evidencia y observación |
|---|---|---|
| `screens/library/review_modal.dart` y `review_modal_widgets.dart` | `library/ReviewEditor`, `ReviewFields`, `reviewModel`. Selección inicial, cambio de estado, jugando, pausa, sin fin, terminado, historia, extras, platino, abandono, por jugar y wishlist. Progreso, horas, plataforma, rejugada y número. | `revision`, `library` y unitarias de biblioteca. Se comprueba también la conservación del borrador al cambiar de estado. |
| Mismo formulario y `repositories/review_repository.dart` | Nota global, jugabilidad, narrativa, banda sonora y gráficos. Comentario, compañeros, adjuntar hasta cuatro fotos y retirar nuevas o existentes. Confirmación de borrado, permisos, conflicto al guardar y compensación de subida fallida. | `library`, `parity`, `polish`. Imágenes procesadas en el cliente. No se eliminaron objetos de cuentas reales. |
| Fechas del modal, diario y última partida | `reviewModel`, `reviewRepository` y `Profile`. Fecha manual prioritaria, conservar la hora al mantener el día, edición sin cambio de estado, fecha actual al cambiarlo, restauración del estado original y día local. Inicio y fin opcionales y ordenados, vacíos en Por jugar y Wishlist. | `tests/unit/library.test.ts`, `tests/unit/parity.test.ts` y `library`. Separar fecha del feed, fecha efectiva del diario y fin o creación para la última partida de biblioteca. |
| `screens/my_games/my_games_screen.dart`, `games_tab.dart` y `profile_games_grid_tab.dart` | `library/Library`, `catalog/GameGrid` y `CoverMarks`. En curso, Por jugar y Wishlist separados, biblioteca, estado, nombre, plataforma, géneros, temas, modos, perspectiva, categoría y orden inverso. Insignias de nota, edición y subestado. | `library`, `revision`, `audit`. **Corregido** el filtro Platino podía esperar indefinidamente una consulta deshabilitada cuando solo había estados ya resueltos. |
| `screens/my_games/groups_tab.dart`, `group_detail_screen.dart`, formulario y selector | `library/Groups`, `LibraryPicker` y `collections`. Crear, editar, borrar, confirmar, descripción, portada, lista clasificada nueva o histórica, añadir varios juegos, quitar y ordenar por arrastre, botones o teclado. | `library`, `parity`, `audit`. **Recuperados** búsqueda por nombre o descripción en la lista y por título dentro de una colección, con la posición real de cada resultado. |
| `screens/my_games/collection_tab.dart`, `profile/widgets/shelf_game_box.dart` y selectores de plataforma | `library/Shelf`, `ShelfPicker` y `shelfModel`. Vista de lomos o carátulas, filtros con recuento, compatibilidad, sugerencias por reseña y Steam, ocultar ediciones existentes, selección total, ninguna o por juego. | `library`, `parity`, `audit`. **Recuperados** búsqueda, filtro de plataforma, toque del lomo para abrir el juego, pulsación larga para editar varias ediciones y alternativa mediante lápiz. El cambio rápido de una edición sigue disponible. |
| `screens/library/library_screen.dart` y `screens/profile/collection_shelf_screen.dart` | La primera clase carece de llamadas de creación en el cliente de referencia. La segunda es la ruta de desarrollo `/private/collection`, protegida por `kDebugMode` en `routes/corpus_router.dart:469`. | Se auditó la estantería activa desde Mis juegos. No se añade una entrada pública a estas dos pantallas. |

### Actividad, amigos y avisos

| Origen Flutter | Web y comportamientos contrastados | Evidencia y observación |
|---|---|---|
| `screens/activity/activity_screen.dart` y controlador | `social/Feed`, `activity`, `PostCard` y `model`. Amigos, avisos, refresco táctil, recarga, paginación por fecha e ID, agrupación por publicación, estado anterior, logros, compañeros, juegos y fotos. | `social`, `revision`, `social-navigation`. **Ajustado** el límite de ocho entradas por grupo en vista previa. El detalle conserva la lista completa. |
| `activity_story_controller.dart`, `activity_story_viewer.dart` y `widgets/story_*` | `social/Stories` y `StorySlide`. Franja de siete días, prioridad de pendientes, jugando y en línea. Pulsación larga para perfil, historial de vistas, segmentos de diez segundos, pausa, teclado, enlaces, reacción y respuesta. | `parity`, `polish`, `social-input`, `social-navigation`. **Recuperados** cierre hacia abajo y salto entre amigos. Al avanzar se elige la primera historia pendiente del amigo. Al retroceder se va a la última del anterior. |
| `review_details_screen.dart` y `grouped_post_details_screen.dart` | `social/Feed`, `Thread` y `library/ReviewToolbar`. Volver, abrir autor o ficha, detalle de grupo, editar y borrar solo como propietario, cancelar y confirmar, Me gusta, contador, foco de comentarios e hilo histórico. | `social`, `polish`, `parity`. Los avisos de un estado previo conservan su propio destino aunque la reseña actual cambie. |
| `widgets/comment_composer.dart`, `comment_thread_section.dart`, `post_action_bar.dart` | `social/Composer`, `Thread` e `interactions`. Responder, cancelar, mención, citar y retirar un juego, adjuntar y retirar una foto, publicación, borrado y salto al comentario indicado. | `social` y `social-input`. **Recuperados** 500 caracteres en comentarios e historias e Intro en escritorio. Mayús+Intro, composición de texto y escritura en pantalla estrecha se prueban por separado. |
| `screens/social/friends_screen.dart`, `user_friends_screen.dart` y `widgets/friendship_button.dart` | `social/Friends`. Mis amigos, lista de otro usuario, buscar por usuario, invitar, recibidas, enviadas, aceptar, rechazar, cancelar, eliminar con confirmación, abrir perfil, actualización y errores. | `social` y `parity`. Dos cuentas simuladas y eventos de suscripción. |
| `screens/social/notifications_feed_screen.dart` | `social/Notices` y `sync`. Entrar, recoger identificadores pendientes incluso de otras páginas, marcar, mantener resaltado durante la visita, nuevos eventos, paginar y abrir destino. | `social`, `parity`, `social-navigation`. **Corregida** la carrera entre la recarga tras marcar y la petición de la siguiente página. Se simula una respuesta retrasada de la escritura. |
| `screens/settings/notifications_screen.dart` y `services/notification_service.dart` | `platform/PushSettings`, `push`, `webPush` y trabajador de servicio. Siete preferencias, permiso, aviso de prueba, token de dispositivo, cuenta revocada, deduplicación, clic y destino. | `social`, `pwa` y unitarias de plataforma. El registro simulado no prueba entrega real. |

### Perfil y progresión

| Origen Flutter | Web y comportamientos contrastados | Evidencia y observación |
|---|---|---|
| `screens/profile/profile_screen.dart`, controlador, cabeceras y estadísticas | `library/Profile`, `ProfileOverview`. Perfiles propio y ajeno, portada, historia del avatar, nombre, usuario, biografía, amigos, petición, ajustes, nivel, plataformas y actividad. | `library`, `revision`, `polish`. Se comprueba el círculo de historia, la ausencia de desplazamiento al cargar y la elevación de carátulas. |
| `profile_giant_stats.dart`, `profile_games_overview.dart`, `profile_ratings_histogram.dart` y `genre_radar_section.dart` | Totales por estado, acceso a cada filtro, ver todo, juegos por estado, histograma de última nota por juego y géneros favoritos. | `library`, `parity`. La vista de géneros por recuento se mantiene por petición del propietario. |
| `edit_profile_screen.dart`, `hall_of_fame_selector_screen.dart` y `profile_hall_of_fame.dart` | `library/ProfileEdit`, `FavoritePlatforms` y `HallOfFame`. Elegir avatar y banner, nombre y usuario, validación, biografía, elegir y ordenar plataformas, buscar, cambiar o vaciar posiciones, favorito destacado y guardar. | `library`, `parity`. El cambio de correo se encuentra en Cuenta dentro de Ajustes. |
| `profile_journal_tab.dart` y `profile_reviews_tab.dart` | `library/Profile`. Buscar por juego, filtrar diario por año, fecha efectiva, plataforma, rejugada, fotos, nota, reacciones, ficha y detalle de reseña. | `library`, `parity`. Las vistas de otras personas conservan la protección de acciones de propietario. |
| `currently_playing_badge.dart` | `library/Playing`. Reacción a cambios de presencia y juego de Steam, resolución por identificador, abrir ficha y ocultación al terminar. | `parity`. Se inyectaron cambios de presencia simulados. |
| `achievements_screen.dart`, `profile_achievements_tab.dart`, `achievement_games_screen.dart` y `achievement_toast.dart` | `library/Achievements`, `SagaTrophy`, `Unlock`, `workers/sagas.worker`. Nivel y XP, ayuda, búsqueda, rareza, trofeo, progreso, saga, prioridad de completados, ficha, desbloqueos consecutivos y vuelta. | `parity`, `library` y pruebas unitarias. Distinguir la visualización local de la concesión del logro en servidor. |

### Importaciones, integraciones y plataforma

| Origen Flutter | Web y comportamientos contrastados | Evidencia y observación |
|---|---|---|
| `settings/integrations_screen.dart`, `services/import_service.dart` y conversor de Stash | `imports/Imports`, `parser`, `parse.worker`, `match`. Instrucciones, CSV, JSON, HAR, forma inválida, tamaño, coincidencias IGDB, cancelación y red interrumpida. | `imports` y unitarias de importación. En esta ejecución se emplearon ficheros simulados. |
| `settings/import_preview_screen.dart` | `imports/Preview`, `save` y editor de reseña. Buscar, filtrar por estado o coincidencia, corregir el candidato, editar antes de guardar, escoger, revisar progreso, cancelar, reintentar y reimportar. | `imports`. El fichero de rendimiento contiene 1.000 entradas y se detiene en la vista previa. |
| `settings/steam_import_setup_screen.dart` y `steam_import_progress_screen.dart` | `imports/steam`, `Imports` y `useImport`. Vincular por URL o ID, cuenta privada, mínimo de 0 a 50 horas con pasos de 0,5, atajos, lotes, progreso, reanudación, juego sin IGDB y desvinculación. | `imports`. Vinculación y cambios externos simulados. |
| Arranque, enlaces y avisos nativos | `platform/pwa`, `Install`, `firebase-messaging-sw` y `android`. Instalación, precarga pública, sin conexión, navegación profunda, cierre de sesión, actualización aplazada durante la importación y permisos. | `pwa`, `account` y unitarias de plataforma. La comprobación de Android 16 del 17 de diciembre es anterior a estos cambios y se documenta en [el registro](MIGRATION_TRACKER.md). |

### Contraste de acceso a datos

Se compararon los nombres literales usados en `lib/` y `src/` y se revisaron las llamadas que pasan por adaptadores. Se localizaron los ocho nombres RPC, nueve funciones y 27 nombres de tabla, vista o almacenamiento. La coincidencia de nombres no valida permisos, cardinalidad, parámetros ni efectos reales.

- **RPC**. `get_post_stats`, `get_review_post_stats`, `get_unread_activity_summary`, `mark_activity_read`, `get_unread_notifications_count`, `mark_all_notifications_read`, `mark_notification_read` y `current_post_for_review`. La web cuenta además con `ensure_review_post` para la primera interacción en una reseña sin publicación.
- **Funciones**. `igdb-proxy`, `resolve-steam-id`, `steam-library-import`, `fetch-stash-reviews`, `fetch-stash-game-stats`, `get-metacritic-score`, `fetch-duracionde-time`, `send-test-notification` y `send-push-notification`. El cliente web usa tanto el adaptador de funciones como llamadas directas del SDK.
- **Datos**. `achievements`, `users`, `user_achievements`, `reviews`, `user_games`, `activity_feed`, `friendships`, `review_comments`, `review_likes`, `story_views`, `user_game_platforms`, `games`, `game_groups`, `game_group_items`, `stash_community_reviews`, `active_bundles`, `notifications`, `notification_preferences`, `hall_of_fame`, `feed_posts`, `stash_sync_metadata`, `stash_game_stats`, `push_tokens`, `client_error_log`, `user_settings` y `v_friend_pairs`. `user_uploads` se gestiona desde el adaptador de imágenes de la biblioteca.
- **Límites relevantes**. Se revisaron las diez actividades para localizar una reseña de amigo, el tope de 200 reseñas propias en ficha, 20 reseñas externas en Comunidad y la ventana de historias de siete días. La biblioteca grande se consulta de 500 en 500. Los avisos y la actividad usan páginas de 30. La presencia de un límite no garantiza que cuentas por encima de ese volumen queden representadas por completo.

## Decisiones de producto respetadas

Se mantienen el diseño actual, el lateral de escritorio con atajos, la navegación inferior de móvil, el modo negro adicional, los títulos de mosaico opcionales y ocultos inicialmente, el fondo de invitado sin controles, el día local elegido, la guía para cuentas de prueba y la distinción entre colecciones abiertas a toda la biblioteca y nuevas altas en estantería solo para juegos terminados o platinados. Quedan fuera del alcance los Style Packs, `addons/`, `.corpuspack` y Liquid Glass, retirados por el propietario.

## Rendimiento medido el 17 de diciembre

La referencia usa el cliente `bbbab37` antes de los cambios. La columna intermedia de cada recorrido corresponde al primer ajuste de filtros y rejilla. La última recoge la compilación final. Se ejecutó `tests/performance/flows.spec.ts` con un único trabajador, tres repeticiones por versión y motor en este equipo y la misma simulación local. Cada cifra es una mediana. En el retorno a biblioteca cada ejecución calcula primero la mediana de cinco vueltas. Los valores temporales son sensibles a la carga del equipo y a las esperas del controlador.

- La prueba añade 1.200 juegos al de la cuenta simulada, comprueba los desplazamientos de página 0, 500 y 1.000, recorre 90 fotogramas y filtra por título hasta obtener 100 resultados. Las portadas sintéticas no simulan el coste de descargar arte real.
- Se retrasa la construcción del panel de filtros de Explorar y de la biblioteca hasta que se despliega. La búsqueda cerrada conserva los parámetros del enlace. La prueba exige cero casillas ocultas antes del primer despliegue. Los títulos normalizados, las opciones, las insignias y el historial de partidas se reutilizan mientras sean válidos. La rejilla prepara dos filas adicionales por lado en lugar de tres.
- En la importación se prepara un fichero de 26.214.399 bytes dentro de la página, sin medir la transferencia desde Playwright. La medición termina cuando se pueden revisar las 1.000 entradas. Se comprueba que haya menos de 45 filas simultáneas. No se mide la escritura en servidor.

| Magnitud | Chromium · antes → ajuste → final | WebKit móvil · antes → ajuste → final |
|---|---|---|
| Primera biblioteca (ms) | 626 → 603 → 609 | 1243 → 1252 → 812 |
| Vuelta a la biblioteca (ms) | 96 → 94 → 79 | 202 → 177 → 116 |
| Casillas ocultas de biblioteca | 5 → 0 → 0 | 5 → 0 → 0 |
| Máximo de tarjetas montadas | 66 → 54 → 54 | 33 → 27 → 27 |
| Intervalo entre fotogramas p95 (ms) | 16,7 → 16,8 → 16,7 | 48 → 49 → 46 |
| Filtrar 1.201 juegos (ms) | 52 → 41 → 33 | 88 → 82 → 76 |
| Casillas ocultas de Explorar | 103 → 0 → 0 | 103 → 0 → 0 |
| Abrir Explorar (ms) | 301 → 286 → 211 | 429 → 393 → 313 |
| Resolver búsqueda (ms) | 162 → 157 → 133 | 442 → 379 → 333 |
| Actividad con espera de Playwright (ms) | 561 → 632 → 438 | 716 → 1218 → 591 |
| Vista previa de 25 MiB menos 1 byte (ms) | 269 → 271 → 243 | 395 → 380 → 339 |

**Lectura de los resultados.** El cambio más estable fue el trabajo evitado. En todas las repeticiones se montaron un 18,2 % menos de tarjetas, y se eliminaron 103 casillas iniciales en Explorar y cinco en esta biblioteca de prueba. En el caso de la importación no hubo cambios en el analizador. La variación de su tiempo entre tandas es una razón adicional para no atribuir al código todas las diferencias de latencia. Chromium cumplió el objetivo de 20 ms por fotograma. WebKit móvil permaneció por encima. Ninguna de estas medidas representa una prueba física del dispositivo.

**Control adicional de Actividad.** El salto de 716 a 1.218 ms en la primera comparación motivó una prueba aparte. Se sirvieron las dos compilaciones desde dos puertos locales y se alternó el orden de entrada seis veces por versión y motor. Un observador del DOM registró el primer `requestAnimationFrame` después de aparecer el texto de la publicación de prueba. La mediana cambió de 311 a 323 ms en Chromium y de 544,5 a 546 ms en WebKit. El último valor se mide dentro de la página y el recorrido general mide hasta que Playwright observa el texto. No se reprodujo el salto grande ni se demostró una aceleración específica de Actividad.

**Repetición local.** Para la prueba del cliente actual usar `npm run pretest:e2e` y después `npx playwright test --config tests/performance/playwright.config.ts --project=chromium --project=webkit-mobile --repeat-each=3 --reporter=line`. Para comparar con `bbbab37` hay que usar la misma instrumentación, omitiendo solo las nuevas aserciones de cero casillas ocultas al medir la versión anterior. Los tiempos se muestran en consola. El inventario HTML conserva las tres muestras ordenadas por motor para cada métrica.

## Verificación y límites de la prueba del 17 de diciembre

- `npm run typecheck`, `npm run lint`, `npm test`, `npm run build` y `npm run verify:build` pasaron. Hay 68 pruebas unitarias en 10 archivos. La entrada pesa 113.690 bytes gzip frente a los 113.605 de la verificación anterior. El trabajador de servicio mantiene siete recursos de precarga.
- Tras `npm run pretest:e2e` se ejecutó Playwright con Chromium de escritorio y WebKit móvil. Se programaron 108 escenarios por motor. De 216 combinaciones, 211 pasaron en el recorrido general, tres necesitaron repetición y dos se omitieron por ser simulaciones de avisos exclusivas de Chromium. Las tres pendientes pasaron al repetirlas. El resultado consolidado es de 214 combinaciones superadas y dos omitidas.
- En ambos motores la prueba nueva de Platino encontró la casilla de PC marcada bajo el nombre accesible «PC ✓». Se cambió el localizador de la prueba para usar la etiqueta estable. En Chromium la actualización de la PWA superó una vez el tiempo de espera del evento de carga. No se reprodujo ese fallo en solitario y no se atribuye una causa sin evidencia. Se repitieron ambos escenarios con un solo trabajador, tres veces en cada motor, y pasaron las 12 ejecuciones. El inventario indica los casos que necesitaron repetición.
- La verificación física de dispositivos y los servicios externos quedan abiertos. No hubo escrituras en cuentas reales, cambios de esquema, publicación ni alteraciones del cliente Flutter original.

## Rendimiento y regresión del 20 de diciembre

Se repitió la prueba de 1.201 juegos con los mismos motores y datos en `fbd05f9` y después de las correcciones. La rejilla ahora estima la altura de las filas con la mediana de las primeras que se muestran. Recalcula la muestra al cambiar el ancho, las columnas o la preferencia de títulos. TanStack Virtual actualiza la altura y las posiciones en el DOM y reserva espacio antes de que el enrutador restaure el desplazamiento.

La nueva prueba `tests/performance/scroll.spec.ts` compara tres recorridos de 5.850 píxeles. Uno tiene juegos sin imágenes, otro reutiliza una imagen de prueba local y el tercero utiliza una página estática con un degradado. El control mide el intervalo de fotogramas del navegador bajo esas condiciones. No estima el rendimiento de Safari en un teléfono. Tampoco se mide la descarga ni la decodificación de cientos de recursos diferentes.

En las dos pasadas de diagnóstico anteriores al cambio, la altura calculada se redujo 1.219 px en Chromium y 1.262 px en WebKit sin carátulas. Al usar carátulas se redujo 2.074 y 2.312 px respectivamente. En ambos casos se habían recorrido solo 90 fotogramas. La prueba comprueba ahora que la diferencia absoluta sea inferior a 150 px en esta muestra uniforme y que se mantengan filas visibles después de cambiar de ancho.

Para repetir ambas pruebas se ejecuta `npm run pretest:e2e` y después `npx playwright test --config tests/performance/playwright.config.ts --project=chromium --project=webkit-mobile --repeat-each=3 --reporter=line`. Los tiempos siguientes son medianas de tres repeticiones por motor. Las mediciones de apertura y vuelta incluyen variabilidad del equipo y del navegador.

| Prueba original de 1.201 juegos | Chromium · antes → después | WebKit móvil · antes → después |
|---|---:|---:|
| Primera apertura hasta que Playwright observa el recuento | 598 → 591 ms | 878 → 1.218 ms |
| Volver a la biblioteca | 92 → 89 ms | 117 → 131 ms |
| Intervalo entre fotogramas p95 | 16,7 → 16,8 ms | 47 → 32 ms |
| Máximo de tarjetas montadas | 54 → 54 | 27 → 27 |
| Filtrar la biblioteca | 46 → 45 ms | 70 → 76 ms |
| Abrir Explorar | 229 → 202 ms | 335 → 333 ms |
| Resolver la búsqueda | 141 → 128 ms | 329 → 329 ms |

| Nueva prueba de desplazamiento · versión final | Chromium · p50 / p95 | WebKit móvil · p50 / p95 |
|---|---:|---:|
| Títulos sin carátulas | 16,7 / 16,7 ms | 30 / 32 ms |
| Carátulas locales | 16,7 / 16,7 ms | 16 / 46 ms |
| Control estático | 16,7 / 16,8 ms | 18 / 21 ms |

Las doce ejecuciones de rendimiento pasaron. En todas las muestras finales de desplazamiento la altura de la página varió 0 px. El intervalo p95 del recorrido original bajó un 32 % en WebKit. Con imágenes sigue habiendo fotogramas lentos. El objetivo de 20 ms queda abierto. La referencia estática ayuda a dimensionar el coste del entorno de prueba.

### Comprobación de apertura en WebKit

La diferencia de 340 ms en la primera apertura motivó una prueba adicional. Se sirvieron dos compilaciones locales del mismo cliente, sustituyendo únicamente `GameGrid.tsx` por la versión de `fbd05f9` en la de referencia. Se alternó el orden de las dos versiones en seis parejas, con un contexto nuevo por apertura. Un observador del DOM registró el primer `requestAnimationFrame` después de que apareciera el enlace de una tarjeta. Se midieron también tres vueltas desde Estantería en cada contexto.

La mediana de la primera tarjeta pasó de 764,5 a 801,5 ms y la de las vueltas de 48 a 48,5 ms. La diferencia inicial fue de 37 ms en esta prueba. Los intervalos de las dos versiones se solapan y seis muestras por versión no permiten aislar una penalización estable. La espera externa hasta el recuento osciló entre 740 y 1.246 ms en la referencia y entre 737 y 1.228 ms en la versión final. La mejora observada corresponde al desplazamiento. Queda por comprobar el coste de entrada en Safari instalado.

### Verificación del cliente

La primera ejecución encontró una regresión al volver a Explorar en ambos motores. La lista se montaba con altura cero mientras el navegador intentaba restablecer la posición. Se reservó espacio antes de la primera medición y se comprobó la vuelta a 700 px. Al repetir el caso en WebKit se detectó además que la restauración tardía del formulario podía sobrescribir una búsqueda recién escrita. La prueba `audit` introduce texto entre el cambio del historial y el siguiente fotograma para cubrir esa carrera.

La repetición completa con `npx playwright test --project=chromium --project=webkit-mobile --workers=3` terminó con 232 casos superados y dos omitidos entre 234 combinaciones. Las omisiones corresponden a inyección de eventos del trabajador y simulación de PushManager y FCM, exclusivas de Chromium. También se revisaron las capturas locales de los diálogos de género, las colecciones y Medios en los dos tamaños. Pasaron TypeScript, ESLint, 68 pruebas unitarias, compilación y verificación de producción. La entrada pesa 112.262 bytes gzip y se precargan siete recursos.
