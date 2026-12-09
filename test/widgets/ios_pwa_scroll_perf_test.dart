import 'dart:typed_data';

import 'package:corpus/main.dart';
import 'package:corpus/screens/home/home_screen.dart';
import 'package:corpus/screens/home/widgets/hero_backdrop_carousel.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import '../integration/helpers/fake_supabase_backend.dart';
import '../integration/helpers/integration_test_harness.dart';

const List<int> _kTransparentPng = <int>[
  0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A,
  0x00, 0x00, 0x00, 0x0D, 0x49, 0x48, 0x44, 0x52,
  0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01,
  0x08, 0x06, 0x00, 0x00, 0x00, 0x1F, 0x15, 0xC4,
  0x89, 0x00, 0x00, 0x00, 0x0A, 0x49, 0x44, 0x41,
  0x54, 0x78, 0x9C, 0x63, 0x00, 0x01, 0x00, 0x00,
  0x05, 0x00, 0x01, 0x0D, 0x0A, 0x2D, 0xB4, 0x00,
  0x00, 0x00, 0x00, 0x49, 0x45, 0x4E, 0x44, 0xAE,
  0x42, 0x60, 0x82,
];

double _readPanTranslateX(WidgetTester tester) {
  final transforms = tester.widgetList<Transform>(
    find.descendant(
      of: find.byType(HeroBackdropCarousel),
      matching: find.byType(Transform),
    ),
  );
  // El paneo usa Transform.translate (escala 1.0 y traslación X no cero o en rango [-32, 32]),
  // mientras _buildScaledImage usa Transform.scale (escala 1.08, traslación 0).
  for (final t in transforms) {
    final m = t.transform;
    final scaleX = m.storage[0];
    if ((scaleX - 1.0).abs() < 0.001) {
      return m.getTranslation().x;
    }
  }
  throw StateError('No se encontró Transform.translate en HeroBackdropCarousel');
}

void main() {
  group('Optimizaciones iOS PWA scroll & render', () {
    testWidgets(
      'Colapsar la barra flotante mantiene constante MediaQuery.padding.bottom en la pantalla activa',
      (tester) async {
        final harness = CorpusTestHarness();
        final seeded = FakeSupabaseBackend()..seedActiveBundle();

        await harness.run(
          tester,
          customBackend: seeded,
          viewportSize: CorpusTestHarness.mobileSize,
          floatingMobileNav: true,
          loggedIn: true,
          (backend) async {
            final pillFinder = find.descendant(
              of: find.byKey(const ValueKey('floating_solid_nav_pill')),
              matching: find.byType(ClipRRect),
            );
            expect(pillFinder, findsOneWidget);
            expect(tester.getSize(pillFinder).height, closeTo(66.0, 0.1));

            final homeFinder = find.byType(HomeScreen);
            expect(homeFinder, findsOneWidget);
            final initialBottomPadding = MediaQuery.paddingOf(
              tester.element(homeFinder),
            ).bottom;

            // Scroll hacia abajo para colapsar la barra flotante.
            await tester.drag(
              find.byType(CustomScrollView).first,
              const Offset(0, -300),
            );
            for (var i = 0; i < 10; i++) {
              await tester.pump(const Duration(milliseconds: 40));
            }

            expect(tester.getSize(pillFinder).height, closeTo(48.0, 0.5));
            final collapsedBottomPadding = MediaQuery.paddingOf(
              tester.element(homeFinder),
            ).bottom;
            expect(collapsedBottomPadding, initialBottomPadding);

            // Scroll hacia arriba para volver a expandir la barra flotante.
            await tester.drag(
              find.byType(CustomScrollView).first,
              const Offset(0, 300),
            );
            for (var i = 0; i < 10; i++) {
              await tester.pump(const Duration(milliseconds: 40));
            }

            expect(tester.getSize(pillFinder).height, closeTo(66.0, 0.5));
            final reExpandedBottomPadding = MediaQuery.paddingOf(
              tester.element(homeFinder),
            ).bottom;
            expect(reExpandedBottomPadding, initialBottomPadding);
            expect(tester.takeException(), isNull);
          },
        );
      },
    );

    testWidgets(
      'AlwaysScrollbarBehavior omite Scrollbar en Web móvil (iOS/Android) pero lo mantiene en escritorio y nativo',
      (tester) async {
        Future<void> pumpList({
          required TargetPlatform platform,
          required bool isWeb,
        }) async {
          await tester.pumpWidget(
            MaterialApp(
              key: ValueKey('$platform-$isWeb'),
              theme: ThemeData(platform: platform),
              scrollBehavior: AlwaysScrollbarBehavior(
                debugIsWebOverride: isWeb,
              ),
              home: Scaffold(
                body: ListView.builder(
                  itemCount: 30,
                  itemBuilder: (_, index) => SizedBox(
                    height: 60,
                    child: Text('Item $index'),
                  ),
                ),
              ),
            ),
          );
          await tester.pump();
        }

        await pumpList(platform: TargetPlatform.iOS, isWeb: true);
        expect(find.byType(Scrollbar), findsNothing);

        await pumpList(platform: TargetPlatform.android, isWeb: true);
        expect(find.byType(Scrollbar), findsNothing);

        await pumpList(platform: TargetPlatform.windows, isWeb: true);
        expect(find.byType(Scrollbar), findsOneWidget);

        await pumpList(platform: TargetPlatform.macOS, isWeb: true);
        expect(find.byType(Scrollbar), findsOneWidget);

        await pumpList(platform: TargetPlatform.iOS, isWeb: false);
        expect(find.byType(Scrollbar), findsOneWidget);
      },
    );

    testWidgets(
      'HeroBackdropCarousel pausa y reanuda paneo y auto-play sin saltos al activar pauseAnimationsListenable',
      (tester) async {
        final paused = ValueNotifier<bool>(false);
        addTearDown(paused.dispose);
        final imageBytes = Uint8List.fromList(_kTransparentPng);

        await tester.pumpWidget(
          MaterialApp(
            home: Scaffold(
              body: SizedBox(
                width: 800,
                height: 600,
                child: HeroBackdropCarousel(
                  itemCount: 2,
                  switchDuration: const Duration(seconds: 10),
                  enableAutoPlay: true,
                  enableInitialFade: false,
                  showProgressBars: true,
                  pauseAnimationsListenable: paused,
                  imageProviderBuilder: (_) => MemoryImage(imageBytes),
                  overlayBuilder: (_, activeIndex) => Text('active:$activeIndex'),
                ),
              ),
            ),
          ),
        );

        await tester.pump();
        final initialX = _readPanTranslateX(tester);
        expect(find.text('active:0'), findsOneWidget);

        // Avanza 2s: el paneo progresa de forma continua.
        await tester.pump(const Duration(seconds: 2));
        final after2sX = _readPanTranslateX(tester);
        expect(after2sX, lessThan(initialX));

        // Pausa durante 12s (> switchDuration): ni paneo ni cambio de slide deben avanzar.
        paused.value = true;
        await tester.pump();
        final pausedAtX = _readPanTranslateX(tester);

        for (var i = 0; i < 12; i++) {
          await tester.pump(const Duration(seconds: 1));
        }
        expect(find.text('active:0'), findsOneWidget);
        expect(_readPanTranslateX(tester), closeTo(pausedAtX, 0.001));

        // Reanuda y avanza 2s más: el paneo continúa desde donde quedó sin reiniciar.
        paused.value = false;
        await tester.pump();
        await tester.pump(const Duration(seconds: 2));
        final resumedX = _readPanTranslateX(tester);
        expect(resumedX, lessThan(pausedAtX));
        expect(find.text('active:0'), findsOneWidget);
      },
    );
  });
}
