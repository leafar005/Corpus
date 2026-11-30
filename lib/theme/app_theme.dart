import 'package:flutter/material.dart';
import 'package:flutter/cupertino.dart';
import 'package:flutter/foundation.dart';
import 'package:shared_preferences/shared_preferences.dart';
import '../utils/style_pack_url_override.dart';
import '../services/user_settings_service.dart';
import 'style_pack.dart';
import 'style_pack_registry.dart';
import 'corpus_theme_extension.dart';
import 'corpus_typography.dart';
import '../state/session_state.dart';
import '../widgets/system_chrome_wrapper.dart';

/// Notificador global para cambiar el tema en tiempo real.
///
/// Gestiona el [ThemeMode], el color de acento (seed) y el [StylePack] activo.
class ThemeNotifier extends ChangeNotifier {
  ThemeMode _currentMode = ThemeMode.system;
  Color _seedColor = Colors.deepPurpleAccent;
  String _stylePackId = UserSettingsService.defaultStylePackId;

  ThemeMode get currentMode => _currentMode;
  Color get seedColor => _seedColor;
  String get stylePackId => _stylePackId;
  StylePack get currentPack => StylePackRegistry.getById(_stylePackId);

  bool _initialized = false;

  /// Load saved theme prefs, then apply an optional `?style=` URL override.
  ///
  /// Call once from [main] after style packs are registered. URL overrides are
  /// not persisted so they are safe for side-by-side style debugging.
  Future<void> initialize() async {
    if (_initialized) return;
    _initialized = true;

    final prefs = await SharedPreferences.getInstance();
    await _applyFromPrefs(prefs);

    if (kDebugMode) {
      final urlPackId = StylePackUrlOverride.packIdFromUri(Uri.base);
      if (urlPackId != null) {
        _applyStylePack(urlPackId, persist: false);
      }
    }

    notifyListeners();
  }

  Future<void> _applyFromPrefs(SharedPreferences prefs) async {
    final modeStr =
        prefs.getString('theme_mode') ?? UserSettingsService.defaultThemeMode;
    _currentMode = ThemeMode.values.firstWhere(
      (e) => e.toString().split('.').last == modeStr,
      orElse: () => ThemeMode.system,
    );

    final colorVal = prefs.getInt('theme_color');
    if (colorVal != null) {
      _seedColor = Color(colorVal);
    }

    _stylePackId =
        prefs.getString('style_pack_id') ??
        UserSettingsService.defaultStylePackId;
    if (!StylePackRegistry.exists(_stylePackId)) {
      _stylePackId = UserSettingsService.defaultStylePackId;
    }

    SessionState.instance.mobileGridColumns.value =
        prefs.getInt('mobile_grid_columns') ??
        UserSettingsService.defaultMobileGridColumns;
    SessionState.instance.floatingMobileNav.value =
        prefs.getBool('floating_mobile_nav') ??
        UserSettingsService.defaultFloatingMobileNav;
  }

  Future<void> reloadFromPrefs() async {
    final prefs = await SharedPreferences.getInstance();
    await _applyFromPrefs(prefs);
    if (kDebugMode) {
      final urlPackId = StylePackUrlOverride.packIdFromUri(Uri.base);
      if (urlPackId != null) {
        _applyStylePack(urlPackId, persist: false);
      }
    }
    notifyListeners();
  }

  Future<void> resetToDefaults() async {
    _currentMode = ThemeMode.system;
    _stylePackId = UserSettingsService.defaultStylePackId;
    _seedColor = currentPack.seedColor;
    notifyListeners();
    final prefs = await SharedPreferences.getInstance();
    await prefs.remove('theme_mode');
    await prefs.remove('theme_color');
    await prefs.remove('style_pack_id');
  }

  Future<void> setTheme(ThemeMode mode) async {
    _currentMode = mode;
    notifyListeners();
    final prefs = await SharedPreferences.getInstance();
    final valStr = mode.toString().split('.').last;
    await prefs.setString('theme_mode', valStr);
    UserSettingsService().push({'theme_mode': valStr});
  }

  Future<void> setColor(Color color) async {
    _seedColor = color;
    notifyListeners();
    final prefs = await SharedPreferences.getInstance();
    final argb = color.toARGB32();
    await prefs.setInt('theme_color', argb);
    UserSettingsService().push({'theme_color': argb});
  }

  Future<void> setStylePack(String id) async {
    if (!StylePackRegistry.exists(id)) return;
    _applyStylePack(id, persist: true);
    final pack = currentPack;
    await CorpusTypography.preloadFonts([pack.fontFamily, pack.heroFontFamily]);
    notifyListeners();
  }

  void _applyStylePack(String id, {required bool persist}) {
    _stylePackId = id;
    final pack = currentPack;
    _seedColor = pack.seedColor;
    if (persist) {
      SharedPreferences.getInstance().then((prefs) async {
        final argb = pack.seedColor.toARGB32();
        await prefs.setString('style_pack_id', id);
        await prefs.setInt('theme_color', argb);
        UserSettingsService().push({'style_pack_id': id, 'theme_color': argb});
      });
    }
  }
}

/// Definición de los distintos temas de la aplicación (Modo Oscuro, Claro, etc.)
class AppTheme {
  /// Vista previa temporal del cuerpo de texto. Pon `null` para usar el pack.
  static const String? fontPreviewOverride = null;

  static String? _bodyFontFamily(StylePack pack) =>
      fontPreviewOverride ?? pack.fontFamily;

  static String? _heroFontFamily(StylePack pack) => pack.heroFontFamily;

  static TextTheme? _textThemeFor(String? fontFamily, Brightness brightness) =>
      CorpusTypography.textThemeFor(fontFamily, brightness);

  // TEMA OSCURO
  static ThemeData getDarkTheme(Color seedColor, [StylePack? pack]) {
    pack ??= StylePack.defaultPack();

    final bgColor = pack.scaffoldDark ?? Colors.black;
    final surfaceColor = pack.surfaceDark ?? Colors.grey.shade900;

    final colorScheme =
        ColorScheme.fromSeed(
          seedColor: seedColor,
          brightness: Brightness.dark,
        ).copyWith(
          primary: seedColor,
          secondary: pack.accentColor,
          surface: surfaceColor,
          error: Colors.redAccent,
          onSurfaceVariant: Colors.grey,
        );

    final ext = CorpusThemeExtension.fromPack(
      pack,
    ).copyWith(heroFontFamily: _heroFontFamily(pack));
    final fontFamily = _bodyFontFamily(pack);
    final textTheme = _textThemeFor(fontFamily, Brightness.dark);

    return ThemeData(
      brightness: Brightness.dark,
      fontFamily: fontFamily,
      scaffoldBackgroundColor: bgColor,
      primaryColor: colorScheme.primary,
      colorScheme: colorScheme,
      textTheme: textTheme,
      primaryTextTheme: textTheme,
      extensions: [ext],
      chipTheme: ChipThemeData(
        backgroundColor: surfaceColor,
        selectedColor: colorScheme.primary,
        checkmarkColor: colorScheme.onPrimary,
        pressElevation: 0,
        secondarySelectedColor: colorScheme.primary,
        surfaceTintColor: colorScheme.primary,
      ),
      appBarTheme: AppBarTheme(
        backgroundColor: bgColor,
        elevation: 0,
        centerTitle: pack.useDynamicFrames,
        systemOverlayStyle: corpusSystemUiOverlayStyle(Brightness.dark),
        iconTheme: const IconThemeData(color: Colors.white),
        titleTextStyle: TextStyle(
          color: Colors.white,
          fontSize: 20,
          fontWeight: FontWeight.w600,
          fontFamily: fontFamily,
        ),
      ),
      cardTheme: CardThemeData(
        color: surfaceColor,
        elevation: 4,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(ext.borderRadiusMedium),
        ),
        clipBehavior: Clip.antiAlias,
      ),
      elevatedButtonTheme: ElevatedButtonThemeData(
        style: ElevatedButton.styleFrom(
          backgroundColor: colorScheme.primary,
          foregroundColor: colorScheme.onPrimary,
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(ext.borderRadiusMedium),
          ),
          padding: const EdgeInsets.symmetric(vertical: 16),
          textStyle: TextStyle(
            fontWeight: FontWeight.w600,
            fontFamily: fontFamily,
          ),
        ),
      ),
      filledButtonTheme: FilledButtonThemeData(
        style: FilledButton.styleFrom(
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(ext.borderRadiusMedium),
          ),
        ),
      ),
      outlinedButtonTheme: OutlinedButtonThemeData(
        style: OutlinedButton.styleFrom(
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(ext.borderRadiusMedium),
          ),
        ),
      ),
      segmentedButtonTheme: SegmentedButtonThemeData(
        style: SegmentedButton.styleFrom(
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(ext.borderRadiusMedium),
          ),
        ),
      ),
      inputDecorationTheme: InputDecorationTheme(
        filled: true,
        fillColor: surfaceColor,
        border: OutlineInputBorder(
          borderRadius: BorderRadius.circular(ext.borderRadiusMedium),
          borderSide: BorderSide.none,
        ),
        hintStyle: const TextStyle(color: Colors.grey),
        prefixIconColor: Colors.grey,
      ),
      pageTransitionsTheme: const PageTransitionsTheme(
        builders: kIsWeb
            ? {
                TargetPlatform.iOS: FadeUpwardsPageTransitionsBuilder(),
                TargetPlatform.macOS: FadeUpwardsPageTransitionsBuilder(),
                TargetPlatform.android: FadeUpwardsPageTransitionsBuilder(),
                TargetPlatform.windows: FadeUpwardsPageTransitionsBuilder(),
                TargetPlatform.linux: FadeUpwardsPageTransitionsBuilder(),
              }
            : {
                TargetPlatform.iOS: CupertinoPageTransitionsBuilder(),
                TargetPlatform.macOS: CupertinoPageTransitionsBuilder(),
                TargetPlatform.android: CupertinoPageTransitionsBuilder(),
                TargetPlatform.windows: CupertinoPageTransitionsBuilder(),
                TargetPlatform.linux: CupertinoPageTransitionsBuilder(),
              },
      ),
      dividerTheme: const DividerThemeData(color: Colors.white24, thickness: 1),
      bottomNavigationBarTheme: BottomNavigationBarThemeData(
        backgroundColor: bgColor,
        selectedItemColor: colorScheme.primary,
        unselectedItemColor: Colors.grey,
        type: BottomNavigationBarType.fixed,
      ),
    );
  }

  // TEMA CLARO
  static ThemeData getLightTheme(Color seedColor, [StylePack? pack]) {
    pack ??= StylePack.defaultPack();

    final bgColor = pack.scaffoldLight ?? const Color(0xFFF5F5F5);
    final surfaceColor = pack.surfaceLight ?? Colors.white;

    final colorScheme =
        ColorScheme.fromSeed(
          seedColor: seedColor,
          brightness: Brightness.light,
        ).copyWith(
          primary: seedColor,
          secondary: pack.accentColor,
          surface: surfaceColor,
          error: Colors.redAccent,
          onSurfaceVariant: Colors.grey.shade700,
        );

    final ext = CorpusThemeExtension.fromPack(
      pack,
    ).copyWith(heroFontFamily: _heroFontFamily(pack));
    final fontFamily = _bodyFontFamily(pack);
    final textTheme = _textThemeFor(fontFamily, Brightness.light);

    return ThemeData(
      brightness: Brightness.light,
      fontFamily: fontFamily,
      scaffoldBackgroundColor: bgColor,
      primaryColor: colorScheme.primary,
      colorScheme: colorScheme,
      textTheme: textTheme,
      primaryTextTheme: textTheme,
      extensions: [ext],
      chipTheme: ChipThemeData(
        backgroundColor: surfaceColor,
        selectedColor: colorScheme.primary,
        checkmarkColor: colorScheme.onPrimary,
        pressElevation: 0,
        secondarySelectedColor: colorScheme.primary,
        surfaceTintColor: colorScheme.primary,
      ),
      appBarTheme: AppBarTheme(
        backgroundColor: bgColor,
        elevation: 0,
        centerTitle: pack.useDynamicFrames,
        systemOverlayStyle: corpusSystemUiOverlayStyle(Brightness.light),
        iconTheme: IconThemeData(color: colorScheme.onSurface),
        titleTextStyle: TextStyle(
          color: colorScheme.onSurface,
          fontSize: 20,
          fontWeight: FontWeight.w600,
          fontFamily: fontFamily,
        ),
      ),
      cardTheme: CardThemeData(
        color: surfaceColor,
        elevation: 2,
        shadowColor: Colors.black12,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(ext.borderRadiusMedium),
        ),
        clipBehavior: Clip.antiAlias,
      ),
      elevatedButtonTheme: ElevatedButtonThemeData(
        style: ElevatedButton.styleFrom(
          backgroundColor: colorScheme.primary,
          foregroundColor: colorScheme.onPrimary,
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(ext.borderRadiusMedium),
          ),
          padding: const EdgeInsets.symmetric(vertical: 16),
          textStyle: TextStyle(
            fontWeight: FontWeight.w600,
            fontFamily: fontFamily,
          ),
        ),
      ),
      filledButtonTheme: FilledButtonThemeData(
        style: FilledButton.styleFrom(
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(ext.borderRadiusMedium),
          ),
        ),
      ),
      outlinedButtonTheme: OutlinedButtonThemeData(
        style: OutlinedButton.styleFrom(
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(ext.borderRadiusMedium),
          ),
        ),
      ),
      segmentedButtonTheme: SegmentedButtonThemeData(
        style: SegmentedButton.styleFrom(
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(ext.borderRadiusMedium),
          ),
        ),
      ),
      inputDecorationTheme: InputDecorationTheme(
        filled: true,
        fillColor: surfaceColor,
        border: OutlineInputBorder(
          borderRadius: BorderRadius.circular(ext.borderRadiusMedium),
          borderSide: BorderSide(color: Colors.grey.shade300, width: 1),
        ),
        enabledBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(ext.borderRadiusMedium),
          borderSide: BorderSide(color: Colors.grey.shade300, width: 1),
        ),
        focusedBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(ext.borderRadiusMedium),
          borderSide: BorderSide(color: colorScheme.primary, width: 2),
        ),
        hintStyle: TextStyle(color: Colors.grey.shade500),
        prefixIconColor: Colors.grey.shade600,
      ),
      pageTransitionsTheme: const PageTransitionsTheme(
        builders: kIsWeb
            ? {
                TargetPlatform.iOS: FadeUpwardsPageTransitionsBuilder(),
                TargetPlatform.macOS: FadeUpwardsPageTransitionsBuilder(),
                TargetPlatform.android: FadeUpwardsPageTransitionsBuilder(),
                TargetPlatform.windows: FadeUpwardsPageTransitionsBuilder(),
                TargetPlatform.linux: FadeUpwardsPageTransitionsBuilder(),
              }
            : {
                TargetPlatform.iOS: CupertinoPageTransitionsBuilder(),
                TargetPlatform.macOS: CupertinoPageTransitionsBuilder(),
                TargetPlatform.android: CupertinoPageTransitionsBuilder(),
                TargetPlatform.windows: CupertinoPageTransitionsBuilder(),
                TargetPlatform.linux: CupertinoPageTransitionsBuilder(),
              },
      ),
      dividerTheme: DividerThemeData(color: Colors.grey.shade300, thickness: 1),
      bottomNavigationBarTheme: BottomNavigationBarThemeData(
        backgroundColor: surfaceColor,
        selectedItemColor: colorScheme.primary,
        unselectedItemColor: Colors.grey.shade600,
        type: BottomNavigationBarType.fixed,
        elevation: 8,
      ),
    );
  }
}
