import 'package:flutter/material.dart';
import 'package:flutter/cupertino.dart';
import 'package:flutter/foundation.dart';
import 'package:shared_preferences/shared_preferences.dart';
import '../services/user_settings_service.dart';
import 'corpus_theme_extension.dart';
import 'corpus_typography.dart';
import '../state/session_state.dart';
import '../widgets/system_chrome_wrapper.dart';

/// Notificador global para cambiar el tema en tiempo real.
///
/// Gestiona el [ThemeMode] y el color de acento.
class ThemeNotifier extends ChangeNotifier {
  ThemeMode _currentMode = ThemeMode.system;
  Color _seedColor = _defaultSeedColor;

  static const Color _defaultSeedColor = Colors.deepPurpleAccent;

  ThemeMode get currentMode => _currentMode;
  Color get seedColor => _seedColor;

  bool _initialized = false;

  /// Load saved appearance preferences at startup.
  Future<void> initialize() async {
    if (_initialized) return;
    _initialized = true;

    final prefs = await SharedPreferences.getInstance();
    _applyFromPrefs(prefs);
    notifyListeners();
  }

  void _applyFromPrefs(SharedPreferences prefs) {
    final modeStr =
        prefs.getString('theme_mode') ?? UserSettingsService.defaultThemeMode;
    _currentMode = ThemeMode.values.firstWhere(
      (e) => e.toString().split('.').last == modeStr,
      orElse: () => ThemeMode.system,
    );

    final colorVal = prefs.getInt('theme_color');
    _seedColor = colorVal == null ? _defaultSeedColor : Color(colorVal);

    SessionState.instance.mobileGridColumns.value =
        prefs.getInt('mobile_grid_columns') ??
        UserSettingsService.defaultMobileGridColumns;
    SessionState.instance.floatingMobileNav.value =
        prefs.getBool('floating_mobile_nav') ??
        UserSettingsService.defaultFloatingMobileNav;
  }

  Future<void> reloadFromPrefs() async {
    final prefs = await SharedPreferences.getInstance();
    _applyFromPrefs(prefs);
    notifyListeners();
  }

  Future<void> resetToDefaults() async {
    _currentMode = ThemeMode.system;
    _seedColor = _defaultSeedColor;
    notifyListeners();
    final prefs = await SharedPreferences.getInstance();
    await prefs.remove('theme_mode');
    await prefs.remove('theme_color');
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
}

/// Definición de los distintos temas de la aplicación (Modo Oscuro, Claro, etc.)
class AppTheme {
  static const _fontFamily = 'Syne';
  static const _tokens = CorpusThemeExtension();

  // TEMA OSCURO
  static ThemeData getDarkTheme(Color seedColor) {
    const bgColor = Colors.black;
    final surfaceColor = Colors.grey.shade900;

    final colorScheme =
        ColorScheme.fromSeed(
          seedColor: seedColor,
          brightness: Brightness.dark,
        ).copyWith(
          primary: seedColor,
          secondary: Colors.amber,
          surface: surfaceColor,
          error: Colors.redAccent,
          onSurfaceVariant: Colors.grey,
        );

    final textTheme = CorpusTypography.textThemeFor(
      _fontFamily,
      Brightness.dark,
    );

    return ThemeData(
      brightness: Brightness.dark,
      fontFamily: _fontFamily,
      scaffoldBackgroundColor: bgColor,
      primaryColor: colorScheme.primary,
      colorScheme: colorScheme,
      textTheme: textTheme,
      primaryTextTheme: textTheme,
      extensions: const [_tokens],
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
        centerTitle: false,
        systemOverlayStyle: corpusSystemUiOverlayStyle(Brightness.dark),
        iconTheme: const IconThemeData(color: Colors.white),
        titleTextStyle: const TextStyle(
          color: Colors.white,
          fontSize: 20,
          fontWeight: FontWeight.w600,
          fontFamily: _fontFamily,
        ),
      ),
      cardTheme: CardThemeData(
        color: surfaceColor,
        elevation: 4,
        shape: RoundedRectangleBorder(borderRadius: _tokens.radiusMedium),
        clipBehavior: Clip.antiAlias,
      ),
      elevatedButtonTheme: ElevatedButtonThemeData(
        style: ElevatedButton.styleFrom(
          backgroundColor: colorScheme.primary,
          foregroundColor: colorScheme.onPrimary,
          shape: RoundedRectangleBorder(borderRadius: _tokens.radiusMedium),
          padding: const EdgeInsets.symmetric(vertical: 16),
          textStyle: const TextStyle(
            fontWeight: FontWeight.w600,
            fontFamily: _fontFamily,
          ),
        ),
      ),
      filledButtonTheme: FilledButtonThemeData(
        style: FilledButton.styleFrom(
          shape: RoundedRectangleBorder(borderRadius: _tokens.radiusMedium),
        ),
      ),
      outlinedButtonTheme: OutlinedButtonThemeData(
        style: OutlinedButton.styleFrom(
          shape: RoundedRectangleBorder(borderRadius: _tokens.radiusMedium),
        ),
      ),
      segmentedButtonTheme: SegmentedButtonThemeData(
        style: SegmentedButton.styleFrom(
          shape: RoundedRectangleBorder(borderRadius: _tokens.radiusMedium),
        ),
      ),
      inputDecorationTheme: InputDecorationTheme(
        filled: true,
        fillColor: surfaceColor,
        border: OutlineInputBorder(
          borderRadius: _tokens.radiusMedium,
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
  static ThemeData getLightTheme(Color seedColor) {
    const bgColor = Color(0xFFF5F5F5);
    const surfaceColor = Colors.white;

    final colorScheme =
        ColorScheme.fromSeed(
          seedColor: seedColor,
          brightness: Brightness.light,
        ).copyWith(
          primary: seedColor,
          secondary: Colors.amber,
          surface: surfaceColor,
          error: Colors.redAccent,
          onSurfaceVariant: Colors.grey.shade700,
        );

    final textTheme = CorpusTypography.textThemeFor(
      _fontFamily,
      Brightness.light,
    );

    return ThemeData(
      brightness: Brightness.light,
      fontFamily: _fontFamily,
      scaffoldBackgroundColor: bgColor,
      primaryColor: colorScheme.primary,
      colorScheme: colorScheme,
      textTheme: textTheme,
      primaryTextTheme: textTheme,
      extensions: const [_tokens],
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
        centerTitle: false,
        systemOverlayStyle: corpusSystemUiOverlayStyle(Brightness.light),
        iconTheme: IconThemeData(color: colorScheme.onSurface),
        titleTextStyle: TextStyle(
          color: colorScheme.onSurface,
          fontSize: 20,
          fontWeight: FontWeight.w600,
          fontFamily: _fontFamily,
        ),
      ),
      cardTheme: CardThemeData(
        color: surfaceColor,
        elevation: 2,
        shadowColor: Colors.black12,
        shape: RoundedRectangleBorder(borderRadius: _tokens.radiusMedium),
        clipBehavior: Clip.antiAlias,
      ),
      elevatedButtonTheme: ElevatedButtonThemeData(
        style: ElevatedButton.styleFrom(
          backgroundColor: colorScheme.primary,
          foregroundColor: colorScheme.onPrimary,
          shape: RoundedRectangleBorder(borderRadius: _tokens.radiusMedium),
          padding: const EdgeInsets.symmetric(vertical: 16),
          textStyle: const TextStyle(
            fontWeight: FontWeight.w600,
            fontFamily: _fontFamily,
          ),
        ),
      ),
      filledButtonTheme: FilledButtonThemeData(
        style: FilledButton.styleFrom(
          shape: RoundedRectangleBorder(borderRadius: _tokens.radiusMedium),
        ),
      ),
      outlinedButtonTheme: OutlinedButtonThemeData(
        style: OutlinedButton.styleFrom(
          shape: RoundedRectangleBorder(borderRadius: _tokens.radiusMedium),
        ),
      ),
      segmentedButtonTheme: SegmentedButtonThemeData(
        style: SegmentedButton.styleFrom(
          shape: RoundedRectangleBorder(borderRadius: _tokens.radiusMedium),
        ),
      ),
      inputDecorationTheme: InputDecorationTheme(
        filled: true,
        fillColor: surfaceColor,
        border: OutlineInputBorder(
          borderRadius: _tokens.radiusMedium,
          borderSide: BorderSide(color: Colors.grey.shade300, width: 1),
        ),
        enabledBorder: OutlineInputBorder(
          borderRadius: _tokens.radiusMedium,
          borderSide: BorderSide(color: Colors.grey.shade300, width: 1),
        ),
        focusedBorder: OutlineInputBorder(
          borderRadius: _tokens.radiusMedium,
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
