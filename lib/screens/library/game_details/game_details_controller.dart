// Fase 2 del refactor B-C2.
// Todo el estado remoto (fetches, ratings, prefs) y su lógica, sacado de
// _GameDetailsScreenState. Ningún método de aquí debe tocar BuildContext ni
// Navigator: eso se queda en game_details_screen.dart.
//
// Regla de migración: cada `setState(() { campo = valor; })` del original
// pasa a ser `campo = valor;` seguido de una única llamada a
// `notifyListeners()` al final del método (no una por campo).

import 'dart:async';
import 'dart:math';
import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:image_picker/image_picker.dart';
import '../../../repositories/auth_repository.dart';
import '../../../services/user_settings_service.dart';
import 'package:corpus/models/models.dart';
import '../../../repositories/review_repository.dart';
import '../../../services/igdb_service.dart';
import '../../../services/duracionde_service.dart';
import '../../../state/session_state.dart';
import '../../../utils/safe_change_notifier.dart';

class GameDetailsController extends SafeChangeNotifier {
  GameDetailsController(
    this.game, {
    ReviewRepository? repo,
    UserSettingsService? settingsService,
    SessionState? sessionState,
  }) : _repo = repo ?? ReviewRepository(),
       _settingsService = settingsService ?? UserSettingsService(),
       _session = sessionState {
    _loadedUserId = currentUserId;
  }

  static const int _maxSessionCacheSize = 50;
  static final Map<int, Map<String, dynamic>> _sessionEnrichedData =
      <int, Map<String, dynamic>>{};

  static void clearSessionCache() => _sessionEnrichedData.clear();

  @visibleForTesting
  static void clearSessionCacheForTesting() => _sessionEnrichedData.clear();

  static Map<String, dynamic>? _getSessionEnrichedCache(int igdbId) {
    final existing = _sessionEnrichedData.remove(igdbId);
    if (existing == null) return null;
    _sessionEnrichedData[igdbId] = existing;
    return existing;
  }

  static void _putSessionEnrichedCache(int igdbId, Map<String, dynamic> data) {
    _sessionEnrichedData.remove(igdbId);
    _sessionEnrichedData[igdbId] = Map<String, dynamic>.from(data);
    while (_sessionEnrichedData.length > _maxSessionCacheSize) {
      _sessionEnrichedData.remove(_sessionEnrichedData.keys.first);
    }
  }

  final Game game;
  final ReviewRepository _repo;
  final UserSettingsService _settingsService;
  final SessionState? _session;
  String? _loadedUserId;
  int _mutationEpoch = 0;

  bool get isGuest => _repo.isGuest;
  String? get currentUserId => _repo.currentUserId;

  // ---- Revisión granular por sección ([OPT-19]) ----------------------------
  final ValueNotifier<int> userStateVersion = ValueNotifier<int>(0);
  final ValueNotifier<int> enrichVersion = ValueNotifier<int>(0);
  final ValueNotifier<int> infoVersion = ValueNotifier<int>(0);
  final ValueNotifier<int> communityVersion = ValueNotifier<int>(0);
  final ValueNotifier<int> relatedVersion = ValueNotifier<int>(0);

  void _bump(ValueNotifier<int> version) {
    if (!isDisposed) version.value++;
  }

  // ---- Estado de biblioteca / review propia ----------------------------
  bool isSaving = false;
  bool inLibrary = false;
  String status = 'wishlist';
  double rating = 0;
  double ratingGameplay = 0;
  double ratingNarrative = 0;
  double ratingSoundtrack = 0;
  double ratingVisuals = 0;
  bool isLoadingUserData = true;
  UserProfile? userData;
  List<UserProfile> partnersData = [];
  List<Review> reviews = [];

  // ---- Datos enriquecidos desde IGDB ------------------------------------
  bool isEnriching = true;
  Map<String, dynamic> enrichedData = {};

  // ---- HowLongToBeat -----------------------------------------------------
  Map<String, dynamic>? timeToBeat;

  // ---- Metacritic ----------------------------------------------------------
  int? metacriticScore;
  String? metacriticUrl;
  double? metacriticUserScore;
  int? metacriticCriticCount;
  int? metacriticUserRatingCount;
  bool isLoadingMetacritic = false;

  // ---- Relacionados --------------------------------------------------------
  List<dynamic> relatedGames = [];
  List<({int? type, List<Map<String, dynamic>> games})> groupedRelatedGames =
      const [];
  bool isLoadingRelated = true;

  // ---- Stash (comunidad) ----------------------------------------------------
  List<Map<String, dynamic>> stashReviews = [];
  bool isLoadingStashReviews = true;
  int stashReviewLimit = 5;
  Map<String, dynamic>? stashStats;
  bool isLoadingStashStats = true;

  // ---- Amigos con el juego ---------------------------------------------------
  List<Map<String, dynamic>> friendsWithGame = [];

  // ---- Preferencias del tab Info --------------------------------------------
  bool localizeLinks = true;
  List<String> infoTabOrder = const [
    'franchise',
    'genres_themes',
    'platforms',
    'metacritic',
    'stash_stats',
    'summary',
    'hltb',
    'engine',
  ];
  Set<String> infoTabHidden = {};

  StreamSubscription<CorpusAuthChangeEvent>? _authSub;

  // ---- Carousel de screenshots ------------------------------------------
  final ValueNotifier<String?> selectedScreenshotNotifier = ValueNotifier<String?>(
    null,
  );
  String? get selectedScreenshotUrl => selectedScreenshotNotifier.value;
  Timer? _carouselTimer;
  bool get hasCarouselStarted => _carouselTimer != null;

  void _onInfoTabPrefsUpdated() {
    if (!isDisposed) {
      unawaited(loadPreferences());
    }
  }

  /// Dispara todos los fetch iniciales y escucha cambios de sesión.
  void init({
    VoidCallback? onUserDataLoaded,
    void Function(List enrichedScreenshots, bool forceInitialSwap)?
    onScreenshotsEnriched,
  }) {
    final session = _session ?? SessionState.instance;
    session.infoTabAppearanceUpdate.addListener(_onInfoTabPrefsUpdated);

    // ── Prefs compartidas entre loadPreferences y fetchTimeToBeat ([OPT-42])
    final prefsFuture = _settingsService.loadGameDetailsPreferences();
    unawaited(loadPreferences(prefsFuture: prefsFuture));

    // ── Batch "juego": no depende de auth ──────────────────────────────────
    Future.wait([
      enrichGameData(onScreenshotsEnriched: onScreenshotsEnriched).then((_) {
        if (!isDisposed) return fetchMetacritic();
      }),
      fetchTimeToBeat(prefsFuture: prefsFuture),
      fetchRelatedGames(),
    ]);

    // ── Batch "usuario": solo si está autenticado ──────────────────────────
    if (isGuest) {
      _loadedUserId = null;
      isLoadingUserData = false;
      isLoadingStashReviews = false;
      isLoadingStashStats = false;
      _bump(userStateVersion);
      _bump(communityVersion);
      _bump(infoVersion);
      notify();
    } else {
      _loadedUserId = currentUserId;
      _fetchUserBatch(onUserDataLoaded: onUserDataLoaded);
    }

    // ── Listener de cambios de sesión ([BUG-57]) ───────────────────────────
    _authSub = _repo.onAuthEvent.listen((_) {
      if (isDisposed) return;
      final newUserId = _repo.currentUserId;
      if (newUserId == _loadedUserId) return;

      _mutationEpoch++;
      if (newUserId == null) {
        _loadedUserId = null;
        inLibrary = false;
        status = 'wishlist';
        rating = 0;
        ratingGameplay = 0;
        ratingNarrative = 0;
        ratingSoundtrack = 0;
        ratingVisuals = 0;
        userData = null;
        partnersData = [];
        reviews = [];
        friendsWithGame = [];
        stashReviews = [];
        stashStats = null;
        isLoadingUserData = false;
        isLoadingStashReviews = false;
        isLoadingStashStats = false;
        _bump(userStateVersion);
        _bump(communityVersion);
        _bump(infoVersion);
        notify();
        return;
      }

      _loadedUserId = newUserId;
      inLibrary = false;
      status = 'wishlist';
      rating = 0;
      ratingGameplay = 0;
      ratingNarrative = 0;
      ratingSoundtrack = 0;
      ratingVisuals = 0;
      userData = null;
      partnersData = [];
      reviews = [];
      friendsWithGame = [];
      isLoadingUserData = true;
      isLoadingStashReviews = true;
      isLoadingStashStats = true;
      _bump(userStateVersion);
      _bump(communityVersion);
      _bump(infoVersion);
      notify();
      _fetchUserBatch(onUserDataLoaded: onUserDataLoaded);
    });
  }

  /// Lanza en paralelo todos los fetches que dependen del usuario autenticado.
  Future<void> _fetchUserBatch({VoidCallback? onUserDataLoaded}) async {
    await Future.wait([
      fetchUserData().then((_) => onUserDataLoaded?.call()),
      fetchReviews(),
      fetchStashReviews(),
      fetchFriendsWithGame(),
      fetchStashStats(),
    ]);
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // Carousel de screenshots
  // ═══════════════════════════════════════════════════════════════════════════

  /// Selecciona una screenshot aleatoria y arranca el timer de rotación.
  ///
  /// [forceInitialSwap]: si true, selecciona inmediatamente una screenshot
  /// aleatoria antes de arrancar el timer.
  void startCarousel(dynamic screenshotsData, {bool forceInitialSwap = true}) {
    if (screenshotsData == null ||
        screenshotsData is! List ||
        screenshotsData.isEmpty) {
      return;
    }

    if (forceInitialSwap) {
      _selectRandomScreenshot(screenshotsData);
    }

    if (!(_session ?? SessionState.instance).enablePeriodicAnimations) return;

    if (screenshotsData.length > 1) {
      _carouselTimer?.cancel();
      _carouselTimer = Timer.periodic(const Duration(seconds: 10), (timer) {
        if (isDisposed) {
          timer.cancel();
          return;
        }
        _selectRandomScreenshot(screenshotsData);
      });
    }
  }

  void _selectRandomScreenshot(List screenshotsData) {
    if (screenshotsData.isEmpty || isDisposed) return;
    final randomItem = screenshotsData[Random().nextInt(screenshotsData.length)];
    String imageId = '';
    if (randomItem is Map) {
      imageId = randomItem['image_id']?.toString() ?? '';
    } else {
      imageId = randomItem.toString();
    }

    if (imageId.isNotEmpty) {
      selectedScreenshotNotifier.value = IGDBService.getScreenshotUrl(imageId);
    }
  }

  @override
  void dispose() {
    (_session ?? SessionState.instance).infoTabAppearanceUpdate.removeListener(
      _onInfoTabPrefsUpdated,
    );
    _authSub?.cancel();
    _carouselTimer?.cancel();
    selectedScreenshotNotifier.dispose();
    userStateVersion.dispose();
    enrichVersion.dispose();
    infoVersion.dispose();
    communityVersion.dispose();
    relatedVersion.dispose();
    super.dispose();
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // Métodos de solo lectura (fetches)
  // ═══════════════════════════════════════════════════════════════════════════

  /// Origen: _fetchMetacritic, líneas 190-251.
  Future<void> fetchMetacritic() async {
    final gameModel = Game.fromMap({...game.toMap(), ...enrichedData});

    if (gameModel.hasRecentMetacriticData) {
      metacriticScore = gameModel.metacriticScore;
      metacriticUrl = gameModel.metacriticUrl;
      metacriticUserScore = gameModel.metacriticUserScore;
      metacriticCriticCount = gameModel.metacriticCriticCount;
      metacriticUserRatingCount = gameModel.metacriticUserRatingCount;
      notify();
      return;
    }

    final title = gameModel.title;
    if (title.isEmpty) return;

    final gameId = game.igdbId;
    final cachedSlug = game.metacriticSlug ?? enrichedData['metacritic_slug'];

    isLoadingMetacritic = true;
    notify();

    try {
      final data = await _repo.fetchMetacriticScore(
        gameId: gameId,
        gameTitle: title.toString(),
        metacriticSlug: cachedSlug?.toString(),
      );
      if (data != null) {
        metacriticScore = data['metascore'] as int?;
        metacriticUrl = data['url'] as String?;
        metacriticUserScore = data['user_score'] != null
            ? (data['user_score'] as num).toDouble()
            : null;
        metacriticCriticCount = data['critic_review_count'] as int?;
        metacriticUserRatingCount = data['user_rating_count'] as int?;
      }
    } catch (e) {
      debugPrint('[Metacritic] Excepción: $e');
    } finally {
      isLoadingMetacritic = false;
      _bump(infoVersion);
      notify();
    }
  }

  /// Carga preferencias de ordenación y visibilidad del tab Info.
  Future<void> loadPreferences({
    Future<GameDetailsPreferences>? prefsFuture,
  }) async {
    try {
      final prefs =
          await (prefsFuture ?? _settingsService.loadGameDetailsPreferences());
      if (isDisposed) return;
      localizeLinks = prefs.localizeLinks;
      infoTabOrder = prefs.order;
      infoTabHidden = prefs.hidden;
      _bump(infoVersion);
      _bump(enrichVersion);
      notify();
    } catch (e) {
      debugPrint('[GameDetailsController] loadPreferences failed: $e');
    }
  }

  /// Incluye fallback de duracionde → IGDB si el primero no encuentra datos.
  Future<void> fetchTimeToBeat({
    Future<GameDetailsPreferences>? prefsFuture,
  }) async {
    try {
      final igdbId = game.igdbId;
      final id = igdbId;

      final prefs =
          await (prefsFuture ?? _settingsService.loadGameDetailsPreferences());
      if (isDisposed) return;
      final source = prefs.timeSourcePref;

      Map<String, dynamic>? ttb;

      if (source == 'duracionde') {
        final title = game.title.isNotEmpty ? game.title : '';
        ttb = await DuracionDeService.getTimeToBeat(id, title: title);

        if (ttb == null || ttb['found'] == false) {
          final igdbTtb = await IGDBService.getTimeToBeat(id);
          if (igdbTtb != null) {
            ttb = {...igdbTtb, '_source': 'igdb_fallback'};
          } else {
            ttb = null;
          }
        } else {
          ttb = {...ttb, '_source': 'duracionde'};
        }
      } else {
        final igdbTtb = await IGDBService.getTimeToBeat(id);
        if (igdbTtb != null) {
          ttb = {...igdbTtb, '_source': 'igdb'};
        }
      }

      if (ttb != null && !isDisposed) {
        timeToBeat = ttb;
        _bump(infoVersion);
        notify();
      }
    } catch (e) {
      debugPrint('[GameDetailsController] fetchTimeToBeat failed: $e');
    }
  }

  static const _relatedTypeOrder = [
    8,
    9,
    4,
    2,
    1,
    10,
    11,
    14,
    3,
    13,
    6,
    7,
    12,
    5,
    0,
  ];

  void _rebuildGroupedRelatedGames(List<dynamic> items) {
    final grouped = <int?, List<Map<String, dynamic>>>{};
    for (final raw in items) {
      if (raw is! Map) continue;
      final g = Map<String, dynamic>.from(raw);
      final rawType = g['game_type'];
      final key = rawType is num
          ? rawType.toInt()
          : int.tryParse(rawType?.toString() ?? '');
      grouped.putIfAbsent(key, () => []).add(g);
    }
    final sortedKeys = grouped.keys.toList()
      ..sort((a, b) {
        final ai = _relatedTypeOrder.indexOf(a ?? -1);
        final bi = _relatedTypeOrder.indexOf(b ?? -1);
        return (ai < 0 ? 999 : ai).compareTo(bi < 0 ? 999 : bi);
      });
    groupedRelatedGames = [
      for (final key in sortedKeys) (type: key, games: grouped[key]!),
    ];
  }

  /// Carga juegos relacionados desde IGDB y los pre-agrupa por categoría.
  Future<void> fetchRelatedGames() async {
    final igdbId = game.igdbId;
    try {
      final results = await IGDBService.getRelatedGames(igdbId);
      if (isDisposed) return;
      relatedGames = results;
      _rebuildGroupedRelatedGames(results);
    } catch (e) {
      debugPrint('[GameDetailsController] fetchRelatedGames failed: $e');
    } finally {
      isLoadingRelated = false;
      _bump(relatedVersion);
      notify();
    }
  }

  /// Origen: _fetchFriendsWithGame, líneas 358-373.
  Future<void> fetchFriendsWithGame() async {
    final gameId = game.igdbId;
    final myId = currentUserId;
    if (myId == null) return;

    try {
      final friends = await _repo.fetchFriendsWithGame(
        myId: myId,
        gameId: gameId,
      );
      friendsWithGame = friends.where((f) {
        final status = f['status'] as String?;
        return status != 'abandoned' && status != 'wishlist';
      }).toList();
      notify();
    } catch (e) {
      debugPrint('[GameDetails] Error cargando amigos con el juego: $e');
    }
  }

  /// Origen: _enrichGameData, líneas 609-809.
  /// Llama a IGDB para completar campos que faltan (summary, developer, screenshots, etc.)
  /// y hace backfill a la tabla `games` si se resuelve un cover que faltaba.
  ///
  /// [onScreenshotsEnriched] se invoca con la lista de screenshots y si se
  /// debe forzar el swap inicial — el screen lo usa para reiniciar el carrusel.
  Future<void> enrichGameData({
    void Function(List enrichedScreenshots, bool forceInitialSwap)?
    onScreenshotsEnriched,
  }) async {
    final hasCover = game.coverUrl?.isNotEmpty == true;
    final hasReleaseDate = game.releaseDate?.isNotEmpty == true;
    final hasSummary = game.summary?.isNotEmpty == true;
    final hasDeveloper =
        game.developer != null &&
        game.developer != 'Desconocido' &&
        game.developer != 'Desarrollador desconocido';
    final hasCategory = game.category != null || game.gameType != null;
    final hasScreenshots = game.screenshots.isNotEmpty;

    final cached = _getSessionEnrichedCache(game.igdbId);
    if (cached != null) {
      enrichedData = Map<String, dynamic>.from(cached);
      isEnriching = false;
      _bump(enrichVersion);
      _bump(infoVersion);
      notify();
      if (!hasCover || !hasDeveloper || !hasSummary || !hasReleaseDate) {
        await _repo.backfillCoverUrl(
          igdbId: game.igdbId,
          enrichedData: enrichedData,
          currentCoverUrl: game.coverUrl,
        );
      }
      final cachedScreenshots = enrichedData['screenshots'];
      if (cachedScreenshots is List && cachedScreenshots.isNotEmpty) {
        onScreenshotsEnriched?.call(cachedScreenshots, true);
      }
      return;
    }

    // Omitir si ya tiene metadatos esenciales
    // (evita re-consultar indies sin motor o franquicia en cada apertura).
    if (hasCover &&
        hasReleaseDate &&
        hasSummary &&
        hasDeveloper &&
        hasCategory &&
        hasScreenshots &&
        game.genres.isNotEmpty &&
        game.platforms.isNotEmpty) {
      isEnriching = false;
      _bump(enrichVersion);
      _bump(infoVersion);
      notify();
      return;
    }

    final igdbId = game.igdbId;

    try {
      final igdbGame = await IGDBService.getGameById(igdbId);
      if (igdbGame != null && !isDisposed) {
        // Extraer desarrollador
        String? developer;
        int? developerId;
        // Extraer publisher (principal)
        String? publisher;
        int? publisherId;
        if (igdbGame['involved_companies'] != null &&
            (igdbGame['involved_companies'] as List).isNotEmpty) {
          final companies = igdbGame['involved_companies'] as List;
          try {
            final dev = companies.firstWhere((c) => c['developer'] == true);
            developer = dev['company']['name'];
            developerId = (dev['company']['id'] as num?)?.toInt();
          } catch (e, st) {
            debugPrint('[IGDB] No explicit developer found, using first company: $e\n$st');
            try {
              developer = companies[0]['company']['name'];
              developerId = (companies[0]['company']['id'] as num?)?.toInt();
            } catch (e2, st2) {
              debugPrint('[IGDB] Error extracting fallback developer: $e2\n$st2');
            }
          }
          try {
            final pub = companies.firstWhere((c) => c['publisher'] == true);
            publisher = pub['company']['name'];
            publisherId = (pub['company']['id'] as num?)?.toInt();
          } catch (e, st) {
            // No hay publisher marcado explícitamente: lo dejamos vacío en
            // lugar de asumir uno, para no mostrar datos incorrectos.
            debugPrint('[IGDB] No explicit publisher found: $e\n$st');
          }
          // Si el publisher coincide con el developer, no lo mostramos aparte
          // (evita duplicar "Nintendo · Nintendo" en la UI).
          if (publisher != null &&
              developer != null &&
              publisher.toString().trim().toLowerCase() ==
                  developer.toString().trim().toLowerCase()) {
            publisher = null;
            publisherId = null;
          }
        }

        final releaseTs = igdbGame['first_release_date'] is num
            ? (igdbGame['first_release_date'] as num).toInt()
            : int.tryParse(igdbGame['first_release_date']?.toString() ?? '');

        // Poblar enrichedData con TODOS los campos de IGDB.
        enrichedData = {
          if (igdbGame['summary'] != null) 'summary': igdbGame['summary'],
          'developer': developer,
          'developer_id': developerId,
          'publisher': publisher,
          'publisher_id': publisherId,
          if (igdbGame['name'] != null) 'title': igdbGame['name'],
          if (igdbGame['url'] != null) 'url': igdbGame['url'],
          if (igdbGame['cover'] is Map)
            'cover_url': IGDBService.getCoverUrl(igdbGame['cover']['image_id']),
          if (releaseTs != null)
            'release_date': DateTime.fromMillisecondsSinceEpoch(
              releaseTs * 1000,
            ).toIso8601String(),
          if (igdbGame['category'] != null) 'category': igdbGame['category'],
          if (igdbGame['game_type'] != null) 'game_type': igdbGame['game_type'],
          if (igdbGame['parent_game'] != null)
            'parent_game': igdbGame['parent_game'],
          if (igdbGame['version_parent'] != null)
            'version_parent': igdbGame['version_parent'],
          if ((igdbGame['remake_of'] ?? igdbGame['remakes']) != null)
            'remake_of': igdbGame['remake_of'] ?? igdbGame['remakes'],
          if ((igdbGame['remaster_of'] ?? igdbGame['remasters']) != null)
            'remaster_of': igdbGame['remaster_of'] ?? igdbGame['remasters'],
          if (igdbGame['aggregated_rating'] != null)
            'aggregated_rating': igdbGame['aggregated_rating'],
          'platforms': igdbGame['platforms'] != null
              ? (igdbGame['platforms'] as List).map((p) => p['name']).toList()
              : [],
          'genres': igdbGame['genres'] != null
              ? (igdbGame['genres'] as List).map((g) => g['name']).toList()
              : [],
          'screenshots': igdbGame['screenshots'] != null
              ? (igdbGame['screenshots'] as List)
                    .map((s) => s['image_id'])
                    .toList()
              : [],
          'artworks': igdbGame['artworks'] != null
              ? (igdbGame['artworks'] as List)
                    .map((a) => a['image_id'])
                    .toList()
              : [],
          'videos': igdbGame['videos'] != null
              ? (igdbGame['videos'] as List).map((v) => v['video_id']).toList()
              : [],
          'themes': igdbGame['themes'] != null
              ? (igdbGame['themes'] as List).map((t) => t['name']).toList()
              : [],
          'game_modes': igdbGame['game_modes'] != null
              ? (igdbGame['game_modes'] as List).map((m) => m['name']).toList()
              : [],
          'player_perspectives': igdbGame['player_perspectives'] != null
              ? (igdbGame['player_perspectives'] as List)
                    .map((p) => p['name'])
                    .toList()
              : [],
          'websites': igdbGame['websites'] != null
              ? (igdbGame['websites'] as List)
                    .map(
                      (w) => {
                        'url': w['url'],
                        'category': w['type'] ?? w['category'],
                      },
                    )
                    .toList()
              : [],
          if (igdbGame['collection'] != null ||
              (igdbGame['collections'] is List &&
                  (igdbGame['collections'] as List).isNotEmpty))
            'collection': () {
              final Map col = igdbGame['collection'] != null
                  ? igdbGame['collection'] as Map
                  : (igdbGame['collections'] as List).first as Map;
              return {'id': col['id'], 'name': col['name']};
            }(),
          'franchises': igdbGame['franchises'] != null
              ? (igdbGame['franchises'] as List)
                    .map((f) => {'id': f['id'], 'name': f['name']})
                    .toList()
              : [],
          'game_engines': igdbGame['game_engines'] != null
              ? (igdbGame['game_engines'] as List)
                    .map((e) => e['name'])
                    .toList()
              : [],
        };
        _putSessionEnrichedCache(igdbId, enrichedData);
        _bump(enrichVersion);
        _bump(infoVersion);
        notify();

        // Backfill perezoso: si la fila de `games` no tenía cover_url (u otros
        // campos clave) y ahora los hemos resuelto vía IGDB, los persistimos
        // para que listas y carruseles dejen de mostrar el placeholder.
        await _repo.backfillCoverUrl(
          igdbId: igdbId,
          enrichedData: enrichedData,
          currentCoverUrl: game.coverUrl,
        );

        // Notificar al screen para que maneje el carrusel de screenshots
        final List enrichedScreenshots = enrichedData['screenshots'] ?? [];
        if (enrichedScreenshots.isNotEmpty) {
          onScreenshotsEnriched?.call(enrichedScreenshots, true);
        }
      }
    } catch (e) {
      debugPrint('[CORPUS DEBUG] Error enriching game data: $e');
    } finally {
      isEnriching = false;
      _bump(enrichVersion);
      _bump(infoVersion);
      notify();
    }
  }

  /// Origen: _fetchUserData, líneas 1009-1049.
  /// Carga el estado del juego en la biblioteca del usuario (status, rating, etc.)
  ///
  /// Nota: el screen debe reaccionar a los cambios para actualizar
  /// TextEditingControllers (_commentController, _ratingController) ya que esos
  /// son objetos de UI que no pertenecen al controller.
  Future<void> fetchUserData() async {
    final userId = currentUserId;
    if (userId == null) return;
    final igdbId = game.igdbId;
    final epoch = _mutationEpoch;

    try {
      final response = await _repo.fetchUserGame(
        userId: userId,
        gameId: igdbId,
      );
      if (isDisposed || epoch != _mutationEpoch) return;

      if (response != null) {
        inLibrary = true;
        status = response['status'] ?? 'wishlist';
        rating = (response['rating'] ?? 0).toDouble();
        ratingGameplay = (response['rating_gameplay'] ?? 0).toDouble();
        ratingNarrative = (response['rating_narrative'] ?? 0).toDouble();
        ratingSoundtrack = (response['rating_soundtrack'] ?? 0).toDouble();
        ratingVisuals = (response['rating_visuals'] ?? 0).toDouble();
        if (response['users'] != null) {
          userData = UserProfile.fromMap(response['users']);
        }
        if (response['partners'] != null && response['partners'] is List) {
          partnersData = (response['partners'] as List)
              .whereType<Map<String, dynamic>>()
              .map((p) => UserProfile.fromMap(p))
              .toList();
        }
      } else {
        final userResp = await _repo.fetchUserProfile(userId);
        if (!isDisposed && epoch == _mutationEpoch) {
          userData = userResp;
        }
      }
    } catch (e) {
      debugPrint('[CORPUS] ERROR en fetchUserData: $e');
    } finally {
      isLoadingUserData = false;
      _bump(userStateVersion);
      notify();
    }
  }

  /// Carga las reseñas propias del usuario para este juego.
  Future<void> fetchReviews() async {
    final userId = currentUserId;
    if (userId == null) return;
    final igdbId = game.igdbId;
    final epoch = _mutationEpoch;

    try {
      final result = await _repo.fetchReviews(userId: userId, gameId: igdbId);
      if (isDisposed || epoch != _mutationEpoch) return;
      reviews = result;
      _bump(userStateVersion);
      notify();
    } catch (e) {
      debugPrint('[CORPUS] Error fetching reviews: $e');
    }
  }

  /// Carga reseñas de la comunidad Stash.
  Future<void> fetchStashReviews() async {
    final igdbId = game.igdbId;

    try {
      final local = await _repo.fetchStashReviewsLocal(igdbId);
      if (isDisposed) return;
      stashReviews = local.reviews;
      isLoadingStashReviews = local.needsFetch;
      _bump(communityVersion);
      notify();

      if (local.needsFetch) {
        final updated = await _repo.refreshStashReviews(igdbId);
        if (isDisposed) return;
        if (updated != null) stashReviews = updated;
        isLoadingStashReviews = false;
        _bump(communityVersion);
        notify();
      }
    } catch (e) {
      debugPrint('[CORPUS DEBUG] Error fetching stash reviews: $e');
      isLoadingStashReviews = false;
      _bump(communityVersion);
      notify();
    }
  }

  /// Carga estadísticas globales de la comunidad Stash.
  Future<void> fetchStashStats() async {
    final igdbId = game.igdbId;

    try {
      final local = await _repo.fetchStashStatsLocal(igdbId);
      if (isDisposed) return;
      stashStats = local.stats;
      isLoadingStashStats = local.needsFetch;
      _bump(infoVersion);
      notify();

      if (local.needsFetch) {
        final updated = await _repo.refreshStashStats(igdbId);
        if (isDisposed) return;
        if (updated != null) stashStats = updated;
        isLoadingStashStats = false;
        _bump(infoVersion);
        notify();
      }
    } catch (e) {
      debugPrint('[CORPUS DEBUG] Error fetching stash stats: $e');
      isLoadingStashStats = false;
      _bump(infoVersion);
      notify();
    }
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // Métodos de escritura (mutación de BD)
  // ═══════════════════════════════════════════════════════════════════════════
  // TODO(B-C2 Fase 4): Portar saveReview, deleteFromLibrary, deleteReview
  // desde game_details_screen.dart una vez que los fetches estén estabilizados
  // y testeados. Los métodos de escritura van últimos porque son los que más
  // riesgo tienen de romper datos.

  /// Origen: parte lógica (sin el modal) de _saveReview, líneas 1140-1350+.
  Future<SaveReviewResult> saveReview({
    String? reviewId,
    required double rating,
    required double ratingGameplay,
    required double ratingNarrative,
    required double ratingSoundtrack,
    required double ratingVisuals,
    required String comment,
    required String status,
    required String completionType,
    required bool isReplay,
    required int? replayNumber,
    required String? platform,
    required double? playTimeHours,
    required DateTime? playedFrom,
    required DateTime? playedUntil,
    required int? progressPercent,
    required DateTime? reviewDate,
    required List<XFile> newImages,
    required List<String> existingImages,
    required List<String> partnerIds,
  }) async {
    if (isSaving) throw Exception('Already saving');
    isSaving = true;
    notify();

    final userId = currentUserId;
    if (userId == null) {
      isSaving = false;
      notify();
      throw Exception('Not logged in');
    }
    final igdbId = game.igdbId;

    try {
      if (enrichedData.isEmpty &&
          (game.coverUrl == null ||
              game.coverUrl!.isEmpty ||
              game.developer == null ||
              game.developer == 'Desconocido' ||
              game.developer == 'Desarrollador desconocido' ||
              game.releaseDate == null ||
              game.releaseDate!.isEmpty)) {
        await enrichGameData();
      }

      final result = await _repo.saveReview(
        userId: userId,
        igdbId: igdbId,
        gameData: game.toMap(),
        enrichedData: enrichedData,
        reviewId: reviewId,
        rating: rating,
        ratingGameplay: ratingGameplay,
        ratingNarrative: ratingNarrative,
        ratingSoundtrack: ratingSoundtrack,
        ratingVisuals: ratingVisuals,
        comment: comment,
        status: status,
        completionType: completionType,
        isReplay: isReplay,
        replayNumber: replayNumber,
        platform: platform,
        playTimeHours: playTimeHours,
        playedFrom: playedFrom,
        playedUntil: playedUntil,
        progressPercent: progressPercent,
        reviewDate: reviewDate,
        newImages: newImages,
        existingImages: existingImages,
        partnerIds: partnerIds,
      );

      _mutationEpoch++;
      inLibrary = true;
      this.status = status;
      this.rating = rating;
      this.ratingGameplay = ratingGameplay;
      this.ratingNarrative = ratingNarrative;
      this.ratingSoundtrack = ratingSoundtrack;
      this.ratingVisuals = ratingVisuals;

      await Future.wait([fetchReviews(), fetchUserData()]);
      if (isDisposed) return result;

      return result;
    } finally {
      isSaving = false;
      _bump(userStateVersion);
      notify();
    }
  }

  Future<void> deleteFromLibrary() async {
    final userId = currentUserId;
    if (userId == null) throw Exception('Not logged in');
    final igdbId = game.igdbId;

    _mutationEpoch++;
    await _repo.deleteFromLibrary(userId: userId, gameId: igdbId);
    if (isDisposed) return;

    reviews.clear();
    inLibrary = false;
    status = 'wishlist';
    rating = 0;
    ratingGameplay = 0;
    ratingNarrative = 0;
    ratingSoundtrack = 0;
    ratingVisuals = 0;
    partnersData.clear();
    _bump(userStateVersion);
    notify();
  }

  Future<bool> deleteReview(Review review) async {
    final gameId = game.igdbId;
    _mutationEpoch++;
    final removedFromLibrary = await _repo.deleteReview(
      reviewId: review.id,
      reviewData: review,
      gameId: gameId,
    );
    if (isDisposed) return removedFromLibrary;

    reviews.removeWhere((r) => r.id == review.id);
    if (removedFromLibrary) {
      inLibrary = false;
      status = 'wishlist';
      rating = 0;
      ratingGameplay = 0;
      ratingNarrative = 0;
      ratingSoundtrack = 0;
      ratingVisuals = 0;
      partnersData.clear();
    } else {
      await fetchUserData(); // Refresh global partners & summary ratings
    }
    _bump(userStateVersion);
    notify();
    return removedFromLibrary;
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // Helpers delegados al repositorio y preferencias del tab Info
  // ═══════════════════════════════════════════════════════════════════════════

  Future<Map<String, dynamic>?> fetchCatalogGameById(int igdbId) =>
      _repo.fetchCatalogGameById(igdbId);

  Future<void> backfillMissingCoverInCatalog(int igdbId, String coverUrl) =>
      _repo.backfillMissingCoverInCatalog(igdbId, coverUrl);

  void loadMoreStashReviews() {
    stashReviewLimit += 5;
    _bump(communityVersion);
    notify();
  }

  Future<({List<Map<String, dynamic>> activities, Map<String, dynamic>? review})>
  fetchFriendActivityForGame({
    required String userId,
    required int gameId,
  }) =>
      _repo.fetchFriendActivityForGame(userId: userId, gameId: gameId);
}
