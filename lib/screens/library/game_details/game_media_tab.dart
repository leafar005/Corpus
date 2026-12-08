// Fase 3 del refactor B-C2.
// Origen: _buildMediaTab -> líneas 3465-3644.

import 'package:flutter/material.dart';
import 'package:corpus/widgets/corpus_icon_kind.dart';
import 'package:corpus/widgets/corpus_tabler_icon.dart';
import '../../../services/igdb_service.dart';
import '../../../utils/url_utils.dart';
import '../../../widgets/full_screen_gallery.dart';
import '../../../theme/corpus_theme_extension.dart';
import '../../../widgets/corpus_network_image.dart';

class GameMediaTab extends StatefulWidget {
  const GameMediaTab({
    super.key,
    required this.screenshotsList,
    required this.artworksList,
    required this.videosList,
  });

  final List screenshotsList;
  final List artworksList;
  final List videosList;

  @override
  State<GameMediaTab> createState() => _GameMediaTabState();
}

class _GameMediaTabState extends State<GameMediaTab> {
  int _selectedMediaTabIndex = 0;

  @override
  Widget build(BuildContext context) {
    final availableTabs = <Map<String, dynamic>>[];
    if (widget.screenshotsList.isNotEmpty) {
      availableTabs.add({
        'id': 0,
        'label': 'Capturas',
        'icon': CorpusIconKind.screenshotMonitor,
      });
    }
    if (widget.videosList.isNotEmpty) {
      availableTabs.add({
        'id': 1,
        'label': 'Tráilers',
        'icon': CorpusIconKind.videoLibrary,
      });
    }
    if (widget.artworksList.isNotEmpty) {
      availableTabs.add({
        'id': 2,
        'label': 'Artworks',
        'icon': CorpusIconKind.brush,
      });
    }

    if (availableTabs.isEmpty) {
      return const SliverToBoxAdapter(child: SizedBox.shrink());
    }

    final int activeTabId =
        availableTabs.any((t) => t['id'] == _selectedMediaTabIndex)
        ? _selectedMediaTabIndex
        : availableTabs.first['id'] as int;

    final theme = Theme.of(context);
    final cs = theme.colorScheme;
    final radiusMedium = CorpusThemeExtension.of(context).radiusMedium;

    final Widget activeSliver = switch (activeTabId) {
      0 => _buildGalleryGrid(
        urls: [
          for (final id in widget.screenshotsList)
            IGDBService.getScreenshotUrl(id.toString()),
        ],
        maxCrossAxisExtent: 300,
        childAspectRatio: 16 / 9,
        radiusMedium: radiusMedium,
      ),
      1 => SliverGrid(
        gridDelegate: const SliverGridDelegateWithMaxCrossAxisExtent(
          maxCrossAxisExtent: 300,
          childAspectRatio: 16 / 9,
          crossAxisSpacing: 12,
          mainAxisSpacing: 12,
        ),
        delegate: SliverChildBuilderDelegate((context, index) {
          final videoId = widget.videosList[index].toString();
          final thumbUrl = IGDBService.getVideoThumbnailUrl(videoId);
          final videoUrl = IGDBService.getVideoUrl(videoId);
          return InkWell(
            onTap: () => openUrl(videoUrl),
            borderRadius: radiusMedium,
            child: Stack(
              fit: StackFit.expand,
              children: [
                ClipRRect(
                  borderRadius: radiusMedium,
                  child: CorpusNetworkImage(
                    url: thumbUrl,
                    cacheWidth: 600,
                    fit: BoxFit.cover,
                  ),
                ),
                Container(
                  decoration: BoxDecoration(
                    color: Colors.black.withValues(alpha: 0.3),
                    borderRadius: radiusMedium,
                  ),
                  child: const Center(
                    child: CorpusTablerIcon(
                      CorpusIconKind.playCircleFill,
                      size: 48,
                      color: Colors.white,
                    ),
                  ),
                ),
              ],
            ),
          );
        }, childCount: widget.videosList.length),
      ),
      _ => _buildGalleryGrid(
        urls: [
          for (final id in widget.artworksList)
            IGDBService.getArtworkUrl(id.toString()),
        ],
        maxCrossAxisExtent: 200,
        childAspectRatio: 1,
        radiusMedium: radiusMedium,
      ),
    };

    return SliverMainAxisGroup(
      slivers: [
        if (availableTabs.length > 1)
          SliverToBoxAdapter(
            child: Padding(
              padding: const EdgeInsets.only(bottom: 24),
              child: SingleChildScrollView(
                scrollDirection: Axis.horizontal,
                child: Row(
                  children: availableTabs.map((tab) {
                    final isSelected = tab['id'] == activeTabId;
                    return Padding(
                      padding: const EdgeInsets.only(right: 8.0),
                      child: ChoiceChip(
                        label: Text(tab['label'] as String),
                        showCheckmark: false,
                        avatar: CorpusTablerIcon(
                          tab['icon'] as CorpusIconKind,
                          size: 18,
                          color: isSelected
                              ? cs.onSurface
                              : cs.onSurfaceVariant,
                        ),
                        selected: isSelected,
                        onSelected: (bool selected) {
                          if (selected) {
                            setState(
                              () => _selectedMediaTabIndex = tab['id'] as int,
                            );
                          }
                        },
                        selectedColor: cs.primary.withValues(alpha: 0.4),
                        backgroundColor: theme.scaffoldBackgroundColor,
                      ),
                    );
                  }).toList(),
                ),
              ),
            ),
          ),
        activeSliver,
      ],
    );
  }

  Widget _buildGalleryGrid({
    required List<String> urls,
    required double maxCrossAxisExtent,
    required double childAspectRatio,
    required BorderRadius radiusMedium,
  }) {
    return SliverGrid(
      gridDelegate: SliverGridDelegateWithMaxCrossAxisExtent(
        maxCrossAxisExtent: maxCrossAxisExtent,
        childAspectRatio: childAspectRatio,
        crossAxisSpacing: 12,
        mainAxisSpacing: 12,
      ),
      delegate: SliverChildBuilderDelegate((context, index) {
        return InkWell(
          onTap: () => showFullScreenGallery(context, urls, index),
          borderRadius: radiusMedium,
          child: ClipRRect(
            borderRadius: radiusMedium,
            child: CorpusNetworkImage(
              url: urls[index],
              cacheWidth: 600,
              fit: BoxFit.cover,
            ),
          ),
        );
      }, childCount: urls.length),
    );
  }
}
