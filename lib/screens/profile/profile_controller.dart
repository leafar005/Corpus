import 'dart:async';
import 'package:flutter/material.dart';
import '../../../models/models.dart';
import '../../../repositories/auth_repository.dart';
import '../../../repositories/profile_repository.dart';
import '../../../repositories/activity_repository.dart';
import '../../../state/session_state.dart';
import '../../../utils/safe_change_notifier.dart';

class ProfileController extends SafeChangeNotifier {
  ProfileController({
    this.userId,
    ProfileRepository? profileRepo,
    ActivityRepository? activityRepo,
    SessionState? sessionState,
  }) : _repo = profileRepo ?? ProfileRepository(),
       _activityRepo = activityRepo ?? ActivityRepository(),
       _session = sessionState {
    _init();
  }

  final String? userId;
  final ProfileRepository _repo;
  final ActivityRepository _activityRepo;
  final SessionState? _session;

  String? get currentUserId => _repo.currentUserId;

  StreamSubscription<CorpusAuthChangeEvent>? _authSub;
  int _fetchVersion = 0;

  bool isLoading = true;
  bool hasError = false;
  String? errorMessage;
  Map<String, dynamic>? userProfile;
  UserProfile? typedUserProfile;
  List<Map<String, dynamic>> wishlistGames = [];
  List<UserGame> typedWishlistGames = const [];
  int wishlistCount = 0;
  List<Map<String, dynamic>> playingGames = [];
  List<UserGame> typedPlayingGames = const [];
  int playingCount = 0;
  List<Map<String, dynamic>> toPlayGames = [];
  List<UserGame> typedToPlayGames = const [];
  int toPlayCount = 0;
  List<Map<String, dynamic>> beatenGames = [];
  List<UserGame> typedBeatenGames = const [];
  int beatenCount = 0;
  List<Map<String, dynamic>> platinumGames = [];
  List<UserGame> typedPlatinumGames = const [];
  int platinumCount = 0;
  List<double> ratings = [];
  List<Map<String, dynamic>?> hallOfFame = List.filled(5, null);
  List<Game?> typedHallOfFame = List.filled(5, null);
  int friendsCount = 0;
  int groupsCount = 0;

  bool get hasGroups => groupsCount > 0;

  List<Map<String, dynamic>> stories = [];

  bool get isOwnProfile {
    final currentUserId = _repo.currentUserId;
    return userId == null || userId == currentUserId;
  }

  bool get isGuestProfile =>
      userId == null && _repo.currentUserId == null;



  void _init() {
    if (isGuestProfile) {
      isLoading = false;
      notify();
    } else {
      fetchProfileData();
    }

    _authSub = _repo.onAuthEvent.listen((event) {
      if (isDisposed || userId != null) return;
      final loggedInNow = _repo.currentUserId != null;
      if (event == CorpusAuthChangeEvent.signedOut) {
        userProfile = null;
        typedUserProfile = null;
        wishlistGames = [];
        typedWishlistGames = const [];
        wishlistCount = 0;
        playingGames = [];
        typedPlayingGames = const [];
        playingCount = 0;
        toPlayGames = [];
        typedToPlayGames = const [];
        toPlayCount = 0;
        beatenGames = [];
        typedBeatenGames = const [];
        beatenCount = 0;
        platinumGames = [];
        typedPlatinumGames = const [];
        platinumCount = 0;
        ratings = [];
        hallOfFame = List.filled(5, null);
        typedHallOfFame = List.filled(5, null);
        friendsCount = 0;
        groupsCount = 0;
        stories = [];
        hasError = false;
        errorMessage = null;
        isLoading = false;
        notify();
        return;
      }
      if (event == CorpusAuthChangeEvent.signedIn ||
          event == CorpusAuthChangeEvent.initialSession) {
        if (loggedInNow &&
            (userProfile == null ||
                userProfile?['id']?.toString() != _repo.currentUserId)) {
          isLoading = true;
          notify();
          fetchProfileData();
        }
        return;
      }
      if (event == CorpusAuthChangeEvent.userUpdated) {
        if (loggedInNow) {
          fetchProfileData();
        }
        return;
      }
      if (event == CorpusAuthChangeEvent.tokenRefreshed) {
        return;
      }
    });
  }

  @override
  void dispose() {
    _authSub?.cancel();
    super.dispose();
  }

  Future<void> fetchProfileData({bool showLoading = false}) async {
    final currentUserId = _repo.currentUserId;
    final targetUserId = userId ?? currentUserId;
    if (targetUserId == null) {
      isLoading = false;
      hasError = false;
      notify();
      return;
    }

    final version = ++_fetchVersion;
    if (showLoading || hasError) {
      isLoading = true;
      hasError = false;
      errorMessage = null;
      notify();
    }

    try {
      final results = await Future.wait<dynamic>([
        _repo.fetchProfileData(
          targetUserId,
          isOwnProfile: isOwnProfile,
        ),
        if (currentUserId != null)
          _activityRepo
              .fetchRecentStoriesForUsers([targetUserId])
              .catchError((Object e) {
                debugPrint('[ProfileController] fetchRecentStories error: $e');
                return <String, List<Map<String, dynamic>>>{};
              }),
      ]);
      if (isDisposed || version != _fetchVersion) return;

      final data = results[0] as ProfileData;
      userProfile = data.userProfile;
      typedUserProfile = data.userProfile != null
          ? UserProfile.fromMap(data.userProfile!)
          : null;
      wishlistGames = data.wishlistGames;
      typedWishlistGames = data.wishlistGames
          .map(UserGame.fromMap)
          .toList(growable: false);
      wishlistCount = data.wishlistCount;
      playingGames = data.playingGames;
      typedPlayingGames = data.playingGames
          .map(UserGame.fromMap)
          .toList(growable: false);
      playingCount = data.playingCount;
      toPlayGames = data.toPlayGames;
      typedToPlayGames = data.toPlayGames
          .map(UserGame.fromMap)
          .toList(growable: false);
      toPlayCount = data.toPlayCount;
      beatenGames = data.beatenGames;
      typedBeatenGames = data.beatenGames
          .map(UserGame.fromMap)
          .toList(growable: false);
      beatenCount = data.beatenCount;
      platinumGames = data.platinumGames;
      typedPlatinumGames = data.platinumGames
          .map(UserGame.fromMap)
          .toList(growable: false);
      platinumCount = data.platinumCount;
      ratings = data.ratings;
      hallOfFame = data.hallOfFame;
      typedHallOfFame = data.hallOfFame
          .map((g) => g != null ? Game.fromMap(g) : null)
          .toList(growable: false);
      friendsCount = data.friendsCount;
      groupsCount = data.groupsCount;
      hasError = false;
      errorMessage = null;

      if (currentUserId != null && results.length > 1) {
        final recentStoriesMap =
            results[1] as Map<String, List<Map<String, dynamic>>>;
        stories = recentStoriesMap[targetUserId] ?? [];
        if (stories.isNotEmpty) {
          final viewedIds = await _activityRepo.fetchViewedStoryIds(
            userId: currentUserId,
            activityIds: stories
                .map((e) => e['id']?.toString() ?? '')
                .where((id) => id.isNotEmpty)
                .toList(),
          );
          if (isDisposed || version != _fetchVersion) return;
          final session = _session ?? SessionState.instance;
          if (!session.isDisposed) {
            session.markStoriesViewedLocal(viewedIds);
          }
        }
      } else {
        stories = [];
      }
    } catch (e, st) {
      debugPrint(
        '[ProfileController] Error cargando perfil EXACTO: ${e.runtimeType} - $e\n$st',
      );
      if (isDisposed || version != _fetchVersion) return;
      hasError = true;
      errorMessage = e.toString();
    } finally {
      if (!isDisposed && version == _fetchVersion) {
        isLoading = false;
        notify();
      }
    }
  }

  /// Actualiza únicamente el recuento de colecciones para sincronizar la visibilidad de la pestaña.
  Future<void> refreshGroupsCount() async {
    final targetUserId = userId ?? _repo.currentUserId;
    if (targetUserId == null) return;
    final count = await _repo.fetchGroupsCount(targetUserId);
    if (isDisposed) return;
    if (count != groupsCount) {
      groupsCount = count;
      notify();
    }
  }
}
