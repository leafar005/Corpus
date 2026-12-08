import 'package:flutter/widgets.dart';

import '../services/user_settings_service.dart';

/// Pestañas principales de la aplicación, en el orden exacto de navegación.
enum CorpusTab {
  home,
  explore,
  activity,
  myGames,
  profile;

  /// Convierte un índice entero a [CorpusTab] acotándolo al rango válido.
  static CorpusTab fromIndex(int index) =>
      CorpusTab.values[index.clamp(0, CorpusTab.values.length - 1)];
}

/// Contenedor explícito del estado de sesión del usuario autenticado o invitado.
///
/// Sustituye los `ValueNotifier` mutables globales en `lib/globals.dart`
/// (`[ARQ-02]`), garantizando aislamiento entre sesiones y limpieza automática al
/// cerrar o cambiar de cuenta en `AuthGate`.
class SessionState {
  SessionState({this.enablePeriodicAnimations = true})
    : _tabScrollToTop = {
        for (final tab in CorpusTab.values) tab: ValueNotifier<int>(0),
      };

  static SessionState _instance = SessionState();

  /// Instancia activa de la sesión actual (usada como fallback fuera del árbol de widgets).
  static SessionState get instance {
    if (_instance.isDisposed) {
      _instance = SessionState(
        enablePeriodicAnimations: _instance.enablePeriodicAnimations,
      );
    }
    return _instance;
  }

  /// Reemplaza la instancia activa de sesión (llamado desde `AuthGate` o tests).
  static void setCurrent(SessionState next) {
    _instance = next;
  }

  final ValueNotifier<int> libraryUpdate = ValueNotifier<int>(0);
  final ValueNotifier<int> groupsUpdate = ValueNotifier<int>(0);
  final ValueNotifier<Set<String>> onlineUsers = ValueNotifier<Set<String>>(
    <String>{},
  );
  final ValueNotifier<Set<String>> viewedStoryIds = ValueNotifier<Set<String>>(
    <String>{},
  );
  final ValueNotifier<int> unreadActivityCount = ValueNotifier<int>(0);
  final ValueNotifier<int> unreadFriendRequestsCount = ValueNotifier<int>(0);
  final ValueNotifier<int> unreadNotificationsCount = ValueNotifier<int>(0);
  final ValueNotifier<int> currentTabIndex = ValueNotifier<int>(0);
  final ValueNotifier<int> mobileGridColumns = ValueNotifier<int>(
    UserSettingsService.defaultMobileGridColumns,
  );
  final ValueNotifier<bool> floatingMobileNav = ValueNotifier<bool>(
    UserSettingsService.defaultFloatingMobileNav,
  );
  final ValueNotifier<int> homeAppearanceUpdate = ValueNotifier<int>(0);
  final ValueNotifier<int> infoTabAppearanceUpdate = ValueNotifier<int>(0);

  final Map<CorpusTab, ValueNotifier<int>> _tabScrollToTop;

  /// Controla si los carruseles/tickers periódicos están activos por defecto.
  bool enablePeriodicAnimations;
  bool _isDisposed = false;

  /// Indica si este contenedor ya fue liberado con [dispose].
  bool get isDisposed => _isDisposed;

  /// Pestaña seleccionada actualmente tipada como [CorpusTab].
  CorpusTab get currentTab => CorpusTab.fromIndex(currentTabIndex.value);

  /// Selecciona una pestaña por enum [CorpusTab].
  void selectTab(CorpusTab tab) {
    if (_isDisposed) return;
    currentTabIndex.value = tab.index;
  }

  /// Notifica a los listeners que la biblioteca del usuario ha cambiado.
  void notifyLibraryUpdated() {
    if (_isDisposed) return;
    libraryUpdate.value++;
  }

  /// Notifica a los listeners que las colecciones personalizadas del usuario han cambiado.
  void notifyGroupsUpdated() {
    if (_isDisposed) return;
    groupsUpdate.value++;
  }

  /// Notifica que cambió la configuración de apariencia del inicio.
  void notifyHomeAppearanceUpdated() {
    if (_isDisposed) return;
    homeAppearanceUpdate.value++;
  }

  /// Notifica que cambió la configuración de la pestaña Información.
  void notifyInfoTabAppearanceUpdated() {
    if (_isDisposed) return;
    infoTabAppearanceUpdate.value++;
  }

  /// Marca optimísticamente un conjunto de historias como vistas en esta sesión.
  void markStoriesViewedLocal(Iterable<String> ids) {
    if (_isDisposed) return;
    final current = viewedStoryIds.value;
    final next = Set<String>.from(current)..addAll(ids);
    if (next.length == current.length) return;
    viewedStoryIds.value = next;
  }

  /// Devuelve el notificador de scroll-to-top para [tab].
  ValueNotifier<int> scrollToTopFor(CorpusTab tab) => _tabScrollToTop[tab]!;

  /// Devuelve el notificador de scroll-to-top por índice de pestaña.
  ValueNotifier<int> scrollToTopForIndex(int index) =>
      scrollToTopFor(CorpusTab.fromIndex(index));

  /// Dispara un scroll-to-top en la pestaña [tab].
  void triggerScrollToTop(CorpusTab tab) {
    if (_isDisposed) return;
    scrollToTopFor(tab).value++;
  }

  /// Dispara un scroll-to-top en la pestaña por índice.
  void triggerScrollToTopIndex(int index) {
    triggerScrollToTop(CorpusTab.fromIndex(index));
  }

  /// Restablece todos los notificadores de sesión a sus valores iniciales.
  void resetValuesToDefaults() {
    if (_isDisposed) return;
    libraryUpdate.value = 0;
    groupsUpdate.value = 0;
    onlineUsers.value = <String>{};
    viewedStoryIds.value = <String>{};
    unreadActivityCount.value = 0;
    unreadFriendRequestsCount.value = 0;
    unreadNotificationsCount.value = 0;
    currentTabIndex.value = 0;
    for (final notifier in _tabScrollToTop.values) {
      notifier.value = 0;
    }
    mobileGridColumns.value = UserSettingsService.defaultMobileGridColumns;
    floatingMobileNav.value = UserSettingsService.defaultFloatingMobileNav;
    homeAppearanceUpdate.value = 0;
    infoTabAppearanceUpdate.value = 0;
  }

  /// Libera todos los [ValueNotifier] de esta sesión (idempotente).
  void dispose() {
    if (_isDisposed) return;
    _isDisposed = true;
    libraryUpdate.dispose();
    groupsUpdate.dispose();
    onlineUsers.dispose();
    viewedStoryIds.dispose();
    unreadActivityCount.dispose();
    unreadFriendRequestsCount.dispose();
    unreadNotificationsCount.dispose();
    currentTabIndex.dispose();
    for (final notifier in _tabScrollToTop.values) {
      notifier.dispose();
    }
    mobileGridColumns.dispose();
    floatingMobileNav.dispose();
    homeAppearanceUpdate.dispose();
    infoTabAppearanceUpdate.dispose();
  }
}

/// Expone el [SessionState] activo en el árbol de widgets.
class SessionScope extends InheritedWidget {
  const SessionScope({
    super.key,
    required this.state,
    required super.child,
  });

  final SessionState state;

  /// Devuelve el [SessionState] más cercano en el árbol o [SessionState.instance].
  static SessionState of(BuildContext context, {bool listen = false}) {
    final scope = listen
        ? context.dependOnInheritedWidgetOfExactType<SessionScope>()
        : context.getInheritedWidgetOfExactType<SessionScope>();
    final state = scope?.state;
    if (state != null && !state.isDisposed) {
      return state;
    }
    return SessionState.instance;
  }

  /// Devuelve el [SessionState] del ancestro si existe y sigue vivo, o `null`.
  static SessionState? maybeOf(BuildContext context, {bool listen = false}) {
    final scope = listen
        ? context.dependOnInheritedWidgetOfExactType<SessionScope>()
        : context.getInheritedWidgetOfExactType<SessionScope>();
    final state = scope?.state;
    if (state == null || state.isDisposed) return null;
    return state;
  }

  @override
  bool updateShouldNotify(SessionScope oldWidget) =>
      !identical(state, oldWidget.state);
}
