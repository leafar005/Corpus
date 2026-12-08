// lib/widgets/genre_radar_section.dart

import 'package:flutter/material.dart';
import 'package:corpus/widgets/corpus_tabler_icon.dart';
import 'package:corpus/widgets/corpus_icon_kind.dart';
import '../models/models.dart';
import '../repositories/profile_repository.dart';
import '../utils/genre_radar_calculator.dart';
import '../utils/igdb_constants.dart';

import 'package:corpus/routes/corpus_router.dart';
import 'genre_radar_chart.dart';
import 'corpus_network_image.dart';

class GenreRadarSection extends StatefulWidget {
  final String userId;

  const GenreRadarSection({super.key, required this.userId});

  @override
  State<GenreRadarSection> createState() => _GenreRadarSectionState();
}

class _GenreRadarSectionState extends State<GenreRadarSection> {
  final ProfileRepository _repo = ProfileRepository();

  bool _isLoading = true;
  String? _error;
  List<GenreRadarEntry> _entries = [];
  List<GenreTimeStat> _cachedStats = const [];
  List<int> _availableYears = [];
  int? _selectedYear; // null = "Todo el tiempo"
  int _fetchSeq = 0;

  @override
  void initState() {
    super.initState();
    _fetch();
  }

  @override
  void didUpdateWidget(covariant GenreRadarSection oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.userId != widget.userId) {
      _selectedYear = null;
      _fetch();
    }
  }

  Future<void> _fetch() async {
    final seq = ++_fetchSeq;
    setState(() {
      _isLoading = true;
      _error = null;
    });
    try {
      final entries = await _repo.fetchGenreRadarEntries(widget.userId);
      if (!mounted || seq != _fetchSeq) return;
      final years = GenreRadarCalculator.availableYears(entries);
      final stats = GenreRadarCalculator.aggregate(entries, year: _selectedYear);
      setState(() {
        _entries = entries;
        _availableYears = years;
        _cachedStats = stats;
        _isLoading = false;
      });
    } catch (e, stackTrace) {
      debugPrint('[GenreRadarSection] Error loading data: $e');
      debugPrint(stackTrace.toString());
      if (!mounted || seq != _fetchSeq) return;
      setState(() {
        _error = 'No se pudieron cargar los datos de género.';
        _isLoading = false;
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    if (_isLoading) {
      return const Padding(
        padding: EdgeInsets.symmetric(vertical: 48),
        child: Center(child: CircularProgressIndicator()),
      );
    }

    if (_error != null) {
      return Padding(
        padding: const EdgeInsets.symmetric(vertical: 32),
        child: Center(
          child: Column(
            children: [
              Text(
                _error!,
                style: TextStyle(
                  color: Theme.of(context).colorScheme.onSurfaceVariant,
                ),
              ),
              const SizedBox(height: 8),
              TextButton.icon(
                onPressed: _fetch,
                icon: const CorpusTablerIcon(CorpusIconKind.refresh),
                label: const Text('Reintentar'),
              ),
            ],
          ),
        ),
      );
    }

    final stats = _cachedStats;

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Row(
          mainAxisAlignment: MainAxisAlignment.spaceBetween,
          children: [
            Flexible(
              child: Text(
                'Mapa de géneros',
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: TextStyle(
                  fontSize: 18,
                  color: Theme.of(context).colorScheme.onSurfaceVariant,
                ),
              ),
            ),
            if (_availableYears.isNotEmpty) ...[
              const SizedBox(width: 8),
              _buildYearDropdown(),
            ],
          ],
        ),
        const SizedBox(height: 20),
        if (stats.length < GenreRadarCalculator.minAxesToRender)
          _buildEmptyState()
        else
          AspectRatio(
            aspectRatio: 1.35,
            child: GenreRadarChart(
              stats: stats,
              onGenreTapped: (stat) => _showGamesDialog(context, stat),
            ),
          ),
      ],
    );
  }

  void _showGamesDialog(BuildContext outerContext, GenreTimeStat stat) {
    showDialog(
      context: outerContext,
      builder: (dialogContext) {
        final dpr = MediaQuery.devicePixelRatioOf(dialogContext);
        final cacheWidth = (120 * dpr).round();
        return AlertDialog(
          title: Text(IgdbConstants.formatGenreWithEmoji(stat.genre)),
          content: ConstrainedBox(
            constraints: const BoxConstraints(maxHeight: 380, maxWidth: 420),
            child: GridView.builder(
              gridDelegate: const SliverGridDelegateWithMaxCrossAxisExtent(
                maxCrossAxisExtent: 120,
                crossAxisSpacing: 8,
                mainAxisSpacing: 8,
                childAspectRatio:
                    0.75, // Proporción típica de portadas de juegos
              ),
              itemCount: stat.games.length,
              itemBuilder: (itemContext, index) {
                final game = stat.games[index];
                final hasCover =
                    game.coverUrl != null && game.coverUrl!.trim().isNotEmpty;

                final tileContent = hasCover
                    ? ClipRRect(
                        borderRadius: BorderRadius.circular(8),
                        child: CorpusNetworkImage(
                          url: game.coverUrl!,
                          fit: BoxFit.cover,
                          cacheWidth: cacheWidth,
                        ),
                      )
                    : Container(
                        decoration: BoxDecoration(
                          color: Theme.of(itemContext).primaryColorDark,
                          borderRadius: BorderRadius.circular(8),
                        ),
                        child: Center(
                          child: Padding(
                            padding: const EdgeInsets.all(4.0),
                            child: Text(
                              game.gameTitle,
                              textAlign: TextAlign.center,
                              style: const TextStyle(fontSize: 10),
                              maxLines: 3,
                              overflow: TextOverflow.ellipsis,
                            ),
                          ),
                        ),
                      );

                return GestureDetector(
                  onTap: () {
                    Navigator.pop(dialogContext);
                    if (!outerContext.mounted) return;
                    outerContext.openGameDetailsAdaptive(
                      Game.fromMap({
                        'igdb_id': game.gameId,
                        'title': game.gameTitle,
                        if (game.coverUrl != null) 'cover_url': game.coverUrl,
                      }),
                    );
                  },
                  child: tileContent,
                );
              },
            ),
          ),
          actions: [
            TextButton(
              onPressed: () => Navigator.pop(dialogContext),
              child: const Text('Cerrar'),
            ),
          ],
        );
      },
    );
  }

  Widget _buildYearDropdown() {
    return DropdownButton<int?>(
      value: _selectedYear,
      underline: const SizedBox.shrink(),
      onChanged: (value) => setState(() {
        _selectedYear = value;
        _cachedStats = GenreRadarCalculator.aggregate(_entries, year: value);
      }),
      items: [
        const DropdownMenuItem<int?>(
          value: null,
          child: Text('Todo el tiempo'),
        ),
        for (final year in _availableYears)
          DropdownMenuItem<int?>(value: year, child: Text('$year')),
      ],
    );
  }

  Widget _buildEmptyState() {
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 32),
      child: Center(
        child: Text(
          'Aún no hay suficientes juegos completados\n'
          'para mostrar este gráfico.',
          textAlign: TextAlign.center,
          style: TextStyle(
            color: Theme.of(context).colorScheme.onSurfaceVariant,
          ),
        ),
      ),
    );
  }
}
