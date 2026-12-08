import 'package:flutter/material.dart';
import 'package:corpus/widgets/corpus_tabler_icon.dart';
import 'package:corpus/widgets/corpus_icon_kind.dart';

import '../../theme/corpus_theme_extension.dart';
import '../../theme/corpus_typography.dart';
import '../p5r_dynamic_frame.dart';
import 'corpus_pointer.dart';

enum CorpusChipVariant { choice, filter, action }

/// Pack-aware chip for filters, status tags and quick actions.
class CorpusChip extends StatelessWidget {
  final String label;
  final bool selected;
  final VoidCallback? onTap;
  final CorpusChipVariant variant;
  final CorpusIconKind? icon;
  final bool showCheckmark;

  const CorpusChip({
    super.key,
    required this.label,
    this.selected = false,
    this.onTap,
    this.variant = CorpusChipVariant.choice,
    this.icon,
    this.showCheckmark = true,
  });

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final ext = CorpusThemeExtension.of(context);
    final cs = theme.colorScheme;
    final enabled = onTap != null;
    final disabledAlpha = enabled ? 1.0 : 0.45;

    final baseBg = switch (variant) {
      CorpusChipVariant.action => cs.surfaceContainerHighest,
      CorpusChipVariant.filter => selected ? cs.primary : cs.surface,
      CorpusChipVariant.choice =>
        selected ? cs.primary : cs.surfaceContainerHighest,
    };

    final baseFg = switch (variant) {
      CorpusChipVariant.action => cs.onSurface,
      CorpusChipVariant.filter => selected ? cs.onPrimary : cs.onSurface,
      CorpusChipVariant.choice => selected ? cs.onPrimary : cs.onSurface,
    };

    final bg = baseBg.withValues(alpha: baseBg.a * disabledAlpha);
    final fg = baseFg.withValues(alpha: baseFg.a * disabledAlpha);

    final border = (selected && variant != CorpusChipVariant.action
            ? cs.primary
            : cs.outlineVariant.withValues(alpha: 0.5))
        .withValues(alpha: enabled ? 1.0 : 0.45);

    final content = Row(
      mainAxisSize: MainAxisSize.min,
      children: [
        if (icon != null) ...[
          CorpusTablerIcon(icon!, size: 16, color: fg),
          const SizedBox(width: 6),
        ],
        if (selected &&
            showCheckmark &&
            variant == CorpusChipVariant.filter) ...[
          CorpusTablerIcon(CorpusIconKind.check, size: 14, color: fg),
          const SizedBox(width: 4),
        ],
        Text(
          label,
          style: CorpusTypography.display(
            context,
            ext,
            fontSize: 13,
            fontWeight: selected ? FontWeight.w600 : FontWeight.w500,
            color: fg,
          ),
        ),
      ],
    );

    const padding = EdgeInsets.symmetric(horizontal: 14, vertical: 8);
    final borderRadius = ext.useDynamicFrames
        ? ext.radiusSmall
        : BorderRadius.circular(999);

    Widget chip;
    if (ext.useDynamicFrames) {
      chip = P5rDynamicFrame(
        backgroundColor: bg,
        padding: padding,
        borderColor: border,
        borderWidth: 1.5,
        child: content,
      );
    } else {
      chip = DecoratedBox(
        decoration: BoxDecoration(
          color: bg,
          borderRadius: borderRadius,
          border: Border.all(color: border, width: 1),
        ),
        child: Padding(padding: padding, child: content),
      );
    }

    return Semantics(
      button: enabled,
      enabled: enabled,
      selected: selected,
      label: label,
      child: CorpusPointer(
        enabled: enabled,
        child: GestureDetector(
          onTap: onTap,
          behavior: HitTestBehavior.opaque,
          child: chip,
        ),
      ),
    );
  }
}
