import 'dart:async';
import 'package:flutter/material.dart';
import 'package:corpus/widgets/corpus_tabler_icon.dart';
import 'package:corpus/widgets/corpus_icon_kind.dart';
import 'package:corpus/utils/achievement_utils.dart';
import 'package:corpus/utils/igdb_constants.dart';
import 'package:corpus/repositories/achievements_repository.dart';
import 'package:corpus/routes/app_navigation_controller.dart';
import '../../models/models.dart';
import '../../widgets/milestone_progress_bar.dart';
import 'package:corpus/services/igdb_service.dart';
import 'package:corpus/widgets/game_card.dart';
import 'package:corpus/widgets/corpus_section_title.dart';

class AchievementGamesScreen extends StatefulWidget {
  final String? userId;
  final String achievementId;
  final String achievementName;
  final int? companyId;
  final int? collectionId;
  final int? franchiseId;
  final int? collectionId2;
  final int? franchiseId2;
  final List<Map<String, dynamic>> milestones;
  final CorpusIconKind? achievementIcon;
  final Color? achievementColor;

  const AchievementGamesScreen({
    super.key,
    this.userId,
    required this.achievementId,
    required this.achievementName,
    this.companyId,
    this.collectionId,
    this.franchiseId,
    this.collectionId2,
    this.franchiseId2,
    required this.milestones,
    this.achievementIcon,
    this.achievementColor,
  });

  @override
  State<AchievementGamesScreen> createState() => _AchievementGamesScreenState();
}

class _AchievementGamesScreenState extends State<AchievementGamesScreen> {
  final ScrollController _scrollController = ScrollController();
  List<Map<String, dynamic>> _results = [];
  List<Game> _parsedResults = [];
  final Set<int> _seenIds = <int>{};
  bool _isLoading = false;
  int _searchOffset = 0;
  bool _hasMoreSearchResults = true;
  int _searchVersion = 0;
  Map<int, String> _userGamesStatus = {};
  int _completedGamesCount = 0;
  List<Map<String, dynamic>> _injectedBeatenGames = [];
  bool _showTitle = false;

  @override
  void initState() {
    super.initState();
    _fetchUserGamesCache(preserveExisting: false).then((_) {
      if (mounted) _performSearch(isInitial: true);
    });
    _scrollController.addListener(() {
      if (!mounted) return;
      if (_scrollController.position.pixels >=
          _scrollController.position.maxScrollExtent - 500) {
        _performSearch(isInitial: false);
      }

      final shouldShow = _scrollController.offset > 60;
      if (shouldShow != _showTitle) {
        setState(() {
          _showTitle = shouldShow;
        });
      }
    });
  }

  @override
  void dispose() {
    _scrollController.dispose();
    super.dispose();
  }

  void _syncParsedResults() {
    _parsedResults = _results.map(Game.fromMap).toList(growable: false);
  }

  Future<void> _fetchUserGamesCache({bool preserveExisting = true}) async {
    if (!mounted) return;
    if (!preserveExisting) {
      setState(() {
        _isLoading = true;
      });
    }
    try {
      final data = await AchievementsRepository()
          .fetchUserGamesAndReviewsForSaga(widget.userId);
      if (data.isEmpty &&
          (widget.userId == null || widget.userId!.trim().isEmpty) &&
          AchievementsRepository().currentUserId == null) {
        if (mounted && !preserveExisting) setState(() => _isLoading = false);
        return;
      }

      if (mounted) {
        final nextStatus = <int, String>{};
        for (final item in data) {
          final gameMap = item['games'];
          if (gameMap is Map) {
            final igdbId = (gameMap['igdb_id'] as num?)?.toInt();
            final status = item['status']?.toString();
            if (igdbId != null && status != null) {
              nextStatus[igdbId] = status;
            }
          }
        }
        _userGamesStatus = nextStatus;

        final beatenMatchingGames =
            AchievementUtils.matchingCompletedGamesForGroup(
              widget.achievementId,
              data,
            );
        _completedGamesCount = beatenMatchingGames.length;
        _injectedBeatenGames = beatenMatchingGames;

        if (!preserveExisting) {
          _results = List<Map<String, dynamic>>.from(_injectedBeatenGames);
          _seenIds
            ..clear()
            ..addAll(
              _results
                  .map((r) => (r['id'] as num?)?.toInt() ?? (r['igdb_id'] as num?)?.toInt() ?? 0)
                  .where((id) => id != 0),
            );
          _syncParsedResults();
        } else {
          for (final beaten in _injectedBeatenGames) {
            final gId =
                (beaten['id'] as num?)?.toInt() ??
                (beaten['igdb_id'] as num?)?.toInt() ??
                0;
            if (gId != 0 && _seenIds.add(gId)) {
              _results.add(beaten);
            }
          }
          _sortResults();
          _syncParsedResults();
          setState(() {});
        }
      }
    } catch (e) {
      debugPrint('[CORPUS] Error cargando caché de usuario: $e');
    } finally {
      if (mounted && !preserveExisting) {
        setState(() {
          _isLoading = false;
        });
      }
    }
  }

  void _sortResults() {
    _results.sort((a, b) {
      final aId = (a['id'] as num?)?.toInt() ?? (a['igdb_id'] as num?)?.toInt() ?? 0;
      final bId = (b['id'] as num?)?.toInt() ?? (b['igdb_id'] as num?)?.toInt() ?? 0;
      final aBeaten = AchievementUtils.isCompletedStatus(_userGamesStatus[aId]);
      final bBeaten = AchievementUtils.isCompletedStatus(_userGamesStatus[bId]);
      if (aBeaten && !bBeaten) return -1;
      if (!aBeaten && bBeaten) return 1;
      final aRatings = (a['total_rating_count'] as num?)?.toInt() ?? 0;
      final bRatings = (b['total_rating_count'] as num?)?.toInt() ?? 0;
      return bRatings.compareTo(aRatings);
    });
  }

  Future<void> _performSearch({required bool isInitial}) async {
    if (!isInitial && (_isLoading || !_hasMoreSearchResults)) return;
    if (isInitial) {
      _searchOffset = 0;
      _results = List<Map<String, dynamic>>.from(_injectedBeatenGames);
      _seenIds
        ..clear()
        ..addAll(
          _results
              .map((r) => (r['id'] as num?)?.toInt() ?? (r['igdb_id'] as num?)?.toInt() ?? 0)
              .where((id) => id != 0),
        );
      _syncParsedResults();
      _hasMoreSearchResults = true;
    }
    final int version = ++_searchVersion;
    setState(() {
      _isLoading = true;
    });
    try {
      final games = await IGDBService.getAchievementGames(
        companyId: widget.companyId,
        collectionId: widget.collectionId,
        franchiseId: widget.franchiseId,
        collectionId2: widget.collectionId2,
        franchiseId2: widget.franchiseId2,
        offset: _searchOffset,
        limit: 35,
      );
      if (mounted && version == _searchVersion) {
        setState(() {
          if (games.isEmpty || games.length < 35) {
            _hasMoreSearchResults = false;
          }
          if (games.isNotEmpty) {
            final cleanGames = games
                .where(
                  (g) => AchievementUtils.shouldIncludeIgdbCatalogGame(
                    g,
                    companyId: widget.companyId,
                    collectionId: widget.collectionId,
                    franchiseId: widget.franchiseId,
                  ),
                );

            for (final g in cleanGames) {
              final int gId =
                  (g['id'] as num?)?.toInt() ??
                  (g['igdb_id'] as num?)?.toInt() ??
                  0;
              if (gId == 0 || _seenIds.add(gId)) {
                _results.add(g);
              }
            }
            _searchOffset += 35;
            _sortResults();
            _syncParsedResults();
          }
        });
      }
    } catch (e) {
      debugPrint('[CORPUS] Error IGDB achievement search: $e');
    } finally {
      if (mounted && version == _searchVersion) {
        setState(() {
          _isLoading = false;
        });
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        leading: IconButton(
          icon: const CorpusTablerIcon(CorpusIconKind.arrowBack),
          onPressed: () =>
              AppNavigationController.instance.requestBack(context),
        ),
        title: AnimatedOpacity(
          opacity: _showTitle ? 1.0 : 0.0,
          duration: const Duration(milliseconds: 200),
          child: CorpusScreenTitle(widget.achievementName),
        ),
      ),
      body: _results.isEmpty && _isLoading
          ? const Center(child: CircularProgressIndicator())
          : CustomScrollView(
              controller: _scrollController,
              slivers: [
                if (!_isLoading)
                  SliverToBoxAdapter(child: _buildAchievementProgress()),
                if (_results.isNotEmpty)
                  SliverPadding(
                    padding: const EdgeInsets.all(16),
                    sliver: SliverGrid(
                      gridDelegate:
                          const SliverGridDelegateWithMaxCrossAxisExtent(
                            maxCrossAxisExtent: 180,
                            mainAxisSpacing: 16,
                            crossAxisSpacing: 16,
                            childAspectRatio: IgdbConstants.coverAspectRatio,
                          ),
                      delegate: SliverChildBuilderDelegate(
                        (context, index) {
                          if (index == _results.length) {
                            return const Center(
                              child: CircularProgressIndicator(),
                            );
                          }
                          final parsedGame = _parsedResults[index];
                          final int gameId = parsedGame.igdbId;
                          final status = _userGamesStatus[gameId];
                          final isBeaten = AchievementUtils.isCompletedStatus(
                            status,
                          );
                          final isGrayscale = !isBeaten;
                          return GameCard(
                            game: parsedGame,
                            isInLibrary: status != null,
                            userRating: 0.0,
                            isGrayscale: isGrayscale,
                            onReturn: () {
                              _fetchUserGamesCache(preserveExisting: true);
                            },
                          );
                        },
                        childCount:
                            _results.length + (_hasMoreSearchResults ? 1 : 0),
                      ),
                    ),
                  ),
                if (_results.isEmpty && !_isLoading)
                  const SliverFillRemaining(
                    child: Center(
                      child: Text('No se encontraron juegos para este logro.'),
                    ),
                  ),
              ],
            ),
    );
  }

  Widget _buildAchievementProgress() {
    List<Map<String, dynamic>> milestones = widget.milestones;
    if (milestones.isEmpty) {
      milestones = [
        {'target': 1, 'xp': 10},
      ];
    }
    int currentTarget = milestones.last['target'] as int;
    for (var m in milestones) {
      int t = m['target'] as int;
      if (_completedGamesCount < t) {
        currentTarget = t;
        break;
      }
    }
    bool isMaxed = _completedGamesCount >= (milestones.last['target'] as int);
    return Container(
      padding: const EdgeInsets.all(24),
      decoration: BoxDecoration(
        color: Theme.of(
          context,
        ).colorScheme.surfaceContainerHighest.withValues(alpha: 0.3),
      ),
      child: Column(
        children: [
          Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              Row(
                children: [
                  CorpusTablerIcon(widget.achievementIcon ?? CorpusIconKind.emojiEvents,
                    color:
                        widget.achievementColor ??
                        Theme.of(context).colorScheme.primary,
                  ),
                  const SizedBox(width: 8),
                  Text(
                    'Progreso de la Saga',
                    style: TextStyle(
                      fontSize: 16,
                      fontWeight: FontWeight.bold,
                      color: Theme.of(context).colorScheme.primary,
                    ),
                  ),
                ],
              ),
              Text(
                isMaxed ? 'Maestro' : 'Siguiente hito: $currentTarget',
                style: TextStyle(
                  fontSize: 14,
                  fontWeight: FontWeight.bold,
                  color: isMaxed
                      ? Colors.amber
                      : Theme.of(context).colorScheme.onSurfaceVariant,
                ),
              ),
            ],
          ),
          const SizedBox(height: 8),
          Text(
            widget.achievementName,
            textAlign: TextAlign.center,
            style: const TextStyle(
              fontSize: 32,
              fontWeight: FontWeight.w900,
              letterSpacing: -0.5,
              height: 1.1,
            ),
          ),
          const SizedBox(height: 16),
          Text(
            '$_completedGamesCount juegos completados',
            style: const TextStyle(fontSize: 18, fontWeight: FontWeight.bold),
          ),
          const SizedBox(height: 12),
          MilestoneProgressBar(
            current: _completedGamesCount,
            milestones: milestones,
            color: isMaxed
                ? Colors.amber
                : Theme.of(context).colorScheme.primary,
            backgroundColor: Theme.of(
              context,
            ).colorScheme.surfaceContainerHighest,
          ),
        ],
      ),
    );
  }
}
