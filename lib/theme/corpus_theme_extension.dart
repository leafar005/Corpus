import 'dart:ui' show lerpDouble;
import 'package:flutter/material.dart';

/// Semantic design tokens that extend [ThemeData] with values not covered
/// by Material's built-in component themes.
///
/// Access from any widget:
/// ```dart
/// final ext = CorpusThemeExtension.of(context);
/// ```
@immutable
class CorpusThemeExtension extends ThemeExtension<CorpusThemeExtension> {
  final double heroFontSize;
  final double borderRadiusSmall;
  final double borderRadiusMedium;
  final double borderRadiusLarge;

  const CorpusThemeExtension({
    this.heroFontSize = 48,
    this.borderRadiusSmall = 8,
    this.borderRadiusMedium = 12,
    this.borderRadiusLarge = 16,
  });

  static CorpusThemeExtension of(BuildContext context) {
    return Theme.of(context).extension<CorpusThemeExtension>() ??
        const CorpusThemeExtension();
  }

  // ── Convenience getters ──────────────────────────────────────────────────

  BorderRadius get radiusSmall => BorderRadius.circular(borderRadiusSmall);
  BorderRadius get radiusMedium => BorderRadius.circular(borderRadiusMedium);
  BorderRadius get radiusLarge => BorderRadius.circular(borderRadiusLarge);

  // ── ThemeExtension contract ──────────────────────────────────────────────

  @override
  CorpusThemeExtension copyWith({
    double? heroFontSize,
    double? borderRadiusSmall,
    double? borderRadiusMedium,
    double? borderRadiusLarge,
  }) {
    return CorpusThemeExtension(
      heroFontSize: heroFontSize ?? this.heroFontSize,
      borderRadiusSmall: borderRadiusSmall ?? this.borderRadiusSmall,
      borderRadiusMedium: borderRadiusMedium ?? this.borderRadiusMedium,
      borderRadiusLarge: borderRadiusLarge ?? this.borderRadiusLarge,
    );
  }

  @override
  CorpusThemeExtension lerp(covariant CorpusThemeExtension? other, double t) {
    if (other == null) return this;
    return CorpusThemeExtension(
      heroFontSize: lerpDouble(heroFontSize, other.heroFontSize, t)!,
      borderRadiusSmall: lerpDouble(
        borderRadiusSmall,
        other.borderRadiusSmall,
        t,
      )!,
      borderRadiusMedium: lerpDouble(
        borderRadiusMedium,
        other.borderRadiusMedium,
        t,
      )!,
      borderRadiusLarge: lerpDouble(
        borderRadiusLarge,
        other.borderRadiusLarge,
        t,
      )!,
    );
  }
}
