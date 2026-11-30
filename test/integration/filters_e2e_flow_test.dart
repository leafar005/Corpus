import 'package:corpus/screens/library/filter_option_screen.dart';
import 'package:corpus/screens/library/filter_screen.dart';
import 'package:corpus/screens/profile/profile_games_grid_tab.dart';
import 'package:corpus/screens/profile/profile_screen.dart';
import 'package:corpus/screens/social/friends_screen.dart';
import 'package:corpus/widgets/corpus_icon_kind.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'helpers/fake_supabase_backend.dart';
import 'helpers/integration_test_harness.dart';

void main() {
  late CorpusTestHarness harness;

  setUp(() {
    harness = CorpusTestHarness();
  });

  Future<void> selectOptionInCategory(
    WidgetTester tester,
    String categoryTitle,
    List<String> optionLabels, {
    bool clearFirst = false,
  }) async {
    await harness.tapWhenReady(tester, find.text(categoryTitle));
    await harness.pumpUntilFound(tester, find.byType(FilterOptionScreen));

    if (clearFirst) {
      final clearButton = find.descendant(
        of: find.byType(FilterOptionScreen),
        matching: find.text('Borrar'),
      );
      await harness.tapWhenReady(tester, clearButton);
    }

    final optionScrollable = find.descendant(
      of: find.byType(FilterOptionScreen),
      matching: find.byType(Scrollable),
    );

    for (final label in optionLabels) {
      await tester.scrollUntilVisible(
        find.text(label),
        250,
        scrollable: optionScrollable.first,
      );
      await harness.settleFrames(tester, count: 4);
      await harness.tapWhenReady(tester, find.text(label));
    }

    final applyLabel = optionLabels.isEmpty
        ? 'Aplicar'
        : 'Aplicar (${optionLabels.length})';
    final applyButton = find.descendant(
      of: find.byType(FilterOptionScreen),
      matching: find.text(applyLabel),
    );
    await harness.pumpUntilFound(tester, applyButton);
    await harness.tapWhenReady(tester, applyButton);
    await harness.pumpUntilGone(tester, find.byType(FilterOptionScreen));
    await harness.pumpUntilFound(tester, find.byType(FilterScreen));
  }

  Future<void> applyFiltersFromScreen(WidgetTester tester) async {
    final applyButton = find.descendant(
      of: find.byType(FilterScreen),
      matching: find.text('Aplicar'),
    );
    await harness.tapWhenReady(tester, applyButton);
    await harness.pumpUntilGone(tester, find.byType(FilterScreen));
  }

  Future<void> clearAllInFilterScreen(WidgetTester tester) async {
    final clearButton = find.descendant(
      of: find.byType(FilterScreen),
      matching: find.text('Borrar'),
    );
    await harness.tapWhenReady(tester, clearButton);
  }

  group('E2E Filtros — Buscador, Perfil propio y Perfil de amigo', () {
    testWidgets(
      'Buscador global (Explorar): plataformas (PC y OR múltiple), búsqueda + categoría, género + orden y limpieza',
      (tester) async {
        await harness.run(
          tester,
          (backend) async {
            await harness.tapTab(tester, 'Explorar');
            await harness.pumpUntilFound(tester, find.text('Filtros'));

            // 1. Abrir Filtros y comprobar opciones de orden de búsqueda.
            await harness.waitForPushDebounce(tester);
            await harness.tapWhenReady(tester, find.text('Filtros'));
            await harness.pumpUntilFound(tester, find.byType(FilterScreen));
            expect(find.text('Popularidad'), findsOneWidget);
            expect(find.text('Fecha de Lanzamiento'), findsOneWidget);
            expect(find.text('Alfabético'), findsOneWidget);

            // 2. Filtrar por plataforma PC (Windows).
            await selectOptionInCategory(
              tester,
              'Plataformas',
              const <String>['PC (Windows)'],
            );
            await applyFiltersFromScreen(tester);

            await harness.pumpUntilFound(tester, find.text('Filtros (1)'));
            await harness.pumpUntilFound(
              tester,
              harness.findGameCardByTitle('Elden Ring'),
            );
            expect(harness.findGameCardByTitle('Hollow Knight'), findsOneWidget);

            // 3. Multi-selección OR en Plataformas: PlayStation 5 + Nintendo Switch.
            await harness.waitForPushDebounce(tester);
            await harness.tapWhenReady(tester, find.text('Filtros (1)'));
            await harness.pumpUntilFound(tester, find.byType(FilterScreen));
            await selectOptionInCategory(
              tester,
              'Plataformas',
              const <String>['PlayStation 5', 'Nintendo Switch'],
              clearFirst: true,
            );
            await applyFiltersFromScreen(tester);

            await harness.pumpUntilFound(tester, find.text('Filtros (2)'));
            await harness.pumpUntilFound(
              tester,
              harness.findGameCardByTitle('Elden Ring'),
            );
            expect(harness.findGameCardByTitle('Hollow Knight'), findsOneWidget);

            // 4. Combinar búsqueda de texto ('Elden') + Categoría ('Expansión').
            final searchField = find.byWidgetPredicate(
              (w) =>
                  w is TextField &&
                  w.decoration?.hintText == 'Buscar juegos...',
            );
            await tester.enterText(searchField, 'Elden');
            await tester.pump(const Duration(milliseconds: 550));
            await harness.settleFrames(tester, count: 6);

            await harness.waitForPushDebounce(tester);
            await harness.tapWhenReady(tester, find.text('Filtros (2)'));
            await harness.pumpUntilFound(tester, find.byType(FilterScreen));
            await clearAllInFilterScreen(tester);
            await selectOptionInCategory(
              tester,
              'Categoría',
              const <String>['Expansión'],
            );
            await applyFiltersFromScreen(tester);

            await harness.pumpUntilFound(tester, find.text('Filtros (1)'));
            await harness.pumpUntilFound(
              tester,
              harness.findGameCardByTitle('Elden Ring: Shadow of the Erdtree'),
            );
            expect(harness.findGameCardByTitle('Elden Ring'), findsNothing);

            // 5. Limpiar búsqueda de texto, filtrar por Género Rol (RPG) y ordenar Alfabético Ascendente.
            await harness.tapWhenReady(
              tester,
              harness.findCorpusIcon(CorpusIconKind.Clear),
            );
            await tester.pump(const Duration(milliseconds: 550));
            await harness.settleFrames(tester, count: 6);

            await harness.waitForPushDebounce(tester);
            await harness.tapWhenReady(tester, find.text('Filtros (1)'));
            await harness.pumpUntilFound(tester, find.byType(FilterScreen));
            await clearAllInFilterScreen(tester);
            await selectOptionInCategory(
              tester,
              'Géneros',
              const <String>['🛡️ Rol (RPG)'],
            );
            await harness.tapWhenReady(tester, find.text('Alfabético'));
            await harness.tapWhenReady(tester, find.text('Ascendente'));
            await applyFiltersFromScreen(tester);

            await harness.pumpUntilFound(
              tester,
              harness.findGameCardByTitle("Baldur's Gate 3"),
            );
            expect(harness.findGameCardByTitle('Elden Ring'), findsOneWidget);
            expect(
              harness.findGameCardByTitle('The Witcher 3: Wild Hunt'),
              findsOneWidget,
            );
            expect(harness.findGameCardByTitle('Hollow Knight'), findsNothing);

            // Verificar orden alfabético ascendente por posición en pantalla.
            final bg3Pos = tester.getTopLeft(
              harness.findGameCardByTitle("Baldur's Gate 3"),
            );
            final erPos = tester.getTopLeft(
              harness.findGameCardByTitle('Elden Ring'),
            );
            final w3Pos = tester.getTopLeft(
              harness.findGameCardByTitle('The Witcher 3: Wild Hunt'),
            );
            expect(bg3Pos.dx, lessThan(erPos.dx));
            expect(erPos.dx, lessThan(w3Pos.dx));

            // 6. Limpiar todos los filtros vuelve a Tendencias.
            await harness.waitForPushDebounce(tester);
            await harness.tapWhenReady(tester, find.text('Filtros (1)'));
            await harness.pumpUntilFound(tester, find.byType(FilterScreen));
            await clearAllInFilterScreen(tester);
            await applyFiltersFromScreen(tester);

            await harness.pumpUntilFound(tester, find.text('Tendencias'));
            expect(find.text('Filtros'), findsOneWidget);
          },
          loggedIn: true,
        );
      },
    );

    testWidgets(
      'Perfil propio (Juegos): PC (Windows), multi-selección OR en plataformas, categoría, género + orden y limpieza',
      (tester) async {
        final seeded = FakeSupabaseBackend()
          ..seedBeatenGame(
            gameId: FakeSupabaseBackend.eldenRingId,
            rating: 10.0,
            comment: 'Obra maestra.',
            createdAt: '2026-05-15T12:00:00Z',
          )
          ..seedBeatenGame(
            gameId: FakeSupabaseBackend.eldenRingDlcId,
            rating: 9.5,
            comment: 'Expansión sobresaliente.',
            createdAt: '2026-05-10T12:00:00Z',
          )
          ..seedBeatenGame(
            gameId: FakeSupabaseBackend.hollowKnightId,
            rating: 9.0,
            comment: 'Metroidvania top.',
            createdAt: '2026-04-10T12:00:00Z',
          )
          ..seedBeatenGame(
            gameId: FakeSupabaseBackend.witcher3Id,
            rating: 8.5,
            comment: 'Gran RPG.',
            createdAt: '2026-03-10T12:00:00Z',
          );

        await harness.run(
          tester,
          (backend) async {
            await harness.tapTab(tester, 'Perfil');
            await harness.pumpUntilFound(
              tester,
              find.descendant(
                of: find.byType(ProfileScreen),
                matching: find.text('Juegos'),
              ),
            );

            await harness.tapWhenReady(
              tester,
              find.descendant(
                of: find.byType(ProfileScreen),
                matching: find.text('Juegos'),
              ),
            );
            await harness.pumpUntilFound(
              tester,
              find.byType(ProfileGamesGridTab),
            );
            await harness.pumpUntilFound(
              tester,
              harness.findGameCardByTitle('Elden Ring'),
            );
            expect(
              harness.findGameCardByTitle('Elden Ring: Shadow of the Erdtree'),
              findsOneWidget,
            );
            expect(harness.findGameCardByTitle('Hollow Knight'), findsOneWidget);
            expect(
              harness.findGameCardByTitle('The Witcher 3: Wild Hunt'),
              findsOneWidget,
            );

            // 1. Abrir Filtros y comprobar opciones de orden de perfil.
            final filtersBtn = find.descendant(
              of: find.byType(ProfileGamesGridTab),
              matching: find.text('Filtros'),
            );
            await harness.waitForPushDebounce(tester);
            await harness.tapWhenReady(tester, filtersBtn);
            await harness.pumpUntilFound(tester, find.byType(FilterScreen));
            expect(find.text('Fecha Jugado'), findsOneWidget);
            expect(find.text('Mi Nota'), findsOneWidget);
            expect(find.text('Fecha de Lanzamiento'), findsOneWidget);
            expect(find.text('Nombre'), findsOneWidget);
            expect(find.text('Metacritic'), findsOneWidget);

            // 2a. Filtrar por plataforma PC (Windows) -> en BD está como "PC (Microsoft Windows)".
            await selectOptionInCategory(
              tester,
              'Plataformas',
              const <String>['PC (Windows)'],
            );
            await applyFiltersFromScreen(tester);
            await harness.settleFrames(tester, count: 8);

            final badgeFinder = find.descendant(
              of: find.byType(ProfileGamesGridTab),
              matching: find.byType(Badge),
            );
            expect(tester.widget<Badge>(badgeFinder).isLabelVisible, isTrue);
            expect(
              find.descendant(of: badgeFinder, matching: find.text('1')),
              findsOneWidget,
            );
            expect(find.text('No hay juegos para mostrar.'), findsNothing);
            await harness.pumpUntilFound(
              tester,
              harness.findGameCardByTitle('Elden Ring'),
            );
            expect(harness.findGameCardByTitle('Hollow Knight'), findsOneWidget);
            expect(
              harness.findGameCardByTitle('The Witcher 3: Wild Hunt'),
              findsOneWidget,
            );

            // 2b. Multi-selección OR en Plataformas: PlayStation 5 + Nintendo Switch.
            await harness.waitForPushDebounce(tester);
            await harness.tapWhenReady(tester, filtersBtn);
            await harness.pumpUntilFound(tester, find.byType(FilterScreen));
            await selectOptionInCategory(
              tester,
              'Plataformas',
              const <String>['PlayStation 5', 'Nintendo Switch'],
              clearFirst: true,
            );
            await applyFiltersFromScreen(tester);
            await harness.settleFrames(tester, count: 8);

            expect(
              find.descendant(of: badgeFinder, matching: find.text('2')),
              findsOneWidget,
            );
            await harness.pumpUntilFound(
              tester,
              harness.findGameCardByTitle('Elden Ring'),
            );
            expect(harness.findGameCardByTitle('Hollow Knight'), findsOneWidget);

            // 2c. Filtrar por Categoría: Expansión vs Juego Principal.
            await harness.waitForPushDebounce(tester);
            await harness.tapWhenReady(tester, filtersBtn);
            await harness.pumpUntilFound(tester, find.byType(FilterScreen));
            await clearAllInFilterScreen(tester);
            await selectOptionInCategory(
              tester,
              'Categoría',
              const <String>['Expansión'],
            );
            await applyFiltersFromScreen(tester);
            await harness.settleFrames(tester, count: 8);

            await harness.pumpUntilFound(
              tester,
              harness.findGameCardByTitle('Elden Ring: Shadow of the Erdtree'),
            );
            expect(harness.findGameCardByTitle('Elden Ring'), findsNothing);
            expect(harness.findGameCardByTitle('Hollow Knight'), findsNothing);

            await harness.waitForPushDebounce(tester);
            await harness.tapWhenReady(tester, filtersBtn);
            await harness.pumpUntilFound(tester, find.byType(FilterScreen));
            await selectOptionInCategory(
              tester,
              'Categoría',
              const <String>['Juego Principal'],
              clearFirst: true,
            );
            await applyFiltersFromScreen(tester);
            await harness.settleFrames(tester, count: 8);

            await harness.pumpUntilFound(
              tester,
              harness.findGameCardByTitle('Elden Ring'),
            );
            expect(harness.findGameCardByTitle('Hollow Knight'), findsOneWidget);
            expect(
              harness.findGameCardByTitle('The Witcher 3: Wild Hunt'),
              findsOneWidget,
            );
            expect(
              harness.findGameCardByTitle('Elden Ring: Shadow of the Erdtree'),
              findsNothing,
            );

            // 2d. Filtrar por Género Rol (RPG) y ordenar por Nombre Ascendente.
            await harness.waitForPushDebounce(tester);
            await harness.tapWhenReady(tester, filtersBtn);
            await harness.pumpUntilFound(tester, find.byType(FilterScreen));
            await clearAllInFilterScreen(tester);
            await selectOptionInCategory(
              tester,
              'Géneros',
              const <String>['🛡️ Rol (RPG)'],
            );
            await harness.tapWhenReady(tester, find.text('Nombre'));
            await harness.tapWhenReady(tester, find.text('Ascendente'));
            await applyFiltersFromScreen(tester);
            await harness.settleFrames(tester, count: 8);

            await harness.pumpUntilFound(
              tester,
              harness.findGameCardByTitle('Elden Ring'),
            );
            expect(
              harness.findGameCardByTitle('The Witcher 3: Wild Hunt'),
              findsOneWidget,
            );
            expect(harness.findGameCardByTitle('Hollow Knight'), findsNothing);

            final erPos = tester.getTopLeft(
              harness.findGameCardByTitle('Elden Ring'),
            );
            final w3Pos = tester.getTopLeft(
              harness.findGameCardByTitle('The Witcher 3: Wild Hunt'),
            );
            expect(erPos.dx, lessThan(w3Pos.dx));

            // 2e. Limpiar filtros restaura los 4 juegos y oculta el badge.
            await harness.waitForPushDebounce(tester);
            await harness.tapWhenReady(tester, filtersBtn);
            await harness.pumpUntilFound(tester, find.byType(FilterScreen));
            await clearAllInFilterScreen(tester);
            await applyFiltersFromScreen(tester);
            await harness.settleFrames(tester, count: 8);

            expect(tester.widget<Badge>(badgeFinder).isLabelVisible, isFalse);
            await harness.pumpUntilFound(
              tester,
              harness.findGameCardByTitle('Hollow Knight'),
            );
            expect(harness.findGameCardByTitle('Elden Ring'), findsOneWidget);
            expect(
              harness.findGameCardByTitle('Elden Ring: Shadow of the Erdtree'),
              findsOneWidget,
            );
            expect(
              harness.findGameCardByTitle('The Witcher 3: Wild Hunt'),
              findsOneWidget,
            );
          },
          customBackend: seeded,
          loggedIn: true,
        );
      },
    );

    testWidgets(
      'Perfil de amigo (Juegos): PC (Windows), multi-selección OR en plataformas, categoría, género y limpieza',
      (tester) async {
        final seeded = FakeSupabaseBackend(seedSocialData: true)
          ..seedFriendReview(
            userId: FakeSupabaseBackend.friendUserId,
            gameId: FakeSupabaseBackend.hollowKnightId,
            rating: 8.0,
            comment: 'Gran plataforma.',
          )
          ..seedFriendReview(
            userId: FakeSupabaseBackend.friendUserId,
            gameId: FakeSupabaseBackend.eldenRingDlcId,
            rating: 9.0,
            comment: 'DLC increíble.',
          );

        await harness.run(
          tester,
          (backend) async {
            await harness.tapTab(tester, 'Perfil');
            await harness.pumpUntilFound(tester, find.byTooltip('Amigos'));

            await harness.waitForPushDebounce(tester);
            await harness.tapWhenReady(tester, find.byTooltip('Amigos'));
            await harness.pumpUntilFound(tester, find.byType(FriendsScreen));

            await harness.tapWhenReady(tester, find.text('Mis amigos'));
            await harness.pumpUntilFound(tester, find.text('Amigo Gamer'));

            await harness.waitForPushDebounce(tester);
            await harness.tapWhenReady(tester, find.text('Amigo Gamer'));
            await harness.pumpUntilFound(tester, find.text('@amigogamer'));
            await harness.settleFrames(tester, count: 8);

            final friendProfile = find.byType(ProfileScreen).last;
            await harness.tapWhenReady(
              tester,
              find.descendant(
                of: friendProfile,
                matching: find.text('Juegos'),
              ),
            );
            await harness.pumpUntilFound(
              tester,
              find.descendant(
                of: friendProfile,
                matching: find.byType(ProfileGamesGridTab),
              ),
            );
            await harness.pumpUntilFound(
              tester,
              harness.findGameCardByTitle('The Witcher 3: Wild Hunt'),
            );
            expect(harness.findGameCardByTitle('Hollow Knight'), findsOneWidget);
            expect(
              harness.findGameCardByTitle('Elden Ring: Shadow of the Erdtree'),
              findsOneWidget,
            );

            final friendFiltersBtn = find.descendant(
              of: friendProfile,
              matching: find.text('Filtros'),
            );
            final friendBadge = find.descendant(
              of: find.descendant(
                of: friendProfile,
                matching: find.byType(ProfileGamesGridTab),
              ),
              matching: find.byType(Badge),
            );

            // 1. Plataforma PC (Windows) en el perfil del amigo.
            await harness.waitForPushDebounce(tester);
            await harness.tapWhenReady(tester, friendFiltersBtn);
            await harness.pumpUntilFound(tester, find.byType(FilterScreen));
            await selectOptionInCategory(
              tester,
              'Plataformas',
              const <String>['PC (Windows)'],
            );
            await applyFiltersFromScreen(tester);
            await harness.settleFrames(tester, count: 8);

            expect(
              find.descendant(of: friendBadge, matching: find.text('1')),
              findsOneWidget,
            );
            expect(find.text('No hay juegos para mostrar.'), findsNothing);
            await harness.pumpUntilFound(
              tester,
              harness.findGameCardByTitle('The Witcher 3: Wild Hunt'),
            );
            expect(harness.findGameCardByTitle('Hollow Knight'), findsOneWidget);
            expect(
              harness.findGameCardByTitle('Elden Ring: Shadow of the Erdtree'),
              findsOneWidget,
            );

            // 2. Plataformas PlayStation 5 + Nintendo Switch (OR) en el perfil del amigo.
            await harness.waitForPushDebounce(tester);
            await harness.tapWhenReady(tester, friendFiltersBtn);
            await harness.pumpUntilFound(tester, find.byType(FilterScreen));
            await selectOptionInCategory(
              tester,
              'Plataformas',
              const <String>['PlayStation 5', 'Nintendo Switch'],
              clearFirst: true,
            );
            await applyFiltersFromScreen(tester);
            await harness.settleFrames(tester, count: 8);

            await harness.pumpUntilFound(
              tester,
              harness.findGameCardByTitle('The Witcher 3: Wild Hunt'),
            );
            expect(harness.findGameCardByTitle('Hollow Knight'), findsOneWidget);

            // 3. Categoría Expansión en el perfil del amigo.
            await harness.waitForPushDebounce(tester);
            await harness.tapWhenReady(tester, friendFiltersBtn);
            await harness.pumpUntilFound(tester, find.byType(FilterScreen));
            await clearAllInFilterScreen(tester);
            await selectOptionInCategory(
              tester,
              'Categoría',
              const <String>['Expansión'],
            );
            await applyFiltersFromScreen(tester);
            await harness.settleFrames(tester, count: 8);

            await harness.pumpUntilFound(
              tester,
              harness.findGameCardByTitle('Elden Ring: Shadow of the Erdtree'),
            );
            expect(
              harness.findGameCardByTitle('The Witcher 3: Wild Hunt'),
              findsNothing,
            );
            expect(harness.findGameCardByTitle('Hollow Knight'), findsNothing);

            // 4. Género Rol (RPG) y luego limpiar todo.
            await harness.waitForPushDebounce(tester);
            await harness.tapWhenReady(tester, friendFiltersBtn);
            await harness.pumpUntilFound(tester, find.byType(FilterScreen));
            await clearAllInFilterScreen(tester);
            await selectOptionInCategory(
              tester,
              'Géneros',
              const <String>['🛡️ Rol (RPG)'],
            );
            await applyFiltersFromScreen(tester);
            await harness.settleFrames(tester, count: 8);

            await harness.pumpUntilFound(
              tester,
              harness.findGameCardByTitle('The Witcher 3: Wild Hunt'),
            );
            expect(
              harness.findGameCardByTitle('Elden Ring: Shadow of the Erdtree'),
              findsOneWidget,
            );
            expect(harness.findGameCardByTitle('Hollow Knight'), findsNothing);

            await harness.waitForPushDebounce(tester);
            await harness.tapWhenReady(tester, friendFiltersBtn);
            await harness.pumpUntilFound(tester, find.byType(FilterScreen));
            await clearAllInFilterScreen(tester);
            await applyFiltersFromScreen(tester);
            await harness.settleFrames(tester, count: 8);

            expect(tester.widget<Badge>(friendBadge).isLabelVisible, isFalse);
            await harness.pumpUntilFound(
              tester,
              harness.findGameCardByTitle('Hollow Knight'),
            );
            expect(
              harness.findGameCardByTitle('The Witcher 3: Wild Hunt'),
              findsOneWidget,
            );
          },
          customBackend: seeded,
          loggedIn: true,
        );
      },
    );
  });
}
