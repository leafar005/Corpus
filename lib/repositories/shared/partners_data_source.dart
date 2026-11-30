import 'package:corpus/utils/postgrest_utils.dart';
import 'package:supabase_flutter/supabase_flutter.dart';

/// Fuente compartida de resolución e inyección de perfiles de copilotos (`partners`)
/// desde `users` usando columnas públicas explícitas (`kPublicUserBasicColumns`).
class PartnersDataSource {
  PartnersDataSource({SupabaseClient? client}) : _injectedClient = client;

  final SupabaseClient? _injectedClient;

  SupabaseClient get _client => _injectedClient ?? Supabase.instance.client;

  /// Consulta perfiles públicos de [ids] en una sola query de lote.
  Future<Map<String, Map<String, dynamic>>> fetchUsersByIds(
    Iterable<String> ids,
  ) async {
    final cleanIds = ids
        .map((e) => e.trim())
        .where((id) => id.isNotEmpty)
        .toSet()
        .toList();
    if (cleanIds.isEmpty) return const {};

    final users = await _client
        .from('users')
        .select(kPublicUserBasicColumns)
        .inFilter('id', cleanIds);

    return {
      for (final u in (users as List).whereType<Map>())
        if (u['id'] != null) u['id'].toString(): Map<String, dynamic>.from(u),
    };
  }

  /// Inyecta `partners` ordenado en cada ítem de [items] que contenga `partner_ids`.
  Future<void> injectPartners(List<Map<String, dynamic>> items) async {
    final Set<String> allIds = {};
    for (final item in items) {
      final ids = item['partner_ids'];
      if (ids is List) {
        allIds.addAll(
          ids.map((e) => e.toString()).where((id) => id.isNotEmpty),
        );
      }
    }
    if (allIds.isEmpty) return;

    final userMap = await fetchUsersByIds(allIds);
    for (final item in items) {
      final ids = item['partner_ids'];
      if (ids is List) {
        item['partners'] = [
          for (final id in ids)
            if (userMap.containsKey(id.toString())) userMap[id.toString()]!,
        ];
      }
    }
  }

  /// Carga los perfiles de copilotos para una entrada `(userId, gameId)` de `user_games`,
  /// preservando el orden declarado en `partner_ids`.
  Future<List<Map<String, dynamic>>> fetchPartnersForUserGame({
    required String userId,
    required int gameId,
  }) async {
    final row = await _client
        .from('user_games')
        .select('partner_ids')
        .eq('user_id', userId)
        .eq('game_id', gameId)
        .maybeSingle();
    final rawIds = row?['partner_ids'];
    if (rawIds is! List || rawIds.isEmpty) return [];

    final ids = rawIds
        .map((e) => e.toString())
        .where((id) => id.isNotEmpty)
        .toList();
    if (ids.isEmpty) return [];

    final userMap = await fetchUsersByIds(ids);
    return [
      for (final id in ids)
        if (userMap.containsKey(id)) userMap[id]!,
    ];
  }
}
