import 'package:corpus/models/models.dart';
import 'package:corpus/repositories/activity_repository.dart';
import 'package:corpus/routes/corpus_router.dart';
import 'package:corpus/theme/corpus_theme_extension.dart';
import 'package:corpus/utils/format_utils.dart';
import 'package:corpus/utils/game_status_ui.dart';
import 'package:corpus/widgets/corpus_icon_kind.dart';
import 'package:corpus/widgets/corpus_network_image.dart';
import 'package:corpus/widgets/corpus_tabler_icon.dart';
import 'package:corpus/widgets/corpus_user_avatar.dart';
import 'package:flutter/material.dart';

import '../activity_formatters.dart';

const List<Shadow> _kStoryTextShadows = [
  Shadow(color: Colors.black, blurRadius: 2, offset: Offset(1.5, 1.5)),
  Shadow(color: Colors.black, blurRadius: 4, offset: Offset(0, 1)),
];

/// Barras segmentadas de progreso en la parte superior del visor de historias.
class StoryProgressBars extends StatelessWidget {
  const StoryProgressBars({
    super.key,
    required this.totalCount,
    required this.currentIndex,
    required this.progressAnimation,
  });

  final int totalCount;
  final int currentIndex;
  final Animation<double> progressAnimation;

  @override
  Widget build(BuildContext context) {
    final cs = Theme.of(context).colorScheme;
    return Padding(
      padding: const EdgeInsets.fromLTRB(12, 8, 12, 0),
      child: Row(
        children: List.generate(totalCount, (i) {
          return Expanded(
            child: Padding(
              padding: EdgeInsets.only(right: i < totalCount - 1 ? 4 : 0),
              child: SizedBox(
                height: 3,
                child: i < currentIndex
                    ? DecoratedBox(
                        decoration: BoxDecoration(
                          color: cs.onSurface,
                          borderRadius: BorderRadius.circular(2),
                        ),
                      )
                    : i == currentIndex
                    ? DecoratedBox(
                        decoration: BoxDecoration(
                          color: cs.onSurface.withValues(alpha: 0.3),
                          borderRadius: BorderRadius.circular(2),
                        ),
                        child: AnimatedBuilder(
                          animation: progressAnimation,
                          builder: (context, _) {
                            return FractionallySizedBox(
                              alignment: Alignment.centerLeft,
                              widthFactor: progressAnimation.value.clamp(0.0, 1.0),
                              child: DecoratedBox(
                                decoration: BoxDecoration(
                                  color: cs.onSurface,
                                  borderRadius: BorderRadius.circular(2),
                                ),
                              ),
                            );
                          },
                        ),
                      )
                    : DecoratedBox(
                        decoration: BoxDecoration(
                          color: cs.onSurface.withValues(alpha: 0.3),
                          borderRadius: BorderRadius.circular(2),
                        ),
                      ),
              ),
            ),
          );
        }),
      ),
    );
  }
}

/// Cabecera con avatar, nombre de usuario, marca temporal y botón de cierre.
class StoryHeader extends StatelessWidget {
  const StoryHeader({
    super.key,
    required this.userId,
    required this.avatarUrl,
    required this.isOwn,
    required this.displayName,
    required this.dateStr,
  });

  final String? userId;
  final String? avatarUrl;
  final bool isOwn;
  final String displayName;
  final String dateStr;

  @override
  Widget build(BuildContext context) {
    final cs = Theme.of(context).colorScheme;
    final safeAvatar = (avatarUrl != null && avatarUrl!.isNotEmpty)
        ? avatarUrl
        : null;

    return Padding(
      padding: const EdgeInsets.fromLTRB(12, 12, 4, 0),
      child: Row(
        children: [
          GestureDetector(
            onTap: () {
              if (userId != null) context.pushProfile(userId: userId);
            },
            child: CorpusUserAvatar(
              url: safeAvatar,
              radius: 18,
              backgroundColor: cs.surfaceContainerHighest,
              fallbackIconSize: 18,
            ),
          ),
          const SizedBox(width: 10),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  isOwn ? 'Tú' : displayName,
                  style: const TextStyle(
                    fontWeight: FontWeight.bold,
                    fontSize: 14,
                  ),
                ),
                Text(
                  dateStr,
                  style: TextStyle(
                    fontSize: 12,
                    color: cs.onSurface.withValues(alpha: 0.7),
                  ),
                ),
              ],
            ),
          ),
          IconButton(
            icon: const CorpusTablerIcon(CorpusIconKind.close),
            onPressed: () => Navigator.of(context).pop(),
          ),
        ],
      ),
    );
  }
}

/// Diapositiva para cambio de estado o logro individual.
class StoryStatusSlide extends StatelessWidget {
  const StoryStatusSlide({
    super.key,
    required this.gameData,
    required this.gameTitle,
    required this.coverUrl,
    required this.actionIcon,
    required this.actionColor,
    required this.actionText,
    required this.isOwn,
    required this.displayName,
    required this.status,
    required this.rating,
    required this.comment,
    required this.onOpenGameDetails,
  });

  final Map<String, dynamic> gameData;
  final String gameTitle;
  final String? coverUrl;
  final CorpusIconKind actionIcon;
  final Color actionColor;
  final String actionText;
  final bool isOwn;
  final String displayName;
  final String? status;
  final double? rating;
  final String comment;
  final ValueChanged<Map<String, dynamic>> onOpenGameDetails;

  @override
  Widget build(BuildContext context) {
    final cs = Theme.of(context).colorScheme;
    final ext = CorpusThemeExtension.of(context);

    return Column(
      children: [
        if (coverUrl != null) ...[
          GestureDetector(
            onTap: () => onOpenGameDetails(gameData),
            child: Container(
              width: 160,
              height: 224,
              decoration: BoxDecoration(
                borderRadius: ext.radiusMedium,
                boxShadow: [
                  BoxShadow(
                    color: cs.shadow.withValues(alpha: 0.5),
                    blurRadius: 16,
                    offset: const Offset(0, 8),
                  ),
                ],
              ),
              clipBehavior: Clip.antiAlias,
              child: CorpusNetworkImage(
                url: coverUrl!,
                fit: BoxFit.cover,
                width: 160,
                height: 224,
              ),
            ),
          ),
          const SizedBox(height: 24),
        ],
        Row(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            CorpusTablerIcon(actionIcon, color: actionColor, size: 22),
            const SizedBox(width: 8),
            Flexible(
              child: RichText(
                textAlign: TextAlign.center,
                text: TextSpan(
                  style: TextStyle(
                    fontSize: 18,
                    height: 1.35,
                    color: cs.onSurface,
                    shadows: _kStoryTextShadows,
                  ),
                  children: [
                    TextSpan(
                      text: isOwn ? 'Tú' : displayName,
                      style: const TextStyle(fontWeight: FontWeight.bold),
                    ),
                    TextSpan(text: ' $actionText '),
                    TextSpan(
                      text: gameTitle,
                      style: TextStyle(
                        fontWeight: FontWeight.bold,
                        color: cs.primary,
                      ),
                    ),
                  ],
                ),
              ),
            ),
          ],
        ),
        if (status != null) ...[
          const SizedBox(height: 12),
          StoryStatusChip(status: status!),
        ],
        if (rating != null && rating! > 0) ...[
          const SizedBox(height: 12),
          StoryRatingRow(rating: rating!),
        ],
        if (comment.isNotEmpty) ...[
          const SizedBox(height: 16),
          Text(
            comment,
            textAlign: TextAlign.center,
            style: TextStyle(
              fontSize: 15,
              height: 1.4,
              color: cs.onSurface.withValues(alpha: 0.9),
            ),
          ),
        ],
      ],
    );
  }
}

/// Diapositiva para eventos agrupados (varios juegos añadidos a un mismo estado).
class StoryGroupedStatusSlide extends StatelessWidget {
  const StoryGroupedStatusSlide({
    super.key,
    required this.activity,
    required this.actionIcon,
    required this.actionColor,
    required this.isOwn,
    required this.displayName,
    required this.status,
    required this.onOpenGameDetails,
  });

  final Map<String, dynamic> activity;
  final CorpusIconKind actionIcon;
  final Color actionColor;
  final bool isOwn;
  final String displayName;
  final String? status;
  final ValueChanged<Map<String, dynamic>> onOpenGameDetails;

  @override
  Widget build(BuildContext context) {
    final cs = Theme.of(context).colorScheme;
    final ext = CorpusThemeExtension.of(context);

    final games =
        (activity['_games'] as List?)
            ?.whereType<Map<String, dynamic>>()
            .toList() ??
        [];
    final titles = games
        .map((g) => g['title'] as String? ?? 'Juego desconocido')
        .toList();
    final titleParts = ActivityFormatters.splitGroupedGameTitles(
      titles,
      maxShown: 3,
    );
    final groupedAction = ActivityFormatters.groupedActionText(
      status,
      isOwnActivity: isOwn,
    );

    final visibleGames = games.take(kMaxGroupedFeedCards).toList();
    final extraCount = games.length - visibleGames.length;

    return Column(
      children: [
        if (visibleGames.isNotEmpty) ...[
          Wrap(
            alignment: WrapAlignment.center,
            spacing: 10,
            runSpacing: 10,
            children: [
              for (final gMap in visibleGames)
                GestureDetector(
                  onTap: () => onOpenGameDetails(gMap),
                  child: Container(
                    width: 84,
                    height: 112,
                    decoration: BoxDecoration(
                      borderRadius: ext.radiusSmall,
                      color: cs.surfaceContainerHighest,
                      boxShadow: [
                        BoxShadow(
                          color: cs.shadow.withValues(alpha: 0.45),
                          blurRadius: 10,
                          offset: const Offset(0, 4),
                        ),
                      ],
                    ),
                    clipBehavior: Clip.antiAlias,
                    child: (gMap['cover_url'] as String?)?.isNotEmpty == true
                        ? CorpusNetworkImage(
                            url: gMap['cover_url'] as String,
                            fit: BoxFit.cover,
                            width: 84,
                            height: 112,
                          )
                        : Center(
                            child: Padding(
                              padding: const EdgeInsets.all(6),
                              child: Text(
                                gMap['title'] as String? ?? '',
                                textAlign: TextAlign.center,
                                maxLines: 3,
                                overflow: TextOverflow.ellipsis,
                                style: const TextStyle(
                                  fontSize: 10,
                                  fontWeight: FontWeight.bold,
                                ),
                              ),
                            ),
                          ),
                  ),
                ),
              if (extraCount > 0)
                Container(
                  width: 84,
                  height: 112,
                  decoration: BoxDecoration(
                    borderRadius: ext.radiusSmall,
                    color: cs.surfaceContainerHighest.withValues(alpha: 0.85),
                    border: Border.all(
                      color: cs.outlineVariant.withValues(alpha: 0.5),
                    ),
                  ),
                  alignment: Alignment.center,
                  child: Text(
                    '+$extraCount',
                    style: TextStyle(
                      fontSize: 20,
                      fontWeight: FontWeight.bold,
                      color: cs.primary,
                    ),
                  ),
                ),
            ],
          ),
          const SizedBox(height: 24),
        ],
        Row(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            CorpusTablerIcon(actionIcon, color: actionColor, size: 22),
            const SizedBox(width: 8),
            Flexible(
              child: RichText(
                textAlign: TextAlign.center,
                text: TextSpan(
                  style: TextStyle(
                    fontSize: 18,
                    height: 1.35,
                    color: cs.onSurface,
                    shadows: _kStoryTextShadows,
                  ),
                  children: [
                    TextSpan(
                      text: isOwn ? 'Tú' : displayName,
                      style: const TextStyle(fontWeight: FontWeight.bold),
                    ),
                    TextSpan(text: ' $groupedAction '),
                    TextSpan(
                      text: titleParts.shownTitles,
                      style: TextStyle(
                        fontWeight: FontWeight.bold,
                        color: cs.primary,
                      ),
                    ),
                    if (titleParts.moreSuffix != null)
                      TextSpan(text: titleParts.moreSuffix),
                  ],
                ),
              ),
            ),
          ],
        ),
        if (status != null) ...[
          const SizedBox(height: 12),
          StoryStatusChip(status: status!),
        ],
      ],
    );
  }
}

/// Diapositiva para una historia de reseña publicada.
class StoryReviewSlide extends StatelessWidget {
  const StoryReviewSlide({
    super.key,
    required this.gameData,
    required this.review,
    required this.gameTitle,
    required this.coverUrl,
    required this.status,
    required this.rating,
    required this.comment,
    required this.playTimeHours,
    required this.replayCount,
    required this.isOwn,
    required this.displayName,
    required this.onOpenGameDetails,
    required this.onOpenFullReview,
  });

  final Map<String, dynamic> gameData;
  final Map<String, dynamic> review;
  final String gameTitle;
  final String? coverUrl;
  final String? status;
  final double? rating;
  final String comment;
  final double? playTimeHours;
  final int replayCount;
  final bool isOwn;
  final String displayName;
  final ValueChanged<Map<String, dynamic>> onOpenGameDetails;
  final void Function(Map<String, dynamic> gameData, Map<String, dynamic> review)
      onOpenFullReview;

  Widget _metaChip(
    ColorScheme cs,
    CorpusThemeExtension ext, {
    required CorpusIconKind icon,
    required String label,
    Color? color,
  }) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
      decoration: BoxDecoration(
        color: cs.surface.withValues(alpha: 0.35),
        borderRadius: ext.radiusSmall,
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          CorpusTablerIcon(icon, size: 16, color: color ?? cs.onSurface),
          const SizedBox(width: 6),
          Text(
            label,
            style: TextStyle(
              fontWeight: FontWeight.w600,
              fontSize: 14,
              color: color ?? cs.onSurface,
            ),
          ),
        ],
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final cs = Theme.of(context).colorScheme;
    final ext = CorpusThemeExtension.of(context);

    return Column(
      children: [
        if (coverUrl != null) ...[
          GestureDetector(
            onTap: () => onOpenGameDetails(gameData),
            child: Container(
              width: 160,
              height: 224,
              decoration: BoxDecoration(
                borderRadius: ext.radiusMedium,
                boxShadow: [
                  BoxShadow(
                    color: cs.shadow.withValues(alpha: 0.5),
                    blurRadius: 16,
                    offset: const Offset(0, 8),
                  ),
                ],
              ),
              clipBehavior: Clip.antiAlias,
              child: CorpusNetworkImage(
                url: coverUrl!,
                fit: BoxFit.cover,
                width: 160,
                height: 224,
              ),
            ),
          ),
          const SizedBox(height: 20),
        ],
        Text(
          gameTitle,
          textAlign: TextAlign.center,
          style: const TextStyle(
            fontWeight: FontWeight.bold,
            fontSize: 22,
            shadows: _kStoryTextShadows,
          ),
        ),
        const SizedBox(height: 6),
        Text(
          isOwn ? 'Tu reseña' : 'Reseña de $displayName',
          textAlign: TextAlign.center,
          style: TextStyle(
            fontSize: 14,
            color: cs.onSurface.withValues(alpha: 0.75),
            shadows: _kStoryTextShadows,
          ),
        ),
        const SizedBox(height: 14),
        Wrap(
          alignment: WrapAlignment.center,
          spacing: 8,
          runSpacing: 8,
          children: [
            if (status != null) StoryStatusChip(status: status!),
            if (rating != null && rating! > 0) StoryRatingRow(rating: rating!),
            if (playTimeHours != null && playTimeHours! > 0)
              _metaChip(
                cs,
                ext,
                icon: CorpusIconKind.accessTime,
                label: '${playTimeHours!.toStringAsFixed(1)} h',
              ),
            if (replayCount > 0)
              _metaChip(
                cs,
                ext,
                icon: CorpusIconKind.replay,
                label: 'Replay ×$replayCount',
                color: cs.secondary,
              ),
          ],
        ),
        if (comment.isNotEmpty) ...[
          const SizedBox(height: 18),
          Padding(
            padding: const EdgeInsets.symmetric(horizontal: 8),
            child: Text(
              comment,
              textAlign: TextAlign.center,
              maxLines: 3,
              overflow: TextOverflow.ellipsis,
              style: TextStyle(
                fontSize: 15,
                height: 1.45,
                color: cs.onSurface.withValues(alpha: 0.9),
              ),
            ),
          ),
        ],
        const SizedBox(height: 20),
        FilledButton.icon(
          onPressed: () => onOpenFullReview(gameData, review),
          icon: const CorpusTablerIcon(
            CorpusIconKind.articleOutlined,
            size: 18,
          ),
          label: const Text('Ver reseña completa'),
        ),
      ],
    );
  }
}

/// Etiqueta de estado reutilizable dentro de las diapositivas de historias.
class StoryStatusChip extends StatelessWidget {
  const StoryStatusChip({super.key, required this.status});

  final String status;

  @override
  Widget build(BuildContext context) {
    final cs = Theme.of(context).colorScheme;
    final ext = CorpusThemeExtension.of(context);
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
      decoration: BoxDecoration(
        color: cs.surface.withValues(alpha: 0.35),
        borderRadius: ext.radiusSmall,
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          CorpusTablerIcon(
            GameStatusUi.iconForString(status),
            size: 16,
            color: cs.onSurface,
          ),
          const SizedBox(width: 6),
          Text(
            GameStatus.labelForString(status),
            style: const TextStyle(fontWeight: FontWeight.w600, fontSize: 14),
          ),
        ],
      ),
    );
  }
}

/// Puntuación con icono de estrella reutilizable en las diapositivas.
class StoryRatingRow extends StatelessWidget {
  const StoryRatingRow({super.key, required this.rating});

  final double rating;

  @override
  Widget build(BuildContext context) {
    final cs = Theme.of(context).colorScheme;
    return Row(
      mainAxisSize: MainAxisSize.min,
      children: [
        CorpusTablerIcon(CorpusIconKind.star, color: cs.secondary, size: 20),
        const SizedBox(width: 4),
        Text(
          formatRating(rating),
          style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 16),
        ),
      ],
    );
  }
}
