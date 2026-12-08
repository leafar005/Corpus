import 'dart:async';

import 'package:flutter/foundation.dart';
import 'package:supabase_flutter/supabase_flutter.dart';

import '../utils/postgrest_utils.dart';
import 'auth_repository.dart';

/// Excepción de dominio para errores de integraciones externas (Steam, etc.).
class IntegrationException implements Exception {
  const IntegrationException(this.message, {this.isPrivateProfile = false});

  final String message;
  final bool isPrivateProfile;

  @override
  String toString() => message;
}

/// Repositorio para vincular cuentas externas e importar bibliotecas (Steam).
class IntegrationsRepository {
  IntegrationsRepository({SupabaseClient? client}) : _injectedClient = client;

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

  /// Carga el estado de vinculación de Steam para [userId].
  Future<({String? steamId, String? steamName})> fetchSteamLinkStatus(
    String userId,
  ) async {
    final res = await _client
        .from('users')
        .select('steam_id, steam_name')
        .eq('id', userId)
        .maybeSingle();
    return (
      steamId: res?['steam_id']?.toString(),
      steamName: res?['steam_name']?.toString(),
    );
  }

  /// Resuelve y vincula una cuenta de Steam mediante Edge Function `resolve-steam-id`.
  Future<({bool success, String? steamId, String? steamName, String? errorMessage})>
      linkSteam(String urlOrId) async {
    try {
      final res = await _client.functions.invoke(
        'resolve-steam-id',
        body: {'urlOrId': urlOrId},
      );
      final data = res.data;
      if (data is Map && data['success'] == true) {
        return (
          success: true,
          steamId: data['steamId']?.toString(),
          steamName: data['steamName']?.toString(),
          errorMessage: null,
        );
      }
      final msg = (data is Map && data['error'] != null)
          ? data['error'].toString()
          : 'No se pudo vincular la cuenta de Steam.';
      return (
        success: false,
        steamId: null,
        steamName: null,
        errorMessage: msg,
      );
    } on FunctionException catch (e) {
      throw IntegrationException('${e.details ?? e.toString()}');
    }
  }

  /// Desvincula la cuenta de Steam del usuario actual.
  Future<void> unlinkSteam() async {
    final userId = requireAuthenticatedUserId(_client);
    await _client
        .from('users')
        .update({'steam_id': null, 'steam_name': null})
        .eq('id', userId);
  }

  /// Se suscribe a los eventos de progreso de `steam_import_jobs` para el usuario actual.
  RealtimeUnsubscribe? subscribeSteamImportJobs({
    required void Function(Map<String, dynamic> newRecord) onRecord,
  }) {
    final client = _clientOrNull;
    final userId = currentUserId;
    if (client == null || userId == null) return null;

    final channel = client
        .channel('public:steam_import_jobs')
        .onPostgresChanges(
          event: PostgresChangeEvent.all,
          schema: 'public',
          table: 'steam_import_jobs',
          filter: PostgresChangeFilter(
            type: PostgresChangeFilterType.eq,
            column: 'user_id',
            value: userId,
          ),
          callback: (payload) {
            final newRecord = payload.newRecord;
            if (newRecord.isNotEmpty) {
              onRecord(Map<String, dynamic>.from(newRecord));
            }
          },
        )
        .subscribe();

    return () async {
      try {
        await client.removeChannel(channel);
      } catch (e) {
        debugPrint('[IntegrationsRepository] Error removing channel: $e');
      }
    };
  }

  /// Ejecuta un lote de la Edge Function `steam-library-import`.
  Future<Map<String, dynamic>?> invokeSteamLibraryImportBatch({
    required int minPlaytimeMinutes,
  }) async {
    try {
      final res = await _client.functions
          .invoke(
            'steam-library-import',
            body: {'minPlaytimeMinutes': minPlaytimeMinutes},
          )
          .timeout(const Duration(seconds: 130));
      final data = res.data;
      if (data == null) return null;
      if (data is Map) return Map<String, dynamic>.from(data);
      return null;
    } on FunctionException catch (e) {
      final msg = (e.details ?? e.toString()).toString();
      throw IntegrationException(
        msg,
        isPrivateProfile: msg.contains('PRIVATE_PROFILE'),
      );
    }
  }
}
