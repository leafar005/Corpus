import 'package:flutter/material.dart';
import 'state/session_state.dart';
import 'theme/app_theme.dart';
import 'utils/igdb_constants.dart';

/// Punto de ruptura canónico para distinguir diseño de escritorio del móvil.
/// Uso: `MediaQuery.sizeOf(context).width > kDesktopBreakpoint`
const double kDesktopBreakpoint = 800.0;

/// Versión visible de la aplicación (sincronizada con `pubspec.yaml`).
const String kAppVersion = '1.3.2';

// Notificador global para el tema claro/oscuro
final ThemeNotifier themeNotifier = ThemeNotifier();

/// Flag para desactivar Isolates en tests de widgets (`FakeAsync`) donde
/// `Isolate.run` no resuelve con `tester.pump`.
bool kDisableIsolatesForTests = false;

// Utilidad global para obtener el espaciado inferior en listas (móvil vs escritorio)
double getBottomSpacer(BuildContext context) {
  final isDesktop = MediaQuery.sizeOf(context).width > kDesktopBreakpoint;
  return isDesktop ? 32.0 : 104.0 + MediaQuery.paddingOf(context).bottom;
}

/// Espaciado inferior extra para modales/bottom sheets cuando el menú móvil es flotante,
/// evitando que la píldora de navegación tape botones inferiores como "Guardar".
double getFloatingNavModalInset(BuildContext context) {
  final isDesktop = MediaQuery.sizeOf(context).width > kDesktopBreakpoint;
  if (isDesktop || !SessionScope.of(context).floatingMobileNav.value) return 0.0;
  return 76.0;
}

const SliverGridDelegate _defaultDesktopGridDelegate =
    SliverGridDelegateWithMaxCrossAxisExtent(
      maxCrossAxisExtent: 140.0,
      childAspectRatio: IgdbConstants.coverAspectRatio,
      crossAxisSpacing: 10.0,
      mainAxisSpacing: 10.0,
    );
const SliverGridDelegate _defaultMobile2GridDelegate =
    SliverGridDelegateWithFixedCrossAxisCount(
      crossAxisCount: 2,
      childAspectRatio: IgdbConstants.coverAspectRatio,
      crossAxisSpacing: 10.0,
      mainAxisSpacing: 10.0,
    );
const SliverGridDelegate _defaultMobile3GridDelegate =
    SliverGridDelegateWithFixedCrossAxisCount(
      crossAxisCount: 3,
      childAspectRatio: IgdbConstants.coverAspectRatio,
      crossAxisSpacing: 10.0,
      mainAxisSpacing: 10.0,
    );
const SliverGridDelegate _defaultMobile4GridDelegate =
    SliverGridDelegateWithFixedCrossAxisCount(
      crossAxisCount: 4,
      childAspectRatio: IgdbConstants.coverAspectRatio,
      crossAxisSpacing: 10.0,
      mainAxisSpacing: 10.0,
    );

/// Genera el SliverGridDelegate adaptado a la configuración actual (Móvil vs Escritorio)
SliverGridDelegate getCorpusGridDelegate(
  BuildContext context,
  int mobileColumns, {
  double spacing = 10.0,
  double desktopMaxExtent = 140.0,
}) {
  final isDesktop = MediaQuery.sizeOf(context).width > kDesktopBreakpoint;
  if (isDesktop) {
    if (spacing == 10.0 && desktopMaxExtent == 140.0) {
      return _defaultDesktopGridDelegate;
    }
    return SliverGridDelegateWithMaxCrossAxisExtent(
      maxCrossAxisExtent: desktopMaxExtent,
      childAspectRatio: IgdbConstants.coverAspectRatio,
      crossAxisSpacing: spacing,
      mainAxisSpacing: spacing,
    );
  }
  if (spacing == 10.0) {
    return switch (mobileColumns) {
      2 => _defaultMobile2GridDelegate,
      3 => _defaultMobile3GridDelegate,
      4 => _defaultMobile4GridDelegate,
      _ => SliverGridDelegateWithFixedCrossAxisCount(
        crossAxisCount: mobileColumns,
        childAspectRatio: IgdbConstants.coverAspectRatio,
        crossAxisSpacing: spacing,
        mainAxisSpacing: spacing,
      ),
    };
  }
  return SliverGridDelegateWithFixedCrossAxisCount(
    crossAxisCount: mobileColumns,
    childAspectRatio: IgdbConstants.coverAspectRatio,
    crossAxisSpacing: spacing,
    mainAxisSpacing: spacing,
  );
}
