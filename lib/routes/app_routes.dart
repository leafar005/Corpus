/// Rutas nombradas de la aplicación.
abstract final class AppRoutes {
  // Pestañas principales (navegadores anidados en MainScreen)
  static const tabHome = '/tab/home';
  static const tabSearch = '/tab/search';
  static const tabActivity = '/tab/activity';
  static const tabMyGames = '/tab/my-games';
  static const tabProfile = '/tab/profile';

  // Rutas públicas en la URL del navegador (web)
  static const publicHome = '/inicio';
  static const publicSearch = '/buscar';
  static const publicActivity = '/actividad';
  static const publicMyGames = '/mis-juegos';
  static const publicProfile = '/perfil';

  /// Índice de pestaña → path público para la barra de direcciones.
  static String publicPathForTab(int index) {
    return switch (index) {
      0 => publicHome,
      1 => publicSearch,
      2 => publicActivity,
      3 => publicMyGames,
      4 => publicProfile,
      _ => publicHome,
    };
  }

  /// Path público → índice de pestaña. Devuelve null si no es una pestaña.
  static int? tabIndexFromPublicPath(String pathname) {
    final segments = _pathSegments(pathname);
    final segment = segments.isEmpty ? '' : segments.first;

    return switch (segment) {
      '' || 'inicio' => 0,
      'buscar' => 1,
      'actividad' => 2,
      'mis-juegos' => 3,
      'bundles' => 1, // legacy: bundles viven en Explorar
      'perfil' => 4,
      _ => null,
    };
  }

  static final RegExp _trimSlashesRegex = RegExp(r'^/+|/+$');

  /// Segmentos del path posteriores a la raíz de la pestaña, es decir, la
  /// sub-ruta dentro de esa pestaña (ficha de juego, perfil, reseña...).
  /// Para `/buscar/1942` devuelve `['1942']`; para `/buscar` o `/` devuelve
  /// `[]`. También normaliza URLs legacy `/bundles/{id}` a `['bundle', '{id}']`.
  static List<String> subSegmentsFromPublicPath(String pathname) {
    final segments = _pathSegments(pathname);
    if (segments.length <= 1) return const [];
    if (segments.first == 'bundles') {
      return ['bundle', ...segments.sublist(1)];
    }
    return segments.sublist(1);
  }

  static List<String> _pathSegments(String pathname) {
    return pathname
        .replaceAll(_trimSlashesRegex, '')
        .split('/')
        .where((s) => s.isNotEmpty)
        .toList();
  }

  // Pantallas de la app
  static const gameDetails = '/game-details';
  static const reviewDetails = '/review-details';
  static const groupedPostDetails = '/grouped-post-details';
  static const bundleDetails = '/bundle-details';
  static const profile = '/profile';
  static const search = '/search';
  static const friends = '/friends';
  static const settings = '/settings';
  static const editProfile = '/edit-profile';
  static const appearance = '/appearance';
  static const notifications = '/notifications';
  static const notificationsFeed = '/notifications-feed';
  static const integrations = '/integrations';
  static const info = '/info';
  static const homeAppearance = '/home-appearance';
  static const infoTabAppearance = '/info-tab-appearance';
  static const achievements = '/achievements';
  static const achievementGames = '/achievement-games';
  static const groupGames = '/group-games';
  static const hallOfFameSelector = '/hall-of-fame-selector';
  static const login = '/login';
  static const register = '/register';
  static const forgotPassword = '/forgot-password';
  static const steamImportProgress = '/steam-import-progress';
  static const importPreview = '/import-preview';
  static const design = '/design';
  static const privateCollection = '/private/collection';
}
