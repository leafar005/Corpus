import 'dart:async';
import 'package:flutter/material.dart';
import 'package:corpus/globals.dart';
import '../../models/models.dart';
import '../../services/igdb_service.dart';
import 'package:corpus/routes/corpus_router.dart';
import '../../theme/corpus_theme_extension.dart';
import '../../widgets/corpus_section_title.dart';
import '../../widgets/design/corpus_card.dart';
import '../../widgets/p5r_dynamic_frame.dart';
import '../../widgets/corpus_network_image.dart';
import '../../state/session_state.dart';

class AnticipatedGamesSection extends StatefulWidget {
  final List<dynamic> games;
  final String countdownStyle;
  final String title;
  final bool? enableAutoTick;

  const AnticipatedGamesSection({
    super.key,
    required this.games,
    this.countdownStyle = 'full',
    this.title = 'Juegos más anticipados',
    this.enableAutoTick,
  });

  @override
  State<AnticipatedGamesSection> createState() =>
      _AnticipatedGamesSectionState();
}

class _AnticipatedGamesSectionState extends State<AnticipatedGamesSection> {
  Timer? _timer;
  late final ValueNotifier<DateTime> _nowNotifier = ValueNotifier<DateTime>(
    DateTime.now(),
  );
  final PageController _pageController = PageController();
  final ValueNotifier<int> _currentPage = ValueNotifier(0);

  @override
  void initState() {
    super.initState();
    final shouldTick =
        widget.enableAutoTick ?? SessionScope.of(context).enablePeriodicAnimations;
    if (shouldTick) {
      _timer = Timer.periodic(const Duration(seconds: 30), (timer) {
        if (!mounted || !TickerMode.valuesOf(context).enabled) return;
        _nowNotifier.value = DateTime.now();
      });
    }
  }

  @override
  void dispose() {
    _timer?.cancel();
    _nowNotifier.dispose();
    _pageController.dispose();
    _currentPage.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    if (widget.games.isEmpty) return const SizedBox.shrink();

    final isDesktop = MediaQuery.sizeOf(context).width > kDesktopBreakpoint;

    return Padding(
      padding: const EdgeInsets.symmetric(horizontal: 16.0, vertical: 24.0),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          CorpusSectionTitle(widget.title),
          const SizedBox(height: 8),
          if (isDesktop)
            LayoutBuilder(
              builder: (context, constraints) {
                const spacing = 16.0;
                final itemWidth = (constraints.maxWidth - spacing) / 2;
                final itemHeight = itemWidth / 2.5;
                return Wrap(
                  spacing: spacing,
                  runSpacing: spacing,
                  children: [
                    for (final game in widget.games)
                      SizedBox(
                        width: itemWidth,
                        height: itemHeight,
                        child: _buildGameCard(game),
                      ),
                  ],
                );
              },
            )
          else
            Column(
              children: [
                SizedBox(
                  height: 240,
                  child: PageView.builder(
                    controller: _pageController,
                    itemCount: widget.games.length,
                    onPageChanged: (index) {
                      _currentPage.value = index;
                    },
                    itemBuilder: (context, index) {
                      return Padding(
                        padding: const EdgeInsets.symmetric(horizontal: 4.0),
                        child: _buildGameCard(widget.games[index]),
                      );
                    },
                  ),
                ),
                if (widget.games.length > 1)
                  Padding(
                    padding: const EdgeInsets.only(top: 16.0),
                    child: Center(
                      child: ValueListenableBuilder<int>(
                        valueListenable: _currentPage,
                        builder: (context, currentPage, child) {
                          return Row(
                            mainAxisSize: MainAxisSize.min,
                            children: List.generate(
                              widget.games.length,
                              (index) => Container(
                                width: 8,
                                height: 8,
                                margin: const EdgeInsets.symmetric(
                                  horizontal: 4,
                                ),
                                decoration: BoxDecoration(
                                  shape: BoxShape.circle,
                                  color: currentPage == index
                                      ? Theme.of(context).colorScheme.primary
                                      : Theme.of(context).colorScheme.onSurface
                                            .withValues(alpha: 0.2),
                                ),
                              ),
                            ),
                          );
                        },
                      ),
                    ),
                  ),
              ],
            ),
        ],
      ),
    );
  }

  Widget _buildGameCard(dynamic rawGame) {
    final game = rawGame is Map
        ? Map<String, dynamic>.from(rawGame)
        : const <String, dynamic>{};
    return _AnticipatedGameCard(
      game: game,
      countdownStyle: widget.countdownStyle,
      nowListenable: _nowNotifier,
    );
  }
}

class _AnticipatedGameCard extends StatefulWidget {
  const _AnticipatedGameCard({
    required this.game,
    required this.countdownStyle,
    required this.nowListenable,
  });

  final Map<String, dynamic> game;
  final String countdownStyle;
  final ValueNotifier<DateTime> nowListenable;

  @override
  State<_AnticipatedGameCard> createState() => _AnticipatedGameCardState();
}

class _AnticipatedGameCardState extends State<_AnticipatedGameCard> {
  bool _isHovered = false;

  @override
  Widget build(BuildContext context) {
    final game = widget.game;
    final title = game['name']?.toString() ?? 'Desconocido';
    final releaseTimestamp = (game['first_release_date'] as num?)?.toInt();
    final releaseDate = releaseTimestamp != null
        ? DateTime.fromMillisecondsSinceEpoch(releaseTimestamp * 1000)
        : null;
    final dateStr = releaseDate != null
        ? '${releaseDate.day.toString().padLeft(2, '0')}/${releaseDate.month.toString().padLeft(2, '0')}/${releaseDate.year}'
        : 'Fecha por confirmar';

    String backgroundUrl = '';
    final rawArtworks = game['artworks'];
    final rawCover = game['cover'];
    if (rawArtworks is List && rawArtworks.isNotEmpty) {
      final first = rawArtworks.first;
      if (first is Map) {
        backgroundUrl = IGDBService.getScreenshotUrl(
          first['image_id']?.toString(),
        );
      }
    } else if (rawCover is Map) {
      backgroundUrl = IGDBService.getCoverUrl(rawCover['image_id']?.toString());
    }

    final gameId = (game['id'] as num?)?.toInt();

    return MouseRegion(
      onEnter: (_) => setState(() => _isHovered = true),
      onExit: (_) => setState(() => _isHovered = false),
      cursor: SystemMouseCursors.click,
      child: AnimatedScale(
        scale: _isHovered ? 1.03 : 1.0,
        duration: const Duration(milliseconds: 200),
        curve: Curves.easeOutCubic,
        child: GestureDetector(
          onTap: () {
            if (gameId != null) {
              context.pushGameDetails(
                Game.fromMap({'igdb_id': gameId, 'title': title}),
              );
            }
          },
          child: CorpusCard(
            bordered: true,
            padding: EdgeInsets.zero,
            color: const Color(0xFF0A0A0A),
            child: Stack(
              fit: StackFit.expand,
              children: [
                if (backgroundUrl.isNotEmpty)
                  Positioned.fill(
                    child: Stack(
                      fit: StackFit.expand,
                      children: [
                        CorpusNetworkImage(
                          url: backgroundUrl,
                          cacheWidth: 640,
                          fit: BoxFit.cover,
                        ),
                        ColoredBox(
                          color: Colors.black.withValues(alpha: 0.55),
                        ),
                      ],
                    ),
                  ),
                Padding(
                  padding: const EdgeInsets.all(20),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        title,
                        style: const TextStyle(
                          fontSize: 24,
                          fontWeight: FontWeight.bold,
                          color: Colors.white,
                        ),
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                      ),
                      const SizedBox(height: 4),
                      Text(
                        dateStr,
                        style: const TextStyle(
                          fontSize: 14,
                          color: Colors.white,
                          fontWeight: FontWeight.w500,
                        ),
                      ),
                      const Spacer(),
                      ValueListenableBuilder<DateTime>(
                        valueListenable: widget.nowListenable,
                        builder: (context, now, _) {
                          String days = '00';
                          String hours = '00';
                          String minutes = '00';
                          if (releaseDate != null) {
                            final difference = releaseDate.difference(now);
                            if (!difference.isNegative) {
                              days = difference.inDays.toString().padLeft(2, '0');
                              hours =
                                  (difference.inHours % 24).toString().padLeft(2, '0');
                              minutes = (difference.inMinutes % 60)
                                  .toString()
                                  .padLeft(2, '0');
                            }
                          }
                          if (widget.countdownStyle == 'days_only') {
                            return Row(
                              children: [
                                _buildCountdownSection(
                                  context,
                                  days,
                                  'DÍAS RESTANTES',
                                ),
                              ],
                            );
                          }
                          return Row(
                            children: [
                              _buildCountdownSection(context, days, 'DAYS'),
                              const Padding(
                                padding: EdgeInsets.symmetric(horizontal: 8),
                                child: Text(
                                  '|',
                                  style: TextStyle(
                                    color: Colors.white54,
                                    fontSize: 32,
                                    fontWeight: FontWeight.w300,
                                  ),
                                ),
                              ),
                              _buildCountdownSection(context, hours, 'HOURS'),
                              const Padding(
                                padding: EdgeInsets.symmetric(horizontal: 8),
                                child: Text(
                                  '|',
                                  style: TextStyle(
                                    color: Colors.white54,
                                    fontSize: 32,
                                    fontWeight: FontWeight.w300,
                                  ),
                                ),
                              ),
                              _buildCountdownSection(
                                context,
                                minutes,
                                'MINUTES',
                              ),
                            ],
                          );
                        },
                      ),
                    ],
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }

  Widget _buildCountdownSection(
    BuildContext context,
    String value,
    String label,
  ) {
    return Column(
      mainAxisSize: MainAxisSize.min,
      children: [
        Row(
          children: value
              .split('')
              .map((char) => _buildDigitBox(context, char))
              .toList(),
        ),
        const SizedBox(height: 8),
        Text(
          label,
          style: const TextStyle(
            fontSize: 10,
            color: Colors.white70,
            fontWeight: FontWeight.bold,
          ),
        ),
      ],
    );
  }

  Widget _buildDigitBox(BuildContext context, String digit) {
    final isP5r = CorpusThemeExtension.of(context).useDynamicFrames;

    if (isP5r) {
      return Padding(
        padding: const EdgeInsets.symmetric(horizontal: 2),
        child: P5rDynamicFrame(
          backgroundColor: Colors.black,
          borderColor: Colors.white,
          borderWidth: 1,
          padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 6),
          child: Text(
            digit,
            style: const TextStyle(
              fontSize: 22,
              height: 1.0,
              fontWeight: FontWeight.bold,
              color: Colors.white,
            ),
          ),
        ),
      );
    }

    return Container(
      margin: const EdgeInsets.symmetric(horizontal: 2),
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 6),
      decoration: BoxDecoration(
        color: Colors.white.withValues(alpha: 0.15),
        borderRadius: BorderRadius.circular(6),
        border: Border.all(color: Colors.white.withValues(alpha: 0.05)),
      ),
      child: Text(
        digit,
        style: const TextStyle(
          fontSize: 24,
          height: 1.0,
          fontWeight: FontWeight.w300,
          color: Colors.white,
        ),
      ),
    );
  }
}
