import 'dart:math';

import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:corpus/routes/corpus_router.dart';
import 'package:corpus/widgets/corpus_icon_kind.dart';

import '../../models/models.dart';
import '../../services/igdb_service.dart';
import '../../theme/corpus_theme_extension.dart';
import '../../theme/corpus_typography.dart';
import '../../widgets/corpus_network_image.dart';
import '../../widgets/corpus_section_title.dart';
import '../../widgets/design/corpus_button.dart';
import '../../widgets/guest_login_prompt.dart';
import '../../widgets/typewriter_text.dart';
import 'widgets/hero_backdrop_carousel.dart';

export 'widgets/hero_backdrop_carousel.dart'
    show kHeroAutoCrossFadeDuration, kHeroManualCrossFadeDuration;

class HeroShowcase extends StatefulWidget {
  final List<Map<String, dynamic>> playingGames;
  final String userName;
  final Duration switchDuration;
  final bool? enableAutoPlay;
  final ValueListenable<bool>? pauseAnimationsListenable;
  @visibleForTesting
  final bool? debugForceWebImage;

  const HeroShowcase({
    super.key,
    required this.playingGames,
    required this.userName,
    this.switchDuration = const Duration(seconds: 10),
    this.enableAutoPlay,
    this.pauseAnimationsListenable,
    this.debugForceWebImage,
  });

  static Duration get defaultSwitchDuration =>
      kIsWeb ? const Duration(seconds: 15) : const Duration(seconds: 10);

  @visibleForTesting
  static Size resolveHeroCoverSize(BoxConstraints constraints) {
    const double coverAspect = 240.0 / 340.0;
    final isPortrait = constraints.maxHeight > constraints.maxWidth;
    if (isPortrait) {
      final width = (constraints.maxWidth * 0.38).clamp(96.0, 220.0);
      return Size(width, width / coverAspect);
    }
    final availableColumnWidth =
        ((constraints.maxWidth - 96.0) * (2.0 / 5.0)).clamp(96.0, double.infinity);
    final availableHeight =
        (constraints.maxHeight - 64.0).clamp(120.0, double.infinity);
    final width = min(
      240.0,
      min(availableColumnWidth, availableHeight * coverAspect),
    );
    return Size(width, width / coverAspect);
  }

  @override
  State<HeroShowcase> createState() => _HeroShowcaseState();
}

class _HeroShowcaseState extends State<HeroShowcase> {
  static const List<String> _prefixes = [
    '¿Qué tal con ',
    '¿Cómo llevas ',
    '¿Queda mucho de ',
    '¿Te está molando ',
    '¿Por dónde vas en ',
  ];

  final Random _random = Random();
  late final String _randomPrefix;
  bool _titleTyped = false;
  final Map<Object?, String?> _selectedScreenshots = {};

  @override
  void initState() {
    super.initState();
    _randomPrefix = _prefixes[_random.nextInt(_prefixes.length)];
  }

  static Object? _gameIdentity(Map<String, dynamic> game) =>
      game['id'] ?? game['igdb_id'] ?? game['game_id'] ?? game['title'];

  String? _screenshotForGame(Map<String, dynamic> game) {
    final key = _gameIdentity(game);
    return _selectedScreenshots.putIfAbsent(key, () {
      final raw = game['screenshots_list'];
      final screenshots = raw is List
          ? raw.whereType<String>().toList()
          : const <String>[];
      if (screenshots.isEmpty) return null;
      return screenshots[_random.nextInt(screenshots.length)];
    });
  }

  void _navigateToGameDetails(
    Map<String, dynamic> gameData,
    String coverUrl,
    bool autoOpenReview,
  ) {
    final cleanData = Map<String, dynamic>.from(gameData);
    cleanData['cover_url'] = coverUrl;

    final releaseTs = (gameData['first_release_date'] as num?)?.toInt();
    if (releaseTs != null) {
      cleanData['release_date'] = DateTime.fromMillisecondsSinceEpoch(
        releaseTs * 1000,
      ).toIso8601String();
    }

    if (gameData['genres'] != null && gameData['genres'] is List) {
      cleanData['genres'] = (gameData['genres'] as List)
          .map((g) => g is Map ? g['name'] : g)
          .toList();
    } else if (gameData['genres'] == null) {
      cleanData['genres'] = [];
    }

    context.openGameDetailsAdaptive(
      Game.fromMap(cleanData),
      autoOpenReview: autoOpenReview,
    );
  }

  @override
  Widget build(BuildContext context) {
    return HeroBackdropCarousel(
      itemCount: widget.playingGames.length,
      switchDuration: widget.switchDuration,
      enableAutoPlay: widget.enableAutoPlay,
      pauseAnimationsListenable: widget.pauseAnimationsListenable,
      enableTapNavigation: true,
      showProgressBars: true,
      itemIdentityBuilder: (index) =>
          _gameIdentity(widget.playingGames[index]),
      imageProviderBuilder: (index) {
        final url = _screenshotForGame(widget.playingGames[index]);
        return url != null ? NetworkImage(url) : null;
      },
      overlayBuilder: (context, activeIndex) {
        final current = widget.playingGames[activeIndex];
        final rawGames = current['games'];
        final Map<String, dynamic> gameData = rawGames is Map
            ? Map<String, dynamic>.from(rawGames)
            : const <String, dynamic>{};
        final coverUrl = gameData['cover_url']?.toString() ?? '';
        final title = gameData['title']?.toString() ?? 'Desconocido';

        return LayoutBuilder(
          builder: (context, constraints) {
            final isPortrait = constraints.maxHeight > constraints.maxWidth;

            final textSection = SingleChildScrollView(
              child: Column(
                mainAxisAlignment: MainAxisAlignment.start,
                crossAxisAlignment: CrossAxisAlignment.start,
                mainAxisSize: MainAxisSize.min,
                children: [
                  CorpusHeroTitle(
                    prefix: 'Bienvenido,',
                    highlight: widget.userName,
                    animated: true,
                    instant: _titleTyped,
                    prefixColor: Colors.white,
                    onAnimationComplete: () {
                      if (!_titleTyped && mounted) {
                        setState(() => _titleTyped = true);
                      }
                    },
                  ),
                  const SizedBox(height: 16),
                  SizedBox(
                    height: isPortrait ? 56 : null,
                    child: Align(
                      alignment: Alignment.topLeft,
                      child: MouseRegion(
                        cursor: SystemMouseCursors.click,
                        child: GestureDetector(
                          onTap: () => _navigateToGameDetails(
                            gameData,
                            coverUrl,
                            false,
                          ),
                          child: TypewriterText(
                            baseCharDuration: const Duration(milliseconds: 15),
                            instant: false,
                            maxLines: 2,
                            overflow: TextOverflow.ellipsis,
                            style: CorpusTypography.fromTheme(
                              context,
                              fontSize: isPortrait ? 22 : 24,
                              fontWeight: FontWeight.w500,
                            ),
                            spans: [
                              TextSpan(
                                text: _randomPrefix,
                                style: CorpusTypography.fromTheme(
                                  context,
                                  fontSize: isPortrait ? 22 : 24,
                                  fontWeight: FontWeight.w500,
                                  color: Colors.white70,
                                ),
                              ),
                              TextSpan(
                                text: title,
                                style: CorpusTypography.fromTheme(
                                  context,
                                  fontSize: isPortrait ? 22 : 24,
                                  fontWeight: FontWeight.bold,
                                  color: Theme.of(context).primaryColor,
                                ),
                              ),
                              TextSpan(
                                text: '?',
                                style: CorpusTypography.fromTheme(
                                  context,
                                  fontSize: isPortrait ? 22 : 24,
                                  fontWeight: FontWeight.w500,
                                  color: Colors.white70,
                                ),
                              ),
                            ],
                          ),
                        ),
                      ),
                    ),
                  ),
                  const SizedBox(height: 24),
                  CorpusButton(
                    onPressed: () =>
                        _navigateToGameDetails(gameData, coverUrl, true),
                    icon: CorpusIconKind.edit,
                    label: 'Editar reseña',
                  ),
                ],
              ),
            );

            final coverSize = HeroShowcase.resolveHeroCoverSize(constraints);
            final displayCoverUrl = IGDBService.getHighResCoverUrl(coverUrl);

            final coverSection = AnimatedSwitcher(
              duration: const Duration(milliseconds: 600),
              layoutBuilder: (currentChild, previousChildren) {
                return Stack(
                  alignment: isPortrait
                      ? Alignment.bottomRight
                      : Alignment.centerRight,
                  children: <Widget>[
                    ...previousChildren,
                    ?currentChild,
                  ],
                );
              },
              child: _HoverableHeroCover(
                key: ValueKey('${_gameIdentity(current)}|$coverUrl'),
                coverUrl: displayCoverUrl,
                width: coverSize.width,
                height: coverSize.height,
                debugForceWebImage: widget.debugForceWebImage,
                onTap: () => _navigateToGameDetails(gameData, coverUrl, false),
              ),
            );

            return HeroResponsiveLayout(
              textSection: textSection,
              trailingSection: coverSection,
              portraitTopFactor: 0.12,
              portraitMaxHeightFactor: 0.88,
            );
          },
        );
      },
    );
  }
}

class _HoverableHeroCover extends StatefulWidget {
  final String coverUrl;
  final double width;
  final double height;
  final bool? debugForceWebImage;
  final VoidCallback onTap;

  const _HoverableHeroCover({
    super.key,
    required this.coverUrl,
    required this.width,
    required this.height,
    this.debugForceWebImage,
    required this.onTap,
  });

  @override
  State<_HoverableHeroCover> createState() => _HoverableHeroCoverState();
}

class _HoverableHeroCoverState extends State<_HoverableHeroCover> {
  bool _isHovering = false;

  @override
  Widget build(BuildContext context) {
    final dpr = MediaQuery.devicePixelRatioOf(context);
    final targetCacheWidth =
        (widget.width * max(dpr, 2.0) * 1.05).round().clamp(528, 1056);

    return SizedBox(
      width: widget.width,
      height: widget.height,
      child: MouseRegion(
        cursor: SystemMouseCursors.click,
        onEnter: (_) => setState(() => _isHovering = true),
        onExit: (_) => setState(() => _isHovering = false),
        child: GestureDetector(
          onTap: widget.onTap,
          child: AnimatedScale(
            scale: _isHovering ? 1.05 : 1.0,
            duration: const Duration(milliseconds: 200),
            curve: Curves.easeOutCubic,
            child: Container(
              width: widget.width,
              height: widget.height,
              decoration: BoxDecoration(
                boxShadow: [
                  BoxShadow(
                    color: Colors.black.withValues(alpha: 0.6),
                    blurRadius: 40,
                    offset: const Offset(0, 20),
                  ),
                ],
              ),
              child: ClipRRect(
                borderRadius: CorpusThemeExtension.of(context).radiusLarge,
                child: widget.coverUrl.isNotEmpty
                    ? CorpusNetworkImage(
                        url: widget.coverUrl,
                        cacheWidth: targetCacheWidth,
                        fit: BoxFit.cover,
                        filterQuality: FilterQuality.medium,
                        // ignore: invalid_use_of_visible_for_testing_member
                        debugForceWebBranch: widget.debugForceWebImage,
                        width: widget.width,
                        height: widget.height,
                        placeholder: SizedBox(
                          width: widget.width,
                          height: widget.height,
                        ),
                      )
                    : Container(
                        width: widget.width,
                        height: widget.height,
                        color: Colors.grey[900],
                        child: const Center(
                          child: Text(
                            'Sin\nCarátula',
                            textAlign: TextAlign.center,
                          ),
                        ),
                      ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}

class GuestHeroShowcase extends StatelessWidget {
  final Duration switchDuration;
  final bool? enableAutoPlay;
  final ValueListenable<bool>? pauseAnimationsListenable;

  const GuestHeroShowcase({
    super.key,
    this.switchDuration = const Duration(seconds: 10),
    this.enableAutoPlay,
    this.pauseAnimationsListenable,
  });

  static Duration get defaultSwitchDuration =>
      kIsWeb ? const Duration(seconds: 15) : const Duration(seconds: 10);

  @override
  Widget build(BuildContext context) {
    return HeroBackdropCarousel(
      itemCount: kHeroFallbackAssetImages.length,
      switchDuration: switchDuration,
      enableAutoPlay: enableAutoPlay,
      pauseAnimationsListenable: pauseAnimationsListenable,
      randomInitialIndex: true,
      imageProviderBuilder: (index) =>
          AssetImage(kHeroFallbackAssetImages[index]),
      overlayBuilder: (context, _) {
        return LayoutBuilder(
          builder: (context, constraints) {
            final isPortrait = constraints.maxHeight > constraints.maxWidth;
            final ext = CorpusThemeExtension.of(context);

            final textSection = SingleChildScrollView(
              child: Column(
                mainAxisAlignment: MainAxisAlignment.start,
                crossAxisAlignment: CrossAxisAlignment.start,
                mainAxisSize: MainAxisSize.min,
                children: [
                  TypewriterText(
                    style: CorpusTypography.display(
                      context,
                      ext,
                      fontSize: isPortrait ? 42 : 48,
                      fontWeight: FontWeight.w500,
                      height: 1.2,
                      color: Colors.white,
                    ),
                    spans: [
                      TextSpan(
                        text: 'Comienza a registrar\ntus juegos ',
                        style: CorpusTypography.display(
                          context,
                          ext,
                          fontSize: isPortrait ? 42 : 48,
                          fontWeight: FontWeight.w500,
                          height: 1.2,
                          color: Colors.white,
                        ),
                      ),
                      TextSpan(
                        text: 'ahora',
                        style: CorpusTypography.display(
                          context,
                          ext,
                          fontSize: isPortrait ? 42 : 48,
                          fontWeight: FontWeight.w600,
                          height: 1.2,
                          color: Theme.of(context).primaryColor,
                        ),
                      ),
                      TextSpan(
                        text: '.',
                        style: CorpusTypography.display(
                          context,
                          ext,
                          fontSize: isPortrait ? 42 : 48,
                          fontWeight: FontWeight.w500,
                          height: 1.2,
                          color: Colors.white,
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 24),
                  CorpusButton(
                    onPressed: () => openLoginScreen(context),
                    icon: CorpusIconKind.login,
                    label: 'Iniciar sesión',
                    padding: const EdgeInsets.symmetric(
                      horizontal: 24,
                      vertical: 12,
                    ),
                  ),
                ],
              ),
            );

            return HeroResponsiveLayout(textSection: textSection);
          },
        );
      },
    );
  }
}

/// Hero para usuario logueado sin juegos en "Jugando".
/// Mismo lenguaje visual que GuestHeroShowcase (carrusel de fondo,
/// crossfade, degradado inferior) pero con mensaje y CTA de "añade
/// tu primer juego" en vez de login.
class EmptyPlayingHero extends StatelessWidget {
  final String userName;
  final VoidCallback onSearchPressed;
  final Duration switchDuration;
  final bool? enableAutoPlay;
  final ValueListenable<bool>? pauseAnimationsListenable;

  const EmptyPlayingHero({
    super.key,
    required this.userName,
    required this.onSearchPressed,
    this.switchDuration = const Duration(seconds: 10),
    this.enableAutoPlay,
    this.pauseAnimationsListenable,
  });

  static Duration get defaultSwitchDuration =>
      kIsWeb ? const Duration(seconds: 15) : const Duration(seconds: 10);

  @override
  Widget build(BuildContext context) {
    final images = kHeroFallbackAssetImages.take(7).toList();
    return HeroBackdropCarousel(
      itemCount: images.length,
      switchDuration: switchDuration,
      enableAutoPlay: enableAutoPlay,
      pauseAnimationsListenable: pauseAnimationsListenable,
      enableInitialFade: false,
      scrimAlpha: 0.75,
      randomInitialIndex: true,
      imageProviderBuilder: (index) => AssetImage(images[index]),
      overlayBuilder: (context, _) {
        return LayoutBuilder(
          builder: (context, constraints) {
            final isPortrait = constraints.maxHeight > constraints.maxWidth;
            final textSection = SingleChildScrollView(
              child: Column(
                mainAxisAlignment: MainAxisAlignment.start,
                crossAxisAlignment: CrossAxisAlignment.start,
                mainAxisSize: MainAxisSize.min,
                children: [
                  CorpusHeroTitle(
                    prefix: 'Bienvenido,',
                    highlight: userName,
                    prefixColor: Colors.white,
                  ),
                  const SizedBox(height: 16),
                  TypewriterText(
                    baseCharDuration: const Duration(milliseconds: 15),
                    style: CorpusTypography.fromTheme(
                      context,
                      fontSize: isPortrait ? 20 : 22,
                      fontWeight: FontWeight.w500,
                      color: Colors.white70,
                    ),
                    spans: const [TextSpan(text: '¿Qué vas a jugar hoy?')],
                  ),
                  const SizedBox(height: 24),
                  CorpusButton(
                    onPressed: onSearchPressed,
                    icon: CorpusIconKind.search,
                    label: 'Buscar un juego',
                  ),
                ],
              ),
            );

            return HeroResponsiveLayout(textSection: textSection);
          },
        );
      },
    );
  }
}
