import 'package:flutter/material.dart';
import 'package:corpus/models/models.dart';
import 'package:corpus/routes/corpus_router.dart';
import 'package:corpus/theme/corpus_theme_extension.dart';
import 'package:corpus/utils/format_utils.dart';
import 'package:corpus/utils/igdb_constants.dart';
import 'package:corpus/widgets/corpus_icon_kind.dart';
import 'package:corpus/widgets/corpus_network_image.dart';
import 'package:corpus/widgets/corpus_tabler_icon.dart';
import 'package:corpus/widgets/design/corpus_badge.dart';

class GameCard extends StatefulWidget {
  final Game game;
  final bool isInLibrary;
  final double userRating;
  final VoidCallback onReturn;
  final bool isGrayscale;
  final bool showMetacriticBadge;
  final void Function(Game)? onTap;
  final String? completionType;

  /// Estado del juego en la biblioteca. Permite mostrar insignias para
  /// `playing` (mando) y `abandoned` (X) además de la nota.
  final GameStatus? status;

  const GameCard({
    super.key,
    required this.game,
    this.isInLibrary = false,
    this.userRating = 0.0,
    required this.onReturn,
    this.isGrayscale = false,
    this.showMetacriticBadge = false,
    this.onTap,
    this.completionType,
    this.status,
  });

  @override
  State<GameCard> createState() => _GameCardState();
}

class _GameCardState extends State<GameCard> {
  bool _isHovered = false;

  static const double _defaultCardDecodeWidth = 180.0;

  static const List<double> _grayscaleMatrix = <double>[
    0.2126, 0.7152, 0.0722, 0, 0,
    0.2126, 0.7152, 0.0722, 0, 0,
    0.2126, 0.7152, 0.0722, 0, 0,
    0, 0, 0, 1, 0,
  ];

  Widget _buildPlaceholder(ThemeData theme, ColorScheme cs, String title) =>
      Container(
        color: theme.primaryColorDark,
        padding: const EdgeInsets.all(8.0),
        child: FittedBox(
          fit: BoxFit.scaleDown,
          child: Column(
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              CorpusTablerIcon(
                CorpusIconKind.videogameAsset,
                size: 40,
                color: cs.onPrimary.withValues(alpha: 0.54),
              ),
              const SizedBox(height: 8),
              Text(
                title,
                textAlign: TextAlign.center,
                maxLines: 3,
                overflow: TextOverflow.ellipsis,
                style: TextStyle(
                  fontSize: 12,
                  fontWeight: FontWeight.bold,
                  color: cs.onPrimary.withValues(alpha: 0.54),
                ),
              ),
            ],
          ),
        ),
      );

  Widget _buildCoverImage(
    ThemeData theme,
    ColorScheme cs,
    String coverUrl,
    int cacheWidth,
    String title,
  ) {
    final image = CorpusNetworkImage(
      url: coverUrl,
      fit: BoxFit.cover,
      cacheWidth: cacheWidth,
      placeholder: _buildPlaceholder(theme, cs, title),
    );
    return widget.isGrayscale
        ? ColorFiltered(
            colorFilter: const ColorFilter.matrix(_grayscaleMatrix),
            child: image,
          )
        : image;
  }

  Widget _buildRatingCircle(ColorScheme cs) {
    return Container(
      width: 28,
      height: 28,
      padding: const EdgeInsets.all(2),
      alignment: Alignment.center,
      decoration: BoxDecoration(
        color: cs.onSurface,
        shape: BoxShape.circle,
        border: Border.all(
          color: cs.surface.withValues(alpha: 0.35),
          width: 1,
        ),
      ),
      child: FittedBox(
        fit: BoxFit.scaleDown,
        child: Text(
          formatRating(widget.userRating),
          maxLines: 1,
          softWrap: false,
          style: TextStyle(
            color: cs.surface,
            fontWeight: FontWeight.w700,
            fontSize: 13,
            letterSpacing: -0.5,
            height: 1.0,
          ),
        ),
      ),
    );
  }

  Widget? _buildCategoryBadge(ColorScheme cs, String title) {
    final int? resolved = IgdbConstants.resolveCategory(
      widget.game.resolvedCategory,
      title,
      hasParentGame: widget.game.parentGameId != null,
      hasVersionParent: widget.game.versionParentId != null,
      summary: widget.game.summary,
    );

    if (IgdbConstants.isMainGame(resolved)) {
      return null;
    }

    final String text = IgdbConstants.getCategoryName(resolved!);
    final Color color = IgdbConstants.getCategoryColor(
      resolved,
      themeSecondary: cs.secondary,
    );

    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
      decoration: BoxDecoration(
        color: cs.surface.withValues(alpha: 0.94),
        borderRadius: BorderRadius.circular(100),
        border: Border.all(color: color.withValues(alpha: 0.55)),
      ),
      child: Text(
        text,
        style: TextStyle(
          fontSize: 10,
          color: color,
          fontWeight: FontWeight.bold,
        ),
      ),
    );
  }

  Widget? _buildTopRightBadge(ColorScheme cs) {
    if (!widget.isInLibrary) return null;

    final hasRating = widget.userRating > 0;
    final isPlaying = widget.status == GameStatus.playing;
    final isAbandoned = widget.status == GameStatus.abandoned;
    final isWishlist = widget.status == GameStatus.wishlist;
    final isToPlay = widget.status == GameStatus.toPlay;
    final hasStatusCircle = isPlaying || isAbandoned || isWishlist || isToPlay;

    final ct = widget.completionType;
    // En 'jugando' solo tiene sentido en pausa / infinito; en 'abandonado'
    // no hay subestado. Para el resto se mantiene el comportamiento previo.
    final hasSub = ct != null &&
        ct != 'none' &&
        (isPlaying
            ? (ct == 'on_hold' || ct == 'endless')
            : !(isAbandoned || isWishlist || isToPlay));

    if (!hasRating && !hasStatusCircle && !hasSub) return null;

    // Sin estado dinámico: comportamiento original.
    if (!hasStatusCircle) {
      if (hasRating && hasSub) {
        return _buildPill(
          cs,
          top: _buildRatingCircle(cs),
          items: [_substatusIcon(cs, ct)],
        );
      }
      if (hasRating) return _buildRatingCircle(cs);
      return _buildSubstatusBadge(cs, ct!);
    }

    final statusKind = isPlaying
        ? CorpusIconKind.gamepad
        : isAbandoned
            ? CorpusIconKind.close
            : isWishlist
                ? CorpusIconKind.bookmark
                : CorpusIconKind.schedule;
    final top = hasRating
        ? _buildRatingCircle(cs)
        : _buildDarkStatusCircle(statusKind, 28, 15);
    final items = <Widget>[
      if (hasRating) _buildDarkStatusCircle(statusKind, 20, 12),
      if (hasSub) _substatusIcon(cs, ct),
    ];
    if (items.isEmpty) return top;
    return _buildPill(cs, top: top, items: items);
  }

  Widget _substatusIcon(ColorScheme cs, String type) {
    final (CorpusIconKind icon, Color color) = _getSubstatusConfig(cs, type);
    return CorpusTablerIcon(icon, size: 13, color: color);
  }

  /// Círculo oscuro (a diferencia del blanco de la nota) con un icono.
  Widget _buildDarkStatusCircle(
    CorpusIconKind icon,
    double size,
    double iconSize,
  ) {
    return Container(
      width: size,
      height: size,
      alignment: Alignment.center,
      decoration: BoxDecoration(
        color: const Color(0xFF1B1B1F),
        shape: BoxShape.circle,
        border: Border.all(
          color: Colors.white.withValues(alpha: 0.25),
          width: 1,
        ),
      ),
      child: CorpusTablerIcon(icon, size: iconSize, color: Colors.white),
    );
  }

  /// Círculo superior + píldora vertical debajo con [items].
  Widget _buildPill(
    ColorScheme cs, {
    required Widget top,
    required List<Widget> items,
  }) {
    return SizedBox(
      width: 28,
      child: Stack(
        clipBehavior: Clip.none,
        alignment: Alignment.topCenter,
        children: [
          Positioned(
            top: 4,
            bottom: 0,
            child: Container(
              width: 22,
              decoration: BoxDecoration(
                color: cs.surface.withValues(alpha: 0.92),
                borderRadius: BorderRadius.circular(11),
                border: Border.all(
                  color: cs.outlineVariant.withValues(alpha: 0.4),
                ),
              ),
            ),
          ),
          Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              top,
              for (final item in items) ...[
                const SizedBox(height: 3),
                item,
              ],
              const SizedBox(height: 5),
            ],
          ),
        ],
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final cs = theme.colorScheme;
    final radiusSmall =
        theme.extension<CorpusThemeExtension>()?.radiusSmall ??
        BorderRadius.circular(8);
    final dpr = MediaQuery.devicePixelRatioOf(context);
    final cacheWidth = (_defaultCardDecodeWidth * dpr).round();
    final coverUrl = widget.game.coverUrl?.trim() ?? '';
    final title = widget.game.title;
    final categoryBadge = _buildCategoryBadge(cs, title);
    final topRightBadge = _buildTopRightBadge(cs);

    return Semantics(
      button: true,
      label: title,
      child: RepaintBoundary(
        child: MouseRegion(
          onEnter: (_) => setState(() => _isHovered = true),
          onExit: (_) => setState(() => _isHovered = false),
          child: AnimatedScale(
            scale: _isHovered ? 1.05 : 1.0,
            duration: const Duration(milliseconds: 200),
            curve: Curves.easeOutCubic,
            child: InkWell(
              onTap: () {
                if (widget.onTap != null) {
                  widget.onTap!(widget.game);
                  return;
                }

                context.pushGameDetails(widget.game).then((_) {
                  if (mounted) widget.onReturn();
                });
              },
              borderRadius: radiusSmall,
              child: Stack(
                clipBehavior: Clip.none,
                children: [
                  Positioned.fill(
                    child: Card(
                      clipBehavior: Clip.antiAlias,
                      shape: RoundedRectangleBorder(borderRadius: radiusSmall),
                      elevation: 4,
                      margin: EdgeInsets.zero,
                      child: Stack(
                        fit: StackFit.expand,
                        children: [
                          coverUrl.isNotEmpty
                              ? _buildCoverImage(
                                  theme,
                                  cs,
                                  coverUrl,
                                  cacheWidth,
                                  title,
                                )
                              : _buildPlaceholder(theme, cs, title),
                          if (categoryBadge != null)
                            Positioned(
                              bottom: 6,
                              left: 6,
                              child: categoryBadge,
                            ),
                          if (topRightBadge != null)
                            Positioned(
                              top: 6,
                              right: 6,
                              child: topRightBadge,
                            ),
                          if (widget.game.isSteamOnly)
                            Positioned(
                              top: 6,
                              left: 6,
                              child: Container(
                                padding: const EdgeInsets.all(4),
                                decoration: BoxDecoration(
                                  color: const Color(0xFF171a21)
                                      .withValues(alpha: 0.9),
                                  borderRadius: BorderRadius.circular(4),
                                ),
                                child: Image.asset(
                                  'assets/images/steam.png',
                                  width: 14,
                                  height: 14,
                                  cacheWidth: 28,
                                  cacheHeight: 28,
                                  color: Colors.white,
                                ),
                              ),
                            ),
                        ],
                      ),
                    ),
                  ),
                  if (widget.showMetacriticBadge &&
                      widget.game.metacriticScore != null)
                    Positioned(
                      top: 8,
                      left: 8,
                      child: CorpusBadge.metacritic(
                        widget.game.metacriticScore!,
                      ),
                    ),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }

  (CorpusIconKind, Color) _getSubstatusConfig(ColorScheme cs, String type) {
    return switch (type) {
      'on_hold' => (CorpusIconKind.pause, Colors.orange),
      'endless' => (CorpusIconKind.allInclusive, Colors.teal),
      'story' => (CorpusIconKind.autoStories, cs.primary),
      'story_extras' => (CorpusIconKind.extensionFilled, Colors.purple),
      '100_percent' => (
        CorpusIconKind.emojiEvents,
        const Color(0xFFFFD700),
      ),
      _ => (CorpusIconKind.flag, cs.primary),
    };
  }

  Widget _buildSubstatusBadge(ColorScheme cs, String type) {
    final (CorpusIconKind icon, Color color) = _getSubstatusConfig(cs, type);

    return Container(
      width: 22,
      height: 22,
      alignment: Alignment.center,
      decoration: BoxDecoration(
        color: cs.surface.withValues(alpha: 0.92),
        shape: BoxShape.circle,
        border: Border.all(color: cs.outlineVariant.withValues(alpha: 0.4)),
      ),
      child: CorpusTablerIcon(icon, size: 13, color: color),
    );
  }
}
