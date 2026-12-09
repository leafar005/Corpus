import 'package:flutter/material.dart';
import '../../../utils/igdb_constants.dart';
import '../../../widgets/game_card.dart';
import '../../../widgets/profile_stat_icon.dart';
import '../../../models/models.dart';

/// Visión general de juegos en el perfil: carruseles por estado con títulos clicables.
class ProfileGamesOverview extends StatelessWidget {
  final List<UserGame> wishlistGames;
  final List<UserGame> toPlayGames;
  final List<UserGame> playingGames;
  final List<UserGame> beatenGames;
  final List<UserGame> platinumGames;
  final int wishlistCount;
  final int toPlayCount;
  final int playingCount;
  final int beatenCount;
  final int platinumCount;
  final void Function(String? status) onSeeAll;
  final VoidCallback onReturn;

  const ProfileGamesOverview({
    super.key,
    required this.wishlistGames,
    this.toPlayGames = const [],
    required this.playingGames,
    required this.beatenGames,
    required this.platinumGames,
    required this.wishlistCount,
    this.toPlayCount = 0,
    required this.playingCount,
    required this.beatenCount,
    required this.platinumCount,
    required this.onSeeAll,
    required this.onReturn,
  });

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        if (wishlistGames.isNotEmpty) ...[
          _buildSectionTitle(
            context,
            'Quiero',
            wishlistCount,
            'wishlist',
            iconType: ProfileStatIconType.wishlist,
          ),
          _buildCarousel(context, wishlistGames),
          const SizedBox(height: 24),
        ],
        if (toPlayGames.isNotEmpty) ...[
          _buildSectionTitle(
            context,
            'Por jugar',
            toPlayCount,
            'to_play',
            iconType: ProfileStatIconType.toPlay,
          ),
          _buildCarousel(context, toPlayGames),
          const SizedBox(height: 24),
        ],
        if (playingGames.isNotEmpty) ...[
          _buildSectionTitle(
            context,
            'Jugando',
            playingCount,
            'playing',
            iconType: ProfileStatIconType.playing,
          ),
          _buildCarousel(context, playingGames),
          const SizedBox(height: 24),
        ],
        if (beatenGames.isNotEmpty) ...[
          _buildSectionTitle(
            context,
            'Completados',
            beatenCount,
            'beaten',
            iconType: ProfileStatIconType.beaten,
          ),
          _buildCarousel(context, beatenGames),
          const SizedBox(height: 24),
        ],
        if (platinumGames.isNotEmpty) ...[
          _buildSectionTitle(
            context,
            'Platinos',
            platinumCount,
            'completed',
            iconType: ProfileStatIconType.platinum,
          ),
          _buildCarousel(context, platinumGames),
          const SizedBox(height: 24),
        ],
        if (beatenGames.isEmpty &&
            platinumGames.isEmpty &&
            playingGames.isEmpty &&
            toPlayGames.isEmpty &&
            wishlistGames.isEmpty) ...[
          Center(
            child: Padding(
              padding: const EdgeInsets.all(32.0),
              child: Text(
                'Aún no tienes juegos en tu biblioteca.',
                style: TextStyle(
                  color: Theme.of(context).colorScheme.onSurfaceVariant,
                ),
              ),
            ),
          ),
        ],
      ],
    );
  }

  Widget _buildSectionTitle(
    BuildContext context,
    String title,
    int count,
    String? status, {
    ProfileStatIconType? iconType,
  }) {
    return Padding(
      padding: const EdgeInsets.symmetric(horizontal: 16.0, vertical: 8.0),
      child: Row(
        mainAxisAlignment: MainAxisAlignment.spaceBetween,
        children: [
          Flexible(
            child: MouseRegion(
              cursor: SystemMouseCursors.click,
              child: GestureDetector(
                onTap: () => onSeeAll(status),
                child: Row(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    if (iconType != null) ...[
                      ProfileStatIcon(type: iconType, size: 22),
                      const SizedBox(width: 8),
                    ],
                    Flexible(
                      child: Text(
                        title,
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: const TextStyle(
                          fontSize: 22,
                          fontWeight: FontWeight.bold,
                        ),
                      ),
                    ),
                    const SizedBox(width: 8),
                    Text(
                      '$count',
                      style: TextStyle(
                        color: Theme.of(context).colorScheme.onSurfaceVariant,
                      ),
                    ),
                  ],
                ),
              ),
            ),
          ),
          const SizedBox(width: 12),
          MouseRegion(
            cursor: SystemMouseCursors.click,
            child: GestureDetector(
              onTap: () => onSeeAll(status),
              child: Text(
                'Ver todo',
                style: TextStyle(
                  color: Theme.of(context).colorScheme.primary,
                  fontSize: 14,
                  fontWeight: FontWeight.bold,
                ),
              ),
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildCarousel(
    BuildContext context,
    List<UserGame> games,
  ) {
    const double carouselHeight = 190.0;
    const double verticalPadding = 15.0;
    const double rightMargin = 12.0;
    const itemExtent =
        (carouselHeight - verticalPadding * 2) * IgdbConstants.coverAspectRatio +
        rightMargin;
    return SizedBox(
      height: carouselHeight,
      child: ListView.builder(
        padding: const EdgeInsets.symmetric(
          horizontal: 16.0,
          vertical: verticalPadding,
        ),
        clipBehavior: Clip.hardEdge,
        scrollDirection: Axis.horizontal,
        itemExtent: itemExtent,
        itemCount: games.length,
        itemBuilder: (context, index) {
          final entry = games[index];
          return Padding(
            padding: const EdgeInsets.only(right: rightMargin),
            child: _buildGameCard(entry),
          );
        },
      ),
    );
  }

  Widget _buildGameCard(UserGame entry) {
    final userRating = entry.rating ?? 0.0;
    final completionType = entry.completionType;
    final game =
        entry.game ?? Game(igdbId: entry.gameId, title: 'Sin título');
    return GameCard(
      game: game,
      isInLibrary: true,
      userRating: userRating,
      completionType: completionType,
      onReturn: onReturn,
    );
  }
}
