import 'package:supabase_flutter/supabase_flutter.dart';

/// Eventos de cambio de autenticación desacoplados de `supabase_flutter`.
enum CorpusAuthChangeEvent {
  initialSession,
  signedIn,
  signedOut,
  tokenRefreshed,
  userUpdated,
  passwordRecovery,
  other,
}

/// Convierte un [AuthChangeEvent] de Supabase al enum de dominio.
CorpusAuthChangeEvent mapSupabaseAuthEvent(AuthChangeEvent event) {
  switch (event) {
    case AuthChangeEvent.initialSession:
      return CorpusAuthChangeEvent.initialSession;
    case AuthChangeEvent.signedIn:
      return CorpusAuthChangeEvent.signedIn;
    case AuthChangeEvent.signedOut:
      return CorpusAuthChangeEvent.signedOut;
    case AuthChangeEvent.tokenRefreshed:
      return CorpusAuthChangeEvent.tokenRefreshed;
    case AuthChangeEvent.userUpdated:
      return CorpusAuthChangeEvent.userUpdated;
    case AuthChangeEvent.passwordRecovery:
      return CorpusAuthChangeEvent.passwordRecovery;
    default:
      return CorpusAuthChangeEvent.other;
  }
}

/// Callback para cancelar y limpiar una suscripción Realtime sin exponer
/// tipos de `supabase_flutter` a la capa de presentación.
typedef RealtimeUnsubscribe = Future<void> Function();

/// Excepción de dominio para errores de autenticación legibles para el usuario.
class AuthRepositoryException implements Exception {
  const AuthRepositoryException(this.message);

  final String message;

  @override
  String toString() => message;
}

/// Repositorio centralizado de autenticación.
///
/// Usa resolución perezosa de [Supabase.instance.client] para poder instanciarse
/// de forma segura en tests unitarios o de widgets donde Supabase no ha sido
/// inicializado.
class AuthRepository {
  AuthRepository({SupabaseClient? client}) : _injectedClient = client;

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

  /// ID del usuario actualmente autenticado, o `null` si es invitado o no inicializado.
  String? get currentUserId {
    try {
      return _clientOrNull?.auth.currentUser?.id;
    } catch (_) {
      return null;
    }
  }

  /// Email del usuario actualmente autenticado, o `null`.
  String? get currentUserEmail {
    try {
      return _clientOrNull?.auth.currentUser?.email;
    } catch (_) {
      return null;
    }
  }

  /// Indica si no hay sesión autenticada.
  bool get isGuest => currentUserId == null;

  /// Stream desacoplado de eventos de autenticación.
  Stream<CorpusAuthChangeEvent> get onAuthEvent {
    final client = _clientOrNull;
    if (client == null) return const Stream<CorpusAuthChangeEvent>.empty();
    return client.auth.onAuthStateChange.map(
      (state) => mapSupabaseAuthEvent(state.event),
    );
  }

  /// Inicia sesión con email y contraseña.
  Future<void> signInWithPassword({
    required String email,
    required String password,
  }) async {
    try {
      await _client.auth.signInWithPassword(
        email: email.trim(),
        password: password.trim(),
      );
    } on AuthException catch (e) {
      throw AuthRepositoryException(e.message);
    }
  }

  /// Registra una nueva cuenta.
  ///
  /// Devuelve `true` si la sesión quedó activa de inmediato, o `false` si
  /// requiere confirmación por correo electrónico.
  Future<bool> signUp({
    required String email,
    required String password,
    required String username,
    String emailRedirectTo = 'https://corpus-games.vercel.app',
  }) async {
    try {
      final response = await _client.auth.signUp(
        email: email.trim(),
        password: password.trim(),
        data: {'username': username.trim()},
        emailRedirectTo: emailRedirectTo,
      );
      return response.session != null;
    } on AuthException catch (e) {
      throw AuthRepositoryException(e.message);
    }
  }

  /// Envía un enlace de recuperación de contraseña al correo indicado.
  Future<void> resetPasswordForEmail(
    String email, {
    String redirectTo = 'https://corpus-games.vercel.app',
  }) async {
    try {
      await _client.auth.resetPasswordForEmail(
        email.trim(),
        redirectTo: redirectTo,
      );
    } on AuthException catch (e) {
      throw AuthRepositoryException(e.message);
    }
  }

  /// Actualiza la contraseña del usuario autenticado.
  Future<void> updatePassword(String newPassword) async {
    try {
      await _client.auth.updateUser(UserAttributes(password: newPassword));
    } on AuthException catch (e) {
      throw AuthRepositoryException(e.message);
    }
  }

  /// Actualiza el correo electrónico del usuario autenticado.
  Future<void> updateEmail(String newEmail) async {
    try {
      await _client.auth.updateUser(UserAttributes(email: newEmail.trim()));
    } on AuthException catch (e) {
      throw AuthRepositoryException(e.message);
    }
  }

  /// Cierra la sesión actual.
  Future<void> signOut() async {
    try {
      await _client.auth.signOut();
    } on AuthException catch (e) {
      throw AuthRepositoryException(e.message);
    }
  }
}
