import 'package:flutter/material.dart';

import 'package:corpus/models/models.dart';
import 'package:corpus/routes/corpus_router.dart';
import 'package:corpus/utils/igdb_constants.dart';
import 'package:corpus/utils/url_utils.dart';
import 'package:corpus/widgets/corpus_icon_kind.dart';
import 'package:corpus/widgets/corpus_tabler_icon.dart';
import 'desktop_horizontal_scroll_wrapper.dart';
import 'game_card.dart';

/// Una fila horizontal deslizable con los juegos de un bundle activo.
class ExploreBundleRow extends StatelessWidget {
  final Map<String, dynamic> bundle;

  const ExploreBundleRow({super.key, required this.bundle});

  bool _shouldFlattenTiers(String storeName, String title) {
    final isFanatical = storeName.toLowerCase().contains('fanatical');
    final isHumbleChoice = title.toLowerCase().contains('humble choice');
    return isFanatical || isHumbleChoice;
  }

  List<_BundleRowSlot> _buildRowSlots(
    String title,
    String storeName,
    List<dynamic> tiers,
  ) {
    final flatten = _shouldFlattenTiers(storeName, title);
    final slots = <_BundleRowSlot>[];

    if (flatten) {
      for (final tierMap in tiers) {
        if (tierMap is! Map) continue;
        final games = tierMap['games'] as List<dynamic>? ?? const [];
        for (final gameData in games) {
          if (gameData is Map) {
            slots.add(_GameSlot(Map<String, dynamic>.from(gameData)));
          }
        }
      }
      return slots;
    }

    for (final tierMap in tiers) {
      if (tierMap is! Map) continue;
      final games = tierMap['games'] as List<dynamic>? ?? const [];
      final gameMaps = games
          .whereType<Map>()
          .map((e) => Map<String, dynamic>.from(e))
          .toList(growable: false);
      if (gameMaps.isEmpty) continue;

      final tierName = tierMap['name'] as String? ?? '';
      if (tierName.isNotEmpty) {
        slots.add(_TierSlot(tierName: tierName, games: gameMaps));
      } else {
        for (final gameMap in gameMaps) {
          slots.add(_GameSlot(gameMap));
        }
      }
    }

    return slots;
  }

  Widget _buildGameTile(Map<String, dynamic> gameData, int fallbackIndex) {
    return Padding(
      key: ValueKey(
        gameData['igdbId'] ??
            gameData['igdb_id'] ??
            gameData['steamAppId'] ??
            gameData['title'] ??
            fallbackIndex,
      ),
      padding: const EdgeInsets.only(right: 12),
      child: AspectRatio(
        aspectRatio: IgdbConstants.coverAspectRatio,
        child: GameCard(
          game: Game.fromMap(gameData),
          onReturn: () {},
        ),
      ),
    );
  }

  (String, Color) _computeRemaining(String? endDateStr) {
    if (endDateStr == null || endDateStr.isEmpty) return ('', Colors.grey);
    final endDate = DateTime.tryParse(endDateStr);
    if (endDate == null) return ('', Colors.grey);
    final diff = endDate.toUtc().difference(DateTime.now().toUtc());
    if (diff.isNegative) return ('Caducado', Colors.red);
    if (diff.inDays == 0) return ('¡Termina hoy!', Colors.amber);
    final color = diff.inDays <= 10 ? Colors.amber : Colors.green;
    return ('Quedan ${diff.inDays} días', color);
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final title = bundle['title']?.toString() ?? 'Bundle';
    final url = bundle['url']?.toString() ?? '';
    final storeName = bundle['store_name']?.toString() ?? '';
    final endDateStr = bundle['end_date'] as String?;
    final tiers = bundle['tiers'] as List<dynamic>? ?? const [];
    final isHumble = storeName.toLowerCase().contains('humble');
    final isFanatical = storeName.toLowerCase().contains('fanatical');
    final slots = _buildRowSlots(title, storeName, tiers);

    if (slots.isEmpty) return const SizedBox.shrink();

    final (timeRemaining, timeColor) = _computeRemaining(endDateStr);

    return Padding(
      padding: const EdgeInsets.only(top: 4, bottom: 20),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 0, 16, 8),
            child: Row(
              crossAxisAlignment: CrossAxisAlignment.center,
              children: [
                if (isHumble)
                  Padding(
                    padding: const EdgeInsets.only(right: 10),
                    child: Image.asset(
                      'assets/images/humble_logo.png',
                      height: 28,
                      width: 28,
                      cacheWidth: 56,
                      cacheHeight: 56,
                      fit: BoxFit.contain,
                    ),
                  )
                else if (isFanatical)
                  Padding(
                    padding: const EdgeInsets.only(right: 10),
                    child: Image.asset(
                      'assets/images/fanatical_logo.png',
                      height: 28,
                      width: 28,
                      cacheWidth: 56,
                      cacheHeight: 56,
                      fit: BoxFit.contain,
                    ),
                  ),
                Expanded(
                  child: GestureDetector(
                    onTap: () => context.pushBundleDetails(bundle),
                    child: Text(
                      title,
                      maxLines: 2,
                      overflow: TextOverflow.ellipsis,
                      style: const TextStyle(
                        fontSize: 15,
                        fontWeight: FontWeight.bold,
                      ),
                    ),
                  ),
                ),
                if (timeRemaining.isNotEmpty)
                  Container(
                    margin: const EdgeInsets.only(left: 8),
                    padding: const EdgeInsets.symmetric(
                      horizontal: 8,
                      vertical: 4,
                    ),
                    decoration: BoxDecoration(
                      color: timeColor.withValues(alpha: 0.15),
                      borderRadius: BorderRadius.circular(6),
                      border: Border.all(
                        color: timeColor.withValues(alpha: 0.5),
                      ),
                    ),
                    child: Text(
                      timeRemaining,
                      style: TextStyle(
                        color: timeColor,
                        fontSize: 11,
                        fontWeight: FontWeight.bold,
                      ),
                    ),
                  ),
                if (url.isNotEmpty)
                  IconButton(
                    icon: const CorpusTablerIcon(
                      CorpusIconKind.openInNew,
                      size: 18,
                    ),
                    tooltip: 'Tienda',
                    visualDensity: VisualDensity.compact,
                    onPressed: () => openUrl(url),
                  ),
              ],
            ),
          ),
          DesktopHorizontalScrollWrapper(
            height: 220,
            itemCount: slots.length,
            listBuilder: (context, controller) {
              return ListView.builder(
                controller: controller,
                padding: const EdgeInsets.symmetric(
                  horizontal: 16,
                  vertical: 15,
                ),
                clipBehavior: Clip.none,
                scrollDirection: Axis.horizontal,
                itemCount: slots.length,
                itemBuilder: (context, index) {
                  return switch (slots[index]) {
                    _GameSlot(:final game) => _buildGameTile(game, index),
                    _TierSlot(:final tierName, :final games) => Padding(
                        key: ValueKey('tier-$index-$tierName'),
                        padding: const EdgeInsets.only(right: 8.0),
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          mainAxisSize: MainAxisSize.min,
                          children: [
                            Padding(
                              padding: const EdgeInsets.only(bottom: 8.0),
                              child: Text(
                                tierName.toUpperCase(),
                                style: TextStyle(
                                  fontWeight: FontWeight.bold,
                                  fontSize: 12,
                                  color: theme.colorScheme.primary,
                                  letterSpacing: 1.0,
                                ),
                              ),
                            ),
                            Expanded(
                              child: Row(
                                mainAxisSize: MainAxisSize.min,
                                children: [
                                  for (var i = 0; i < games.length; i++)
                                    _buildGameTile(games[i], i),
                                ],
                              ),
                            ),
                          ],
                        ),
                      ),
                  };
                },
              );
            },
          ),
          Divider(
            height: 1,
            indent: 16,
            endIndent: 16,
            color: theme.dividerColor.withValues(alpha: 0.3),
          ),
        ],
      ),
    );
  }
}

sealed class _BundleRowSlot {
  const _BundleRowSlot();
}

final class _GameSlot extends _BundleRowSlot {
  final Map<String, dynamic> game;
  const _GameSlot(this.game);
}

final class _TierSlot extends _BundleRowSlot {
  final String tierName;
  final List<Map<String, dynamic>> games;
  const _TierSlot({required this.tierName, required this.games});
}
