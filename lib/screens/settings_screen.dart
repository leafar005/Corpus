import 'package:flutter/foundation.dart' show kDebugMode;
import 'package:flutter/material.dart';
import 'package:corpus/globals.dart';
import 'package:corpus/repositories/auth_repository.dart';
import 'package:corpus/repositories/profile_repository.dart';
import 'package:corpus/repositories/review_repository.dart';
import 'package:corpus/routes/corpus_router.dart';
import 'package:corpus/screens/library/game_details/game_details_controller.dart';
import 'package:corpus/screens/profile/edit_profile_screen.dart';
import 'package:corpus/state/session_state.dart';
import 'package:corpus/theme/corpus_theme_extension.dart';
import 'package:corpus/widgets/corpus_section_title.dart';
import 'package:corpus/widgets/corpus_tabler_icon.dart';
import '../services/notification_service.dart';
import '../services/user_settings_service.dart';

class SettingsScreen extends StatefulWidget {
  final Map<String, dynamic> userProfile;
  final List<Map<String, dynamic>?> hallOfFame;
  final AuthRepository? authRepository;
  final ReviewRepository? reviewRepository;
  final ProfileRepository? profileRepository;
  final UserSettingsService? settingsService;

  const SettingsScreen({
    super.key,
    required this.userProfile,
    required this.hallOfFame,
    this.authRepository,
    this.reviewRepository,
    this.profileRepository,
    this.settingsService,
  });

  @override
  State<SettingsScreen> createState() => _SettingsScreenState();
}

class _SettingsScreenState extends State<SettingsScreen> {
  late final AuthRepository _authRepo =
      widget.authRepository ?? AuthRepository();
  late final ReviewRepository _reviewRepo =
      widget.reviewRepository ?? ReviewRepository();
  late final ProfileRepository _profileRepo =
      widget.profileRepository ?? ProfileRepository();
  late final UserSettingsService _settingsService =
      widget.settingsService ?? UserSettingsService();
  late final Future<LocalPreferencesHandle> _prefsFuture;
  late Map<String, dynamic> _userProfile;
  late List<Map<String, dynamic>?> _hallOfFame;
  bool _isSigningOut = false;
  bool _isClearingAccount = false;

  @override
  void initState() {
    super.initState();
    _prefsFuture = _settingsService.loadPreferencesHandle();
    _userProfile = Map<String, dynamic>.from(widget.userProfile);
    _hallOfFame = List<Map<String, dynamic>?>.from(widget.hallOfFame);
  }

  @override
  void didUpdateWidget(covariant SettingsScreen oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.userProfile != widget.userProfile) {
      _userProfile = Map<String, dynamic>.from(widget.userProfile);
    }
    if (oldWidget.hallOfFame != widget.hallOfFame) {
      _hallOfFame = List<Map<String, dynamic>?>.from(widget.hallOfFame);
    }
  }

  Future<void> _refreshProfileFromRepo() async {
    final userId = _authRepo.currentUserId;
    if (userId == null || userId.isEmpty) return;
    try {
      final results = await Future.wait<dynamic>([
        _profileRepo.fetchUserProfile(userId, isOwnProfile: true),
        _profileRepo.fetchParsedHallOfFame(userId),
      ]);
      if (!mounted) return;
      final refreshedProfile = results[0] as Map<String, dynamic>?;
      final refreshedHof = results[1] as List<Map<String, dynamic>?>;
      setState(() {
        if (refreshedProfile != null) {
          _userProfile = Map<String, dynamic>.from(refreshedProfile);
        }
        _hallOfFame = List<Map<String, dynamic>?>.from(refreshedHof);
      });
    } catch (e) {
      debugPrint('[SettingsScreen] Error refreshing profile: $e');
    }
  }

  Future<void> _handleSignOut() async {
    if (_isSigningOut) return;
    setState(() => _isSigningOut = true);
    try {
      try {
        await _settingsService.flushNow();
      } catch (e) {
        debugPrint('[SettingsScreen] Error flushing settings on signOut: $e');
      }
      try {
        await NotificationService().deleteFcmToken();
      } catch (e) {
        debugPrint('[SettingsScreen] Error deleting FCM token on signOut: $e');
      }
      try {
        await _settingsService.setMainTabIndex(0);
      } catch (e) {
        debugPrint('[SettingsScreen] Error resetting main_tab_index: $e');
      }
      if (mounted) {
        SessionScope.of(context).resetValuesToDefaults();
      }
      GameDetailsController.clearSessionCache();
      await _authRepo.signOut();
      if (mounted && Navigator.of(context).canPop()) {
        Navigator.pop(context);
      }
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(
            content: Text('No se pudo cerrar sesión. Inténtalo de nuevo.'),
          ),
        );
      }
    } finally {
      if (mounted) {
        setState(() => _isSigningOut = false);
      }
    }
  }

  Future<void> _handleDebugClearAccount() async {
    if (_isClearingAccount) return;
    final confirm = await showDialog<bool>(
      context: context,
      builder: (dialogContext) => AlertDialog(
        backgroundColor: Theme.of(dialogContext).colorScheme.surface,
        title: const Text('¿Vaciar cuenta por completo?'),
        content: const Text(
          'Esto borrará TODOS tus juegos y reseñas de la base de datos. Es una acción irreversible.',
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(dialogContext, false),
            child: const Text('Cancelar'),
          ),
          ElevatedButton(
            style: ElevatedButton.styleFrom(
              backgroundColor: Colors.red,
              foregroundColor: Colors.white,
            ),
            onPressed: () => Navigator.pop(dialogContext, true),
            child: const Text('VACIAR CUENTA'),
          ),
        ],
      ),
    );

    if (confirm != true || !mounted || _isClearingAccount) return;

    if (_reviewRepo.currentUserId == null) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text('No hay sesión activa.'),
          backgroundColor: Colors.red,
        ),
      );
      return;
    }

    _isClearingAccount = true;
    var loadingDialogOpen = true;
    final rootNavigator = Navigator.of(context, rootNavigator: true);
    showDialog<void>(
      context: context,
      barrierDismissible: false,
      routeSettings: const RouteSettings(name: 'loading_dialog'),
      builder: (context) => const Center(child: CircularProgressIndicator()),
    ).whenComplete(() {
      loadingDialogOpen = false;
    });

    Object? deleteError;
    try {
      await _reviewRepo.debugClearCurrentAccountData();
      if (mounted) {
        SessionScope.of(context).notifyLibraryUpdated();
      }
    } catch (e) {
      deleteError = e;
    } finally {
      _isClearingAccount = false;
      if (loadingDialogOpen &&
          rootNavigator.mounted &&
          rootNavigator.canPop()) {
        loadingDialogOpen = false;
        rootNavigator.pop(); // Cerrar spinner
      }
    }

    if (!mounted) return;
    if (deleteError != null) {
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text('Error al vaciar: $deleteError'),
          backgroundColor: Colors.red,
        ),
      );
    } else {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text('Cuenta vaciada limpiamente.'),
          backgroundColor: Colors.orange,
        ),
      );
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: Theme.of(context).scaffoldBackgroundColor,
      appBar: AppBar(
        title: const CorpusScreenTitle('Ajustes'),
        backgroundColor: Theme.of(context).scaffoldBackgroundColor,
        elevation: 0,
      ),
      body: ListView(
        padding: EdgeInsets.only(
          top: 8,
          left: 16,
          right: 16,
          bottom: getBottomSpacer(context),
        ),
        children: [
          _buildSettingsTile(
            context: context,
            leading: const CorpusTablerIcon.userFilled(size: 20),
            title: 'Cuenta',
            subtitle: 'Editar perfil, nombre de usuario',
            onTap: () async {
              final result = await context.pushEditProfile<Object?>(
                _userProfile,
                _hallOfFame,
              );
              if (!mounted) return;
              if (result is EditProfileResult) {
                setState(() {
                  _userProfile = Map<String, dynamic>.from(result.userProfile);
                  _hallOfFame = List<Map<String, dynamic>?>.from(
                    result.hallOfFame,
                  );
                });
              }
              await _refreshProfileFromRepo();
            },
          ),
          _buildSettingsTile(
            context: context,
            leading: const CorpusTablerIcon.palette(size: 20),
            title: 'Apariencia',
            subtitle: 'Modo, color principal',
            onTap: () {
              context.pushAppearance();
            },
          ),
          _buildSettingsTile(
            context: context,
            leading: const CorpusTablerIcon.bell(size: 20),
            title: 'Notificaciones',
            subtitle: 'Avisos, interacciones',
            onTap: () {
              context.pushNotifications();
            },
          ),
          _buildSettingsTile(
            context: context,
            leading: const CorpusTablerIcon.plug(size: 20),
            title: 'Integraciones',
            subtitle: 'Vincular Steam, importar Stash',
            trailing: const CorpusTablerIcon.chevronRight(size: 20),
            onTap: () {
              context.pushIntegrations();
            },
          ),
          _buildSettingsTile(
            context: context,
            leading: const CorpusTablerIcon.info(size: 20),
            title: 'Información',
            subtitle: 'Acerca de Corpus',
            onTap: () {
              context.pushInfo();
            },
          ),

          Divider(
            color: Theme.of(
              context,
            ).colorScheme.onSurface.withValues(alpha: 0.24),
            height: 32,
          ),
          Padding(
            padding: const EdgeInsets.symmetric(
              horizontal: 16.0,
              vertical: 8.0,
            ),
            child: Text(
              'Preferencias',
              style: TextStyle(
                fontWeight: FontWeight.bold,
                color: Theme.of(context).colorScheme.onSurfaceVariant,
              ),
            ),
          ),
          FutureBuilder<LocalPreferencesHandle>(
            future: _prefsFuture,
            builder: (context, snapshot) {
              if (!snapshot.hasData) {
                return const ListTile(
                  leading: CircularProgressIndicator(),
                  title: Text('Cargando preferencias...'),
                );
              }
              final prefs = snapshot.data!;
              return StatefulBuilder(
                builder: (context, setLocalState) {
                  final localizeLinks = prefs.localizeLinks;
                  final duracionDeEnabled =
                      prefs.timeSourcePref == 'duracionde';
                  return Column(
                    children: [
                      SwitchListTile(
                        secondary: const CorpusTablerIcon.language(size: 20),
                        title: const Text('Traducir enlaces de tiendas'),
                        subtitle: const Text(
                          'Convierte los enlaces de tiendas a euros y español.',
                        ),
                        value: localizeLinks,
                        activeThumbColor: Theme.of(context).colorScheme.primary,
                        onChanged: (bool value) {
                          prefs.setLocalizeLinks(value);
                          setLocalState(() {});
                        },
                      ),
                      SwitchListTile(
                        secondary: const CorpusTablerIcon.timer(size: 20),
                        title: const Text('DuracionDe (experimental)'),
                        subtitle: const Text(
                          'Obtener tiempos de duración en español desde duracionde.com (con fallback a IGDB).',
                        ),
                        value: duracionDeEnabled,
                        activeThumbColor: Theme.of(context).colorScheme.primary,
                        onChanged: (bool value) {
                          final prefValue = value ? 'duracionde' : 'igdb';
                          prefs.setTimeSourcePref(prefValue);
                          setLocalState(() {});
                        },
                      ),
                    ],
                  );
                },
              );
            },
          ),

          if (kDebugMode) ...[
            Divider(
              color: Theme.of(
                context,
              ).colorScheme.onSurface.withValues(alpha: 0.24),
              height: 32,
            ),

            ListTile(
              leading: const CorpusTablerIcon.trashX(
                size: 20,
                color: Colors.orange,
              ),
              title: const Text(
                'DEBUG: Vaciar cuenta',
                style: TextStyle(
                  color: Colors.orange,
                  fontWeight: FontWeight.bold,
                ),
              ),
              onTap: _handleDebugClearAccount,
            ),
          ],

          Divider(
            color: Theme.of(
              context,
            ).colorScheme.onSurface.withValues(alpha: 0.24),
            height: 32,
          ),
          ListTile(
            leading: CorpusTablerIcon.logout(
              size: 20,
              color: Theme.of(context).colorScheme.error,
            ),
            title: Text(
              'Cerrar sesión',
              style: TextStyle(
                color: Theme.of(context).colorScheme.error,
                fontWeight: FontWeight.bold,
              ),
            ),
            onTap: _isSigningOut ? null : _handleSignOut,
          ),
        ],
      ),
    );
  }

  Widget _buildSettingsTile({
    required BuildContext context,
    required Widget leading,
    required String title,
    required String subtitle,
    required VoidCallback onTap,
    Widget? trailing,
  }) {
    final ext = CorpusThemeExtension.of(context);
    return Container(
      margin: const EdgeInsets.only(bottom: 8),
      decoration: BoxDecoration(
        color: Theme.of(context).colorScheme.surface,
        borderRadius: ext.radiusMedium,
        border: Border.all(
          color: Theme.of(
            context,
          ).colorScheme.onSurface.withValues(alpha: 0.05),
        ),
      ),
      child: Material(
        type: MaterialType.transparency,
        borderRadius: ext.radiusMedium,
        clipBehavior: Clip.antiAlias,
        child: ListTile(
          leading: Container(
            padding: const EdgeInsets.all(8),
            decoration: BoxDecoration(
              color: Theme.of(context).colorScheme.surfaceContainerHighest,
              shape: BoxShape.circle,
            ),
            child: leading,
          ),
          title: Text(
            title,
            style: const TextStyle(fontWeight: FontWeight.bold),
          ),
          subtitle: Text(subtitle),
          trailing: trailing ?? const CorpusTablerIcon.chevronRight(size: 20),
          onTap: onTap,
        ),
      ),
    );
  }
}
