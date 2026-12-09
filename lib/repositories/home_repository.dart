import 'dart:async';

import 'package:flutter/foundation.dart';
import 'package:supabase_flutter/supabase_flutter.dart';

import '../models/game_status.dart';
import '../utils/postgrest_utils.dart';
import 'auth_repository.dart';

/// Repositorio de datos para [HomeController], [HomeScreen] y [SearchScreen].
class HomeRepository {
  HomeRepository({SupabaseClient? client}) : _injectedClient = client;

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

  /// ID del usuario actual, o `null` si es invitado o no inicializado.
  String? get currentUserId {
    try {
      return _clientOrNull?.auth.currentUser?.id;
    } catch (_) {
      return null;
    }
  }

  /// Email del usuario actual, o `null`.
  String? get currentUserEmail {
    try {
      return _clientOrNull?.auth.currentUser?.email;
    } catch (_) {
      return null;
    }
  }

  /// Indica si el usuario no está autenticado.
  bool get isGuest => currentUserId == null;

  /// Stream de cambios de sesión mapeados a eventos de dominio.
  Stream<CorpusAuthChangeEvent> get onAuthEvent {
    final client = _clientOrNull;
    if (client == null) return const Stream<CorpusAuthChangeEvent>.empty();
    return client.auth.onAuthStateChange.map(
      (state) => mapSupabaseAuthEvent(state.event),
    );
  }

  /// Carga en paralelo el perfil básico y los juegos en curso ("playing")
  /// excluyendo aquellos cuya reseña activa esté en pausa (`on_hold`).
  Future<({String displayName, List<Map<String, dynamic>> playingGames})>
      fetchUserPlayingPhaseOne() async {
    final userId = currentUserId;
    if (userId == null) {
      return (displayName: '', playingGames: <Map<String, dynamic>>[]);
    }

    final results =
        await Future.wait<dynamic>([
          _client
              .from('users')
              .select('display_name, username')
              .eq('id', userId)
              .maybeSingle(),
          _client
              .from('user_games')
              .select('$kUserGameColumns, games($kGameCardColumns)')
              .eq('user_id', userId)
              .eq('status', 'playing')
              .limit(100),
          _client
              .from('reviews')
              .select('game_id')
              .eq('user_id', userId)
              .eq('status', 'playing')
              .eq('completion_type', 'on_hold'),
        ]).timeout(
          const Duration(seconds: 20),
          onTimeout: () => throw TimeoutException(
            'HomeController: timeout al cargar datos del usuario (>20s)',
          ),
        );

    final userResp = results[0] as Map<String, dynamic>?;
    final email = currentUserEmail;
    final displayName =
        (userResp?['display_name'] as String?)?.isNotEmpty == true
        ? userResp!['display_name'] as String
        : (userResp?['username'] as String?)?.isNotEmpty == true
        ? userResp!['username'] as String
        : (email?.split('@').first ?? 'tu');

    final games = (results[1] as List<dynamic>)
        .whereType<Map>()
        .map((e) => Map<String, dynamic>.from(e))
        .toList();

    final onHoldReviews = results[2] as List<dynamic>;
    if (onHoldReviews.isNotEmpty) {
      final onHoldGameIds = onHoldReviews
          .map((r) => (r['game_id'] as num).toInt())
          .toSet();
      games.removeWhere(
        (g) => onHoldGameIds.contains((g['game_id'] as num).toInt()),
      );
    }

    return (displayName: displayName, playingGames: games);
  }

  /// Carga la actividad global de reseñas de la comunidad (Stash) para el feed de inicio.
  Future<List<Map<String, dynamic>>> fetchGlobalStashReviews({
    int limit = 25,
  }) async {
    if (currentUserId == null) return <Map<String, dynamic>>[];
    try {
      final r = await _client
          .from('stash_community_reviews')
          .select('*, games(title, cover_url)')
          .eq('source_context', 'recent_activity_feed')
          .order('stash_created_at', ascending: false)
          .limit(limit);
      return (r as List<dynamic>)
          .whereType<Map>()
          .map((e) => Map<String, dynamic>.from(e))
          .toList();
    } catch (e) {
      debugPrint('[HomeRepository] Error reseñas globales: $e');
      return <Map<String, dynamic>>[];
    }
  }

  /// Devuelve los IDs de juegos que el usuario tiene en wishlist.
  Future<List<int>> fetchWishlistGameIds(String userId) async {
    final wishlistResp = await _client
        .from('user_games')
        .select('game_id')
        .eq('user_id', userId)
        .eq('status', 'wishlist');
    return (wishlistResp as List<dynamic>)
        .whereType<Map>()
        .map((g) => (g['game_id'] as num).toInt())
        .toList();
  }

  /// Devuelve bundles activos; opcionalmente filtra los que terminan entre ahora y [endingBefore].
  Future<List<Map<String, dynamic>>> fetchActiveBundles({
    DateTime? endingBefore,
    int limit = 50,
  }) async {
    var query = _client.from('active_bundles').select(kActiveBundleColumns);
    if (endingBefore != null) {
      query = query
          .gte('end_date', DateTime.now().toIso8601String())
          .lte('end_date', endingBefore.toIso8601String());
    }
    final resp = await query.order('end_date', ascending: true).limit(limit);
    return (resp as List<dynamic>)
        .whereType<Map>()
        .map((e) => Map<String, dynamic>.from(e))
        .toList();
  }

  /// Devuelve un mapa `{igdb_id: rating}` con los juegos en la biblioteca del usuario actual.
  /// game_id -> estado actual del usuario (para insignias en el buscador).
  Future<Map<int, GameStatus>> fetchUserGameStatusMap() async {
    final userId = currentUserId;
    if (userId == null) return {};
    try {
      final data = await _client
          .from('user_games')
          .select('game_id, status')
          .eq('user_id', userId);
      final map = <int, GameStatus>{};
      for (final row in (data as List<dynamic>).whereType<Map>()) {
        final rawId = row['game_id'];
        final int? gameId = rawId is num
            ? rawId.toInt()
            : int.tryParse(rawId?.toString() ?? '');
        final st = row['status']?.toString();
        if (gameId != null && st != null) {
          map[gameId] = GameStatus.fromStringOrDefault(st);
        }
      }
      return map;
    } catch (e) {
      debugPrint('[HomeRepository] Error fetchUserGameStatusMap: $e');
      return {};
    }
  }

  Future<Map<int, double>> fetchUserGameRatingsMap() async {
    final userId = currentUserId;
    if (userId == null) return {};
    try {
      final data = await _client
          .from('user_games')
          .select('game_id, rating')
          .eq('user_id', userId);
      final map = <int, double>{};
      for (final row in (data as List<dynamic>).whereType<Map>()) {
        final rawId = row['game_id'];
        final int? gameId = rawId is num
            ? rawId.toInt()
            : int.tryParse(rawId?.toString() ?? '');
        if (gameId != null) {
          map[gameId] = (row['rating'] as num?)?.toDouble() ?? 0.0;
        }
      }
      return map;
    } catch (e) {
      debugPrint('[HomeRepository] Error fetchUserGameRatingsMap: $e');
      return {};
    }
  }
}
