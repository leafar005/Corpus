import 'dart:async';

import 'package:flutter/foundation.dart';

import '../../repositories/activity_repository.dart';
import '../../repositories/auth_repository.dart';
import '../../repositories/notifications_repository.dart';
import '../../repositories/social_repository.dart';
import '../../state/session_state.dart';

/// Controller para [MainScreen].
///
/// Gestiona los tres canales Realtime (amistad, actividad, notificaciones) y
/// los contadores de badge correspondientes mediante repositorios inyectables.
class MainScreenController {
  MainScreenController({
    required this.isOnActivityTab,
    SocialRepository? socialRepo,
    ActivityRepository? activityRepo,
    NotificationsRepository? notificationsRepo,
    SessionState? sessionState,
  }) : _injectedSocialRepo = socialRepo,
       _injectedActivityRepo = activityRepo,
       _injectedNotificationsRepo = notificationsRepo,
       _session = sessionState;

  /// Devuelve true cuando el usuario está en la pestaña Actividad.
  /// Se usa para evitar incrementar el badge mientras ya la tiene abierta.
  final bool Function() isOnActivityTab;

  final SocialRepository? _injectedSocialRepo;
  final ActivityRepository? _injectedActivityRepo;
  final NotificationsRepository? _injectedNotificationsRepo;
  final SessionState? _session;

  late final SocialRepository _socialRepo =
      _injectedSocialRepo ?? SocialRepository();
  late final ActivityRepository _activityRepo =
      _injectedActivityRepo ?? ActivityRepository();
  late final NotificationsRepository _notificationsRepo =
      _injectedNotificationsRepo ?? NotificationsRepository();

  SessionState get _sessionState => _session ?? SessionState.instance;

  bool _disposed = false;

  RealtimeUnsubscribe? _friendshipsUnsub;
  RealtimeUnsubscribe? _activityFeedUnsub;
  RealtimeUnsubscribe? _notificationsUnsub;

  final Set<String> _recentActivityGames = <String>{};
  final Set<String> _countedPostIds = <String>{};

  String? get _myId => _socialRepo.currentUserId;

  // ──────────────────────────────────────────────────────────────────────────
  // Ciclo de vida
  // ──────────────────────────────────────────────────────────────────────────

  /// Inicia las tres suscripciones Realtime y carga los badges iniciales.
  void init() {
    if (_disposed) return;
    _subscribeFriendRequests();
    _subscribeActivityFeed();
    _subscribeNotifications();
  }

  /// Cancela todos los canales abiertos. Llamar desde [State.dispose].
  void dispose() {
    if (_disposed) return;
    _disposed = true;
    for (final unsub in [
      _friendshipsUnsub,
      _activityFeedUnsub,
      _notificationsUnsub,
    ]) {
      if (unsub != null) {
        unawaited(
          unsub().catchError((Object e) {
            debugPrint('[MainScreenController] Error removiendo canal: $e');
          }),
        );
      }
    }
    _friendshipsUnsub = null;
    _activityFeedUnsub = null;
    _notificationsUnsub = null;
  }

  // ──────────────────────────────────────────────────────────────────────────
  // Badges
  // ──────────────────────────────────────────────────────────────────────────

  /// Recarga todos los contadores de badge desde el servidor en paralelo.
  /// Llamar al volver de segundo plano (excepto si estamos en pestaña Actividad).
  Future<void> fetchInitialBadges() async {
    if (_disposed) return;
    final myId = _myId;
    if (myId == null) return;

    await Future.wait([
      () async {
        try {
          final count = await _socialRepo.fetchPendingReceivedCount();
          if (_disposed) return;
          _sessionState.unreadFriendRequestsCount.value = count;
        } catch (e) {
          debugPrint(
            '[MainScreenController] Error cargando solicitudes de amistad: $e',
          );
        }
      }(),
      () async {
        try {
          final count = await _activityRepo.fetchUnreadActivityCount();
          if (_disposed) return;
          if (isOnActivityTab()) {
            _sessionState.unreadActivityCount.value = 0;
            if (count > 0) {
              unawaited(_activityRepo.markActivityRead());
            }
          } else {
            _sessionState.unreadActivityCount.value = count;
          }
        } catch (e) {
          debugPrint('[MainScreenController] Error fetch activity summary: $e');
        }
      }(),
      fetchNotificationsCount(),
    ]);
  }

  /// Marca la actividad como leída: reset optimista en la UI + persistencia
  /// en servidor (para sincronizar otros dispositivos de la misma cuenta).
  Future<void> markActivityRead() async {
    if (_disposed) return;
    final myId = _myId;
    if (myId == null) return;

    _sessionState.unreadActivityCount.value = 0;
    _recentActivityGames.clear();
    _countedPostIds.clear();
    try {
      await _activityRepo.markActivityRead();
    } catch (e) {
      debugPrint(
        '[MainScreenController] Error marcando actividad como leída: $e',
      );
    }
  }

  Future<void> _refreshFriendRequestsCount() async {
    if (_disposed) return;
    final myId = _myId;
    if (myId == null) return;
    try {
      final count = await _socialRepo.fetchPendingReceivedCount();
      if (_disposed) return;
      _sessionState.unreadFriendRequestsCount.value = count;
    } catch (e) {
      debugPrint(
        '[MainScreenController] Error refrescando solicitudes de amistad: $e',
      );
    }
  }

  /// Recarga el conteo de notificaciones no leídas.
  Future<void> fetchNotificationsCount() async {
    if (_disposed) return;
    final myId = _myId;
    if (myId == null) return;
    try {
      final count = await _notificationsRepo.fetchUnreadCount();
      if (_disposed) return;
      _sessionState.unreadNotificationsCount.value = count;
    } catch (e) {
      debugPrint('[MainScreenController] Error fetch notifications count: $e');
    }
  }

  // ──────────────────────────────────────────────────────────────────────────
  // Canales Realtime (privados)
  // ──────────────────────────────────────────────────────────────────────────

  static bool _trackBounded(Set<String> set, String key, int maxSize) {
    if (!set.add(key)) return false;
    while (set.length > maxSize) {
      set.remove(set.first);
    }
    return true;
  }

  void _subscribeFriendRequests() {
    final myId = _myId;
    if (myId == null) return;

    _friendshipsUnsub = _socialRepo.subscribePendingFriendRequests(
      userId: myId,
      onNewPendingRequest: () {
        if (_disposed) return;
        _sessionState.unreadFriendRequestsCount.value++;
      },
      onPendingChanged: () {
        if (_disposed) return;
        unawaited(_refreshFriendRequestsCount());
      },
      onReconnected: () {
        if (_disposed) return;
        unawaited(_refreshFriendRequestsCount());
      },
    );
  }

  void _subscribeActivityFeed() {
    final myId = _myId;
    if (myId == null) return;

    unawaited(fetchInitialBadges());

    _activityFeedUnsub = _activityRepo.subscribeActivityFeedBadge(
      userId: myId,
      onInsert: (record) {
        if (_disposed) return;
        final userId = record['user_id'];
        if (userId == myId) return; // Ignorar posts propios.

        final gameId = record['game_id'];
        if (gameId != null) {
          final key = '${userId}_$gameId';
          if (!_trackBounded(_recentActivityGames, key, 50)) return;
        }

        // Todos los ítems que comparten `post_id` (posts agrupados o fusión
        // reviewed + status_change) incrementan el contador solo una vez.
        final postId = record['post_id'] as String?;
        if (postId != null && !_trackBounded(_countedPostIds, postId, 100)) {
          return;
        }

        if (!isOnActivityTab()) {
          _sessionState.unreadActivityCount.value++;
        }
      },
      onReconnected: () {
        if (_disposed) return;
        if (isOnActivityTab()) {
          unawaited(markActivityRead());
          unawaited(_refreshFriendRequestsCount());
          unawaited(fetchNotificationsCount());
        } else {
          unawaited(fetchInitialBadges());
        }
      },
    );
  }

  void _subscribeNotifications() {
    final myId = _myId;
    if (myId == null) return;

    _notificationsUnsub = _notificationsRepo.subscribeNotificationsBadge(
      userId: myId,
      onChanged: () {
        if (_disposed) return;
        unawaited(fetchNotificationsCount());
      },
      onReconnected: () {
        if (_disposed) return;
        unawaited(fetchNotificationsCount());
      },
    );
  }

  // ──────────────────────────────────────────────────────────────────────────
  // Helpers
  // ──────────────────────────────────────────────────────────────────────────

  /// Devuelve true si la plataforma debe persistir la pestaña activa entre
  /// sesiones (web + escritorio nativo).
  static bool get shouldPersistTab {
    if (kIsWeb) return true;
    return defaultTargetPlatform == TargetPlatform.windows ||
        defaultTargetPlatform == TargetPlatform.linux ||
        defaultTargetPlatform == TargetPlatform.macOS;
  }
}
