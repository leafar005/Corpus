import 'package:flutter/material.dart';
import 'package:corpus/routes/corpus_router.dart';
import 'package:corpus/widgets/corpus_user_avatar.dart';
import '../theme/corpus_theme_extension.dart';

class CoopBadge extends StatelessWidget {
  final String username;
  final String? avatarUrl;
  final double size;
  final String? status;
  final String? userId;

  const CoopBadge({
    super.key,
    required this.username,
    this.avatarUrl,
    this.size = 24.0,
    this.status,
    this.userId,
  });

  @override
  Widget build(BuildContext context) {
    final cs = Theme.of(context).colorScheme;
    final ext = CorpusThemeExtension.of(context);
    final text = status == 'playing'
        ? 'Jugando con @$username'
        : 'Jugado con @$username';

    return InkWell(
      borderRadius: ext.radiusLarge,
      onTap: userId != null ? () => context.pushProfile(userId: userId!) : null,
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
        decoration: BoxDecoration(
          color: cs.primaryContainer.withValues(alpha: 0.6),
          borderRadius: ext.radiusLarge,
          border: Border.all(color: cs.primary.withValues(alpha: 0.3)),
        ),
        child: Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            CorpusUserAvatar(
              url: avatarUrl,
              radius: size / 2,
              backgroundColor: cs.surfaceContainerHighest,
              fallbackIconSize: size * 0.6,
              fallbackIconColor: cs.onSurfaceVariant,
            ),
            const SizedBox(width: 8),
            Flexible(
              child: Text(
                text,
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: TextStyle(
                  fontSize: 12,
                  fontWeight: FontWeight.w600,
                  color: cs.onPrimaryContainer,
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}
