import 'package:flutter/foundation.dart';

import 'game.dart';
import 'game_status.dart';
import 'rating_utils.dart';
import 'user_profile.dart';

const Object _sentinel = Object();

/// Modelo inmutable y tipado para una entrada en `public.user_games` o su
/// representación enriquecida con datos del catálogo [Game] y [completionType].
@immutable
class UserGame {
  UserGame({
    required this.userId,
    required this.gameId,
    required this.status,
    this.rating,
    this.ratingGameplay,
    this.ratingNarrative,
    this.ratingSoundtrack,
    this.ratingVisuals,
    this.comment,
    this.completionType,
    List<String> partnerIds = const [],
    List<UserProfile> partners = const [],
    this.playCount = 1,
    this.playTimeHours,
    this.lastPlayedAt,
    this.updatedAt,
    this.steamOwned = false,
    this.isSteamOnly = false,
    this.game,
  }) : partnerIds = List<String>.unmodifiable(partnerIds),
       partners = List<UserProfile>.unmodifiable(partners);

  final String userId;
  final int gameId;
  final GameStatus status;

  final double? rating;
  final double? ratingGameplay;
  final double? ratingNarrative;
  final double? ratingSoundtrack;
  final double? ratingVisuals;

  final String? comment;
  final String? completionType;
  final List<String> partnerIds;
  final List<UserProfile> partners;

  final int playCount;
  final double? playTimeHours;
  final DateTime? lastPlayedAt;
  final DateTime? updatedAt;
  final bool steamOwned;
  final bool isSteamOnly;
  final Game? game;

  double? get effectiveRating => computeEffectiveRating(
    rating: rating,
    ratingGameplay: ratingGameplay,
    ratingNarrative: ratingNarrative,
    ratingSoundtrack: ratingSoundtrack,
    ratingVisuals: ratingVisuals,
  );

  double get displayRating => effectiveRating ?? rating ?? 0.0;

  static int _parseInt(dynamic val, {int fallback = 0}) {
    if (val is int) return val;
    if (val is num) return val.toInt();
    return int.tryParse(val?.toString() ?? '') ?? fallback;
  }

  static double? _parseDouble(dynamic val) {
    if (val == null) return null;
    if (val is double) return val;
    if (val is num) return val.toDouble();
    return double.tryParse(val.toString());
  }

  static DateTime? _parseDate(dynamic val) {
    if (val == null) return null;
    if (val is DateTime) return val;
    return DateTime.tryParse(val.toString());
  }

  static bool _parseBool(dynamic val) {
    if (val is bool) return val;
    if (val is num) return val != 0;
    if (val is String) return val.toLowerCase() == 'true';
    return false;
  }

  /// Construye un [UserGame] tolerando tanto una fila cruda de `user_games` con
  /// join `games` como el mapa enriquecido devuelto por `ProfileRepository.enrichList`.
  factory UserGame.fromMap(Map<String, dynamic> map) {
    final nestedGame = map['games'];
    Game? game;
    if (nestedGame is Map) {
      game = Game.fromMap(Map<String, dynamic>.from(nestedGame));
    } else if (map.containsKey('igdb_id') &&
        (map.containsKey('title') || map.containsKey('name'))) {
      game = Game.fromMap(map);
    }

    final rawGameId = _parseInt(
      map['game_id'] ?? map['igdb_id'] ?? game?.igdbId,
    );

    final rawPartnerIds = map['partner_ids'];
    final partnerIds = rawPartnerIds is List
        ? List<String>.unmodifiable(rawPartnerIds.map((e) => e.toString()))
        : const <String>[];

    final rawPartners = map['partners'];
    final partners = rawPartners is List
        ? List<UserProfile>.unmodifiable(
            rawPartners.whereType<Map>().map(
              (p) => UserProfile.fromMap(Map<String, dynamic>.from(p)),
            ),
          )
        : const <UserProfile>[];

    final rawSortDate = map['_sort_date'] ?? map['updated_at'];

    return UserGame(
      userId: map['user_id']?.toString() ?? '',
      gameId: rawGameId,
      status: GameStatus.fromStringOrDefault(map['status']?.toString()),
      rating: _parseDouble(map['rating'] ?? map['user_rating']),
      ratingGameplay: _parseDouble(map['rating_gameplay']),
      ratingNarrative: _parseDouble(map['rating_narrative']),
      ratingSoundtrack: _parseDouble(map['rating_soundtrack']),
      ratingVisuals: _parseDouble(map['rating_visuals']),
      comment: map['comment']?.toString(),
      completionType: map['completion_type']?.toString(),
      partnerIds: partnerIds,
      partners: partners,
      playCount: _parseInt(map['play_count'], fallback: 1),
      playTimeHours: _parseDouble(map['play_time_hours']),
      lastPlayedAt: _parseDate(map['last_played_at']),
      updatedAt: _parseDate(rawSortDate),
      steamOwned: _parseBool(map['steam_owned']),
      isSteamOnly: _parseBool(map['is_steam_only']),
      game: game,
    );
  }

  Map<String, dynamic> toMap() => {
    if (userId.isNotEmpty) 'user_id': userId,
    'game_id': gameId,
    'status': status.dbValue,
    if (rating != null) 'rating': rating,
    if (ratingGameplay != null) 'rating_gameplay': ratingGameplay,
    if (ratingNarrative != null) 'rating_narrative': ratingNarrative,
    if (ratingSoundtrack != null) 'rating_soundtrack': ratingSoundtrack,
    if (ratingVisuals != null) 'rating_visuals': ratingVisuals,
    if (comment != null) 'comment': comment,
    if (completionType != null) 'completion_type': completionType,
    if (partnerIds.isNotEmpty) 'partner_ids': partnerIds,
    'play_count': playCount,
    if (playTimeHours != null) 'play_time_hours': playTimeHours,
    if (lastPlayedAt != null) 'last_played_at': lastPlayedAt!.toIso8601String(),
    if (updatedAt != null) 'updated_at': updatedAt!.toIso8601String(),
    if (steamOwned) 'steam_owned': true,
    if (isSteamOnly) 'is_steam_only': true,
    if (game != null) 'games': game!.toMap(),
  };

  UserGame copyWith({
    GameStatus? status,
    Object? rating = _sentinel,
    Object? ratingGameplay = _sentinel,
    Object? ratingNarrative = _sentinel,
    Object? ratingSoundtrack = _sentinel,
    Object? ratingVisuals = _sentinel,
    Object? comment = _sentinel,
    Object? completionType = _sentinel,
    List<String>? partnerIds,
    List<UserProfile>? partners,
    int? playCount,
    Object? playTimeHours = _sentinel,
    Object? lastPlayedAt = _sentinel,
    Object? updatedAt = _sentinel,
    bool? steamOwned,
    bool? isSteamOnly,
    Object? game = _sentinel,
  }) {
    return UserGame(
      userId: userId,
      gameId: gameId,
      status: status ?? this.status,
      rating: identical(rating, _sentinel) ? this.rating : rating as double?,
      ratingGameplay: identical(ratingGameplay, _sentinel)
          ? this.ratingGameplay
          : ratingGameplay as double?,
      ratingNarrative: identical(ratingNarrative, _sentinel)
          ? this.ratingNarrative
          : ratingNarrative as double?,
      ratingSoundtrack: identical(ratingSoundtrack, _sentinel)
          ? this.ratingSoundtrack
          : ratingSoundtrack as double?,
      ratingVisuals: identical(ratingVisuals, _sentinel)
          ? this.ratingVisuals
          : ratingVisuals as double?,
      comment: identical(comment, _sentinel) ? this.comment : comment as String?,
      completionType: identical(completionType, _sentinel)
          ? this.completionType
          : completionType as String?,
      partnerIds: partnerIds ?? this.partnerIds,
      partners: partners ?? this.partners,
      playCount: playCount ?? this.playCount,
      playTimeHours: identical(playTimeHours, _sentinel)
          ? this.playTimeHours
          : playTimeHours as double?,
      lastPlayedAt: identical(lastPlayedAt, _sentinel)
          ? this.lastPlayedAt
          : lastPlayedAt as DateTime?,
      updatedAt: identical(updatedAt, _sentinel)
          ? this.updatedAt
          : updatedAt as DateTime?,
      steamOwned: steamOwned ?? this.steamOwned,
      isSteamOnly: isSteamOnly ?? this.isSteamOnly,
      game: identical(game, _sentinel) ? this.game : game as Game?,
    );
  }

  @override
  bool operator ==(Object other) =>
      identical(this, other) ||
      other is UserGame &&
          runtimeType == other.runtimeType &&
          userId == other.userId &&
          gameId == other.gameId &&
          status == other.status &&
          rating == other.rating &&
          ratingGameplay == other.ratingGameplay &&
          ratingNarrative == other.ratingNarrative &&
          ratingSoundtrack == other.ratingSoundtrack &&
          ratingVisuals == other.ratingVisuals &&
          comment == other.comment &&
          completionType == other.completionType &&
          listEquals(partnerIds, other.partnerIds) &&
          listEquals(partners, other.partners) &&
          playCount == other.playCount &&
          playTimeHours == other.playTimeHours &&
          lastPlayedAt == other.lastPlayedAt &&
          updatedAt == other.updatedAt &&
          steamOwned == other.steamOwned &&
          isSteamOnly == other.isSteamOnly &&
          game == other.game;

  @override
  int get hashCode => Object.hash(
    userId,
    gameId,
    status,
    rating,
    ratingGameplay,
    ratingNarrative,
    ratingSoundtrack,
    ratingVisuals,
    comment,
    completionType,
    Object.hashAll(partnerIds),
    Object.hashAll(partners),
    playCount,
    playTimeHours,
    lastPlayedAt,
    updatedAt,
    steamOwned,
    isSteamOnly,
    game,
  );
}
