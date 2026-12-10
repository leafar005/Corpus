import 'package:flutter/material.dart';

import '../../theme/corpus_theme_extension.dart';

/// Surface container for grouped content.
class CorpusCard extends StatelessWidget {
  final Widget child;
  final EdgeInsetsGeometry? padding;
  final EdgeInsetsGeometry? margin;
  final VoidCallback? onTap;
  final Color? color;
  final bool bordered;

  const CorpusCard({
    super.key,
    required this.child,
    this.padding,
    this.margin,
    this.onTap,
    this.color,
    this.bordered = false,
  });

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final ext = CorpusThemeExtension.of(context);
    final cs = theme.colorScheme;
    final edgePadding = padding ?? const EdgeInsets.all(16);

    Widget content;
    if (bordered) {
      final inner = InkWell(
        onTap: onTap,
        borderRadius: ext.radiusLarge,
        child: Container(
          padding: edgePadding,
          foregroundDecoration: BoxDecoration(
            borderRadius: ext.radiusLarge,
            border: Border.all(color: cs.primary.withValues(alpha: 0.3)),
          ),
          child: child,
        ),
      );
      content = Material(
        color: color ?? cs.surface,
        borderRadius: ext.radiusLarge,
        clipBehavior: Clip.antiAlias,
        child: onTap != null
            ? inner
            : Container(
                padding: edgePadding,
                foregroundDecoration: BoxDecoration(
                  borderRadius: ext.radiusLarge,
                  border: Border.all(color: cs.primary.withValues(alpha: 0.3)),
                ),
                child: child,
              ),
      );
    } else {
      final paddedChild = Padding(padding: edgePadding, child: child);
      content = Material(
        color: color ?? cs.surface,
        elevation: theme.cardTheme.elevation ?? 2,
        shadowColor: theme.cardTheme.shadowColor,
        borderRadius: ext.radiusMedium,
        clipBehavior: Clip.antiAlias,
        child: onTap != null
            ? InkWell(
                onTap: onTap,
                borderRadius: ext.radiusMedium,
                child: paddedChild,
              )
            : paddedChild,
      );
    }

    if (margin != null) {
      content = Padding(padding: margin!, child: content);
    }
    return content;
  }
}
