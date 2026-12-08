import 'package:flutter/material.dart';
import 'package:corpus/globals.dart';
import 'package:corpus/repositories/auth_repository.dart';
import 'package:corpus/state/session_state.dart';
import 'package:corpus/widgets/corpus_icon_kind.dart';
import 'package:corpus/widgets/corpus_tabler_icon.dart';
import 'package:corpus/widgets/guest_login_prompt.dart';

import 'games_tab.dart';
import 'collection_tab.dart';
import 'groups_tab.dart';

class MyGamesScreen extends StatefulWidget {
  const MyGamesScreen({super.key, this.authRepository});

  final AuthRepository? authRepository;

  @override
  State<MyGamesScreen> createState() => _MyGamesScreenState();
}

class _MyGamesScreenState extends State<MyGamesScreen> {
  late final AuthRepository _authRepo =
      widget.authRepository ?? AuthRepository();
  late final SessionState _session = SessionScope.of(context);
  int _selectedTab = 0;
  final Set<int> _visitedTabs = {0};
  String? _lastUserId;
  final ScrollController _scrollController = ScrollController();

  final GlobalKey<GamesTabState> _gamesTabKey = GlobalKey<GamesTabState>();
  final GlobalKey<CollectionTabState> _collectionTabKey =
      GlobalKey<CollectionTabState>();
  final GlobalKey<GroupsTabState> _groupsTabKey = GlobalKey<GroupsTabState>();

  bool get _isGuest => _authRepo.isGuest;

  @override
  void initState() {
    super.initState();
    _lastUserId = _authRepo.currentUserId;
    _session.libraryUpdate.addListener(_onLibraryUpdated);
    _session.scrollToTopFor(CorpusTab.myGames).addListener(_onScrollToTop);
  }

  @override
  void dispose() {
    _session.libraryUpdate.removeListener(_onLibraryUpdated);
    _session.scrollToTopFor(CorpusTab.myGames).removeListener(_onScrollToTop);
    _scrollController.dispose();
    super.dispose();
  }

  void _onLibraryUpdated() {
    if (!mounted || _isGuest) return;
    _gamesTabKey.currentState?.reload();
    _collectionTabKey.currentState?.reload();
  }

  void _onScrollToTop() {
    if (!mounted) return;
    if (_selectedTab != 0) {
      setState(() => _selectedTab = 0);
    }
    if (_scrollController.hasClients) {
      _scrollController.animateTo(
        0,
        duration: const Duration(milliseconds: 300),
        curve: Curves.easeOut,
      );
    }
  }

  Future<void> _onRefresh() async {
    switch (_selectedTab) {
      case 0:
        await (_gamesTabKey.currentState?.reload() ?? Future.value());
        break;
      case 1:
        await (_collectionTabKey.currentState?.reload() ?? Future.value());
        break;
      case 2:
        await (_groupsTabKey.currentState?.reload() ?? Future.value());
        break;
    }
  }

  @override
  Widget build(BuildContext context) {
    if (_isGuest) {
      return Scaffold(
        backgroundColor: Theme.of(context).scaffoldBackgroundColor,
        body: const Center(
          child: GuestLoginPrompt(
            icon: CorpusIconKind.gamepad,
            message: 'Inicia sesión para ver y gestionar tus juegos.',
          ),
        ),
      );
    }

    final isDesktop = MediaQuery.sizeOf(context).width > kDesktopBreakpoint;
    final userId = _authRepo.currentUserId!;
    if (_lastUserId != userId) {
      _lastUserId = userId;
      _selectedTab = 0;
      _visitedTabs
        ..clear()
        ..add(0);
    }

    return Scaffold(
      backgroundColor: Theme.of(context).scaffoldBackgroundColor,
      body: SafeArea(
        top: !isDesktop,
        bottom: false,
        child: RefreshIndicator(
          onRefresh: _onRefresh,
          child: CustomScrollView(
            controller: _scrollController,
            physics: const AlwaysScrollableScrollPhysics(),
            slivers: [
              SliverToBoxAdapter(
                child: Padding(
                  padding: EdgeInsets.fromLTRB(
                    isDesktop ? 40 : 16,
                    isDesktop ? 32 : 16,
                    isDesktop ? 40 : 16,
                    8,
                  ),
                  child: Text(
                    'Mis juegos',
                    style: Theme.of(context).textTheme.headlineMedium?.copyWith(
                      fontWeight: FontWeight.bold,
                    ),
                  ),
                ),
              ),
              SliverPersistentHeader(
                pinned: true,
                delegate: _MyGamesTabBarDelegate(
                  selectedTab: _selectedTab,
                  onTabSelected: (index) {
                    setState(() {
                      _selectedTab = index;
                      _visitedTabs.add(index);
                    });
                  },
                  backgroundColor: Theme.of(context).scaffoldBackgroundColor,
                ),
              ),
              _buildTabContent(userId),
            ],
          ),
        ),
      ),
    );
  }

  Widget _buildTabContent(String userId) {
    final visited = _visitedTabs.toList()..sort();
    return SliverMainAxisGroup(
      slivers: [
        for (final tabIdx in visited)
          SliverOffstage(
            key: ValueKey('my_games_tab_${tabIdx}_$userId'),
            offstage: _selectedTab != tabIdx,
            sliver: _buildSingleTab(tabIdx, userId),
          ),
      ],
    );
  }

  Widget _buildSingleTab(int tabIndex, String userId) {
    switch (tabIndex) {
      case 0:
        return GamesTab(
          key: _gamesTabKey,
          userId: userId,
          onReturn: () => setState(() {}),
          scrollController: _scrollController,
        );
      case 1:
        return CollectionTab(
          key: _collectionTabKey,
          userId: userId,
        );
      case 2:
        return GroupsTab(
          key: _groupsTabKey,
          userId: userId,
          allowCreate: true,
        );
      default:
        return const SliverToBoxAdapter(child: SizedBox.shrink());
    }
  }
}

class _MyGamesTabBarDelegate extends SliverPersistentHeaderDelegate {
  _MyGamesTabBarDelegate({
    required this.selectedTab,
    required this.onTabSelected,
    required this.backgroundColor,
  });

  final int selectedTab;
  final ValueChanged<int> onTabSelected;
  final Color backgroundColor;

  static const _tabs = [
    (label: 'Juegos', icon: CorpusIconKind.gamepad),
    (label: 'Estantería', icon: CorpusIconKind.shelves),
    (label: 'Colecciones', icon: CorpusIconKind.collectionsBookmarkOutlined),
  ];

  @override
  double get minExtent => 48;

  @override
  double get maxExtent => 48;

  @override
  Widget build(
    BuildContext context,
    double shrinkOffset,
    bool overlapsContent,
  ) {
    final isDesktop = MediaQuery.sizeOf(context).width > kDesktopBreakpoint;
    final colorScheme = Theme.of(context).colorScheme;

    return Container(
      decoration: BoxDecoration(
        color: backgroundColor,
        border: Border(
          bottom: BorderSide(
            color: colorScheme.onSurface.withValues(alpha: 0.1),
          ),
        ),
      ),
      child: SingleChildScrollView(
        scrollDirection: Axis.horizontal,
        padding: EdgeInsets.symmetric(horizontal: isDesktop ? 40 : 16),
        child: Row(
          children: List.generate(_tabs.length, (index) {
            final tab = _tabs[index];
            final isSelected = selectedTab == index;
            final color = isSelected
                ? colorScheme.onSurface
                : colorScheme.onSurfaceVariant;

            return InkWell(
              onTap: () => onTabSelected(index),
              child: Container(
                padding: const EdgeInsets.symmetric(
                  horizontal: 16,
                  vertical: 12,
                ),
                decoration: BoxDecoration(
                  border: Border(
                    bottom: BorderSide(
                      color: isSelected
                          ? colorScheme.primary
                          : Colors.transparent,
                      width: 3,
                    ),
                  ),
                ),
                child: Row(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    CorpusTablerIcon(
                      tab.icon,
                      size: 18,
                      color: isSelected ? colorScheme.primary : color,
                    ),
                    const SizedBox(width: 8),
                    Text(
                      tab.label,
                      style: TextStyle(
                        fontSize: 15,
                        fontWeight:
                            isSelected ? FontWeight.bold : FontWeight.w500,
                        color: color,
                      ),
                    ),
                  ],
                ),
              ),
            );
          }),
        ),
      ),
    );
  }

  @override
  bool shouldRebuild(covariant _MyGamesTabBarDelegate oldDelegate) {
    return oldDelegate.selectedTab != selectedTab ||
        oldDelegate.backgroundColor != backgroundColor;
  }
}
