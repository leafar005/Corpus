import 'dart:async';

import 'package:flutter/widgets.dart';

import '../../models/models.dart';
import '../../repositories/activity_repository.dart';
import '../../state/session_state.dart';
import '../../utils/safe_change_notifier.dart';

/// Un amigo + sus historias, para navegación encadenada tipo Instagram.
class StoryGroup {
  const StoryGroup({required this.userData, required this.activities});

  final Map<String, dynamic> userData;
  final List<Map<String, dynamic>> activities;
}

/// Resultado de navegar entre diapositivas o grupos de historias.
enum StoryNavResult {
  advancedSlide,
  advancedGroup,
  resetCurrentSlide,
  closeViewer,
}

/// Controlador de estado y lógica para [ActivityStoryViewer].
///
/// Gestiona la posición actual (grupo + diapositiva), pausa, interacciones
/// (likes/comentarios) y marcado de historias vistas usando [ActivityRepository]
/// y [SessionState], sin acoplamiento directo a `Supabase.instance`.
class ActivityStoryController extends SafeChangeNotifier {
  ActivityStoryController({
    required List<StoryGroup> groups,
    required int initialGroupIndex,
    int initialActivityIndex = 0,
    ActivityRepository? repo,
    SessionState? sessionState,
  }) : groups = groups.where((g) => g.activities.isNotEmpty).toList(),
       _injectedRepo = repo,
       _injectedSession = sessionState {
    if (this.groups.isEmpty) {
      _groupIndex = 0;
      _activityIndex = 0;
    } else {
      _groupIndex = initialGroupIndex.clamp(0, this.groups.length - 1);
      _activityIndex = initialActivityIndex.clamp(
        0,
        this.groups[_groupIndex].activities.length - 1,
      );
    }
  }

  final List<StoryGroup> groups;
  final ActivityRepository? _injectedRepo;
  final SessionState? _injectedSession;

  late final ActivityRepository _repo = _injectedRepo ?? ActivityRepository();
  SessionState get _session => _injectedSession ?? SessionState.instance;

  late int _groupIndex;
  late int _activityIndex;
  final Set<String> _viewedThisSession = <String>{};

  int _slideDirection = 1;
  bool _isPaused = false;
  int _interactionSeq = 0;
  int _likesCount = 0;
  bool _hasLiked = false;
  bool _isSubmittingComment = false;
  final Set<String> _togglingLikeKeys = <String>{};

  bool get isEmpty => groups.isEmpty;
  int get groupIndex => _groupIndex;
  int get activityIndex => _activityIndex;
  int get slideDirection => _slideDirection;
  bool get isPaused => _isPaused;
  int get likesCount => _likesCount;
  bool get hasLiked => _hasLiked;
  bool get isSubmittingComment => _isSubmittingComment;

  String? get currentUserId {
    try {
      return _repo.currentUserId;
    } catch (_) {
      return null;
    }
  }

  Map<String, dynamic> get currentActivity =>
      groups[_groupIndex].activities[_activityIndex];

  Map<String, dynamic> get currentUserData => groups[_groupIndex].userData;

  Map<String, dynamic>? get currentReview =>
      currentActivity['_review'] as Map<String, dynamic>?;

  String? get currentPostId =>
      (currentActivity['post_id'] as String?) ??
      PostStats.fromDynamic(
        currentActivity['_post'] ?? currentReview?['_post'],
      )?.postId;

  bool get isReviewSlide =>
      !isEmpty &&
      !ActivityRepository.isGroupedActivity(currentActivity) &&
      (currentPostId != null || currentReview?['id'] != null);

  bool get isOwnActivity {
    if (isEmpty) return false;
    final myId = currentUserId;
    final userId = currentUserData['id'] as String?;
    return myId != null && myId == userId;
  }

  /// Inicializa el estado de la primera diapositiva activa.
  void init() {
    if (isEmpty || isDisposed) return;
    _syncCachedInteractions();
    unawaited(loadReviewInteractions());
    markCurrentActivityAsViewed();
  }

  void _syncCachedInteractions() {
    final userId = currentUserId;
    if (!isReviewSlide || userId == null) {
      _likesCount = 0;
      _hasLiked = false;
      return;
    }
    final cachedStats = PostStats.fromDynamic(
      currentActivity['_post'] ?? currentReview?['_post'],
      fallbackPostId: currentPostId,
    );
    _likesCount = cachedStats?.likesCount ?? 0;
    _hasLiked = cachedStats?.likedByMe ?? false;
  }

  void _onSlideEntered() {
    _syncCachedInteractions();
    unawaited(loadReviewInteractions());
    markCurrentActivityAsViewed();
  }

  /// Avanza a la siguiente historia o al siguiente grupo.
  StoryNavResult goNext() {
    if (isEmpty) return StoryNavResult.closeViewer;
    final activities = groups[_groupIndex].activities;
    if (_activityIndex < activities.length - 1) {
      _activityIndex++;
      _onSlideEntered();
      notify();
      return StoryNavResult.advancedSlide;
    }

    final nextGroupIndex = _groupIndex + 1;
    if (nextGroupIndex >= groups.length) {
      return StoryNavResult.closeViewer;
    }

    _slideDirection = 1;
    _groupIndex = nextGroupIndex;
    _activityIndex = ActivityRepository.firstUnseenIndex(
      groups[nextGroupIndex].activities,
      _session.viewedStoryIds.value,
    );
    _onSlideEntered();
    notify();
    return StoryNavResult.advancedGroup;
  }

  /// Retrocede a la historia anterior o al final del grupo previo.
  StoryNavResult goPrevious() {
    if (isEmpty) return StoryNavResult.closeViewer;
    if (_activityIndex > 0) {
      _activityIndex--;
      _onSlideEntered();
      notify();
      return StoryNavResult.advancedSlide;
    }
    if (_groupIndex > 0) {
      _slideDirection = -1;
      _groupIndex--;
      _activityIndex = groups[_groupIndex].activities.length - 1;
      _onSlideEntered();
      notify();
      return StoryNavResult.advancedGroup;
    }
    return StoryNavResult.resetCurrentSlide;
  }

  /// Salta directamente al siguiente grupo de usuario.
  StoryNavResult goNextGroup() {
    if (isEmpty) return StoryNavResult.closeViewer;
    final nextGroupIndex = _groupIndex + 1;
    if (nextGroupIndex >= groups.length) {
      return StoryNavResult.closeViewer;
    }
    _slideDirection = 1;
    _groupIndex = nextGroupIndex;
    _activityIndex = ActivityRepository.firstUnseenIndex(
      groups[nextGroupIndex].activities,
      _session.viewedStoryIds.value,
    );
    _onSlideEntered();
    notify();
    return StoryNavResult.advancedGroup;
  }

  /// Salta directamente al grupo anterior de usuario.
  StoryNavResult goPreviousGroup() {
    if (isEmpty) return StoryNavResult.closeViewer;
    if (_groupIndex > 0) {
      _slideDirection = -1;
      _groupIndex--;
      _activityIndex = groups[_groupIndex].activities.length - 1;
      _onSlideEntered();
      notify();
      return StoryNavResult.advancedGroup;
    }
    return StoryNavResult.resetCurrentSlide;
  }

  /// Cambia el estado de pausa; devuelve `true` si el estado cambió.
  bool setPaused(bool paused) {
    if (_isPaused == paused) return false;
    _isPaused = paused;
    notify();
    return true;
  }

  /// Carga likes reales del servidor para la reseña actual.
  Future<void> loadReviewInteractions() async {
    if (isEmpty || isDisposed) return;
    final seq = ++_interactionSeq;
    final review = currentReview;
    final reviewId = review?['id'] as String?;
    final userId = currentUserId;

    if (!isReviewSlide) {
      if (_likesCount != 0 || _hasLiked) {
        _likesCount = 0;
        _hasLiked = false;
        notify();
      }
      return;
    }

    try {
      String? postId = currentPostId;
      if (postId == null && reviewId != null) {
        postId = await _repo.resolvePostIdForReview(reviewId, create: false);
      }
      if (postId == null || isDisposed || seq != _interactionSeq) return;

      final result = await _repo.fetchInteractions(postId, userId ?? '');
      if (isDisposed || seq != _interactionSeq) return;

      _likesCount = result.likesCount;
      _hasLiked = userId != null && result.hasLiked;
      notify();
    } catch (e) {
      debugPrint('[ActivityStoryController] fetchInteractions failed: $e');
    }
  }

  /// Marca la actividad actual como vista optimista y en servidor.
  void markCurrentActivityAsViewed() {
    if (isEmpty) return;
    final ids = ActivityRepository.activityIdsOf(currentActivity);
    final myId = currentUserId;
    if (ids.isEmpty || myId == null) return;

    final unseenIds = ids
        .where((id) => !_viewedThisSession.contains(id))
        .toList();
    if (unseenIds.isEmpty) return;
    _viewedThisSession.addAll(unseenIds);

    final session = _session;
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (!isDisposed && !session.isDisposed) {
        session.markStoriesViewedLocal(unseenIds);
      }
    });

    unawaited(
      _repo
          .markStoriesViewed(userId: myId, activityIds: unseenIds)
          .catchError((Object e) {
            debugPrint(
              '[ActivityStoryController] markStoriesViewed failed: $e',
            );
          }),
    );
  }

  void _updateTargetSlidePostStats(
    Map<String, dynamic> targetActivity,
    Map<String, dynamic>? targetReview,
    PostStats stats,
  ) {
    final map = stats.toMap();
    targetActivity['_post'] = map;
    if (stats.postId.isNotEmpty) {
      targetActivity['post_id'] ??= stats.postId;
    }
    if (targetReview != null) {
      final mutableReview = Map<String, dynamic>.from(targetReview);
      mutableReview['_post'] = map;
      targetActivity['_review'] = mutableReview;
    }
  }

  /// Alterna el like sobre la historia de reseña actual con rollback optimista.
  Future<void> toggleLike() async {
    if (isEmpty || isDisposed) return;
    final targetSeq = _interactionSeq;
    final lockKey = '$_groupIndex:$_activityIndex';
    if (!_togglingLikeKeys.add(lockKey)) return;

    final targetActivity = currentActivity;
    final targetReview = currentReview;
    final reviewId = targetReview?['id'] as String?;
    final userId = currentUserId;
    String? postId = currentPostId;
    if ((postId == null && reviewId == null) || userId == null) {
      _togglingLikeKeys.remove(lockKey);
      return;
    }

    final wasLiked = _hasLiked;
    final prevCount = _likesCount;
    final nextCount = (prevCount + (wasLiked ? -1 : 1)).clamp(0, 1 << 30);
    final prevStats =
        PostStats.fromDynamic(
          targetActivity['_post'] ?? targetReview?['_post'],
          fallbackPostId: postId,
        ) ??
        PostStats(
          postId: postId ?? '',
          likesCount: prevCount,
          likedByMe: wasLiked,
        );
    final nextStats = prevStats.copyWith(
      likedByMe: !wasLiked,
      likesCount: nextCount,
    );

    _hasLiked = !wasLiked;
    _likesCount = nextCount;
    _updateTargetSlidePostStats(targetActivity, targetReview, nextStats);
    notify();

    try {
      postId ??= await _repo.resolvePostIdForReview(reviewId!, create: true);
      if (postId == null) {
        _updateTargetSlidePostStats(targetActivity, targetReview, prevStats);
        if (!isDisposed && _interactionSeq == targetSeq) {
          _hasLiked = wasLiked;
          _likesCount = prevCount;
          notify();
        }
        return;
      }

      await _repo.toggleLike(
        postId: postId,
        userId: userId,
        currentlyLiked: wasLiked,
      );
      if (nextStats.postId != postId) {
        _updateTargetSlidePostStats(
          targetActivity,
          targetReview,
          nextStats.copyWith(postId: postId),
        );
      }
    } catch (e) {
      debugPrint('[ActivityStoryController] toggleLike failed: $e');
      _updateTargetSlidePostStats(targetActivity, targetReview, prevStats);
      if (!isDisposed && _interactionSeq == targetSeq) {
        _hasLiked = wasLiked;
        _likesCount = prevCount;
        notify();
      }
    } finally {
      _togglingLikeKeys.remove(lockKey);
    }
  }

  /// Envía un comentario sobre la historia de reseña actual.
  Future<bool> submitComment(String rawContent) async {
    if (isEmpty || isDisposed) return false;
    final content = rawContent.trim();
    if (content.isEmpty || _isSubmittingComment) return false;

    final targetSeq = _interactionSeq;
    final reviewId = currentReview?['id'] as String?;
    final userId = currentUserId;
    String? postId = currentPostId;
    if ((postId == null && reviewId == null) || userId == null) return false;

    _isSubmittingComment = true;
    notify();

    try {
      postId ??= await _repo.resolvePostIdForReview(reviewId!, create: true);
      if (postId == null || isDisposed) return false;

      await _repo.submitComment(
        postId: postId,
        userId: userId,
        content: content,
        commentImage: null,
        attachedGame: null,
      );
      if (!isDisposed && _interactionSeq == targetSeq) {
        await loadReviewInteractions();
      }
      return true;
    } finally {
      if (!isDisposed) {
        _isSubmittingComment = false;
        notify();
      }
    }
  }
}
