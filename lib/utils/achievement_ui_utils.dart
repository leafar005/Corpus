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
        return CorpusIconKind.hourglassEmpty;
      case 'menu_book':
        return CorpusIconKind.menuBook;
      case 'rocket_launch':
        return CorpusIconKind.rocketLaunch;
      case 'gamepad':
        return CorpusIconKind.gamepad;
      case 'computer':
        return CorpusIconKind.computer;
      case 'devices':
        return CorpusIconKind.devices;
      case 'swords':
        return CorpusIconKind.colorize;
      case 'category':
        return CorpusIconKind.category;
      case 'person':
        return CorpusIconKind.person;
      case 'visibility':
        return CorpusIconKind.visibility;
      case 'psychology':
        return CorpusIconKind.psychology;
      case 'fireplace':
        return CorpusIconKind.fireplace;
      case 'sports_esports':
        return CorpusIconKind.sportsEsports;
      case 'pets':
        return CorpusIconKind.pets;
      case 'explore':
        return CorpusIconKind.explore;
      case 'local_police':
        return CorpusIconKind.localPolice;
      case 'science':
        return CorpusIconKind.science;
      case 'shield':
        return CorpusIconKind.shield;
      case 'plumbing':
        return CorpusIconKind.plumbing;
      case 'catching_pokemon':
        return CorpusIconKind.catchingPokemon;
      case 'biotech':
        return CorpusIconKind.biotech;
      case 'local_fire_department':
        return CorpusIconKind.localFireDepartment;
      case 'visibility_off':
        return CorpusIconKind.visibilityOff;
      case 'auto_awesome':
        return CorpusIconKind.autoAwesome;
      case 'colorize':
        return CorpusIconKind.colorize;
      default:
        return CorpusIconKind.emojiEvents;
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
