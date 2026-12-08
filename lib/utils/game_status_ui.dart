import 'package:corpus/models/game_status.dart';
import 'package:corpus/widgets/corpus_icon_kind.dart';
import 'package:flutter/material.dart';

/// Extensión de presentación Flutter para [GameStatus] (separada del dominio puro).
extension GameStatusUi on GameStatus {
  /// Icono representativo para UI.
  CorpusIconKind get icon => switch (this) {
    GameStatus.wishlist => CorpusIconKind.favorite,
    GameStatus.toPlay => CorpusIconKind.bookmark,
    GameStatus.playing => CorpusIconKind.videogameAsset,
    GameStatus.beaten => CorpusIconKind.checkCircle,
    GameStatus.completed => CorpusIconKind.emojiEvents,
    GameStatus.abandoned => CorpusIconKind.cancelOutlined,
    GameStatus.onHold => CorpusIconKind.pauseCircleOutline,
  };

  /// Color del estado contextual al tema de Flutter.
  Color color(BuildContext context) => switch (this) {
    GameStatus.wishlist => Theme.of(context).colorScheme.primary,
    GameStatus.toPlay => Colors.green,
    GameStatus.playing => Colors.blueAccent,
    GameStatus.beaten => Theme.of(context).colorScheme.secondary,
    GameStatus.completed => Colors.amber,
    GameStatus.abandoned => Theme.of(context).colorScheme.error,
    GameStatus.onHold => Colors.orange,
  };

  /// Helper estático para obtener el color desde una cadena raw de BD.
  static Color colorForString(BuildContext context, String? statusStr) {
    return GameStatus.fromStringOrDefault(statusStr).color(context);
  }

  /// Helper estático para obtener el icono desde una cadena raw de BD.
  static CorpusIconKind iconForString(String? statusStr) {
    return GameStatus.fromStringOrDefault(statusStr).icon;
  }
}
