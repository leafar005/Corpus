import 'package:corpus/services/user_settings_service.dart';
import 'package:corpus/widgets/corpus_icon_kind.dart';

/// Configuración compartida para las secciones reordenables de Inicio (`HomeScreen`)
/// y su pantalla de personalización (`HomeAppearanceScreen`).
class HomeSectionsConfig {
  HomeSectionsConfig._();

  static const String orderKey = 'home_sections_order';
  static const String hiddenKey = 'home_sections_hidden';
  static const List<String> defaultOrder =
      UserSettingsService.defaultHomeSectionsOrder;

  static const Map<String, String> itemLabels = {
    'hero': 'Destacados / Jugando Actualmente',
    'bundles_ending_soon': 'Oportunidades Finales (Bundles)',
    'stash_activity': 'Actividad global de Stash',
    'wishlist_anticipated': 'Próximos en tu Wishlist',
    'anticipated_games': 'Más Anticipados',
  };

  static const Map<String, CorpusIconKind> itemIcons = {
    'hero': CorpusIconKind.viewCarouselOutlined,
    'bundles_ending_soon': CorpusIconKind.localOfferOutlined,
    'stash_activity': CorpusIconKind.publicOutlined,
    'wishlist_anticipated': CorpusIconKind.favoriteBorder,
    'anticipated_games': CorpusIconKind.eventAvailableOutlined,
  };
}

/// Configuración compartida para las secciones reordenables de la pestaña
/// Información de `GameDetailsScreen` y `InfoTabAppearanceScreen`.
class InfoTabSectionsConfig {
  InfoTabSectionsConfig._();

  static const String orderKey = 'info_tab_order';
  static const String hiddenKey = 'info_tab_hidden';
  static const List<String> defaultOrder =
      UserSettingsService.defaultInfoTabOrder;

  static const Map<String, String> itemLabels = {
    'franchise': 'Franquicia / Colección',
    'genres_themes': 'Géneros y temáticas',
    'platforms': 'Plataformas',
    'metacritic': 'Nota crítica',
    'stash_stats': 'Estadísticas de la comunidad',
    'summary': 'Sinopsis',
    'hltb': 'Tiempo estimado (HLTB)',
    'engine': 'Motor gráfico',
  };

  static const Map<String, CorpusIconKind> itemIcons = {
    'franchise': CorpusIconKind.collectionsBookmarkOutlined,
    'genres_themes': CorpusIconKind.categoryOutlined,
    'platforms': CorpusIconKind.devices,
    'metacritic': CorpusIconKind.rateReviewOutlined,
    'stash_stats': CorpusIconKind.groupsOutlined,
    'summary': CorpusIconKind.descriptionOutlined,
    'hltb': CorpusIconKind.timerOutlined,
    'engine': CorpusIconKind.memory,
  };
}

/// Normaliza un orden guardado añadiendo nuevas claves en su posición natural
/// dentro de [defaultOrder] y descartando claves obsoletas.
List<String> normalizeSectionOrder(
  List<String>? savedOrder,
  List<String> defaultOrder,
) {
  if (savedOrder == null || savedOrder.isEmpty) {
    return List<String>.from(defaultOrder);
  }
  final loadedOrder = List<String>.from(savedOrder);
  for (var i = 0; i < defaultOrder.length; i++) {
    final key = defaultOrder[i];
    if (!loadedOrder.contains(key)) {
      loadedOrder.insert(i.clamp(0, loadedOrder.length), key);
    }
  }
  loadedOrder.removeWhere((key) => !defaultOrder.contains(key));
  return loadedOrder;
}
