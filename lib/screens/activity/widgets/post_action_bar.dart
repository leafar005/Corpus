import 'package:corpus/theme/corpus_theme_extension.dart';
import 'package:corpus/widgets/corpus_icon_kind.dart';
import 'package:corpus/widgets/corpus_tabler_icon.dart';
import 'package:flutter/material.dart';

/// Barra reutilizable de interacciones (like y comentarios) para un post del feed,
/// tanto individual como agrupado o en pantallas de detalle (`outlined: true`).
class PostActionBar extends StatelessWidget {
  const PostActionBar({
    super.key,
    required this.likesCount,
    required this.commentsCount,
    required this.likedByMe,
    required this.onLikeTap,
    required this.onCommentTap,
    this.trailing,
    this.outlined = false,
  });

  final int likesCount;
  final int commentsCount;
  final bool likedByMe;
  final VoidCallback? onLikeTap;
  final VoidCallback? onCommentTap;
  final Widget? trailing;
  final bool outlined;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    if (outlined) {
      final primary = theme.colorScheme.primary;
      final onSurface = theme.colorScheme.onSurface;
      final borderDefault = theme.colorScheme.surfaceContainerHighest;
      final radius = CorpusThemeExtension.of(context).radiusLarge;

      return Row(
        children: [
          OutlinedButton.icon(
            onPressed: onLikeTap,
            icon: CorpusTablerIcon(
              likedByMe
                  ? CorpusIconKind.thumbUp
                  : CorpusIconKind.thumbUpAltOutlined,
              size: 18,
              color: likedByMe ? primary : onSurface,
            ),
            label: Text(
              likesCount.clamp(0, 1 << 30).toString(),
              style: TextStyle(color: likedByMe ? primary : onSurface),
            ),
            style: OutlinedButton.styleFrom(
              foregroundColor: onSurface,
              side: BorderSide(color: likedByMe ? primary : borderDefault),
              backgroundColor: likedByMe
                  ? primary.withValues(alpha: 0.1)
                  : null,
              shape: RoundedRectangleBorder(borderRadius: radius),
            ),
          ),
          const SizedBox(width: 12),
          OutlinedButton.icon(
            onPressed: onCommentTap,
            icon: const CorpusTablerIcon(
              CorpusIconKind.chatBubbleOutline,
              size: 18,
            ),
            label: Text(commentsCount.clamp(0, 1 << 30).toString()),
            style: OutlinedButton.styleFrom(
              foregroundColor: onSurface,
              side: BorderSide(color: borderDefault),
              shape: RoundedRectangleBorder(borderRadius: radius),
            ),
          ),
          if (trailing != null) ...[const Spacer(), Flexible(child: trailing!)],
        ],
      );
    }

    final likeColor = likedByMe
        ? theme.colorScheme.primary
        : theme.colorScheme.onSurfaceVariant;
    final commentColor = theme.colorScheme.onSurfaceVariant;

    return Row(
      children: [
        InkWell(
          onTap: onLikeTap,
          borderRadius: BorderRadius.circular(20),
          child: Padding(
            padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 6),
            child: Row(
              mainAxisSize: MainAxisSize.min,
              children: [
                CorpusTablerIcon(
                  likedByMe
                      ? CorpusIconKind.thumbUp
                      : CorpusIconKind.thumbUpAltOutlined,
                  size: 18,
                  color: likeColor,
                ),
                const SizedBox(width: 6),
                Text(
                  '${likesCount.clamp(0, 1 << 30)}',
                  style: theme.textTheme.labelMedium?.copyWith(
                    color: likeColor,
                    fontWeight: likedByMe ? FontWeight.w700 : FontWeight.w500,
                  ),
                ),
              ],
            ),
          ),
        ),
        const SizedBox(width: 8),
        InkWell(
          onTap: onCommentTap,
          borderRadius: BorderRadius.circular(20),
          child: Padding(
            padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 6),
            child: Row(
              mainAxisSize: MainAxisSize.min,
              children: [
                CorpusTablerIcon(
                  CorpusIconKind.chatBubbleOutline,
                  size: 18,
                  color: commentColor,
                ),
                const SizedBox(width: 6),
                Text(
                  '${commentsCount.clamp(0, 1 << 30)}',
                  style: theme.textTheme.labelMedium?.copyWith(
                    color: commentColor,
                    fontWeight: FontWeight.w500,
                  ),
                ),
              ],
            ),
          ),
        ),
        if (trailing != null) ...[const Spacer(), Flexible(child: trailing!)],
      ],
    );
  }
}
