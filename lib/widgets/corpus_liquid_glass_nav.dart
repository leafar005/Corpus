import 'package:liquid_glass_easy/liquid_glass_easy.dart';

import 'corpus_nav_icon.dart';

/// Construye un [LiquidGlassGlyphBuilder] para una pestaña principal.
LiquidGlassGlyphBuilder corpusNavGlyphBuilder(
  int tabIndex, {
  bool exploreAsSearch = false,
}) {
  return (context, glyph) => CorpusNavIcon(
    tabIndex: tabIndex,
    exploreAsSearch: exploreAsSearch,
    color: glyph.color,
    size: glyph.size,
  );
}

/// Elemento de barra de navegación LiquidGlass conectado al icono de pestaña.
LiquidGlassTabBarItem corpusNavTabItem(
  int tabIndex,
  String label, {
  bool exploreAsSearch = false,
}) {
  return LiquidGlassTabBarItem.custom(
    label: label,
    iconBuilder: corpusNavGlyphBuilder(
      tabIndex,
      exploreAsSearch: exploreAsSearch,
    ),
  );
}
