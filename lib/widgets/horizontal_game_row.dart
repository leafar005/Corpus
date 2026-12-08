import 'package:flutter/material.dart';
import 'package:corpus/models/models.dart';
import 'package:corpus/utils/igdb_constants.dart';
import 'desktop_horizontal_scroll_wrapper.dart';
import 'game_card.dart';

/// Fila horizontal deslizable de [GameCard]s.
class HorizontalGameRow extends StatelessWidget {
  final List<dynamic> games;
  final Map<int, double> userGamesCache;
  final VoidCallback? onReturn;
  final void Function(Game game)? onTap;
  final VoidCallback? onEndReached;
  final double height;

  const HorizontalGameRow({
    super.key,
    required this.games,
    this.userGamesCache = const {},
    this.onReturn,
    this.onTap,
    this.onEndReached,
    this.height = 190,
  });

  @override
  Widget build(BuildContext context) {
    if (games.isEmpty) {
      return SizedBox(height: height);
    }

    final cardHeight = (height - 30.0).clamp(1.0, double.infinity);
    final itemExtent = cardHeight * IgdbConstants.coverAspectRatio + 12.0;

    return DesktopHorizontalScrollWrapper(
      height: height,
      itemCount: games.length,
      onEndReached: onEndReached,
      listBuilder: (context, controller) {
        return ListView.builder(
          controller: controller,
          padding: const EdgeInsets.symmetric(
            horizontal: 16.0,
            vertical: 15.0,
          ),
          clipBehavior: Clip.none,
          scrollDirection: Axis.horizontal,
          itemExtent: itemExtent,
          itemCount: games.length,
          itemBuilder: (context, index) {
            final item = games[index];
            final game = item is Game
                ? item
                : Game.fromMap(Map<String, dynamic>.from(item as Map));
            final isInLibrary = userGamesCache.containsKey(game.igdbId);
            final userRating =
                isInLibrary ? userGamesCache[game.igdbId]! : 0.0;

            return Padding(
              key: ValueKey(game.igdbId),
              padding: const EdgeInsets.only(right: 12.0),
              child: AspectRatio(
                aspectRatio: IgdbConstants.coverAspectRatio,
                child: GameCard(
                  game: game,
                  isInLibrary: isInLibrary,
                  userRating: userRating,
                  onReturn: onReturn ?? () {},
                  onTap: onTap,
                ),
              ),
            );
          },
        );
      },
    );
  }
}
