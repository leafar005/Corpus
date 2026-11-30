import 'package:flutter/foundation.dart';
import 'package:corpus/utils/postgrest_utils.dart';
import 'package:supabase_flutter/supabase_flutter.dart';

/// Fuente compartida para consultar amistades aceptadas (`v_friend_pairs` con
/// fallback a `friendships`, y pares bidireccionales con proyección configurable).
class FriendPairsDataSource {
  FriendPairsDataSource({SupabaseClient? client}) : _injectedClient = client;

  final SupabaseClient? _injectedClient;

  SupabaseClient get _client => _injectedClient ?? Supabase.instance.client;

  /// Devuelve los IDs de amigos aceptados de [userId] intentando primero
  /// la vista optimizada `v_friend_pairs` y cayendo en 2 queries paralelas
  /// sobre `friendships` si la vista no está disponible.
  Future<List<String>> fetchFriendIds(
    String userId, {
    int limit = 1000,
  }) async {
    try {
      final pairsResult = await _client
          .from('v_friend_pairs')
          .select('friend_id')
          .eq('user_id', userId)
          .limit(limit);
      return List<Map<String, dynamic>>.from(
        pairsResult,
      ).map((r) => r['friend_id'] as String).toList();
    } catch (e) {
      debugPrint(
        '[FriendPairsDataSource] v_friend_pairs no disponible, usando fallback de friendships: $e',
      );
      final fallbackResults = await Future.wait([
        _client
            .from('friendships')
            .select('addressee_id')
            .eq('requester_id', userId)
            .eq('status', 'accepted')
            .limit(limit),
        _client
            .from('friendships')
            .select('requester_id')
            .eq('addressee_id', userId)
            .eq('status', 'accepted')
            .limit(limit),
      ]);
      return <String>[
        for (final f in (fallbackResults[0] as List).whereType<Map>())
          if (f['addressee_id'] != null) f['addressee_id'].toString(),
        for (final f in (fallbackResults[1] as List).whereType<Map>())
          if (f['requester_id'] != null) f['requester_id'].toString(),
      ];
    }
  }

  /// Consulta filas aceptadas de `friendships` en ambas direcciones junto con
  /// el perfil embebido del amigo (`userColumns`).
  ///
  /// Con `flattenFriendOnly: true` devuelve directamente la lista de mapas de
  /// usuario; con `false` conserva los metadatos de la fila (`requester_id`,
  /// `addressee_id`, `status`, `created_at`) y `friend` como mapa anidado.
  Future<List<Map<String, dynamic>>> fetchAcceptedFriendshipRows(
    String userId, {
    String userColumns = kPublicUserBasicColumns,
    bool flattenFriendOnly = false,
    int limit = 500,
  }) async {
    final results = await Future.wait([
      _client
          .from('friendships')
          .select(
            'requester_id, addressee_id, status, created_at, '
            'friend:addressee_id($userColumns)',
          )
          .eq('requester_id', userId)
          .eq('status', 'accepted')
          .limit(limit),
      _client
          .from('friendships')
          .select(
            'requester_id, addressee_id, status, created_at, '
            'friend:requester_id($userColumns)',
          )
          .eq('addressee_id', userId)
          .eq('status', 'accepted')
          .limit(limit),
    ]);

    if (flattenFriendOnly) {
      return [
        for (final list in results)
          ...(list as List)
              .whereType<Map>()
              .where((e) => e['friend'] is Map)
              .map((e) => Map<String, dynamic>.from(e['friend'] as Map)),
      ];
    }

    return [
      for (final list in results)
        ...(list as List)
            .whereType<Map>()
            .where((e) => e['friend'] is Map)
            .map((e) {
              final copy = Map<String, dynamic>.from(e);
              copy['friend'] = Map<String, dynamic>.from(e['friend'] as Map);
              return copy;
            }),
    ];
  }
}
