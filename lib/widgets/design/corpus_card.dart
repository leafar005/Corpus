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
    final ext = CorpusThemeExtension.of(context);
    final cs = Theme.of(context).colorScheme;
    final edgePadding = padding ?? const EdgeInsets.all(16);

    Widget content;
    if (ext.useDynamicFrames) {
      content = P5rStyledPanel(
        margin: margin is EdgeInsets ? margin as EdgeInsets : EdgeInsets.zero,
        backgroundColor:
            color ?? (bordered ? P5rStyledPanel.defaultBackground : cs.surface),
        padding: edgePadding is EdgeInsets
            ? edgePadding
            : const EdgeInsets.all(16),
        child: child,
      );
    } else if (bordered) {
      content = Container(
        margin: margin,
        padding: edgePadding,
        clipBehavior: Clip.antiAlias,
        decoration: BoxDecoration(
          color: color ?? cs.surface,
          borderRadius: ext.radiusLarge,
        ),
        foregroundDecoration: BoxDecoration(
          borderRadius: ext.radiusLarge,
          border: Border.all(color: cs.primary.withValues(alpha: 0.3)),
        ),
        child: child,
      );
    } else {
      content = Material(
        color: color ?? cs.surface,
        elevation: Theme.of(context).cardTheme.elevation ?? 2,
        shadowColor: Theme.of(context).cardTheme.shadowColor,
        borderRadius: ext.radiusMedium,
        clipBehavior: Clip.antiAlias,
        child: Padding(padding: edgePadding, child: child),
      );
      if (margin != null) {
        content = Padding(padding: margin!, child: content);
      }
    }

    if (onTap != null) {
      content = InkWell(onTap: onTap, child: content);
    }

    return content;
  }
}
