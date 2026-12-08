import 'package:flutter/material.dart';
import 'package:corpus/models/models.dart';
import 'package:corpus/utils/shelf_platforms.dart';
import 'package:corpus/widgets/corpus_icon_kind.dart';
import 'package:corpus/widgets/corpus_tabler_icon.dart';
import '../../../theme/corpus_theme_extension.dart';
import '../../../widgets/genre_radar_section.dart';
import 'profile_ratings_histogram.dart';

/// Sidebar del perfil: bio, histograma de ratings, plataformas, radar de géneros.
class ProfileSidebarInfo extends StatelessWidget {
  final UserProfile? userProfile;
  final List<double> ratings;
  final String? resolvedUserId;
  final bool isMobile;

  const ProfileSidebarInfo({
    super.key,
    required this.userProfile,
    required this.ratings,
    required this.resolvedUserId,
    this.isMobile = false,
  });

  @override
  Widget build(BuildContext context) {
    final bio = userProfile?.bio;
    final platforms = userProfile?.platforms ?? const <String>[];

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        if (bio != null && bio.isNotEmpty) ...[
          Text(
            'Bio',
            style: TextStyle(
              fontSize: 18,
              color: Theme.of(context).colorScheme.onSurfaceVariant,
            ),
          ),
          const SizedBox(height: 8),
          Text(bio, style: const TextStyle(fontSize: 14, height: 1.5)),
          const SizedBox(height: 24),
        ],
        if (!isMobile) ProfileRatingsHistogram(ratings: ratings),
        if (platforms.isNotEmpty) ...[
          Text(
            'Plataformas',
            style: TextStyle(
              fontSize: 18,
              color: Theme.of(context).colorScheme.onSurfaceVariant,
            ),
          ),
          const SizedBox(height: 8),
          Builder(
            builder: (context) {
              final cs = Theme.of(context).colorScheme;
              final radiusSmall = CorpusThemeExtension.of(context).radiusSmall;
              return Wrap(
                spacing: 8,
                runSpacing: 8,
                children: platforms
                    .map((p) => _buildPlatformIcon(p, cs, radiusSmall))
                    .toList(),
              );
            },
          ),
          const SizedBox(height: 24),
        ],
        if (!isMobile && resolvedUserId != null)
          GenreRadarSection(userId: resolvedUserId!),
      ],
    );
  }

  Widget _buildPlatformIcon(
    String platform,
    ColorScheme cs,
    BorderRadius radiusSmall,
  ) {
    final style = ShelfPlatforms.resolveStyle(platform);
    final lower = platform.trim().toLowerCase();
    final isNeutralTint =
        lower == 'pc' ||
        lower == 'mac' ||
        lower == 'wii' ||
        lower == 'ds' ||
        lower == 'vr' ||
        lower == 'firetv' ||
        style.fallbackIcon == CorpusIconKind.deviceUnknown;
    final tint = isNeutralTint ? cs.onSurfaceVariant : style.color;
    final fallbackIcon = lower == 'pc'
        ? CorpusIconKind.computer
        : (style.fallbackIcon ?? CorpusIconKind.devices);
    final imagePath = lower == 'pc' ? null : style.iconAsset;

    return Container(
      padding: const EdgeInsets.all(8),
      decoration: BoxDecoration(
        color: tint.withValues(alpha: 0.2),
        borderRadius: radiusSmall,
      ),
      child: imagePath != null
          ? Image.asset(
              imagePath,
              width: 24,
              height: 24,
              cacheWidth: 48,
              cacheHeight: 48,
              color: tint,
              errorBuilder: (_, _, _) =>
                  CorpusTablerIcon(fallbackIcon, color: tint, size: 24),
            )
          : CorpusTablerIcon(fallbackIcon, color: tint, size: 24),
    );
  }
}
