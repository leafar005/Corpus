import 'package:flutter/material.dart';

/// Shared typography for Corpus.
class CorpusTypography {
  CorpusTypography._();

  static const _fontFamilyFallback = ['Syne', 'sans-serif'];

  static TextTheme textThemeFor(String fontFamily, Brightness brightness) {
    final base = ThemeData(brightness: brightness).textTheme;
    final theme = base.apply(fontFamily: fontFamily);
    return _applyFeatures(theme);
  }

  static TextTheme _applyFeatures(TextTheme theme) {
    const features = [
      FontFeature.liningFigures(),
      FontFeature.tabularFigures(),
    ];
    return theme.copyWith(
      displayLarge: theme.displayLarge?.copyWith(
        fontFeatures: features,
        fontFamilyFallback: _fontFamilyFallback,
      ),
      displayMedium: theme.displayMedium?.copyWith(
        fontFeatures: features,
        fontFamilyFallback: _fontFamilyFallback,
      ),
      displaySmall: theme.displaySmall?.copyWith(
        fontFeatures: features,
        fontFamilyFallback: _fontFamilyFallback,
      ),
      headlineLarge: theme.headlineLarge?.copyWith(
        fontFeatures: features,
        fontFamilyFallback: _fontFamilyFallback,
      ),
      headlineMedium: theme.headlineMedium?.copyWith(
        fontFeatures: features,
        fontFamilyFallback: _fontFamilyFallback,
      ),
      headlineSmall: theme.headlineSmall?.copyWith(
        fontFeatures: features,
        fontFamilyFallback: _fontFamilyFallback,
      ),
      titleLarge: theme.titleLarge?.copyWith(
        fontFeatures: features,
        fontFamilyFallback: _fontFamilyFallback,
      ),
      titleMedium: theme.titleMedium?.copyWith(
        fontFeatures: features,
        fontFamilyFallback: _fontFamilyFallback,
      ),
      titleSmall: theme.titleSmall?.copyWith(
        fontFeatures: features,
        fontFamilyFallback: _fontFamilyFallback,
      ),
      bodyLarge: theme.bodyLarge?.copyWith(
        fontFeatures: features,
        fontFamilyFallback: _fontFamilyFallback,
      ),
      bodyMedium: theme.bodyMedium?.copyWith(
        fontFeatures: features,
        fontFamilyFallback: _fontFamilyFallback,
      ),
      bodySmall: theme.bodySmall?.copyWith(
        fontFeatures: features,
        fontFamilyFallback: _fontFamilyFallback,
      ),
      labelLarge: theme.labelLarge?.copyWith(
        fontFeatures: features,
        fontFamilyFallback: _fontFamilyFallback,
      ),
      labelMedium: theme.labelMedium?.copyWith(
        fontFeatures: features,
        fontFamilyFallback: _fontFamilyFallback,
      ),
      labelSmall: theme.labelSmall?.copyWith(
        fontFeatures: features,
        fontFamilyFallback: _fontFamilyFallback,
      ),
    );
  }

  static TextStyle _style({
    required String? fontFamily,
    double? fontSize,
    FontWeight? fontWeight,
    Color? color,
    double? height,
    double? letterSpacing,
  }) {
    return TextStyle(
      fontFamily: fontFamily,
      fontFamilyFallback: _fontFamilyFallback,
      fontSize: fontSize,
      fontWeight: fontWeight,
      color: color,
      height: height,
      letterSpacing: letterSpacing,
      fontFeatures: const [
        FontFeature.liningFigures(),
        FontFeature.tabularFigures(),
      ],
    );
  }

  static TextStyle fromTheme(
    BuildContext context, {
    TextStyle? base,
    double? fontSize,
    FontWeight? fontWeight,
    Color? color,
    double? height,
    double? letterSpacing,
  }) {
    final theme = Theme.of(context);
    final family =
        theme.textTheme.bodyMedium?.fontFamily ??
        theme.textTheme.labelLarge?.fontFamily;
    final resolvedBase =
        base ?? theme.textTheme.bodyMedium ?? const TextStyle();

    return _style(
      fontFamily: family,
      fontSize: fontSize ?? resolvedBase.fontSize,
      fontWeight: fontWeight ?? resolvedBase.fontWeight,
      color: color ?? resolvedBase.color,
      height: height ?? resolvedBase.height,
      letterSpacing: letterSpacing ?? resolvedBase.letterSpacing,
    );
  }

  static TextStyle display(
    BuildContext context, {
    double? fontSize,
    FontWeight? fontWeight,
    Color? color,
    double? height,
    double? letterSpacing,
  }) {
    return fromTheme(
      context,
      fontSize: fontSize,
      fontWeight: fontWeight ?? FontWeight.w500,
      color: color,
      height: height,
      letterSpacing: letterSpacing,
    );
  }
}
