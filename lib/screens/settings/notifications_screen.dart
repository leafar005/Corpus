import 'package:flutter/foundation.dart' show kIsWeb;
import 'package:flutter/material.dart';
import 'package:corpus/widgets/corpus_tabler_icon.dart';
import 'package:corpus/widgets/corpus_icon_kind.dart';
import 'package:corpus/globals.dart';
import '../../repositories/notifications_repository.dart';
import '../../services/notification_service.dart';
import '../../theme/corpus_theme_extension.dart';
import '../../widgets/corpus_section_title.dart';

/// Pantalla de ajustes de notificaciones.
/// Lee y escribe las preferencias del usuario mediante [NotificationsRepository].
/// Cada tipo de notificación tiene su propio switch individual.
class NotificationsScreen extends StatefulWidget {
  const NotificationsScreen({super.key, this.repository});

  final NotificationsRepository? repository;

  @override
  State<NotificationsScreen> createState() => _NotificationsScreenState();
}

class _NotificationsScreenState extends State<NotificationsScreen> {
  late final NotificationsRepository _repo =
      widget.repository ?? NotificationsRepository();
  bool _isLoading = true;
  bool _isSaving = false;
  int _saveSeq = 0;
  Future<void> _saveQueue = Future<void>.value();

  // Preferencias — valores por defecto son todos true
  bool _friendStartedPlaying = true;
  bool _friendFinishedGame = true;
  bool _friendWishlistedGame = true;
  bool _newBundle = true;
  bool _bundleExpiring = true;
  bool _commentOnReview = true;
  bool _replyToComment = true;

  @override
  void initState() {
    super.initState();
    _loadPreferences();
  }

  Future<void> _loadPreferences() async {
    if (_repo.currentUserId == null) {
      setState(() => _isLoading = false);
      return;
    }

    try {
      final data = await _repo.fetchNotificationPreferences();

      if (mounted) {
        setState(() {
          _friendStartedPlaying = data['friend_started_playing'] ?? true;
          _friendFinishedGame = data['friend_finished_game'] ?? true;
          _friendWishlistedGame = data['friend_wishlisted_game'] ?? true;
          _newBundle = data['new_bundle'] ?? true;
          _bundleExpiring = data['bundle_expiring'] ?? true;
          _commentOnReview = data['comment_on_review'] ?? true;
          _replyToComment = data['reply_to_comment'] ?? true;
        });
      }
    } catch (e) {
      debugPrint('[NotificationsScreen] Error cargando preferencias: $e');
    } finally {
      if (mounted) setState(() => _isLoading = false);
    }
  }

  bool _getField(String field) {
    switch (field) {
      case 'friend_started_playing':
        return _friendStartedPlaying;
      case 'friend_finished_game':
        return _friendFinishedGame;
      case 'friend_wishlisted_game':
        return _friendWishlistedGame;
      case 'new_bundle':
        return _newBundle;
      case 'bundle_expiring':
        return _bundleExpiring;
      case 'comment_on_review':
        return _commentOnReview;
      case 'reply_to_comment':
        return _replyToComment;
      default:
        return true;
    }
  }

  void _setField(String field, bool value) {
    switch (field) {
      case 'friend_started_playing':
        _friendStartedPlaying = value;
      case 'friend_finished_game':
        _friendFinishedGame = value;
      case 'friend_wishlisted_game':
        _friendWishlistedGame = value;
      case 'new_bundle':
        _newBundle = value;
      case 'bundle_expiring':
        _bundleExpiring = value;
      case 'comment_on_review':
        _commentOnReview = value;
      case 'reply_to_comment':
        _replyToComment = value;
    }
  }

  // Cambia el switch, serializa el guardado inmediato y revierte si falla
  Future<void> _toggle(String field, bool value) async {
    if (_repo.currentUserId == null) return;
    final previousValue = _getField(field);
    final seq = ++_saveSeq;
    setState(() {
      _setField(field, value);
      _isSaving = true;
    });

    final snapshotPayload = {
      'friend_started_playing': _friendStartedPlaying,
      'friend_finished_game': _friendFinishedGame,
      'friend_wishlisted_game': _friendWishlistedGame,
      'new_bundle': _newBundle,
      'bundle_expiring': _bundleExpiring,
      'comment_on_review': _commentOnReview,
      'reply_to_comment': _replyToComment,
    };

    late final Future<void> saveFuture;
    saveFuture = _saveQueue.then((_) async {
      await _repo.saveNotificationPreferences(snapshotPayload);
    });
    _saveQueue = saveFuture.catchError((_) {});

    try {
      await saveFuture;
    } catch (e) {
      if (mounted) {
        setState(() {
          _setField(field, previousValue);
        });
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text('Error guardando preferencias: $e')),
        );
      }
    } finally {
      if (mounted && seq == _saveSeq) {
        setState(() => _isSaving = false);
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final colorScheme = Theme.of(context).colorScheme;
    final isGuest = _repo.currentUserId == null;

    return Scaffold(
      backgroundColor: Theme.of(context).scaffoldBackgroundColor,
      appBar: AppBar(
        title: const CorpusScreenTitle('Notificaciones'),
        backgroundColor: Theme.of(context).scaffoldBackgroundColor,
        elevation: 0,
        actions: [
          if (_isSaving)
            const Padding(
              padding: EdgeInsets.symmetric(horizontal: 16),
              child: SizedBox(
                width: 18,
                height: 18,
                child: CircularProgressIndicator(strokeWidth: 2),
              ),
            ),
        ],
      ),
      body: _isLoading
          ? const Center(child: CircularProgressIndicator())
          : ListView(
              padding: EdgeInsets.only(
                top: 16.0,
                bottom: getBottomSpacer(context),
                left: 16.0,
                right: 16.0,
              ),
              children: [
                if (isGuest)
                  Container(
                    margin: const EdgeInsets.only(bottom: 16),
                    padding: const EdgeInsets.all(12),
                    decoration: BoxDecoration(
                      color: colorScheme.surfaceContainerHighest,
                      borderRadius: CorpusThemeExtension.of(context).radiusMedium,
                    ),
                    child: const Text(
                      'Inicia sesión para configurar tus preferencias de notificaciones.',
                      textAlign: TextAlign.center,
                    ),
                  ),
                // ── Amigos ────────────────────────────────────────────────
                _buildSectionHeader('Amigos'),
                _buildNotifTile(
                  icon: CorpusIconKind.sportsEsportsOutlined,
                  iconColor: colorScheme.primary,
                  title: 'Amigo empieza a jugar',
                  subtitle: 'Cuando un amigo inicia un juego nuevo.',
                  value: _friendStartedPlaying,
                  onChanged: isGuest
                      ? null
                      : (v) => _toggle('friend_started_playing', v),
                ),
                _buildNotifTile(
                  icon: CorpusIconKind.emojiEventsOutlined,
                  iconColor: Colors.amber,
                  title: 'Amigo termina un juego',
                  subtitle: 'Cuando un amigo marca un juego como completado.',
                  value: _friendFinishedGame,
                  onChanged: isGuest
                      ? null
                      : (v) => _toggle('friend_finished_game', v),
                ),
                _buildNotifTile(
                  icon: CorpusIconKind.bookmarkAddOutlined,
                  iconColor: Colors.deepPurpleAccent,
                  title: 'Amigo añade a wishlist',
                  subtitle: 'Cuando un amigo quiere jugar a un juego.',
                  value: _friendWishlistedGame,
                  onChanged: isGuest
                      ? null
                      : (v) => _toggle('friend_wishlisted_game', v),
                ),

                const Divider(height: 24, indent: 16, endIndent: 16),

                // ── Bundles ───────────────────────────────────────────────
                _buildSectionHeader('Bundles'),
                _buildNotifTile(
                  icon: CorpusIconKind.redeemOutlined,
                  iconColor: Colors.green,
                  title: 'Bundle nuevo disponible',
                  subtitle:
                      'Cuando aparece un nuevo bundle en Humble o Fanatical.',
                  value: _newBundle,
                  onChanged: isGuest ? null : (v) => _toggle('new_bundle', v),
                ),
                _buildNotifTile(
                  icon: CorpusIconKind.timerOutlined,
                  iconColor: Colors.orange,
                  title: 'Bundle a punto de caducar',
                  subtitle: 'Aviso 24h antes de que un bundle expire.',
                  value: _bundleExpiring,
                  onChanged:
                      isGuest ? null : (v) => _toggle('bundle_expiring', v),
                ),

                const Divider(height: 24, indent: 16, endIndent: 16),

                // ── Social ────────────────────────────────────────────────
                _buildSectionHeader('Social'),
                _buildNotifTile(
                  icon: CorpusIconKind.commentOutlined,
                  iconColor: colorScheme.secondary,
                  title: 'Comentario en tu reseña',
                  subtitle: 'Cuando alguien comenta en una de tus reseñas.',
                  value: _commentOnReview,
                  onChanged:
                      isGuest ? null : (v) => _toggle('comment_on_review', v),
                ),
                _buildNotifTile(
                  icon: CorpusIconKind.replyOutlined,
                  iconColor: colorScheme.tertiary,
                  title: 'Respuesta a tu comentario',
                  subtitle:
                      'Cuando alguien te menciona con @tu_usuario en un comentario.',
                  value: _replyToComment,
                  onChanged:
                      isGuest ? null : (v) => _toggle('reply_to_comment', v),
                ),

                const SizedBox(height: 24),
                const Divider(height: 1, indent: 16, endIndent: 16),

                // ── Permisos web + Prueba ─────────────────────────────────
                if (kIsWeb)
                  Padding(
                    padding: const EdgeInsets.fromLTRB(16, 16, 16, 0),
                    child: FilledButton.icon(
                      onPressed: () async {
                        try {
                          final granted =
                              await NotificationService().requestPermissions();
                          if (granted) {
                            await NotificationService().saveFcmToken();
                          }
                          if (context.mounted) {
                            ScaffoldMessenger.of(context).showSnackBar(
                              SnackBar(
                                content: Text(
                                  granted
                                      ? 'Notificaciones activadas en este navegador.'
                                      : 'No se concedió el permiso de notificaciones.',
                                ),
                                duration: const Duration(seconds: 2),
                              ),
                            );
                          }
                        } catch (e) {
                          if (context.mounted) {
                            ScaffoldMessenger.of(context).showSnackBar(
                              SnackBar(
                                content: Text(
                                  'No se pudieron activar las notificaciones: $e',
                                ),
                              ),
                            );
                          }
                        }
                      },
                      icon: const CorpusTablerIcon(
                        CorpusIconKind.notificationsActiveOutlined,
                      ),
                      label: const Text(
                        'Activar notificaciones en este navegador',
                      ),
                      style: FilledButton.styleFrom(
                        minimumSize: const Size(double.infinity, 48),
                        shape: RoundedRectangleBorder(
                          borderRadius: CorpusThemeExtension.of(context).radiusMedium,
                        ),
                      ),
                    ),
                  ),
                Padding(
                  padding: const EdgeInsets.all(16),
                  child: OutlinedButton.icon(
                    onPressed: () async {
                      try {
                        final sent =
                            await NotificationService().sendTestNotification();
                        if (context.mounted) {
                          ScaffoldMessenger.of(context).showSnackBar(
                            SnackBar(
                              content: Text(
                                sent
                                    ? 'Notificación de prueba enviada.'
                                    : 'No se pudo enviar la notificación de prueba.',
                              ),
                              duration: const Duration(seconds: 2),
                            ),
                          );
                        }
                      } catch (e) {
                        if (context.mounted) {
                          ScaffoldMessenger.of(context).showSnackBar(
                            SnackBar(
                              content: Text(
                                'Error enviando notificación de prueba: $e',
                              ),
                            ),
                          );
                        }
                      }
                    },
                    icon: const CorpusTablerIcon(CorpusIconKind.notificationsActiveOutlined),
                    label: const Text('Enviar notificación de prueba'),
                    style: OutlinedButton.styleFrom(
                      minimumSize: const Size(double.infinity, 48),
                      shape: RoundedRectangleBorder(
                        borderRadius: CorpusThemeExtension.of(context).radiusMedium,
                      ),
                    ),
                  ),
                ),

                // Nota informativa sobre la plataforma
                Padding(
                  padding: const EdgeInsets.symmetric(horizontal: 16),
                  child: Text(
                    kIsWeb
                        ? 'En iPhone (iOS 16.4+) las notificaciones Web Push solo funcionan tras añadir Corpus a la pantalla de inicio (PWA) y activarlas con el botón superior.'
                        : 'Las notificaciones de amigos y comentarios se envían incluso con la app cerrada en Android. En Windows, solo funcionan con la app abierta.',
                    style: TextStyle(
                      fontSize: 12,
                      color: colorScheme.onSurfaceVariant,
                      height: 1.5,
                    ),
                    textAlign: TextAlign.center,
                  ),
                ),
                const SizedBox(height: 24),
              ],
            ),
    );
  }

  Widget _buildSectionHeader(String title) {
    return Padding(
      padding: const EdgeInsets.fromLTRB(16, 8, 16, 4),
      child: Text(
        title.toUpperCase(),
        style: TextStyle(
          fontSize: 11,
          fontWeight: FontWeight.bold,
          letterSpacing: 1.2,
          color: Theme.of(context).colorScheme.onSurfaceVariant,
        ),
      ),
    );
  }

  Widget _buildNotifTile({
    required CorpusIconKind icon,
    required Color iconColor,
    required String title,
    required String subtitle,
    required bool value,
    required ValueChanged<bool>? onChanged,
  }) {
    return SwitchListTile(
      secondary: Container(
        padding: const EdgeInsets.all(8),
        decoration: BoxDecoration(
          color: iconColor.withValues(alpha: 0.12),
          shape: BoxShape.circle,
        ),
        child: CorpusTablerIcon(icon, size: 20, color: iconColor),
      ),
      title: Text(title, style: const TextStyle(fontWeight: FontWeight.w600)),
      subtitle: Text(
        subtitle,
        style: TextStyle(
          fontSize: 12,
          color: Theme.of(context).colorScheme.onSurfaceVariant,
        ),
      ),
      value: value,
      activeThumbColor: Theme.of(context).colorScheme.primary,
      onChanged: onChanged,
    );
  }
}
