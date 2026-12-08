import 'dart:async';
import 'package:flutter/foundation.dart';
import '../../../repositories/auth_repository.dart';
import '../../../repositories/home_repository.dart';
import '../../../services/igdb_service.dart';
import '../../../services/user_settings_service.dart';
import '../../../utils/safe_change_notifier.dart';

// ─── Modelos de datos por fase ──────────────────────────────────────────────

/// Datos que llegan rápido: Supabase del usuario + SharedPreferences.
class HomePhaseOneData {
  const HomePhaseOneData({
    required this.games,
    required this.displayName,
    required this.sectionsOrder,
    required this.sectionsHidden,
    required this.anticipatedCountdownStyle,
    required this.wishlistCountdownStyle,
    required this.bundlesEndingSoonDays,
  });

  final List<Map<String, dynamic>> games;
  final String displayName;
  final List<String> sectionsOrder;
  final Set<String> sectionsHidden;
  final String anticipatedCountdownStyle;
  final String wishlistCountdownStyle;
  final int bundlesEndingSoonDays;
}

/// Datos que tardan más: IGDB + reseñas globales + wishlist anticipated.
class HomePhaseTwoData {
  const HomePhaseTwoData({
    required this.anticipatedGames,
    required this.latestReviews,
    required this.wishlistAnticipatedGames,
    required this.bundlesEndingSoon,
  });

  final List<dynamic> anticipatedGames;
  final List<Map<String, dynamic>> latestReviews;
  final List<dynamic> wishlistAnticipatedGames;
  final List<Map<String, dynamic>> bundlesEndingSoon;
}

// ────────────────────────────────────────────────────────────────────────────

/// Controller para [HomeScreen].
///
/// Encapsula `_fetchPhaseOne` y `_fetchPhaseTwo` delegando todas las consultas
/// de base de datos en [HomeRepository] y las preferencias locales/nube en
/// [UserSettingsService].
class HomeController extends SafeChangeNotifier {
  HomeController({
    HomeRepository? homeRepository,
    UserSettingsService? settingsService,
  }) : _injectedRepo = homeRepository,
       _injectedSettings = settingsService;

  final HomeRepository? _injectedRepo;
  final UserSettingsService? _injectedSettings;

  late final HomeRepository _repo = _injectedRepo ?? HomeRepository();
  late final UserSettingsService _settingsService =
      _injectedSettings ?? UserSettingsService();

  // ── Estado público ─────────────────────────────────────────────────────────

  /// Future que resuelve cuando la Fase 1 completa. Se reemplaza en [reload].
  late Future<HomePhaseOneData> phaseOneFuture;
  HomePhaseOneData? cachedPhaseOne;
  Object? phaseOneError;

  HomePhaseTwoData? phaseTwoData;
  bool phaseTwoLoaded = false;
  int _reloadGen = 0;

  bool get isGuest => _repo.isGuest;
  Stream<CorpusAuthChangeEvent> get onAuthEvent => _repo.onAuthEvent;

  // ── Ciclo de carga ─────────────────────────────────────────────────────────

  /// Inicia (o reinicia) la carga de ambas fases.
  Future<void> reload({bool clearCache = false, bool libraryOnly = false}) async {
    final gen = ++_reloadGen;
    if (clearCache) {
      cachedPhaseOne = null;
      phaseOneError = null;
      phaseTwoData = null;
      phaseTwoLoaded = false;
    }

    final future = _fetchPhaseOne();
    phaseOneFuture = future;

    final phaseOneTask = future.then(
      (data) {
        if (isDisposed || gen != _reloadGen) return;
        cachedPhaseOne = data;
        phaseOneError = null;
        notify();
      },
      onError: (Object error, StackTrace stack) {
        if (isDisposed || gen != _reloadGen) return;
        phaseOneError = error;
        notify();
      },
    );

    final Future<void> phaseTwoTask;
    if (libraryOnly && phaseTwoLoaded && phaseTwoData != null) {
      phaseTwoTask = _refreshWishlistOnly().then(
        (wishlist) {
          if (isDisposed || gen != _reloadGen) return;
          final current = phaseTwoData!;
          phaseTwoData = HomePhaseTwoData(
            anticipatedGames: current.anticipatedGames,
            latestReviews: current.latestReviews,
            wishlistAnticipatedGames: wishlist,
            bundlesEndingSoon: current.bundlesEndingSoon,
          );
          notify();
        },
        onError: (Object error, StackTrace stack) {
          debugPrint('[HomeController] Error refrescando wishlist: $error');
        },
      );
    } else {
      if (!clearCache) {
        phaseTwoData = null;
        phaseTwoLoaded = false;
      }
      phaseTwoTask = _fetchPhaseTwo().then(
        (data) {
          if (isDisposed || gen != _reloadGen) return;
          phaseTwoData = data;
          phaseTwoLoaded = true;
          notify();
        },
        onError: (Object error, StackTrace stack) {
          debugPrint('[HomeController] Error en Fase 2: $error');
          if (isDisposed || gen != _reloadGen) return;
          phaseTwoData ??= const HomePhaseTwoData(
            anticipatedGames: <dynamic>[],
            latestReviews: <Map<String, dynamic>>[],
            wishlistAnticipatedGames: <dynamic>[],
            bundlesEndingSoon: <Map<String, dynamic>>[],
          );
          phaseTwoLoaded = true;
          notify();
        },
      );
    }

    notify();
    await Future.wait<void>([phaseOneTask, phaseTwoTask]);
  }

  /// Recarga únicamente preferencias de apariencia y bundles si el umbral cambió.
  Future<void> reloadAppearance() async {
    final current = cachedPhaseOne;
    if (current == null) {
      await reload();
      return;
    }
    try {
      final appearance = await _settingsService.loadHomeAppearanceSettings();
      if (isDisposed) return;
      final daysChanged =
          appearance.bundlesDays != current.bundlesEndingSoonDays;
      final unhidBundles =
          current.sectionsHidden.contains('bundles_ending_soon') &&
          !appearance.hidden.contains('bundles_ending_soon');

      cachedPhaseOne = HomePhaseOneData(
        games: current.games,
        displayName: current.displayName,
        sectionsOrder: appearance.order,
        sectionsHidden: appearance.hidden,
        anticipatedCountdownStyle: appearance.anticipatedStyle,
        wishlistCountdownStyle: appearance.wishlistStyle,
        bundlesEndingSoonDays: appearance.bundlesDays,
      );
      phaseOneFuture = Future.value(cachedPhaseOne);
      notify();

      if ((daysChanged || unhidBundles) && phaseTwoData != null) {
        final bundles = !appearance.hidden.contains('bundles_ending_soon')
            ? await _repo.fetchActiveBundles(
                endingBefore: DateTime.now().add(
                  Duration(days: appearance.bundlesDays),
                ),
              )
            : <Map<String, dynamic>>[];
        if (isDisposed || phaseTwoData == null) return;
        final p2 = phaseTwoData!;
        phaseTwoData = HomePhaseTwoData(
          anticipatedGames: p2.anticipatedGames,
          latestReviews: p2.latestReviews,
          wishlistAnticipatedGames: p2.wishlistAnticipatedGames,
          bundlesEndingSoon: bundles,
        );
        notify();
      }
    } catch (e) {
      debugPrint('[HomeController] Error en reloadAppearance: $e');
    }
  }

  Future<List<dynamic>> _refreshWishlistOnly() async {
    final userId = _repo.currentUserId;
    if (userId == null) return const <dynamic>[];
    final wishlistGameIds = await _repo.fetchWishlistGameIds(userId);
    if (wishlistGameIds.isEmpty) return const <dynamic>[];
    return IGDBService.getUpcomingGamesByIds(wishlistGameIds);
  }

  // ── FASE 1 ─────────────────────────────────────────────────────────────────

  Future<HomePhaseOneData> _fetchPhaseOne() async {
    final appearanceFuture = _settingsService.loadHomeAppearanceSettings();
    final userData = await _repo.fetchUserPlayingPhaseOne();
    final games = userData.playingGames;

    // Screenshots: batch único de IGDB (solo IDs válidos positivos)
    final igdbIds = games
        .map((g) => (g['game_id'] as num?)?.toInt())
        .whereType<int>()
        .where((id) => id > 0)
        .toList();
    if (igdbIds.isNotEmpty) {
      try {
        final igdbData = await IGDBService.getGamesByIds(igdbIds);
        final screenshotsMap = <int, List<String>>{};
        for (final item in igdbData) {
          if (item is! Map) continue;
          final id = (item['id'] as num?)?.toInt();
          if (id == null) continue;
          final rawScreenshots = item['screenshots'];
          final screenshots = rawScreenshots is List ? rawScreenshots : const [];
          screenshotsMap[id] = screenshots
              .map(
                (s) => IGDBService.getScreenshotUrl(
                  s is Map ? s['image_id']?.toString() : null,
                ),
              )
              .where((url) => url.isNotEmpty)
              .toList();
        }
        for (final game in games) {
          final id = (game['game_id'] as num?)?.toInt();
          game['screenshots_list'] = id != null
              ? (screenshotsMap[id] ?? <String>[])
              : <String>[];
        }
      } catch (e) {
        debugPrint(
          '[HomeController] Error obteniendo capturas para inicio: $e',
        );
      }
    }

    final appearance = await appearanceFuture;
    return HomePhaseOneData(
      games: games,
      displayName: userData.displayName,
      sectionsOrder: appearance.order,
      sectionsHidden: appearance.hidden,
      anticipatedCountdownStyle: appearance.anticipatedStyle,
      wishlistCountdownStyle: appearance.wishlistStyle,
      bundlesEndingSoonDays: appearance.bundlesDays,
    );
  }

  // ── FASE 2 ─────────────────────────────────────────────────────────────────

  Future<HomePhaseTwoData> _fetchPhaseTwo() async {
    final userId = _repo.currentUserId;

    final anticipatedFuture = IGDBService.getMostAnticipatedGames().catchError((
      e,
    ) {
      debugPrint('[HomeController] Error anticipated games: $e');
      return <dynamic>[];
    });

    final reviewsFuture = userId != null
        ? _repo.fetchGlobalStashReviews()
        : Future.value(<Map<String, dynamic>>[]);

    Future<List<dynamic>> wishlistFuture() async {
      if (userId == null) return [];
      try {
        final wishlistGameIds = await _repo.fetchWishlistGameIds(userId);
        if (wishlistGameIds.isEmpty) return [];
        return await IGDBService.getUpcomingGamesByIds(wishlistGameIds);
      } catch (e) {
        debugPrint('[HomeController] Error wishlist anticipados: $e');
        return [];
      }
    }

    Future<List<Map<String, dynamic>>> bundlesFuture() async {
      try {
        // Necesitamos bundlesEndingSoonDays de la Fase 1.
        final p1 = await phaseOneFuture;
        if (p1.sectionsHidden.contains('bundles_ending_soon')) return [];

        final limitDate = DateTime.now().add(
          Duration(days: p1.bundlesEndingSoonDays),
        );
        return await _repo.fetchActiveBundles(endingBefore: limitDate);
      } catch (e) {
        debugPrint('[HomeController] Error bundles por terminar: $e');
        return [];
      }
    }

    List<dynamic> anticipatedResult = [];
    List<Map<String, dynamic>> reviewsResult = [];
    List<dynamic> wishlistResult = [];
    List<Map<String, dynamic>> bundlesResult = [];

    await Future.wait([
      anticipatedFuture.then((v) => anticipatedResult = v),
      reviewsFuture.then((v) => reviewsResult = v),
      wishlistFuture().then((v) => wishlistResult = v),
      bundlesFuture().then((v) => bundlesResult = v),
    ]);

    return HomePhaseTwoData(
      anticipatedGames: anticipatedResult,
      latestReviews: reviewsResult,
      wishlistAnticipatedGames: wishlistResult,
      bundlesEndingSoon: bundlesResult,
    );
  }
}
