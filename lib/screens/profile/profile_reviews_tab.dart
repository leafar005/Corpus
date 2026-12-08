import '../../utils/debouncer.dart';
import 'package:flutter/material.dart';
import 'package:corpus/widgets/corpus_tabler_icon.dart';
import 'package:corpus/widgets/corpus_icon_kind.dart';
import 'package:corpus/utils/format_utils.dart';
import 'package:corpus/routes/corpus_router.dart';
import 'package:corpus/globals.dart';
import 'package:corpus/models/models.dart';
import '../../repositories/review_repository.dart';
import '../../widgets/corpus_network_image.dart';
import '../../widgets/design/corpus_search_field.dart';
import '../../widgets/paginated_scroll_mixin.dart';
import '../../theme/corpus_theme_extension.dart';

/// Pestaña "Reseñas" del perfil: feed de reseñas con comentario escrito,
/// más recientes primero, con scroll infinito.
///
/// Sustituye a `_buildReviewsTab()` / `_buildReviewCard()` de
/// `profile_screen.dart`, que pintaban todas las reseñas de golpe en un
/// `Column` dentro del scroll general de la pantalla (por eso petaba con
/// bibliotecas grandes). Aquí cada página se pide directamente a Supabase.
///
/// Uso:
/// ```dart
/// ProfileReviewsTab(userId: profileUserId, userData: _userProfile)
/// ```
class ProfileReviewsTab extends StatefulWidget {
  final String userId;
  final Map<String, dynamic>? userData;
  final ScrollController scrollController;
  final bool isActive;

  const ProfileReviewsTab({
    super.key,
    required this.userId,
    required this.userData,
    required this.scrollController,
    this.isActive = true,
  });

  @override
  State<ProfileReviewsTab> createState() => _ProfileReviewsTabState();
}

class _ProfileReviewsTabState extends State<ProfileReviewsTab>
    with PaginatedScrollMixin {
  static const int _pageSize = 15;
  final _repo = ReviewRepository();

  final List<Map<String, dynamic>> _reviews = [];
  int _page = 0;
  int _loadVersion = 0;
  bool _isInitialLoading = true;
  String? _error;
  String _searchQuery = '';
  final TextEditingController _searchController = TextEditingController();
  final _debouncer = Debouncer();

  @override
  void initState() {
    super.initState();
    initPagination(externalController: widget.scrollController);
    loadMore();
  }

  @override
  void didUpdateWidget(covariant ProfileReviewsTab oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (widget.userId != oldWidget.userId) {
      _searchQuery = '';
      _searchController.clear();
      _refresh();
    } else if (widget.isActive && !oldWidget.isActive && hasMore) {
      triggerScrollCheck();
    }
  }

  @override
  void dispose() {
    _debouncer.dispose();
    _searchController.dispose();
    disposePagination();
    super.dispose();
  }

  @override
  Future<void> loadMore() => _loadMoreInternal();

  Future<void> _loadMoreInternal({bool fromRefresh = false}) async {
    if (!fromRefresh && (!widget.isActive || isLoadingMore || !hasMore)) {
      return;
    }
    final version = _loadVersion;
    if (!fromRefresh) {
      setState(() => isLoadingMore = true);
    }

    try {
      final from = _page * _pageSize;
      final to = from + _pageSize - 1;

      final newItems = await _repo.fetchProfileReviewsPage(
        userId: widget.userId,
        from: from,
        to: to,
        searchQuery: _searchQuery,
      );

      if (mounted && version == _loadVersion) {
        setState(() {
          _reviews.addAll(newItems);
          _page++;
          hasMore = newItems.length == _pageSize;
          isLoadingMore = false;
          _isInitialLoading = false;
        });
        if (hasMore) {
          triggerScrollCheck();
        }
      }
    } catch (e) {
      debugPrint('[CORPUS] Error cargando reseñas: $e');
      if (mounted && version == _loadVersion) {
        setState(() {
          _error = 'No se pudieron cargar las reseñas.';
          isLoadingMore = false;
          _isInitialLoading = false;
          hasMore = false;
        });
      }
    }
  }

  Future<void> _refresh() async {
    setState(() {
      _loadVersion++;
      _reviews.clear();
      _page = 0;
      hasMore = true;
      isLoadingMore = true;
      _isInitialLoading = true;
      _error = null;
    });
    await _loadMoreInternal(fromRefresh: true);
  }

  Future<void> _refreshInPlace() async {
    if (_reviews.isEmpty) {
      await _refresh();
      return;
    }
    final version = _loadVersion;
    final loadedTarget = _page > 0 ? _page * _pageSize : _pageSize;
    try {
      final newItems = await _repo.fetchProfileReviewsPage(
        userId: widget.userId,
        from: 0,
        to: loadedTarget - 1,
        searchQuery: _searchQuery,
      );
      if (mounted && version == _loadVersion) {
        setState(() {
          _reviews
            ..clear()
            ..addAll(newItems);
          hasMore = newItems.length >= loadedTarget;
          _page = newItems.isEmpty
              ? 0
              : (newItems.length / _pageSize).ceil();
        });
      }
    } catch (e) {
      debugPrint('[CORPUS] Error en refreshInPlace (reseñas): $e');
    }
  }

  void _openReview(Map<String, dynamic> review) {
    final rawGame = review['games'];
    if (rawGame is! Map<String, dynamic>) return;
    final postStats = PostStats.fromDynamic(review['_post']);
    context
        .pushReviewDetails(
          Game.fromMap(rawGame),
          widget.userData,
          review,
          postId: postStats?.postId,
        )
        .then((_) {
          if (mounted) _refreshInPlace();
        });
  }

  @override
  Widget build(BuildContext context) {
    return SliverMainAxisGroup(
      slivers: [
        SliverToBoxAdapter(
          child: Padding(
            padding: const EdgeInsets.fromLTRB(16, 16, 16, 8),
            child: _buildSearchBar(),
          ),
        ),
        _buildListSliver(),
      ],
    );
  }

  Widget _buildSearchBar() {
    return CorpusSearchField(
      controller: _searchController,
      hint: 'Buscar reseña por juego...',
      showClear: _searchQuery.isNotEmpty,
      onClear: () {
        setState(() => _searchQuery = '');
        _refresh();
      },
      onChanged: (value) {
        _debouncer.run(() {
          if (!mounted) return;
          setState(() => _searchQuery = value.trim());
          _refresh();
        });
      },
    );
  }

  Widget _buildListSliver() {
    if (_isInitialLoading) {
      return const SliverFillRemaining(
        child: Center(child: CircularProgressIndicator()),
      );
    }

    if (_reviews.isEmpty) {
      return SliverFillRemaining(
        child: Center(
          child: Padding(
            padding: const EdgeInsets.all(32.0),
            child: Text(
              _error ?? 'Todavía no hay reseñas escritas.',
              textAlign: TextAlign.center,
              style: TextStyle(
                color: Theme.of(context).colorScheme.onSurfaceVariant,
              ),
            ),
          ),
        ),
      );
    }

    return SliverPadding(
      padding: EdgeInsets.fromLTRB(16, 16, 16, getBottomSpacer(context)),
      sliver: SliverList(
        delegate: SliverChildBuilderDelegate((context, index) {
          if (index >= _reviews.length) {
            return const Padding(
              padding: EdgeInsets.symmetric(vertical: 24),
              child: Center(child: CircularProgressIndicator(strokeWidth: 2)),
            );
          }
          return _buildReviewCard(_reviews[index]);
        }, childCount: _reviews.length + (hasMore ? 1 : 0)),
      ),
    );
  }

  Widget _buildReviewCard(Map<String, dynamic> review) {
    final gameData = review['games'] as Map<String, dynamic>?;
    if (gameData == null) return const SizedBox.shrink();

    final title = gameData['title'] ?? 'Desconocido';
    final coverUrl = gameData['cover_url'] ?? '';
    final rating = (review['rating'] ?? 0).toDouble();
    final comment = review['comment'] ?? '';
    final postStats = PostStats.fromDynamic(review['_post']);
    final likesCount = postStats?.likesCount ?? 0;
    final commentsCount = postStats?.commentsCount ?? 0;

    return Padding(
      padding: const EdgeInsets.only(bottom: 16),
      child: InkWell(
        onTap: () => _openReview(review),
        borderRadius: CorpusThemeExtension.of(context).radiusMedium,
        child: Container(
          padding: const EdgeInsets.all(12),
          decoration: BoxDecoration(
            color: Theme.of(
              context,
            ).colorScheme.surfaceContainerHighest.withValues(alpha: 0.3),
            borderRadius: CorpusThemeExtension.of(context).radiusMedium,
          ),
          child: Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Container(
                width: 56,
                height: 78,
                clipBehavior: Clip.antiAlias,
                decoration: BoxDecoration(
                  borderRadius: BorderRadius.circular(6),
                  color: Theme.of(context).primaryColorDark,
                ),
                child: coverUrl.isNotEmpty
                    ? CorpusNetworkImage(
                        url: coverUrl,
                        width: 56,
                        height: 78,
                        fit: BoxFit.cover,
                      )
                    : CorpusTablerIcon(
                        CorpusIconKind.videogameAsset,
                        size: 18,
                        color: Theme.of(
                          context,
                        ).colorScheme.onSurface.withValues(alpha: 0.4),
                      ),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      children: [
                        Expanded(
                          child: Text(
                            title,
                            style: const TextStyle(
                              fontWeight: FontWeight.bold,
                              fontSize: 15,
                            ),
                            overflow: TextOverflow.ellipsis,
                          ),
                        ),
                        if (rating > 0) ...[
                          CorpusTablerIcon(
                            CorpusIconKind.star,
                            size: 14,
                            color: Theme.of(context).colorScheme.secondary,
                          ),
                          const SizedBox(width: 2),
                          Text(
                            formatRating(rating),
                            style: const TextStyle(
                              fontWeight: FontWeight.bold,
                              fontSize: 13,
                            ),
                          ),
                        ],
                      ],
                    ),
                    const SizedBox(height: 4),
                    Text(
                      formatDateShort(review['created_at']),
                      style: TextStyle(
                        fontSize: 12,
                        color: Theme.of(context).colorScheme.onSurfaceVariant,
                      ),
                    ),
                    const SizedBox(height: 6),
                    Text(
                      comment,
                      maxLines: 3,
                      overflow: TextOverflow.ellipsis,
                      style: const TextStyle(fontSize: 14, height: 1.4),
                    ),
                    const SizedBox(height: 8),
                    Row(
                      children: [
                        CorpusTablerIcon(
                          CorpusIconKind.thumbUpAltOutlined,
                          size: 14,
                          color: Theme.of(context).colorScheme.onSurfaceVariant,
                        ),
                        const SizedBox(width: 4),
                        Text(
                          '$likesCount',
                          style: TextStyle(
                            fontSize: 12,
                            color: Theme.of(
                              context,
                            ).colorScheme.onSurfaceVariant,
                          ),
                        ),
                        const SizedBox(width: 12),
                        CorpusTablerIcon(
                          CorpusIconKind.chatBubbleOutline,
                          size: 14,
                          color: Theme.of(context).colorScheme.onSurfaceVariant,
                        ),
                        const SizedBox(width: 4),
                        Text(
                          '$commentsCount',
                          style: TextStyle(
                            fontSize: 12,
                            color: Theme.of(
                              context,
                            ).colorScheme.onSurfaceVariant,
                          ),
                        ),
                      ],
                    ),
                  ],
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
