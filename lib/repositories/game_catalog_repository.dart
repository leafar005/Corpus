import 'package:flutter/foundation.dart';
import 'package:supabase_flutter/supabase_flutter.dart';

import '../models/models.dart';
import '../utils/igdb_constants.dart';

dynamic _firstOf(dynamic list) {
  if (list is List && list.isNotEmpty && list.first is Map) return list.first;
  return null;
}

/// Repositorio compartido para upsert y backfill completo del catálogo `games`,
/// unificado entre [ReviewRepository] y [GameGroupRepository].
class GameCatalogRepository {
  GameCatalogRepository({SupabaseClient? client}) : _injectedClient = client;

  final SupabaseClient? _injectedClient;

  SupabaseClient get _client => _injectedClient ?? Supabase.instance.client;

  static final Set<int> _backfilledGameIds = <int>{};

  static void clearBackfillCacheForTesting() => _backfilledGameIds.clear();

  static String? _nonEmptyString(dynamic value) {
    final str = value?.toString().trim();
    if (str == null || str.isEmpty || str == 'null') return null;
    return str;
  }

  static bool _isValidDeveloper(dynamic value) {
    final str = _nonEmptyString(value);
    return str != null &&
        str != 'Desconocido' &&
        str != 'Desarrollador desconocido';
  }

  static List<dynamic>? _nonEmptyList(dynamic value) {
    if (value is List && value.isNotEmpty) return value;
    return null;
  }

  static int? resolveCatalogCategory(
    Map<String, dynamic> primary,
    Map<String, dynamic> secondary, {
    int? fallback = 0,
  }) {
    final dynamic rawCat =
        primary['game_type'] ??
        primary['category'] ??
        secondary['game_type'] ??
        secondary['category'];
    final int? catId = (rawCat is num)
        ? rawCat.toInt()
        : int.tryParse(rawCat?.toString() ?? '');
    if (rawCat == null &&
        primary['parent_game'] == null &&
        secondary['parent_game'] == null &&
        primary['version_parent'] == null &&
        secondary['version_parent'] == null) {
      return fallback;
    }
    final String title =
        _nonEmptyString(primary['title']) ??
        _nonEmptyString(secondary['title']) ??
        'Desconocido';
    final bool hasParent =
        primary['parent_game'] != null || secondary['parent_game'] != null;
    final bool hasVersion =
        primary['version_parent'] != null ||
        secondary['version_parent'] != null;
    return IgdbConstants.resolveCategory(
          catId,
          title,
          hasParentGame: hasParent,
          hasVersionParent: hasVersion,
          summary:
              _nonEmptyString(primary['summary']) ??
              _nonEmptyString(secondary['summary']),
        ) ??
        fallback;
  }

  /// Persiste el catálogo de juego en Supabase (upsert por `igdb_id`).
  /// Si ya existía una fila esqueleto sin portada/metadatos, lanza también el
  /// backfill via `igdb-proxy` (`service_role`).
  Future<void> upsertFromMaps({
    required dynamic igdbId,
    required Map<String, dynamic> gameData,
    Map<String, dynamic> enrichedData = const {},
  }) async {
    try {
      final resolvedCover =
          _nonEmptyString(gameData['cover_url']) ??
          _nonEmptyString(enrichedData['cover_url']);
      final resolvedReleaseDate =
          (_nonEmptyString(gameData['release_date']) ??
                  _nonEmptyString(enrichedData['release_date']))
              ?.split('T')[0];
      final resolvedDeveloper = _isValidDeveloper(gameData['developer'])
          ? gameData['developer']
          : (_isValidDeveloper(enrichedData['developer'])
                ? enrichedData['developer']
                : null);
      final resolvedSummary =
          _nonEmptyString(gameData['summary']) ??
          _nonEmptyString(enrichedData['summary']);
      final resolvedGenres =
          _nonEmptyList(gameData['genres']) ??
          _nonEmptyList(enrichedData['genres']);
      final resolvedPlatforms =
          _nonEmptyList(gameData['platforms']) ??
          _nonEmptyList(enrichedData['platforms']);
      final resolvedThemes =
          _nonEmptyList(gameData['themes']) ??
          _nonEmptyList(enrichedData['themes']);
      final resolvedGameModes =
          _nonEmptyList(gameData['game_modes']) ??
          _nonEmptyList(enrichedData['game_modes']);
      final resolvedPerspectives =
          _nonEmptyList(gameData['player_perspectives']) ??
          _nonEmptyList(enrichedData['player_perspectives']);
      final resolvedCategory = resolveCatalogCategory(gameData, enrichedData);

      await _client
          .from('games')
          .upsert(
            {
              'igdb_id': igdbId,
              'title':
                  _nonEmptyString(gameData['title']) ??
                  _nonEmptyString(gameData['name']) ??
                  _nonEmptyString(enrichedData['title']) ??
                  _nonEmptyString(enrichedData['name']) ??
                  'Desconocido',
              'cover_url': resolvedCover,
              'release_date': resolvedReleaseDate,
              'genres': resolvedGenres,
              'category': resolvedCategory,
              'parent_game': () {
                final pg =
                    gameData['parent_game'] ?? enrichedData['parent_game'];
                if (pg is Map) return pg['id'] ?? pg['igdb_id'];
                return pg;
              }(),
              'version_parent': () {
                final vp =
                    gameData['version_parent'] ??
                    enrichedData['version_parent'];
                if (vp is Map) return vp['id'] ?? vp['igdb_id'];
                return vp;
              }(),
              'themes': resolvedThemes,
              'game_modes': resolvedGameModes,
              'player_perspectives': resolvedPerspectives,
              'platforms': resolvedPlatforms,
              'summary': resolvedSummary,
              'developer': resolvedDeveloper,
              'collection': () {
                final primaryCol =
                    gameData['collection'] ?? _firstOf(gameData['collections']);
                final fallbackCol =
                    enrichedData['collection'] ??
                    _firstOf(enrichedData['collections']);
                dynamic col;
                if (primaryCol is Map && primaryCol['id'] != null) {
                  col = primaryCol;
                } else if (fallbackCol is Map && fallbackCol['id'] != null) {
                  col = fallbackCol;
                } else {
                  col = primaryCol ?? fallbackCol;
                }
                if (col is Map && col['id'] != null) return col;
                if (col is String && col != 'null' && col.isNotEmpty) {
                  return {'name': col};
                }
                return null;
              }(),
              'franchises': () {
                final primaryFrs = gameData['franchises'];
                final fallbackFrs = enrichedData['franchises'];
                final hasPrimaryIds =
                    primaryFrs is List &&
                    primaryFrs.any((f) => f is Map && f['id'] != null);
                final hasFallbackIds =
                    fallbackFrs is List &&
                    fallbackFrs.any((f) => f is Map && f['id'] != null);
                final frs = (!hasPrimaryIds && hasFallbackIds)
                    ? fallbackFrs
                    : (primaryFrs ?? fallbackFrs);
                if (frs is List && frs.isNotEmpty) {
                  return frs
                      .map(
                        (f) => f is Map
                            ? {'id': f['id'], 'name': f['name']}
                            : {'name': f.toString()},
                      )
                      .toList();
                }
                return const <Map<String, dynamic>>[];
              }(),
              'game_engines':
                  gameData['game_engines'] ?? enrichedData['game_engines'],
            },
            onConflict: 'igdb_id',
            ignoreDuplicates: true,
          );

      final int? parsedIgdbId = igdbId is int
          ? igdbId
          : int.tryParse(igdbId.toString());
      if (parsedIgdbId != null && resolvedCover != null) {
        await backfillCoverUrl(
          igdbId: parsedIgdbId,
          enrichedData: {
            'cover_url': resolvedCover,
            'release_date': ?resolvedReleaseDate,
            'summary': ?resolvedSummary,
            'developer': ?resolvedDeveloper,
            'platforms': ?resolvedPlatforms,
            'genres': ?resolvedGenres,
            'themes': ?resolvedThemes,
            'game_modes': ?resolvedGameModes,
            'player_perspectives': ?resolvedPerspectives,
            'category': ?resolvedCategory,
          },
          currentCoverUrl: null,
        );
      }
    } catch (e) {
      debugPrint('[GameCatalogRepository] Game catalog upsert error: $e');
      rethrow;
    }
  }

  /// Persiste un [Game] tipado completo en `public.games`.
  Future<void> ensureGame(Game game) =>
      upsertFromMaps(igdbId: game.igdbId, gameData: game.toMap());

  /// Completa metadatos faltantes (portada, plataformas, géneros, etc.) vía
  /// `igdb-proxy` evitando el bloqueo RLS de `UPDATE` en `public.games`.
  Future<void> backfillCoverUrl({
    required int igdbId,
    required Map<String, dynamic> enrichedData,
    required String? currentCoverUrl,
  }) async {
    if (_client.auth.currentUser == null) return;
    if (_backfilledGameIds.contains(igdbId)) return;

    final missingCover = currentCoverUrl == null || currentCoverUrl.isEmpty;
    final enrichedPlatforms = _nonEmptyList(enrichedData['platforms']);
    final hasPlatforms = enrichedPlatforms != null;
    if ((!missingCover || _nonEmptyString(enrichedData['cover_url']) == null) &&
        !hasPlatforms) {
      return;
    }

    try {
      final existing = await _client
          .from('games')
          .select('cover_url, platforms, genres, developer')
          .eq('igdb_id', igdbId)
          .maybeSingle();
      if (existing != null &&
          _nonEmptyString(existing['cover_url']) != null &&
          _nonEmptyList(existing['platforms']) != null &&
          _nonEmptyList(existing['genres']) != null &&
          _isValidDeveloper(existing['developer'])) {
        _backfilledGameIds.add(igdbId);
        return;
      }
    } catch (_) {
      // Si falla la comprobación previa, seguimos con el backfill normal.
    }

    final coverUrl =
        _nonEmptyString(enrichedData['cover_url']) ??
        (!missingCover ? currentCoverUrl : null);
    final releaseDate = _nonEmptyString(
      enrichedData['release_date'],
    )?.split('T')[0];
    final summary = _nonEmptyString(enrichedData['summary']);
    final developer = _isValidDeveloper(enrichedData['developer'])
        ? enrichedData['developer']
        : null;
    final genres = _nonEmptyList(enrichedData['genres']);
    final themes = _nonEmptyList(enrichedData['themes']);
    final gameModes = _nonEmptyList(enrichedData['game_modes']);
    final perspectives = _nonEmptyList(enrichedData['player_perspectives']);
    final category = resolveCatalogCategory(
      enrichedData,
      const {},
      fallback: null,
    );

    final payload = <String, dynamic>{
      'igdb_id': igdbId,
      'cover_url': ?coverUrl,
      'release_date': ?releaseDate,
      'summary': ?summary,
      'developer': ?developer,
      'platforms': ?enrichedPlatforms,
      'genres': ?genres,
      'themes': ?themes,
      'game_modes': ?gameModes,
      'player_perspectives': ?perspectives,
      'category': ?category,
    };
    if (payload.length <= 1) return;

    try {
      await _client.functions.invoke(
        'igdb-proxy',
        body: {'endpoint': 'backfill_game', 'game': payload},
      );
      _backfilledGameIds.add(igdbId);
    } catch (e) {
      debugPrint('[GameCatalogRepository] Error en backfill de cover_url: $e');
    }
  }
}
