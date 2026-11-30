import 'package:corpus/theme/corpus_theme_extension.dart';
import 'package:corpus/widgets/corpus_icon_kind.dart';
import 'package:corpus/widgets/corpus_tabler_icon.dart';
import 'package:flutter/material.dart';

/// Barra inferior de interacciones rápidas (like y comentario) para historias de reseña.
class StoryBottomBar extends StatelessWidget {
  const StoryBottomBar({
    super.key,
    required this.hasLiked,
    required this.likesCount,
    required this.isSubmittingComment,
    required this.commentController,
    required this.commentFocusNode,
    required this.onToggleLike,
    required this.onSubmitComment,
  });

  final bool hasLiked;
  final int likesCount;
  final bool isSubmittingComment;
  final TextEditingController commentController;
  final FocusNode commentFocusNode;
  final VoidCallback onToggleLike;
  final VoidCallback onSubmitComment;

  @override
  Widget build(BuildContext context) {
    final cs = Theme.of(context).colorScheme;
    final ext = CorpusThemeExtension.of(context);

    return Material(
      color: cs.surface.withValues(alpha: 0.92),
      child: Padding(
        padding: EdgeInsets.fromLTRB(
          12,
          8,
          12,
          8 + MediaQuery.of(context).viewInsets.bottom,
        ),
        child: Row(
          children: [
            InkWell(
              onTap: onToggleLike,
              borderRadius: ext.radiusSmall,
              child: Padding(
                padding: const EdgeInsets.only(
                  left: 4,
                  right: 12,
                  top: 8,
                  bottom: 8,
                ),
                child: Row(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    CorpusTablerIcon(
                      hasLiked
                          ? CorpusIconKind.ThumbUp
                          : CorpusIconKind.ThumbUpAltOutlined,
                      size: 22,
                      color: hasLiked ? cs.primary : cs.onSurfaceVariant,
                    ),
                    const SizedBox(width: 6),
                    Text(
                      likesCount > 0 ? likesCount.toString() : '0',
                      style: TextStyle(
                        color: hasLiked ? cs.primary : cs.onSurfaceVariant,
                        fontWeight: hasLiked
                            ? FontWeight.bold
                            : FontWeight.normal,
                      ),
                    ),
                  ],
                ),
              ),
            ),
            Expanded(
              child: TextField(
                controller: commentController,
                focusNode: commentFocusNode,
                textCapitalization: TextCapitalization.sentences,
                maxLength: 500,
                maxLines: 3,
                minLines: 1,
                decoration: InputDecoration(
                  hintText: 'Añadir un comentario...',
                  hintStyle: TextStyle(color: cs.onSurfaceVariant),
                  filled: true,
                  fillColor: cs.surfaceContainerHighest.withValues(alpha: 0.6),
                  border: OutlineInputBorder(
                    borderRadius: ext.radiusMedium,
                    borderSide: BorderSide.none,
                  ),
                  contentPadding: const EdgeInsets.symmetric(
                    horizontal: 14,
                    vertical: 10,
                  ),
                  counterText: '',
                ),
                onSubmitted: (_) => onSubmitComment(),
              ),
            ),
            const SizedBox(width: 8),
            if (isSubmittingComment)
              const SizedBox(
                width: 40,
                height: 40,
                child: Padding(
                  padding: EdgeInsets.all(10),
                  child: CircularProgressIndicator(strokeWidth: 2),
                ),
              )
            else
              IconButton(
                icon: CorpusTablerIcon(CorpusIconKind.Send, color: cs.primary),
                tooltip: 'Enviar',
                onPressed: onSubmitComment,
              ),
          ],
        ),
      ),
    );
  }
}
