import 'dart:async';
import 'dart:convert';
import 'dart:io';
import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:flutter_local_notifications/flutter_local_notifications.dart';
import 'package:firebase_core/firebase_core.dart';
import 'package:firebase_messaging/firebase_messaging.dart';
import 'package:supabase_flutter/supabase_flutter.dart';
import 'deep_link_service.dart';
import '../env.dart';
import '../utils/web_js.dart';

// ─── Background message handler (debe ser top-level) ────────────────────────
// Se ejecuta cuando llega un mensaje FCM con la app en background/terminada.
// NO puede referenciar variables globales de estado (sí puede usar plugins).
@pragma('vm:entry-point')
Future<void> _firebaseMessagingBackgroundHandler(RemoteMessage message) async {
  // Los datos del mensaje ya se muestran como notificación del sistema
  // gracias a la configuración de FCM (notification payload).
  // Este handler es el punto de extensión para lógica adicional en background.
  debugPrint('[FCM Background] Mensaje recibido: ${message.messageId}');
}

// La clave VAPID se lee desde Env.firebaseVapidKey (inyectada con --dart-define-from-file).

/// Servicio singleton de notificaciones.
/// Gestiona FCM (Android + Web) y notificaciones locales (Windows + foreground Android).
class NotificationService {
  NotificationService._internal();
  static final NotificationService _instance = NotificationService._internal();
  factory NotificationService() => _instance;

  final FlutterLocalNotificationsPlugin _localNotifications =
      FlutterLocalNotificationsPlugin();

  bool _initialized = false;
  int _nextNotificationId = 1;
  StreamSubscription<RemoteMessage>? _foregroundWebSub;
  StreamSubscription<Map<String, dynamic>>? _webSwClickSub;
  StreamSubscription<RemoteMessage>? _foregroundMobileSub;
  StreamSubscription<RemoteMessage>? _openedAppSub;
  StreamSubscription<String>? _tokenRefreshSub;

  bool get _hasFirebaseApp => Firebase.apps.isNotEmpty;

  // Activo en Android, Windows y Web
  bool get _isSupported =>
      kIsWeb || (!kIsWeb && (Platform.isAndroid || Platform.isWindows));

  // ─── Canal de notificaciones Android ──────────────────────────────────────

  static const AndroidNotificationChannel _androidChannel =
      AndroidNotificationChannel(
        'corpus_default', // id — debe coincidir con AndroidManifest
        'Notificaciones de Corpus', // nombre visible
        description: 'Actividad de amigos, bundles y comentarios.',
        importance: Importance.high,
        playSound: true,
      );

  // ─── Init ──────────────────────────────────────────────────────────────────

  Future<void> init() async {
    if (_initialized || !_isSupported) return;

    if (kIsWeb) {
      _webSwClickSub ??= webNotificationClickStream().listen(
        DeepLinkService.handle,
      );
      if (!_hasFirebaseApp) {
        debugPrint(
          '[NotificationService] Web: Firebase no inicializado; FCM pospuesto.',
        );
        return;
      }
      // En web: solo FCM. No usamos flutter_local_notifications.
      // El service worker (firebase-messaging-sw.js) gestiona los mensajes en background.
      // Aquí escuchamos los mensajes cuando la app está en primer plano.
      _foregroundWebSub ??= FirebaseMessaging.onMessage.listen(
        _onForegroundMessageWeb,
      );
      _initialized = true;
      debugPrint('[NotificationService] Web: inicializado con FCM.');
      return;
    }

    // Registrar el handler de mensajes en background (solo Android)
    if (Platform.isAndroid && _hasFirebaseApp) {
      FirebaseMessaging.onBackgroundMessage(
        _firebaseMessagingBackgroundHandler,
      );
    }

    // Inicializar flutter_local_notifications
    const androidSettings = AndroidInitializationSettings(
      '@mipmap/launcher_icon',
    );
    const windowsSettings = WindowsInitializationSettings(
      appName: 'Corpus',
      appUserModelId: 'com.rafaelcasado.corpus.corpus',
      guid: 'a8b4e2f0-1234-5678-abcd-ef0123456789', // GUID único para la app
    );

    const initSettings = InitializationSettings(
      android: androidSettings,
      windows: windowsSettings,
    );

    await _localNotifications.initialize(
      initSettings,
      onDidReceiveNotificationResponse: _onNotificationTapped,
    );

    // Crear el canal de notificaciones en Android (necesario para Android 8+)
    if (Platform.isAndroid) {
      await _localNotifications
          .resolvePlatformSpecificImplementation<
            AndroidFlutterLocalNotificationsPlugin
          >()
          ?.createNotificationChannel(_androidChannel);

      if (_hasFirebaseApp) {
        // Escuchar mensajes FCM cuando la app está en primer plano
        _foregroundMobileSub ??= FirebaseMessaging.onMessage.listen(
          _onForegroundMessage,
        );

        // Escuchar tap en notificación cuando la app está en background (no terminada)
        _openedAppSub ??= FirebaseMessaging.onMessageOpenedApp.listen(
          _onNotificationOpenedApp,
        );
      }
    }

    final launchDetails = await _localNotifications
        .getNotificationAppLaunchDetails();
    if (launchDetails?.didNotificationLaunchApp == true) {
      final payload = launchDetails!.notificationResponse?.payload;
      if (payload != null && payload.isNotEmpty) {
        try {
          final data = Map<String, dynamic>.from(jsonDecode(payload));
          WidgetsBinding.instance.addPostFrameCallback((_) {
            DeepLinkService.handle(data);
          });
        } catch (e) {
          debugPrint('[NotificationService] Error parsing notification payload: $e');
        }
      }
    }

    _initialized = true;
    debugPrint('[NotificationService] Inicializado correctamente.');
  }

  /// Cancela todas las suscripciones de FCM y permite reinicializar.
  Future<void> dispose() async {
    await _foregroundWebSub?.cancel();
    _foregroundWebSub = null;
    await _webSwClickSub?.cancel();
    _webSwClickSub = null;
    await _foregroundMobileSub?.cancel();
    _foregroundMobileSub = null;
    await _openedAppSub?.cancel();
    _openedAppSub = null;
    await _tokenRefreshSub?.cancel();
    _tokenRefreshSub = null;
    _initialized = false;
  }

  // ─── Permisos ──────────────────────────────────────────────────────────────

  Future<bool> requestPermissions() async {
    if (!_isSupported) return false;

    try {
      if (kIsWeb) {
        if (!_hasFirebaseApp) return false;
        // En web: pedir permiso a través de la API de Firebase Messaging
        final settings = await FirebaseMessaging.instance.requestPermission(
          alert: true,
          badge: true,
          sound: true,
        );
        debugPrint(
          '[NotificationService] Permiso web: ${settings.authorizationStatus}',
        );
        return settings.authorizationStatus ==
                AuthorizationStatus.authorized ||
            settings.authorizationStatus == AuthorizationStatus.provisional;
      }

      if (Platform.isAndroid) {
        var granted = false;
        if (_hasFirebaseApp) {
          final messaging = FirebaseMessaging.instance;
          final settings = await messaging.requestPermission(
            alert: true,
            badge: true,
            sound: true,
            announcement: false,
            carPlay: false,
            criticalAlert: false,
            provisional: false,
          );
          debugPrint(
            '[NotificationService] Permiso Android: ${settings.authorizationStatus}',
          );
          granted =
              settings.authorizationStatus == AuthorizationStatus.authorized ||
              settings.authorizationStatus == AuthorizationStatus.provisional;
        }

        // Solicitar también el permiso nativo POST_NOTIFICATIONS (Android 13+)
        final nativeGranted = await _localNotifications
            .resolvePlatformSpecificImplementation<
              AndroidFlutterLocalNotificationsPlugin
            >()
            ?.requestNotificationsPermission();
        return nativeGranted ?? granted;
      }

      if (Platform.isWindows) {
        // flutter_local_notifications v19 no requiere solicitud explícita de permiso
        // en Windows — las notificaciones Toast funcionan directamente.
        debugPrint(
          '[NotificationService] Windows: permisos de notificación por defecto.',
        );
        return true;
      }
      return false;
    } catch (e) {
      debugPrint('[NotificationService] Error solicitando permisos: $e');
      return false;
    }
  }

  // ─── Token FCM ─────────────────────────────────────────────────────────────

  /// Guarda el token FCM del dispositivo en Supabase (push_tokens).
  /// Solo se ejecuta una vez por sesión, reutilizando el mismo token si ya existe.
  Future<void> saveFcmToken() async {
    if (!_isSupported || !_hasFirebaseApp) return;

    // Web: necesita VAPID key; Android: usa google-services.json
    final bool isAndroid = !kIsWeb && Platform.isAndroid;
    if (!kIsWeb && !isAndroid) return; // Windows no tiene token FCM

    try {
      final messaging = FirebaseMessaging.instance;
      if (kIsWeb) {
        final settings = await messaging.getNotificationSettings();
        if (settings.authorizationStatus != AuthorizationStatus.authorized &&
            settings.authorizationStatus != AuthorizationStatus.provisional) {
          return;
        }
      }

      const platform = kIsWeb ? 'web' : 'android';

      // Escuchar refresh de token incluso si getToken() falla/retorna null ahora.
      _tokenRefreshSub ??= messaging.onTokenRefresh.listen((newToken) async {
        final uid = Supabase.instance.client.auth.currentUser?.id;
        if (uid == null) return;
        try {
          await Supabase.instance.client.from('push_tokens').upsert({
            'user_id': uid,
            'token': newToken,
            'platform': platform,
          }, onConflict: 'token');
          debugPrint('[NotificationService] Token FCM actualizado.');
        } catch (e) {
          debugPrint(
            '[NotificationService] Error actualizando token FCM: $e',
          );
        }
      });

      final token = kIsWeb
          ? await messaging.getToken(vapidKey: Env.firebaseVapidKey)
          : await messaging.getToken();

      if (token == null) return;

      final userId = Supabase.instance.client.auth.currentUser?.id;
      if (userId == null) return;

      await Supabase.instance.client
          .from('push_tokens')
          .upsert(
            {'user_id': userId, 'token': token, 'platform': platform},
            onConflict: 'token',
            ignoreDuplicates: false,
          );

      final previewLen = token.length.clamp(0, 20);
      debugPrint(
        '[NotificationService] Token FCM ($platform) guardado: ${token.substring(0, previewLen)}...',
      );
    } catch (e) {
      debugPrint('[NotificationService] Error guardando token FCM: $e');
      try {
        final uid = Supabase.instance.client.auth.currentUser?.id;
        final errStr = e.toString();
        final isOfflineError =
            e is SocketException ||
            errStr.contains('SocketException') ||
            errStr.contains('Failed host lookup') ||
            errStr.contains('ClientException');
        if (uid != null && !isOfflineError) {
          final redacted = errStr
              .replaceAll(RegExp(r'https?://\S+'), '[url]')
              .replaceAll(RegExp(r'[A-Za-z0-9_-]{32,}'), '[redacted]');
          final truncated = redacted.length > 250
              ? redacted.substring(0, 250)
              : redacted;
          await Supabase.instance.client.from('client_error_log').insert({
            'user_id': uid,
            'source': 'saveFcmToken',
            'message': truncated,
            'platform': kIsWeb ? 'web' : Platform.operatingSystem,
          });
        }
      } catch (logError) {
        debugPrint('[NotificationService] Error saving error log: $logError');
      }
    }
  }

  /// Elimina el token del dispositivo cuando el usuario cierra sesión.
  Future<void> deleteFcmToken() async {
    await _tokenRefreshSub?.cancel();
    _tokenRefreshSub = null;
    if (!_isSupported || !_hasFirebaseApp) return;
    final bool isAndroid = !kIsWeb && Platform.isAndroid;
    if (!kIsWeb && !isAndroid) return;

    try {
      final token = kIsWeb
          ? await FirebaseMessaging.instance.getToken(
              vapidKey: Env.firebaseVapidKey,
            )
          : await FirebaseMessaging.instance.getToken();
      if (token != null) {
        final userId = Supabase.instance.client.auth.currentUser?.id;
        var query = Supabase.instance.client
            .from('push_tokens')
            .delete()
            .eq('token', token);
        if (userId != null) {
          query = query.eq('user_id', userId);
        }
        await query;
        debugPrint('[NotificationService] Token FCM eliminado de Supabase.');
      }
    } catch (e) {
      debugPrint('[NotificationService] Error eliminando token FCM: $e');
    } finally {
      try {
        await FirebaseMessaging.instance.deleteToken();
      } catch (e) {
        debugPrint('[NotificationService] Error borrando token local FCM: $e');
      }
    }
  }

  // ─── Mostrar notificación local (foreground o Windows) ────────────────────

  Future<void> showNotification({
    required String title,
    required String body,
    Map<String, dynamic>? data,
    int? id,
  }) async {
    if (!_isSupported || kIsWeb) return; // En web lo gestiona el service worker

    final notificationId = id ?? (_nextNotificationId++ & 0x7fffffff);

    const androidDetails = AndroidNotificationDetails(
      'corpus_default',
      'Notificaciones de Corpus',
      channelDescription: 'Actividad de amigos, bundles y comentarios.',
      importance: Importance.high,
      priority: Priority.high,
      icon: '@mipmap/launcher_icon',
      color: Color(0xFF7E57C2),
    );

    const windowsDetails = WindowsNotificationDetails(
      actions: [
        WindowsAction(
          content: 'Abrir',
          arguments: 'open',
          activationType: WindowsActivationType.foreground,
        ),
      ],
    );

    final details = NotificationDetails(
      android: Platform.isAndroid ? androidDetails : null,
      windows: Platform.isWindows ? windowsDetails : null,
    );

    try {
      await _localNotifications.show(
        notificationId,
        title,
        body,
        details,
        payload: data != null ? jsonEncode(data) : null,
      );
    } catch (e) {
      debugPrint('[NotificationService] Error mostrando notificación local: $e');
    }
  }

  // ─── Notificación de prueba ────────────────────────────────────────────────

  Future<bool> sendTestNotification() async {
    try {
      final hasUser = Supabase.instance.client.auth.currentUser != null;
      if (hasUser && _hasFirebaseApp) {
        final token = kIsWeb
            ? await FirebaseMessaging.instance.getToken(
                vapidKey: Env.firebaseVapidKey,
              )
            : (Platform.isAndroid
                  ? await FirebaseMessaging.instance.getToken()
                  : null);

        if (token != null) {
          try {
            await Supabase.instance.client.functions.invoke(
              'send-test-notification',
              body: {'token': token},
            );
            debugPrint(
              '[NotificationService] Test notification enviada al token: ${token.substring(0, token.length.clamp(0, 12))}...',
            );
            return true;
          } on FunctionException catch (e) {
            if (e.status == 404) {
              await Supabase.instance.client.functions.invoke(
                'send-push-notification',
                body: {
                  'tokens': [token],
                  'data': {'type': 'test'},
                },
              );
              return true;
            }
            debugPrint('[NotificationService] Error enviando push de prueba: $e');
          }
        }
      }
    } catch (e) {
      debugPrint('[NotificationService] Error enviando push de prueba: $e');
    }

    // Fallback: mostrar en local (útil para Windows o entorno sin Firebase)
    await showNotification(
      title: 'Corpus — Notificación de prueba',
      body: 'Las notificaciones funcionan correctamente.',
      id: 9999,
    );
    return true;
  }

  // ─── Handlers internos ────────────────────────────────────────────────────

  /// Mensaje FCM recibido con la app en primer plano (Android) → mostrar notificación local.
  void _onForegroundMessage(RemoteMessage message) {
    final notification = message.notification;
    final data = message.data;
    final title = notification?.title ?? data['title']?.toString() ?? 'Corpus';
    final body = notification?.body ?? data['body']?.toString() ?? '';
    if (notification == null && title == 'Corpus' && body.isEmpty) {
      return;
    }

    showNotification(
      title: title,
      body: body,
      data: data,
      id: message.hashCode & 0x7fffffff,
    );
  }

  /// Mensaje FCM recibido con la app en primer plano (Web).
  /// El navegador no muestra notificaciones automáticamente en foreground,
  /// así que mostramos un banner in-app cuando haya un ScaffoldMessenger activo.
  void _onForegroundMessageWeb(RemoteMessage message) {
    final notification = message.notification;
    final data = message.data;
    final title = notification?.title ?? data['title']?.toString() ?? 'Corpus';
    final body = notification?.body ?? data['body']?.toString() ?? '';
    debugPrint('[NotificationService] Web foreground message: $title');

    final navContext = DeepLinkService.navigatorKey.currentContext;
    if (navContext == null || !navContext.mounted) return;
    final messenger = ScaffoldMessenger.maybeOf(navContext);
    if (messenger == null) return;
    final messageText = body.isNotEmpty ? '$title: $body' : title;
    messenger.showSnackBar(
      SnackBar(
        content: Text(messageText),
        duration: const Duration(seconds: 4),
        action: data.isNotEmpty
            ? SnackBarAction(
                label: 'Ver',
                onPressed: () => DeepLinkService.handle(data),
              )
            : null,
      ),
    );
  }

  void _onNotificationOpenedApp(RemoteMessage message) {
    DeepLinkService.handle(message.data);
  }

  /// Tap en notificación local (Windows foreground o Android foreground).
  void _onNotificationTapped(NotificationResponse response) {
    final payload = response.payload;
    if (payload == null || payload.isEmpty) return;
    try {
      final data = Map<String, dynamic>.from(jsonDecode(payload));
      DeepLinkService.handle(data);
    } catch (e) {
      debugPrint('[NotificationService] Payload inválido: $e');
    }
  }
}

// Fin de NotificationService
