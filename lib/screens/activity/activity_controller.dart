import 'dart:async';
import 'package:flutter/foundation.dart';
import '../../models/models.dart';
import '../../repositories/activity_repository.dart';
import '../../repositories/auth_repository.dart';
import '../../utils/safe_change_notifier.dart';

/// Controller para el feed de actividad social.
///
/// Gestiona el estado de datos (actividades, franja de amigos, stories,
/// paginación, likes) y delega queries y Realtime al [ActivityRepository].
///
/// **Nota sobre `PaginatedScrollMixin`**: el mixin sigue viviendo en
/// `_ActivityScreenState` porque depende de `ScrollController` y del
/// ciclo de vida de `State`. El screen llama a [fetchActivity] cuando
/// el mixin detecta que el usuario ha scrolleado hasta el fondo.
class ActivityController extends SafeChangeNotifier {
  ActivityController({
    ActivityRepository? repo,
    this.realtimeDebounceDuration = const Duration(milliseconds: 700),
  }) : _injectedRepo = repo {
    _userId = _repo.currentUserId;
  }

  final ActivityRepository? _injectedRepo;
  late final ActivityRepository _repo = _injectedRepo ?? ActivityRepository();
  final Duration realtimeDebounceDuration;

  String? _userId;
  String? get currentUserId => _userId ?? _repo.currentUserId;

  // ── Estado del feed ──────────────────────────────────────────────────
  List<Map<String, dynamic>> _activities = [];
  List<Map<String, dynamic>> get activities => _activities;

  bool _isLoading = true;
  bool get isLoading => _isLoading;

  int _offset = 0;
  int get offset => _offset;

  bool hasMore = true;

  bool isLoadingMore = false;

  int _fetchEpoch = 0;
  String? _errorMessage;
  String? get errorMessage => _errorMessage;

  // ── Franja de amigos (stories) ───────────────────────────────────────
  List<Map<String, dynamic>> _friendsStrip = [];
  List<Map<String, dynamic>> get friendsStrip => _friendsStrip;

  Map<String, List<Map<String, dynamic>>> _userStories = {};
  Map<String, List<Map<String, dynamic>>> get userStories => _userStories;

  Set<String> _viewedStoryIds = const {};
  Set<String> get viewedStoryIds => _viewedStoryIds;

  bool _isLoadingFriendsStrip = true;
  bool get isLoadingFriendsStrip => _isLoadingFriendsStrip;

  int _pendingRequestsCount = 0;
  int get pendingRequestsCount => _pendingRequestsCount;

  bool get isGuest => _userId == null;

  final Set<String> _togglingLikes = <String>{};

  // Memoización de sortFriendsStrip para no re-ordenar en rebuilds no relacionados.
  List<Map<String, dynamic>>? _cachedFriendsInput;
  Map<String, List<Map<String, dynamic>>>? _cachedStoriesInput;
  Set<String>? _cachedOnlineInput;
  Set<String>? _cachedViewedInput;
  List<Map<String, dynamic>> _cachedSortedFriends = const [];

  List<Map<String, dynamic>> getSortedFriends(
    Set<String> onlineUserIds, [
    Set<String>? viewedIdsOverride,
  ]) {
    final effectiveViewed = viewedIdsOverride ?? _viewedStoryIds;
    final onlineSame =
        _cachedOnlineInput != null &&
        setEquals(_cachedOnlineInput, onlineUserIds);
    final viewedSame =
        _cachedViewedInput != null &&
        setEquals(_cachedViewedInput, effectiveViewed);
    if (identical(_cachedFriendsInput, _friendsStrip) &&
        identical(_cachedStoriesInput, _userStories) &&
        onlineSame &&
        viewedSame) {
      return _cachedSortedFriends;
    }

    _cachedFriendsInput = _friendsStrip;
    _cachedStoriesInput = _userStories;
    _cachedOnlineInput = Set<String>.from(onlineUserIds);
    _cachedViewedInput = Set<String>.from(effectiveViewed);
    _cachedSortedFriends = ActivityRepository.sortFriendsStrip(
      friends: _friendsStrip,
      userStories: _userStories,
      onlineUserIds: onlineUserIds,
      viewedStoryIds: effectiveViewed,
    );
    return _cachedSortedFriends;
  }

  // ── Realtime ─────────────────────────────────────────────────────────
  RealtimeUnsubscribe? _realtimeUnsub;
  StreamSubscription<CorpusAuthChangeEvent>? _authSub;
  Timer? _realtimeDebounceTimer;

  // ── Ciclo de vida ────────────────────────────────────────────────────

  /// Inicializa el controller. Debe llamarse desde `initState`.
  void init() {
    if (isDisposed) return;
    if (isGuest) {
      _isLoading = false;
      _isLoadingFriendsStrip = false;
      notifyListeners();
    } else {
      fetchActivity(isRefresh: true);
      fetchFriendsStrip();
      _subscribeRealtime();
    }

    // Reacciona tanto al inicio como al cierre de sesión.
    _authSub = _repo.onAuthEvent.listen((_) {
      if (isDisposed) return;
      _userId = _repo.currentUserId;
      if (_userId == null) {
        _resetSignedOutState();
        return;
      }
      if (_realtimeUnsub != null) return; // Ya activo.
      _isLoading = true;
      _isLoadingFriendsStrip = true;
      notifyListeners();
      fetchActivity(isRefresh: true);
      fetchFriendsStrip();
      _subscribeRealtime();
    });
  }

  void _resetSignedOutState() {
    _fetchEpoch++;
    _realtimeDebounceTimer?.cancel();
    _realtimeDebounceTimer = null;
    final unsub = _realtimeUnsub;
    _realtimeUnsub = null;
    if (unsub != null) {
      unawaited(
        unsub().catchError((Object e) {
          debugPrint('[ActivityController] Error removing channel: $e');
        }),
      );
    }
    _activities = [];
    _friendsStrip = [];
    _userStories = {};
    _viewedStoryIds = const {};
    _cachedFriendsInput = null;
    _cachedStoriesInput = null;
    _cachedOnlineInput = null;
    _cachedViewedInput = null;
    _cachedSortedFriends = const [];
    _pendingRequestsCount = 0;
    _errorMessage = null;
    _offset = 0;
    hasMore = true;
    isLoadingMore = false;
    _isLoading = false;
    _isLoadingFriendsStrip = false;
    notifyListeners();
  }

  @override
  void dispose() {
    _realtimeDebounceTimer?.cancel();
    _realtimeDebounceTimer = null;
    final unsub = _realtimeUnsub;
    _realtimeUnsub = null;
    if (unsub != null) {
      unawaited(
        unsub().catchError((Object e) {
          debugPrint('[ActivityController] Error removing channel: $e');
        }),
      );
    }
    _authSub?.cancel();
    _authSub = null;
    super.dispose();
  }

  // ── Fetch actividad ──────────────────────────────────────────────────

  /// Carga la siguiente página de actividad (o refresca desde el inicio).
  ///
  /// Devuelve `true` si hay más páginas disponibles (para que el mixin
  /// sepa si debe seguir disparando `loadMore`).
  Future<bool> fetchActivity({
    bool isRefresh = false,
    bool silent = false,
  }) async {
    if (isDisposed) return false;
    final int epoch;
    final prevHasMore = hasMore;
    if (isRefresh) {
      epoch = ++_fetchEpoch;
      _offset = 0;
      hasMore = true;
      _errorMessage = null;
      if (!silent && _activities.isEmpty) {
        _isLoading = true;
        notifyListeners();
      }
    } else {
      if (isLoadingMore || !hasMore) return hasMore;
      epoch = _fetchEpoch;
      isLoadingMore = true;
      _errorMessage = null;
      notifyListeners();
    }

    try {
      final result = await _repo.fetchActivityPage(_offset);
      if (isDisposed || epoch != _fetchEpoch) return false;

      if (isRefresh) {
        _activities = result.mergedActivities;
      } else {
        _activities = ActivityRepository.appendActivityPage(
          existing: _activities,
          incoming: result.mergedActivities,
        );
      }
      _offset = result.nextOffset;
      hasMore = result.hasMore;
      _errorMessage = null;
      _isLoading = false;
      isLoadingMore = false;
      notifyListeners();
      return hasMore;
    } catch (e) {
      debugPrint('[ActivityController] Error cargando actividad: $e');
      if (isDisposed || epoch != _fetchEpoch) return false;
      _isLoading = false;
      isLoadingMore = false;
      hasMore = isRefresh ? (_activities.isNotEmpty && prevHasMore) : prevHasMore;
      _errorMessage = e.toString();
      notifyListeners();
      return hasMore;
    }
  }

  /// Recarga in-place el rango ya cargado (sin cambiar offset/hasMore).
  Future<void> refreshInPlace() async {
    if (isDisposed) return;
    if (_activities.isEmpty || _offset <= 0) {
      await fetchActivity(isRefresh: true, silent: true);
      return;
    }
    final epoch = _fetchEpoch;
    try {
      final result = await _repo.fetchActivityPage(0, limit: _offset);
      if (isDisposed || epoch != _fetchEpoch) return;
      _activities = result.mergedActivities;
      notifyListeners();
    } catch (e) {
      debugPrint('[ActivityController] Error en refreshInPlace: $e');
    }
  }

  // ── Friends strip ────────────────────────────────────────────────────

  Future<void> fetchFriendsStrip() async {
    await fetchFriendsStripWithViewed();
  }

  /// Carga la franja de amigos, historias y IDs ya vistos, devolviendo estos últimos.
  Future<Set<String>> fetchFriendsStripWithViewed() async {
    final myId = _userId;
    if (isDisposed || myId == null) return _viewedStoryIds;

    try {
      final result = await _repo.fetchFriendsStrip(myId);
      if (isDisposed) return _viewedStoryIds;

      final friendIds = result.friends
          .map((f) => f['id'] as String?)
          .whereType<String>()
          .toList();

      final stories = friendIds.isNotEmpty
          ? await _repo.fetchRecentStoriesForUsers(friendIds)
          : <String, List<Map<String, dynamic>>>{};
      if (isDisposed) return _viewedStoryIds;

      final allActivityIds = stories.values
          .expand((list) => list)
          .expand(ActivityRepository.activityIdsOf)
          .toList();

      final viewed = allActivityIds.isNotEmpty
          ? await _repo.fetchViewedStoryIds(
              userId: myId,
              activityIds: allActivityIds,
            )
          : <String>{};
      if (isDisposed) return _viewedStoryIds;

      _friendsStrip = result.friends;
      _userStories = stories;
      _viewedStoryIds = viewed;
      _pendingRequestsCount = result.pendingCount;
      _isLoadingFriendsStrip = false;
      notifyListeners();
      return viewed;
    } catch (e) {
      if (isDisposed) return _viewedStoryIds;
      _isLoadingFriendsStrip = false;
      notifyListeners();
      return _viewedStoryIds;
    }
  }

  // ── Likes ────────────────────────────────────────────────────────────

  void _applyPostStats(int index, PostStats stats) {
    if (index < 0 || index >= _activities.length) return;
    final current = Map<String, dynamic>.from(_activities[index]);
    final statsMap = stats.toMap();
    current['_post'] = statsMap;
    if (stats.postId.isNotEmpty) {
      current['post_id'] ??= stats.postId;
    }

    final review = current['_review'];
    if (review is Map) {
      final copy = Map<String, dynamic>.from(review);
      copy['_post'] = statsMap;
      current['_review'] = copy;
    }

    final groupedItems = current['_grouped_items'];
    if (groupedItems is List && groupedItems.isNotEmpty) {
      final updatedGroup = List<dynamic>.from(groupedItems);
      final first = updatedGroup.first;
      if (first is Map) {
        final firstCopy = Map<String, dynamic>.from(first);
        firstCopy['_post'] = statsMap;
        updatedGroup[0] = firstCopy;
      }
      current['_grouped_items'] = updatedGroup;
    }

    _activities[index] = current;
  }

  int _findActivityIndex({
    String? activityId,
    String? postId,
    String? reviewId,
  }) {
    for (var i = 0; i < _activities.length; i++) {
      final item = _activities[i];
      if (activityId != null && item['id'] == activityId) return i;
      final itemReview = item['_review'] as Map<String, dynamic>?;
      final itemPostId =
          (item['post_id'] as String?) ??
          PostStats.fromDynamic(item['_post'] ?? itemReview?['_post'])?.postId;
      if (postId != null && itemPostId == postId) return i;
      if (reviewId != null && itemReview?['id'] == reviewId) return i;
    }
    return -1;
  }

  /// Alterna like en una actividad por índice (individual o agrupada).
  /// Hace optimistic update y revierte si la petición falla.
  Future<void> toggleLike(int index) async {
    if (isDisposed || index < 0 || index >= _activities.length) return;
    final activity = _activities[index];
    final currentUserId = _userId;
    if (currentUserId == null) return;

    final activityId = activity['id'] as String?;
    final review = activity['_review'] as Map<String, dynamic>?;
    final reviewId = review?['id'] as String?;
    String? postId =
        (activity['post_id'] as String?) ??
        (PostStats.fromDynamic(activity['_post'])?.postId) ??
        (PostStats.fromDynamic(review?['_post'])?.postId);

    if (postId == null && reviewId == null) return;

    final lockKey = postId ?? activityId ?? 'review:$reviewId';
    if (!_togglingLikes.add(lockKey)) return;

    final stats =
        PostStats.fromDynamic(
          activity['_post'] ?? review?['_post'],
          fallbackPostId: postId,
        ) ??
        PostStats(postId: postId ?? '');
    final hasLiked = stats.likedByMe;
    final nextStats = stats.copyWith(
      likedByMe: !hasLiked,
      likesCount: (stats.likesCount + (hasLiked ? -1 : 1)).clamp(0, 1 << 30),
    );

    // Optimistic update
    _applyPostStats(index, nextStats);
    notifyListeners();

    try {
      postId ??= await _repo.resolvePostIdForReview(reviewId!, create: true);
      if (isDisposed) return;

      final resolvedIdx = _findActivityIndex(
        activityId: activityId,
        postId: postId,
        reviewId: reviewId,
      );
      if (postId == null) {
        if (resolvedIdx != -1) {
          _applyPostStats(resolvedIdx, stats);
          notifyListeners();
        }
        return;
      }

      await _repo.toggleLike(
        postId: postId,
        userId: currentUserId,
        currentlyLiked: hasLiked,
      );
      if (isDisposed) return;

      if (nextStats.postId != postId) {
        final finalIdx = _findActivityIndex(
          activityId: activityId,
          postId: postId,
          reviewId: reviewId,
        );
        if (finalIdx != -1) {
          _applyPostStats(finalIdx, nextStats.copyWith(postId: postId));
          notifyListeners();
        }
      }
    } catch (e) {
      debugPrint('[ActivityController] toggleLike failed: $e');
      if (isDisposed) return;
      final revertIdx = _findActivityIndex(
        activityId: activityId,
        postId: postId,
        reviewId: reviewId,
      );
      if (revertIdx != -1) {
        _applyPostStats(revertIdx, stats);
        notifyListeners();
      }
    } finally {
      _togglingLikes.remove(lockKey);
    }
  }

  // ── Realtime ─────────────────────────────────────────────────────────

  /// Callback para que el screen lo llame cuando reciba un evento realtime.
  /// Debouncea ráfagas de inserciones antes de recargar el rango acumulado
  /// para evitar múltiples refrescos seguidos o tras hacer dispose.
  void onRealtimeEvent() {
    if (isDisposed) return;
    _realtimeDebounceTimer?.cancel();
    _realtimeDebounceTimer = Timer(realtimeDebounceDuration, () {
      _realtimeDebounceTimer = null;
      if (isDisposed) return;
      _triggerRealtimeRefresh();
    });
  }

  void onRealtimeRecord(Map<String, dynamic> record) {
    if (isDisposed) return;
    final uid = record['user_id'] as String?;
    if (uid != null && uid.isNotEmpty) {
      final isRelevant =
          uid == _userId || _friendsStrip.any((f) => f['id'] == uid);
      if (!isRelevant) return;
    }
    onRealtimeEvent();
  }

  void _triggerRealtimeRefresh() {
    if (isDisposed) return;
    refreshInPlace();
    fetchFriendsStrip();
  }

  Future<Map<String, dynamic>?> fetchLatestReviewForUserAndGame(
    String userId,
    int gameId,
  ) =>
      _repo.fetchLatestReviewForUserAndGame(userId, gameId);

  void _subscribeRealtime() {
    if (isDisposed || _realtimeUnsub != null) return;
    _realtimeUnsub = _repo.subscribeToActivityFeedInserts(
      onRealtimeEvent,
      onInsertRecord: onRealtimeRecord,
    );
  }
}
