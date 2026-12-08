import 'package:flutter/material.dart';
import 'package:corpus/globals.dart';
import 'package:corpus/widgets/corpus_tabler_icon.dart';
import 'package:corpus/widgets/corpus_icon_kind.dart';
import '../../models/models.dart';
import '../../widgets/guest_login_prompt.dart';
import '../../widgets/corpus_network_image.dart';
import '../../widgets/friendship_button.dart';
import 'package:corpus/routes/corpus_router.dart';
import 'package:corpus/routes/app_navigation_controller.dart';
import '../../widgets/level_progress_bar.dart';
import 'widgets/profile_mobile_header.dart';
import '../../widgets/activity_story_ring.dart';
import '../activity/activity_story_viewer.dart';
import '../../repositories/activity_repository.dart';
import '../../repositories/social_repository.dart';
import '../../state/session_state.dart';

import 'profile_achievements_tab.dart';
import 'profile_journal_tab.dart';
import 'profile_reviews_tab.dart';
import 'profile_games_grid_tab.dart';
import '../my_games/groups_tab.dart';
import 'currently_playing_badge.dart';

import 'profile_controller.dart';
import '../../widgets/genre_radar_section.dart';
import '../social/user_friends_screen.dart';
import 'widgets/profile_hall_of_fame.dart';
import 'widgets/profile_ratings_histogram.dart';
import 'widgets/profile_giant_stats.dart';
import 'widgets/profile_games_overview.dart';
import 'widgets/profile_sidebar_info.dart';

class ProfileScreen extends StatefulWidget {
  /// Si se proporciona, muestra el perfil de ese usuario. Si no, el propio.
  final String? userId;
  const ProfileScreen({super.key, this.userId});

  @override
  State<ProfileScreen> createState() => _ProfileScreenState();
}

class _ProfileScreenState extends State<ProfileScreen> {
  late ProfileController _controller;

  int _selectedTab = 0;
  final Set<int> _visitedTabs = {0};
  String? _juegosStatusFilter;

  bool get _isLoading => _controller.isLoading;
  Map<String, dynamic>? get _userProfile => _controller.userProfile;
  UserProfile? get _typedUserProfile => _controller.typedUserProfile;
  List<UserGame> get _wishlistGames => _controller.typedWishlistGames;
  List<UserGame> get _playingGames => _controller.typedPlayingGames;
  List<UserGame> get _toPlayGames => _controller.typedToPlayGames;
  List<UserGame> get _beatenGames => _controller.typedBeatenGames;
  List<UserGame> get _platinumGames => _controller.typedPlatinumGames;
  List<double> get _ratings => _controller.ratings;
  List<Map<String, dynamic>?> get _hallOfFame => _controller.hallOfFame;
  List<Game?> get _typedHallOfFame => _controller.typedHallOfFame;

  bool get _isOwnProfile => _controller.isOwnProfile;
  bool get _isGuestProfile => _controller.isGuestProfile;
  bool get _showCollectionsTab => _controller.hasGroups;

  final ScrollController _scrollController = ScrollController();
  final GlobalKey _tabsKey = GlobalKey();

  void _scrollToTabs() {
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (!mounted) return;
      final isDesktop = MediaQuery.sizeOf(context).width > kDesktopBreakpoint;

      if (isDesktop) {
        if (_tabsKey.currentContext != null) {
          Scrollable.ensureVisible(
            _tabsKey.currentContext!,
            duration: const Duration(milliseconds: 300),
            curve: Curves.easeOut,
            alignment: 0.0,
          );
        }
      } else {
        if (_scrollController.hasClients) {
          // Banner es 150, más el colapso del header (~60-82).
          final hasPlaying = _userProfile?['currently_playing_appid'] != null;
          final rawTarget = hasPlaying ? 232.0 : 210.0;
          final target = rawTarget.clamp(
            0.0,
            _scrollController.position.maxScrollExtent,
          );
          _scrollController.animateTo(
            target,
            duration: const Duration(milliseconds: 300),
            curve: Curves.easeOut,
          );
        }
      }
    });
  }

  late final SessionState _session;

  @override
  void initState() {
    super.initState();
    _session = SessionScope.of(context);
    _controller = ProfileController(
      userId: widget.userId,
      sessionState: _session,
    );
    _controller.addListener(_syncSelectedTabWithCollections);
    _session.libraryUpdate.addListener(_onLibraryUpdated);
    _session.groupsUpdate.addListener(_onGroupsUpdated);
    // Solo la instancia raíz del tab Perfil (perfil propio) reacciona
    // a la señal de scroll-al-inicio emitida desde MainScreen.
    if (widget.userId == null) {
      _session.scrollToTopFor(CorpusTab.profile).addListener(_onScrollToTop);
    }
  }

  @override
  void didUpdateWidget(covariant ProfileScreen oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.userId != widget.userId) {
      if (oldWidget.userId == null) {
        _session
            .scrollToTopFor(CorpusTab.profile)
            .removeListener(_onScrollToTop);
      }
      _controller.removeListener(_syncSelectedTabWithCollections);
      _controller.dispose();
      _controller = ProfileController(
        userId: widget.userId,
        sessionState: _session,
      );
      _controller.addListener(_syncSelectedTabWithCollections);
      if (widget.userId == null) {
        _session.scrollToTopFor(CorpusTab.profile).addListener(_onScrollToTop);
      }
      _selectedTab = 0;
      _visitedTabs
        ..clear()
        ..add(0);
      _juegosStatusFilter = null;
    }
  }

  @override
  void dispose() {
    _session.libraryUpdate.removeListener(_onLibraryUpdated);
    _session.groupsUpdate.removeListener(_onGroupsUpdated);
    if (widget.userId == null) {
      _session.scrollToTopFor(CorpusTab.profile).removeListener(_onScrollToTop);
    }
    _controller.removeListener(_syncSelectedTabWithCollections);
    _controller.dispose();
    _scrollController.dispose();
    super.dispose();
  }

  /// Reacciona a la señal de scroll-al-inicio emitida por MainScreen cuando
  /// el usuario toca el icono del tab Perfil estando ya en él.
  void _onScrollToTop() {
    if (!mounted) return;
    // Volver a la primera sub-pestaña (índice 0).
    if (_selectedTab != 0) {
      setState(() => _selectedTab = 0);
    }
    // Animar hasta la parte superior del scroll principal.
    if (_scrollController.hasClients) {
      _scrollController.animateTo(
        0,
        duration: const Duration(milliseconds: 300),
        curve: Curves.easeOut,
      );
    }
  }

  void _onLibraryUpdated() {
    if (!mounted || !_isOwnProfile || _isGuestProfile) return;
    _controller.fetchProfileData();
  }

  void _onGroupsUpdated() {
    if (!mounted || !_isOwnProfile || _isGuestProfile) return;
    _controller.refreshGroupsCount();
  }

  void _syncSelectedTabWithCollections() {
    if (!mounted) return;
    if (!_showCollectionsTab &&
        (_selectedTab == 2 || _visitedTabs.contains(2))) {
      setState(() {
        if (_selectedTab == 2) _selectedTab = 0;
        _visitedTabs.remove(2);
      });
    }
  }

  void _openOwnStory() {
    if (_controller.stories.isEmpty || _controller.userProfile == null) return;

    final group = StoryGroup(
      userData: _controller.userProfile!,
      activities: _controller.stories,
    );

    final viewedIds = _session.viewedStoryIds.value;
    final initialActivityIndex = ActivityRepository.firstUnseenIndex(
      group.activities,
      viewedIds,
    );

    Navigator.push(
      context,
      PageRouteBuilder(
        opaque: false,
        pageBuilder: (_, _, _) => ActivityStoryViewer(
          groups: [group],
          initialGroupIndex: 0,
          initialActivityIndex: initialActivityIndex,
        ),
        transitionsBuilder: (_, animation, _, child) =>
            FadeTransition(opacity: animation, child: child),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    return ListenableBuilder(
      listenable: _controller,
      builder: (context, _) {
        if (_isGuestProfile) {
          return Scaffold(
            backgroundColor: Theme.of(context).scaffoldBackgroundColor,
            body: const Center(
              child: GuestLoginPrompt(
                message: 'Inicia sesión para ver y personalizar tu perfil.',
              ),
            ),
          );
        }

        if (_isLoading) {
          return const Scaffold(
            body: Center(child: CircularProgressIndicator()),
          );
        }

        if (_controller.hasError) {
          return Scaffold(
            body: Center(
              child: Column(
                mainAxisAlignment: MainAxisAlignment.center,
                children: [
                  const CorpusTablerIcon(CorpusIconKind.errorOutline, size: 48, color: Colors.red),
                  const SizedBox(height: 16),
                  const Text('No se pudo cargar el perfil.'),
                  const SizedBox(height: 8),
                  TextButton.icon(
                    onPressed: () {
                      _controller.fetchProfileData();
                    },
                    icon: const CorpusTablerIcon(CorpusIconKind.refresh),
                    label: const Text('Reintentar'),
                  ),
                ],
              ),
            ),
          );
        }

        final isDesktop = MediaQuery.sizeOf(context).width > kDesktopBreakpoint;

        final topPadding = MediaQuery.paddingOf(context).top;

        return Scaffold(
          backgroundColor: Theme.of(context).scaffoldBackgroundColor,
          body: Scrollbar(
            controller: _scrollController,
            thumbVisibility: isDesktop,
            child: CustomScrollView(
              controller: _scrollController,
              slivers: [
                if (isDesktop) ...[
                  SliverToBoxAdapter(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        _buildHeader(isDesktop: true),
                        // Espacio para el overflow del avatar (radio 60+borde 4 = 64px sobresalto)
                        // La barra de nivel ya va DENTRO del header en el Positioned
                        const SizedBox(height: 64),
                      ],
                    ),
                  ),
                  // Línea separadora full-width entre la zona superior y el contenido
                  SliverToBoxAdapter(
                    child: Divider(
                      height: 1,
                      thickness: 1,
                      color: Theme.of(
                        context,
                      ).colorScheme.onSurface.withValues(alpha: 0.1),
                    ),
                  ),
                  SliverMainAxisGroup(
                    slivers: [
                      PinnedHeaderSliver(
                        key: _tabsKey,
                        child: _buildNavBar(isDesktop: true),
                      ),
                      SliverPadding(
                        padding: const EdgeInsets.symmetric(horizontal: 40),
                        sliver: SliverCrossAxisGroup(
                          slivers: [
                            SliverConstrainedCrossAxis(
                              maxExtent: 300,
                              sliver: SliverToBoxAdapter(
                                child: Transform.translate(
                                  // Desplazamos la sidebar hacia arriba para que "Bio" se alinee visualmente
                                  // con el texto de las tabs, que tienen padding y ocupan 56px de alto
                                  offset: const Offset(0, -40),
                                  child: Column(
                                    crossAxisAlignment:
                                        CrossAxisAlignment.start,
                                    children: [ProfileSidebarInfo(
                      userProfile: _typedUserProfile,
                      ratings: _ratings,
                      resolvedUserId: _userProfile?['id'] as String? ?? widget.userId ?? _controller.currentUserId,
                    )],
                                  ),
                                ),
                              ),
                            ),
                            const SliverConstrainedCrossAxis(
                              maxExtent: 40,
                              sliver: SliverToBoxAdapter(
                                child: SizedBox.shrink(),
                              ),
                            ),
                            SliverCrossAxisExpanded(
                              flex: 1,
                              sliver: _buildCurrentTabContent(isMobile: false),
                            ),
                          ],
                        ),
                      ),
                    ],
                  ),
                ] else ...[
                  SliverToBoxAdapter(child: _buildMobileBanner()),
                  SliverMainAxisGroup(
                    slivers: [
                      SliverToBoxAdapter(child: SizedBox.shrink(key: _tabsKey)),
                      SliverPersistentHeader(
                        pinned: true,
                        delegate: MobileProfileHeaderDelegate(
                          topPadding: topPadding,
                          hasCurrentlyPlaying:
                              _userProfile?['currently_playing_appid'] != null,
                          rebuildKey: (
                            _typedUserProfile?.id,
                            _typedUserProfile?.xp,
                            _typedUserProfile?.avatarUrl,
                            _typedUserProfile?.currentlyPlayingAppId,
                            _controller.stories.length,
                            _controller.friendsCount,
                            _selectedTab,
                          ),
                          profileBuilder: (collapseProgress) =>
                              ProfileMobileHeader(
                                userProfile: _typedUserProfile,
                                collapseProgress: collapseProgress,
                                openOwnStory: _openOwnStory,
                                stories: _controller.stories,
                                isOwnProfile: _isOwnProfile,
                                onLevelTapped: () {
                                  final userId =
                                      _userProfile?['id'] ??
                                      _controller.currentUserId;
                                  if (userId == null) return;
                                  context
                                      .pushAchievements(
                                        userId,
                                        (_userProfile?['xp'] as num?)
                                                ?.toInt() ??
                                            0,
                                      )
                                      .then((_) {
                                        if (mounted) {
                                          _controller.fetchProfileData();
                                        }
                                      });
                                },
                                buildFriendsCountLink: _buildFriendsCountLink,
                              ),
                          tabBarBuilder: () => _buildNavBar(isDesktop: false),
                        ),
                      ),
                      _buildCurrentTabContent(isMobile: true),
                    ],
                  ),
                ],
              ],
            ),
          ),
        );
      },
    );
  }

  Widget _buildMobileBanner() {
    final bannerUrl = _userProfile?['banner_url'];
    final isMe =
        _userProfile?['id'] != null &&
        _userProfile!['id'] == _controller.currentUserId;
    // Misma altura de layout y de imagen: no pintar fuera de la caja
    // (eso tapaba el avatar/nombre del header sticky).
    const bannerHeight = 150.0;
    final topInset = MediaQuery.paddingOf(context).top;

    return SizedBox(
      height: bannerHeight,
      child: Stack(
        fit: StackFit.expand,
        clipBehavior: Clip.none,
        children: [
          if (bannerUrl == null)
            DecoratedBox(
              decoration: BoxDecoration(
                gradient: LinearGradient(
                  colors: [Colors.deepPurple.shade800, Colors.red.shade900],
                  begin: Alignment.topLeft,
                  end: Alignment.bottomRight,
                ),
              ),
            )
          else
            CorpusNetworkImage(
              url: bannerUrl.toString(),
              cacheWidth: 960,
              fit: BoxFit.cover,
              alignment: Alignment.center,
              placeholder: DecoratedBox(
                decoration: BoxDecoration(
                  gradient: LinearGradient(
                    colors: [Colors.deepPurple.shade800, Colors.red.shade900],
                    begin: Alignment.topLeft,
                    end: Alignment.bottomRight,
                  ),
                ),
              ),
            ),
          Positioned(
            top: 0,
            left: 0,
            right: 0,
            bottom: -2,
            child: IgnorePointer(
              child: DecoratedBox(
                decoration: BoxDecoration(
                  gradient: LinearGradient(
                    begin: Alignment.topCenter,
                    end: Alignment.bottomCenter,
                    stops: const [0.0, 0.55, 0.78, 1.0],
                    colors: [
                      Theme.of(
                        context,
                      ).scaffoldBackgroundColor.withValues(alpha: 0.0),
                      Theme.of(
                        context,
                      ).scaffoldBackgroundColor.withValues(alpha: 0.15),
                      Theme.of(
                        context,
                      ).scaffoldBackgroundColor.withValues(alpha: 0.55),
                      Theme.of(context).scaffoldBackgroundColor,
                    ],
                  ),
                ),
              ),
            ),
          ),
          if (Navigator.canPop(context))
            Positioned(
              top: topInset + 4.0,
              left: 4,
              child: IconButton(
                icon: const CorpusTablerIcon(CorpusIconKind.arrowBack, color: Colors.white),
                onPressed: () =>
                    AppNavigationController.instance.requestBack(context),
                style: IconButton.styleFrom(
                  backgroundColor: Colors.black.withValues(alpha: 0.5),
                ),
              ),
            ),
          if (isMe)
            Positioned(
              top: topInset + 4.0,
              right: 4,
              child: Row(
                children: [
                  _FriendsBadgeButton(
                    onPressed: () => context.pushFriends(),
                  ),
                  IconButton(
                    icon: const CorpusTablerIcon(CorpusIconKind.settings,
                      color: Colors.white,
                    ),
                    onPressed: () {
                      context.pushSettings(_userProfile!, _hallOfFame).then((
                        _,
                      ) {
                        if (mounted) _controller.fetchProfileData();
                      });
                    },
                  ),
                ],
              ),
            ),
        ],
      ),
    );
  }

  Widget _buildHeader({required bool isDesktop}) {
    final username = _userProfile?['username'] ?? 'Jugador';
    final displayName = _userProfile?['display_name'] ?? username;
    final avatarUrl = _userProfile?['avatar_url'];
    final bannerUrl = _userProfile?['banner_url'];
    final isMe =
        _userProfile?['id'] != null &&
        _userProfile!['id'] == _controller.currentUserId;

    // Altura de LAYOUT calculada para mantener siempre un aspecto 3:1
    // Limitamos la altura máxima en PC para que no ocupe media pantalla.
    final screenWidth = MediaQuery.sizeOf(context).width;
    final bannerHeight = (screenWidth / 3).clamp(120.0, 340.0);

    // Altura VISUAL de la imagen igual al layout para que
    // el espacio y las proporciones sean consistentes en PC y móvil.
    final bannerImageHeight = bannerHeight;

    return SizedBox(
      height: bannerHeight + 60,
      child: Stack(
        clipBehavior: Clip.none,
        children: [
          // Banner — ahora Positioned con su propia altura, mayor que
          // la del SizedBox que lo contiene. El sobrante se pinta por
          // debajo, detrás del avatar y de la barra de nivel.
          Positioned(
            top: 0,
            left: 0,
            right: 0,
            height: bannerImageHeight,
            child: bannerUrl == null
                ? Container(
                    decoration: BoxDecoration(
                      gradient: LinearGradient(
                        colors: [
                          Colors.deepPurple.shade800,
                          Colors.red.shade900,
                        ],
                        begin: Alignment.topLeft,
                        end: Alignment.bottomRight,
                      ),
                    ),
                  )
                : CorpusNetworkImage(
                    url: bannerUrl.replaceAll('t_cover_big', 't_1080p'),
                    fit: BoxFit.cover,
                    alignment: Alignment.center,
                    placeholder: Container(
                      decoration: BoxDecoration(
                        gradient: LinearGradient(
                          colors: [
                            Colors.deepPurple.shade800,
                            Colors.red.shade900,
                          ],
                          begin: Alignment.topLeft,
                          end: Alignment.bottomRight,
                        ),
                      ),
                    ),
                  ),
          ),

          // Degradado inferior — misma altura que la imagen, para que
          // el fundido recorra todo el tramo añadido y llegue negro
          // del todo justo por la zona de la barra de nivel.
          Positioned(
            top: 0,
            left: 0,
            right: 0,
            height:
                bannerImageHeight +
                2, // Se extiende 2px por debajo para tapar la costura
            child: IgnorePointer(
              child: Container(
                decoration: BoxDecoration(
                  gradient: LinearGradient(
                    begin: Alignment.topCenter,
                    end: Alignment.bottomCenter,
                    stops: const [0.0, 0.5, 0.62, 0.72, 0.81, 0.89, 0.96, 1.0],
                    colors: [
                      Theme.of(
                        context,
                      ).scaffoldBackgroundColor.withValues(alpha: 0.0),
                      Theme.of(
                        context,
                      ).scaffoldBackgroundColor.withValues(alpha: 0.0),
                      Theme.of(
                        context,
                      ).scaffoldBackgroundColor.withValues(alpha: 0.08),
                      Theme.of(
                        context,
                      ).scaffoldBackgroundColor.withValues(alpha: 0.22),
                      Theme.of(
                        context,
                      ).scaffoldBackgroundColor.withValues(alpha: 0.42),
                      Theme.of(
                        context,
                      ).scaffoldBackgroundColor.withValues(alpha: 0.65),
                      Theme.of(
                        context,
                      ).scaffoldBackgroundColor.withValues(alpha: 0.85),
                      Theme.of(context).scaffoldBackgroundColor,
                    ],
                  ),
                ),
              ),
            ),
          ),

          // Back Button (if navigated from another screen)
          if (Navigator.canPop(context))
            Positioned(
              top:
                  MediaQuery.paddingOf(context).top + (isDesktop ? 10.0 : 4.0),
              left: 4,
              child: IconButton(
                icon: const CorpusTablerIcon(CorpusIconKind.arrowBack, color: Colors.white),
                onPressed: () =>
                    AppNavigationController.instance.requestBack(context),
                style: IconButton.styleFrom(
                  backgroundColor: Colors.black.withValues(alpha: 0.5),
                ),
              ),
            ),

          // Buttons: Friends + Settings
          if (isMe)
            Positioned(
              top:
                  MediaQuery.paddingOf(context).top + (isDesktop ? 10.0 : 4.0),
              right: 4,
              child: Row(
                children: [
                  _FriendsBadgeButton(
                    onPressed: () => context.pushFriends(),
                  ),
                  IconButton(
                    icon: const CorpusTablerIcon(CorpusIconKind.settings,
                      color: Colors.white,
                    ),
                    onPressed: () {
                      context.pushSettings(_userProfile!, _hallOfFame).then((
                        _,
                      ) {
                        if (mounted) _controller.fetchProfileData();
                      });
                    },
                  ),
                ],
              ),
            ),
          if (!isMe && _userProfile?['id'] != null)
            Positioned(
              top:
                  MediaQuery.paddingOf(context).top + (isDesktop ? 10.0 : 4.0),
              right: 16,
              child: Container(
                decoration: BoxDecoration(
                  color: Colors.black.withValues(alpha: 0.5),
                  borderRadius: BorderRadius.circular(20),
                ),
                child: FriendshipButton(
                  targetUserId: _userProfile!['id'].toString(),
                ),
              ),
            ),

          Positioned(
            bottom: 20,
            left: isDesktop ? 40 : 16,
            right: isDesktop ? 40 : null, // en desktop ocupa todo el ancho
            child: Row(
              crossAxisAlignment: CrossAxisAlignment.end,
              children: [
                GestureDetector(
                  onTap: _openOwnStory,
                  child: ValueListenableBuilder<Set<String>>(
                    valueListenable: _session.viewedStoryIds,
                    builder: (context, viewedIds, _) {
                      final hasStory = _controller.stories.isNotEmpty;
                      final hasUnseenStory =
                          hasStory &&
                          ActivityRepository.groupHasUnseenStory(
                            _controller.stories,
                            viewedIds,
                          );
                      return Container(
                        decoration: const BoxDecoration(shape: BoxShape.circle),
                        child: ActivityStoryRing(
                          radius: isDesktop ? 60 : 45,
                          hasStory: hasStory,
                          hasUnseenStory: hasUnseenStory,
                          avatarUrl: avatarUrl,
                          backgroundColor: Theme.of(
                            context,
                          ).colorScheme.surfaceContainerHighest,
                          ringWidth: 4.0,
                        ),
                      );
                    },
                  ),
                ),
                const SizedBox(width: 16),
                if (isDesktop)
                  // En desktop: Column expandida con nombre, @+jugando y barra de nivel
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        Row(
                          mainAxisAlignment: MainAxisAlignment.spaceBetween,
                          crossAxisAlignment: CrossAxisAlignment.center,
                          children: [
                            Flexible(
                              child: Text(
                                displayName,
                                style: const TextStyle(
                                  fontSize: 32,
                                  fontWeight: FontWeight.bold,
                                  color: Colors.white,
                                ),
                              ),
                            ),
                            if (_userProfile != null)
                              _buildFriendsCountLink(
                                isDesktop: true,
                                onImage: true,
                              ),
                          ],
                        ),
                        const SizedBox(height: 4),
                        Row(
                          mainAxisSize: MainAxisSize.min,
                          crossAxisAlignment: CrossAxisAlignment.center,
                          children: [
                            Text(
                              '@$username',
                              style: const TextStyle(
                                fontSize: 18,
                                color: Colors.white,
                              ),
                            ),
                            if (_userProfile != null &&
                                (_userProfile!['id']?.toString() ?? '')
                                    .isNotEmpty) ...[
                              const SizedBox(width: 10),
                              CurrentlyPlayingBadge(
                                userId: _userProfile!['id'].toString(),
                                initialProfile: _userProfile!,
                                inline: true,
                              ),
                            ],
                          ],
                        ),
                        // Barra de nivel: ancho acotado (no full-width)
                        const SizedBox(height: 10),
                        ConstrainedBox(
                          constraints: const BoxConstraints(maxWidth: 350),
                          child: LevelProgressBar(
                            xp: (_userProfile?['xp'] as num?)?.toInt() ?? 0,
                            compact: false,
                            onTap: _isOwnProfile
                                ? () {
                                    final userId =
                                        _userProfile?['id'] ??
                                        _controller.currentUserId;
                                    if (userId == null) return;
                                    context
                                        .pushAchievements(
                                          userId,
                                          (_userProfile?['xp'] as num?)
                                                  ?.toInt() ??
                                              0,
                                        )
                                        .then((_) {
                                          if (mounted) {
                                            _controller.fetchProfileData();
                                          }
                                        });
                                  }
                                : null,
                          ),
                        ),
                      ],
                    ),
                  )
                else
                  // En móvil: Padding que sube los textos sobre el banner
                  Padding(
                    padding: const EdgeInsets.only(bottom: 40),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Row(
                          mainAxisAlignment: MainAxisAlignment.spaceBetween,
                          crossAxisAlignment: CrossAxisAlignment.center,
                          children: [
                            Flexible(
                              child: Text(
                                displayName,
                                style: const TextStyle(
                                  fontSize: 24,
                                  fontWeight: FontWeight.bold,
                                  color: Colors.white,
                                ),
                              ),
                            ),
                            if (_userProfile != null)
                              _buildFriendsCountLink(
                                isDesktop: false,
                                onImage: true,
                              ),
                          ],
                        ),
                        const SizedBox(height: 4),
                        Row(
                          mainAxisSize: MainAxisSize.min,
                          crossAxisAlignment: CrossAxisAlignment.center,
                          children: [
                            Text(
                              '@$username',
                              style: const TextStyle(
                                fontSize: 14,
                                color: Colors.white,
                              ),
                            ),
                            if (_userProfile != null &&
                                (_userProfile!['id']?.toString() ?? '')
                                    .isNotEmpty) ...[
                              const SizedBox(width: 10),
                              CurrentlyPlayingBadge(
                                userId: _userProfile!['id'].toString(),
                                initialProfile: _userProfile!,
                                inline: true,
                              ),
                            ],
                          ],
                        ),
                      ],
                    ),
                  ),
              ],
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildNavBar({required bool isDesktop}) {
    return Container(
      margin: EdgeInsets.only(
        left: isDesktop ? 380 : 16,
        right: isDesktop ? 40 : 16,
      ),
      decoration: isDesktop
          ? BoxDecoration(color: Theme.of(context).scaffoldBackgroundColor)
          : BoxDecoration(
              color: Theme.of(context).scaffoldBackgroundColor,
              border: Border(
                bottom: BorderSide(
                  color: Theme.of(
                    context,
                  ).colorScheme.onSurface.withValues(alpha: 0.1),
                  width: 1,
                ),
              ),
            ),
      child: SingleChildScrollView(
        scrollDirection: Axis.horizontal,
        child: Row(
          children: [
            _buildNavTab('Perfil', 0, compact: !isDesktop),
            _buildNavTab('Juegos', 1, compact: !isDesktop),
            if (_showCollectionsTab)
              _buildNavTab('Colecciones', 2, compact: !isDesktop),
            _buildNavTab('Diario', 3, compact: !isDesktop),
            _buildNavTab('Reseñas', 4, compact: !isDesktop),
            _buildNavTab('Logros', 5, compact: !isDesktop),
          ],
        ),
      ),
    );
  }

  Widget _buildNavTab(String title, int index, {bool compact = false}) {
    final isSelected = _selectedTab == index;
    return MouseRegion(
      cursor: SystemMouseCursors.click,
      child: GestureDetector(
        onTap: () {
          setState(() {
            _selectedTab = index;
            _visitedTabs.add(index);
          });
          _scrollToTabs();
        },
        child: Container(
          padding: EdgeInsets.symmetric(
            vertical: compact ? 12 : 16,
            horizontal: compact ? 16 : 20,
          ),
          decoration: BoxDecoration(
            border: Border(
              bottom: BorderSide(
                color: isSelected
                    ? Theme.of(context).colorScheme.primary
                    : Colors.transparent,
                width: 3,
              ),
            ),
          ),
          child: Text(
            title,
            style: TextStyle(
              fontSize: compact ? 15 : 16,
              height: 1.0,
              fontWeight: isSelected ? FontWeight.bold : FontWeight.w500,
              color: isSelected
                  ? Theme.of(context).colorScheme.onSurface
                  : Theme.of(context).colorScheme.onSurfaceVariant,
            ),
          ),
        ),
      ),
    );
  }

  // (Layout methods removed for CustomScrollView approach)

  Widget _buildCurrentTabContent({bool isMobile = false}) {
    final userId =
        _userProfile?['id'] ??
        widget.userId ??
        _controller.currentUserId;
    if (userId == null) {
      return const SliverToBoxAdapter(child: SizedBox.shrink());
    }

    final effectiveSelectedTab =
        (!_showCollectionsTab && _selectedTab == 2) ? 0 : _selectedTab;
    final visitedList = _visitedTabs
        .where((idx) => _showCollectionsTab || idx != 2)
        .toList()
      ..sort();
    return SliverMainAxisGroup(
      slivers: [
        for (final tabIdx in visitedList)
          SliverOffstage(
            key: ValueKey('profile_tab_${tabIdx}_$userId'),
            offstage: effectiveSelectedTab != tabIdx,
            sliver: _buildTabSliver(tabIdx, userId, isMobile: isMobile),
          ),
      ],
    );
  }

  Widget _buildTabSliver(
    int tabIndex,
    String userId, {
    required bool isMobile,
  }) {
    switch (tabIndex) {
      case 0:
        return SliverToBoxAdapter(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              const SizedBox(height: 24),
              if (isMobile) ...[
                Padding(
                  padding: const EdgeInsets.symmetric(horizontal: 16),
                  child: ProfileSidebarInfo(
                    userProfile: _typedUserProfile,
                    ratings: _ratings,
                    resolvedUserId:
                        _userProfile?['id'] as String? ??
                        widget.userId ??
                        _controller.currentUserId,
                    isMobile: true,
                  ),
                ),
                const SizedBox(height: 24),
              ],
              ProfileHallOfFame(
                hallOfFame: _typedHallOfFame,
                onReturn: _controller.fetchProfileData,
              ),
              const SizedBox(height: 32),
              ProfileGiantStats(
                beatenCount: _controller.beatenCount,
                platinumCount: _controller.platinumCount,
                playingCount: _controller.playingCount,
                toPlayCount: _controller.toPlayCount,
                wishlistCount: _controller.wishlistCount,
                isMobile: isMobile,
                onStatTapped: (status) {
                  setState(() {
                    _juegosStatusFilter = status;
                    _selectedTab = 1;
                    _visitedTabs.add(1);
                  });
                  _scrollToTabs();
                },
              ),
              const SizedBox(height: 32),
              ProfileGamesOverview(
                wishlistGames: _wishlistGames,
                toPlayGames: _toPlayGames,
                playingGames: _playingGames,
                beatenGames: _beatenGames,
                platinumGames: _platinumGames,
                wishlistCount: _controller.wishlistCount,
                toPlayCount: _controller.toPlayCount,
                playingCount: _controller.playingCount,
                beatenCount: _controller.beatenCount,
                platinumCount: _controller.platinumCount,
                onSeeAll: (status) {
                  setState(() {
                    _juegosStatusFilter = status;
                    _selectedTab = 1;
                    _visitedTabs.add(1);
                  });
                  _scrollToTabs();
                },
                onReturn: _controller.fetchProfileData,
              ),
              if (isMobile) ...[
                const SizedBox(height: 32),
                Padding(
                  padding: const EdgeInsets.symmetric(horizontal: 16),
                  child: ProfileRatingsHistogram(ratings: _ratings),
                ),
                const SizedBox(height: 32),
                Padding(
                  padding: const EdgeInsets.symmetric(horizontal: 16),
                  child: GenreRadarSection(userId: userId),
                ),
              ],
              SizedBox(height: getBottomSpacer(context)),
            ],
          ),
        );
      case 1:
        return ProfileGamesGridTab(
          userId: userId,
          status: _juegosStatusFilter,
          onReturn: _controller.fetchProfileData,
          scrollController: _scrollController,
          isActive: _selectedTab == 1,
        );
      case 2:
        return GroupsTab(userId: userId);
      case 3:
        return ProfileJournalTab(
          userId: userId,
          userData: _userProfile,
          scrollController: _scrollController,
          isActive: _selectedTab == 3,
        );
      case 4:
        return ProfileReviewsTab(
          userId: userId,
          userData: _userProfile,
          scrollController: _scrollController,
          isActive: _selectedTab == 4,
        );
      case 5:
        return SliverPadding(
          padding: EdgeInsets.only(
            left: isMobile ? 16 : 0,
            right: isMobile ? 16 : 0,
            top: 24,
          ),
          sliver: ProfileAchievementsTab(
            userId: userId,
            isOwnProfile: _isOwnProfile,
          ),
        );
      default:
        return const SliverToBoxAdapter(child: SizedBox.shrink());
    }
  }

  Widget _buildFriendsCountLink({
    required bool isDesktop,
    bool compact = false,
    bool onImage = true,
  }) {
    final count = _controller.friendsCount;
    final fontSize = compact ? 13.0 : (isDesktop ? 18.0 : 16.0);

    final color = onImage
        ? Colors.white
        : Theme.of(context).colorScheme.onSurfaceVariant;

    final shadows = onImage
        ? const [
            Shadow(
              offset: Offset(0, 1),
              color: Colors.black87,
              blurRadius: 4,
            ),
          ]
        : <Shadow>[];

    return MouseRegion(
      cursor: SystemMouseCursors.click,
      child: GestureDetector(
        behavior: HitTestBehavior.opaque,
        onTap: () {
          if (_isOwnProfile) {
            context.pushFriends().then((_) {
              if (mounted) _controller.fetchProfileData();
            });
          } else {
            final profileId = _controller.userProfile?['id'] as String?;
            final username =
                _controller.userProfile?['username'] as String? ?? '';
            if (profileId != null) {
              Navigator.push(
                context,
                MaterialPageRoute(
                  builder: (_) =>
                      UserFriendsScreen(userId: profileId, username: username),
                ),
              );
            }
          }
        },
        child: Padding(
          padding: const EdgeInsets.symmetric(horizontal: 4.0, vertical: 2.0),
          child: Row(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.center,
            children: [
              CorpusTablerIcon(CorpusIconKind.groupRounded,
                size: fontSize + 2,
                color: color,
              ),
              const SizedBox(width: 4),
              Text(
                '$count ${count == 1 ? 'amigo' : 'amigos'}',
                style: TextStyle(
                  fontSize: fontSize,
                  fontWeight: FontWeight.bold,
                  color: color,
                  shadows: shadows,
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }


}

// Boton eliminado para un conteo centralizado

class _FriendsBadgeButton extends StatefulWidget {
  final Future<void> Function() onPressed;
  const _FriendsBadgeButton({required this.onPressed});

  @override
  State<_FriendsBadgeButton> createState() => _FriendsBadgeButtonState();
}

class _FriendsBadgeButtonState extends State<_FriendsBadgeButton> {
  int _pendingCount = 0;

  @override
  void initState() {
    super.initState();
    _loadPendingCount();
  }

  Future<void> _loadPendingCount() async {
    try {
      final socialRepo = SocialRepository();
      if (socialRepo.currentUserId == null) return;
      final count = await socialRepo.fetchPendingReceivedCount();
      if (mounted) {
        setState(() => _pendingCount = count);
      }
    } catch (e) {
      debugPrint('[ProfileScreen] Error fetching pending friend requests: $e');
    }
  }

  @override
  Widget build(BuildContext context) {
    return Badge(
      isLabelVisible: _pendingCount > 0,
      label: Text(_pendingCount.toString()),
      child: IconButton(
        icon: const CorpusTablerIcon(CorpusIconKind.people,
          color: Colors.white,
        ),
        tooltip: 'Amigos',
        onPressed: () async {
          await widget.onPressed();
          if (mounted) {
            _loadPendingCount();
          }
        },
      ),
    );
  }
}
