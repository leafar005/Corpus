import 'package:flutter/material.dart';
import 'package:corpus/globals.dart';
import 'package:corpus/models/models.dart';
import 'package:corpus/routes/app_navigation_controller.dart';
import 'package:corpus/state/session_state.dart';
import 'package:corpus/utils/url_utils.dart';
import 'package:corpus/widgets/corpus_icon_kind.dart';
import 'package:corpus/widgets/corpus_section_title.dart';
import 'package:corpus/widgets/corpus_tabler_icon.dart';
import 'package:corpus/widgets/game_card.dart';

class BundleDetailsScreen extends StatefulWidget {
  final Map<String, dynamic> bundleData;

  const BundleDetailsScreen({super.key, required this.bundleData});

  @override
  State<BundleDetailsScreen> createState() => _BundleDetailsScreenState();
}

class _BundleDetailsScreenState extends State<BundleDetailsScreen> {
  late final ScrollController _scrollController;
  final ValueNotifier<bool> _showTitleNotifier = ValueNotifier<bool>(false);

  @override
  void initState() {
    super.initState();
    _scrollController = ScrollController()..addListener(_onScroll);
  }

  void _onScroll() {
    if (!mounted || !_scrollController.hasClients) return;
    final shouldShow = _scrollController.offset > 50;
    if (shouldShow != _showTitleNotifier.value) {
      _showTitleNotifier.value = shouldShow;
    }
  }

  @override
  void dispose() {
    _scrollController.removeListener(_onScroll);
    _scrollController.dispose();
    _showTitleNotifier.dispose();
    super.dispose();
  }

  String? _formatRemaining(String? endDateStr) {
    if (endDateStr == null) return null;
    final endDate = DateTime.tryParse(endDateStr);
    if (endDate == null) return null;
    final diff = endDate.difference(DateTime.now());
    if (diff.inSeconds < 0) return 'Terminado';

    final int days = diff.inDays;
    final int hours = diff.inHours % 24;
    if (days > 0) {
      final dLabel = days == 1 ? 'día' : 'días';
      final hLabel = hours == 1 ? 'hora' : 'horas';
      return hours > 0
          ? 'Quedan $days $dLabel y $hours $hLabel'
          : 'Quedan $days $dLabel';
    }
    if (hours > 0) {
      final hLabel = hours == 1 ? 'hora' : 'horas';
      return 'Quedan $hours $hLabel';
    }
    final int minutes = diff.inMinutes;
    if (minutes > 0) {
      final mLabel = minutes == 1 ? 'minuto' : 'minutos';
      return 'Quedan $minutes $mLabel';
    }
    return '¡Termina en breve!';
  }

  SliverGrid _buildGamesSliverGrid(
    BuildContext context,
    int columns,
    List<dynamic> rawGames,
  ) {
    return SliverGrid(
      gridDelegate: getCorpusGridDelegate(
        context,
        columns,
        desktopMaxExtent: 140,
        spacing: 16,
      ),
      delegate: SliverChildBuilderDelegate((context, index) {
        final gameData = rawGames[index];
        if (gameData is! Map) return const SizedBox.shrink();
        final gameMap = gameData is Map<String, dynamic>
            ? gameData
            : Map<String, dynamic>.from(gameData);
        return GameCard(
          game: Game.fromMap(gameMap),
          onReturn: () {},
        );
      }, childCount: rawGames.length),
    );
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final title = widget.bundleData['title']?.toString() ?? 'Bundle';
    final url = widget.bundleData['url'] as String?;
    final endDateStr = widget.bundleData['end_date'] as String?;
    final storeName = widget.bundleData['store_name'] as String? ?? '';
    final isHumble = storeName.toLowerCase().contains('humble');
    final isFanatical = storeName.toLowerCase().contains('fanatical');
    final tiers = widget.bundleData['tiers'] as List<dynamic>? ?? [];
    final daysRemaining = _formatRemaining(endDateStr);
    final isHumbleChoice = title.toLowerCase().contains('humble choice');
    final flattenTiers = isFanatical || isHumbleChoice;

    return Scaffold(
      appBar: AppBar(
        leading: IconButton(
          icon: const CorpusTablerIcon(CorpusIconKind.arrowBack),
          onPressed: () =>
              AppNavigationController.instance.requestBack(context),
        ),
        title: ValueListenableBuilder<bool>(
          valueListenable: _showTitleNotifier,
          builder: (context, showTitle, child) => AnimatedOpacity(
            opacity: showTitle ? 1.0 : 0.0,
            duration: const Duration(milliseconds: 200),
            child: child,
          ),
          child: Text(title),
        ),
        actions: [
          if (url != null)
            Padding(
              padding: const EdgeInsets.only(right: 8.0),
              child: TextButton.icon(
                icon: const CorpusTablerIcon(CorpusIconKind.openInNew, size: 18),
                label: const Text('Tienda'),
                onPressed: () => openUrl(url),
              ),
            ),
        ],
      ),
      body: ValueListenableBuilder<int>(
        valueListenable: SessionScope.of(context).mobileGridColumns,
        builder: (context, columns, _) {
          final List<Widget> tierSlivers;
          if (flattenTiers) {
            final allGames = <dynamic>[
              for (final tier in tiers)
                if (tier is Map) ...(tier['games'] as List<dynamic>? ?? []),
            ];
            tierSlivers = allGames.isEmpty
                ? const []
                : [_buildGamesSliverGrid(context, columns, allGames)];
          } else {
            tierSlivers = <Widget>[];
            for (var index = 0; index < tiers.length; index++) {
              final rawTier = tiers[index];
              if (rawTier is! Map) continue;
              final tier = Map<String, dynamic>.from(rawTier);
              final gamesList = tier['games'] as List<dynamic>? ?? [];
              if (gamesList.isEmpty) continue;
              final tierName = tier['name'] ?? 'TIER ${index + 1}';

              tierSlivers
                ..add(
                  SliverToBoxAdapter(
                    child: Padding(
                      padding: const EdgeInsets.only(bottom: 16.0),
                      child: CorpusSectionTitle(
                        tierName.toString().toUpperCase(),
                      ),
                    ),
                  ),
                )
                ..add(
                  SliverPadding(
                    padding: const EdgeInsets.only(bottom: 32.0),
                    sliver: _buildGamesSliverGrid(context, columns, gamesList),
                  ),
                );
            }
          }

          return CustomScrollView(
            controller: _scrollController,
            slivers: [
              SliverPadding(
                padding: const EdgeInsets.fromLTRB(24.0, 24.0, 24.0, 0),
                sliver: SliverToBoxAdapter(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Row(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          if (isHumble)
                            Padding(
                              padding: const EdgeInsets.only(
                                right: 24.0,
                                bottom: 16.0,
                              ),
                              child: Image.asset(
                                'assets/images/humble_logo.png',
                                height: 80,
                                width: 80,
                                cacheWidth: 160,
                                cacheHeight: 160,
                                fit: BoxFit.contain,
                              ),
                            )
                          else if (isFanatical)
                            Padding(
                              padding: const EdgeInsets.only(
                                right: 24.0,
                                bottom: 16.0,
                              ),
                              child: Image.asset(
                                'assets/images/fanatical_logo.png',
                                height: 80,
                                width: 80,
                                cacheWidth: 160,
                                cacheHeight: 160,
                                fit: BoxFit.contain,
                              ),
                            ),
                          Expanded(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Text(
                                  title,
                                  style: theme.textTheme.headlineSmall?.copyWith(
                                    fontWeight: FontWeight.bold,
                                  ),
                                ),
                                const SizedBox(height: 12),
                                if (daysRemaining != null)
                                  Container(
                                    padding: const EdgeInsets.symmetric(
                                      horizontal: 12,
                                      vertical: 6,
                                    ),
                                    decoration: BoxDecoration(
                                      border: Border.all(color: Colors.amber),
                                      borderRadius: BorderRadius.circular(16),
                                    ),
                                    child: Row(
                                      mainAxisSize: MainAxisSize.min,
                                      children: [
                                        const CorpusTablerIcon(
                                          CorpusIconKind.warningAmberRounded,
                                          color: Colors.amber,
                                          size: 18,
                                        ),
                                        const SizedBox(width: 8),
                                        Text(
                                          daysRemaining,
                                          style: const TextStyle(
                                            color: Colors.amber,
                                            fontWeight: FontWeight.w600,
                                            fontSize: 13,
                                          ),
                                        ),
                                      ],
                                    ),
                                  ),
                              ],
                            ),
                          ),
                        ],
                      ),
                      const SizedBox(height: 24),
                      const Divider(),
                      const SizedBox(height: 24),
                    ],
                  ),
                ),
              ),
              SliverPadding(
                padding: EdgeInsets.fromLTRB(
                  24.0,
                  0,
                  24.0,
                  24.0 + getBottomSpacer(context),
                ),
                sliver: SliverMainAxisGroup(slivers: tierSlivers),
              ),
            ],
          );
        },
      ),
    );
  }
}
