# Corpus · Índice de controles de Flutter

Referencia `dc37f8b` · 17 de diciembre de 2026 · [Resultados y diferencias](PARITY_AUDIT.md).

El índice enlaza las declaraciones de las 95 unidades de pantallas y 48 de widgets. Agrupa las líneas por evento dentro de cada archivo. Las referencias a TypeScript indican los módulos relacionados con el área. Un mismo control puede delegar en varias funciones, generar varias opciones o no estar visible. Una celda sin eventos indica que el analizador no encontró argumentos de este tipo en esa unidad.

Los resultados de ejecución se consultan por separado en la matriz. Esta lista es una instantánea del código de origen. Se conserva aunque el informe interactivo local no acompañe al repositorio.

## Diagnóstico

Ruta privada de desarrollo o pantalla sin llamadores en Flutter. El vaciado web se limita a desarrollo.

Componentes web relacionados · [DebugClear](src/features/library/DebugClear.tsx)

| Archivo original | Eventos y líneas |
|---|---|
| [screens/library/library_screen.dart](lib/screens/library/library_screen.dart) | `actions` [107](lib/screens/library/library_screen.dart#L107) · `onPressed` [110](lib/screens/library/library_screen.dart#L110), [118](lib/screens/library/library_screen.dart#L118), [203](lib/screens/library/library_screen.dart#L203) · `itemBuilder` [189](lib/screens/library/library_screen.dart#L189) · `onReturn` [196](lib/screens/library/library_screen.dart#L196) |
| [screens/profile/collection_shelf_screen.dart](lib/screens/profile/collection_shelf_screen.dart) | `onPressed` [55](lib/screens/profile/collection_shelf_screen.dart#L55), [62](lib/screens/profile/collection_shelf_screen.dart#L62) · `actions` [58](lib/screens/profile/collection_shelf_screen.dart#L58) · `onBulkAdd` [75](lib/screens/profile/collection_shelf_screen.dart#L75) · `onAddGame` [76](lib/screens/profile/collection_shelf_screen.dart#L76) · `onRefresh` [105](lib/screens/profile/collection_shelf_screen.dart#L105) · `onLoadingChanged` [114](lib/screens/profile/collection_shelf_screen.dart#L114) |

## Guía de diseño

La guía web se mantiene para cuentas de prueba. Componentes reutilizados por toda la aplicación.

Componentes web relacionados · [Controls](src/features/design/Controls.tsx) · [Feedback](src/features/design/Feedback.tsx) · [Foundations](src/features/design/Foundations.tsx) · [Guide](src/features/design/Guide.tsx) · [Navigation](src/features/design/Navigation.tsx) · [Surfaces](src/features/design/Surfaces.tsx)

| Archivo original | Eventos y líneas |
|---|---|
| [screens/design/design_screen.dart](lib/screens/design/design_screen.dart) | `onPressed` [56](lib/screens/design/design_screen.dart#L56) · `onChanged` [75](lib/screens/design/design_screen.dart#L75) |
| [screens/design/sections/design_buttons_section.dart](lib/screens/design/sections/design_buttons_section.dart) | `onPressed` [27](lib/screens/design/sections/design_buttons_section.dart#L27), [35](lib/screens/design/sections/design_buttons_section.dart#L35), [43](lib/screens/design/sections/design_buttons_section.dart#L43), [51](lib/screens/design/sections/design_buttons_section.dart#L51), [59](lib/screens/design/sections/design_buttons_section.dart#L59), [67](lib/screens/design/sections/design_buttons_section.dart#L67), [73](lib/screens/design/sections/design_buttons_section.dart#L73), [89](lib/screens/design/sections/design_buttons_section.dart#L89), [96](lib/screens/design/sections/design_buttons_section.dart#L96), [106](lib/screens/design/sections/design_buttons_section.dart#L106), [122](lib/screens/design/sections/design_buttons_section.dart#L122), [139](lib/screens/design/sections/design_buttons_section.dart#L139), [147](lib/screens/design/sections/design_buttons_section.dart#L147), [152](lib/screens/design/sections/design_buttons_section.dart#L152) |
| [screens/design/sections/design_feedback_section.dart](lib/screens/design/sections/design_feedback_section.dart) | `onPressed` [30](lib/screens/design/sections/design_feedback_section.dart#L30), [39](lib/screens/design/sections/design_feedback_section.dart#L39), [49](lib/screens/design/sections/design_feedback_section.dart#L49), [69](lib/screens/design/sections/design_feedback_section.dart#L69), [79](lib/screens/design/sections/design_feedback_section.dart#L79), [91](lib/screens/design/sections/design_feedback_section.dart#L91) · `onAction` [118](lib/screens/design/sections/design_feedback_section.dart#L118) |
| [screens/design/sections/design_foundations_section.dart](lib/screens/design/sections/design_foundations_section.dart) | Sin argumentos de interacción detectados |
| [screens/design/sections/design_inputs_section.dart](lib/screens/design/sections/design_inputs_section.dart) | `onSuffixTap` [51](lib/screens/design/sections/design_inputs_section.dart#L51) |
| [screens/design/sections/design_navigation_section.dart](lib/screens/design/sections/design_navigation_section.dart) | `onChanged` [30](lib/screens/design/sections/design_navigation_section.dart#L30) |
| [screens/design/sections/design_selection_section.dart](lib/screens/design/sections/design_selection_section.dart) | `onTap` [48](lib/screens/design/sections/design_selection_section.dart#L48), [61](lib/screens/design/sections/design_selection_section.dart#L61), [68](lib/screens/design/sections/design_selection_section.dart#L68), [75](lib/screens/design/sections/design_selection_section.dart#L75) · `onChanged` [99](lib/screens/design/sections/design_selection_section.dart#L99), [114](lib/screens/design/sections/design_selection_section.dart#L114), [130](lib/screens/design/sections/design_selection_section.dart#L130), [144](lib/screens/design/sections/design_selection_section.dart#L144) |
| [screens/design/sections/design_surfaces_section.dart](lib/screens/design/sections/design_surfaces_section.dart) | `onTap` [52](lib/screens/design/sections/design_surfaces_section.dart#L52), [61](lib/screens/design/sections/design_surfaces_section.dart#L61) |
| [widgets/design/corpus_badge.dart](lib/widgets/design/corpus_badge.dart) | Sin argumentos de interacción detectados |
| [widgets/design/corpus_button.dart](lib/widgets/design/corpus_button.dart) | `onEnter` [128](lib/widgets/design/corpus_button.dart#L128) · `onExit` [129](lib/widgets/design/corpus_button.dart#L129) · `onTapDown` [139](lib/widgets/design/corpus_button.dart#L139) · `onTapUp` [140](lib/widgets/design/corpus_button.dart#L140) · `onTapCancel` [141](lib/widgets/design/corpus_button.dart#L141) · `onTap` [142](lib/widgets/design/corpus_button.dart#L142) |
| [widgets/design/corpus_card.dart](lib/widgets/design/corpus_card.dart) | `onTap` [34](lib/widgets/design/corpus_card.dart#L34), [70](lib/widgets/design/corpus_card.dart#L70) |
| [widgets/design/corpus_chip.dart](lib/widgets/design/corpus_chip.dart) | `onTap` [101](lib/widgets/design/corpus_chip.dart#L101) |
| [widgets/design/corpus_dialog.dart](lib/widgets/design/corpus_dialog.dart) | `actions` [70](lib/widgets/design/corpus_dialog.dart#L70) · `onPressed` [76](lib/widgets/design/corpus_dialog.dart#L76), [82](lib/widgets/design/corpus_dialog.dart#L82) |
| [widgets/design/corpus_dropdown.dart](lib/widgets/design/corpus_dropdown.dart) | `onChanged` [101](lib/widgets/design/corpus_dropdown.dart#L101) |
| [widgets/design/corpus_empty_state.dart](lib/widgets/design/corpus_empty_state.dart) | `onPressed` [61](lib/widgets/design/corpus_empty_state.dart#L61) |
| [widgets/design/corpus_icon_button.dart](lib/widgets/design/corpus_icon_button.dart) | `onEnter` [72](lib/widgets/design/corpus_icon_button.dart#L72) · `onExit` [73](lib/widgets/design/corpus_icon_button.dart#L73) · `onTap` [77](lib/widgets/design/corpus_icon_button.dart#L77) |
| [widgets/design/corpus_list_tile.dart](lib/widgets/design/corpus_list_tile.dart) | `onTap` [36](lib/widgets/design/corpus_list_tile.dart#L36) |
| [widgets/design/corpus_loading.dart](lib/widgets/design/corpus_loading.dart) | Sin argumentos de interacción detectados |
| [widgets/design/corpus_pointer.dart](lib/widgets/design/corpus_pointer.dart) | Sin argumentos de interacción detectados |
| [widgets/design/corpus_search_field.dart](lib/widgets/design/corpus_search_field.dart) | `onChanged` [79](lib/widgets/design/corpus_search_field.dart#L79) · `onSubmitted` [80](lib/widgets/design/corpus_search_field.dart#L80) · `onPressed` [94](lib/widgets/design/corpus_search_field.dart#L94) |
| [widgets/design/corpus_section.dart](lib/widgets/design/corpus_section.dart) | Sin argumentos de interacción detectados |
| [widgets/design/corpus_slider.dart](lib/widgets/design/corpus_slider.dart) | `onChanged` [67](lib/widgets/design/corpus_slider.dart#L67) |
| [widgets/design/corpus_snackbar.dart](lib/widgets/design/corpus_snackbar.dart) | Sin argumentos de interacción detectados |
| [widgets/design/corpus_switch.dart](lib/widgets/design/corpus_switch.dart) | `onChanged` [29](lib/widgets/design/corpus_switch.dart#L29) · `onTap` [40](lib/widgets/design/corpus_switch.dart#L40) |
| [widgets/design/corpus_tabs.dart](lib/widgets/design/corpus_tabs.dart) | `onChanged` [44](lib/widgets/design/corpus_tabs.dart#L44) · `onTap` [119](lib/widgets/design/corpus_tabs.dart#L119), [140](lib/widgets/design/corpus_tabs.dart#L140), [247](lib/widgets/design/corpus_tabs.dart#L247) · `onEnter` [244](lib/widgets/design/corpus_tabs.dart#L244) · `onExit` [245](lib/widgets/design/corpus_tabs.dart#L245) |
| [widgets/design/corpus_text_field.dart](lib/widgets/design/corpus_text_field.dart) | `onChanged` [65](lib/widgets/design/corpus_text_field.dart#L65), [145](lib/widgets/design/corpus_text_field.dart#L145) · `onSubmitted` [66](lib/widgets/design/corpus_text_field.dart#L66) · `onPressed` [79](lib/widgets/design/corpus_text_field.dart#L79) |
| [widgets/design/design_system.dart](lib/widgets/design/design_system.dart) | Sin argumentos de interacción detectados |

## Cuenta y sesión

Invitado, registro, contraseña, recuperación, correo, sesión y créditos.

Componentes web relacionados · [Startup](src/app/Startup.tsx) · [AccountLayout](src/features/account/AccountLayout.tsx) · [AccountPages](src/features/account/AccountPages.tsx)

| Archivo original | Eventos y líneas |
|---|---|
| [screens/auth/forgot_password_screen.dart](lib/screens/auth/forgot_password_screen.dart) | `onSubmitted` [132](lib/screens/auth/forgot_password_screen.dart#L132) · `onPressed` [141](lib/screens/auth/forgot_password_screen.dart#L141), [184](lib/screens/auth/forgot_password_screen.dart#L184) |
| [screens/auth/login_screen.dart](lib/screens/auth/login_screen.dart) | `onPressed` [166](lib/screens/auth/login_screen.dart#L166), [183](lib/screens/auth/login_screen.dart#L183), [199](lib/screens/auth/login_screen.dart#L199), [205](lib/screens/auth/login_screen.dart#L205) · `onSubmitted` [176](lib/screens/auth/login_screen.dart#L176) |
| [screens/auth/register_screen.dart](lib/screens/auth/register_screen.dart) | `onPressed` [205](lib/screens/auth/register_screen.dart#L205), [222](lib/screens/auth/register_screen.dart#L222) · `onSubmitted` [215](lib/screens/auth/register_screen.dart#L215) |
| [screens/auth/reset_password_screen.dart](lib/screens/auth/reset_password_screen.dart) | `onPressed` [128](lib/screens/auth/reset_password_screen.dart#L128), [149](lib/screens/auth/reset_password_screen.dart#L149), [157](lib/screens/auth/reset_password_screen.dart#L157) · `onSubmitted` [140](lib/screens/auth/reset_password_screen.dart#L140) |
| [screens/info_screen.dart](lib/screens/info_screen.dart) | `onTap` [105](lib/screens/info_screen.dart#L105), [126](lib/screens/info_screen.dart#L126), [203](lib/screens/info_screen.dart#L203) |
| [widgets/guest_login_prompt.dart](lib/widgets/guest_login_prompt.dart) | `onPressed` [57](lib/widgets/guest_login_prompt.dart#L57), [89](lib/widgets/guest_login_prompt.dart#L89) |

## Ajustes

Orden, visibilidad, preferencias locales y remotas. Avisos e importación tienen sus propios apartados.

Componentes web relacionados · [Settings](src/features/account/Settings.tsx)

| Archivo original | Eventos y líneas |
|---|---|
| [screens/appearance_screen.dart](lib/screens/appearance_screen.dart) | `onTap` [137](lib/screens/appearance_screen.dart#L137), [161](lib/screens/appearance_screen.dart#L161), [222](lib/screens/appearance_screen.dart#L222), [244](lib/screens/appearance_screen.dart#L244), [290](lib/screens/appearance_screen.dart#L290) · `onChanged` [390](lib/screens/appearance_screen.dart#L390) |
| [screens/settings/home_appearance_screen.dart](lib/screens/settings/home_appearance_screen.dart) | `onChanged` [104](lib/screens/settings/home_appearance_screen.dart#L104), [158](lib/screens/settings/home_appearance_screen.dart#L158) · `actions` [166](lib/screens/settings/home_appearance_screen.dart#L166) · `onPressed` [168](lib/screens/settings/home_appearance_screen.dart#L168), [172](lib/screens/settings/home_appearance_screen.dart#L172), [210](lib/screens/settings/home_appearance_screen.dart#L210), [218](lib/screens/settings/home_appearance_screen.dart#L218) · `onReorder` [203](lib/screens/settings/home_appearance_screen.dart#L203) · `onToggleVisibility` [204](lib/screens/settings/home_appearance_screen.dart#L204) |
| [screens/settings/info_tab_appearance_screen.dart](lib/screens/settings/info_tab_appearance_screen.dart) | `onPressed` [94](lib/screens/settings/info_tab_appearance_screen.dart#L94) · `onReorder` [110](lib/screens/settings/info_tab_appearance_screen.dart#L110) · `onToggleVisibility` [111](lib/screens/settings/info_tab_appearance_screen.dart#L111) |
| [screens/settings/widgets/reorderable_sections_editor.dart](lib/screens/settings/widgets/reorderable_sections_editor.dart) | `actions` [63](lib/screens/settings/widgets/reorderable_sections_editor.dart#L63), [75](lib/screens/settings/widgets/reorderable_sections_editor.dart#L75) · `onReorderItem` [101](lib/screens/settings/widgets/reorderable_sections_editor.dart#L101) · `itemBuilder` [112](lib/screens/settings/widgets/reorderable_sections_editor.dart#L112) · `onChanged` [160](lib/screens/settings/widgets/reorderable_sections_editor.dart#L160) |
| [screens/settings_screen.dart](lib/screens/settings_screen.dart) | `actions` [147](lib/screens/settings_screen.dart#L147) · `onPressed` [149](lib/screens/settings_screen.dart#L149), [157](lib/screens/settings_screen.dart#L157) · `onTap` [246](lib/screens/settings_screen.dart#L246), [268](lib/screens/settings_screen.dart#L268), [277](lib/screens/settings_screen.dart#L277), [287](lib/screens/settings_screen.dart#L287), [296](lib/screens/settings_screen.dart#L296), [391](lib/screens/settings_screen.dart#L391), [413](lib/screens/settings_screen.dart#L413), [459](lib/screens/settings_screen.dart#L459) · `onChanged` [345](lib/screens/settings_screen.dart#L345), [358](lib/screens/settings_screen.dart#L358) |

## Importación

Preparación de ficheros, Steam, progreso, revisión de coincidencias y escritura.

Componentes web relacionados · [Imports](src/features/imports/Imports.tsx) · [Preview](src/features/imports/Preview.tsx)

| Archivo original | Eventos y líneas |
|---|---|
| [screens/settings/import_preview_screen.dart](lib/screens/settings/import_preview_screen.dart) | `onProgress` [93](lib/screens/settings/import_preview_screen.dart#L93) · `onChanged` [187](lib/screens/settings/import_preview_screen.dart#L187), [223](lib/screens/settings/import_preview_screen.dart#L223) · `onPressed` [261](lib/screens/settings/import_preview_screen.dart#L261) · `itemBuilder` [291](lib/screens/settings/import_preview_screen.dart#L291), [344](lib/screens/settings/import_preview_screen.dart#L344), [374](lib/screens/settings/import_preview_screen.dart#L374), [457](lib/screens/settings/import_preview_screen.dart#L457) · `onTap` [306](lib/screens/settings/import_preview_screen.dart#L306), [400](lib/screens/settings/import_preview_screen.dart#L400) · `onSave` [496](lib/screens/settings/import_preview_screen.dart#L496) |
| [screens/settings/integrations_screen.dart](lib/screens/settings/integrations_screen.dart) | `actions` [289](lib/screens/settings/integrations_screen.dart#L289) · `onPressed` [291](lib/screens/settings/integrations_screen.dart#L291), [404](lib/screens/settings/integrations_screen.dart#L404), [461](lib/screens/settings/integrations_screen.dart#L461), [499](lib/screens/settings/integrations_screen.dart#L499), [517](lib/screens/settings/integrations_screen.dart#L517), [550](lib/screens/settings/integrations_screen.dart#L550), [581](lib/screens/settings/integrations_screen.dart#L581), [710](lib/screens/settings/integrations_screen.dart#L710) |
| [screens/settings/steam_import_progress_screen.dart](lib/screens/settings/steam_import_progress_screen.dart) | `onRecord` [54](lib/screens/settings/steam_import_progress_screen.dart#L54) · `onPressed` [242](lib/screens/settings/steam_import_progress_screen.dart#L242) |
| [screens/settings/steam_import_setup_screen.dart](lib/screens/settings/steam_import_setup_screen.dart) | `onPressed` [42](lib/screens/settings/steam_import_setup_screen.dart#L42), [100](lib/screens/settings/steam_import_setup_screen.dart#L100) · `onChanged` [81](lib/screens/settings/steam_import_setup_screen.dart#L81) · `onSelected` [90](lib/screens/settings/steam_import_setup_screen.dart#L90) |

## Avisos

Bandeja, marcado de lectura, ajustes, permisos y entrega. La entrega real requiere un dispositivo.

Componentes web relacionados · [Notices](src/features/social/Notices.tsx) · [PushSettings](src/platform/PushSettings.tsx)

| Archivo original | Eventos y líneas |
|---|---|
| [screens/settings/notifications_screen.dart](lib/screens/settings/notifications_screen.dart) | `actions` [168](lib/screens/settings/notifications_screen.dart#L168) · `onChanged` [211](lib/screens/settings/notifications_screen.dart#L211), [221](lib/screens/settings/notifications_screen.dart#L221), [231](lib/screens/settings/notifications_screen.dart#L231), [247](lib/screens/settings/notifications_screen.dart#L247), [255](lib/screens/settings/notifications_screen.dart#L255), [269](lib/screens/settings/notifications_screen.dart#L269), [279](lib/screens/settings/notifications_screen.dart#L279), [441](lib/screens/settings/notifications_screen.dart#L441) · `onPressed` [291](lib/screens/settings/notifications_screen.dart#L291), [339](lib/screens/settings/notifications_screen.dart#L339) |
| [screens/social/notifications_feed_screen.dart](lib/screens/social/notifications_feed_screen.dart) | `onTap` [311](lib/screens/social/notifications_feed_screen.dart#L311) · `onPressed` [420](lib/screens/social/notifications_feed_screen.dart#L420), [446](lib/screens/social/notifications_feed_screen.dart#L446), [469](lib/screens/social/notifications_feed_screen.dart#L469) · `itemBuilder` [493](lib/screens/social/notifications_feed_screen.dart#L493) |

## Amigos

Búsqueda, solicitudes, lista, perfiles ajenos y eliminación.

Componentes web relacionados · [Friends](src/features/social/Friends.tsx)

| Archivo original | Eventos y líneas |
|---|---|
| [screens/social/friends_screen.dart](lib/screens/social/friends_screen.dart) | `actions` [399](lib/screens/social/friends_screen.dart#L399) · `onPressed` [401](lib/screens/social/friends_screen.dart#L401), [405](lib/screens/social/friends_screen.dart#L405), [483](lib/screens/social/friends_screen.dart#L483), [558](lib/screens/social/friends_screen.dart#L558), [607](lib/screens/social/friends_screen.dart#L607), [683](lib/screens/social/friends_screen.dart#L683), [691](lib/screens/social/friends_screen.dart#L691), [725](lib/screens/social/friends_screen.dart#L725), [807](lib/screens/social/friends_screen.dart#L807), [822](lib/screens/social/friends_screen.dart#L822), [839](lib/screens/social/friends_screen.dart#L839) · `onChanged` [494](lib/screens/social/friends_screen.dart#L494) · `itemBuilder` [516](lib/screens/social/friends_screen.dart#L516), [781](lib/screens/social/friends_screen.dart#L781) · `onTap` [578](lib/screens/social/friends_screen.dart#L578), [670](lib/screens/social/friends_screen.dart#L670), [720](lib/screens/social/friends_screen.dart#L720), [798](lib/screens/social/friends_screen.dart#L798) · `onRefresh` [645](lib/screens/social/friends_screen.dart#L645), [776](lib/screens/social/friends_screen.dart#L776) |
| [screens/social/user_friends_screen.dart](lib/screens/social/user_friends_screen.dart) | `onPressed` [98](lib/screens/social/user_friends_screen.dart#L98), [120](lib/screens/social/user_friends_screen.dart#L120) · `itemBuilder` [141](lib/screens/social/user_friends_screen.dart#L141) · `onStatusChanged` [169](lib/screens/social/user_friends_screen.dart#L169) · `onTap` [186](lib/screens/social/user_friends_screen.dart#L186) |
| [widgets/friendship_button.dart](lib/widgets/friendship_button.dart) | `onPressed` [192](lib/widgets/friendship_button.dart#L192), [197](lib/widgets/friendship_button.dart#L197), [208](lib/widgets/friendship_button.dart#L208), [213](lib/widgets/friendship_button.dart#L213), [225](lib/widgets/friendship_button.dart#L225), [230](lib/widgets/friendship_button.dart#L230), [243](lib/widgets/friendship_button.dart#L243), [248](lib/widgets/friendship_button.dart#L248) |

## Historias

Avance, pausa, vista, perfil, cierre, comentario y reacción.

Componentes web relacionados · [Stories](src/features/social/Stories.tsx) · [StorySlide](src/features/social/StorySlide.tsx)

| Archivo original | Eventos y líneas |
|---|---|
| [screens/activity/activity_story_controller.dart](lib/screens/activity/activity_story_controller.dart) | Sin argumentos de interacción detectados |
| [screens/activity/activity_story_viewer.dart](lib/screens/activity/activity_story_viewer.dart) | `onKeyEvent` [204](lib/screens/activity/activity_story_viewer.dart#L204) · `onUpdate` [223](lib/screens/activity/activity_story_viewer.dart#L223) · `onDismissed` [230](lib/screens/activity/activity_story_viewer.dart#L230) · `onHorizontalDragUpdate` [358](lib/screens/activity/activity_story_viewer.dart#L358) · `onHorizontalDragEnd` [363](lib/screens/activity/activity_story_viewer.dart#L363) · `onTapDown` [377](lib/screens/activity/activity_story_viewer.dart#L377) · `onTapCancel` [378](lib/screens/activity/activity_story_viewer.dart#L378) · `onTapUp` [379](lib/screens/activity/activity_story_viewer.dart#L379) · `onOpenGameDetails` [413](lib/screens/activity/activity_story_viewer.dart#L413), [431](lib/screens/activity/activity_story_viewer.dart#L431), [448](lib/screens/activity/activity_story_viewer.dart#L448) · `onOpenFullReview` [433](lib/screens/activity/activity_story_viewer.dart#L433) · `onToggleLike` [465](lib/screens/activity/activity_story_viewer.dart#L465) · `onSubmitComment` [466](lib/screens/activity/activity_story_viewer.dart#L466) |
| [screens/activity/widgets/story_bottom_bar.dart](lib/screens/activity/widgets/story_bottom_bar.dart) | `onTap` [44](lib/screens/activity/widgets/story_bottom_bar.dart#L44) · `onSubmitted` [100](lib/screens/activity/widgets/story_bottom_bar.dart#L100) · `onPressed` [117](lib/screens/activity/widgets/story_bottom_bar.dart#L117) |
| [screens/activity/widgets/story_slides.dart](lib/screens/activity/widgets/story_slides.dart) | `onTap` [118](lib/screens/activity/widgets/story_slides.dart#L118), [200](lib/screens/activity/widgets/story_slides.dart#L200), [340](lib/screens/activity/widgets/story_slides.dart#L340), [524](lib/screens/activity/widgets/story_slides.dart#L524) · `onPressed` [152](lib/screens/activity/widgets/story_slides.dart#L152), [612](lib/screens/activity/widgets/story_slides.dart#L612) |
| [widgets/activity_story_ring.dart](lib/widgets/activity_story_ring.dart) | Sin argumentos de interacción detectados |

## Publicaciones y comentarios

Hilo de estado o grupo, reacción, respuesta, adjuntos, moderación y acceso directo.

Componentes web relacionados · [Composer](src/features/social/Composer.tsx) · [PostCard](src/features/social/PostCard.tsx) · [Thread](src/features/social/Thread.tsx)

| Archivo original | Eventos y líneas |
|---|---|
| [screens/activity/grouped_post_details_screen.dart](lib/screens/activity/grouped_post_details_screen.dart) | `onPressed` [250](lib/screens/activity/grouped_post_details_screen.dart#L250), [350](lib/screens/activity/grouped_post_details_screen.dart#L350) · `onTap` [270](lib/screens/activity/grouped_post_details_screen.dart#L270), [492](lib/screens/activity/grouped_post_details_screen.dart#L492) · `onLikeTap` [405](lib/screens/activity/grouped_post_details_screen.dart#L405) · `onCommentTap` [406](lib/screens/activity/grouped_post_details_screen.dart#L406) · `onReply` [419](lib/screens/activity/grouped_post_details_screen.dart#L419) · `onDeleteComment` [425](lib/screens/activity/grouped_post_details_screen.dart#L425) · `onSubmit` [448](lib/screens/activity/grouped_post_details_screen.dart#L448) · `onClearReply` [451](lib/screens/activity/grouped_post_details_screen.dart#L451) · `onImageChanged` [455](lib/screens/activity/grouped_post_details_screen.dart#L455) · `onGameChanged` [458](lib/screens/activity/grouped_post_details_screen.dart#L458) |
| [screens/activity/review_details/review_details_controller.dart](lib/screens/activity/review_details/review_details_controller.dart) | Sin argumentos de interacción detectados |
| [screens/activity/review_details_screen.dart](lib/screens/activity/review_details_screen.dart) | `actions` [163](lib/screens/activity/review_details_screen.dart#L163) · `onPressed` [165](lib/screens/activity/review_details_screen.dart#L165), [169](lib/screens/activity/review_details_screen.dart#L169), [432](lib/screens/activity/review_details_screen.dart#L432), [555](lib/screens/activity/review_details_screen.dart#L555), [567](lib/screens/activity/review_details_screen.dart#L567) · `onSave` [235](lib/screens/activity/review_details_screen.dart#L235) · `onTap` [500](lib/screens/activity/review_details_screen.dart#L500), [646](lib/screens/activity/review_details_screen.dart#L646), [824](lib/screens/activity/review_details_screen.dart#L824), [878](lib/screens/activity/review_details_screen.dart#L878) · `itemBuilder` [818](lib/screens/activity/review_details_screen.dart#L818) · `onLikeTap` [1029](lib/screens/activity/review_details_screen.dart#L1029) · `onCommentTap` [1030](lib/screens/activity/review_details_screen.dart#L1030) · `onReply` [1042](lib/screens/activity/review_details_screen.dart#L1042) · `onDeleteComment` [1048](lib/screens/activity/review_details_screen.dart#L1048) · `onSubmit` [1067](lib/screens/activity/review_details_screen.dart#L1067) · `onClearReply` [1070](lib/screens/activity/review_details_screen.dart#L1070) · `onImageChanged` [1073](lib/screens/activity/review_details_screen.dart#L1073) · `onGameChanged` [1076](lib/screens/activity/review_details_screen.dart#L1076) |
| [screens/activity/widgets/comment_composer.dart](lib/screens/activity/widgets/comment_composer.dart) | `onTap` [125](lib/screens/activity/widgets/comment_composer.dart#L125), [131](lib/screens/activity/widgets/comment_composer.dart#L131), [233](lib/screens/activity/widgets/comment_composer.dart#L233), [391](lib/screens/activity/widgets/comment_composer.dart#L391) · `onPressed` [196](lib/screens/activity/widgets/comment_composer.dart#L196), [260](lib/screens/activity/widgets/comment_composer.dart#L260), [268](lib/screens/activity/widgets/comment_composer.dart#L268), [316](lib/screens/activity/widgets/comment_composer.dart#L316) · `onRemove` [255](lib/screens/activity/widgets/comment_composer.dart#L255) · `onKeyEvent` [277](lib/screens/activity/widgets/comment_composer.dart#L277) |
| [screens/activity/widgets/comment_thread_section.dart](lib/screens/activity/widgets/comment_thread_section.dart) | `onReply` [64](lib/screens/activity/widgets/comment_thread_section.dart#L64) · `onDeleteComment` [65](lib/screens/activity/widgets/comment_thread_section.dart#L65) · `actions` [99](lib/screens/activity/widgets/comment_thread_section.dart#L99) · `onPressed` [101](lib/screens/activity/widgets/comment_thread_section.dart#L101), [109](lib/screens/activity/widgets/comment_thread_section.dart#L109), [310](lib/screens/activity/widgets/comment_thread_section.dart#L310), [323](lib/screens/activity/widgets/comment_thread_section.dart#L323) · `onTap` [178](lib/screens/activity/widgets/comment_thread_section.dart#L178), [205](lib/screens/activity/widgets/comment_thread_section.dart#L205), [268](lib/screens/activity/widgets/comment_thread_section.dart#L268), [368](lib/screens/activity/widgets/comment_thread_section.dart#L368) |
| [screens/activity/widgets/post_action_bar.dart](lib/screens/activity/widgets/post_action_bar.dart) | `onPressed` [40](lib/screens/activity/widgets/post_action_bar.dart#L40), [63](lib/screens/activity/widgets/post_action_bar.dart#L63) · `onTap` [88](lib/screens/activity/widgets/post_action_bar.dart#L88), [116](lib/screens/activity/widgets/post_action_bar.dart#L116) |
| [screens/activity/widgets/post_thread_controller.dart](lib/screens/activity/widgets/post_thread_controller.dart) | Sin argumentos de interacción detectados |
| [widgets/mention_text.dart](lib/widgets/mention_text.dart) | Sin argumentos de interacción detectados |

## Actividad

Feed, grupos, reconexión y refresco. La vista de detalle comparte componentes.

Componentes web relacionados · [Feed](src/features/social/Feed.tsx) · [FeedSkeleton](src/features/social/FeedSkeleton.tsx) · [PullRefresh](src/features/social/PullRefresh.tsx) · [WindowList](src/features/social/WindowList.tsx)

| Archivo original | Eventos y líneas |
|---|---|
| [screens/activity/activity_controller.dart](lib/screens/activity/activity_controller.dart) | `onInsertRecord` [510](lib/screens/activity/activity_controller.dart#L510) |
| [screens/activity/activity_formatters.dart](lib/screens/activity/activity_formatters.dart) | Sin argumentos de interacción detectados |
| [screens/activity/activity_screen.dart](lib/screens/activity/activity_screen.dart) | `onTap` [233](lib/screens/activity/activity_screen.dart#L233), [336](lib/screens/activity/activity_screen.dart#L336), [353](lib/screens/activity/activity_screen.dart#L353), [439](lib/screens/activity/activity_screen.dart#L439), [450](lib/screens/activity/activity_screen.dart#L450), [610](lib/screens/activity/activity_screen.dart#L610), [627](lib/screens/activity/activity_screen.dart#L627), [647](lib/screens/activity/activity_screen.dart#L647), [860](lib/screens/activity/activity_screen.dart#L860), [902](lib/screens/activity/activity_screen.dart#L902), [1080](lib/screens/activity/activity_screen.dart#L1080) · `itemBuilder` [427](lib/screens/activity/activity_screen.dart#L427), [856](lib/screens/activity/activity_screen.dart#L856), [1054](lib/screens/activity/activity_screen.dart#L1054), [1297](lib/screens/activity/activity_screen.dart#L1297) · `onReturn` [438](lib/screens/activity/activity_screen.dart#L438) · `onLikeTap` [463](lib/screens/activity/activity_screen.dart#L463), [930](lib/screens/activity/activity_screen.dart#L930) · `onCommentTap` [464](lib/screens/activity/activity_screen.dart#L464), [931](lib/screens/activity/activity_screen.dart#L931) · `onPressed` [936](lib/screens/activity/activity_screen.dart#L936), [1032](lib/screens/activity/activity_screen.dart#L1032), [1205](lib/screens/activity/activity_screen.dart#L1205), [1214](lib/screens/activity/activity_screen.dart#L1214), [1273](lib/screens/activity/activity_screen.dart#L1273) · `onLongPress` [1084](lib/screens/activity/activity_screen.dart#L1084) · `actions` [1187](lib/screens/activity/activity_screen.dart#L1187) · `onRefresh` [1248](lib/screens/activity/activity_screen.dart#L1248) |

## Inicio

Portada, destacados, anticipados, Stash y secciones personales.

Componentes web relacionados · [Home](src/features/catalog/Home.tsx) · [Showcase](src/features/catalog/Showcase.tsx)

| Archivo original | Eventos y líneas |
|---|---|
| [screens/home/anticipated_games_section.dart](lib/screens/home/anticipated_games_section.dart) | `onPageChanged` [102](lib/screens/home/anticipated_games_section.dart#L102) · `itemBuilder` [105](lib/screens/home/anticipated_games_section.dart#L105) · `onEnter` [210](lib/screens/home/anticipated_games_section.dart#L210) · `onExit` [211](lib/screens/home/anticipated_games_section.dart#L211) · `onTap` [218](lib/screens/home/anticipated_games_section.dart#L218) |
| [screens/home/controller/home_controller.dart](lib/screens/home/controller/home_controller.dart) | `onError` [104](lib/screens/home/controller/home_controller.dart#L104), [125](lib/screens/home/controller/home_controller.dart#L125), [141](lib/screens/home/controller/home_controller.dart#L141) |
| [screens/home/hero_showcase.dart](lib/screens/home/hero_showcase.dart) | `onAnimationComplete` [171](lib/screens/home/hero_showcase.dart#L171) · `onTap` [185](lib/screens/home/hero_showcase.dart#L185), [267](lib/screens/home/hero_showcase.dart#L267), [321](lib/screens/home/hero_showcase.dart#L321) · `onPressed` [236](lib/screens/home/hero_showcase.dart#L236), [454](lib/screens/home/hero_showcase.dart#L454), [537](lib/screens/home/hero_showcase.dart#L537) · `onEnter` [318](lib/screens/home/hero_showcase.dart#L318) · `onExit` [319](lib/screens/home/hero_showcase.dart#L319) |
| [screens/home/home_screen.dart](lib/screens/home/home_screen.dart) | `onSearchPressed` [240](lib/screens/home/home_screen.dart#L240) · `onRefresh` [350](lib/screens/home/home_screen.dart#L350) · `onNotification` [352](lib/screens/home/home_screen.dart#L352) · `onPageChanged` [450](lib/screens/home/home_screen.dart#L450) · `itemBuilder` [453](lib/screens/home/home_screen.dart#L453), [932](lib/screens/home/home_screen.dart#L932), [1232](lib/screens/home/home_screen.dart#L1232) · `onTap` [492](lib/screens/home/home_screen.dart#L492), [787](lib/screens/home/home_screen.dart#L787), [945](lib/screens/home/home_screen.dart#L945), [960](lib/screens/home/home_screen.dart#L960) · `onReturn` [596](lib/screens/home/home_screen.dart#L596), [619](lib/screens/home/home_screen.dart#L619) · `onPressed` [652](lib/screens/home/home_screen.dart#L652), [681](lib/screens/home/home_screen.dart#L681), [1110](lib/screens/home/home_screen.dart#L1110), [1143](lib/screens/home/home_screen.dart#L1143) |
| [screens/home/widgets/hero_backdrop_carousel.dart](lib/screens/home/widgets/hero_backdrop_carousel.dart) | `onTap` [426](lib/screens/home/widgets/hero_backdrop_carousel.dart#L426), [433](lib/screens/home/widgets/hero_backdrop_carousel.dart#L433) |
| [widgets/horizontal_game_row.dart](lib/widgets/horizontal_game_row.dart) | `onEndReached` [38](lib/widgets/horizontal_game_row.dart#L38) · `itemBuilder` [50](lib/widgets/horizontal_game_row.dart#L50) · `onReturn` [68](lib/widgets/horizontal_game_row.dart#L68) · `onTap` [69](lib/widgets/horizontal_game_row.dart#L69) |

## Ofertas

Presentación, niveles, temporizador, tienda y enlaces de juegos.

Componentes web relacionados · [Bundle](src/features/catalog/Bundle.tsx) · [CatalogUI](src/features/catalog/CatalogUI.tsx)

| Archivo original | Eventos y líneas |
|---|---|
| [screens/bundles/bundle_details_screen.dart](lib/screens/bundles/bundle_details_screen.dart) | `onReturn` [95](lib/screens/bundles/bundle_details_screen.dart#L95) · `onPressed` [119](lib/screens/bundles/bundle_details_screen.dart#L119), [138](lib/screens/bundles/bundle_details_screen.dart#L138) · `actions` [131](lib/screens/bundles/bundle_details_screen.dart#L131) |
| [widgets/explore_bundle_row.dart](lib/widgets/explore_bundle_row.dart) | `onReturn` [81](lib/widgets/explore_bundle_row.dart#L81) · `onTap` [150](lib/widgets/explore_bundle_row.dart#L150) · `onPressed` [193](lib/widgets/explore_bundle_row.dart#L193) · `itemBuilder` [211](lib/widgets/explore_bundle_row.dart#L211) |

## Visor

Carrusel multimedia, cierre, teclado, zoom, táctil y desplazamiento.

Componentes web relacionados · [Gallery](src/ui/Gallery.tsx)

| Archivo original | Eventos y líneas |
|---|---|
| [widgets/full_screen_gallery.dart](lib/widgets/full_screen_gallery.dart) | `onKeyEvent` [68](lib/widgets/full_screen_gallery.dart#L68) · `onTap` [91](lib/widgets/full_screen_gallery.dart#L91) · `onPageChanged` [103](lib/widgets/full_screen_gallery.dart#L103) · `itemBuilder` [108](lib/widgets/full_screen_gallery.dart#L108) · `onPressed` [144](lib/widgets/full_screen_gallery.dart#L144), [167](lib/widgets/full_screen_gallery.dart#L167), [190](lib/widgets/full_screen_gallery.dart#L190) |

## Reseñas

Estado, subestado, notas, fotos, fechas, compañeros y operaciones de guardado y eliminación.

Componentes web relacionados · [ReviewEditor](src/features/library/ReviewEditor.tsx) · [ReviewFields](src/features/library/ReviewFields.tsx) · [ReviewSummary](src/features/library/ReviewSummary.tsx) · [ReviewToolbar](src/features/library/ReviewToolbar.tsx)

| Archivo original | Eventos y líneas |
|---|---|
| [screens/library/review_modal.dart](lib/screens/library/review_modal.dart) | `onSave` [122](lib/screens/library/review_modal.dart#L122) · `onSelected` [423](lib/screens/library/review_modal.dart#L423) · `onChanged` [436](lib/screens/library/review_modal.dart#L436) · `onRatingChanged` [446](lib/screens/library/review_modal.dart#L446) · `onGameplayChanged` [447](lib/screens/library/review_modal.dart#L447) · `onNarrativeChanged` [448](lib/screens/library/review_modal.dart#L448) · `onSoundtrackChanged` [449](lib/screens/library/review_modal.dart#L449) · `onVisualsChanged` [450](lib/screens/library/review_modal.dart#L450) · `onRemoveExisting` [459](lib/screens/library/review_modal.dart#L459) · `onRemoveNew` [461](lib/screens/library/review_modal.dart#L461) · `onPickImages` [462](lib/screens/library/review_modal.dart#L462) · `onReplayChanged` [468](lib/screens/library/review_modal.dart#L468) · `onReplayNumberChanged` [470](lib/screens/library/review_modal.dart#L470) · `onAddPartner` [474](lib/screens/library/review_modal.dart#L474) · `onRemovePartner` [480](lib/screens/library/review_modal.dart#L480) · `onPlatformChanged` [484](lib/screens/library/review_modal.dart#L484) · `onPickPlayedFrom` [488](lib/screens/library/review_modal.dart#L488) · `onPickPlayedUntil` [489](lib/screens/library/review_modal.dart#L489) · `onProgressChanged` [491](lib/screens/library/review_modal.dart#L491) · `onPressed` [538](lib/screens/library/review_modal.dart#L538), [608](lib/screens/library/review_modal.dart#L608), [698](lib/screens/library/review_modal.dart#L698) |
| [screens/library/review_modal_widgets.dart](lib/screens/library/review_modal_widgets.dart) | `onChanged` [81](lib/screens/library/review_modal_widgets.dart#L81), [485](lib/screens/library/review_modal_widgets.dart#L485), [517](lib/screens/library/review_modal_widgets.dart#L517), [527](lib/screens/library/review_modal_widgets.dart#L527), [537](lib/screens/library/review_modal_widgets.dart#L537), [547](lib/screens/library/review_modal_widgets.dart#L547), [765](lib/screens/library/review_modal_widgets.dart#L765), [790](lib/screens/library/review_modal_widgets.dart#L790), [921](lib/screens/library/review_modal_widgets.dart#L921), [1003](lib/screens/library/review_modal_widgets.dart#L1003) · `onSelected` [149](lib/screens/library/review_modal_widgets.dart#L149), [350](lib/screens/library/review_modal_widgets.dart#L350), [358](lib/screens/library/review_modal_widgets.dart#L358), [366](lib/screens/library/review_modal_widgets.dart#L366), [374](lib/screens/library/review_modal_widgets.dart#L374), [398](lib/screens/library/review_modal_widgets.dart#L398), [406](lib/screens/library/review_modal_widgets.dart#L406), [414](lib/screens/library/review_modal_widgets.dart#L414), [844](lib/screens/library/review_modal_widgets.dart#L844) · `onTap` [201](lib/screens/library/review_modal_widgets.dart#L201), [265](lib/screens/library/review_modal_widgets.dart#L265) · `onRemove` [631](lib/screens/library/review_modal_widgets.dart#L631), [641](lib/screens/library/review_modal_widgets.dart#L641) · `onPressed` [695](lib/screens/library/review_modal_widgets.dart#L695), [884](lib/screens/library/review_modal_widgets.dart#L884), [963](lib/screens/library/review_modal_widgets.dart#L963), [982](lib/screens/library/review_modal_widgets.dart#L982) |

## Ficha

Cabecera y acciones, Información, Medios, Enlaces, Relacionados y Comunidad.

Componentes web relacionados · [Detail](src/features/catalog/Detail.tsx) · [DetailInfo](src/features/catalog/DetailInfo.tsx)

| Archivo original | Eventos y líneas |
|---|---|
| [screens/library/game_details/game_details_controller.dart](lib/screens/library/game_details/game_details_controller.dart) | `onScreenshotsEnriched` [171](lib/screens/library/game_details/game_details_controller.dart#L171) · `onUserDataLoaded` [190](lib/screens/library/game_details/game_details_controller.dart#L190), [244](lib/screens/library/game_details/game_details_controller.dart#L244) |
| [screens/library/game_details/game_hero_section.dart](lib/screens/library/game_details/game_hero_section.dart) | `onTap` [169](lib/screens/library/game_details/game_hero_section.dart#L169), [522](lib/screens/library/game_details/game_hero_section.dart#L522), [563](lib/screens/library/game_details/game_hero_section.dart#L563) · `actions` [263](lib/screens/library/game_details/game_hero_section.dart#L263) · `onPressed` [265](lib/screens/library/game_details/game_hero_section.dart#L265), [269](lib/screens/library/game_details/game_hero_section.dart#L269), [304](lib/screens/library/game_details/game_hero_section.dart#L304), [332](lib/screens/library/game_details/game_hero_section.dart#L332), [643](lib/screens/library/game_details/game_hero_section.dart#L643), [982](lib/screens/library/game_details/game_hero_section.dart#L982) · `onSelected` [370](lib/screens/library/game_details/game_hero_section.dart#L370) · `itemBuilder` [379](lib/screens/library/game_details/game_hero_section.dart#L379) · `onEditReview` [745](lib/screens/library/game_details/game_hero_section.dart#L745) · `onDeleteReview` [746](lib/screens/library/game_details/game_hero_section.dart#L746) · `onShowFullScreenGallery` [747](lib/screens/library/game_details/game_hero_section.dart#L747) |
| [screens/library/game_details/game_info_tab.dart](lib/screens/library/game_details/game_info_tab.dart) | `onTap` [134](lib/screens/library/game_details/game_info_tab.dart#L134) · `onPressed` [464](lib/screens/library/game_details/game_info_tab.dart#L464), [510](lib/screens/library/game_details/game_info_tab.dart#L510) |
| [screens/library/game_details/game_links_tab.dart](lib/screens/library/game_details/game_links_tab.dart) | `onTap` [289](lib/screens/library/game_details/game_links_tab.dart#L289) |
| [screens/library/game_details/game_media_tab.dart](lib/screens/library/game_details/game_media_tab.dart) | `onTap` [92](lib/screens/library/game_details/game_media_tab.dart#L92), [194](lib/screens/library/game_details/game_media_tab.dart#L194) · `onSelected` [158](lib/screens/library/game_details/game_media_tab.dart#L158) |
| [screens/library/game_details/game_related_tab.dart](lib/screens/library/game_details/game_related_tab.dart) | `onTap` [119](lib/screens/library/game_details/game_related_tab.dart#L119) |
| [screens/library/game_details/game_reviews_card.dart](lib/screens/library/game_details/game_reviews_card.dart) | `onTap` [171](lib/screens/library/game_details/game_reviews_card.dart#L171), [372](lib/screens/library/game_details/game_reviews_card.dart#L372), [409](lib/screens/library/game_details/game_reviews_card.dart#L409) · `onPressed` [276](lib/screens/library/game_details/game_reviews_card.dart#L276), [288](lib/screens/library/game_details/game_reviews_card.dart#L288) · `itemBuilder` [368](lib/screens/library/game_details/game_reviews_card.dart#L368) |
| [screens/library/game_details/game_stash_tab.dart](lib/screens/library/game_details/game_stash_tab.dart) | `onPressed` [151](lib/screens/library/game_details/game_stash_tab.dart#L151) |
| [screens/library/game_details_screen.dart](lib/screens/library/game_details_screen.dart) | `onUserDataLoaded` [82](lib/screens/library/game_details_screen.dart#L82) · `onScreenshotsEnriched` [92](lib/screens/library/game_details_screen.dart#L92) · `onSave` [342](lib/screens/library/game_details_screen.dart#L342) · `actions` [425](lib/screens/library/game_details_screen.dart#L425) · `onPressed` [427](lib/screens/library/game_details_screen.dart#L427), [431](lib/screens/library/game_details_screen.dart#L431) · `onTap` [476](lib/screens/library/game_details_screen.dart#L476) · `onNavigateToGame` [805](lib/screens/library/game_details_screen.dart#L805) · `onShowReviewModal` [807](lib/screens/library/game_details_screen.dart#L807) · `onEditReview` [808](lib/screens/library/game_details_screen.dart#L808) · `onDeleteReview` [810](lib/screens/library/game_details_screen.dart#L810) |

## Explorar y filtros

Búsqueda, orden, filtros, agrupaciones, selección, catálogo y carga progresiva.

Componentes web relacionados · [Explore](src/features/catalog/Explore.tsx) · [FilterChoices](src/features/catalog/FilterChoices.tsx)

| Archivo original | Eventos y líneas |
|---|---|
| [screens/library/filter_option_screen.dart](lib/screens/library/filter_option_screen.dart) | `onPressed` [128](lib/screens/library/filter_option_screen.dart#L128), [137](lib/screens/library/filter_option_screen.dart#L137), [145](lib/screens/library/filter_option_screen.dart#L145) · `actions` [135](lib/screens/library/filter_option_screen.dart#L135) · `itemBuilder` [166](lib/screens/library/filter_option_screen.dart#L166) · `onChanged` [213](lib/screens/library/filter_option_screen.dart#L213) |
| [screens/library/filter_screen.dart](lib/screens/library/filter_screen.dart) | `onPressed` [145](lib/screens/library/filter_screen.dart#L145), [154](lib/screens/library/filter_screen.dart#L154), [160](lib/screens/library/filter_screen.dart#L160) · `actions` [152](lib/screens/library/filter_screen.dart#L152) · `onSelected` [182](lib/screens/library/filter_screen.dart#L182), [316](lib/screens/library/filter_screen.dart#L316) · `onSelectionChanged` [203](lib/screens/library/filter_screen.dart#L203) · `onTap` [223](lib/screens/library/filter_screen.dart#L223), [375](lib/screens/library/filter_screen.dart#L375) |
| [screens/library/group_games_screen.dart](lib/screens/library/group_games_screen.dart) | `onPressed` [99](lib/screens/library/group_games_screen.dart#L99) · `itemBuilder` [126](lib/screens/library/group_games_screen.dart#L126) · `onReturn` [129](lib/screens/library/group_games_screen.dart#L129) |
| [screens/library/search_screen.dart](lib/screens/library/search_screen.dart) | `onPressed` [472](lib/screens/library/search_screen.dart#L472), [502](lib/screens/library/search_screen.dart#L502), [534](lib/screens/library/search_screen.dart#L534), [587](lib/screens/library/search_screen.dart#L587) · `onChanged` [482](lib/screens/library/search_screen.dart#L482) · `onRefresh` [631](lib/screens/library/search_screen.dart#L631) · `onReturn` [647](lib/screens/library/search_screen.dart#L647), [772](lib/screens/library/search_screen.dart#L772) · `onEndReached` [648](lib/screens/library/search_screen.dart#L648) · `itemBuilder` [749](lib/screens/library/search_screen.dart#L749) · `onTap` [773](lib/screens/library/search_screen.dart#L773) |

## Estantería

Lomos, carátulas, edición individual o múltiple, filtros y adición por juego o consola.

Componentes web relacionados · [Shelf](src/features/library/Shelf.tsx) · [ShelfPicker](src/features/library/ShelfPicker.tsx)

| Archivo original | Eventos y líneas |
|---|---|
| [screens/my_games/collection_tab.dart](lib/screens/my_games/collection_tab.dart) | `onUpdated` [161](lib/screens/my_games/collection_tab.dart#L161), [171](lib/screens/my_games/collection_tab.dart#L171) · `onAction` [267](lib/screens/my_games/collection_tab.dart#L267), [680](lib/screens/my_games/collection_tab.dart#L680) · `onAdd` [276](lib/screens/my_games/collection_tab.dart#L276) · `onBulkAdd` [308](lib/screens/my_games/collection_tab.dart#L308) · `onAddGame` [309](lib/screens/my_games/collection_tab.dart#L309) · `onClear` [336](lib/screens/my_games/collection_tab.dart#L336) · `onChanged` [348](lib/screens/my_games/collection_tab.dart#L348) · `onSelected` [367](lib/screens/my_games/collection_tab.dart#L367), [388](lib/screens/my_games/collection_tab.dart#L388) · `onEditItem` [481](lib/screens/my_games/collection_tab.dart#L481) · `onReturnItem` [482](lib/screens/my_games/collection_tab.dart#L482) · `onReturn` [521](lib/screens/my_games/collection_tab.dart#L521), [781](lib/screens/my_games/collection_tab.dart#L781) · `onTap` [564](lib/screens/my_games/collection_tab.dart#L564), [612](lib/screens/my_games/collection_tab.dart#L612) · `onPressed` [715](lib/screens/my_games/collection_tab.dart#L715), [728](lib/screens/my_games/collection_tab.dart#L728) · `onLongPress` [779](lib/screens/my_games/collection_tab.dart#L779) |
| [screens/profile/widgets/add_game_to_shelf_sheet.dart](lib/screens/profile/widgets/add_game_to_shelf_sheet.dart) | `onUpdated` [27](lib/screens/profile/widgets/add_game_to_shelf_sheet.dart#L27) · `onChanged` [172](lib/screens/profile/widgets/add_game_to_shelf_sheet.dart#L172) · `onAction` [190](lib/screens/profile/widgets/add_game_to_shelf_sheet.dart#L190) · `itemBuilder` [210](lib/screens/profile/widgets/add_game_to_shelf_sheet.dart#L210) · `onTap` [214](lib/screens/profile/widgets/add_game_to_shelf_sheet.dart#L214), [283](lib/screens/profile/widgets/add_game_to_shelf_sheet.dart#L283) |
| [screens/profile/widgets/bulk_add_to_shelf_sheet.dart](lib/screens/profile/widgets/bulk_add_to_shelf_sheet.dart) | `onUpdated` [26](lib/screens/profile/widgets/bulk_add_to_shelf_sheet.dart#L26) · `onSelected` [249](lib/screens/profile/widgets/bulk_add_to_shelf_sheet.dart#L249), [278](lib/screens/profile/widgets/bulk_add_to_shelf_sheet.dart#L278), [289](lib/screens/profile/widgets/bulk_add_to_shelf_sheet.dart#L289), [494](lib/screens/profile/widgets/bulk_add_to_shelf_sheet.dart#L494) · `onChanged` [261](lib/screens/profile/widgets/bulk_add_to_shelf_sheet.dart#L261), [386](lib/screens/profile/widgets/bulk_add_to_shelf_sheet.dart#L386) · `onPressed` [300](lib/screens/profile/widgets/bulk_add_to_shelf_sheet.dart#L300), [304](lib/screens/profile/widgets/bulk_add_to_shelf_sheet.dart#L304), [481](lib/screens/profile/widgets/bulk_add_to_shelf_sheet.dart#L481), [667](lib/screens/profile/widgets/bulk_add_to_shelf_sheet.dart#L667) · `onSave` [322](lib/screens/profile/widgets/bulk_add_to_shelf_sheet.dart#L322) · `onAction` [352](lib/screens/profile/widgets/bulk_add_to_shelf_sheet.dart#L352) · `itemBuilder` [377](lib/screens/profile/widgets/bulk_add_to_shelf_sheet.dart#L377) · `onTap` [436](lib/screens/profile/widgets/bulk_add_to_shelf_sheet.dart#L436), [568](lib/screens/profile/widgets/bulk_add_to_shelf_sheet.dart#L568) |
| [screens/profile/widgets/platform_picker_sheet.dart](lib/screens/profile/widgets/platform_picker_sheet.dart) | `onToggle` [206](lib/screens/profile/widgets/platform_picker_sheet.dart#L206) · `onPressed` [223](lib/screens/profile/widgets/platform_picker_sheet.dart#L223) · `onTap` [259](lib/screens/profile/widgets/platform_picker_sheet.dart#L259) · `onChanged` [294](lib/screens/profile/widgets/platform_picker_sheet.dart#L294) |
| [screens/profile/widgets/shelf_game_box.dart](lib/screens/profile/widgets/shelf_game_box.dart) | `onEnter` [83](lib/screens/profile/widgets/shelf_game_box.dart#L83) · `onExit` [84](lib/screens/profile/widgets/shelf_game_box.dart#L84) · `onTap` [94](lib/screens/profile/widgets/shelf_game_box.dart#L94) · `onLongPress` [99](lib/screens/profile/widgets/shelf_game_box.dart#L99) |

## Colecciones

Listado y detalle, descripción, portada, clasificación, búsqueda y orden. El acceso a datos se comparte con estantería.

Componentes web relacionados · [Groups](src/features/library/Groups.tsx) · [LibraryPicker](src/features/library/LibraryPicker.tsx)

| Archivo original | Eventos y líneas |
|---|---|
| [screens/my_games/game_groups_controller.dart](lib/screens/my_games/game_groups_controller.dart) | Sin argumentos de interacción detectados |
| [screens/my_games/group_detail_screen.dart](lib/screens/my_games/group_detail_screen.dart) | `actions` [155](lib/screens/my_games/group_detail_screen.dart#L155), [388](lib/screens/my_games/group_detail_screen.dart#L388) · `onPressed` [157](lib/screens/my_games/group_detail_screen.dart#L157), [161](lib/screens/my_games/group_detail_screen.dart#L161), [268](lib/screens/my_games/group_detail_screen.dart#L268), [394](lib/screens/my_games/group_detail_screen.dart#L394), [399](lib/screens/my_games/group_detail_screen.dart#L399), [404](lib/screens/my_games/group_detail_screen.dart#L404) · `onReorderItem` [277](lib/screens/my_games/group_detail_screen.dart#L277) · `itemBuilder` [286](lib/screens/my_games/group_detail_screen.dart#L286), [599](lib/screens/my_games/group_detail_screen.dart#L599) · `onAction` [425](lib/screens/my_games/group_detail_screen.dart#L425), [556](lib/screens/my_games/group_detail_screen.dart#L556) · `onClear` [535](lib/screens/my_games/group_detail_screen.dart#L535) · `onReturn` [614](lib/screens/my_games/group_detail_screen.dart#L614) · `onTap` [660](lib/screens/my_games/group_detail_screen.dart#L660) |
| [screens/my_games/groups_tab.dart](lib/screens/my_games/groups_tab.dart) | `onPressed` [227](lib/screens/my_games/groups_tab.dart#L227), [348](lib/screens/my_games/groups_tab.dart#L348), [519](lib/screens/my_games/groups_tab.dart#L519), [523](lib/screens/my_games/groups_tab.dart#L523) · `onReorderItem` [236](lib/screens/my_games/groups_tab.dart#L236) · `itemBuilder` [255](lib/screens/my_games/groups_tab.dart#L255), [640](lib/screens/my_games/groups_tab.dart#L640) · `onChanged` [296](lib/screens/my_games/groups_tab.dart#L296) · `onAction` [324](lib/screens/my_games/groups_tab.dart#L324) · `onClear` [398](lib/screens/my_games/groups_tab.dart#L398) · `onTap` [417](lib/screens/my_games/groups_tab.dart#L417), [439](lib/screens/my_games/groups_tab.dart#L439), [507](lib/screens/my_games/groups_tab.dart#L507), [588](lib/screens/my_games/groups_tab.dart#L588) · `onEdit` [508](lib/screens/my_games/groups_tab.dart#L508) · `onDelete` [509](lib/screens/my_games/groups_tab.dart#L509) · `actions` [517](lib/screens/my_games/groups_tab.dart#L517) · `onSelected` [633](lib/screens/my_games/groups_tab.dart#L633) |
| [screens/my_games/widgets/game_search_picker_sheet.dart](lib/screens/my_games/widgets/game_search_picker_sheet.dart) | `onClear` [163](lib/screens/my_games/widgets/game_search_picker_sheet.dart#L163) · `onChanged` [164](lib/screens/my_games/widgets/game_search_picker_sheet.dart#L164) · `itemBuilder` [241](lib/screens/my_games/widgets/game_search_picker_sheet.dart#L241) · `onTap` [304](lib/screens/my_games/widgets/game_search_picker_sheet.dart#L304) |
| [screens/my_games/widgets/group_form_dialog.dart](lib/screens/my_games/widgets/group_form_dialog.dart) | `validator` [80](lib/screens/my_games/widgets/group_form_dialog.dart#L80) · `onChanged` [105](lib/screens/my_games/widgets/group_form_dialog.dart#L105) · `actions` [110](lib/screens/my_games/widgets/group_form_dialog.dart#L110) · `onPressed` [112](lib/screens/my_games/widgets/group_form_dialog.dart#L112), [116](lib/screens/my_games/widgets/group_form_dialog.dart#L116) |

## Logros

Nivel, XP, trofeos, desbloqueos, saga y catálogo.

Componentes web relacionados · [Achievements](src/features/library/Achievements.tsx) · [SagaTrophy](src/features/library/SagaTrophy.tsx) · [Unlock](src/features/library/Unlock.tsx)

| Archivo original | Eventos y líneas |
|---|---|
| [screens/profile/achievement_games_screen.dart](lib/screens/profile/achievement_games_screen.dart) | `onPressed` [259](lib/screens/profile/achievement_games_screen.dart#L259) · `onReturn` [305](lib/screens/profile/achievement_games_screen.dart#L305) |
| [screens/profile/achievements/achievements_controller.dart](lib/screens/profile/achievements/achievements_controller.dart) | Sin argumentos de interacción detectados |
| [screens/profile/achievements_screen.dart](lib/screens/profile/achievements_screen.dart) | `actions` [210](lib/screens/profile/achievements_screen.dart#L210), [274](lib/screens/profile/achievements_screen.dart#L274) · `onPressed` [212](lib/screens/profile/achievements_screen.dart#L212), [269](lib/screens/profile/achievements_screen.dart#L269), [278](lib/screens/profile/achievements_screen.dart#L278), [298](lib/screens/profile/achievements_screen.dart#L298) · `onChanged` [316](lib/screens/profile/achievements_screen.dart#L316) · `onTap` [385](lib/screens/profile/achievements_screen.dart#L385) |
| [screens/profile/profile_achievements_tab.dart](lib/screens/profile/profile_achievements_tab.dart) | `onTap` [352](lib/screens/profile/profile_achievements_tab.dart#L352) |
| [widgets/achievement_toast.dart](lib/widgets/achievement_toast.dart) | `onTap` [33](lib/widgets/achievement_toast.dart#L33), [106](lib/widgets/achievement_toast.dart#L106), [215](lib/widgets/achievement_toast.dart#L215) · `onDismissed` [34](lib/widgets/achievement_toast.dart#L34) |
| [widgets/level_progress_bar.dart](lib/widgets/level_progress_bar.dart) | `onTap` [28](lib/widgets/level_progress_bar.dart#L28) |
| [widgets/milestone_progress_bar.dart](lib/widgets/milestone_progress_bar.dart) | Sin argumentos de interacción detectados |

## Edición de perfil

Avatar, fondo, biografía, plataformas favoritas y cinco posiciones destacadas.

Componentes web relacionados · [FavoritePlatforms](src/features/library/FavoritePlatforms.tsx) · [HallOfFame](src/features/library/HallOfFame.tsx) · [ProfileEdit](src/features/library/ProfileEdit.tsx)

| Archivo original | Eventos y líneas |
|---|---|
| [screens/profile/edit_profile_screen.dart](lib/screens/profile/edit_profile_screen.dart) | `onTap` [455](lib/screens/profile/edit_profile_screen.dart#L455), [533](lib/screens/profile/edit_profile_screen.dart#L533), [964](lib/screens/profile/edit_profile_screen.dart#L964), [1065](lib/screens/profile/edit_profile_screen.dart#L1065), [1118](lib/screens/profile/edit_profile_screen.dart#L1118) · `validator` [661](lib/screens/profile/edit_profile_screen.dart#L661), [694](lib/screens/profile/edit_profile_screen.dart#L694) · `onReorderItem` [750](lib/screens/profile/edit_profile_screen.dart#L750) · `onPressed` [911](lib/screens/profile/edit_profile_screen.dart#L911), [1213](lib/screens/profile/edit_profile_screen.dart#L1213), [1237](lib/screens/profile/edit_profile_screen.dart#L1237) · `actions` [1222](lib/screens/profile/edit_profile_screen.dart#L1222) |
| [screens/profile/hall_of_fame_selector_screen.dart](lib/screens/profile/hall_of_fame_selector_screen.dart) | `actions` [187](lib/screens/profile/hall_of_fame_selector_screen.dart#L187) · `onPressed` [191](lib/screens/profile/hall_of_fame_selector_screen.dart#L191) · `onChanged` [214](lib/screens/profile/hall_of_fame_selector_screen.dart#L214) · `itemBuilder` [240](lib/screens/profile/hall_of_fame_selector_screen.dart#L240) · `onTap` [248](lib/screens/profile/hall_of_fame_selector_screen.dart#L248) |

## Perfil y estadísticas

Perfil, reseñas, diario, actividad de Steam y géneros. El resumen activo es ProfileOverview.

Componentes web relacionados · [Playing](src/features/library/Playing.tsx) · [Profile](src/features/library/Profile.tsx) · [ProfileOverview](src/features/library/ProfileOverview.tsx) · [ProfileSkeleton](src/features/library/ProfileSkeleton.tsx) · [Stats](src/features/library/Stats.tsx)

| Archivo original | Eventos y líneas |
|---|---|
| [screens/profile/currently_playing_badge.dart](lib/screens/profile/currently_playing_badge.dart) | `onChanged` [74](lib/screens/profile/currently_playing_badge.dart#L74) · `onTap` [117](lib/screens/profile/currently_playing_badge.dart#L117) |
| [screens/profile/profile_controller.dart](lib/screens/profile/profile_controller.dart) | Sin argumentos de interacción detectados |
| [screens/profile/profile_games_grid_tab.dart](lib/screens/profile/profile_games_grid_tab.dart) | `onClear` [261](lib/screens/profile/profile_games_grid_tab.dart#L261) · `onChanged` [265](lib/screens/profile/profile_games_grid_tab.dart#L265) · `onPressed` [280](lib/screens/profile/profile_games_grid_tab.dart#L280) · `onSelected` [333](lib/screens/profile/profile_games_grid_tab.dart#L333) · `onReturn` [408](lib/screens/profile/profile_games_grid_tab.dart#L408) |
| [screens/profile/profile_journal_tab.dart](lib/screens/profile/profile_journal_tab.dart) | `onClear` [322](lib/screens/profile/profile_journal_tab.dart#L322) · `onChanged` [326](lib/screens/profile/profile_journal_tab.dart#L326), [372](lib/screens/profile/profile_journal_tab.dart#L372) · `onTap` [469](lib/screens/profile/profile_journal_tab.dart#L469), [504](lib/screens/profile/profile_journal_tab.dart#L504) |
| [screens/profile/profile_reviews_tab.dart](lib/screens/profile/profile_reviews_tab.dart) | `onClear` [213](lib/screens/profile/profile_reviews_tab.dart#L213) · `onChanged` [217](lib/screens/profile/profile_reviews_tab.dart#L217) · `onTap` [282](lib/screens/profile/profile_reviews_tab.dart#L282) |
| [screens/profile/profile_screen.dart](lib/screens/profile/profile_screen.dart) | `onPressed` [264](lib/screens/profile/profile_screen.dart#L264), [493](lib/screens/profile/profile_screen.dart#L493), [507](lib/screens/profile/profile_screen.dart#L507), [513](lib/screens/profile/profile_screen.dart#L513), [647](lib/screens/profile/profile_screen.dart#L647), [664](lib/screens/profile/profile_screen.dart#L664), [670](lib/screens/profile/profile_screen.dart#L670), [1233](lib/screens/profile/profile_screen.dart#L1233) · `onLevelTapped` [381](lib/screens/profile/profile_screen.dart#L381) · `onTap` [705](lib/screens/profile/profile_screen.dart#L705), [792](lib/screens/profile/profile_screen.dart#L792), [921](lib/screens/profile/profile_screen.dart#L921), [1141](lib/screens/profile/profile_screen.dart#L1141) · `onImage` [757](lib/screens/profile/profile_screen.dart#L757), [841](lib/screens/profile/profile_screen.dart#L841) · `onReturn` [1017](lib/screens/profile/profile_screen.dart#L1017), [1056](lib/screens/profile/profile_screen.dart#L1056), [1078](lib/screens/profile/profile_screen.dart#L1078) · `onStatTapped` [1027](lib/screens/profile/profile_screen.dart#L1027) · `onSeeAll` [1048](lib/screens/profile/profile_screen.dart#L1048) |
| [screens/profile/widgets/profile_games_overview.dart](lib/screens/profile/widgets/profile_games_overview.dart) | `onTap` [135](lib/screens/profile/widgets/profile_games_overview.dart#L135), [170](lib/screens/profile/widgets/profile_games_overview.dart#L170) · `itemBuilder` [207](lib/screens/profile/widgets/profile_games_overview.dart#L207) · `onReturn` [228](lib/screens/profile/widgets/profile_games_overview.dart#L228) |
| [screens/profile/widgets/profile_giant_stats.dart](lib/screens/profile/widgets/profile_giant_stats.dart) | `onTap` [88](lib/screens/profile/widgets/profile_giant_stats.dart#L88) |
| [screens/profile/widgets/profile_hall_of_fame.dart](lib/screens/profile/widgets/profile_hall_of_fame.dart) | `onTap` [71](lib/screens/profile/widgets/profile_hall_of_fame.dart#L71) |
| [screens/profile/widgets/profile_mobile_header.dart](lib/screens/profile/widgets/profile_mobile_header.dart) | `onTap` [64](lib/screens/profile/widgets/profile_mobile_header.dart#L64), [155](lib/screens/profile/widgets/profile_mobile_header.dart#L155) · `onImage` [114](lib/screens/profile/widgets/profile_mobile_header.dart#L114) |
| [screens/profile/widgets/profile_ratings_histogram.dart](lib/screens/profile/widgets/profile_ratings_histogram.dart) | Sin argumentos de interacción detectados |
| [screens/profile/widgets/profile_sidebar_info.dart](lib/screens/profile/widgets/profile_sidebar_info.dart) | Sin argumentos de interacción detectados |
| [widgets/genre_radar_chart.dart](lib/widgets/genre_radar_chart.dart) | `onTapUp` [31](lib/widgets/genre_radar_chart.dart#L31) |
| [widgets/genre_radar_section.dart](lib/widgets/genre_radar_section.dart) | `onPressed` [101](lib/widgets/genre_radar_section.dart#L101), [222](lib/widgets/genre_radar_section.dart#L222) · `onGenreTapped` [144](lib/widgets/genre_radar_section.dart#L144) · `itemBuilder` [170](lib/widgets/genre_radar_section.dart#L170) · `onTap` [204](lib/widgets/genre_radar_section.dart#L204) · `actions` [220](lib/widgets/genre_radar_section.dart#L220) · `onChanged` [235](lib/widgets/genre_radar_section.dart#L235) |
| [widgets/profile_stat_icon.dart](lib/widgets/profile_stat_icon.dart) | Sin argumentos de interacción detectados |

## Mis juegos y carátulas

Biblioteca completa, en curso, por jugar, wishlist, estados y rejillas compartidas.

Componentes web relacionados · [CoverMarks](src/features/catalog/CoverMarks.tsx) · [GameGrid](src/features/catalog/GameGrid.tsx) · [Library](src/features/library/Library.tsx)

| Archivo original | Eventos y líneas |
|---|---|
| [screens/my_games/games_tab.dart](lib/screens/my_games/games_tab.dart) | `onAction` [206](lib/screens/my_games/games_tab.dart#L206) · `onClear` [250](lib/screens/my_games/games_tab.dart#L250) · `onReturn` [408](lib/screens/my_games/games_tab.dart#L408) |
| [screens/my_games/my_games_screen.dart](lib/screens/my_games/my_games_screen.dart) | `onRefresh` [118](lib/screens/my_games/my_games_screen.dart#L118) · `onTabSelected` [143](lib/screens/my_games/my_games_screen.dart#L143) · `onReturn` [180](lib/screens/my_games/my_games_screen.dart#L180) · `onTap` [253](lib/screens/my_games/my_games_screen.dart#L253) |
| [widgets/corpus_game_grid.dart](lib/widgets/corpus_game_grid.dart) | `onReturn` [63](lib/widgets/corpus_game_grid.dart#L63), [135](lib/widgets/corpus_game_grid.dart#L135), [191](lib/widgets/corpus_game_grid.dart#L191) · `onTap` [71](lib/widgets/corpus_game_grid.dart#L71), [136](lib/widgets/corpus_game_grid.dart#L136), [192](lib/widgets/corpus_game_grid.dart#L192) · `itemBuilder` [127](lib/widgets/corpus_game_grid.dart#L127) |
| [widgets/game_card.dart](lib/widgets/game_card.dart) | `onEnter` [316](lib/widgets/game_card.dart#L316) · `onExit` [317](lib/widgets/game_card.dart#L317) · `onTap` [323](lib/widgets/game_card.dart#L323) |

## Navegación

Rutas, pestañas, restauración, enlaces profundos, navegación de escritorio y móvil.

Componentes web relacionados · [AppBar](src/app/AppBar.tsx) · [Sidebar](src/app/Sidebar.tsx) · [TabLayout](src/app/TabLayout.tsx) · [routes](src/app/routes.tsx) · [Carousel](src/ui/Carousel.tsx) · [SectionNav](src/ui/SectionNav.tsx) · [Tabs](src/ui/Tabs.tsx)

| Archivo original | Eventos y líneas |
|---|---|
| [screens/main/main_screen_controller.dart](lib/screens/main/main_screen_controller.dart) | `onNewPendingRequest` [199](lib/screens/main/main_screen_controller.dart#L199) · `onPendingChanged` [203](lib/screens/main/main_screen_controller.dart#L203) · `onReconnected` [207](lib/screens/main/main_screen_controller.dart#L207), [244](lib/screens/main/main_screen_controller.dart#L244), [267](lib/screens/main/main_screen_controller.dart#L267) · `onInsert` [222](lib/screens/main/main_screen_controller.dart#L222) · `onChanged` [263](lib/screens/main/main_screen_controller.dart#L263) |
| [screens/main_screen.dart](lib/screens/main_screen.dart) | `onNavigateToSearch` [86](lib/screens/main_screen.dart#L86) · `onNavigateToExplore` [87](lib/screens/main_screen.dart#L87) · `onInitialLoadComplete` [91](lib/screens/main_screen.dart#L91) · `onGenerateRoute` [472](lib/screens/main_screen.dart#L472) · `onTap` [540](lib/screens/main_screen.dart#L540), [573](lib/screens/main_screen.dart#L573), [623](lib/screens/main_screen.dart#L623), [671](lib/screens/main_screen.dart#L671) · `onPopInvokedWithResult` [843](lib/screens/main_screen.dart#L843) · `onNotification` [873](lib/screens/main_screen.dart#L873) |
| [widgets/corpus_nav_icon.dart](lib/widgets/corpus_nav_icon.dart) | Sin argumentos de interacción detectados |
| [widgets/desktop_horizontal_scroll_wrapper.dart](lib/widgets/desktop_horizontal_scroll_wrapper.dart) | `onNotification` [113](lib/widgets/desktop_horizontal_scroll_wrapper.dart#L113) · `onPressed` [127](lib/widgets/desktop_horizontal_scroll_wrapper.dart#L127), [137](lib/widgets/desktop_horizontal_scroll_wrapper.dart#L137), [178](lib/widgets/desktop_horizontal_scroll_wrapper.dart#L178) |
| [widgets/edge_swipe_back_detector.dart](lib/widgets/edge_swipe_back_detector.dart) | `onHorizontalDragStart` [42](lib/widgets/edge_swipe_back_detector.dart#L42) · `onHorizontalDragUpdate` [47](lib/widgets/edge_swipe_back_detector.dart#L47) · `onHorizontalDragEnd` [56](lib/widgets/edge_swipe_back_detector.dart#L56) · `onHorizontalDragCancel` [67](lib/widgets/edge_swipe_back_detector.dart#L67) |

## Elementos compartidos

Infraestructura general, estilos, tipos, recursos y componentes compartidos.

Componentes web relacionados · [main](src/main.tsx) · [Install](src/platform/Install.tsx) · [Dialog](src/ui/Dialog.tsx) · [DragHandle](src/ui/DragHandle.tsx) · [Primitives](src/ui/Primitives.tsx) · [Skeleton](src/ui/Skeleton.tsx)

| Archivo original | Eventos y líneas |
|---|---|
| [widgets/coop_badge.dart](lib/widgets/coop_badge.dart) | `onTap` [32](lib/widgets/coop_badge.dart#L32) |
| [widgets/corpus_icon_kind.dart](lib/widgets/corpus_icon_kind.dart) | Sin argumentos de interacción detectados |
| [widgets/corpus_network_image.dart](lib/widgets/corpus_network_image.dart) | Sin argumentos de interacción detectados |
| [widgets/corpus_section_title.dart](lib/widgets/corpus_section_title.dart) | `onComplete` [110](lib/widgets/corpus_section_title.dart#L110) |
| [widgets/corpus_tabler_icon.dart](lib/widgets/corpus_tabler_icon.dart) | Sin argumentos de interacción detectados |
| [widgets/corpus_tabler_icon_builders.dart](lib/widgets/corpus_tabler_icon_builders.dart) | Sin argumentos de interacción detectados |
| [widgets/corpus_user_avatar.dart](lib/widgets/corpus_user_avatar.dart) | Sin argumentos de interacción detectados |
| [widgets/paginated_scroll_mixin.dart](lib/widgets/paginated_scroll_mixin.dart) | Sin argumentos de interacción detectados |
| [widgets/system_chrome_wrapper.dart](lib/widgets/system_chrome_wrapper.dart) | Sin argumentos de interacción detectados |
| [widgets/tabler_icons.dart](lib/widgets/tabler_icons.dart) | Sin argumentos de interacción detectados |
| [widgets/typewriter_text.dart](lib/widgets/typewriter_text.dart) | Sin argumentos de interacción detectados |
