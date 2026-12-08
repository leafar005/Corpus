import 'dart:convert';

import 'package:flutter/foundation.dart';
import 'package:supabase_flutter/supabase_flutter.dart';
import '../models/models.dart';
import '../utils/igdb_constants.dart';
import '../utils/postgrest_utils.dart';
import '../utils/storage_utils.dart';
import 'auth_repository.dart';

class ProfileData {
  const ProfileData({
    required this.userProfile,
    required this.wishlistGames,
    required this.wishlistCount,
    required this.playingGames,
    required this.playingCount,
    required this.toPlayGames,
    required this.toPlayCount,
    required this.beatenGames,
    required this.beatenCount,
    required this.platinumGames,
    required this.platinumCount,
    required this.ratings,
    required this.hallOfFame,
    required this.friendsCount,
    this.groupsCount = 0,
  });

  final Map<String, dynamic>? userProfile;
  final List<Map<String, dynamic>> wishlistGames;
  final int wishlistCount;
  final List<Map<String, dynamic>> playingGames;
  final int playingCount;
  final List<Map<String, dynamic>> toPlayGames;
  final int toPlayCount;
  final List<Map<String, dynamic>> beatenGames;
  final int beatenCount;
  final List<Map<String, dynamic>> platinumGames;
  final int platinumCount;

  /// Lista de todas las notas (ratings) del usuario para el histograma, sin los joins pesados.
  final List<double> ratings;

  final List<Map<String, dynamic>?> hallOfFame;

  final int friendsCount;
  final int groupsCount;

  ProfileData copyWith({
    Map<String, dynamic>? userProfile,
    List<Map<String, dynamic>>? wishlistGames,
    int? wishlistCount,
    List<Map<String, dynamic>>? playingGames,
    int? playingCount,
    List<Map<String, dynamic>>? toPlayGames,
    int? toPlayCount,
    List<Map<String, dynamic>>? beatenGames,
    int? beatenCount,
    List<Map<String, dynamic>>? platinumGames,
    int? platinumCount,
    List<double>? ratings,
    List<Map<String, dynamic>?>? hallOfFame,
    int? friendsCount,
    int? groupsCount,
  }) {
    return ProfileData(
      userProfile: userProfile ?? this.userProfile,
      wishlistGames: wishlistGames ?? this.wishlistGames,
      wishlistCount: wishlistCount ?? this.wishlistCount,
      playingGames: playingGames ?? this.playingGames,
      playingCount: playingCount ?? this.playingCount,
      toPlayGames: toPlayGames ?? this.toPlayGames,
      toPlayCount: toPlayCount ?? this.toPlayCount,
      beatenGames: beatenGames ?? this.beatenGames,
      beatenCount: beatenCount ?? this.beatenCount,
      platinumGames: platinumGames ?? this.platinumGames,
      platinumCount: platinumCount ?? this.platinumCount,
      ratings: ratings ?? this.ratings,
      hallOfFame: hallOfFame ?? this.hallOfFame,
      friendsCount: friendsCount ?? this.friendsCount,
      groupsCount: groupsCount ?? this.groupsCount,
    );
  }
}

class ProfileRepository {
  ProfileRepository({SupabaseClient? client}) : _injectedClient = client;

  final SupabaseClient? _injectedClient;

  SupabaseClient get _client => _injectedClient ?? Supabase.instance.client;

  SupabaseClient? get _clientOrNull {
    final injected = _injectedClient;
    if (injected != null) return injected;
    try {
      return Supabase.instance.client;
    } catch (_) {
      return null;
    }
  }

  /// ID del usuario autenticado, o `null` si es guest o no inicializado.
  String? get currentUserId {
    try {
      return _clientOrNull?.auth.currentUser?.id;
    } catch (_) {
      return null;
    }
  }

  /// Email del usuario autenticado, o `null`.
  String? get currentUserEmail {
    try {
      return _clientOrNull?.auth.currentUser?.email;
    } catch (_) {
      return null;
    }
  }

  /// Stream de cambios de autenticación mapeados al enum de dominio.
  Stream<CorpusAuthChangeEvent> get onAuthEvent {
    final client = _clientOrNull;
    if (client == null) return const Stream<CorpusAuthChangeEvent>.empty();
    return client.auth.onAuthStateChange.map(
      (state) => mapSupabaseAuthEvent(state.event),
    );
  }

  String _buildSafeDefaultUsername(String userId) {
    final email = _client.auth.currentUser?.email ?? '';
    final rawPrefix = email.contains('@') ? email.split('@').first : 'jugador';
    var cleaned = rawPrefix.replaceAll(RegExp(r'[^a-zA-Z0-9_]'), '_');
    cleaned = cleaned.replaceAll(RegExp(r'_+'), '_').replaceAll(RegExp(r'^_+|_+$'), '');
    if (cleaned.length < 3) {
      final suffix = userId.replaceAll('-', '');
      final pad = suffix.length >= 4 ? suffix.substring(0, 4) : suffix;
      cleaned = '${cleaned.isEmpty ? 'user' : cleaned}_$pad';
    }
    if (cleaned.length > 24) {
      cleaned = cleaned.substring(0, 24);
    }
    return cleaned;
  }

  Future<Map<String, dynamic>?> fetchUserProfile(
    String userId, {
    bool isOwnProfile = false,
  }) async {
    var profile = await _client
        .from('users')
        .select(kFullPublicProfileColumns)
        .eq('id', userId)
        .maybeSingle();

    if (profile == null && isOwnProfile) {
      final defaultUsername = _buildSafeDefaultUsername(userId);
      try {
        profile = await _client
            .from('users')
            .insert({'id': userId, 'username': defaultUsername})
            .select(kFullPublicProfileColumns)
            .single();
      } catch (e) {
        debugPrint('[ProfileRepository] Error creando perfil inicial: $e');
        final suffix = userId.replaceAll('-', '');
        final shortSuffix =
            suffix.length >= 4 ? suffix.substring(0, 4) : suffix;
        final maxBase = 24 - shortSuffix.length - 1;
        final base = defaultUsername.length > maxBase
            ? defaultUsername.substring(0, maxBase)
            : defaultUsername;
        final retryUsername = '${base}_$shortSuffix';
        try {
          profile = await _client
              .from('users')
              .insert({'id': userId, 'username': retryUsername})
              .select(kFullPublicProfileColumns)
              .single();
        } catch (retryErr) {
          debugPrint(
            '[ProfileRepository] No se pudo crear el perfil en reintento: $retryErr',
          );
          profile = await _client
              .from('users')
              .select(kFullPublicProfileColumns)
              .eq('id', userId)
              .maybeSingle()
              .catchError((Object _) => null);
          profile ??= <String, dynamic>{
            'id': userId,
            'username': defaultUsername,
            'xp': 0,
          };
        }
      }
    }

    return profile;
  }

  Future<List<dynamic>> fetchHallOfFame(String userId) async {
    try {
      return await _client
          .from('hall_of_fame')
          .select('user_id, game_id, pin_order, created_at, games($kGameCardColumns)')
          .eq('user_id', userId)
          .order('pin_order', ascending: true)
          .limit(5);
    } catch (e) {
      debugPrint('[ProfileRepository] Hall of fame no disponible: $e');
      return [];
    }
  }

  /// Devuelve el número de colecciones personalizadas (`game_groups`) del usuario.
  Future<int> fetchGroupsCount(String userId) async {
    final safeUserId = requireValidUuid(userId, name: 'userId');
    try {
      final resp = await _client
          .from('game_groups')
          .select('id')
          .eq('user_id', safeUserId)
          .count(CountOption.exact);
      return resp.count;
    } catch (e) {
      debugPrint('[ProfileRepository] Error contando colecciones: $e');
      return 0;
    }
  }

  Future<ProfileData> fetchProfileData(
    String userId, {
    bool isOwnProfile = false,
  }) async {
    final safeUserId = requireValidUuid(userId, name: 'userId');

    const userGameSelect = '$kUserGameColumns, games!inner($kGameCardColumns)';

    final results = await Future.wait<dynamic>([
      fetchUserProfile(safeUserId, isOwnProfile: isOwnProfile),
      _client
          .from('user_games')
          .select(userGameSelect)
          .eq('user_id', safeUserId)
          .eq('status', 'wishlist')
          .neq('is_steam_only', true)
          .order('updated_at', ascending: false)
          .limit(20)
          .count(CountOption.exact),
      _client
          .from('user_games')
          .select(userGameSelect)
          .eq('user_id', safeUserId)
          .eq('status', 'playing')
          .order('updated_at', ascending: false)
          .limit(20)
          .count(CountOption.exact),
      _client
          .from('user_games')
          .select(userGameSelect)
          .eq('user_id', safeUserId)
          .eq('status', 'to_play')
          .order('updated_at', ascending: false)
          .limit(20)
          .count(CountOption.exact),
      _client
          .from('user_games')
          .select(userGameSelect)
          .eq('user_id', safeUserId)
          .eq('status', 'beaten')
          .order('last_played_at', ascending: false, nullsFirst: false)
          .limit(20)
          .count(CountOption.exact),
      _client
          .from('user_games')
          .select('game_id, status')
          .eq('user_id', safeUserId)
          .limit(5000),
      _client
          .from('reviews')
          .select('game_id, rating, completion_type, created_at')
          .eq('user_id', safeUserId)
          .order('created_at', ascending: true)
          .limit(5000),
      fetchHallOfFame(safeUserId),
      _client
          .from('friendships')
          .select('requester_id')
          .eq('status', 'accepted')
          .or('requester_id.eq.$safeUserId,addressee_id.eq.$safeUserId')
          .count(CountOption.exact),
      fetchGroupsCount(safeUserId),
    ]);

    final userProfile = results[0] is Map
        ? Map<String, dynamic>.from(results[0] as Map)
        : null;
    final wishlistResp = results[1] as PostgrestResponse;
    final playingResp = results[2] as PostgrestResponse;
    final toPlayResp = results[3] as PostgrestResponse;
    final beatenResp = results[4] as PostgrestResponse;
    final allUserGamesRaw = results[5] is List ? results[5] as List : const [];
    final reviewsRows = (results[6] is List ? results[6] as List : const [])
        .whereType<Map>()
        .map((e) => Map<String, dynamic>.from(e))
        .toList();
    final rawHallOfFame = results[7] is List ? results[7] as List : const [];
    final friendsCount = (results[8] as PostgrestResponse).count;
    final groupsCount = results[9] as int;

    final currentStatusByGame = <int, String>{};
    for (final ug in allUserGamesRaw.whereType<Map>()) {
      final gid = (ug['game_id'] as num?)?.toInt();
      final status = ug['status']?.toString();
      if (gid != null && status != null) {
        currentStatusByGame[gid] = status;
      }
    }

    // Mapa de game_id → completion_type (orden ascendente = prevalece el último)
    // y ratings deduplicados (1 nota efectiva por juego para el histograma).
    final completionTypeMap = <int, String>{};
    final ratingByGame = <int, double>{};
    for (final row in reviewsRows) {
      final gameId = (row['game_id'] as num?)?.toInt();
      if (gameId != null) {
        final rawRating = row['rating'];
        if (rawRating is num) {
          ratingByGame[gameId] = rawRating.toDouble();
        }
        final ct = row['completion_type'];
        if (ct != null && ct.toString().isNotEmpty) {
          completionTypeMap[gameId] = ct.toString();
        }
      }
    }
    final ratings = ratingByGame.values.toList();

    // Platinos: juegos actualmente en estado 'completed', o en estado 'beaten'
    // cuya última reseña tiene completion_type == '100_percent'.
    final platinoGameIds = <int>{};
    for (final entry in currentStatusByGame.entries) {
      if (entry.value == 'completed' ||
          (entry.value == 'beaten' &&
              completionTypeMap[entry.key] == '100_percent')) {
        platinoGameIds.add(entry.key);
      }
    }

    final platinumGamesRaw = platinoGameIds.isEmpty
        ? const <dynamic>[]
        : await _client
              .from('user_games')
              .select(userGameSelect)
              .eq('user_id', safeUserId)
              .inFilter('game_id', platinoGameIds.toList())
              .order('last_played_at', ascending: false, nullsFirst: false)
              .limit(20) as List<dynamic>;

    List<dynamic> dataList(PostgrestResponse resp) =>
        resp.data is List ? resp.data as List<dynamic> : const [];

    return ProfileData(
      userProfile: userProfile,
      wishlistGames: _enrichList(
        dataList(wishlistResp),
        completionTypeMap: completionTypeMap,
      ),
      wishlistCount: wishlistResp.count,
      playingGames: _enrichList(
        dataList(playingResp),
        completionTypeMap: completionTypeMap,
      ),
      playingCount: playingResp.count,
      toPlayGames: _enrichList(
        dataList(toPlayResp),
        completionTypeMap: completionTypeMap,
      ),
      toPlayCount: toPlayResp.count,
      beatenGames: _enrichList(
        dataList(beatenResp),
        useLastPlayed: true,
        completionTypeMap: completionTypeMap,
      ),
      beatenCount: beatenResp.count,
      platinumGames: _enrichList(
        platinumGamesRaw,
        useLastPlayed: true,
        completionTypeMap: completionTypeMap,
      ),
      platinumCount: platinoGameIds.length,
      ratings: ratings,
      hallOfFame: _parseHallOfFame(rawHallOfFame),
      friendsCount: friendsCount,
      groupsCount: groupsCount,
    );
  }

  @visibleForTesting
  static List<Map<String, dynamic>> enrichList(
    List<dynamic> rawGames, {
    bool useLastPlayed = false,
  }) => _enrichList(rawGames, useLastPlayed: useLastPlayed);

  @visibleForTesting
  static List<Map<String, dynamic>?> parseHallOfFame(
    List<dynamic> rawHallOfFame,
  ) => _parseHallOfFame(rawHallOfFame);

  static List<Map<String, dynamic>> _enrichList(
    List<dynamic> rawGames, {
    bool useLastPlayed = false,
    Map<int, String> completionTypeMap = const {},
  }) {
    final result = <Map<String, dynamic>>[];
    for (final row in rawGames) {
      final gameData = _enrichGameData(
        row,
        useLastPlayed: useLastPlayed,
        completionTypeMap: completionTypeMap,
      );
      if (gameData != null) {
        result.add(gameData);
      }
    }
    return result;
  }

  static Map<String, dynamic>? _enrichGameData(
    dynamic row, {
    bool useLastPlayed = false,
    Map<int, String> completionTypeMap = const {},
  }) {
    if (row is! Map) return null;
    final gameData = row['games'];
    if (gameData is! Map) return null;

    final enriched = Map<String, dynamic>.from(gameData);
    final rating = (row['rating'] as num? ?? 0).toDouble();
    enriched['user_rating'] = rating;

    // Propagar completion_type desde el mapa global de reviews
    final gameId = (row['game_id'] as num?)?.toInt();
    if (gameId != null) {
      final ct = completionTypeMap[gameId];
      if (ct != null) enriched['completion_type'] = ct;
    }

    final updatedAt = row['updated_at']?.toString() ?? '';
    final lastPlayedAt = row['last_played_at']?.toString() ?? updatedAt;
    enriched['_sort_date'] = useLastPlayed ? lastPlayedAt : updatedAt;

    return enriched;
  }

  static List<Map<String, dynamic>?> _parseHallOfFame(
    List<dynamic> rawHallOfFame,
  ) {
    final result = List<Map<String, dynamic>?>.filled(5, null);
    try {
      for (final row in rawHallOfFame) {
        if (row is! Map) continue;
        final order = (row['pin_order'] as num?)?.toInt();
        if (order == null || order < 1 || order > 5) continue;
        final gameData = row['games'];
        if (gameData is! Map) continue;
        result[order - 1] = Map<String, dynamic>.from(gameData);
      }
    } catch (e) {
      debugPrint('[ProfileRepository] Error parseando hall of fame: $e');
    }
    return result;
  }

  Future<List<GenreRadarEntry>> fetchGenreRadarEntries(String userId) async {
    final trimmedUserId = userId.trim();
    if (trimmedUserId.isEmpty) return [];

    final rows = await _client
        .from('user_games')
        .select(
          'game_id, status, play_time_hours, last_played_at, updated_at, '
          'games!inner(igdb_id, title, cover_url, genres)',
        )
        .eq('user_id', trimmedUserId)
        .inFilter('status', const ['beaten', 'completed'])
        .limit(5000);

    final entries = <GenreRadarEntry>[];

    for (final row in (rows as List).whereType<Map>()) {
      final rawGame = row['games'];
      if (rawGame is! Map) continue;

      final parsedGenres = Game.parseGenres(rawGame['genres']);
      final genres = List<String>.unmodifiable(
        parsedGenres.where((g) => g.toLowerCase() != 'indie'),
      );
      if (genres.isEmpty) continue;

      final lastPlayed = row['last_played_at'] != null
          ? DateTime.tryParse(row['last_played_at'].toString())
          : null;
      final updated = row['updated_at'] != null
          ? DateTime.tryParse(row['updated_at'].toString())
          : null;
      final effectiveDate = lastPlayed ?? updated;
      if (effectiveDate == null) continue;

      final gameId = (row['game_id'] as num?)?.toInt();
      if (gameId == null) continue;

      entries.add(
        GenreRadarEntry(
          gameId: gameId,
          gameTitle: rawGame['title']?.toString() ?? '',
          coverUrl: rawGame['cover_url']?.toString(),
          genres: genres,
          hours: (row['play_time_hours'] as num?)?.toDouble() ?? 0.0,
          effectiveDate: effectiveDate,
        ),
      );
    }

    return entries;
  }

  /// Devuelve el Salón de la Fama parseado en 5 slots (`null` si slot vacío).
  Future<List<Map<String, dynamic>?>> fetchParsedHallOfFame(
    String userId,
  ) async {
    final raw = await fetchHallOfFame(userId);
    return _parseHallOfFame(raw);
  }

  /// Devuelve los juegos terminados (`beaten` o `completed`) del usuario actual para el
  /// selector del Salón de la Fama.
  Future<List<Map<String, dynamic>>> fetchBeatenGamesForHallOfFame() async {
    final userId = currentUserId;
    if (userId == null) return [];
    final res = await _client
        .from('user_games')
        .select('games($kGameCardColumns)')
        .eq('user_id', userId)
        .inFilter('status', const ['beaten', 'completed'])
        .order('updated_at', ascending: false)
        .limit(2000);
    return (res as List<dynamic>)
        .where((e) => e is Map && e['games'] is Map)
        .map((e) => Map<String, dynamic>.from((e as Map)['games'] as Map))
        .toList();
  }

  /// Fija [gameId] en el slot [pinOrder] (1..5) del Salón de la Fama.
  Future<void> upsertHallOfFameSlot({
    required int pinOrder,
    required int gameId,
  }) async {
    final userId = requireAuthenticatedUserId(_client);
    await _client.from('hall_of_fame').upsert({
      'user_id': userId,
      'game_id': gameId,
      'pin_order': pinOrder,
    }, onConflict: 'user_id, pin_order');
  }

  /// Elimina el juego fijado en el slot [pinOrder] (1..5) del Salón de la Fama.
  Future<void> removeHallOfFameSlot(int pinOrder) async {
    final userId = requireAuthenticatedUserId(_client);
    await _client
        .from('hall_of_fame')
        .delete()
        .eq('user_id', userId)
        .eq('pin_order', pinOrder);
  }

  /// Sube una imagen de avatar o banner a Supabase Storage y devuelve su URL pública.
  /// Lanza excepción si el usuario no está autenticado o falla la subida.
  Future<String> uploadProfileImage({
    required String bucket,
    required Uint8List bytes,
    required String ext,
    String? contentType,
  }) async {
    final userId = requireAuthenticatedUserId(_client);
    final timestamp = DateTime.now().millisecondsSinceEpoch;
    final filePath = '$userId/$timestamp.$ext';

    await _client.storage
        .from(bucket)
        .uploadBinary(
          filePath,
          bytes,
          fileOptions: FileOptions(
            contentType: contentType ?? 'image/jpeg',
            upsert: true,
          ),
        );

    return _client.storage.from(bucket).getPublicUrl(filePath);
  }

  /// Elimina una imagen previa de perfil (`avatars` / `banners`) usando su URL pública.
  /// Solo borra rutas bajo la carpeta del usuario autenticado (best-effort).
  Future<void> deleteProfileImageByUrl({
    required String bucket,
    required String? publicUrl,
  }) async {
    if (publicUrl == null || publicUrl.trim().isEmpty) return;
    final userId = currentUserId;
    if (userId == null || userId.isEmpty) return;

    final path = StorageUtils.extractBucketPath(publicUrl, bucket);
    if (path == null || !path.startsWith('$userId/')) return;

    try {
      await _client.storage.from(bucket).remove([path]);
    } catch (e) {
      debugPrint(
        '[ProfileRepository] Error removing previous $bucket image ($path): $e',
      );
    }
  }

  /// Comprueba si un `username` ya está registrado por otro usuario.
  Future<bool> isUsernameTaken(String username, {String? excludeUserId}) async {
    var query = _client
        .from('users')
        .select('id')
        .eq('username', username);
    if (excludeUserId != null && excludeUserId.isNotEmpty) {
      query = query.neq('id', excludeUserId);
    }
    final existingUser = await query.maybeSingle();
    return existingUser != null;
  }

  /// Actualiza los campos públicos del perfil en `users`.
  Future<void> updateProfile({
    required String username,
    required String displayName,
    required String bio,
    required List<String> platforms,
    required String? avatarUrl,
    required String? bannerUrl,
  }) async {
    final userId = requireAuthenticatedUserId(_client);
    await _client
        .from('users')
        .update({
          'username': username,
          'display_name': displayName.isEmpty ? username : displayName,
          'bio': bio,
          'platforms': platforms,
          'avatar_url': avatarUrl,
          'banner_url': bannerUrl,
        })
        .eq('id', userId);
  }

  List<String> _resolveFilterNames(
    List<int> ids,
    List<Map<String, dynamic>> items,
  ) {
    if (ids.isEmpty) return const [];
    final byId = <int, String>{
      for (final item in items)
        if (item['id'] is int && item['name'] is String)
          item['id'] as int: item['name'] as String,
    };
    return [
      for (final id in ids)
        if (byId.containsKey(id)) byId[id]!,
    ];
  }

  PostgrestFilterBuilder<List<Map<String, dynamic>>> _applyJsonbOrFilter(
    PostgrestFilterBuilder<List<Map<String, dynamic>>> query, {
    required String column,
    required List<String> names,
    bool matchNameObject = false,
  }) {
    final uniqueNames = names
        .map((n) => n.trim())
        .where((n) => n.isNotEmpty)
        .toSet()
        .toList();
    if (uniqueNames.isEmpty) return query;

    final clauses = <String>[];
    for (final name in uniqueNames) {
      final stringArray = jsonEncode([name]);
      clauses.add('$column.cs.${jsonEncode(stringArray)}');
      if (matchNameObject) {
        final objectArray = jsonEncode([
          {'name': name},
        ]);
        clauses.add('$column.cs.${jsonEncode(objectArray)}');
      }
    }
    return query.or(clauses.join(','), referencedTable: 'games');
  }

  /// Consulta una página filtrada y ordenada de la biblioteca de [userId].
  Future<({
    List<Map<String, dynamic>> items,
    bool hasMore,
    List<int>? cachedPlatinoIds,
    Map<int, String>? completionTypeMap,
  })> fetchProfileGamesPage({
    required String userId,
    required String? status,
    required String searchQuery,
    List<int> genres = const [],
    List<int> themes = const [],
    List<int> gameModes = const [],
    List<int> playerPerspectives = const [],
    List<int> platforms = const [],
    List<int> categories = const [],
    String sortBy = 'last_played_at',
    bool sortAscending = false,
    required int page,
    int pageSize = 30,
    List<int>? cachedPlatinoIds,
    required bool loadCompletionTypes,
  }) async {
    var query = _client
        .from('user_games')
        .select('$kUserGameColumns, games!inner($kGameDetailColumns)')
        .eq('user_id', userId);

    final trimmedSearch = searchQuery.trim();
    if (trimmedSearch.isNotEmpty) {
      query = query.ilike(
        'games.title',
        '%${escapeLikePattern(trimmedSearch)}%',
      );
    }

    if (genres.isNotEmpty) {
      query = _applyJsonbOrFilter(
        query,
        column: 'genres',
        names: _resolveFilterNames(genres, IgdbConstants.genres),
      );
    }
    if (themes.isNotEmpty) {
      query = _applyJsonbOrFilter(
        query,
        column: 'themes',
        names: _resolveFilterNames(themes, IgdbConstants.themes),
        matchNameObject: true,
      );
    }
    if (gameModes.isNotEmpty) {
      query = _applyJsonbOrFilter(
        query,
        column: 'game_modes',
        names: _resolveFilterNames(gameModes, IgdbConstants.gameModes),
        matchNameObject: true,
      );
    }
    if (playerPerspectives.isNotEmpty) {
      query = _applyJsonbOrFilter(
        query,
        column: 'player_perspectives',
        names: _resolveFilterNames(
          playerPerspectives,
          IgdbConstants.playerPerspectives,
        ),
        matchNameObject: true,
      );
    }
    if (platforms.isNotEmpty) {
      final platformNames = <String>[
        for (final id in platforms) ...IgdbConstants.platformDbNamesForId(id),
      ];
      query = _applyJsonbOrFilter(
        query,
        column: 'platforms',
        names: platformNames,
      );
    }
    if (categories.isNotEmpty) {
      final ids = categories.join(',');
      final catClauses = <String>[
        'game_type.in.($ids)',
        'and(game_type.is.null,category.in.($ids))',
        if (categories.contains(0)) 'and(game_type.is.null,category.is.null)',
      ];
      query = query.or(catClauses.join(','), referencedTable: 'games');
    }

    List<int>? nextPlatinoIds = cachedPlatinoIds;
    if (status == 'completed') {
      if (nextPlatinoIds == null) {
        final platinoFutures = await Future.wait<dynamic>([
          _client
              .from('user_games')
              .select('game_id, status')
              .eq('user_id', userId)
              .inFilter('status', ['beaten', 'completed'])
              .limit(5000),
          _client
              .from('reviews')
              .select('game_id, completion_type, created_at')
              .eq('user_id', userId)
              .order('created_at', ascending: true)
              .limit(5000),
        ]);
        final ugRows = (platinoFutures[0] as List).whereType<Map>();
        final revRows = (platinoFutures[1] as List).whereType<Map>();

        final latestCtByGame = <int, String>{};
        for (final r in revRows) {
          final gid = (r['game_id'] as num?)?.toInt();
          final ct = r['completion_type']?.toString();
          if (gid != null && ct != null && ct.isNotEmpty) {
            latestCtByGame[gid] = ct;
          }
        }

        final ids = <int>{};
        for (final ug in ugRows) {
          final gid = (ug['game_id'] as num?)?.toInt();
          final st = ug['status']?.toString();
          if (gid == null) continue;
          if (st == 'completed' ||
              (st == 'beaten' && latestCtByGame[gid] == '100_percent')) {
            ids.add(gid);
          }
        }
        nextPlatinoIds = ids.toList();
      }

      if (nextPlatinoIds.isEmpty) {
        query = query.inFilter('game_id', [-1]);
      } else {
        query = query.inFilter('game_id', nextPlatinoIds);
      }
    } else if (status == 'beaten') {
      query = query.eq('status', 'beaten');
    } else if (status == 'dropped') {
      query = query.inFilter('status', ['abandoned', 'on_hold']);
    } else if (status != null) {
      query = query.eq('status', status);
      if (status == 'wishlist') {
        query = query.neq('is_steam_only', true);
      }
    }

    PostgrestTransformBuilder<List<Map<String, dynamic>>> orderQuery;
    switch (sortBy) {
      case 'title':
        orderQuery = query.order('games(title)', ascending: sortAscending);
        break;
      case 'release_date':
        orderQuery = query.order(
          'games(release_date)',
          ascending: sortAscending,
        );
        break;
      case 'rating':
        orderQuery = query.order('rating', ascending: sortAscending);
        break;
      case 'metacritic_score':
        orderQuery = query.order(
          'games(metacritic_score)',
          ascending: sortAscending,
          nullsFirst: false,
        );
        break;
      case 'last_played_at':
      default:
        orderQuery = query.order(
          'last_played_at',
          ascending: sortAscending,
          nullsFirst: false,
        );
        break;
    }

    final from = page * pageSize;
    final to = from + pageSize - 1;
    final res = await orderQuery.range(from, to);

    final newItems = List<Map<String, dynamic>>.from(
      res,
    ).where((r) => r['games'] != null).toList();

    Map<int, String>? completionMap;
    final skipCompletionMap = status == 'wishlist' || status == 'to_play';
    if (loadCompletionTypes && !skipCompletionMap) {
      final reviewsRes = await _client
          .from('reviews')
          .select('game_id, completion_type')
          .eq('user_id', userId)
          .order('created_at', ascending: true)
          .limit(5000);
      final map = <int, String>{};
      for (final row in (reviewsRes as List).whereType<Map>()) {
        final gameId = (row['game_id'] as num?)?.toInt();
        final ct = row['completion_type']?.toString();
        if (gameId != null && ct != null && ct.isNotEmpty) {
          map[gameId] = ct;
        }
      }
      completionMap = map;
    }

    return (
      items: newItems,
      hasMore: newItems.length >= pageSize,
      cachedPlatinoIds: nextPlatinoIds,
      completionTypeMap: completionMap,
    );
  }

  /// Suscribe a cambios en tiempo real de `currently_playing_*` en `public.users`.
  RealtimeUnsubscribe? subscribeUserCurrentlyPlaying({
    required String userId,
    required String channelSuffix,
    required void Function(int? appId, String? appName) onChanged,
  }) {
    final client = _clientOrNull;
    if (client == null || userId.isEmpty) return null;

    final channelName = 'public:users:$userId:$channelSuffix';
    final channel = client
        .channel(channelName)
        .onPostgresChanges(
          event: PostgresChangeEvent.update,
          schema: 'public',
          table: 'users',
          filter: PostgresChangeFilter(
            type: PostgresChangeFilterType.eq,
            column: 'id',
            value: userId,
          ),
          callback: (payload) {
            final appId = (payload.newRecord['currently_playing_appid'] as num?)
                ?.toInt();
            final appName = payload.newRecord['currently_playing_name']
                ?.toString();
            onChanged(appId, appName);
          },
        )
        .subscribe();

    return () async {
      await client.removeChannel(channel);
    };
  }
}
