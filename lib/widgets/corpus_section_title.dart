import 'package:flutter/material.dart';

import '../globals.dart';
import '../theme/corpus_theme_extension.dart';
import '../theme/corpus_typography.dart';
import '../utils/game_title_utils.dart';
import 'typewriter_text.dart';

/// Single-line title for app bars and collapsed headers.
class CorpusScreenTitle extends StatelessWidget {
  final String text;
  final bool abbreviateIfLong;
  final double baseFontSize;
  final Color? color;

  const CorpusScreenTitle(
    this.text, {
    super.key,
    this.abbreviateIfLong = false,
    this.baseFontSize = 18,
    this.color,
  });

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final titleStyle = theme.appBarTheme.titleTextStyle;
    final resolvedColor =
        color ?? titleStyle?.color ?? theme.colorScheme.onSurface;
    final bool isDesktop = MediaQuery.sizeOf(context).width > kDesktopBreakpoint;

    final displayText = (abbreviateIfLong && !isDesktop)
        ? abbreviateGameTitleIfNeeded(text)
        : text;

    return Text(
      displayText,
      style:
          titleStyle ??
          TextStyle(
            fontSize: baseFontSize,
            fontWeight: FontWeight.bold,
            color: resolvedColor,
          ),
      maxLines: 1,
      overflow: TextOverflow.ellipsis,
    );
  }
}

/// Standard section heading.
class CorpusSectionTitle extends StatelessWidget {
  final String text;
  final double? fontSize;

  const CorpusSectionTitle(this.text, {super.key, this.fontSize});

  @override
  Widget build(BuildContext context) {
    return Text(
      text,
      style: CorpusTypography.display(
        context,
        fontSize: fontSize ?? 20,
        fontWeight: FontWeight.w600,
      ),
    );
  }
}

/// Hero greeting title (e.g. "Bienvenido," + username).
class CorpusHeroTitle extends StatelessWidget {
  final String prefix;
  final String highlight;
  final bool animated;
  final bool instant;
  final Color? prefixColor;
  final VoidCallback? onAnimationComplete;

  const CorpusHeroTitle({
    super.key,
    required this.prefix,
    required this.highlight,
    this.animated = false,
    this.instant = false,
    this.prefixColor,
    this.onAnimationComplete,
  });

  @override
  Widget build(BuildContext context) {
    final ext = CorpusThemeExtension.of(context);
    final theme = Theme.of(context);
    final size = MediaQuery.sizeOf(context);
    final isPortrait = size.height > size.width;
    final baseSize = isPortrait ? ext.heroFontSize * 0.85 : ext.heroFontSize;
    final primary = theme.primaryColor;
    final resolvedPrefixColor = prefixColor ?? theme.colorScheme.onSurface;

    final baseStyle = CorpusTypography.display(
      context,
      fontSize: baseSize,
      fontWeight: FontWeight.w500,
      height: 1.2,
    );

    if (animated) {
      return TypewriterText(
        instant: instant,
        onComplete: onAnimationComplete,
        style: baseStyle,
        spans: [
          TextSpan(
            text: '$prefix\n',
            style: baseStyle.copyWith(color: resolvedPrefixColor),
          ),
          TextSpan(
            text: highlight,
            style: baseStyle.copyWith(
              color: primary,
              fontWeight: FontWeight.w600,
            ),
          ),
        ],
      );
    }

    return RichText(
      text: TextSpan(
        style: baseStyle,
        children: [
          TextSpan(
            text: '$prefix\n',
            style: baseStyle.copyWith(color: resolvedPrefixColor),
          ),
          TextSpan(
            text: highlight,
            style: baseStyle.copyWith(
              color: primary,
              fontWeight: FontWeight.w600,
            ),
          ),
        ],
      ),
    );
  }
}
