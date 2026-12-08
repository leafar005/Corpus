import 'dart:convert';
import 'package:flutter/foundation.dart';
import 'package:supabase_flutter/supabase_flutter.dart';
import 'package:csv/csv.dart';
import 'package:corpus/globals.dart';
import 'package:corpus/services/igdb_service.dart';
import 'package:corpus/utils/corpus_logger.dart';
import 'package:corpus/utils/stash_json_to_csv_converter.dart';
import 'package:corpus/utils/isolate_runner.dart';
import 'package:corpus/models/game_status.dart';
import 'package:corpus/utils/igdb_constants.dart';

class CsvGameRow {
  String title;
  int? igdbId;
  int? releaseYear;
  String status;
  double? rating;
  String? comment;
  String? platform;
  double? playTimeHours;
  String? completionType;
  String? dateAdded;
  double? ratingGameplay;
  double? ratingNarrative;
  double? ratingSoundtrack;
  double? ratingVisuals;
  bool isReplay;
  int? replayNumber;
  DateTime? playedFrom;
  DateTime? playedUntil;
  int? progressPercent;
  DateTime? reviewDate;

  String matchStatus; // 'matched', 'ambiguous', 'notFound'
  Map<String, dynamic>? igdbData;
  List<dynamic> candidates;

  bool steamOwned;
  int? steamPlaytimeMinutes;
  bool isSteamOnly;
  String? steamLastPlayedAt;

  CsvGameRow({
    required this.title,
    this.igdbId,
    this.releaseYear,
    required this.status,
    this.rating,
    this.comment,
    this.platform,
    this.playTimeHours,
    this.completionType,
    this.dateAdded,
    this.ratingGameplay,
    this.ratingNarrative,
    this.ratingSoundtrack,
    this.ratingVisuals,
    this.isReplay = false,
    this.replayNumber,
    this.playedFrom,
    this.playedUntil,
    this.progressPercent,
    this.reviewDate,
    this.matchStatus = 'notFound',
    this.igdbData,
    this.candidates = const [],
    this.steamOwned = false,
    this.steamPlaytimeMinutes,
    this.isSteamOnly = false,
    this.steamLastPlayedAt,
  });
}

class ImportService {
  static final _log = CorpusLogger('ImportService');
  static const List<String> _recognizedTitleHeaders = [
    'title',
    'name',
    'game',
    'juego',
    'titulo',
    'título',
  ];

  /// Repara caracteres UTF-8 rotos (mojibake) delegando en
  /// [StashJsonToCsvConverter.fixEncoding] (compatible con Windows-1252 y emojis).
  static String fixEncoding(String text) =>
      StashJsonToCsvConverter.fixEncoding(text);

  /// Decodifica bytes como UTF-8 estricto y recurre a Windows-1252 si el archivo
  /// contiene secuencias ANSI/Excel heredadas.
  @visibleForTesting
  static String decodeFileBytes(Uint8List fileBytes) {
    if (fileBytes.isEmpty) return '';
    String decoded;
    try {
      decoded = utf8.decode(fileBytes);
    } on FormatException {
      decoded = StashJsonToCsvConverter.decodeCp1252Bytes(fileBytes);
    }
    if (decoded.startsWith('\uFEFF')) {
      decoded = decoded.substring(1);
    }
    return decoded;
  }

  static List<dynamic> getNames(dynamic field) {
    if (field == null) return [];
    if (field is List) {
      return field
          .map((e) => e is Map ? (e['name'] ?? e.toString()) : e)
          .toList();
    }
    return [field.toString()];
  }

  static CsvGameRow? _buildRow({
    required String rawTitle,
    String? rawIgdbId,
    String? rawReleaseYear,
    String? rawStatus,
    String? rawRating,
    String? rawComment,
    String? rawPlatform,
    String? rawPlayTimeHours,
    String? rawCompletionType,
    String? rawDateAdded,
  }) {
    final title = fixEncoding(rawTitle.trim());
    if (title.isEmpty) return null;

    int? igdbId;
    if (rawIgdbId != null && rawIgdbId.isNotEmpty) {
      igdbId = int.tryParse(rawIgdbId.split('.').first);
    }

    int? releaseYear;
    if (rawReleaseYear != null && rawReleaseYear.isNotEmpty) {
      releaseYear = int.tryParse(rawReleaseYear.split('.').first);
    }

    final cleanStatus = GameStatus.fromStringOrDefault(
      rawStatus,
      fallback: GameStatus.wishlist,
    ).dbValue;

    double? cleanRating;
    if (rawRating != null && rawRating.isNotEmpty) {
      final parsed = double.tryParse(rawRating.trim().replaceAll(',', '.'));
      if (parsed != null && parsed > 0.0) {
        if (parsed > 10.0 && parsed <= 100.0) {
          cleanRating = parsed / 10.0;
        } else if (parsed <= 10.0) {
          cleanRating = parsed;
        }
      }
    }

    String? comment;
    if (rawComment != null) {
      final c = fixEncoding(rawComment.trim());
      if (c.isNotEmpty && c != 'nan' && c != 'null') comment = c;
    }

    String? platform;
    if (rawPlatform != null) {
      final p = rawPlatform.trim().toLowerCase();
      if (p.isNotEmpty && p != 'nan' && p != 'null') platform = p;
    }

    double? playTimeHours;
    if (rawPlayTimeHours != null && rawPlayTimeHours.isNotEmpty) {
      final t = double.tryParse(rawPlayTimeHours.trim().replaceAll(',', '.'));
      if (t != null && t > 0) playTimeHours = t;
    }

    String? completionType;
    if (rawCompletionType != null) {
      final ct = rawCompletionType.trim().toLowerCase();
      if (ct.isNotEmpty && ct != 'nan' && ct != 'null') {
        completionType = normalizeCompletionType(ct);
      }
    }

    String? dateAdded;
    if (rawDateAdded != null) {
      dateAdded = normalizeIsoDate(rawDateAdded);
    }

    return CsvGameRow(
      title: title,
      igdbId: igdbId,
      releaseYear: releaseYear,
      status: cleanStatus,
      rating: cleanRating,
      comment: comment,
      platform: platform,
      playTimeHours: playTimeHours,
      completionType: completionType,
      dateAdded: dateAdded,
    );
  }

  static Future<List<CsvGameRow>> parseCsv(Uint8List fileBytes) {
    return runInBackgroundIsolate(() => _parseCsvSync(fileBytes));
  }

  static List<CsvGameRow> _parseCsvSync(Uint8List fileBytes) {
    final String content = decodeFileBytes(
      fileBytes,
    ).replaceAll('\r\n', '\n').replaceAll('\r', '\n');
    final List<List<dynamic>> rows = const CsvToListConverter(
      shouldParseNumbers: false,
      eol: '\n',
    ).convert(content);
    if (rows.isEmpty) return [];

    final List<String> headers = rows.first
        .map((e) => fixEncoding(e.toString()).toLowerCase().trim())
        .toList();

    int titleIdx = -1;
    for (final alias in _recognizedTitleHeaders) {
      titleIdx = headers.indexOf(alias);
      if (titleIdx != -1) break;
    }
    if (titleIdx == -1) {
      if (headers.length == 1) {
        titleIdx = 0;
      } else {
        throw const FormatException(
          'El CSV no contiene una columna de título reconocida (title, name, game, juego, título).',
        );
      }
    }
    int idIdx = headers.indexOf('igdb_id');
    if (idIdx == -1) idIdx = headers.indexOf('id');
    int yearIdx = headers.indexOf('release_year');
    if (yearIdx == -1) yearIdx = headers.indexOf('year');
    int statusIdx = headers.indexOf('status');
    if (statusIdx == -1) statusIdx = headers.indexOf('estado');
    int ratingIdx = headers.indexOf('rating');
    if (ratingIdx == -1) ratingIdx = headers.indexOf('nota');
    if (ratingIdx == -1) ratingIdx = headers.indexOf('score');
    int commentIdx = headers.indexOf('comment');
    if (commentIdx == -1) commentIdx = headers.indexOf('review');
    if (commentIdx == -1) commentIdx = headers.indexOf('reseña');
    int platformIdx = headers.indexOf('platform');
    if (platformIdx == -1) platformIdx = headers.indexOf('plataforma');
    int timeIdx = headers.indexOf('play_time_hours');
    if (timeIdx == -1) timeIdx = headers.indexOf('hours');
    if (timeIdx == -1) timeIdx = headers.indexOf('time');
    if (timeIdx == -1) timeIdx = headers.indexOf('horas');
    int completionIdx = headers.indexOf('completion_type');
    if (completionIdx == -1) completionIdx = headers.indexOf('completion');
    int dateIdx = headers.indexOf('date_added');
    if (dateIdx == -1) dateIdx = headers.indexOf('created_at');
    if (dateIdx == -1) dateIdx = headers.indexOf('date');

    String? cell(List<dynamic> row, int idx) =>
        (idx != -1 && idx < row.length && row[idx] != null)
        ? row[idx].toString()
        : null;

    final List<CsvGameRow> parsedRows = [];
    for (int i = 1; i < rows.length; i++) {
      final row = rows[i];
      if (row.isEmpty || row.length <= titleIdx) continue;

      final built = _buildRow(
        rawTitle: row[titleIdx].toString(),
        rawIgdbId: cell(row, idIdx),
        rawReleaseYear: cell(row, yearIdx),
        rawStatus: cell(row, statusIdx),
        rawRating: cell(row, ratingIdx),
        rawComment: cell(row, commentIdx),
        rawPlatform: cell(row, platformIdx),
        rawPlayTimeHours: cell(row, timeIdx),
        rawCompletionType: cell(row, completionIdx),
        rawDateAdded: cell(row, dateIdx),
      );
      if (built != null) parsedRows.add(built);
    }

    return parsedRows;
  }

  static Future<List<CsvGameRow>> parseStashJson(Uint8List fileBytes) {
    return runInBackgroundIsolate(() => _parseStashJsonSync(fileBytes));
  }

  static List<CsvGameRow> _parseStashJsonSync(Uint8List fileBytes) {
    final String jsonString = decodeFileBytes(fileBytes);
    final dynamic data = jsonDecode(jsonString);
    final extracted = StashJsonToCsvConverter.extractRows(data);

    final List<CsvGameRow> parsedRows = [];
    for (final e in extracted) {
      final built = _buildRow(
        rawTitle: e.title,
        rawIgdbId: e.igdbId,
        rawReleaseYear: e.releaseYear,
        rawStatus: e.status,
        rawRating: e.rating,
        rawComment: e.comment,
        rawPlatform: e.platform,
        rawPlayTimeHours: e.playTimeHours,
        rawCompletionType: e.completionType,
        rawDateAdded: e.dateAdded,
      );
      if (built != null) parsedRows.add(built);
    }
    return parsedRows;
  }

  static void _applySearchResultsToRow(CsvGameRow row, List<dynamic> results) {
    if (results.isEmpty) {
      row.matchStatus = 'notFound';
    } else if (results.length == 1) {
      row.igdbData = Map<String, dynamic>.from(results.first as Map);
      row.matchStatus = 'matched';
    } else {
      final normalizedTitle = row.title.toLowerCase().trim();
      final exact = results
          .where(
            (g) =>
                (g['name'] ?? g['title'] ?? '')
                    .toString()
                    .toLowerCase()
                    .trim() ==
                normalizedTitle,
          )
          .toList();

      if (exact.length == 1) {
        row.igdbData = Map<String, dynamic>.from(exact.first as Map);
        row.matchStatus = 'matched';
      } else {
        row.candidates = results;
        row.matchStatus = 'ambiguous';
      }
    }
  }

  static Future<void> matchGamesWithIGDB(
    List<CsvGameRow> rows,
    Function(int processed, int total) onProgress, {
    bool Function()? isCancelled,
  }) async {
    final int total = rows.length;
    if (total == 0) return;

    int processed = 0;

    // 1. Resolver primero por lotes todos los IGDB IDs conocidos (OPT-05)
    final uniqueIgdbIds = <int>{};
    for (final row in rows) {
      final id = row.igdbId;
      if (id != null && id > 0) {
        uniqueIgdbIds.add(id);
      }
    }

    final Map<int, Map<String, dynamic>> gamesById = {};
    if (uniqueIgdbIds.isNotEmpty) {
      if (isCancelled != null && isCancelled()) return;
      try {
        final fetched = await IGDBService.getGamesByIdsFull(
          uniqueIgdbIds.toList(),
        );
        for (final item in fetched) {
          if (item is Map) {
            final map = Map<String, dynamic>.from(item);
            final rawId = map['id'] ?? map['igdb_id'];
            final int? id = rawId is num
                ? rawId.toInt()
                : int.tryParse(rawId?.toString() ?? '');
            if (id != null && id > 0) {
              gamesById[id] = map;
            }
          }
        }
      } catch (e) {
        if (kDebugMode) {
          debugPrint('[ImportService] Error en lote getGamesByIdsFull: $e');
        }
      }
    }

    final List<CsvGameRow> rowsToSearch = [];
    for (final row in rows) {
      final id = row.igdbId;
      final matched = id != null ? gamesById[id] : null;
      if (matched != null) {
        row.igdbData = matched;
        row.matchStatus = 'matched';
        processed++;
      } else {
        rowsToSearch.add(row);
      }
    }
    if (processed > 0) {
      onProgress(processed, total);
    }

    // 2. Deduplicar búsquedas por título normalizado y limitar a 4 req/onda
    final Map<String, List<CsvGameRow>> rowsByQuery = {};
    for (final row in rowsToSearch) {
      final key = row.title.toLowerCase().trim();
      rowsByQuery.putIfAbsent(key, () => <CsvGameRow>[]).add(row);
    }

    final uniqueQueries = rowsByQuery.keys.toList();
    const int chunkSize = 4;
    for (int i = 0; i < uniqueQueries.length; i += chunkSize) {
      if (isCancelled != null && isCancelled()) return;

      final int end = (i + chunkSize < uniqueQueries.length)
          ? i + chunkSize
          : uniqueQueries.length;
      final queryChunk = uniqueQueries.sublist(i, end);

      await Future.wait(
        queryChunk.map((normalizedKey) async {
          final matchingRows = rowsByQuery[normalizedKey]!;
          final sampleTitle = matchingRows.first.title;
          try {
            final results = await IGDBService.searchGames(sampleTitle);
            for (final row in matchingRows) {
              _applySearchResultsToRow(row, results);
            }
          } catch (e) {
            _log.warning('Error matching game $sampleTitle: $e');
            for (final row in matchingRows) {
              row.matchStatus = 'notFound';
            }
          } finally {
            processed += matchingRows.length;
          }
        }),
      );

      if (isCancelled != null && isCancelled()) return;

      onProgress(processed > total ? total : processed, total);
      if (end < uniqueQueries.length && !kDisableIsolatesForTests) {
        await Future<void>.delayed(const Duration(milliseconds: 260));
      }
    }
  }

  /// Normaliza una fecha a ISO-8601 UTC o devuelve `null` si es inválida.
  @visibleForTesting
  static String? normalizeIsoDate(String? raw) {
    if (raw == null) return null;
    final trimmed = raw.trim();
    if (trimmed.isEmpty ||
        trimmed.toLowerCase() == 'nan' ||
        trimmed.toLowerCase() == 'null') {
      return null;
    }
    final parsed = DateTime.tryParse(trimmed);
    return parsed?.toUtc().toIso8601String();
  }

  /// Normaliza `completion_type` al conjunto permitido en PostgreSQL.
  @visibleForTesting
  static String normalizeCompletionType(String? raw) {
    final clean = raw?.trim().toLowerCase() ?? '';
    switch (clean) {
      case '100_percent':
      case '100%':
      case '100':
      case 'platinum':
      case 'platino':
      case 'completed':
        return '100_percent';
      case 'story':
      case 'main':
      case 'historia':
        return 'story';
      default:
        return 'none';
    }
  }

  static Future<void> saveImportedGames(
    List<CsvGameRow> matchedRows, {
    required Function(int current, int total) onProgress,
    @visibleForTesting SupabaseClient? client,
  }) async {
    final supabase = client ?? Supabase.instance.client;
    final userId = supabase.auth.currentUser?.id;
    if (userId == null) {
      throw StateError(
        'No hay sesión activa para guardar los juegos importados.',
      );
    }
    final int total = matchedRows.length;

    const int batchSize = 25;

    for (int i = 0; i < total; i += batchSize) {
      final int end = (i + batchSize < total) ? i + batchSize : total;
      final batch = matchedRows.sublist(i, end);

      final List<Map<String, dynamic>> gamesPayload = [];
      final List<Map<String, dynamic>> userGamesPayload = [];
      final List<Map<String, dynamic>> pendingReviewRows = [];
      final Set<int> seenBatchGameIds = {};

      for (final row in batch) {
        if (row.igdbData == null && row.igdbId == null) continue;

        final gameData =
            row.igdbData ??
            <String, dynamic>{'id': row.igdbId, 'name': row.title};
        final rawGameId = gameData['id'] ?? gameData['igdb_id'] ?? row.igdbId;
        final int? igdbId = rawGameId is num
            ? rawGameId.toInt()
            : int.tryParse(rawGameId?.toString() ?? '');
        if (igdbId == null || igdbId <= 0) continue;
        if (!seenBatchGameIds.add(igdbId)) continue;

        // 1. TRADUCCIÓN ROBUSTA DE CARÁTULA A ALTA RESOLUCIÓN:
        String? coverUrl = gameData['cover_url'] as String?;
        if (coverUrl == null || coverUrl.isEmpty) {
          final coverObj = gameData['cover'];
          if (coverObj is Map && coverObj['image_id'] != null) {
            coverUrl = IGDBService.getCoverUrl(coverObj['image_id'].toString());
          } else if (coverObj is String) {
            coverUrl = IGDBService.getCoverUrl(coverObj);
          }
        }
        if (coverUrl != null && coverUrl.isNotEmpty) {
          coverUrl = coverUrl.replaceAll('t_thumb', 't_cover_big');
        }

        // 2. EXTRACCIÓN DE DESARROLLADOR PARA ACTIVAR LOGROS DE COMPAÑÍA:
        String? developer = gameData['developer'] as String?;
        if (developer == null ||
            developer == 'Desconocido' ||
            developer == 'Desarrollador desconocido') {
          if (gameData['involved_companies'] is List &&
              (gameData['involved_companies'] as List).isNotEmpty) {
            final companies = gameData['involved_companies'] as List;
            for (final c in companies) {
              if (c is Map && c['developer'] == true && c['company'] is Map) {
                developer = c['company']['name']?.toString();
                break;
              }
            }
            if (developer == null &&
                companies[0] is Map &&
                companies[0]['company'] is Map) {
              developer = companies[0]['company']['name']?.toString();
            }
          }
        }

        // 3. FORMATEO DE FECHA DE LANZAMIENTO:
        String? releaseDate;
        final rawReleaseDate = gameData['first_release_date'];
        if (rawReleaseDate is num && rawReleaseDate > 0) {
          try {
            releaseDate = DateTime.fromMillisecondsSinceEpoch(
              rawReleaseDate.toInt() * 1000,
              isUtc: true,
            ).toIso8601String().split('T')[0];
          } catch (e) {
            if (kDebugMode) {
              debugPrint('[ImportService] Error formateando fecha: $e');
            }
          }
        }

        final double? cleanRating = (row.rating != null && row.rating! >= 1.0)
            ? row.rating
            : null;
        final String? effectiveLastPlayedAt =
            normalizeIsoDate(row.steamLastPlayedAt) ??
            normalizeIsoDate(row.dateAdded) ??
            (row.steamOwned
                ? null
                : DateTime.now()
                      .subtract(const Duration(hours: 2))
                      .toUtc()
                      .toIso8601String());

        gamesPayload.add({
          'igdb_id': igdbId,
          'title': gameData['name'] ?? gameData['title'] ?? row.title,
          'cover_url': coverUrl,
          'release_date': releaseDate,
          'genres': getNames(gameData['genres']),
          'platforms': getNames(gameData['platforms']),
          'developer': developer,
          'summary': gameData['summary'],
          'category': () {
            final rawCat = gameData['game_type'] ?? gameData['category'];
            final int? catId = rawCat is int
                ? rawCat
                : int.tryParse(rawCat?.toString() ?? '');
            final String title =
                gameData['name'] ?? gameData['title'] ?? row.title;
            final bool hasParent = gameData['parent_game'] != null;
            final bool hasVersion = gameData['version_parent'] != null;
            return IgdbConstants.resolveCategory(
                  catId,
                  title,
                  hasParentGame: hasParent,
                  hasVersionParent: hasVersion,
                  summary: gameData['summary']?.toString(),
                ) ??
                0;
          }(),
          'parent_game': () {
            final pg = gameData['parent_game'];
            if (pg is Map) return pg['id'] ?? pg['igdb_id'];
            return pg;
          }(),
          'version_parent': () {
            final vp = gameData['version_parent'];
            if (vp is Map) return vp['id'] ?? vp['igdb_id'];
            return vp;
          }(),
          'collection': () {
            dynamic col = gameData['collection'];
            if (col == null &&
                gameData['collections'] is List &&
                (gameData['collections'] as List).isNotEmpty) {
              col = (gameData['collections'] as List).first;
            }
            if (col == null) return null;
            return {'name': (col is Map ? col['name'] : col).toString()};
          }(),
          'franchises': getNames(gameData['franchises']),
          'game_engines': getNames(gameData['game_engines']),
          if (gameData['metacritic_score'] != null)
            'metacritic_score': gameData['metacritic_score'],
          if (gameData['metacritic_url'] != null)
            'metacritic_url': gameData['metacritic_url'],
        });

        final normalizedSteamLastPlayed = normalizeIsoDate(
          row.steamLastPlayedAt,
        );
        userGamesPayload.add({
          'user_id': userId,
          'game_id': igdbId,
          'play_time_hours': (row.playTimeHours ?? 0) > 0
              ? row.playTimeHours
              : null,
          if (row.steamOwned) 'steam_owned': true,
          if (row.steamPlaytimeMinutes != null)
            'steam_playtime_minutes': row.steamPlaytimeMinutes,
          if (row.isSteamOnly) 'is_steam_only': true,
          'steam_last_played_at': ?normalizedSteamLastPlayed,
        });

        pendingReviewRows.add({
          'user_id': userId,
          'game_id': igdbId,
          'rating': cleanRating,
          'comment': row.comment?.isNotEmpty == true ? row.comment : null,
          'status': GameStatus.fromStringOrDefault(
            row.status,
            fallback: GameStatus.wishlist,
          ).dbValue,
          'completion_type': normalizeCompletionType(row.completionType),
          'platform': row.platform,
          'play_time_hours': (row.playTimeHours ?? 0) > 0
              ? row.playTimeHours
              : null,
          if ((row.ratingGameplay ?? 0) > 0)
            'rating_gameplay': row.ratingGameplay,
          if ((row.ratingNarrative ?? 0) > 0)
            'rating_narrative': row.ratingNarrative,
          if ((row.ratingSoundtrack ?? 0) > 0)
            'rating_soundtrack': row.ratingSoundtrack,
          if ((row.ratingVisuals ?? 0) > 0)
            'rating_visuals': row.ratingVisuals,
          'is_replay': row.isReplay,
          if (row.isReplay && row.replayNumber != null)
            'replay_number': row.replayNumber,
          if (row.playedFrom != null)
            'played_from': row.playedFrom!.toIso8601String(),
          if (row.playedUntil != null)
            'played_until': row.playedUntil!.toIso8601String(),
          if (row.progressPercent != null)
            'progress_percent': row.progressPercent,
          'created_at': ?(row.reviewDate?.toIso8601String() ?? effectiveLastPlayedAt),
        });
      }

      try {
        if (gamesPayload.isNotEmpty) {
          // Paso 1: insertar juegos nuevos (ignorar conflicto si ya existen)
          await supabase
              .from('games')
              .upsert(
                gamesPayload,
                onConflict: 'igdb_id',
                ignoreDuplicates: true,
              );

          // Paso 2: consultar en una única query qué juegos del lote siguen con
          // cover_url IS NULL y actualizar únicamente esos registros (OPT-05).
          final coversToFix = gamesPayload
              .where(
                (g) =>
                    g['cover_url'] != null &&
                    (g['cover_url'] as String).isNotEmpty,
              )
              .toList();
          if (coversToFix.isNotEmpty) {
            final candidateIds = coversToFix
                .map((g) => g['igdb_id'] as int)
                .toList();
            final missingCoverRows = await supabase
                .from('games')
                .select('igdb_id')
                .inFilter('igdb_id', candidateIds)
                .isFilter('cover_url', null);
            final missingIds = <int>{
              for (final r in (missingCoverRows as List))
                if (r is Map && r['igdb_id'] is num)
                  (r['igdb_id'] as num).toInt(),
            };
            if (missingIds.isNotEmpty) {
              final toUpdate = coversToFix
                  .where((g) => missingIds.contains(g['igdb_id'] as int))
                  .toList();
              await Future.wait(
                toUpdate.map(
                  (game) => supabase
                      .from('games')
                      .update({'cover_url': game['cover_url']})
                      .eq('igdb_id', game['igdb_id'])
                      .isFilter('cover_url', null),
                ),
              );
            }
          }
        }

        // Evitar duplicar reseñas al reimportar o reintentar lotes (BUG-06)
        List<Map<String, dynamic>> reviewsPayload = pendingReviewRows;
        if (pendingReviewRows.isNotEmpty) {
          final batchGameIds = pendingReviewRows
              .map((r) => r['game_id'])
              .toList();
          final existingRows = await supabase
              .from('reviews')
              .select('game_id')
              .eq('user_id', userId)
              .inFilter('game_id', batchGameIds);
          final existingGameIds = <int>{
            for (final r in (existingRows as List))
              if (r is Map && r['game_id'] != null)
                (r['game_id'] as num).toInt(),
          };
          if (existingGameIds.isNotEmpty) {
            reviewsPayload = pendingReviewRows
                .where((r) => !existingGameIds.contains(r['game_id'] as int))
                .toList();
          }
        }

        final insertedReviewIds = <String>[];
        if (reviewsPayload.isNotEmpty) {
          final inserted = await supabase
              .from('reviews')
              .insert(reviewsPayload)
              .select('id');
          for (final r in (inserted as List)) {
            if (r is Map && r['id'] != null) {
              insertedReviewIds.add(r['id'].toString());
            }
          }
        }

        if (userGamesPayload.isNotEmpty) {
          await supabase
              .from('user_games')
              .upsert(userGamesPayload, onConflict: 'user_id, game_id');
        }

        // Limpiar activity_feed generado específicamente por las reseñas recién
        // importadas (por `review_id`) en lugar de borrar por ventana temporal,
        // protegiendo actividad manual previa e importaciones con fecha antigua.
        if (insertedReviewIds.isNotEmpty) {
          try {
            await supabase
                .from('activity_feed')
                .delete()
                .eq('user_id', userId)
                .inFilter('review_id', insertedReviewIds);
          } catch (e) {
            _log.warning('no se pudieron limpiar activity_feed entries: $e');
          }
        }

        onProgress(end, total);
      } catch (e) {
        _log.error('Fallo en el lote $i a $end', error: e);
        rethrow;
      }
    }
  }
}
