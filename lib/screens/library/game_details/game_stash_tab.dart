// Fase 3 del refactor B-C2.
// Origen: _buildStashReviewsList -> líneas 1204-1331.
// Esta es la pestaña "Comunidad" (contenido de communityTabIdx en el
// original). No confundir con game_reviews_card.dart, que es la card de
// "tu review / la de tu pareja" mostrada en el Hero.

import 'package:flutter/material.dart';
import 'package:corpus/widgets/corpus_network_image.dart';
import 'package:corpus/widgets/corpus_tabler_icon.dart';
import 'package:corpus/widgets/corpus_icon_kind.dart';
import '../../../widgets/guest_login_prompt.dart';
import '../../../theme/corpus_theme_extension.dart';
import '../../../utils/format_utils.dart';
import 'game_details_controller.dart';

class GameStashTab extends StatelessWidget {
  const GameStashTab({
    super.key,
    required this.controller,
  });

  final GameDetailsController controller;

  @override
  Widget build(BuildContext context) {
    if (controller.isGuest) {
      return const Padding(
        padding: EdgeInsets.symmetric(vertical: 24),
        child: GuestLoginPrompt(
          icon: CorpusIconKind.reviewsOutlined,
          message: 'Inicia sesión para ver las reseñas de la comunidad.',
        ),
      );
    }

    if (controller.isLoadingStashReviews && controller.stashReviews.isEmpty) {
      return const Padding(
        padding: EdgeInsets.symmetric(vertical: 48),
        child: Center(child: CircularProgressIndicator()),
      );
    }

    if (controller.stashReviews.isEmpty) {
      return Padding(
        padding: const EdgeInsets.symmetric(vertical: 48),
        child: Center(
          child: Text(
            'No hay reseñas de la comunidad.',
            style: TextStyle(
              color: Theme.of(context).colorScheme.onSurfaceVariant,
            ),
          ),
        ),
      );
    }

    final visibleReviews =
        controller.stashReviews.take(controller.stashReviewLimit).toList();

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        const SizedBox(height: 16),
        ...visibleReviews.map((review) {
          final rawRating = review['rating'];
          final rating = rawRating is num
              ? rawRating.toDouble()
              : double.tryParse(rawRating?.toString() ?? '') ?? 0.0;
          final comment = review['comment']?.toString() ?? '';
          final displayName =
              review['stash_user_display_name']?.toString() ?? 'Usuario';
          final avatarUrl = review['stash_user_avatar_url'] as String?;

          return Container(
            margin: const EdgeInsets.only(bottom: 16),
            padding: const EdgeInsets.all(16),
            decoration: BoxDecoration(
              color: Theme.of(context).colorScheme.surfaceContainer,
              borderRadius: CorpusThemeExtension.of(context).radiusMedium,
              border: Border.all(
                color: Theme.of(context).colorScheme.outlineVariant,
              ),
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    ClipOval(
                      child: SizedBox(
                        width: 32,
                        height: 32,
                        child: CorpusNetworkImage(
                          url: avatarUrl,
                          width: 32,
                          height: 32,
                          cacheWidth: 96,
                          fit: BoxFit.cover,
                          placeholder: ColoredBox(
                            color: Theme.of(
                              context,
                            ).colorScheme.surfaceContainerHighest,
                            child: const Center(
                              child: CorpusTablerIcon(
                                CorpusIconKind.person,
                                size: 16,
                              ),
                            ),
                          ),
                        ),
                      ),
                    ),
                    const SizedBox(width: 8),
                    Expanded(
                      child: Text(
                        displayName,
                        style: const TextStyle(fontWeight: FontWeight.bold),
                      ),
                    ),
                    if (rating > 0)
                      Row(
                        children: [
                          const CorpusTablerIcon(CorpusIconKind.star, color: Colors.amber, size: 16),
                          const SizedBox(width: 4),
                          Text(
                            formatRating(rating),
                            style: const TextStyle(fontWeight: FontWeight.bold),
                          ),
                        ],
                      ),
                  ],
                ),
                if (comment.isNotEmpty) ...[
                  const SizedBox(height: 12),
                  Text(
                    comment,
                    style: TextStyle(
                      color: Theme.of(context).colorScheme.onSurfaceVariant,
                      height: 1.4,
                    ),
                  ),
                ],
              ],
            ),
          );
        }),

        if (controller.stashReviews.length > controller.stashReviewLimit)
          Center(
            child: TextButton.icon(
              onPressed: controller.loadMoreStashReviews,
              icon: const CorpusTablerIcon(CorpusIconKind.expandMore),
              label: const Text('Ver más reseñas'),
            ),
          ),
      ],
    );
  }
}
