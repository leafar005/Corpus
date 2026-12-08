import 'package:flutter/material.dart';

import '../../theme/corpus_theme_extension.dart';
import '../p5r_styled_panel.dart';

/// Surface container that adapts to the active style pack.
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
    if (ext.useDynamicFrames) {
      final padded = P5rStyledPanel(
        margin: margin is EdgeInsets ? margin as EdgeInsets : EdgeInsets.zero,
        backgroundColor:
            color ?? (bordered ? P5rStyledPanel.defaultBackground : cs.surface),
        padding: edgePadding is EdgeInsets
            ? edgePadding
            : const EdgeInsets.all(16),
        child: child,
      );
      if (onTap == null) return padded;
      return Material(
        type: MaterialType.transparency,
        child: InkWell(onTap: onTap, child: padded),
      );
    }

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
