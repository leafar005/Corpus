import 'package:flutter/material.dart';
import 'package:corpus/widgets/corpus_tabler_icon.dart';
import 'package:corpus/widgets/corpus_icon_kind.dart';
import '../../../theme/corpus_theme_extension.dart';
import '../../../utils/url_utils.dart';

class GameLinksTab extends StatelessWidget {
  const GameLinksTab({
    super.key,
    required this.websitesList,
    required this.localizeLinks,
  });

  final List websitesList;
  final bool localizeLinks;

  static final RegExp _psXboxLocaleRegex = RegExp(
    r'/(en|es|fr|de|it|pt|ja|ko|zh)-[a-z]{2}/',
    caseSensitive: false,
  );
  static final RegExp _epicLocaleRegex = RegExp(
    r'/(en|es|fr|de|it|pt|ja|ko|zh)-[a-zA-Z]{2}/',
    caseSensitive: false,
  );
  static final RegExp _nintendoLocaleRegex = RegExp(
    r'/(en-us|en-gb|us|uk)/',
    caseSensitive: false,
  );
  static final RegExp _appleLocaleRegex = RegExp(
    r'/apps\.apple\.com/[a-z]{2}/',
    caseSensitive: false,
  );
  static final RegExp _gogLocaleRegex = RegExp(
    r'/gog\.com/(en|de|fr|pl|ru|zh)/',
    caseSensitive: false,
  );

  static const Set<int> _storeCategories = {13, 15, 16, 17};
  static const Set<int> _socialCategories = {4, 5, 6, 8, 9, 14, 18};
  static const Set<int> _officialCategories = {1, 2, 3};
  static const Set<int> _mobileCategories = {10, 11, 12};

  String _localizeUrlToSpain(String rawUrl) {
    if (!localizeLinks) return rawUrl;
    final lower = rawUrl.toLowerCase();
    if (lower.contains('store.steampowered.com')) {
      final separator = rawUrl.contains('?') ? '&' : '?';
      if (!lower.contains('l=spanish') && !lower.contains('cc=es')) {
        return '$rawUrl${separator}l=spanish&cc=es';
      }
      return rawUrl;
    }
    if (lower.contains('store.playstation.com') ||
        lower.contains('xbox.com') ||
        lower.contains('microsoft.com')) {
      return rawUrl.replaceAll(_psXboxLocaleRegex, '/es-es/');
    }
    if (lower.contains('store.epicgames.com') ||
        lower.contains('epicgames.com')) {
      return rawUrl.replaceAll(_epicLocaleRegex, '/es-ES/');
    }
    if (lower.contains('nintendo.com')) {
      return rawUrl.replaceAll(_nintendoLocaleRegex, '/es-es/');
    }
    if (lower.contains('apps.apple.com')) {
      return rawUrl.replaceAll(_appleLocaleRegex, '/apps.apple.com/es/');
    }
    if (lower.contains('gog.com')) {
      return rawUrl.replaceAll(_gogLocaleRegex, '/gog.com/es/');
    }
    return rawUrl;
  }

  @override
  Widget build(BuildContext context) {
    final validLinks = websitesList
        .whereType<Map>()
        .where((w) {
          final url = w['url']?.toString().trim();
          return url != null && url.isNotEmpty && url != 'null';
        })
        .toList();

    if (validLinks.isEmpty) {
      return const Center(
        child: Padding(
          padding: EdgeInsets.all(32),
          child: Text('No hay enlaces disponibles.'),
        ),
      );
    }

    int getCategory(Map w) {
      final c = w['category'];
      if (c is int) return c;
      if (c is num) return c.toInt();
      if (c is String) return int.tryParse(c) ?? 0;
      return 0;
    }

    bool isConsoleStore(String urlLower) =>
        urlLower.contains('playstation.com') ||
        urlLower.contains('xbox.com') ||
        urlLower.contains('nintendo.com');

    final stores = <Map>[];
    final socials = <Map>[];
    final official = <Map>[];
    final mobile = <Map>[];
    final others = <Map>[];

    for (final w in validLinks) {
      final cat = getCategory(w);
      final urlLower = w['url'].toString().toLowerCase();
      if (_storeCategories.contains(cat) || isConsoleStore(urlLower)) {
        stores.add(w);
      } else if (_socialCategories.contains(cat)) {
        socials.add(w);
      } else if (_officialCategories.contains(cat)) {
        official.add(w);
      } else if (_mobileCategories.contains(cat)) {
        mobile.add(w);
      } else {
        others.add(w);
      }
    }

    Widget buildLinkSection(String title, List links, CorpusIconKind icon) {
      if (links.isEmpty) return const SizedBox.shrink();
      return Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              CorpusTablerIcon(icon, color: Theme.of(context).colorScheme.primary),
              const SizedBox(width: 8),
              Text(
                title,
                style: const TextStyle(
                  fontSize: 20,
                  fontWeight: FontWeight.bold,
                ),
              ),
            ],
          ),
          const SizedBox(height: 12),
          ...links.map((link) {
            String name = 'Enlace';
            CorpusIconKind itemIcon = CorpusIconKind.link;
            final cat = getCategory(link);
            switch (cat) {
              case 1:
                name = 'Sitio Oficial';
                itemIcon = CorpusIconKind.language;
                break;
              case 2:
                name = 'Wikia';
                itemIcon = CorpusIconKind.menuBook;
                break;
              case 3:
                name = 'Wikipedia';
                itemIcon = CorpusIconKind.menuBook;
                break;
              case 4:
                name = 'Facebook';
                itemIcon = CorpusIconKind.facebook;
                break;
              case 5:
                name = 'Twitter';
                itemIcon = CorpusIconKind.alternateEmail;
                break;
              case 6:
                name = 'Twitch';
                itemIcon = CorpusIconKind.liveTv;
                break;
              case 8:
                name = 'Instagram';
                itemIcon = CorpusIconKind.cameraAlt;
                break;
              case 9:
                name = 'YouTube';
                itemIcon = CorpusIconKind.videoLibrary;
                break;
              case 10:
                name = 'iPhone';
                itemIcon = CorpusIconKind.phoneIphone;
                break;
              case 11:
                name = 'iPad';
                itemIcon = CorpusIconKind.tabletMac;
                break;
              case 12:
                name = 'Android';
                itemIcon = CorpusIconKind.phoneAndroid;
                break;
              case 13:
                name = 'Steam';
                itemIcon = CorpusIconKind.computer;
                break;
              case 14:
                name = 'Reddit';
                itemIcon = CorpusIconKind.forum;
                break;
              case 15:
                name = 'Itch.io';
                itemIcon = CorpusIconKind.gamepad;
                break;
              case 16:
                name = 'Epic Games';
                itemIcon = CorpusIconKind.computer;
                break;
              case 17:
                name = 'GOG';
                itemIcon = CorpusIconKind.computer;
                break;
              case 18:
                name = 'Discord';
                itemIcon = CorpusIconKind.chat;
                break;
              default:
                final rawUrl = link['url']?.toString().trim() ?? '';
                final localizedUrl = _localizeUrlToSpain(rawUrl);
                final urlString = localizedUrl.toLowerCase();
                if (urlString.contains('playstation.com')) {
                  name = 'PlayStation Store';
                  itemIcon = CorpusIconKind.gamepad;
                } else if (urlString.contains('xbox.com')) {
                  name = 'Xbox Store';
                  itemIcon = CorpusIconKind.sportsEsports;
                } else if (urlString.contains('nintendo.com')) {
                  name = 'Nintendo eShop';
                  itemIcon = CorpusIconKind.videogameAsset;
                } else if (urlString.contains('igdb.com')) {
                  name = 'IGDB';
                  itemIcon = CorpusIconKind.storage;
                } else {
                  final uri = Uri.tryParse(localizedUrl);
                  if (uri != null && uri.host.isNotEmpty) {
                    name = uri.host.replaceFirst('www.', '');
                  }
                }
            }

            final rawLinkUrl = link['url']?.toString().trim() ?? '';
            final targetUrl = _localizeUrlToSpain(rawLinkUrl);

            return Container(
              margin: const EdgeInsets.only(bottom: 8),
              decoration: BoxDecoration(
                color: Theme.of(context).colorScheme.surface,
                borderRadius: CorpusThemeExtension.of(context).radiusMedium,
                border: Border.all(
                  color: Theme.of(
                    context,
                  ).colorScheme.onSurface.withValues(alpha: 0.05),
                ),
              ),
              child: Material(
                type: MaterialType.transparency,
                borderRadius: CorpusThemeExtension.of(context).radiusMedium,
                clipBehavior: Clip.antiAlias,
                child: ListTile(
                  leading: Container(
                    width: 32,
                    height: 32,
                    padding: const EdgeInsets.all(4),
                    decoration: BoxDecoration(
                      color: Theme.of(context)
                          .colorScheme
                          .surfaceContainerHighest
                          .withValues(alpha: 0.5),
                      borderRadius: CorpusThemeExtension.of(context).radiusSmall,
                    ),
                    child: Center(
                      child: CorpusTablerIcon(
                        itemIcon,
                        size: 18,
                        color: Theme.of(context).colorScheme.onSurfaceVariant,
                      ),
                    ),
                  ),
                  title: Text(name),
                  subtitle: Text(
                    targetUrl,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                  ),
                  trailing: const CorpusTablerIcon(CorpusIconKind.openInNew, size: 16),
                  onTap: targetUrl.isEmpty ? null : () => openUrl(targetUrl),
                ),
              ),
            );
          }),
          const SizedBox(height: 24),
        ],
      );
    }

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        buildLinkSection('Tiendas', stores, CorpusIconKind.store),
        buildLinkSection('Sociales y Comunidad', socials, CorpusIconKind.people),
        buildLinkSection('Información Oficial', official, CorpusIconKind.info),
        buildLinkSection('Móvil', mobile, CorpusIconKind.smartphone),
        buildLinkSection('Otros', others, CorpusIconKind.link),
      ],
    );
  }
}
