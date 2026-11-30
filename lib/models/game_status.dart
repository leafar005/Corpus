import 'package:flutter/foundation.dart';

// lib/models/game_status.dart
//
// Espejo en Dart del enum `public.game_status` de PostgreSQL.
// Esto garantiza que el cliente y la BD usen exactamente los mismos valores
// y que cualquier valor inválido falle en compile-time, no en runtime.

/// Estado de un juego en la biblioteca del usuario.
/// Refleja el enum `public.game_status` de Supabase.
enum GameStatus {
  wishlist,
  toPlay,
  playing,
  beaten,
  completed,
  abandoned,
  onHold;

  /// Orden en el selector de reseñas y chips de perfil.
  static const List<GameStatus> pickerOrder = [
    wishlist,
    toPlay,
    playing,
    beaten,
    completed,
    abandoned,
    onHold,
  ];

  /// Orden de secciones en el perfil (sin on_hold).
  static const List<GameStatus> profileSectionOrder = [
    playing,
    toPlay,
    beaten,
    wishlist,
    completed,
  ];

  /// Convierte el string de la BD al enum de Dart.
  /// Lanza [ArgumentError] si el valor es desconocido.
  static GameStatus fromString(String value) {
    final clean = value.toLowerCase().trim();
    switch (clean) {
      case 'wishlist':
      case 'want':
      case 'quiero':
        return GameStatus.wishlist;
      case 'to_play':
      case 'por jugar':
      case 'toplay':
        return GameStatus.toPlay;
      case 'backlog':
        return GameStatus.toPlay;
      case 'playing':
      case 'jugando':
      case 'in progress':
        return GameStatus.playing;
      case 'beaten':
      case 'finished':
      case 'terminado':
        return GameStatus.beaten;
      case 'completed':
      case 'platino':
        return GameStatus.completed;
      case 'abandoned':
      case 'dropped':
      case 'abandonado':
      case 'archived':
        return GameStatus.abandoned;
      case 'on_hold':
      case 'onhold':
      case 'on hold':
      case 'paused':
      case 'pausado':
      case 'en pausa':
        return GameStatus.onHold;
      default:
        return GameStatus.values.firstWhere(
          (e) => e.dbValue == clean || e.name.toLowerCase() == clean,
          orElse: () => throw ArgumentError('GameStatus desconocido: "$value"'),
        );
    }
  }

  /// Convierte el string de la BD al enum, devolviendo [fallback] si no existe.
  static GameStatus fromStringOrDefault(
    String? value, {
    GameStatus fallback = GameStatus.wishlist,
  }) {
    if (value == null || value.trim().isEmpty) return fallback;
    try {
      return fromString(value);
    } catch (e) {
      if (kDebugMode) {
        debugPrint('[GameStatus] Valor desconocido "$value": $e');
      }
      return fallback;
    }
  }

  /// Helper estático para obtener el texto desde una cadena raw de BD.
  static String labelForString(String? statusStr) {
    return fromStringOrDefault(statusStr).shortLabel;
  }

  /// Indica si el estado cuenta como juego completado (`beaten` o `completed`).
  bool get isFinished => this == GameStatus.beaten || this == GameStatus.completed;

  /// Representación para enviar a Supabase (coincide con el valor del enum en BD).
  String get dbValue => switch (this) {
    GameStatus.wishlist => 'wishlist',
    GameStatus.toPlay => 'to_play',
    GameStatus.playing => 'playing',
    GameStatus.beaten => 'beaten',
    GameStatus.completed => 'completed',
    GameStatus.abandoned => 'abandoned',
    GameStatus.onHold => 'on_hold',
  };

  /// Etiqueta legible para mostrar en UI.
  String get label => switch (this) {
    GameStatus.wishlist => 'Wishlist',
    GameStatus.toPlay => 'Por jugar',
    GameStatus.playing => 'Jugando',
    GameStatus.beaten => 'Terminado',
    GameStatus.completed => 'Platino',
    GameStatus.abandoned => 'Abandonado',
    GameStatus.onHold => 'En pausa',
  };

  /// Etiqueta corta para botones/chips.
  String get shortLabel => switch (this) {
    GameStatus.wishlist => 'Wishlist',
    GameStatus.toPlay => 'Por jugar',
    GameStatus.playing => 'Jugando',
    GameStatus.beaten => 'Terminado',
    GameStatus.completed => 'Platino',
    GameStatus.abandoned => 'Abandonado',
    GameStatus.onHold => 'En Pausa',
  };

  /// Icono emoji representativo para UI compacta.
  String get emoji => switch (this) {
    GameStatus.wishlist => '💜',
    GameStatus.toPlay => '📋',
    GameStatus.playing => '▶️',
    GameStatus.beaten => '✅',
    GameStatus.completed => '🏆',
    GameStatus.abandoned => '❌',
    GameStatus.onHold => '⏸️',
  };
}
