import 'package:flutter/material.dart';
import 'package:corpus/widgets/corpus_tabler_icon.dart';
import 'package:corpus/widgets/corpus_icon_kind.dart';
import 'package:corpus/routes/corpus_router.dart';
import '../../../services/igdb_service.dart';
import 'game_details_controller.dart';
import '../../../models/models.dart';
import '../../../widgets/corpus_network_image.dart';

class GameRelatedTab extends StatelessWidget {
  const GameRelatedTab({
    super.key,
    required this.controller,
  });

  final GameDetailsController controller;

  @override
  Widget build(BuildContext context) {
    if (controller.isLoadingRelated) {
      return const Padding(
        padding: EdgeInsets.all(32),
        child: Center(child: CircularProgressIndicator()),
      );
    }
    if (controller.relatedGames.isEmpty) {
      return Padding(
        padding: const EdgeInsets.all(32),
        child: Center(
          child: Text(
            'No hay contenido relacionado.',
            style: TextStyle(
              color: Theme.of(context).colorScheme.onSurfaceVariant,
            ),
          ),
        ),
      );
    }

    String gameTypeLabel(int? t) {
      switch (t) {
        case 1:
          return 'DLCs';
        case 2:
          return 'Expansiones';
        case 3:
          return 'Bundles';
        case 4:
          return 'Expansiones Standalone';
        case 5:
          return 'Mods';
        case 6:
          return 'Episodios';
        case 7:
          return 'Temporadas';
        case 8:
          return 'Remakes';
        case 9:
          return 'Remasters';
        case 10:
          return 'Ediciones Expandidas';
        case 11:
          return 'Ports';
        case 12:
          return 'Forks';
        case 13:
          return 'Packs';
        case 14:
          return 'Actualizaciones';
        default:
          return 'Relacionados';
      }
    }

    final groups = controller.groupedRelatedGames;
    final cs = Theme.of(context).colorScheme;

    return SliverMainAxisGroup(
      slivers: [
        for (final group in groups) ...[
          SliverToBoxAdapter(
            child: Padding(
              padding: const EdgeInsets.only(bottom: 12),
              child: Text(
                '${gameTypeLabel(group.type)} (${group.games.length})',
                style: const TextStyle(
                  fontSize: 18,
                  fontWeight: FontWeight.bold,
                ),
              ),
            ),
          ),
          SliverPadding(
            padding: const EdgeInsets.only(bottom: 24),
            sliver: SliverGrid(
              gridDelegate: const SliverGridDelegateWithMaxCrossAxisExtent(
                maxCrossAxisExtent: 160,
                childAspectRatio: 0.58,
                crossAxisSpacing: 10,
                mainAxisSpacing: 10,
              ),
              delegate: SliverChildBuilderDelegate((context, i) {
                final g = group.games[i];
                final coverMap = g['cover'] as Map?;
                final coverId = coverMap?['image_id'] as String?;
                final coverUrl = IGDBService.getCoverUrl(coverId);
                final rawRelease = g['first_release_date'];
                final releaseTs = rawRelease is num
                    ? rawRelease.toInt()
                    : int.tryParse(rawRelease?.toString() ?? '');
                final releaseYear = releaseTs != null
                    ? DateTime.fromMillisecondsSinceEpoch(
                        releaseTs * 1000,
                      ).year
                    : null;
                final title = (g['name'] ?? g['title'])?.toString() ?? 'Juego';
                return InkWell(
                  borderRadius: BorderRadius.circular(10),
                  onTap: () {
                    final cleanData = Map<String, dynamic>.from(g);
                    cleanData['igdb_id'] = g['id'];
                    cleanData['title'] = title;
                    cleanData['cover_url'] = coverUrl;
                    if (g['genres'] != null && g['genres'] is List) {
                      cleanData['genres'] = (g['genres'] as List)
                          .map((gen) => gen is Map ? gen['name'] : gen)
                          .toList();
                    }
                    context.openGameDetailsAdaptive(Game.fromMap(cleanData));
                  },
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Expanded(
                        child: ClipRRect(
                          borderRadius: BorderRadius.circular(10),
                          child: coverUrl.isNotEmpty
                              ? CorpusNetworkImage(
                                  url: coverUrl,
                                  cacheWidth: 320,
                                  fit: BoxFit.cover,
                                  width: double.infinity,
                                )
                              : Container(
                                  color: cs.surfaceContainerHighest,
                                  child: Center(
                                    child: CorpusTablerIcon(
                                      CorpusIconKind.videogameAsset,
                                      color: cs.onSurfaceVariant,
                                      size: 36,
                                    ),
                                  ),
                                ),
                        ),
                      ),
                      const SizedBox(height: 6),
                      SizedBox(
                        height: 34,
                        child: Text(
                          releaseYear != null ? '$title ($releaseYear)' : title,
                          maxLines: 2,
                          overflow: TextOverflow.ellipsis,
                          style: const TextStyle(
                            fontWeight: FontWeight.w600,
                            fontSize: 12,
                          ),
                        ),
                      ),
                    ],
                  ),
                );
              }, childCount: group.games.length),
            ),
          ),
        ],
      ],
    );
  }
}
