import 'dart:async';
import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'home/home_screen.dart';
import 'library/search_screen.dart';
import 'activity/activity_screen.dart';
import 'profile/profile_screen.dart';
import 'my_games/my_games_screen.dart';
import '../services/user_settings_service.dart';
import '../state/session_state.dart';
import '../theme/corpus_theme_extension.dart';
import '../utils/web_js.dart';
import 'package:corpus/routes/app_routes.dart';
import '../routes/tab_deep_route.dart';
import '../routes/deep_route_resolver.dart';
import '../routes/tab_url_sync.dart';
import '../services/deep_link_service.dart';
import 'package:corpus/globals.dart';
import '../widgets/edge_swipe_back_detector.dart';
import '../routes/app_navigation_controller.dart';
import '../widgets/corpus_nav_icon.dart';
import 'package:flutter/rendering.dart';
import 'main/main_screen_controller.dart';

class MainScreen extends StatefulWidget {
  const MainScreen({super.key});

  @override
  State<MainScreen> createState() => _MainScreenState();
}

class _MainScreenState extends State<MainScreen>
    with WidgetsBindingObserver, TickerProviderStateMixin {
  int _currentIndex = 0;
  int _tabSwitchEpoch = 0;
  StreamSubscription<void>? _webPopStateSub;
  late final MainScreenController _badgeController;

  late final AnimationController _navCollapseController;
  late final Animation<double> _navCollapseAnim;
  final ValueNotifier<bool> _showFloatingSolidLabels = ValueNotifier<bool>(true);
  bool _isNavCollapsed = false;

  final List<GlobalKey<NavigatorState>> _navigatorKeys = [
    GlobalKey<NavigatorState>(),
    GlobalKey<NavigatorState>(),
    GlobalKey<NavigatorState>(),
    GlobalKey<NavigatorState>(),
    GlobalKey<NavigatorState>(),
  ];

  // Un observer por pestaña: mantiene la URL del navegador (web) alineada
  // con lo que haya arriba de la pila de esa pestaña (juego, perfil,
  // reseña, logros...). Ver routes/tab_url_sync.dart.
  late final List<TabUrlSyncObserver> _tabUrlObservers = List.generate(
    5,
    (i) => TabUrlSyncObserver(i),
  );

  /// Orden de precarga escalonada tras completar la carga inicial de Inicio:
  /// Actividad → Perfil → Explorar → Mis juegos.
  static const List<CorpusTab> _backgroundPrefetchOrder = [
    CorpusTab.activity,
    CorpusTab.profile,
    CorpusTab.explore,
    CorpusTab.myGames,
  ];

  /// Intervalo entre el montaje en segundo plano de cada pestaña para repartir
  /// build/layout, decodificación de imágenes y peticiones de red.
  static const Duration _tabPrefetchInterval = Duration(milliseconds: 450);

  Timer? _tabPrefetchTimer;
  bool _backgroundPrefetchStarted = false;

  // La pestaña inicial se determina síncronamente en initState (URL web o deep link)
  // para evitar instanciar HomeScreen (0) innecesariamente al abrir otra pestaña.
  final Set<int> _initializedTabs = <int>{};
  late final List<Widget?> _screens = List.filled(5, null);

  Widget _getScreen(int index) {
    if (_screens[index] == null) {
      _screens[index] = switch (index) {
        0 => HomeScreen(
          onNavigateToSearch: () => _onTabTapped(1),
          onNavigateToExplore: (query) {
            ExploreNavigation.targetQuery.value = query;
            _onTabTapped(1);
          },
          onInitialLoadComplete: _onHomeInitialLoadComplete,
        ),
        1 => const SearchScreen(),
        2 => const ActivityScreen(),
        3 => const MyGamesScreen(),
        4 => const ProfileScreen(),
        _ => const SizedBox.shrink(),
      };
    }
    return _screens[index]!;
  }

  @override
  void initState() {
    super.initState();
    _navCollapseController = AnimationController(
      vsync: this,
      duration: const Duration(milliseconds: 260),
      reverseDuration: const Duration(milliseconds: 200),
    );
    _navCollapseAnim = CurvedAnimation(
      parent: _navCollapseController,
      curve: Curves.easeOutCubic,
      reverseCurve: Curves.easeOutCubic,
    );
    _navCollapseAnim.addListener(_onNavCollapseChanged);
    WidgetsBinding.instance.addObserver(this);
    AppNavigationController.instance.registerTabNavigatorKeys(_navigatorKeys);
    AppNavigationController.instance.registerRootNavigatorKey(
      DeepLinkService.navigatorKey,
    );
    _badgeController = MainScreenController(
      isOnActivityTab: () => _currentIndex == CorpusTab.activity.index,
      sessionState: SessionScope.of(context),
    );
    AppNavigationController.instance.onTabSwitchedByBrowser = (newTab) {
      if (!mounted) return;
      _tabSwitchEpoch++;
      _setNavCollapsed(false);
      setState(() {
        _currentIndex = newTab;
        _initializedTabs.add(newTab);
      });
      _cancelPrefetchTimerIfAllInitialized();
      final session = SessionScope.of(context);
      session.currentTabIndex.value = newTab;
      if (newTab == CorpusTab.activity.index) {
        _badgeController.markActivityRead();
      } else if (newTab == CorpusTab.profile.index) {
        session.unreadFriendRequestsCount.value = 0;
      }
      if (MainScreenController.shouldPersistTab) {
        unawaited(UserSettingsService().setMainTabIndex(newTab));
      }
    };
    if (kIsWeb) {
      final pathname = getWebPathname();
      final fromUrl = pathname != null
          ? AppRoutes.tabIndexFromPublicPath(pathname)
          : null;
      if (fromUrl != null && fromUrl >= 0 && fromUrl < 5) {
        _currentIndex = fromUrl;
      }
    } else {
      final pending = DeepLinkService.pendingTab.value;
      if (pending != null && pending >= 0 && pending < 5) {
        _currentIndex = pending;
      }
    }
    _initializedTabs.add(_currentIndex);
    _getScreen(_currentIndex);
    _loadSavedTab();
    if (kIsWeb) {
      _webPopStateSub = webPopStateStream().listen((state) {
        final pathname = getWebPathname();
        if (pathname == null) return;
        AppNavigationController.instance.handleBrowserPopState(state, pathname);
      });
    }
    // Señalar al splash HTML que ya tenemos la UI lista para mostrar.
    // Consumir además cualquier deep link pendiente capturado en cold start.
    WidgetsBinding.instance.addPostFrameCallback((_) {
      dispatchCorpusReady();
      _onPendingTab();
      unawaited(DeepLinkService.flushPendingNavigation());
    });
    DeepLinkService.pendingTab.addListener(_onPendingTab);
    _badgeController.init();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed) {
      if (_currentIndex == CorpusTab.activity.index) {
        // Seguimos "dentro" de Actividad: cualquier cosa nueva llegada
        // mientras estábamos en segundo plano también se marca como leída.
        _badgeController.markActivityRead();
      }
      // Recalculamos los contadores por si el WebSocket se cerró mientras
      // estábamos en segundo plano y perdimos eventos de Realtime.
      _badgeController.fetchInitialBadges();
      if (_backgroundPrefetchStarted && _tabPrefetchTimer == null) {
        _scheduleNextTabPrefetch();
      }
    }
  }

  void _onHomeInitialLoadComplete() {
    if (_backgroundPrefetchStarted || !mounted) return;
    _backgroundPrefetchStarted = true;
    _scheduleNextTabPrefetch();
  }

  void _scheduleNextTabPrefetch() {
    _tabPrefetchTimer?.cancel();
    final hasRemaining = _backgroundPrefetchOrder.any(
      (tab) => !_initializedTabs.contains(tab.index),
    );
    if (!hasRemaining) {
      _tabPrefetchTimer = null;
      return;
    }
    _tabPrefetchTimer = Timer(_tabPrefetchInterval, _prefetchNextTab);
  }

  void _prefetchNextTab() {
    _tabPrefetchTimer = null;
    if (!mounted) return;

    final lifecycle = WidgetsBinding.instance.lifecycleState;
    if (lifecycle == AppLifecycleState.paused ||
        lifecycle == AppLifecycleState.detached ||
        lifecycle == AppLifecycleState.hidden) {
      return;
    }

    CorpusTab? nextTab;
    for (final tab in _backgroundPrefetchOrder) {
      if (!_initializedTabs.contains(tab.index)) {
        nextTab = tab;
        break;
      }
    }
    if (nextTab == null) return;

    setState(() {
      _initializedTabs.add(nextTab!.index);
    });

    _scheduleNextTabPrefetch();
  }

  void _cancelPrefetchTimerIfAllInitialized() {
    if (_backgroundPrefetchOrder.every(
      (tab) => _initializedTabs.contains(tab.index),
    )) {
      _tabPrefetchTimer?.cancel();
      _tabPrefetchTimer = null;
    }
  }

  // Badge y canal Realtime delegados a MainScreenController (_badgeController).

  void _onNavCollapseChanged() {
    final show = _navCollapseAnim.value < 0.5;
    if (_showFloatingSolidLabels.value != show) {
      _showFloatingSolidLabels.value = show;
    }
  }

  void _onPendingTab() {
    final index = DeepLinkService.pendingTab.value;
    if (index != null) {
      DeepLinkService.pendingTab.value = null;
      if (index >= 0 && index < 5) {
        _onTabTapped(index);
      }
    }
  }

  @override
  void dispose() {
    _tabPrefetchTimer?.cancel();
    _tabPrefetchTimer = null;
    AppNavigationController.instance.onTabSwitchedByBrowser = null;
    WidgetsBinding.instance.removeObserver(this);
    DeepLinkService.pendingTab.removeListener(_onPendingTab);
    _navCollapseAnim.removeListener(_onNavCollapseChanged);
    _showFloatingSolidLabels.dispose();
    _badgeController.dispose();
    _webPopStateSub?.cancel();
    _navCollapseController.dispose();
    super.dispose();
  }

  // _shouldPersistTab → MainScreenController.shouldPersistTab

  Future<void> _loadSavedTab() async {
    final epoch = _tabSwitchEpoch;
    if (kIsWeb) {
      final pathname = getWebPathname();
      if (pathname != null) {
        final fromUrl = AppRoutes.tabIndexFromPublicPath(pathname);
        if (fromUrl != null && fromUrl >= 0 && fromUrl < 5) {
          final subRoute = parseTabDeepRoute(
            AppRoutes.subSegmentsFromPublicPath(pathname),
          );
          if (mounted) {
            if (_currentIndex != fromUrl || !_initializedTabs.contains(fromUrl)) {
              setState(() {
                _currentIndex = fromUrl;
                _initializedTabs.add(fromUrl);
              });
            }
            SessionScope.of(context).currentTabIndex.value = fromUrl;
            if (fromUrl == CorpusTab.activity.index) {
              _badgeController.markActivityRead();
            }
            if (subRoute != null) {
              WidgetsBinding.instance.addPostFrameCallback((_) async {
                if (!mounted || epoch != _tabSwitchEpoch) return;
                await _resolveAndPushSubRoute(
                  fromUrl,
                  subRoute,
                  expectedEpoch: epoch,
                );
              });
            }
          }
          return;
        }
      }
    }

    if (DeepLinkService.pendingTab.value != null) {
      _onPendingTab();
      return;
    }

    if (!MainScreenController.shouldPersistTab) return;
    final rawIndex = await UserSettingsService().getMainTabIndex();
    final savedIndex = (rawIndex >= 0 && rawIndex < 5) ? rawIndex : 0;
    if (!mounted || epoch != _tabSwitchEpoch) return;
    if (DeepLinkService.pendingTab.value != null) {
      _onPendingTab();
      return;
    }
    setState(() {
      _currentIndex = savedIndex;
      _initializedTabs.add(savedIndex);
    });
    SessionScope.of(context).currentTabIndex.value = savedIndex;
    if (savedIndex == CorpusTab.activity.index) {
      _badgeController.markActivityRead();
    }
    if (kIsWeb) {
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (!mounted || epoch != _tabSwitchEpoch || _currentIndex != savedIndex) {
          return;
        }
        final rootToken =
            AppNavigationController.instance
                .framesFor(savedIndex)
                .firstOrNull
                ?.token ??
            0;
        setWebPath(
          AppRoutes.publicPathForTab(savedIndex),
          replace: true,
          state: {'tab': savedIndex, 'depth': 0, 'token': rootToken},
        );
      });
    }
  }

  /// Resuelve [subRoute] (con su fetch de datos) y la empuja en la pestaña
  /// [tabIndex]. Si el recurso ya no existe (id inventado en la URL, o el
  /// juego/reseña se borró), deja la pestaña en su raíz y corrige la URL
  /// para no dejar un enlace roto en la barra de direcciones.
  Future<void> _resolveAndPushSubRoute(
    int tabIndex,
    TabDeepRoute subRoute, {
    required int expectedEpoch,
  }) async {
    final route = await DeepRouteResolver.buildRoute(subRoute);
    if (!mounted || expectedEpoch != _tabSwitchEpoch || _currentIndex != tabIndex) {
      return;
    }
    final nav = _navigatorKeys[tabIndex].currentState;
    if (nav == null) return;
    if (route == null) {
      if (kIsWeb &&
          SessionScope.of(context).currentTabIndex.value == tabIndex) {
        final rootToken =
            AppNavigationController.instance
                .framesFor(tabIndex)
                .firstOrNull
                ?.token ??
            0;
        setWebPath(
          AppRoutes.publicPathForTab(tabIndex),
          replace: true,
          state: {'tab': tabIndex, 'depth': 0, 'token': rootToken},
        );
      }
      return;
    }
    nav.push(route);
  }

  void _onTabTapped(int index) {
    if (index < 0 || index >= 5) return;
    _tabSwitchEpoch++;
    _setNavCollapsed(false);
    final session = SessionScope.of(context);
    if (index == _currentIndex) {
      final truncated =
          AppNavigationController.instance.framesFor(index).length > 1;
      _navigatorKeys[index].currentState?.popUntil((route) => route.isFirst);
      if (truncated) {
        AppNavigationController.instance.truncateStack(index, keepFirst: true);
        AppNavigationController.instance.replaceCurrentUrlWithRoot(index);
      }

      // Señal a la pantalla raíz para que haga scroll al inicio y, si aplica,
      // resetee su estado interno (p. ej. sub-pestaña del perfil).
      session.triggerScrollToTopIndex(index);

      // Si ya estamos en Actividad y el badge quedó "pegado" por cualquier
      // motivo (p. ej. llegó actividad nueva mientras estábamos aquí y no se
      // marcó como leída), volver a tocar el icono también lo limpia.
      if (index == CorpusTab.activity.index &&
          session.unreadActivityCount.value != 0) {
        _badgeController.markActivityRead();
      }
      return;
    }

    if (index == CorpusTab.activity.index) {
      // Al entrar a Actividad, reseteamos badge y lo persistimos en servidor.
      _badgeController.markActivityRead();
    }

    if (index == CorpusTab.profile.index) {
      // Al abrir la pestaña Perfil, reseteamos el badge de solicitudes.
      session.unreadFriendRequestsCount.value = 0;
    }

    setState(() {
      _currentIndex = index;
      _initializedTabs.add(index); // Marca la pestaña como inicializada
    });
    _cancelPrefetchTimerIfAllInitialized();
    session.currentTabIndex.value = index;
    if (MainScreenController.shouldPersistTab) {
      unawaited(UserSettingsService().setMainTabIndex(index));
    }

    AppNavigationController.instance.recordTabSwitch(index);
  }

  void _onNavBarItemTapped(int index) {
    _setNavCollapsed(false);
    _onTabTapped(index);
  }

  Widget _buildNavigator(int index) {
    // Si la pestaña aún no ha sido visitada, no la construimos (nil widget)
    if (!_initializedTabs.contains(index)) {
      return const SizedBox.shrink();
    }
    final isOffstage = _currentIndex != index;
    return ExcludeFocus(
      excluding: isOffstage,
      child: TickerMode(
        enabled: !isOffstage,
        child: Offstage(
          offstage: isOffstage,
          child: Navigator(
            key: _navigatorKeys[index],
            observers: [_tabUrlObservers[index]],
            onGenerateRoute: (routeSettings) {
              final tabRoute = switch (index) {
                0 => AppRoutes.tabHome,
                1 => AppRoutes.tabSearch,
                2 => AppRoutes.tabActivity,
                3 => AppRoutes.tabMyGames,
                4 => AppRoutes.tabProfile,
                _ => AppRoutes.tabHome,
              };
              return MaterialPageRoute(
                settings: RouteSettings(name: tabRoute),
                builder: (context) => _getScreen(index),
              );
            },
          ),
        ),
      ),
    );
  }

  String _getDynamicLogoFullPath(BuildContext context) {
    final color = themeNotifier.seedColor;
    if (color == Colors.orange) {
      return 'assets/images/logo_full/logo_full_orange.png';
    }
    if (color == Colors.amber) {
      return 'assets/images/logo_full/logo_full_amber.png';
    }
    if (color == Colors.green) {
      return 'assets/images/logo_full/logo_full_green.png';
    }
    if (color == Colors.teal) {
      return 'assets/images/logo_full/logo_full_teal.png';
    }
    if (color == Colors.blueAccent) {
      return 'assets/images/logo_full/logo_full_blueAccent.png';
    }
    if (color == Colors.redAccent) {
      return 'assets/images/logo_full/logo_full_redAccent.png';
    }
    if (color == Colors.pinkAccent) {
      return 'assets/images/logo_full/logo_full_pinkAccent.png';
    }

    final isDark = Theme.of(context).brightness == Brightness.dark;
    return isDark
        ? 'assets/images/logo_full/logo_full_default.png'
        : 'assets/images/logo_full/logo_full_light.png';
  }

  Widget _buildTopNavigationBar(BuildContext context) {
    return Container(
      height: 60,
      padding: const EdgeInsets.symmetric(horizontal: 40),
      decoration: BoxDecoration(
        color: Theme.of(context).colorScheme.surface,
        border: Border(
          bottom: BorderSide(
            color: Theme.of(context).colorScheme.outlineVariant,
            width: 1,
          ),
        ),
      ),
      child: Row(
        children: [
          MouseRegion(
            cursor: SystemMouseCursors.click,
            child: GestureDetector(
              onTap: () => _onTabTapped(0),
              child: Image.asset(
                _getDynamicLogoFullPath(context),
                height: 60,
                cacheHeight: 180,
                filterQuality: FilterQuality.high,
                isAntiAlias: true,
              ),
            ),
          ),
          const Spacer(),
          _buildTopNavItem(0, 'Inicio'),
          const SizedBox(width: 16),
          _buildTopNavItem(1, 'Explorar'),
          const SizedBox(width: 16),
          _buildTopNavItem(2, 'Actividad'),
          const SizedBox(width: 16),
          _buildTopNavItem(3, 'Mis juegos'),
          const SizedBox(width: 16),
          _buildTopNavItem(4, 'Perfil'),
        ],
      ),
    );
  }

  Widget _buildTopNavItem(int index, String label) {
    final ext = CorpusThemeExtension.of(context);
    final isSelected = _currentIndex == index;
    final color = isSelected
        ? Theme.of(context).colorScheme.primary
        : Theme.of(context).colorScheme.onSurfaceVariant;

    return InkWell(
      onTap: () => _onTabTapped(index),
      borderRadius: ext.radiusSmall,
      child: Padding(
        padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 8),
        child: Row(
          children: [
            _withNavBadge(
              index,
              CorpusNavIcon(tabIndex: index, color: color, size: 20),
            ),
            const SizedBox(width: 8),
            Text(
              label,
              style: TextStyle(
                color: color,
                fontWeight: isSelected ? FontWeight.bold : FontWeight.normal,
              ),
            ),
          ],
        ),
      ),
    );
  }

  BottomNavigationBarItem _solidNavItem(
    int index,
    String label, {
    bool badge = false,
  }) {
    final scheme = Theme.of(context).colorScheme;
    final inactive = scheme.onSurfaceVariant;
    final active = scheme.primary;
    Widget icon = CorpusNavIcon(tabIndex: index, color: inactive);
    Widget activeIcon = CorpusNavIcon(tabIndex: index, color: active);
    if (badge) {
      icon = _withNavBadge(index, icon);
      activeIcon = _withNavBadge(index, activeIcon);
    }
    return BottomNavigationBarItem(
      icon: icon,
      activeIcon: activeIcon,
      label: label,
    );
  }

  Widget _buildSolidNavBar(BuildContext context, {required bool isFloating}) {
    if (!isFloating) {
      return RepaintBoundary(
        child: BottomNavigationBar(
          currentIndex: _currentIndex,
          onTap: _onTabTapped,
          type: BottomNavigationBarType.fixed,
          backgroundColor: Theme.of(context).colorScheme.surface,
          selectedItemColor: Theme.of(context).colorScheme.primary,
          unselectedItemColor: Theme.of(context).colorScheme.onSurfaceVariant,
          items: [
            _solidNavItem(0, 'Inicio'),
            _solidNavItem(1, 'Explorar'),
            _solidNavItem(2, 'Actividad', badge: true),
            _solidNavItem(3, 'Mis juegos'),
            _solidNavItem(4, 'Perfil', badge: true),
          ],
        ),
      );
    }

    final theme = Theme.of(context);
    final surfaceHighest = theme.colorScheme.surfaceContainerHighest;
    final outlineBorderColor = theme.colorScheme.outlineVariant.withValues(
      alpha: 0.35,
    );
    final maxWidth = MediaQuery.sizeOf(context).width;
    const expandedHeight = 66.0;
    const verticalMargin = 12.0;
    const outerSlotHeight = expandedHeight + (verticalMargin * 2);

    final navItems = [
      _solidNavItem(0, 'Inicio'),
      _solidNavItem(1, 'Explorar'),
      _solidNavItem(2, 'Actividad', badge: true),
      _solidNavItem(3, 'Mis juegos'),
      _solidNavItem(4, 'Perfil', badge: true),
    ];

    return SafeArea(
      top: false,
      child: RepaintBoundary(
        child: SizedBox(
          height: outerSlotHeight,
          width: double.infinity,
          child: AnimatedBuilder(
            animation: _navCollapseAnim,
            child: ValueListenableBuilder<bool>(
              valueListenable: _showFloatingSolidLabels,
              builder: (context, showLabels, _) {
                return BottomNavigationBar(
                  elevation: 0,
                  currentIndex: _currentIndex,
                  onTap: _onNavBarItemTapped,
                  type: BottomNavigationBarType.fixed,
                  backgroundColor: Colors.transparent,
                  selectedItemColor: theme.colorScheme.primary,
                  unselectedItemColor: theme.colorScheme.onSurfaceVariant,
                  selectedFontSize: 12,
                  unselectedFontSize: 12,
                  showSelectedLabels: showLabels,
                  showUnselectedLabels: showLabels,
                  items: navItems,
                );
              },
            ),
            builder: (context, navBarChild) {
              final t = _navCollapseAnim.value;
              const expandedMargin = 20.0;
              var collapsedMargin = (maxWidth - 240.0) / 2;
              if (collapsedMargin < 20.0) collapsedMargin = 20.0;
              final currentMargin =
                  expandedMargin + (collapsedMargin - expandedMargin) * t;
              final currentHeight = expandedHeight - (18.0 * t); // De 66 a 48

              return Align(
                alignment: Alignment.bottomCenter,
                child: Container(
                  key: const ValueKey('floating_solid_nav_pill'),
                  height: currentHeight,
                  margin: EdgeInsets.fromLTRB(
                    currentMargin,
                    0,
                    currentMargin,
                    verticalMargin,
                  ),
                  decoration: BoxDecoration(
                    color: surfaceHighest,
                    borderRadius: BorderRadius.circular(30),
                    boxShadow: kIsWeb
                        ? null
                        : [
                            BoxShadow(
                              color: Colors.black.withValues(alpha: 0.15),
                              blurRadius: 12,
                              offset: const Offset(0, 4),
                            ),
                          ],
                    border: kIsWeb
                        ? Border.all(color: outlineBorderColor)
                        : null,
                  ),
                  child: ClipRRect(
                    borderRadius: BorderRadius.circular(30),
                    child: OverflowBox(
                      maxHeight: expandedHeight,
                      alignment: Alignment.topCenter,
                      child: navBarChild!,
                    ),
                  ),
                ),
              );
            },
          ),
        ),
      ),
    );
  }

  // ─── Helpers de badge ────────────────────────────────────────────────────

  /// Envuelve [child] con un badge según [tabIndex]:
  /// - índice 2 (Actividad): badge con unreadActivityCount
  /// - índice 4 (Perfil): badge con unreadFriendRequestsCount
  Widget _withNavBadge(int tabIndex, Widget child) {
    final session = SessionScope.of(context);
    if (tabIndex == CorpusTab.activity.index) {
      return ValueListenableBuilder<int>(
        valueListenable: session.unreadActivityCount,
        builder: (context, count, _) {
          if (count == 0) return child;
          return Stack(
            clipBehavior: Clip.none,
            children: [
              child,
              Positioned(right: -6, top: -4, child: _buildBadgeDot(count)),
            ],
          );
        },
      );
    }
    if (tabIndex == CorpusTab.profile.index) {
      return ValueListenableBuilder<int>(
        valueListenable: session.unreadFriendRequestsCount,
        builder: (context, count, _) {
          if (count == 0) return child;
          return Stack(
            clipBehavior: Clip.none,
            children: [
              child,
              Positioned(right: -6, top: -4, child: _buildBadgeDot(count)),
            ],
          );
        },
      );
    }
    return child;
  }

  /// Punto/número rojo del badge.
  Widget _buildBadgeDot(int count) {
    final label = count > 9 ? '9+' : '$count';
    return Container(
      constraints: const BoxConstraints(minWidth: 16, minHeight: 16),
      padding: const EdgeInsets.symmetric(horizontal: 4, vertical: 1),
      decoration: BoxDecoration(
        color: Colors.red.shade600,
        borderRadius: BorderRadius.circular(10),
        border: Border.all(color: Colors.white, width: 1.2),
        boxShadow: [
          BoxShadow(
            color: Colors.red.withValues(alpha: 0.5),
            blurRadius: 4,
            offset: const Offset(0, 1),
          ),
        ],
      ),
      child: Text(
        label,
        style: const TextStyle(
          color: Colors.white,
          fontSize: 9,
          fontWeight: FontWeight.bold,
          height: 1.2,
        ),
        textAlign: TextAlign.center,
      ),
    );
  }

  bool _handleScrollNotification(ScrollNotification notification) {
    if (notification.metrics.axis != Axis.vertical) return false;
    final session = SessionScope.of(context);
    if (!session.floatingMobileNav.value) return false;
    if (_navigatorKeys[_currentIndex].currentState?.canPop() ?? false) {
      return false;
    }
    if (notification.metrics.maxScrollExtent < 80) return false;

    if (notification is UserScrollNotification) {
      if (notification.direction == ScrollDirection.reverse) {
        _setNavCollapsed(true);
      } else if (notification.direction == ScrollDirection.forward) {
        _setNavCollapsed(false);
      }
    }
    return false;
  }

  void _setNavCollapsed(bool collapsed) {
    if (_isNavCollapsed == collapsed) return;
    _isNavCollapsed = collapsed;
    if (collapsed) {
      _navCollapseController.forward();
    } else {
      _navCollapseController.reverse();
    }
  }

  @override
  Widget build(BuildContext context) {
    final isDesktop = MediaQuery.sizeOf(context).width > kDesktopBreakpoint;

    return PopScope(
      canPop: false,
      onPopInvokedWithResult: (didPop, result) async {
        if (didPop) return;
        if (kIsWeb) {
          return; // En web, AppNavigationController procesa el popstate nativo
        }

        final handled = AppNavigationController.instance.requestBack(
          context,
          forStack: _currentIndex,
        );
        if (!handled) {
          if (_currentIndex != 0) {
            // Si estamos en la raíz de otra pestaña, volvemos a Inicio. Vía
            // _onTabTapped (no un setState directo) para que la URL y la
            // pestaña persistida en disco también queden al día.
            _onTabTapped(0);
          } else {
            // Si estamos en la raíz de Inicio, cerramos la app
            SystemNavigator.pop();
          }
        }
      },
      child: EdgeSwipeBackDetector(
        child: ValueListenableBuilder<bool>(
          valueListenable: SessionScope.of(context).floatingMobileNav,
          child: Column(
            children: [
              if (isDesktop) _buildTopNavigationBar(context),
              Expanded(
                child: NotificationListener<ScrollNotification>(
                  onNotification: _handleScrollNotification,
                  child: RepaintBoundary(
                    child: Stack(
                      children: [
                        _buildNavigator(0),
                        _buildNavigator(1),
                        _buildNavigator(2),
                        _buildNavigator(3),
                        _buildNavigator(4),
                      ],
                    ),
                  ),
                ),
              ),
            ],
          ),
          builder: (context, isFloatingNav, bodyChild) {
            return Scaffold(
              extendBody: !isDesktop && isFloatingNav,
              body: bodyChild,
              bottomNavigationBar: isDesktop
                  ? null
                  : _buildSolidNavBar(context, isFloating: isFloatingNav),
            );
          },
        ),
      ),
    );
  }
}
