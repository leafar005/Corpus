import 'package:flutter/material.dart';
import 'package:corpus/widgets/corpus_tabler_icon.dart';
import 'package:corpus/widgets/corpus_icon_kind.dart';
import 'package:corpus/services/import_service.dart';
import 'package:corpus/services/igdb_service.dart';
import 'package:corpus/globals.dart';
import 'package:corpus/state/session_state.dart';
import 'package:corpus/screens/library/review_modal.dart';
import 'package:corpus/widgets/corpus_section_title.dart';
import 'package:corpus/utils/format_utils.dart';
import 'package:corpus/widgets/corpus_network_image.dart';

class ImportPreviewScreen extends StatefulWidget {
  final List<CsvGameRow> rows;

  const ImportPreviewScreen({super.key, required this.rows});

  @override
  State<ImportPreviewScreen> createState() => _ImportPreviewScreenState();
}

class _ImportPreviewScreenState extends State<ImportPreviewScreen>
    with SingleTickerProviderStateMixin {
  late TabController _tabController;
  String _searchQuery = '';
  String _statusFilter = 'todos';
  bool _isImporting = false;
  late final bool _hadAmbiguousOrNotFound;

  bool _matchesFilters(CsvGameRow r) {
    if (_statusFilter != 'todos' && r.status.toLowerCase() != _statusFilter) {
      return false;
    }
    if (_searchQuery.isNotEmpty) {
      final name =
          r.igdbData?['name']?.toString().toLowerCase() ??
          r.title.toLowerCase();
      if (!name.contains(_searchQuery.toLowerCase())) {
        return false;
      }
    }
    return true;
  }

  List<CsvGameRow> get allMatchedRows => widget.rows
      .where((r) => r.matchStatus == 'matched' && r.igdbData != null)
      .toList();

  @override
  void initState() {
    super.initState();
    _hadAmbiguousOrNotFound = widget.rows.any(
      (r) => r.matchStatus == 'ambiguous' || r.matchStatus == 'notFound',
    );
    _tabController = TabController(length: 3, vsync: this);
  }

  @override
  void dispose() {
    _tabController.dispose();
    super.dispose();
  }

  Future<void> _importData() async {
    if (_isImporting) return;
    final readyRows = allMatchedRows;
    if (readyRows.isEmpty) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('No hay juegos listos para importar.')),
      );
      return;
    }

    setState(() => _isImporting = true);
    var dialogOpen = true;
    final rootNavigator = Navigator.of(context, rootNavigator: true);

    showDialog<void>(
      context: context,
      barrierDismissible: false,
      routeSettings: const RouteSettings(name: 'loading_dialog'),
      builder: (_) => const PopScope(
        canPop: false,
        child: Center(child: CircularProgressIndicator()),
      ),
    ).whenComplete(() {
      dialogOpen = false;
    });

    try {
      await ImportService.saveImportedGames(
        readyRows,
        onProgress: (current, total) {
          debugPrint('Guardados $current de $total juegos en la nube...');
        },
      );

      if (mounted) {
        if (dialogOpen && rootNavigator.mounted && rootNavigator.canPop()) {
          dialogOpen = false;
          rootNavigator.pop();
        }
        SessionScope.of(context).notifyLibraryUpdated();
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text(
              '¡Importación completada con éxito! (${readyRows.length} juegos)',
            ),
          ),
        );
        Navigator.pop(context);
      }
    } catch (e) {
      if (mounted) {
        if (dialogOpen && rootNavigator.mounted && rootNavigator.canPop()) {
          dialogOpen = false;
          rootNavigator.pop();
        }
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text('Error al guardar en base de datos: $e'),
            backgroundColor: Colors.red,
            duration: const Duration(seconds: 5),
          ),
        );
      }
    } finally {
      if (mounted) setState(() => _isImporting = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final allMatched = <CsvGameRow>[];
    final matched = <CsvGameRow>[];
    final ambiguous = <CsvGameRow>[];
    final notFound = <CsvGameRow>[];
    var isSteamImport = false;

    for (final r in widget.rows) {
      if (r.steamOwned) isSteamImport = true;
      if (r.matchStatus == 'matched' && r.igdbData != null) {
        allMatched.add(r);
        if (_matchesFilters(r)) matched.add(r);
      } else if (r.matchStatus == 'ambiguous') {
        if (_matchesFilters(r)) ambiguous.add(r);
      } else if (r.matchStatus == 'notFound') {
        if (_matchesFilters(r)) notFound.add(r);
      }
    }

    final bool hasTabs =
        _hadAmbiguousOrNotFound ||
        ambiguous.isNotEmpty ||
        notFound.isNotEmpty;
    final totalMatched = allMatched.length;

    return Scaffold(
      appBar: AppBar(
        title: const CorpusScreenTitle('Revisar Importación'),
        bottom: hasTabs
            ? TabBar(
                controller: _tabController,
                tabs: [
                  Tab(text: 'Listos ($totalMatched)'),
                  Tab(text: 'Dudas (${ambiguous.length})'),
                  Tab(text: 'No encontrados (${notFound.length})'),
                ],
              )
            : null,
      ),
      body: Column(
        children: [
          Padding(
            padding: const EdgeInsets.all(8.0),
            child: Row(
              children: [
                Expanded(
                  flex: 2,
                  child: TextField(
                    decoration: const InputDecoration(
                      hintText: 'Buscar juego...',
                      prefixIcon: CorpusTablerIcon(CorpusIconKind.search),
                      isDense: true,
                      border: OutlineInputBorder(),
                    ),
                    onChanged: (val) {
                      setState(() {
                        _searchQuery = val;
                      });
                    },
                  ),
                ),
                if (!isSteamImport) const SizedBox(width: 8),
                if (!isSteamImport)
                  Expanded(
                    flex: 1,
                    child: DropdownButtonFormField<String>(
                      decoration: const InputDecoration(
                        isDense: true,
                        border: OutlineInputBorder(),
                      ),
                      initialValue: _statusFilter,
                      items: const [
                        DropdownMenuItem(value: 'todos', child: Text('Todos')),
                        DropdownMenuItem(
                          value: 'playing',
                          child: Text('Jugando'),
                        ),
                        DropdownMenuItem(
                          value: 'beaten',
                          child: Text('Completado'),
                        ),
                        DropdownMenuItem(
                          value: 'wishlist',
                          child: Text('Pendiente'),
                        ),
                        DropdownMenuItem(
                          value: 'abandoned',
                          child: Text('Abandonado'),
                        ),
                      ],
                      onChanged: (val) {
                        if (val != null) {
                          setState(() {
                            _statusFilter = val;
                          });
                        }
                      },
                    ),
                  ),
              ],
            ),
          ),
          Expanded(
            child: hasTabs
                ? TabBarView(
                    controller: _tabController,
                    children: [
                      _buildMatchedTab(matched),
                      _buildAmbiguousTab(ambiguous),
                      _buildNotFoundTab(notFound),
                    ],
                  )
                : _buildMatchedTab(matched),
          ),
        ],
      ),
      bottomNavigationBar: SafeArea(
        child: Padding(
          padding: EdgeInsets.only(
            left: 16.0,
            right: 16.0,
            top: 16.0,
            bottom: getBottomSpacer(context),
          ),
          child: Row(
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              ElevatedButton.icon(
                onPressed: (totalMatched == 0 || _isImporting)
                    ? null
                    : _importData,
                icon: const CorpusTablerIcon(CorpusIconKind.cloudUpload),
                label: Text('Importar $totalMatched juegos a mi biblioteca'),
                style: ElevatedButton.styleFrom(
                  padding: const EdgeInsets.symmetric(
                    vertical: 16,
                    horizontal: 24,
                  ),
                  textStyle: const TextStyle(
                    fontSize: 16,
                    fontWeight: FontWeight.bold,
                  ),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }

  Widget _buildMatchedTab(List<CsvGameRow> rows) {
    if (rows.isEmpty) {
      return const Center(child: Text('No hay juegos emparejados.'));
    }
    return ListView.builder(
      itemCount: rows.length,
      padding: const EdgeInsets.all(8),
      itemBuilder: (context, index) {
        final row = rows[index];
        final game = row.igdbData!;
        final coverId = (game['cover'] is Map)
            ? game['cover']['image_id']?.toString()
            : null;
        String coverUrl =
            game['cover_url']?.toString() ?? IGDBService.getCoverUrl(coverId);
        if (coverUrl.isNotEmpty) {
          coverUrl = coverUrl.replaceAll('t_thumb', 't_cover_big');
        }

        return Card(
          margin: const EdgeInsets.symmetric(vertical: 4, horizontal: 8),
          child: ListTile(
            onTap: () => _editRow(row),
            leading: ClipRRect(
              borderRadius: BorderRadius.circular(4),
              child: coverUrl.isNotEmpty
                  ? CorpusNetworkImage(
                      url: coverUrl,
                      width: 45,
                      height: 60,
                      cacheWidth: 120,
                      fit: BoxFit.cover,
                    )
                  : Container(
                      width: 45,
                      height: 60,
                      color: Theme.of(context).colorScheme.onSurfaceVariant,
                    ),
            ),
            title: Text(
              game['name'] ?? row.title,
              style: const TextStyle(fontWeight: FontWeight.bold),
            ),
            subtitle: Text(
              'Estado: ${row.status.toUpperCase()} ${row.rating != null ? "• Nota: ${formatRating(row.rating!)}" : ""}',
            ),
            trailing: const CorpusTablerIcon(CorpusIconKind.checkCircle, color: Colors.green),
          ),
        );
      },
    );
  }

  Widget _buildAmbiguousTab(List<CsvGameRow> rows) {
    if (rows.isEmpty) {
      return const Center(child: Text('No hay juegos ambiguos. ¡Perfecto!'));
    }
    return ListView.builder(
      itemCount: rows.length,
      padding: const EdgeInsets.all(8),
      itemBuilder: (context, index) {
        final row = rows[index];
        return Card(
          margin: const EdgeInsets.symmetric(vertical: 8, horizontal: 8),
          child: Padding(
            padding: const EdgeInsets.all(12),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  'CSV: "${row.title}"',
                  style: const TextStyle(
                    fontSize: 16,
                    fontWeight: FontWeight.bold,
                  ),
                ),
                const SizedBox(height: 4),
                Text(
                  'Selecciona la opción correcta de IGDB:',
                  style: TextStyle(
                    color: Theme.of(context).colorScheme.onSurfaceVariant,
                    fontSize: 13,
                  ),
                ),
                const SizedBox(height: 12),
                SizedBox(
                  height: 160,
                  child: ListView.builder(
                    scrollDirection: Axis.horizontal,
                    itemCount: row.candidates.length,
                    itemBuilder: (context, cIdx) {
                      final rawCand = row.candidates[cIdx];
                      if (rawCand is! Map) return const SizedBox.shrink();
                      final cand = Map<String, dynamic>.from(rawCand);
                      final coverId = (cand['cover'] is Map)
                          ? cand['cover']['image_id']?.toString()
                          : null;
                      String coverUrl =
                          cand['cover_url']?.toString() ??
                          IGDBService.getCoverUrl(coverId);
                      if (coverUrl.isNotEmpty) {
                        coverUrl = coverUrl.replaceAll(
                          't_thumb',
                          't_cover_big',
                        );
                      }
                      int? year;
                      final firstRelTs =
                          (cand['first_release_date'] as num?)?.toInt();
                      if (firstRelTs != null) {
                        year = DateTime.fromMillisecondsSinceEpoch(
                          firstRelTs * 1000,
                        ).year;
                      }

                      return GestureDetector(
                        onTap: () {
                          setState(() {
                            row.igdbData = cand;
                            row.matchStatus = 'matched';
                          });
                        },
                        child: Container(
                          width: 100,
                          margin: const EdgeInsets.only(right: 12),
                          child: Column(
                            children: [
                              Expanded(
                                child: ClipRRect(
                                  borderRadius: BorderRadius.circular(6),
                                  child: coverUrl.isNotEmpty
                                      ? CorpusNetworkImage(
                                          url: coverUrl,
                                          cacheWidth: 240,
                                          fit: BoxFit.cover,
                                          width: double.infinity,
                                        )
                                      : Container(color: Colors.grey),
                                ),
                              ),
                              const SizedBox(height: 4),
                              Text(
                                '${cand["name"] ?? ""} ${year != null ? "($year)" : ""}',
                                maxLines: 2,
                                overflow: TextOverflow.ellipsis,
                                textAlign: TextAlign.center,
                                style: const TextStyle(
                                  fontSize: 11,
                                  fontWeight: FontWeight.w500,
                                ),
                              ),
                            ],
                          ),
                        ),
                      );
                    },
                  ),
                ),
              ],
            ),
          ),
        );
      },
    );
  }

  Widget _buildNotFoundTab(List<CsvGameRow> rows) {
    if (rows.isEmpty) {
      return const Center(child: Text('Se encontraron todos los juegos.'));
    }
    return ListView.builder(
      itemCount: rows.length,
      padding: const EdgeInsets.all(8),
      itemBuilder: (context, index) {
        final row = rows[index];
        return Card(
          margin: const EdgeInsets.symmetric(vertical: 4, horizontal: 8),
          child: ListTile(
            leading: const CorpusTablerIcon(CorpusIconKind.errorOutline, color: Colors.redAccent),
            title: Text(
              row.title,
              style: const TextStyle(fontWeight: FontWeight.bold),
            ),
            subtitle: const Text('No se encontró coincidencia en Twitch/IGDB.'),
          ),
        );
      },
    );
  }

  void _editRow(CsvGameRow row) {
    ReviewModal.show(
      context: context,
      gameData: row.igdbData ?? {},
      enrichedData: const {},
      currentRating: row.rating ?? 0.0,
      currentRatingGameplay: row.ratingGameplay ?? 0.0,
      currentRatingNarrative: row.ratingNarrative ?? 0.0,
      currentRatingSoundtrack: row.ratingSoundtrack ?? 0.0,
      currentRatingVisuals: row.ratingVisuals ?? 0.0,
      currentStatus: row.status,
      initialComment: row.comment ?? '',
      initialCompletionType: row.completionType ?? 'story',
      initialPlatform: row.platform,
      initialPlayTimeHours: row.playTimeHours,
      initialIsReplay: row.isReplay,
      initialReplayNumber: row.replayNumber,
      initialPlayedFrom: row.playedFrom,
      initialPlayedUntil: row.playedUntil,
      initialProgressPercent: row.progressPercent ?? 0,
      initialReviewDate: row.reviewDate,
      inLibrary: true,
      onSave:
          ({
            required rating,
            required ratingGameplay,
            required ratingNarrative,
            required ratingSoundtrack,
            required ratingVisuals,
            required comment,
            required status,
            required completionType,
            required isReplay,
            required replayNumber,
            required platform,
            required playTimeHours,
            required playedFrom,
            required playedUntil,
            required progressPercent,
            required reviewDate,
            required newImages,
            required existingImages,
            required partnerIds,
            reviewId,
          }) async {
            setState(() {
              row.rating = rating > 0 ? rating : null;
              row.ratingGameplay = ratingGameplay > 0 ? ratingGameplay : null;
              row.ratingNarrative = ratingNarrative > 0 ? ratingNarrative : null;
              row.ratingSoundtrack =
                  ratingSoundtrack > 0 ? ratingSoundtrack : null;
              row.ratingVisuals = ratingVisuals > 0 ? ratingVisuals : null;
              row.comment = comment;
              row.status = status;
              row.completionType = completionType;
              row.isReplay = isReplay;
              row.replayNumber = replayNumber;
              row.platform = platform;
              row.playTimeHours = playTimeHours;
              row.playedFrom = playedFrom;
              row.playedUntil = playedUntil;
              row.progressPercent = progressPercent;
              row.reviewDate = reviewDate;
            });
            return true;
          },
    );
  }
}
