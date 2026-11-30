import 'package:flutter/foundation.dart' show kDebugMode, visibleForTesting;
import 'package:flutter/material.dart';
import 'package:corpus/widgets/corpus_icon_kind.dart';

import '../models/models.dart';

import '../screens/activity/grouped_post_details_screen.dart';
import '../screens/activity/review_details_screen.dart';
import '../screens/appearance_screen.dart';
import '../screens/design/design_screen.dart';
import '../screens/auth/forgot_password_screen.dart';
import '../screens/auth/login_screen.dart';
import '../screens/auth/register_screen.dart';
import '../screens/info_screen.dart';
import '../screens/library/game_details_screen.dart';
import '../screens/library/group_games_screen.dart';
import '../screens/library/search_screen.dart';
import '../screens/profile/achievement_games_screen.dart';
import '../screens/profile/achievements_screen.dart';
import '../screens/profile/collection_shelf_screen.dart';
import '../screens/profile/edit_profile_screen.dart';
import '../screens/profile/hall_of_fame_selector_screen.dart';
import '../screens/profile/profile_screen.dart';
import '../screens/settings/home_appearance_screen.dart';
import '../screens/settings/import_preview_screen.dart';
import '../screens/settings/info_tab_appearance_screen.dart';
import '../screens/settings/integrations_screen.dart';
import '../screens/settings/notifications_screen.dart';
import '../screens/social/notifications_feed_screen.dart';
import '../screens/settings/steam_import_progress_screen.dart';
import '../screens/settings_screen.dart';
import '../screens/social/friends_screen.dart';
import '../screens/bundles/bundle_details_screen.dart';
import '../services/import_service.dart';
import '../utils/corpus_logger.dart';
import '../globals.dart';
import 'package:corpus/routes/app_routes.dart';

// ── Argumentos de rutas ──────────────────────────────────────────────────────

class GameDetailsArgs {
  final Game gameData;
  final ScrollController? scrollController;
  final bool autoOpenReview;

  const GameDetailsArgs({
    required this.gameData,
    this.scrollController,
    this.autoOpenReview = false,
  });
}

class BundleDetailsArgs {
  final Map<String, dynamic> bundleData;

  const BundleDetailsArgs({required this.bundleData});
}

class ReviewDetailsArgs {
  final Game gameData;
  final Map<String, dynamic>? userData;
  final Map<String, dynamic> reviewData;
  final String? postId;
  final bool focusComment;

  const ReviewDetailsArgs({
    required this.gameData,
    required this.userData,
    required this.reviewData,
    this.postId,
    this.focusComment = false,
  });
}

class GroupedPostDetailsArgs {
  final String postId;
  final Map<String, dynamic>? actorData;
  final String? status;
  final String? createdAt;
  final List<Map<String, dynamic>>? initialGames;
  final PostStats? initialStats;
  final bool focusComment;

  const GroupedPostDetailsArgs({
    required this.postId,
    this.actorData,
    this.status,
    this.createdAt,
    this.initialGames,
    this.initialStats,
    this.focusComment = false,
  });
}

class ProfileArgs {
  final String? userId;

  const ProfileArgs({this.userId});
}

class SearchArgs {
  final String? initialQuery;
  final bool isSelectionMode;

  const SearchArgs({this.initialQuery, this.isSelectionMode = false});
}

class SettingsArgs {
  final Map<String, dynamic> userProfile;
  final List<Map<String, dynamic>?> hallOfFame;

  const SettingsArgs({required this.userProfile, required this.hallOfFame});
}

class EditProfileArgs {
  final Map<String, dynamic> userProfile;
  final List<Map<String, dynamic>?> hallOfFame;

  const EditProfileArgs({required this.userProfile, required this.hallOfFame});
}

class AchievementsArgs {
  final String userId;
  final int initialXp;

  const AchievementsArgs({required this.userId, required this.initialXp});
}

class AchievementGamesArgs {
  final String? userId;
  final String achievementId;
  final String achievementName;
  final int? companyId;
  final int? collectionId;
  final int? franchiseId;
  final int? collectionId2;
  final int? franchiseId2;
  final List<Map<String, dynamic>> milestones;
  final CorpusIconKind? achievementIcon;
  final Color? achievementColor;

  const AchievementGamesArgs({
    this.userId,
    required this.achievementId,
    required this.achievementName,
    this.companyId,
    this.collectionId,
    this.franchiseId,
    this.collectionId2,
    this.franchiseId2,
    required this.milestones,
    this.achievementIcon,
    this.achievementColor,
  });
}

class GroupGamesArgs {
  final String title;
  final int collectionId;
  final bool isFranchise;
  final bool isCompany;

  const GroupGamesArgs({
    required this.title,
    required this.collectionId,
    this.isFranchise = false,
    this.isCompany = false,
  });
}

class HallOfFameSelectorArgs {
  final int pinOrder;

  const HallOfFameSelectorArgs({required this.pinOrder});
}

class SteamImportProgressArgs {
  final int minPlaytimeMinutes;

  const SteamImportProgressArgs({required this.minPlaytimeMinutes});
}

class ImportPreviewArgs {
  final List<CsvGameRow> rows;

  const ImportPreviewArgs({required this.rows});
}

// ── Generador de rutas ─────────────────────────────────────────────────────────

abstract final class CorpusRouter {
  static final _log = CorpusLogger('CorpusRouter');

  static Route<T> _invalidArgumentsRoute<T>(RouteSettings settings) {
    _log.warning(
      'Argumentos inválidos o ausentes para ${settings.name}: ${settings.arguments.runtimeType}',
    );
    return MaterialPageRoute<T>(
      settings: settings,
      builder: (_) => Scaffold(
        appBar: AppBar(title: const Text('Ruta no disponible')),
        body: const Center(
          child: Padding(
            padding: EdgeInsets.all(24),
            child: Text(
              'No se pudo abrir esta pantalla porque faltan datos de navegación.',
              textAlign: TextAlign.center,
            ),
          ),
        ),
      ),
    );
  }

  static Route<T> route<T>(RouteSettings settings) {
    final rawArgs = settings.arguments;
    switch (settings.name) {
      case AppRoutes.gameDetails:
        if (rawArgs is! GameDetailsArgs) {
          return _invalidArgumentsRoute<T>(settings);
        }
        return MaterialPageRoute<T>(
          settings: settings,
          builder: (_) => GameDetailsScreen(
            gameData: rawArgs.gameData,
            scrollController: rawArgs.scrollController,
            autoOpenReview: rawArgs.autoOpenReview,
          ),
        );

      case AppRoutes.reviewDetails:
        if (rawArgs is! ReviewDetailsArgs) {
          return _invalidArgumentsRoute<T>(settings);
        }
        return MaterialPageRoute<T>(
          settings: settings,
          builder: (_) => ReviewDetailsScreen(
            gameData: rawArgs.gameData,
            userData: rawArgs.userData,
            reviewData: rawArgs.reviewData,
            postId: rawArgs.postId,
            focusComment: rawArgs.focusComment,
          ),
        );

      case AppRoutes.groupedPostDetails:
        if (rawArgs is! GroupedPostDetailsArgs) {
          return _invalidArgumentsRoute<T>(settings);
        }
        return MaterialPageRoute<T>(
          settings: settings,
          builder: (_) => GroupedPostDetailsScreen(
            postId: rawArgs.postId,
            actorData: rawArgs.actorData,
            status: rawArgs.status,
            createdAt: rawArgs.createdAt,
            initialGames: rawArgs.initialGames,
            initialStats: rawArgs.initialStats,
            focusComment: rawArgs.focusComment,
          ),
        );

      case AppRoutes.bundleDetails:
        if (rawArgs is! BundleDetailsArgs) {
          return _invalidArgumentsRoute<T>(settings);
        }
        return MaterialPageRoute<T>(
          settings: settings,
          builder: (_) => BundleDetailsScreen(bundleData: rawArgs.bundleData),
        );

      case AppRoutes.profile:
        if (rawArgs != null && rawArgs is! ProfileArgs) {
          return _invalidArgumentsRoute<T>(settings);
        }
        final args = rawArgs as ProfileArgs?;
        return MaterialPageRoute<T>(
          settings: settings,
          builder: (_) => ProfileScreen(userId: args?.userId),
        );

      case AppRoutes.search:
        if (rawArgs != null && rawArgs is! SearchArgs) {
          return _invalidArgumentsRoute<T>(settings);
        }
        final args = rawArgs as SearchArgs?;
        return MaterialPageRoute<T>(
          settings: settings,
          builder: (_) => SearchScreen(
            initialQuery: args?.initialQuery,
            isSelectionMode: args?.isSelectionMode ?? false,
          ),
        );

      case AppRoutes.friends:
        return MaterialPageRoute<T>(
          settings: settings,
          builder: (_) => const FriendsScreen(),
        );

      case AppRoutes.settings:
        if (rawArgs is! SettingsArgs) {
          return _invalidArgumentsRoute<T>(settings);
        }
        return MaterialPageRoute<T>(
          settings: settings,
          builder: (_) => SettingsScreen(
            userProfile: rawArgs.userProfile,
            hallOfFame: rawArgs.hallOfFame,
          ),
        );

      case AppRoutes.editProfile:
        if (rawArgs is! EditProfileArgs) {
          return _invalidArgumentsRoute<T>(settings);
        }
        return MaterialPageRoute<T>(
          settings: settings,
          builder: (_) => EditProfileScreen(
            userProfile: rawArgs.userProfile,
            hallOfFame: rawArgs.hallOfFame,
          ),
        );

      case AppRoutes.appearance:
        return MaterialPageRoute<T>(
          settings: settings,
          builder: (_) => const AppearanceScreen(),
        );

      case AppRoutes.notifications:
        return MaterialPageRoute<T>(
          settings: settings,
          builder: (_) => const NotificationsScreen(),
        );
      case AppRoutes.notificationsFeed:
        return MaterialPageRoute<T>(
          settings: settings,
          builder: (_) => const NotificationsFeedScreen(),
        );

      case AppRoutes.integrations:
        return MaterialPageRoute<T>(
          settings: settings,
          builder: (_) => const IntegrationsScreen(),
        );

      case AppRoutes.info:
        return MaterialPageRoute<T>(
          settings: settings,
          builder: (_) => const InfoScreen(),
        );

      case AppRoutes.homeAppearance:
        return MaterialPageRoute<T>(
          settings: settings,
          builder: (_) => const HomeAppearanceScreen(),
        );

      case AppRoutes.infoTabAppearance:
        return MaterialPageRoute<T>(
          settings: settings,
          builder: (_) => const InfoTabAppearanceScreen(),
        );

      case AppRoutes.achievements:
        if (rawArgs is! AchievementsArgs) {
          return _invalidArgumentsRoute<T>(settings);
        }
        return MaterialPageRoute<T>(
          settings: settings,
          builder: (_) => AchievementsScreen(
            userId: rawArgs.userId,
            initialXp: rawArgs.initialXp,
          ),
        );

      case AppRoutes.achievementGames:
        if (rawArgs is! AchievementGamesArgs) {
          return _invalidArgumentsRoute<T>(settings);
        }
        return MaterialPageRoute<T>(
          settings: settings,
          builder: (_) => AchievementGamesScreen(
            userId: rawArgs.userId,
            achievementId: rawArgs.achievementId,
            achievementName: rawArgs.achievementName,
            companyId: rawArgs.companyId,
            collectionId: rawArgs.collectionId,
            franchiseId: rawArgs.franchiseId,
            collectionId2: rawArgs.collectionId2,
            franchiseId2: rawArgs.franchiseId2,
            milestones: rawArgs.milestones,
            achievementIcon: rawArgs.achievementIcon,
            achievementColor: rawArgs.achievementColor,
          ),
        );

      case AppRoutes.groupGames:
        if (rawArgs is! GroupGamesArgs) {
          return _invalidArgumentsRoute<T>(settings);
        }
        return MaterialPageRoute<T>(
          settings: settings,
          builder: (_) => GroupGamesScreen(
            title: rawArgs.title,
            collectionId: rawArgs.collectionId,
            isFranchise: rawArgs.isFranchise,
            isCompany: rawArgs.isCompany,
          ),
        );

      case AppRoutes.hallOfFameSelector:
        if (rawArgs is! HallOfFameSelectorArgs) {
          return _invalidArgumentsRoute<T>(settings);
        }
        return MaterialPageRoute<T>(
          settings: settings,
          builder: (_) => HallOfFameSelectorScreen(pinOrder: rawArgs.pinOrder),
        );

      case AppRoutes.login:
        return MaterialPageRoute<T>(
          settings: settings,
          builder: (_) => const LoginScreen(),
        );

      case AppRoutes.register:
        return MaterialPageRoute<T>(
          settings: settings,
          builder: (_) => const RegisterScreen(),
        );

      case AppRoutes.forgotPassword:
        return MaterialPageRoute<T>(
          settings: settings,
          builder: (_) => const ForgotPasswordScreen(),
        );

      case AppRoutes.steamImportProgress:
        if (rawArgs is! SteamImportProgressArgs) {
          return _invalidArgumentsRoute<T>(settings);
        }
        return MaterialPageRoute<T>(
          settings: settings,
          builder: (_) => SteamImportProgressScreen(
            minPlaytimeMinutes: rawArgs.minPlaytimeMinutes,
          ),
        );

      case AppRoutes.importPreview:
        if (rawArgs is! ImportPreviewArgs) {
          return _invalidArgumentsRoute<T>(settings);
        }
        return MaterialPageRoute<T>(
          settings: settings,
          builder: (_) => ImportPreviewScreen(rows: rawArgs.rows),
        );

      case AppRoutes.design:
        if (!kDebugMode) {
          throw FlutterError('Ruta solo disponible en modo debug: ${settings.name}');
        }
        return MaterialPageRoute<T>(
          settings: settings,
          builder: (_) => const DesignScreen(),
        );

      case AppRoutes.privateCollection:
        if (!kDebugMode) {
          throw FlutterError('Ruta solo disponible en modo debug: ${settings.name}');
        }
        return MaterialPageRoute<T>(
          settings: settings,
          builder: (_) => const CollectionShelfScreen(),
        );

      default:
        throw FlutterError('Ruta no registrada: ${settings.name}');
    }
  }
}

// ── Extensión de navegación ────────────────────────────────────────────────────
//
// En web, cada `push` de aquí que caiga dentro del Navigator anidado de una
// pestaña (juego, perfil, reseña, logros) se refleja solo en la URL del
// navegador — no hace falta tocar nada aquí para eso. Lo hace
// TabUrlSyncObserver (routes/tab_url_sync.dart) a partir del `name` y los
// `arguments` de la ruta; para añadir una pantalla nueva a esa lista, se
// añade un caso en deepRouteFromRouteSettings.

// ── Debounce de navegación ───────────────────────────────────────────────────
//
// Previene que taps rápidos/repetidos encolen múltiples pantallas idénticas en
// el mismo Navigator, sin bloquear navegaciones distintas ni entre pestañas.
//
// pushReplacementRoute queda exento: se usa en flujos de control (importación
// de Steam, etc.) donde no hay riesgo de taps múltiples accidentales.
final Map<int, Map<String, DateTime>> _lastPushByNavigator = {};
const Duration _pushDebounceWindow = Duration(milliseconds: 600);

@visibleForTesting
bool kDisablePushDebounceForTests = false;

@visibleForTesting
void resetPushDebounceForTesting() {
  _lastPushByNavigator.clear();
}

String _buildPushSignature(String name, Object? args) {
  return switch (args) {
    GameDetailsArgs a => '$name:${a.gameData.igdbId}:${a.autoOpenReview}',
    ReviewDetailsArgs a => '$name:${a.reviewData['id']}:${a.postId}',
    GroupedPostDetailsArgs a => '$name:${a.postId}',
    BundleDetailsArgs a => '$name:${a.bundleData['id']}',
    ProfileArgs a => '$name:${a.userId}',
    SearchArgs a => '$name:${a.initialQuery}:${a.isSelectionMode}',
    AchievementsArgs a => '$name:${a.userId}',
    AchievementGamesArgs a => '$name:${a.userId}:${a.achievementId}',
    GroupGamesArgs a =>
      '$name:${a.collectionId}:${a.isFranchise}:${a.isCompany}',
    HallOfFameSelectorArgs a => '$name:${a.pinOrder}',
    SteamImportProgressArgs a => '$name:${a.minPlaytimeMinutes}',
    _ => name,
  };
}

bool _shouldThrottlePush(
  BuildContext context,
  String name,
  Object? arguments,
) {
  if (kDisablePushDebounceForTests) return false;
  final nav = Navigator.maybeOf(context);
  final navId = nav != null ? identityHashCode(nav) : 0;
  final sig = _buildPushSignature(name, arguments);
  final now = DateTime.now();

  final navEntries = _lastPushByNavigator.putIfAbsent(navId, () => {});
  navEntries.removeWhere((_, ts) => now.difference(ts) >= _pushDebounceWindow);

  final last = navEntries[sig];
  if (last != null && now.difference(last) < _pushDebounceWindow) {
    return true; // demasiado pronto — descartar
  }
  navEntries[sig] = now;
  return false;
}

extension CorpusNavigation on BuildContext {
  Future<T?> pushRoute<T>(String name, {Object? arguments}) {
    if (_shouldThrottlePush(this, name, arguments)) return Future.value(null);
    return Navigator.push<T>(
      this,
      CorpusRouter.route<T>(RouteSettings(name: name, arguments: arguments)),
    );
  }

  Future<T?> pushReplacementRoute<T, TO>(String name, {Object? arguments}) {
    return Navigator.pushReplacement<T, TO>(
      this,
      CorpusRouter.route<T>(RouteSettings(name: name, arguments: arguments)),
    );
  }

  Future<T?> pushGameDetails<T>(
    Game gameData, {
    bool autoOpenReview = false,
    ScrollController? scrollController,
  }) {
    return pushRoute<T>(
      AppRoutes.gameDetails,
      arguments: GameDetailsArgs(
        gameData: gameData,
        autoOpenReview: autoOpenReview,
        scrollController: scrollController,
      ),
    );
  }

  /// Abre la ficha de juego como ruta completa en escritorio o hoja modal en móvil.
  Future<T?> openGameDetailsAdaptive<T>(
    Game gameData, {
    bool autoOpenReview = false,
  }) {
    final isDesktop = MediaQuery.sizeOf(this).width > kDesktopBreakpoint;
    if (isDesktop) {
      return pushGameDetails<T>(
        gameData,
        autoOpenReview: autoOpenReview,
      );
    }
    return showModalBottomSheet<T>(
      context: this,
      isScrollControlled: true,
      useSafeArea: false,
      enableDrag: true,
      builder: (_) => DraggableScrollableSheet(
        initialChildSize: 1.0,
        minChildSize: 0.5,
        maxChildSize: 1.0,
        expand: false,
        snap: true,
        builder: (sheetContext, scrollController) => GameDetailsScreen(
          gameData: gameData,
          scrollController: scrollController,
          autoOpenReview: autoOpenReview,
        ),
      ),
    );
  }

  Future<T?> pushReviewDetails<T>(
    Game gameData,
    Map<String, dynamic>? userData,
    Map<String, dynamic> reviewData, {
    String? postId,
    bool focusComment = false,
  }) {
    return pushRoute<T>(
      AppRoutes.reviewDetails,
      arguments: ReviewDetailsArgs(
        gameData: gameData,
        userData: userData,
        reviewData: reviewData,
        postId: postId,
        focusComment: focusComment,
      ),
    );
  }

  Future<T?> pushGroupedPostDetails<T>({
    required String postId,
    Map<String, dynamic>? actorData,
    String? status,
    String? createdAt,
    List<Map<String, dynamic>>? initialGames,
    PostStats? initialStats,
    bool focusComment = false,
  }) {
    return pushRoute<T>(
      AppRoutes.groupedPostDetails,
      arguments: GroupedPostDetailsArgs(
        postId: postId,
        actorData: actorData,
        status: status,
        createdAt: createdAt,
        initialGames: initialGames,
        initialStats: initialStats,
        focusComment: focusComment,
      ),
    );
  }

  Future<T?> pushBundleDetails<T>(Map<String, dynamic> bundleData) {
    return pushRoute<T>(
      AppRoutes.bundleDetails,
      arguments: BundleDetailsArgs(bundleData: bundleData),
    );
  }

  Future<T?> pushProfile<T>({String? userId}) {
    return pushRoute<T>(
      AppRoutes.profile,
      arguments: userId != null ? ProfileArgs(userId: userId) : null,
    );
  }

  Future<T?> pushSearch<T>({
    String? initialQuery,
    bool isSelectionMode = false,
  }) {
    return pushRoute<T>(
      AppRoutes.search,
      arguments: SearchArgs(
        initialQuery: initialQuery,
        isSelectionMode: isSelectionMode,
      ),
    );
  }

  Future<T?> pushFriends<T>() => pushRoute<T>(AppRoutes.friends);

  Future<T?> pushSettings<T>(
    Map<String, dynamic> userProfile,
    List<Map<String, dynamic>?> hallOfFame,
  ) {
    return pushRoute<T>(
      AppRoutes.settings,
      arguments: SettingsArgs(userProfile: userProfile, hallOfFame: hallOfFame),
    );
  }

  Future<T?> pushEditProfile<T>(
    Map<String, dynamic> userProfile,
    List<Map<String, dynamic>?> hallOfFame,
  ) {
    return pushRoute<T>(
      AppRoutes.editProfile,
      arguments: EditProfileArgs(
        userProfile: userProfile,
        hallOfFame: hallOfFame,
      ),
    );
  }

  Future<T?> pushAppearance<T>() => pushRoute<T>(AppRoutes.appearance);

  Future<T?> pushNotifications<T>() => pushRoute<T>(AppRoutes.notifications);
  Future<T?> pushNotificationsFeed<T>() =>
      pushRoute<T>(AppRoutes.notificationsFeed);

  Future<T?> pushIntegrations<T>() => pushRoute<T>(AppRoutes.integrations);

  Future<T?> pushInfo<T>() => pushRoute<T>(AppRoutes.info);

  Future<T?> pushHomeAppearance<T>() => pushRoute<T>(AppRoutes.homeAppearance);

  Future<T?> pushInfoTabAppearance<T>() =>
      pushRoute<T>(AppRoutes.infoTabAppearance);

  Future<T?> pushAchievements<T>(String userId, int initialXp) {
    return pushRoute<T>(
      AppRoutes.achievements,
      arguments: AchievementsArgs(userId: userId, initialXp: initialXp),
    );
  }

  Future<T?> pushAchievementGames<T>(AchievementGamesArgs args) {
    return pushRoute<T>(AppRoutes.achievementGames, arguments: args);
  }

  Future<T?> pushGroupGames<T>(
    String title,
    int collectionId, {
    bool isFranchise = false,
    bool isCompany = false,
  }) {
    return pushRoute<T>(
      AppRoutes.groupGames,
      arguments: GroupGamesArgs(
        title: title,
        collectionId: collectionId,
        isFranchise: isFranchise,
        isCompany: isCompany,
      ),
    );
  }

  Future<T?> pushHallOfFameSelector<T>(int pinOrder) {
    return pushRoute<T>(
      AppRoutes.hallOfFameSelector,
      arguments: HallOfFameSelectorArgs(pinOrder: pinOrder),
    );
  }

  Future<T?> pushLogin<T>() => pushRoute<T>(AppRoutes.login);

  Future<T?> pushRegister<T>() => pushRoute<T>(AppRoutes.register);

  Future<T?> pushForgotPassword<T>() => pushRoute<T>(AppRoutes.forgotPassword);

  Future<T?> pushSteamImportProgress<T>(int minPlaytimeMinutes) {
    return pushRoute<T>(
      AppRoutes.steamImportProgress,
      arguments: SteamImportProgressArgs(
        minPlaytimeMinutes: minPlaytimeMinutes,
      ),
    );
  }

  Future<T?> pushReplacementSteamImportProgress<T, TO>(int minPlaytimeMinutes) {
    return pushReplacementRoute<T, TO>(
      AppRoutes.steamImportProgress,
      arguments: SteamImportProgressArgs(
        minPlaytimeMinutes: minPlaytimeMinutes,
      ),
    );
  }

  Future<T?> pushImportPreview<T>(List<CsvGameRow> rows) {
    return pushRoute<T>(
      AppRoutes.importPreview,
      arguments: ImportPreviewArgs(rows: rows),
    );
  }

  Future<T?> pushDesign<T>() {
    if (!kDebugMode) return Future.value(null);
    return pushRoute<T>(AppRoutes.design);
  }

  Future<T?> pushPrivateCollection<T>() {
    if (!kDebugMode) return Future.value(null);
    return pushRoute<T>(AppRoutes.privateCollection);
  }
}
