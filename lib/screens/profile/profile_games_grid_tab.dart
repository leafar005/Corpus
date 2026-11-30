import '../../utils/debouncer.dart';
import 'package:flutter/material.dart';
import 'package:corpus/widgets/corpus_tabler_icon.dart';
import 'package:corpus/widgets/corpus_icon_kind.dart';
import 'package:corpus/widgets/game_card.dart';
import 'package:corpus/models/models.dart';
import 'package:corpus/utils/game_status_ui.dart';
import 'package:corpus/globals.dart';
import '../../repositories/profile_repository.dart';
import '../../state/session_state.dart';
import '../../widgets/paginated_scroll_mixin.dart';
import '../library/filter_screen.dart';
import '../../theme/corpus_theme_extension.dart';

/// Pestaña "Juegos" del perfil: feed de juegos del usuario
/// con scroll infinito y carga paginada.
///
/// Uso:
/// ```dart
/// ProfileGamesGridTab(userId: profileUserId, filters: _filters, status: 'beaten')
/// ```
class ProfileGamesGridTab extends StatefulWidget {
  final String userId;
  final String? status; // null para todos, o 'beaten', 'playing', 'wishlist'
  final bool hideStatusChips;
  final VoidCallback onReturn;
  final ScrollController scrollController;
  final ProfileRepository? profileRepository;

  const ProfileGamesGridTab({
    super.key,
    required this.userId,
    this.status,
    this.hideStatusChips = false,
    required this.onReturn,
    required this.scrollController,
    this.profileRepository,
  });

  @override
  State<ProfileGamesGridTab> createState() => _ProfileGamesGridTabState();
}

class _ProfileGamesGridTabState extends State<ProfileGamesGridTab>
    with PaginatedScrollMixin {
  static const int _pageSize = 30;

  late final ProfileRepository _profileRepo =
      widget.profileRepository ?? ProfileRepository();

  final List<Map<String, dynamic>> _games = [];
  int _page = 0;
  int _loadVersion = 0;
  bool _isInitialLoading = true;
  String? _error;
  String _searchQuery = '';
  String? _currentStatus;
  Map<int, String> _completionTypeMap = {};
  List<int>? _cachedPlatinoGameIds;
  final TextEditingController _searchController = TextEditingController();
  final _debouncer = Debouncer();
  GameFilters _filters = const GameFilters(
    sortBy: 'last_played_at',
    sortAscending: false,
  );

  @override
  void initState() {
    super.initState();
    _currentStatus = widget.status ?? 'beaten';
    initPagination(externalController: widget.scrollController);
    loadMore();
  }

  @override
  void didUpdateWidget(ProfileGamesGridTab oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (widget.userId != oldWidget.userId) {
      _cachedPlatinoGameIds = null;
    }
    if (widget.status != oldWidget.status || widget.userId != oldWidget.userId) {
      _currentStatus = widget.status ?? 'beaten';
      _refresh();
    }
  }

  @override
  void dispose() {
    _debouncer.dispose();
    _searchController.dispose();
    disposePagination();
    super.dispose();
  }

  Future<void> _refresh() async {
    setState(() {
      _loadVersion++;
      _games.clear();
      _page = 0;
      hasMore = true;
      isLoadingMore = false;
      _isInitialLoading = true;
      _error = null;
      _completionTypeMap = {};
      _cachedPlatinoGameIds = null;
    });
    await loadMore();
  }

  @override
  Future<void> loadMore() async {
    if (isLoadingMore || !hasMore) return;
    final version = _loadVersion;
    setState(() => isLoadingMore = true);
    try {
      final result = await _profileRepo.fetchProfileGamesPage(
        userId: widget.userId,
        status: _currentStatus,
        searchQuery: _searchQuery,
        genres: _filters.genres,
        themes: _filters.themes,
        gameModes: _filters.gameModes,
        playerPerspectives: _filters.playerPerspectives,
        platforms: _filters.platforms,
        categories: _filters.categories,
        sortBy: _filters.sortBy,
        sortAscending: _filters.sortAscending,
        page: _page,
        pageSize: _pageSize,
        cachedPlatinoIds: _cachedPlatinoGameIds,
        loadCompletionTypes: _page == 0,
      );

      if (mounted && version == _loadVersion) {
        setState(() {
          if (result.cachedPlatinoIds != null) {
            _cachedPlatinoGameIds = result.cachedPlatinoIds;
          }
          if (result.completionTypeMap != null) {
            _completionTypeMap = result.completionTypeMap!;
          }
          _games.addAll(result.items);
          _page++;
          hasMore = result.hasMore;
          isLoadingMore = false;
          _isInitialLoading = false;
        });
        if (hasMore) {
          triggerScrollCheck();
        }
      }
    } catch (e) {
      debugPrint('[CORPUS] Error cargando juegos: $e');
      if (mounted && version == _loadVersion) {
        setState(() {
          _error = 'No se pudieron cargar los juegos.';
          isLoadingMore = false;
          _isInitialLoading = false;
          hasMore = false;
        });
      }
    }
  }

  void _openFilters() async {
    final result = await Navigator.push<GameFilters>(
      context,
      MaterialPageRoute(
        builder: (context) => FilterScreen(
          initialFilters: _filters,
          showSort: true,
          isProfileMode: true,
        ),
      ),
    );

    if (result != null && mounted) {
      setState(() {
        _filters = result;
      });
      _refresh();
    }
  }

  @override
  Widget build(BuildContext context) {
    return SliverMainAxisGroup(
      slivers: [
        SliverToBoxAdapter(
          child: Padding(
            padding: const EdgeInsets.fromLTRB(16, 16, 16, 8),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                if (!widget.hideStatusChips) ...[
                  _buildStatusChips(),
                  const SizedBox(height: 12),
                ],
                _buildSearchBar(),
              ],
            ),
          ),
        ),
        _buildGridSliver(),
      ],
    );
  }

  Widget _buildSearchBar() {
    return Row(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Expanded(
          child: TextField(
            controller: _searchController,
            decoration: InputDecoration(
              hintText: 'Buscar juego...',
              prefixIcon: const CorpusTablerIcon(CorpusIconKind.Search),
              suffixIcon: _searchQuery.isNotEmpty
                  ? IconButton(
                      icon: const CorpusTablerIcon(CorpusIconKind.Clear),
                      onPressed: () {
                        _searchController.clear();
                        setState(() => _searchQuery = '');
                        _refresh();
                      },
                    )
                  : null,
              border: OutlineInputBorder(
                borderRadius: CorpusThemeExtension.of(context).radiusMedium,
                borderSide: BorderSide.none,
              ),
              enabledBorder: OutlineInputBorder(
                borderRadius: CorpusThemeExtension.of(context).radiusMedium,
                borderSide: BorderSide.none,
              ),
              focusedBorder: OutlineInputBorder(
                borderRadius: CorpusThemeExtension.of(context).radiusMedium,
                borderSide: BorderSide.none,
              ),
              filled: true,
              fillColor: Theme.of(context).colorScheme.surfaceContainerHighest,
            ),
            onChanged: (value) {
              _debouncer.run(() {
                setState(() => _searchQuery = value.trim());
                _refresh();
              });
            },
          ),
        ),
        const SizedBox(width: 8),
        Badge(
          isLabelVisible: _filters.hasFilters,
          label: Text(_filters.filterCount.toString()),
          offset: const Offset(0, 0),
          child: FilledButton.icon(
            onPressed: _openFilters,
            icon: const CorpusTablerIcon(CorpusIconKind.Tune),
            label: const Text('Filtros'),
            style: FilledButton.styleFrom(
              backgroundColor: Theme.of(
                context,
              ).colorScheme.surfaceContainerHighest,
              foregroundColor: Theme.of(context).colorScheme.onSurface,
              shape: RoundedRectangleBorder(
                borderRadius: CorpusThemeExtension.of(context).radiusMedium,
              ),
              minimumSize: const Size(
                0,
                56,
              ), // Matches default TextField height
              padding: const EdgeInsets.symmetric(horizontal: 16),
            ),
          ),
        ),
      ],
    );
  }

  CorpusIconKind _getIconForStatus(GameStatus status) => status.icon;

  Widget _buildStatusChips() {
    final validStatuses = GameStatus.pickerOrder.where(
      (s) => s != GameStatus.onHold,
    );
    return SingleChildScrollView(
      scrollDirection: Axis.horizontal,
      child: Row(
        children: validStatuses.map((status) {
          final isSelected = _currentStatus == status.dbValue;
          return Padding(
            padding: const EdgeInsets.only(right: 8.0),
            child: ChoiceChip(
              showCheckmark: false,
              label: Row(
                mainAxisSize: MainAxisSize.min,
                crossAxisAlignment: CrossAxisAlignment.center,
                children: [
                  CorpusTablerIcon(_getIconForStatus(status),
                    size: 18,
                    color: isSelected
                        ? Theme.of(context).colorScheme.onPrimary
                        : Theme.of(context).colorScheme.onSurfaceVariant,
                  ),
                  const SizedBox(width: 8),
                  Text(status.label),
                ],
              ),
              selected: isSelected,
              onSelected: (selected) {
                if (selected) {
                  setState(() => _currentStatus = status.dbValue);
                  _refresh();
                }
              },
            ),
          );
        }).toList(),
      ),
    );
  }

  Widget _buildGridSliver() {
    if (_isInitialLoading) {
      return SliverToBoxAdapter(
        child: Container(
          height: MediaQuery.of(context).size.height,
          alignment: Alignment.center,
          child: const CircularProgressIndicator(),
        ),
      );
    }

    if (_games.isEmpty) {
      return SliverToBoxAdapter(
        child: Container(
          height: MediaQuery.of(context).size.height,
          alignment: Alignment.center,
          child: Padding(
            padding: const EdgeInsets.all(32.0),
            child: Text(
              _error ?? 'No hay juegos para mostrar.',
              textAlign: TextAlign.center,
              style: TextStyle(
                color: Theme.of(context).colorScheme.onSurfaceVariant,
              ),
            ),
          ),
        ),
      );
    }

    final grid = ValueListenableBuilder<int>(
      valueListenable: SessionScope.of(context).mobileGridColumns,
      builder: (context, columns, child) {
        return SliverPadding(
          padding: EdgeInsets.fromLTRB(16, 16, 16, getBottomSpacer(context)),
          sliver: SliverGrid(
            gridDelegate: getCorpusGridDelegate(
              context,
              columns,
              desktopMaxExtent: 120.0,
              spacing: 12.0,
            ),
            delegate: SliverChildBuilderDelegate((context, index) {
              if (index >= _games.length) {
                return const Center(
                  child: Padding(
                    padding: EdgeInsets.all(16.0),
                    child: CircularProgressIndicator(strokeWidth: 2),
                  ),
                );
              }
              final item = _games[index];
              final gameData = item['games'] as Map<String, dynamic>;
              final rating = (item['rating'] ?? 0).toDouble();
              gameData['user_rating'] = rating;
              gameData['is_steam_only'] = item['is_steam_only'];

              // Extraer completion_type del mapa cargado en loadMore
              final gameId = item['game_id'] as int?;
              final completionType = gameId != null
                  ? _completionTypeMap[gameId]
                  : null;

              return GameCard(
                game: Game.fromMap(gameData),
                isInLibrary: true,
                userRating: rating,
                showMetacriticBadge: _filters.sortBy == 'metacritic_score',
                completionType: completionType,
                onReturn: () {
                  widget.onReturn();
                  _refresh();
                },
              );
            }, childCount: _games.length + (hasMore ? 1 : 0)),
          ),
        );
      },
    );

    if (_games.length < 20) {
      return SliverMainAxisGroup(
        slivers: [
          grid,
          SliverToBoxAdapter(
            child: SizedBox(height: MediaQuery.of(context).size.height),
          ),
        ],
      );
    }

    return grid;
  }
}
