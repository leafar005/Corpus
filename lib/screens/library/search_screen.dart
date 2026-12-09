import 'dart:async';
import 'package:flutter/material.dart';
import 'package:corpus/models/models.dart';
import 'package:corpus/globals.dart';
import 'package:corpus/repositories/home_repository.dart';
import 'package:corpus/routes/app_navigation_controller.dart';
import 'package:corpus/state/session_state.dart';
import '../../utils/debouncer.dart';
import '../../services/igdb_service.dart';
import '../../widgets/game_card.dart';
import '../../widgets/corpus_section_title.dart';
import '../../widgets/explore_bundle_row.dart';
import '../../widgets/horizontal_game_row.dart';
import 'filter_screen.dart';

import '../../widgets/paginated_scroll_mixin.dart';
import '../../theme/corpus_theme_extension.dart';
import '../../widgets/corpus_tabler_icon.dart';
import '../../routes/explore_navigation.dart';

export '../../routes/explore_navigation.dart';

class SearchScreen extends StatefulWidget {
  final String? initialQuery;
  final bool isSelectionMode;
  final HomeRepository? homeRepository;
  const SearchScreen({
    super.key,
    this.initialQuery,
    this.isSelectionMode = false,
    this.homeRepository,
  });

  @override
  State<SearchScreen> createState() => _SearchScreenState();
}

class _SearchScreenState extends State<SearchScreen> with PaginatedScrollMixin {
  late final HomeRepository _homeRepo = widget.homeRepository ?? HomeRepository();
  late final SessionState _session = SessionScope.of(context);
  final TextEditingController _searchController = TextEditingController();
  final _debouncer = Debouncer();

  bool _isInitialSearchLoading = false;
  List<Game> _results = [];
  int _searchOffset = 0;
  int _popularVersion = 0;
  int _searchVersion = 0;
  bool _hasMoreSearch = true;
  bool _isLoadingMoreSearch = false;
  bool _isLoadingMorePopular = false;
  String? _searchError;
  bool _hasLoadedExplore = false;

  final List<Game> _popularGames = [];
  String _popularGamesError = '';
  bool _isInitialPopularLoading = false;
  bool _hasMorePopularGamesCache = true;
  int _popularOffset = 0;

  GameFilters _filters = const GameFilters();

  // Caché de los juegos del usuario (game_id -> nota)
  Map<int, double> _userGamesCache = {};
  Map<int, GameStatus> _userStatusCache = {};

  final List<Map<String, dynamic>> _bundles = [];
  bool _isBundlesLoading = false;
  String? _bundlesError;

  static List<Game> _parseGames(List<dynamic> raw) {
    return raw
        .whereType<Map>()
        .map((g) => Game.fromMap(Map<String, dynamic>.from(g)))
        .toList();
  }

  @override
  void initState() {
    super.initState();
    initPagination();
    _fetchUserGamesCache();
    _session.libraryUpdate.addListener(_onLibraryUpdated);

    final externalQuery = ExploreNavigation.targetQuery.value;
    if (externalQuery != null && externalQuery.isNotEmpty) {
      _searchController.text = externalQuery;
      ExploreNavigation.targetQuery.value = null;
      _performSearch(isInitial: true);
    } else if (widget.initialQuery != null && widget.initialQuery!.isNotEmpty) {
      _searchController.text = widget.initialQuery!;
      _performSearch(isInitial: true);
    } else {
      _ensureExploreLoaded();
    }
    ExploreNavigation.targetQuery.addListener(_onExternalSearch);
    // Solo la instancia raíz del tab Explorar escucha la señal de scroll-al-inicio.
    if (widget.initialQuery == null && !widget.isSelectionMode) {
      _session.scrollToTopFor(CorpusTab.explore).addListener(_onScrollToTop);
    }
  }

  void _onLibraryUpdated() {
    if (mounted) _fetchUserGamesCache();
  }

  void _ensureExploreLoaded() {
    if (_hasLoadedExplore) return;
    _hasLoadedExplore = true;
    _fetchPopularGames(isInitial: true);
    _fetchBundles();
  }

  void _onExternalSearch() {
    if (!mounted) return;
    final query = ExploreNavigation.targetQuery.value;
    if (query == null || query.isEmpty) return;
    _debouncer.cancel();
    _searchController.text = query;
    ExploreNavigation.targetQuery.value = null;
    _performSearch(isInitial: true);
  }

  @override
  Future<void> loadMore() async {
    if (_searchController.text.trim().isEmpty && !_filters.hasFilters) {
      await _fetchPopularGames(isInitial: false);
    } else {
      await _performSearch(isInitial: false);
    }
  }

  @override
  void dispose() {
    _session.libraryUpdate.removeListener(_onLibraryUpdated);
    ExploreNavigation.targetQuery.removeListener(_onExternalSearch);
    if (widget.initialQuery == null && !widget.isSelectionMode) {
      _session.scrollToTopFor(CorpusTab.explore).removeListener(_onScrollToTop);
    }
    disposePagination();
    _searchController.dispose();
    _debouncer.dispose();
    super.dispose();
  }

  void _onScrollToTop() {
    if (!mounted) return;
    if (scrollController.hasClients) {
      scrollController.animateTo(
        0,
        duration: const Duration(milliseconds: 300),
        curve: Curves.easeOut,
      );
    }
  }

  Future<void> _fetchPopularGames({required bool isInitial}) async {
    if (!isInitial && (_isLoadingMorePopular || !_hasMorePopularGamesCache)) {
      return;
    }

    final version = ++_popularVersion;
    if (isInitial) {
      _popularOffset = 0;
      _popularGames.clear();
      _hasMorePopularGamesCache = true;
      _isLoadingMorePopular = false;
      _popularGamesError = '';
      if (_searchController.text.trim().isEmpty && !_filters.hasFilters) {
        hasMore = true;
        isLoadingMore = false;
      }
      setState(() {
        _isInitialPopularLoading = true;
      });
    } else {
      _isLoadingMorePopular = true;
      setState(() {
        isLoadingMore = true;
      });
    }

    try {
      final games = await IGDBService.getPopularGames(offset: _popularOffset);
      if (!mounted || version != _popularVersion) return;
      final parsed = _parseGames(games);
      final hasMorePages = parsed.length == 35;
      setState(() {
        _popularGames.addAll(parsed);
        _popularOffset += parsed.length;
        _hasMorePopularGamesCache = hasMorePages;
        _popularGamesError = '';
        _isLoadingMorePopular = false;
        if (_searchController.text.trim().isEmpty && !_filters.hasFilters) {
          hasMore = _hasMorePopularGamesCache;
          isLoadingMore = false;
        }
      });
      if (_hasMorePopularGamesCache &&
          _searchController.text.trim().isEmpty &&
          !_filters.hasFilters) {
        triggerScrollCheck();
      }
    } catch (e) {
      if (!mounted || version != _popularVersion) return;
      setState(() {
        _popularGamesError = e.toString();
        _isLoadingMorePopular = false;
        if (_searchController.text.trim().isEmpty && !_filters.hasFilters) {
          hasMore = false;
          isLoadingMore = false;
        }
      });
    } finally {
      if (mounted && version == _popularVersion) {
        setState(() {
          if (isInitial) _isInitialPopularLoading = false;
          _isLoadingMorePopular = false;
          if (_searchController.text.trim().isEmpty && !_filters.hasFilters) {
            isLoadingMore = false;
          }
        });
      }
    }
  }

  Future<void> _fetchBundles() async {
    setState(() {
      _isBundlesLoading = true;
      _bundlesError = null;
    });

    try {
      final newBundles = await _homeRepo.fetchActiveBundles();
      final now = DateTime.now();
      newBundles.retainWhere((b) {
        final rawEnd = b['end_date']?.toString();
        if (rawEnd == null || rawEnd.isEmpty) return true;
        final endDate = DateTime.tryParse(rawEnd);
        return endDate == null || endDate.isAfter(now);
      });

      newBundles.sort((a, b) {
        final rawA = a['end_date']?.toString();
        final rawB = b['end_date']?.toString();
        final dateA =
            (rawA != null ? DateTime.tryParse(rawA) : null) ?? DateTime(2100);
        final dateB =
            (rawB != null ? DateTime.tryParse(rawB) : null) ?? DateTime(2100);
        return dateA.compareTo(dateB);
      });

      if (mounted) {
        setState(() {
          _bundles
            ..clear()
            ..addAll(newBundles);
          _isBundlesLoading = false;
        });
      }
    } catch (e) {
      if (mounted) {
        setState(() {
          _bundlesError = e.toString();
          _isBundlesLoading = false;
        });
      }
    }
  }

  Future<void> _fetchUserGamesCache() async {
    try {
      final map = await _homeRepo.fetchUserGameRatingsMap();
      final statusMap = await _homeRepo.fetchUserGameStatusMap();
      if (!mounted) return;
      setState(() {
        _userGamesCache = map;
        _userStatusCache = statusMap;
      });
    } catch (e) {
      debugPrint('[SearchScreen] Error loading user games cache: $e');
    }
  }

  void _onSearchChanged(String query) {
    _debouncer.run(() {
      if (!mounted) return;
      if (query.trim().isEmpty && !_filters.hasFilters) {
        _searchVersion++;
        _isLoadingMoreSearch = false;
        setState(() {
          _results = [];
          _searchError = null;
          _isInitialSearchLoading = false;
          isLoadingMore = _isLoadingMorePopular;
          hasMore = _hasMorePopularGamesCache;
        });
        _ensureExploreLoaded();
      } else {
        _performSearch(isInitial: true);
      }
    });
  }

  void _openFilters() async {
    final result = await Navigator.push<GameFilters>(
      context,
      MaterialPageRoute(
        builder: (context) => FilterScreen(initialFilters: _filters),
      ),
    );

    if (!mounted || result == null) return;
    setState(() {
      _filters = result;
      if (_searchController.text.trim().isEmpty && !_filters.hasFilters) {
        _searchVersion++;
        _results = [];
        _searchError = null;
        _isInitialSearchLoading = false;
        _isLoadingMoreSearch = false;
        isLoadingMore = _isLoadingMorePopular;
        hasMore = _hasMorePopularGamesCache;
      }
    });
    if (_searchController.text.trim().isEmpty && !_filters.hasFilters) {
      _ensureExploreLoaded();
    } else {
      _performSearch(isInitial: true);
    }
  }

  Future<void> _performSearch({required bool isInitial}) async {
    if (!isInitial && (_isLoadingMoreSearch || !_hasMoreSearch)) return;

    final int version = ++_searchVersion;
    if (isInitial) {
      _searchOffset = 0;
      _results.clear();
      _hasMoreSearch = true;
      _isLoadingMoreSearch = false;
      _searchError = null;
      hasMore = true;
      isLoadingMore = false;
    } else {
      _isLoadingMoreSearch = true;
    }

    setState(() {
      if (isInitial) {
        _isInitialSearchLoading = true;
      } else {
        isLoadingMore = true;
      }
    });

    try {
      final query = _searchController.text.trim();
      final games = await IGDBService.searchGames(
        query,
        offset: _searchOffset,
        sortBy: _filters.sortBy,
        sortAscending: _filters.sortAscending,
        genres: _filters.genres.isNotEmpty ? _filters.genres : null,
        themes: _filters.themes.isNotEmpty ? _filters.themes : null,
        gameModes: _filters.gameModes.isNotEmpty ? _filters.gameModes : null,
        playerPerspectives: _filters.playerPerspectives.isNotEmpty
            ? _filters.playerPerspectives
            : null,
        platforms: _filters.platforms.isNotEmpty ? _filters.platforms : null,
        categories: _filters.categories.isNotEmpty ? _filters.categories : null,
      );

      debugPrint('[DEBUG] searchGames devolvió ${games.length} resultados');

      if (!mounted || version != _searchVersion) return;
      final parsed = _parseGames(games);
      final hasMorePages = parsed.length == 35;
      setState(() {
        _results.addAll(parsed);
        _searchOffset += parsed.length;
        _hasMoreSearch = hasMorePages;
        _searchError = null;
        hasMore = _hasMoreSearch;
      });
    } catch (e, st) {
      debugPrint('[SearchScreen] Error en searchGames: $e\n$st');
      if (!mounted || version != _searchVersion) return;
      setState(() {
        _searchError = e.toString();
        _hasMoreSearch = false;
        hasMore = false;
      });
    } finally {
      if (mounted && version == _searchVersion) {
        _isLoadingMoreSearch = false;
        setState(() {
          if (isInitial) _isInitialSearchLoading = false;
          isLoadingMore = false;
        });
        if (hasMore) {
          WidgetsBinding.instance.addPostFrameCallback((_) {
            if (!mounted || version != _searchVersion || !hasMore || isLoadingMore) {
              return;
            }
            if (scrollController.hasClients &&
                scrollController.positions.length == 1 &&
                scrollController.position.maxScrollExtent <= 0) {
              loadMore();
            }
          });
        }
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: const CorpusScreenTitle('Explorar'),
      ),
      body: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 12, 16, 4),
            child: _buildSearchField(),
          ),
          Expanded(child: _buildBody()),
        ],
      ),
    );
  }

  Widget _buildSearchField() {
    final ext = CorpusThemeExtension.of(context);
    final searchBorder = OutlineInputBorder(
      borderRadius: ext.radiusMedium,
      borderSide: BorderSide.none,
    );

    return SizedBox(
      height: 44,
      child: TextField(
        controller: _searchController,
        autofocus: false,
        textAlignVertical: TextAlignVertical.center,
        decoration: InputDecoration(
          hintText: 'Buscar juegos...',
          prefixIcon: const CorpusTablerIcon.search(size: 20),
          filled: true,
          fillColor: Theme.of(context).colorScheme.surfaceContainerHighest,
          contentPadding: const EdgeInsets.symmetric(
            horizontal: 14,
            vertical: 0,
          ),
          border: searchBorder,
          enabledBorder: searchBorder,
          focusedBorder: searchBorder,
          hintStyle: TextStyle(
            color: Theme.of(
              context,
            ).colorScheme.onSurfaceVariant.withValues(alpha: 0.5),
          ),
          suffixIcon: ValueListenableBuilder<TextEditingValue>(
            valueListenable: _searchController,
            builder: (context, value, _) {
              if (value.text.isEmpty) return const SizedBox.shrink();
              return IconButton(
                icon: const CorpusTablerIcon.clear(size: 20),
                onPressed: () {
                  _debouncer.cancel();
                  _searchController.clear();
                  _onSearchChanged('');
                },
              );
            },
          ),
        ),
        style: const TextStyle(fontSize: 16),
        onChanged: _onSearchChanged,
      ),
    );
  }

  Widget _buildFiltersHeader() {
    return Padding(
      padding: const EdgeInsets.symmetric(horizontal: 8.0, vertical: 4.0),
      child: Align(
        alignment: Alignment.centerLeft,
        child: TextButton.icon(
          icon: const CorpusTablerIcon.tune(size: 20),
          label: Text(
            'Filtros${_filters.hasFilters ? ' (${_filters.filterCount})' : ''}',
          ),
          style: TextButton.styleFrom(
            foregroundColor: _filters.hasFilters
                ? Theme.of(context).colorScheme.primary
                : Theme.of(context).colorScheme.onSurfaceVariant,
          ),
          onPressed: _openFilters,
        ),
      ),
    );
  }

  Widget _buildBody() {
    if (_searchController.text.trim().isEmpty && !_filters.hasFilters) {
      if (!_hasLoadedExplore) {
        WidgetsBinding.instance.addPostFrameCallback((_) {
          if (mounted) _ensureExploreLoaded();
        });
      }
      if (_popularGamesError.isNotEmpty) {
        return Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            _buildFiltersHeader(),
            Expanded(
              child: Center(
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Text(
                      'Error cargando tendencias: no se pudieron cargar en este momento.',
                      textAlign: TextAlign.center,
                      style: TextStyle(
                        color: Theme.of(context).colorScheme.error,
                      ),
                    ),
                    const SizedBox(height: 12),
                    FilledButton.tonal(
                      onPressed: () => _fetchPopularGames(isInitial: true),
                      child: const Text('Reintentar'),
                    ),
                  ],
                ),
              ),
            ),
          ],
        );
      }
      if (_popularGames.isEmpty && _isInitialPopularLoading) {
        return Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            _buildFiltersHeader(),
            const Expanded(child: Center(child: CircularProgressIndicator())),
          ],
        );
      }
      return _buildExploreBody();
    }

    if (_results.isEmpty && _isInitialSearchLoading) {
      return Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          _buildFiltersHeader(),
          const Expanded(child: Center(child: CircularProgressIndicator())),
        ],
      );
    }

    if (_results.isEmpty && _searchError != null && !_isInitialSearchLoading) {
      return Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          _buildFiltersHeader(),
          Expanded(
            child: Center(
              child: Padding(
                padding: const EdgeInsets.all(24),
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Text(
                      'Error al buscar juegos. Inténtalo de nuevo.',
                      textAlign: TextAlign.center,
                      style: TextStyle(
                        color: Theme.of(context).colorScheme.error,
                      ),
                    ),
                    const SizedBox(height: 12),
                    FilledButton.tonal(
                      onPressed: () => _performSearch(isInitial: true),
                      child: const Text('Reintentar'),
                    ),
                  ],
                ),
              ),
            ),
          ),
        ],
      );
    }

    if (_results.isEmpty && !_isInitialSearchLoading) {
      return Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          _buildFiltersHeader(),
          Expanded(
            child: Center(
              child: Text(
                'No se encontraron resultados...',
                style: TextStyle(
                  color: Theme.of(context).colorScheme.onSurfaceVariant,
                ),
              ),
            ),
          ),
        ],
      );
    }

    return _buildGrid(_results);
  }

  Future<void> _refreshExplore() async {
    await Future.wait([
      _fetchPopularGames(isInitial: true),
      _fetchBundles(),
      _fetchUserGamesCache(),
    ]);
  }

  Widget _buildExploreBody() {
    return RefreshIndicator(
      onRefresh: _refreshExplore,
      child: CustomScrollView(
        controller: scrollController,
        physics: const AlwaysScrollableScrollPhysics(),
        slivers: [
          SliverToBoxAdapter(child: _buildFiltersHeader()),
          const SliverPadding(
            padding: EdgeInsets.fromLTRB(16, 8, 16, 0),
            sliver: SliverToBoxAdapter(
              child: CorpusSectionTitle('Tendencias'),
            ),
          ),
          SliverToBoxAdapter(
            child: HorizontalGameRow(
              games: _popularGames,
              userGamesCache: _userGamesCache,
              onReturn: _fetchUserGamesCache,
              onEndReached: hasMore && !isLoadingMore
                  ? () => _fetchPopularGames(isInitial: false)
                  : null,
            ),
          ),
          if (isLoadingMore && _popularGames.isNotEmpty)
            const SliverToBoxAdapter(
              child: Padding(
                padding: EdgeInsets.symmetric(vertical: 8),
                child: Center(
                  child: SizedBox(
                    width: 20,
                    height: 20,
                    child: CircularProgressIndicator(strokeWidth: 2),
                  ),
                ),
              ),
            ),
          const SliverPadding(
            padding: EdgeInsets.fromLTRB(16, 16, 16, 20),
            sliver: SliverToBoxAdapter(
              child: CorpusSectionTitle('Bundles'),
            ),
          ),
          if (_isBundlesLoading)
            const SliverToBoxAdapter(
              child: Padding(
                padding: EdgeInsets.all(24),
                child: Center(
                  child: SizedBox(
                    width: 24,
                    height: 24,
                    child: CircularProgressIndicator(strokeWidth: 2),
                  ),
                ),
              ),
            )
          else if (_bundlesError != null)
            SliverToBoxAdapter(
              child: Padding(
                padding: const EdgeInsets.all(16),
                child: Text(
                  'No se pudieron cargar los bundles.',
                  style: TextStyle(
                    color: Theme.of(context).colorScheme.onSurfaceVariant,
                  ),
                ),
              ),
            )
          else if (_bundles.isEmpty)
            SliverToBoxAdapter(
              child: Padding(
                padding: const EdgeInsets.all(16),
                child: Text(
                  'No hay bundles activos en este momento.',
                  style: TextStyle(
                    color: Theme.of(context).colorScheme.onSurfaceVariant,
                  ),
                ),
              ),
            )
          else
            SliverList(
              delegate: SliverChildBuilderDelegate(
                (context, index) =>
                    ExploreBundleRow(bundle: _bundles[index]),
                childCount: _bundles.length,
              ),
            ),
          SliverPadding(
            padding: EdgeInsets.only(bottom: getBottomSpacer(context)),
          ),
        ],
      ),
    );
  }

  Widget _buildGrid(List<Game> gamesList) {
    return CustomScrollView(
      controller: scrollController,
      physics: const AlwaysScrollableScrollPhysics(),
      slivers: [
        SliverToBoxAdapter(child: _buildFiltersHeader()),
        ValueListenableBuilder<int>(
          valueListenable: SessionScope.of(context).mobileGridColumns,
          builder: (context, columns, child) {
            return SliverPadding(
              padding: EdgeInsets.only(
                left: 8.0,
                right: 8.0,
                top: 8.0,
                bottom: getBottomSpacer(context),
              ),
              sliver: SliverGrid.builder(
                gridDelegate: getCorpusGridDelegate(
                  context,
                  columns,
                  desktopMaxExtent: 150.0,
                  spacing: 8.0,
                ),
                itemCount: gamesList.length + (hasMore ? 1 : 0),
                itemBuilder: (context, index) {
                  if (index >= gamesList.length) {
                    return const Center(
                      child: Padding(
                        padding: EdgeInsets.all(16.0),
                        child: CircularProgressIndicator(strokeWidth: 2),
                      ),
                    );
                  }

                  final game = gamesList[index];
                  final bool isInLibrary = _userGamesCache.containsKey(
                    game.igdbId,
                  );
                  final double userRating = isInLibrary
                      ? _userGamesCache[game.igdbId]!
                      : 0.0;

                  return GameCard(
                    game: game,
                    isInLibrary: isInLibrary,
                    userRating: userRating,
                    status: _userStatusCache[game.igdbId],
                    onReturn: _fetchUserGamesCache,
                    onTap: widget.isSelectionMode
                        ? (cleanData) {
                            Navigator.pop(context, cleanData);
                            AppNavigationController.instance
                                .syncBrowserHistoryAfterProgrammaticPop();
                          }
                        : null,
                  );
                },
              ),
            );
          },
        ),
      ],
    );
  }
}
