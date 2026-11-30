// lib/models/user_profile.dart
//
// Modelo tipado para los datos de perfil de usuario.
// Sustituye Map<String, dynamic> en pantallas como ProfileScreen,
// ActivityScreen, FriendPicker y CopilotPicker.

import 'package:flutter/foundation.dart';

const Object _sentinel = Object();

/// Perfil público de un usuario de Corpus.
@immutable
class UserProfile {
  UserProfile({
    required this.id,
    required this.username,
    this.displayName,
    this.avatarUrl,
    this.bio,
    this.xp,
    this.level,
    this.bannerUrl,
    List<String> platforms = const [],
    this.currentlyPlayingAppId,
    this.currentlyPlayingName,
  }) : platforms = List<String>.unmodifiable(platforms);

  final String id;
  final String username;
  final String? displayName;
  final String? avatarUrl;
  final String? bio;
  final int? xp;
  final int? level;
  final String? bannerUrl;
  final List<String> platforms;
  final int? currentlyPlayingAppId;
  final String? currentlyPlayingName;

  /// Nombre visible: preferimos `display_name` si existe, si no `username`.
  String get effectiveName =>
      displayName?.isNotEmpty == true ? displayName! : username;

  /// Construye un [UserProfile] desde una fila de Supabase.
  factory UserProfile.fromMap(Map<String, dynamic> map) {
    final rawPlatforms = map['platforms'];
    final parsedPlatforms = rawPlatforms is List
        ? List<String>.unmodifiable(rawPlatforms.map((e) => e.toString()))
        : const <String>[];

    return UserProfile(
      id: map['id']?.toString() ?? '',
      username: map['username']?.toString() ?? '',
      displayName: map['display_name']?.toString(),
      avatarUrl: map['avatar_url']?.toString(),
      bio: map['bio']?.toString(),
      xp:
          (map['xp'] as num?)?.toInt() ??
          int.tryParse(map['xp']?.toString() ?? ''),
      level:
          (map['level'] as num?)?.toInt() ??
          int.tryParse(map['level']?.toString() ?? ''),
      bannerUrl: map['banner_url']?.toString(),
      platforms: parsedPlatforms,
      currentlyPlayingAppId:
          (map['currently_playing_appid'] as num?)?.toInt() ??
          int.tryParse(map['currently_playing_appid']?.toString() ?? ''),
      currentlyPlayingName: map['currently_playing_name']?.toString(),
    );
  }

  Map<String, dynamic> toMap() => {
    'id': id,
    'username': username,
    if (displayName != null) 'display_name': displayName,
    if (avatarUrl != null) 'avatar_url': avatarUrl,
    if (bio != null) 'bio': bio,
    if (xp != null) 'xp': xp,
    if (level != null) 'level': level,
    if (bannerUrl != null) 'banner_url': bannerUrl,
    if (platforms.isNotEmpty) 'platforms': platforms,
    if (currentlyPlayingAppId != null)
      'currently_playing_appid': currentlyPlayingAppId,
    if (currentlyPlayingName != null)
      'currently_playing_name': currentlyPlayingName,
  };

  UserProfile copyWith({
    String? username,
    Object? displayName = _sentinel,
    Object? avatarUrl = _sentinel,
    Object? bio = _sentinel,
    Object? xp = _sentinel,
    Object? level = _sentinel,
    Object? bannerUrl = _sentinel,
    List<String>? platforms,
    Object? currentlyPlayingAppId = _sentinel,
    Object? currentlyPlayingName = _sentinel,
  }) {
    return UserProfile(
      id: id,
      username: username ?? this.username,
      displayName: identical(displayName, _sentinel)
          ? this.displayName
          : displayName as String?,
      avatarUrl: identical(avatarUrl, _sentinel)
          ? this.avatarUrl
          : avatarUrl as String?,
      bio: identical(bio, _sentinel) ? this.bio : bio as String?,
      xp: identical(xp, _sentinel) ? this.xp : xp as int?,
      level: identical(level, _sentinel) ? this.level : level as int?,
      bannerUrl: identical(bannerUrl, _sentinel)
          ? this.bannerUrl
          : bannerUrl as String?,
      platforms: platforms ?? this.platforms,
      currentlyPlayingAppId: identical(currentlyPlayingAppId, _sentinel)
          ? this.currentlyPlayingAppId
          : currentlyPlayingAppId as int?,
      currentlyPlayingName: identical(currentlyPlayingName, _sentinel)
          ? this.currentlyPlayingName
          : currentlyPlayingName as String?,
    );
  }

  @override
  bool operator ==(Object other) =>
      identical(this, other) ||
      other is UserProfile &&
          runtimeType == other.runtimeType &&
          id == other.id;

  @override
  int get hashCode => id.hashCode;

  @override
  String toString() => 'UserProfile(id: $id, username: $username)';
}
