import 'package:flutter/material.dart';
import 'package:corpus/widgets/corpus_tabler_icon.dart';
import 'package:corpus/widgets/corpus_icon_kind.dart';
import 'package:corpus/widgets/game_card.dart';
import 'package:corpus/models/models.dart';
import 'package:corpus/utils/url_utils.dart';
import 'package:corpus/widgets/corpus_section_title.dart';
import 'package:corpus/routes/app_navigation_controller.dart';
import 'package:corpus/globals.dart';
import 'package:corpus/state/session_state.dart';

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
    _scrollController.dispose();
    _showTitleNotifier.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final title = widget.bundleData['title'] ?? 'Bundle';
    final url = widget.bundleData['url'] as String?;
    final endDateStr = widget.bundleData['end_date'] as String?;
    final storeName = widget.bundleData['store_name'] as String? ?? '';
    final isHumble = storeName.toLowerCase().contains('humble');
    final isFanatical = storeName.toLowerCase().contains('fanatical');
    final tiers = widget.bundleData['tiers'] as List<dynamic>? ?? [];

    String? daysRemaining;
    if (endDateStr != null) {
      final endDate = DateTime.tryParse(endDateStr);
      if (endDate != null) {
        final diff = endDate.difference(DateTime.now());
        if (diff.inSeconds >= 0) {
          final int days = diff.inDays;
          final int hours = diff.inHours % 24;
          if (days > 0) {
            daysRemaining = 'Quedan $days días y $hours horas';
          } else {
            daysRemaining = 'Quedan $hours horas';
          }
        } else {
          daysRemaining = 'Terminado';
        }
      }
    }

    return Scaffold(
      appBar: AppBar(
        leading: IconButton(
          icon: const CorpusTablerIcon(CorpusIconKind.ArrowBack),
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
                icon: const CorpusTablerIcon(CorpusIconKind.OpenInNew, size: 18),
                label: const Text('Tienda'),
                onPressed: () => openUrl(url),
              ),
            ),
        ],
      ),
      body: SingleChildScrollView(
        controller: _scrollController,
        padding: const EdgeInsets.all(24.0),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                if (isHumble)
                  Padding(
                    padding: const EdgeInsets.only(right: 24.0, bottom: 16.0),
                    child: Image.asset(
                      'assets/images/humble_logo.png',
                      height: 80,
                      width: 80,
                      fit: BoxFit.contain,
                    ),
                  )
                else if (isFanatical)
                  Padding(
                    padding: const EdgeInsets.only(right: 24.0, bottom: 16.0),
                    child: Image.asset(
                      'assets/images/fanatical_logo.png',
                      height: 80,
                      width: 80,
                      fit: BoxFit.contain,
                    ),
                  ),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        title,
                        style: Theme.of(context).textTheme.headlineSmall
                            ?.copyWith(fontWeight: FontWeight.bold),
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
                              const CorpusTablerIcon(CorpusIconKind.WarningAmberRounded,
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

            // Lógica para decidir si aplanamos los tiers o no
            Builder(
              builder: (context) {
                final isFanatical =
                    (widget.bundleData['store_name'] as String?)
                        ?.toLowerCase() ==
                    'fanatical';
                final isHumbleChoice = title.toLowerCase().contains(
                  'humble choice',
                );
                final flattenTiers = isFanatical || isHumbleChoice;

                if (flattenTiers) {
                  // Aplanar todos los juegos
                  final allGames = <dynamic>[];
                  for (final tier in tiers) {
                    final gamesList =
                        (tier as Map<String, dynamic>)['games']
                            as List<dynamic>? ??
                        [];
                    allGames.addAll(gamesList);
                  }

                  if (allGames.isEmpty) return const SizedBox.shrink();

                  return ValueListenableBuilder<int>(
                    valueListenable: SessionScope.of(context).mobileGridColumns,
                    builder: (context, columns, child) {
                      return GridView.builder(
                        shrinkWrap: true,
                        physics: const NeverScrollableScrollPhysics(),
                        gridDelegate: getCorpusGridDelegate(
                          context,
                          columns,
                          desktopMaxExtent: 140,
                          spacing: 16,
                        ),
                        itemCount: allGames.length,
                        itemBuilder: (context, index) {
                          final gameData = allGames[index];
                          if (gameData is! Map<String, dynamic>) {
                            return const SizedBox.shrink();
                          }
                          return GameCard(
                            game: Game.fromMap(gameData),
                            onReturn: () {},
                          );
                        },
                      );
                    },
                  );
                }

                // Render normal por Tiers
                return ValueListenableBuilder<int>(
                  valueListenable: SessionScope.of(context).mobileGridColumns,
                  builder: (context, columns, child) {
                    return Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: tiers.asMap().entries.map((entry) {
                        final index = entry.key;
                        final tier = entry.value as Map<String, dynamic>;
                        final gamesList = tier['games'] as List<dynamic>? ?? [];

                        if (gamesList.isEmpty) return const SizedBox.shrink();

                        // Si tiene nombre o precio, se puede poner, si no TIER N
                        final tierName = tier['name'] ?? 'TIER ${index + 1}';

                        return Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            CorpusSectionTitle(
                              tierName.toString().toUpperCase(),
                            ),
                            const SizedBox(height: 16),
                            GridView.builder(
                              shrinkWrap: true,
                              physics: const NeverScrollableScrollPhysics(),
                              gridDelegate: getCorpusGridDelegate(
                                context,
                                columns,
                                desktopMaxExtent: 140,
                                spacing: 16,
                              ),
                              itemCount: gamesList.length,
                              itemBuilder: (context, gIndex) {
                                final gameData = gamesList[gIndex];
                                if (gameData is! Map<String, dynamic>) {
                                  return const SizedBox.shrink();
                                }
                                return GameCard(
                                  game: Game.fromMap(gameData),
                                  onReturn: () {},
                                );
                              },
                            ),
                            const SizedBox(height: 32),
                          ],
                        );
                      }).toList(),
                    );
                  },
                );
              },
            ),
          ],
        ),
      ),
    );
  }
}
