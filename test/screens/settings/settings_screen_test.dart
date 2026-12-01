import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:corpus/routes/app_routes.dart';
import 'package:corpus/routes/corpus_router.dart';
import 'package:corpus/screens/profile/edit_profile_screen.dart';
import 'package:corpus/screens/settings/integrations_screen.dart';
import 'package:corpus/screens/settings_screen.dart';
import 'package:corpus/theme/corpus_theme_extension.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:supabase_flutter/supabase_flutter.dart';

class _EditProfilePushObserver extends NavigatorObserver {
  final List<EditProfileArgs> capturedArgs = [];

  @override
  void didPush(Route<dynamic> route, Route<dynamic>? previousRoute) {
    super.didPush(route, previousRoute);
    if (route.settings.name == AppRoutes.editProfile &&
        route.settings.arguments is EditProfileArgs) {
      capturedArgs.add(route.settings.arguments! as EditProfileArgs);
    }
  }
}

void main() {
  setUpAll(() async {
    SharedPreferences.setMockInitialValues({});
    await Supabase.initialize(
      url: 'https://mock.supabase.co',
      publishableKey: 'mock-key',
    );
  });

  setUp(() {
    SharedPreferences.setMockInitialValues({});
    resetPushDebounceForTesting();
  });

  Widget wrap(Widget child) {
    return MaterialApp(
      theme: ThemeData(extensions: const [CorpusThemeExtension()]),
      home: child,
    );
  }

  group('SettingsScreen (UI2-04)', () {
    testWidgets(
      'caches SharedPreferences future across rebuilds and persists toggles',
      (tester) async {
        await tester.pumpWidget(
          wrap(
            const SettingsScreen(
              userProfile: {'username': 'tester'},
              hallOfFame: [],
            ),
          ),
        );
        await tester.pumpAndSettle();

        expect(find.text('Traducir enlaces de tiendas'), findsOneWidget);
        expect(find.text('DuracionDe (experimental)'), findsOneWidget);

        // Toggle localize_links off
        await tester.tap(find.text('Traducir enlaces de tiendas'));
        await tester.pump();

        final prefs = await SharedPreferences.getInstance();
        expect(prefs.getBool('localize_links'), isFalse);

        // Rebuild parent widget; should NOT flash back to loading indicator
        await tester.pumpWidget(
          wrap(
            const SettingsScreen(
              userProfile: {'username': 'tester2'},
              hallOfFame: [],
            ),
          ),
        );
        await tester.pump();
        expect(find.text('Cargando preferencias...'), findsNothing);
        expect(find.text('Traducir enlaces de tiendas'), findsOneWidget);
      },
    );

    testWidgets(
      'Vaciar cuenta validates userId == null before opening loading dialog',
      (tester) async {
        await tester.pumpWidget(
          wrap(
            const SettingsScreen(
              userProfile: {'username': 'tester'},
              hallOfFame: [],
            ),
          ),
        );
        await tester.pumpAndSettle();

        final clearAccountFinder = find.text('DEBUG: Vaciar cuenta');
        await tester.scrollUntilVisible(clearAccountFinder, 200);
        await tester.ensureVisible(clearAccountFinder);
        await tester.pumpAndSettle();
        await tester.tap(clearAccountFinder);
        await tester.pumpAndSettle();

        expect(find.text('¿Vaciar cuenta por completo?'), findsOneWidget);
        await tester.tap(find.text('VACIAR CUENTA'));
        await tester.pumpAndSettle();

        // Loading dialog must NOT remain stuck open, and snackbar is shown.
        expect(find.byType(CircularProgressIndicator), findsNothing);
        expect(find.text('No hay sesión activa.'), findsOneWidget);
      },
    );

    testWidgets(
      'updates userProfile and hallOfFame when EditProfileScreen returns EditProfileResult (ARQ-23)',
      (tester) async {
        final observer = _EditProfilePushObserver();
        final initialHof = List<Map<String, dynamic>?>.filled(5, null);
        final updatedHof = <Map<String, dynamic>?>[
          {'id': 99, 'title': 'Hades'},
          null,
          null,
          null,
          null,
        ];

        await tester.pumpWidget(
          MaterialApp(
            navigatorObservers: [observer],
            theme: ThemeData(extensions: const [CorpusThemeExtension()]),
            home: SettingsScreen(
              userProfile: const {'username': 'tester'},
              hallOfFame: initialHof,
            ),
          ),
        );
        await tester.pumpAndSettle();

        // First tap passes initial constructor snapshot
        await tester.tap(find.text('Cuenta'));
        await tester.pumpAndSettle();
        expect(find.byType(EditProfileScreen), findsOneWidget);
        expect(observer.capturedArgs, hasLength(1));
        expect(observer.capturedArgs.first.userProfile['username'], 'tester');

        // Pop EditProfileScreen with EditProfileResult
        Navigator.of(
          tester.element(find.byType(EditProfileScreen)),
        ).pop(
          EditProfileResult(
            userProfile: const {'username': 'updated_user'},
            hallOfFame: updatedHof,
          ),
        );
        await tester.pumpAndSettle();

        // Second tap must pass updated profile and hallOfFame (after push debounce)
        resetPushDebounceForTesting();
        await tester.pump(const Duration(milliseconds: 600));
        await tester.tap(find.text('Cuenta'));
        await tester.pumpAndSettle();
        expect(observer.capturedArgs, hasLength(2));
        expect(
          observer.capturedArgs.last.userProfile['username'],
          'updated_user',
        );
        expect(observer.capturedArgs.last.hallOfFame.first?['title'], 'Hades');
      },
    );
  });

  group('IntegrationsScreen (UI2-03)', () {
    testWidgets('disposes cleanly without controller leak errors', (
      tester,
    ) async {
      await tester.pumpWidget(wrap(const IntegrationsScreen()));
      await tester.pump();

      await tester.pumpWidget(wrap(const SizedBox.shrink()));
      await tester.pump();
    });
  });

  group('EditProfileScreen platform drag detection (UI2-02)', () {
    test('uses delayed drag on iPhone/Android Web and immediate drag on desktop', () {
      expect(
        EditProfileScreen.isDesktopDragEnvironment(
          isWeb: true,
          platform: TargetPlatform.iOS,
          screenWidth: 390,
        ),
        isFalse,
      );
      expect(
        EditProfileScreen.isDesktopDragEnvironment(
          isWeb: true,
          platform: TargetPlatform.iOS,
          screenWidth: 844,
        ),
        isFalse,
      );
      expect(
        EditProfileScreen.isDesktopDragEnvironment(
          isWeb: true,
          platform: TargetPlatform.android,
          screenWidth: 412,
        ),
        isFalse,
      );
      expect(
        EditProfileScreen.isDesktopDragEnvironment(
          isWeb: true,
          platform: TargetPlatform.windows,
          screenWidth: 600,
        ),
        isFalse,
      );
      expect(
        EditProfileScreen.isDesktopDragEnvironment(
          isWeb: true,
          platform: TargetPlatform.windows,
          screenWidth: 1200,
        ),
        isTrue,
      );
      expect(
        EditProfileScreen.isDesktopDragEnvironment(
          isWeb: false,
          platform: TargetPlatform.macOS,
          screenWidth: 500,
        ),
        isTrue,
      );
      expect(
        EditProfileScreen.isDesktopDragEnvironment(
          isWeb: false,
          platform: TargetPlatform.iOS,
          screenWidth: 390,
        ),
        isFalse,
      );
    });

    testWidgets(
      'renders ReorderableDelayedDragStartListener on mobile viewport',
      (tester) async {
        debugDefaultTargetPlatformOverride = TargetPlatform.iOS;
        try {
          tester.view.physicalSize = const Size(390, 844);
          tester.view.devicePixelRatio = 1.0;
          addTearDown(tester.view.resetPhysicalSize);
          addTearDown(tester.view.resetDevicePixelRatio);

          await tester.pumpWidget(
            wrap(
              const EditProfileScreen(
                userProfile: {
                  'username': 'player1',
                  'display_name': 'Player One',
                  'bio': '',
                  'platforms': ['pc'],
                },
                hallOfFame: [null, null, null, null, null],
              ),
            ),
          );
          await tester.pump();

          expect(
            find.byType(ReorderableDelayedDragStartListener),
            findsAtLeastNWidgets(1),
          );
          expect(find.byType(ReorderableDragStartListener), findsNothing);
        } finally {
          debugDefaultTargetPlatformOverride = null;
        }
      },
    );
  });
}
