import 'package:flutter/material.dart';
import 'package:corpus/widgets/corpus_icon_kind.dart';

/// Descriptor tipado de estilo visual para una insignia/hito de logro.
@immutable
class AchievementBadgeStyle {
  const AchievementBadgeStyle({
    required this.type,
    required this.label,
    required this.color,
    required this.borderColor,
    required this.bgColor,
    required this.icon,
  });

  final String type;
  final String label;
  final Color color;
  final Color borderColor;
  final Color bgColor;
  final CorpusIconKind icon;
}

/// Utilidades visuales compartidas entre [ProfileAchievementsTab] y
/// [AchievementsScreen] para iconos, colores de rareza y estilos de medalla.
abstract final class AchievementUiUtils {
  static CorpusIconKind iconForName(String? iconName) {
    switch (iconName) {
      case 'hourglass_empty':
        return CorpusIconKind.HourglassEmpty;
      case 'menu_book':
        return CorpusIconKind.MenuBook;
      case 'rocket_launch':
        return CorpusIconKind.RocketLaunch;
      case 'gamepad':
        return CorpusIconKind.Gamepad;
      case 'computer':
        return CorpusIconKind.Computer;
      case 'devices':
        return CorpusIconKind.Devices;
      case 'swords':
        return CorpusIconKind.Colorize;
      case 'category':
        return CorpusIconKind.Category;
      case 'person':
        return CorpusIconKind.Person;
      case 'visibility':
        return CorpusIconKind.Visibility;
      case 'psychology':
        return CorpusIconKind.Psychology;
      case 'fireplace':
        return CorpusIconKind.Fireplace;
      case 'sports_esports':
        return CorpusIconKind.SportsEsports;
      case 'pets':
        return CorpusIconKind.Pets;
      case 'explore':
        return CorpusIconKind.Explore;
      case 'local_police':
        return CorpusIconKind.LocalPolice;
      case 'science':
        return CorpusIconKind.Science;
      case 'shield':
        return CorpusIconKind.Shield;
      case 'plumbing':
        return CorpusIconKind.Plumbing;
      case 'catching_pokemon':
        return CorpusIconKind.CatchingPokemon;
      case 'biotech':
        return CorpusIconKind.Biotech;
      case 'local_fire_department':
        return CorpusIconKind.LocalFireDepartment;
      case 'visibility_off':
        return CorpusIconKind.VisibilityOff;
      case 'auto_awesome':
        return CorpusIconKind.AutoAwesome;
      case 'colorize':
        return CorpusIconKind.Colorize;
      default:
        return CorpusIconKind.EmojiEvents;
    }
  }

  static Color colorForRarity(String? rarity) {
    switch ((rarity ?? '').trim().toLowerCase()) {
      case 'legendario':
      case 'legendary':
        return Colors.cyanAccent;
      case 'épico':
      case 'epico':
      case 'epic':
        return Colors.deepPurpleAccent;
      case 'difícil':
      case 'dificil':
      case 'hard':
        return Colors.orange;
      case 'medio':
      case 'medium':
      case 'rare':
      case 'raro':
        return Colors.blue;
      case 'fácil':
      case 'facil':
      case 'easy':
      case 'común':
      case 'comun':
      case 'common':
        return Colors.green;
      default:
        return Colors.grey;
    }
  }

  static AchievementBadgeStyle resolveBadgeStyle({
    required Map<String, dynamic> achievement,
    required int currentProgress,
    required List<int> milestones,
    required bool isUnlocked,
  }) {
    final icon = iconForName(achievement['icon_name']?.toString());
    final int totalStages = milestones.length;
    if (totalStages <= 1) {
      final rarityLabel = achievement['rarity']?.toString() ?? 'Común';
      final color = colorForRarity(rarityLabel);
      return AchievementBadgeStyle(
        type: 'gem',
        label: rarityLabel,
        color: isUnlocked ? color : Colors.grey,
        borderColor: isUnlocked
            ? color.withValues(alpha: 0.5)
            : Colors.transparent,
        bgColor: isUnlocked
            ? color.withValues(alpha: 0.2)
            : Colors.grey.withValues(alpha: 0.2),
        icon: icon,
      );
    }

    int currentStageIndex = 0;
    for (int i = 0; i < totalStages; i++) {
      if (currentProgress >= milestones[i]) {
        currentStageIndex = i + 1;
      }
    }
    if (totalStages == 2 && currentStageIndex == 2) {
      currentStageIndex = 3;
    }

    final Color color;
    final String label;
    if (currentStageIndex >= 3) {
      label = 'Maestro (Oro)';
      color = const Color(0xFFFFD700);
    } else if (currentStageIndex == 2) {
      label = 'Fanático (Plata)';
      color = const Color(0xFFC0C0C0);
    } else if (currentStageIndex == 1) {
      label = 'Novato (Bronce)';
      color = const Color(0xFFCD7F32);
    } else {
      label = 'Bloqueado';
      color = Colors.grey;
    }

    return AchievementBadgeStyle(
      type: 'medal',
      label: label,
      color: color,
      borderColor: isUnlocked
          ? color.withValues(alpha: 0.5)
          : Colors.transparent,
      bgColor: isUnlocked
          ? color.withValues(alpha: 0.2)
          : Colors.grey.withValues(alpha: 0.2),
      icon: icon,
    );
  }
}
