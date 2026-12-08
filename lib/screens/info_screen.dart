import 'package:flutter/material.dart';
import 'package:corpus/globals.dart';
import 'package:corpus/widgets/corpus_icon_kind.dart';
import 'package:corpus/widgets/corpus_tabler_icon.dart';
import 'package:corpus/widgets/corpus_user_avatar.dart';
import '../theme/corpus_theme_extension.dart';
import '../utils/url_utils.dart';
import '../widgets/corpus_section_title.dart';

class InfoScreen extends StatelessWidget {
  const InfoScreen({super.key});

  Future<void> _launchUrl(BuildContext context, String urlString) async {
    final success = await openUrl(urlString);
    if (!success) {
      debugPrint('No se pudo abrir el enlace $urlString');
      if (context.mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('No se pudo abrir el enlace')),
        );
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final cs = theme.colorScheme;
    final radiusMedium = CorpusThemeExtension.of(context).radiusMedium;
    final cardShape = RoundedRectangleBorder(borderRadius: radiusMedium);
    final dividerColor = theme.scaffoldBackgroundColor;

    return Scaffold(
      backgroundColor: dividerColor,
      appBar: AppBar(
        title: const CorpusScreenTitle('Información'),
        backgroundColor: dividerColor,
        elevation: 0,
      ),
      body: SingleChildScrollView(
        padding: const EdgeInsets.all(20.0),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.center,
          children: [
            const SizedBox(height: 20),
            Image.asset(
              'assets/images/logo/logo_default.png',
              height: 100,
              cacheHeight: 300,
              filterQuality: FilterQuality.high,
              isAntiAlias: true,
            ),
            const SizedBox(height: 16),
            const Text(
              'Corpus',
              style: TextStyle(fontSize: 28, fontWeight: FontWeight.bold),
            ),
            const SizedBox(height: 8),
            Text(
              'Versión $kAppVersion',
              style: TextStyle(color: cs.onSurfaceVariant, fontSize: 14),
            ),
            const SizedBox(height: 24),
            const Text(
              'Tu biblioteca personal de videojuegos. Gestiona tus colecciones, descubre nuevos títulos y comparte reseñas con la comunidad.',
              textAlign: TextAlign.center,
              style: TextStyle(fontSize: 16, height: 1.4),
            ),
            const SizedBox(height: 32),
            Align(
              alignment: Alignment.centerLeft,
              child: Text(
                'CRÉDITOS',
                style: TextStyle(
                  color: cs.onSurfaceVariant,
                  fontWeight: FontWeight.bold,
                  fontSize: 12,
                  letterSpacing: 1.2,
                ),
              ),
            ),
            const SizedBox(height: 8),
            Card(
              color: cs.surface,
              shape: cardShape,
              child: Column(
                children: [
                  ListTile(
                    leading: const CorpusUserAvatar(
                      url: 'https://avatars.githubusercontent.com/leafar005',
                    ),
                    title: const Text(
                      'leafar005',
                      style: TextStyle(fontWeight: FontWeight.bold),
                    ),
                    subtitle: Text(
                      'Creador y Desarrollador',
                      style: TextStyle(color: cs.onSurfaceVariant),
                    ),
                    trailing: CorpusTablerIcon(
                      CorpusIconKind.openInNew,
                      color: cs.onSurfaceVariant,
                      size: 20,
                    ),
                    onTap: () =>
                        _launchUrl(context, 'https://github.com/leafar005'),
                  ),
                  Divider(color: dividerColor, height: 1),
                  ListTile(
                    leading: const CorpusUserAvatar(
                      url: 'https://avatars.githubusercontent.com/coldrzz',
                    ),
                    title: const Text(
                      'coldrzz',
                      style: TextStyle(fontWeight: FontWeight.bold),
                    ),
                    subtitle: Text(
                      'Desarrollador',
                      style: TextStyle(color: cs.onSurfaceVariant),
                    ),
                    trailing: CorpusTablerIcon(
                      CorpusIconKind.openInNew,
                      color: cs.onSurfaceVariant,
                      size: 20,
                    ),
                    onTap: () =>
                        _launchUrl(context, 'https://github.com/coldrzz'),
                  ),
                ],
              ),
            ),
            const SizedBox(height: 32),
            Align(
              alignment: Alignment.centerLeft,
              child: Text(
                'TECNOLOGÍAS UTILIZADAS',
                style: TextStyle(
                  color: cs.onSurfaceVariant,
                  fontWeight: FontWeight.bold,
                  fontSize: 12,
                  letterSpacing: 1.2,
                ),
              ),
            ),
            const SizedBox(height: 8),
            Card(
              color: cs.surface,
              shape: cardShape,
              child: Column(
                children: [
                  _buildToolLink(
                    cs: cs,
                    context: context,
                    title: 'Flutter',
                    subtitle: 'Framework de interfaz de usuario',
                    icon: CorpusIconKind.flutterDash,
                    url: 'https://flutter.dev/',
                  ),
                  Divider(color: dividerColor, height: 1),
                  _buildToolLink(
                    cs: cs,
                    context: context,
                    title: 'Supabase',
                    subtitle: 'Backend, Autenticación y Base de datos',
                    icon: CorpusIconKind.storage,
                    url: 'https://supabase.com/',
                  ),
                  Divider(color: dividerColor, height: 1),
                  _buildToolLink(
                    cs: cs,
                    context: context,
                    title: 'IGDB API',
                    subtitle: 'Base de datos de videojuegos (Twitch)',
                    icon: CorpusIconKind.videogameAsset,
                    url: 'https://www.igdb.com/api',
                  ),
                ],
              ),
            ),
            SizedBox(height: getBottomSpacer(context)),
          ],
        ),
      ),
    );
  }

  Widget _buildToolLink({
    required ColorScheme cs,
    required BuildContext context,
    required String title,
    required String subtitle,
    required CorpusIconKind icon,
    required String url,
  }) {
    return ListTile(
      leading: CorpusTablerIcon(icon, color: cs.primary),
      title: Text(title, style: const TextStyle(fontWeight: FontWeight.bold)),
      subtitle: Text(subtitle, style: TextStyle(color: cs.onSurfaceVariant)),
      trailing: CorpusTablerIcon(
        CorpusIconKind.chevronRight,
        color: cs.onSurfaceVariant,
      ),
      onTap: () => _launchUrl(context, url),
    );
  }
}
