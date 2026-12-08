import 'dart:convert';
import 'dart:typed_data';

import 'package:corpus/globals.dart';
import 'package:corpus/screens/activity/activity_story_viewer.dart';
import 'package:corpus/screens/activity/review_details_screen.dart';
import 'package:corpus/screens/appearance_screen.dart';
import 'package:corpus/screens/home/home_screen.dart';
import 'package:corpus/screens/library/filter_option_screen.dart';
import 'package:corpus/screens/library/filter_screen.dart';
import 'package:corpus/screens/library/game_details_screen.dart';
import 'package:corpus/screens/library/search_screen.dart';
import 'package:corpus/screens/my_games/group_detail_screen.dart';
import 'package:corpus/screens/profile/achievement_games_screen.dart';
import 'package:corpus/screens/profile/achievements_screen.dart';
import 'package:corpus/screens/profile/edit_profile_screen.dart';
import 'package:corpus/screens/profile/hall_of_fame_selector_screen.dart';
import 'package:corpus/screens/profile/profile_games_grid_tab.dart';
import 'package:corpus/screens/profile/profile_screen.dart';
import 'package:corpus/screens/profile/widgets/profile_giant_stats.dart';
import 'package:corpus/screens/profile/widgets/profile_ratings_histogram.dart';
import 'package:corpus/screens/settings/import_preview_screen.dart';
import 'package:corpus/screens/settings/integrations_screen.dart';
import 'package:corpus/screens/settings_screen.dart';
import 'package:corpus/screens/social/friends_screen.dart';
import 'package:corpus/screens/social/notifications_feed_screen.dart';
import 'package:corpus/state/session_state.dart';
import 'package:corpus/utils/web_js.dart';
import 'package:corpus/widgets/activity_story_ring.dart';
import 'package:corpus/widgets/corpus_icon_kind.dart';
import 'package:corpus/widgets/level_progress_bar.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:supabase_flutter/supabase_flutter.dart';
import 'package:web/web.dart' as web;

import '../test/integration/helpers/fake_supabase_backend.dart';
import '../test/integration/helpers/integration_test_harness.dart';
import 'helpers/web_e2e_support.dart';

void main() {
  final webRunner = WebE2eRunner.ensureInitialized();
  final harness = CorpusTestHarness();

  Future<void> pumpBrowserHistoryEvents(WidgetTester tester) =>
      webRunner.pumpBrowserHistoryEvents(tester, harness);

  Future<void> openSettingsFromProfile(WidgetTester tester) async {
    await harness.tapTab(tester, 'Perfil');
    await pumpBrowserHistoryEvents(tester);
    final settingsBtn = harness.findCorpusIcon(CorpusIconKind.settings);
    await harness.pumpUntilFound(tester, settingsBtn);
    await harness.tapWhenReady(tester, settingsBtn);
    await harness.pumpUntilFound(tester, find.byType(SettingsScreen));
    await pumpBrowserHistoryEvents(tester);
  }

  setUp(() {
    web.window.history.replaceState(null, '', '/inicio');
  });

  tearDownAll(() async {
    await webRunner.sendReport();
  });

  Future<void> selectOptionInCategory(
    WidgetTester tester,
    String categoryTitle,
    List<String> optionLabels, {
    bool clearFirst = false,
  }) async {
    await harness.tapWhenReady(tester, find.text(categoryTitle));
    await harness.pumpUntilFound(tester, find.byType(FilterOptionScreen));
    await pumpBrowserHistoryEvents(tester);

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
    await pumpBrowserHistoryEvents(tester);
    await harness.pumpUntilFound(tester, find.byType(FilterScreen));
  }

  Future<void> applyFiltersFromScreen(WidgetTester tester) async {
    final applyButton = find.descendant(
      of: find.byType(FilterScreen),
      matching: find.text('Aplicar'),
    );
    await harness.tapWhenReady(tester, applyButton);
    await harness.pumpUntilGone(tester, find.byType(FilterScreen));
    await pumpBrowserHistoryEvents(tester);
  }

  Future<void> clearAllInFilterScreen(WidgetTester tester) async {
    final clearButton = find.descendant(
      of: find.byType(FilterScreen),
      matching: find.text('Borrar'),
    );
    await harness.tapWhenReady(tester, clearButton);
  }

  group('Web E2E Filtros — Buscador, Perfil propio y Perfil de amigo', () {
    const test1Name =
        'Web E2E — Explorar (Buscador): aplicar filtros NO salta a Inicio y muestra resultados filtrados';
    testWidgets(test1Name, (tester) async {
      await webRunner.runTracked(test1Name, () async {
        await harness.run(
          tester,
          loggedIn: true,
          (backend) async {
            await pumpBrowserHistoryEvents(tester);
            expect(SessionState.instance.currentTabIndex.value, 0);
            expect(find.byType(HomeScreen).hitTestable(), findsOneWidget);

            await harness.tapTab(tester, 'Explorar');
            await pumpBrowserHistoryEvents(tester);
            await harness.pumpUntilFound(tester, find.text('Filtros'));
            expect(
              SessionState.instance.currentTabIndex.value,
              1,
              reason: 'Al pulsar Explorar la pestaña activa debe ser 1',
            );

            // 1. Filtrar por Plataformas -> PC (Windows)
            await harness.tapWhenReady(tester, find.text('Filtros'));
            await harness.pumpUntilFound(tester, find.byType(FilterScreen));
            await pumpBrowserHistoryEvents(tester);

            await selectOptionInCategory(
              tester,
              'Plataformas',
              const <String>['PC (Windows)'],
            );
            await applyFiltersFromScreen(tester);

            expect(
              SessionState.instance.currentTabIndex.value,
              1,
              reason:
                  'Tras aplicar filtros en Explorar, la pestaña activa debe seguir siendo Explorar (1) y NO saltar a Inicio (0)',
            );
            expect(getWebPathname(), '/buscar');
            expect(find.byType(SearchScreen).hitTestable(), findsOneWidget);
            expect(find.byType(HomeScreen).hitTestable(), findsNothing);

            await harness.pumpUntilFound(tester, find.text('Filtros (1)'));
            await harness.pumpUntilFound(
              tester,
              harness.findGameCardByTitle('Elden Ring'),
            );
            expect(harness.findGameCardByTitle('Hollow Knight'), findsOneWidget);

            // 2. Búsqueda 'Elden' + Categoría 'Expansión'
            final searchField = find.byWidgetPredicate(
              (w) =>
                  w is TextField &&
                  w.decoration?.hintText == 'Buscar juegos...',
            );
            await tester.enterText(searchField, 'Elden');
            await tester.pump(const Duration(milliseconds: 550));
            await harness.settleFrames(tester, count: 6);

            await harness.tapWhenReady(tester, find.text('Filtros (1)'));
            await harness.pumpUntilFound(tester, find.byType(FilterScreen));
            await pumpBrowserHistoryEvents(tester);
            await clearAllInFilterScreen(tester);
            await selectOptionInCategory(
              tester,
              'Categoría',
              const <String>['Expansión'],
            );
            await applyFiltersFromScreen(tester);

            expect(
              SessionState.instance.currentTabIndex.value,
              1,
              reason:
                  'Tras aplicar Categoría en Explorar debe permanecer en Explorar (1) y NO saltar a Inicio (0)',
            );
            expect(getWebPathname(), '/buscar');
            await harness.pumpUntilFound(tester, find.text('Filtros (1)'));
            await harness.pumpUntilFound(
              tester,
              harness.findGameCardByTitle('Elden Ring: Shadow of the Erdtree'),
            );
            expect(harness.findGameCardByTitle('Elden Ring'), findsNothing);

            // 3. Limpiar búsqueda y filtros -> Tendencias en Explorar
            await harness.tapWhenReady(
              tester,
              harness.findCorpusIcon(CorpusIconKind.clear),
            );
            await tester.pump(const Duration(milliseconds: 550));
            await harness.settleFrames(tester, count: 6);

            await harness.tapWhenReady(tester, find.text('Filtros (1)'));
            await harness.pumpUntilFound(tester, find.byType(FilterScreen));
            await pumpBrowserHistoryEvents(tester);
            await clearAllInFilterScreen(tester);
            await applyFiltersFromScreen(tester);

            expect(SessionState.instance.currentTabIndex.value, 1);
            expect(getWebPathname(), '/buscar');
            await harness.pumpUntilFound(tester, find.text('Tendencias'));
          },
        );
      });
    });

    const test2Name =
        'Web E2E — Perfil propio (Juegos): aplicar filtros NO salta a Inicio y filtra la biblioteca';
    testWidgets(test2Name, (tester) async {
      await webRunner.runTracked(test2Name, () async {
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
          customBackend: seeded,
          loggedIn: true,
          (backend) async {
            await pumpBrowserHistoryEvents(tester);

            await harness.tapTab(tester, 'Perfil');
            await pumpBrowserHistoryEvents(tester);
            expect(SessionState.instance.currentTabIndex.value, 4);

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

            final filtersBtn = find.descendant(
              of: find.byType(ProfileGamesGridTab),
              matching: find.text('Filtros'),
            );

            // 1. Filtrar por Categoría -> Expansión
            await harness.tapWhenReady(tester, filtersBtn);
            await harness.pumpUntilFound(tester, find.byType(FilterScreen));
            await pumpBrowserHistoryEvents(tester);

            await selectOptionInCategory(
              tester,
              'Categoría',
              const <String>['Expansión'],
            );
            await applyFiltersFromScreen(tester);

            expect(
              SessionState.instance.currentTabIndex.value,
              4,
              reason:
                  'Tras aplicar filtros en Perfil propio, la pestaña activa debe seguir siendo Perfil (4) y NO saltar a Inicio (0)',
            );
            expect(getWebPathname(), '/perfil');
            expect(find.byType(HomeScreen).hitTestable(), findsNothing);
            expect(
              find
                  .descendant(
                    of: find.byType(ProfileGamesGridTab),
                    matching: find.text('Filtros'),
                  )
                  .hitTestable(),
              findsOneWidget,
            );
            await harness.pumpUntilFound(
              tester,
              harness.findGameCardByTitle('Elden Ring: Shadow of the Erdtree'),
            );
            expect(harness.findGameCardByTitle('Elden Ring'), findsNothing);

            // 2. Filtrar por Género -> Rol (RPG) + Orden Nombre Ascendente
            await harness.tapWhenReady(tester, filtersBtn);
            await harness.pumpUntilFound(tester, find.byType(FilterScreen));
            await pumpBrowserHistoryEvents(tester);
            await clearAllInFilterScreen(tester);
            await selectOptionInCategory(
              tester,
              'Géneros',
              const <String>['🛡️ Rol (RPG)'],
            );
            await harness.tapWhenReady(tester, find.text('Nombre'));
            await harness.tapWhenReady(tester, find.text('Ascendente'));
            await applyFiltersFromScreen(tester);

            expect(
              SessionState.instance.currentTabIndex.value,
              4,
              reason:
                  'Tras aplicar filtro + orden en Perfil propio debe seguir en Perfil (4)',
            );
            expect(getWebPathname(), '/perfil');
            await harness.pumpUntilFound(
              tester,
              harness.findGameCardByTitle('Elden Ring'),
            );
            expect(
              harness.findGameCardByTitle('The Witcher 3: Wild Hunt'),
              findsOneWidget,
            );
            expect(harness.findGameCardByTitle('Hollow Knight'), findsNothing);
          },
        );
      });
    });

    const test3Name =
        'Web E2E — Perfil de amigo (Juegos) y botón Atrás del navegador: aplicar filtros NO salta a Inicio y preserva /perfil/{id}';
    testWidgets(test3Name, (tester) async {
      await webRunner.runTracked(test3Name, () async {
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
          customBackend: seeded,
          loggedIn: true,
          (backend) async {
            await pumpBrowserHistoryEvents(tester);

            await harness.tapTab(tester, 'Perfil');
            await pumpBrowserHistoryEvents(tester);
            await harness.pumpUntilFound(tester, find.byTooltip('Amigos'));

            await harness.tapWhenReady(tester, find.byTooltip('Amigos'));
            await harness.pumpUntilFound(tester, find.byType(FriendsScreen));
            await pumpBrowserHistoryEvents(tester);

            await harness.tapWhenReady(tester, find.text('Mis amigos'));
            await harness.pumpUntilFound(tester, find.text('Amigo Gamer'));

            await harness.tapWhenReady(tester, find.text('Amigo Gamer'));
            await harness.pumpUntilFound(tester, find.text('@amigogamer'));
            await pumpBrowserHistoryEvents(tester);

            const expectedFriendPath =
                '/perfil/${FakeSupabaseBackend.friendUserId}';
            expect(getWebPathname(), expectedFriendPath);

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

            final friendFiltersBtn = find.descendant(
              of: friendProfile,
              matching: find.text('Filtros'),
            );

            await harness.tapWhenReady(tester, friendFiltersBtn);
            await harness.pumpUntilFound(tester, find.byType(FilterScreen));
            await pumpBrowserHistoryEvents(tester);

            await selectOptionInCategory(
              tester,
              'Géneros',
              const <String>['🛡️ Rol (RPG)'],
            );
            await applyFiltersFromScreen(tester);

            expect(
              SessionState.instance.currentTabIndex.value,
              4,
              reason:
                  'Tras aplicar filtros en el perfil de un amigo, NO debe saltar a Inicio (0)',
            );
            expect(getWebPathname(), expectedFriendPath);
            expect(find.byType(HomeScreen).hitTestable(), findsNothing);
            expect(
              friendFiltersBtn.hitTestable(),
              findsOneWidget,
            );
            await harness.pumpUntilFound(
              tester,
              harness.findGameCardByTitle('The Witcher 3: Wild Hunt'),
            );
            expect(
              harness.findGameCardByTitle('Elden Ring: Shadow of the Erdtree'),
              findsOneWidget,
            );
            expect(harness.findGameCardByTitle('Hollow Knight'), findsNothing);

            // Verificar botón Atrás nativo del navegador paso a paso:
            // Amigo -> Amigos -> Perfil -> Inicio
            goBackInBrowserHistory();
            await pumpBrowserHistoryEvents(tester);
            expect(SessionState.instance.currentTabIndex.value, 4);
            expect(getWebPathname(), '/perfil/amigos');
            expect(find.byType(FriendsScreen).hitTestable(), findsOneWidget);

            goBackInBrowserHistory();
            await pumpBrowserHistoryEvents(tester);
            expect(SessionState.instance.currentTabIndex.value, 4);
            expect(getWebPathname(), '/perfil');

            goBackInBrowserHistory();
            await pumpBrowserHistoryEvents(tester);
            expect(SessionState.instance.currentTabIndex.value, 0);
            expect(getWebPathname(), '/inicio');
          },
        );
      });
    });
  });

  group('Web E2E App — Flujos End-to-End completos en navegador real', () {
    const authTestName =
        'Web E2E — Autenticación completa: Invitado, login fallido, registro, perfil y logout';
    testWidgets(authTestName, (tester) async {
      await webRunner.runTracked(authTestName, () async {
        await harness.run(tester, (backend) async {
          await pumpBrowserHistoryEvents(tester);

          // 1. Modo invitado en /perfil -> abrir LoginScreen.
          await harness.tapTab(tester, 'Perfil');
          await pumpBrowserHistoryEvents(tester);
          expect(getWebPathname(), '/perfil');
          await harness.pumpUntilFound(tester, find.text('Iniciar sesión'));
          await harness.tapWhenReady(tester, find.text('Iniciar sesión'));
          await harness.pumpUntilFound(
            tester,
            find.text('Bienvenido a Corpus'),
          );
          await pumpBrowserHistoryEvents(tester);

          // 2. Contraseña incorrecta permanece en LoginScreen.
          await tester.enterText(
            find.widgetWithText(TextField, 'Correo electrónico'),
            FakeSupabaseBackend.primaryEmail,
          );
          await tester.enterText(
            find.widgetWithText(TextField, 'Contraseña'),
            'ClaveIncorrecta!',
          );
          await tester.pump();
          await harness.tapWhenReady(
            tester,
            find.widgetWithText(ElevatedButton, 'Iniciar sesión'),
            useLast: true,
          );
          await harness.settleFrames(tester, count: 6);
          expect(find.text('Bienvenido a Corpus'), findsOneWidget);
          expect(Supabase.instance.client.auth.currentUser, isNull);

          // 3. Registro con validación de username obligatorio y creación de cuenta.
          await harness.tapWhenReady(
            tester,
            find.text('¿No tienes cuenta? Regístrate aquí'),
          );
          await harness.pumpUntilFound(tester, find.text('Crear cuenta'));
          await pumpBrowserHistoryEvents(tester);

          await tester.enterText(
            find.byKey(const Key('register_email_field')),
            'nuevo_web@corpus.test',
          );
          await tester.enterText(
            find.byKey(const Key('register_password_field')),
            'NuevaPass123!',
          );
          await tester.pump();
          await harness.tapWhenReady(tester, find.text('Completar registro'));
          await harness.pumpUntilFound(
            tester,
            find.text('El nombre de usuario es obligatorio'),
          );

          await tester.enterText(
            find.byKey(const Key('register_username_field')),
            'gamerweb',
          );
          await tester.pump();
          await harness.tapWhenReady(tester, find.text('Completar registro'));
          await harness.pumpUntilGone(tester, find.text('Crear cuenta'));
          await harness.pumpUntilFound(tester, find.text('Explorar'));
          await pumpBrowserHistoryEvents(tester);

          expect(
            backend
                .tableRows('users')
                .where((u) => u['username'] == 'gamerweb'),
            hasLength(1),
          );

          await harness.tapTab(tester, 'Perfil');
          await pumpBrowserHistoryEvents(tester);
          await harness.pumpUntilFound(tester, find.textContaining('gamerweb'));

          // 4. Cerrar sesión desde Ajustes -> vuelve a invitado.
          final settingsBtn = harness.findCorpusIcon(CorpusIconKind.settings);
          await harness.tapWhenReady(tester, settingsBtn);
          await harness.pumpUntilFound(tester, find.text('Cerrar sesión'));
          await pumpBrowserHistoryEvents(tester);

          await harness.tapWhenReady(
            tester,
            find.text('Cerrar sesión'),
            useLast: true,
          );
          await harness.pumpUntilGone(tester, find.text('Cerrar sesión'));
          await pumpBrowserHistoryEvents(tester);

          expect(Supabase.instance.client.auth.currentSession, isNull);
          await harness.tapTab(tester, 'Perfil');
          await harness.pumpUntilFound(tester, find.text('Iniciar sesión'));
        });
      });
    });

    const libraryReviewTestName =
        'Web E2E — Ficha de juego, ReviewModal, edición y AlertDialog de borrado con Atrás del navegador';
    testWidgets(libraryReviewTestName, (tester) async {
      await webRunner.runTracked(libraryReviewTestName, () async {
        await harness.run(
          tester,
          loggedIn: true,
          (backend) async {
            await pumpBrowserHistoryEvents(tester);

            // 1. Buscar Hollow Knight y abrir ficha -> /buscar/14593
            await harness.searchAndOpenGame(tester, 'Hollow Knight');
            await pumpBrowserHistoryEvents(tester);
            expect(SessionState.instance.currentTabIndex.value, 1);
            expect(
              getWebPathname(),
              '/buscar/${FakeSupabaseBackend.hollowKnightId}',
            );

            // 2. Añadir a Biblioteca como Jugando -> sigue en Explorar en /buscar/14593
            await harness.tapWhenReady(
              tester,
              find.text('Añadir a Biblioteca'),
            );
            await harness.pumpUntilFound(tester, find.text('Añadir Reseña'));
            await harness.tapWhenReady(
              tester,
              find.text('Jugando'),
              useLast: true,
            );
            await harness.tapWhenReady(
              tester,
              find.text('Guardar'),
              useLast: true,
            );
            await harness.pumpUntilGone(tester, find.text('Añadir Reseña'));
            await pumpBrowserHistoryEvents(tester);

            expect(SessionState.instance.currentTabIndex.value, 1);
            expect(
              getWebPathname(),
              '/buscar/${FakeSupabaseBackend.hollowKnightId}',
            );
            expect(backend.tableRows('user_games').first['status'], 'playing');

            // 3. Ir a Mis juegos -> abrir Hollow Knight -> /mis-juegos/14593
            await harness.tapTab(tester, 'Mis juegos');
            await pumpBrowserHistoryEvents(tester);
            expect(SessionState.instance.currentTabIndex.value, 3);
            expect(getWebPathname(), '/mis-juegos');
            await harness.pumpUntilFound(
              tester,
              harness.findGameCardByTitle('Hollow Knight'),
            );

            await harness.tapWhenReady(
              tester,
              harness.findGameCardByTitle('Hollow Knight'),
            );
            await harness.pumpUntilFound(
              tester,
              find.byType(GameDetailsScreen),
            );
            await pumpBrowserHistoryEvents(tester);
            expect(
              getWebPathname(),
              '/mis-juegos/${FakeSupabaseBackend.hollowKnightId}',
            );

            // 4. Editar estado a Terminado con reseña escrita
            await harness.tapWhenReady(tester, find.text('Jugando'));
            final changeStatusBtn = find.byTooltip('Cambiar estado');
            if (changeStatusBtn.evaluate().isNotEmpty) {
              await harness.tapWhenReady(tester, changeStatusBtn);
            }
            await harness.tapWhenReady(
              tester,
              find.text('Terminado'),
              useLast: true,
            );

            const editedComment = 'Hallownest completo desde Web.';
            final commentInput = find.byWidgetPredicate(
              (w) =>
                  w is TextField &&
                  w.decoration?.hintText == '¿Qué te pareció el juego?',
            );
            await harness.pumpUntilFound(tester, commentInput);
            await tester.enterText(commentInput, editedComment);
            await tester.pump();

            await harness.tapWhenReady(
              tester,
              find.text('Guardar Reseña'),
              useLast: true,
            );
            await harness.pumpUntilGone(tester, find.text('Guardar Reseña'));
            await pumpBrowserHistoryEvents(tester);

            expect(SessionState.instance.currentTabIndex.value, 3);
            expect(
              getWebPathname(),
              '/mis-juegos/${FakeSupabaseBackend.hollowKnightId}',
            );
            expect(backend.tableRows('user_games').first['status'], 'beaten');

            // 5. Abrir diálogo Borrar juego y cerrarlo con Atrás nativo del navegador
            await harness.tapWhenReady(tester, find.byTooltip('Opciones'));
            await harness.tapWhenReady(
              tester,
              find.text('Borrar juego'),
              useLast: true,
            );
            await harness.pumpUntilFound(tester, find.byType(AlertDialog));
            await pumpBrowserHistoryEvents(tester);

            goBackInBrowserHistory();
            await pumpBrowserHistoryEvents(tester);
            expect(find.byType(AlertDialog), findsNothing);
            expect(SessionState.instance.currentTabIndex.value, 3);
            expect(
              getWebPathname(),
              '/mis-juegos/${FakeSupabaseBackend.hollowKnightId}',
            );
            expect(backend.tableRows('user_games'), hasLength(1));

            // 6. Confirmar borrado programático desde el diálogo -> mantiene ruta y ficha
            await harness.tapWhenReady(tester, find.byTooltip('Opciones'));
            await harness.tapWhenReady(
              tester,
              find.text('Borrar juego'),
              useLast: true,
            );
            await harness.pumpUntilFound(tester, find.byType(AlertDialog));
            await pumpBrowserHistoryEvents(tester);

            await harness.tapWhenReady(
              tester,
              find.descendant(
                of: find.byType(AlertDialog),
                matching: find.text('Borrar'),
              ),
              useLast: true,
            );
            await harness.pumpUntilGone(tester, find.byType(AlertDialog));
            await pumpBrowserHistoryEvents(tester);

            expect(SessionState.instance.currentTabIndex.value, 3);
            expect(
              getWebPathname(),
              '/mis-juegos/${FakeSupabaseBackend.hollowKnightId}',
            );
            await harness.pumpUntilFound(
              tester,
              find.text('Añadir a Biblioteca'),
            );
            expect(backend.tableRows('user_games'), isEmpty);
            expect(backend.tableRows('reviews'), isEmpty);
          },
        );
      });
    });

    const activitySocialTestName =
        'Web E2E — Actividad, Historias, Likes, Comentarios con Cita de Juego (SearchScreen selector) y Notificaciones';
    testWidgets(activitySocialTestName, (tester) async {
      await webRunner.runTracked(activitySocialTestName, () async {
        final seeded = FakeSupabaseBackend(seedSocialData: true)
          ..setLastActivityReadAt(
            FakeSupabaseBackend.primaryUserId,
            DateTime.now().toUtc().subtract(const Duration(hours: 4)),
          )
          ..seedRecentFriendActivity(
            userId: FakeSupabaseBackend.friendUserId,
            gameId: FakeSupabaseBackend.eldenRingId,
            comment: 'Historia reciente uno',
            age: const Duration(minutes: 30),
          )
          ..seedRecentFriendActivity(
            userId: FakeSupabaseBackend.friendUserId,
            gameId: FakeSupabaseBackend.hollowKnightId,
            comment: 'Historia reciente dos',
            age: const Duration(minutes: 10),
          );
        seeded.seedBeatenGame(
          userId: FakeSupabaseBackend.primaryUserId,
          gameId: FakeSupabaseBackend.eldenRingId,
          comment: 'Reseña propia notificada',
        );
        final myReviewId = seeded.tableRows('reviews').last['id'] as String;
        seeded.seedNotification(
          recipientId: FakeSupabaseBackend.primaryUserId,
          actorId: FakeSupabaseBackend.friendUserId,
          type: 'like',
          reviewId: myReviewId,
          metadata: const <String, dynamic>{'game_title': 'Elden Ring'},
        );

        await harness.run(
          tester,
          customBackend: seeded,
          loggedIn: true,
          (backend) async {
            await pumpBrowserHistoryEvents(tester);

            final deadline = DateTime.now().add(const Duration(seconds: 6));
            while (SessionState.instance.unreadActivityCount.value == 0 &&
                DateTime.now().isBefore(deadline)) {
              await tester.pump(const Duration(milliseconds: 50));
            }
            expect(
              SessionState.instance.unreadActivityCount.value,
              greaterThan(0),
            );
            expect(SessionState.instance.unreadNotificationsCount.value, 1);

            // 1. Entrar en Actividad -> limpia badge y URL = /actividad
            await harness.tapTab(tester, 'Actividad');
            await pumpBrowserHistoryEvents(tester);
            await harness.pumpUntilFound(
              tester,
              find.text('Historia reciente dos'),
            );
            expect(SessionState.instance.currentTabIndex.value, 2);
            expect(getWebPathname(), '/actividad');
            expect(SessionState.instance.unreadActivityCount.value, 0);

            // 2. Abrir historias, avanzar al segundo slide y cerrar
            await harness.pumpUntilFound(
              tester,
              find.byType(ActivityStoryRing),
            );
            await harness.tapWhenReady(
              tester,
              find.byType(ActivityStoryRing).first,
              scrollIntoView: false,
            );
            await harness.pumpUntilFound(
              tester,
              find.byType(ActivityStoryViewer),
            );
            await harness.settleFrames(tester, count: 6);
            expect(backend.tableRows('story_views'), hasLength(1));

            final box = tester.getRect(find.byType(ActivityStoryViewer));
            await tester.tapAt(
              Offset(box.left + box.width * 0.85, box.top + box.height * 0.5),
            );
            await harness.settleFrames(tester, count: 6);
            expect(backend.tableRows('story_views'), hasLength(2));

            Navigator.of(
              tester.element(find.byType(ActivityStoryViewer)),
            ).pop();
            await harness.pumpUntilGone(
              tester,
              find.byType(ActivityStoryViewer),
            );
            await pumpBrowserHistoryEvents(tester);

            // 3. Dar Like en Actividad y abrir comentarios
            await harness.tapWhenReady(
              tester,
              harness.findCorpusIcon(CorpusIconKind.thumbUpAltOutlined),
            );
            await harness.pumpUntilFound(
              tester,
              harness.findCorpusIcon(CorpusIconKind.thumbUp),
            );
            expect(backend.tableRows('review_likes'), hasLength(1));

            await harness.tapWhenReady(
              tester,
              harness.findCorpusIcon(CorpusIconKind.chatBubbleOutline),
            );
            await harness.pumpUntilFound(
              tester,
              find.byType(ReviewDetailsScreen),
            );
            await pumpBrowserHistoryEvents(tester);
            expect(getWebPathname(), startsWith('/actividad/resena/'));

            // 4. Citar juego usando SearchScreen(isSelectionMode: true) -> syncBrowserHistoryAfterProgrammaticPop
            await harness.tapWhenReady(tester, find.byTooltip('Citar juego'));
            await harness.pumpUntilFound(tester, find.byType(SearchScreen));
            await pumpBrowserHistoryEvents(tester);

            final pickerSearchField = find.descendant(
              of: find.byType(SearchScreen).last,
              matching: find.byWidgetPredicate(
                (w) =>
                    w is TextField &&
                    w.decoration?.hintText == 'Buscar juegos...',
              ),
            );
            await tester.enterText(pickerSearchField, 'Hollow Knight');
            await tester.pump(const Duration(milliseconds: 550));
            await harness.settleFrames(tester, count: 6);

            await harness.tapWhenReady(
              tester,
              harness.findGameCardByTitle('Hollow Knight'),
              useLast: true,
            );
            await pumpBrowserHistoryEvents(tester);

            expect(
              SessionState.instance.currentTabIndex.value,
              2,
              reason:
                  'Al citar un juego y hacer pop programático desde SearchScreen, no debe saltar a Inicio (0)',
            );
            expect(getWebPathname(), startsWith('/actividad/resena/'));
            expect(
              find.byType(ReviewDetailsScreen).hitTestable(),
              findsOneWidget,
            );

            // 5. Publicar comentario, responder y borrar respuesta
            final threadInput = find.byWidgetPredicate(
              (w) =>
                  w is TextField &&
                  w.decoration?.hintText == 'Escribe un comentario...',
            );
            const commentText = 'Comentario web con cita de juego';
            await tester.enterText(threadInput, commentText);
            await tester.pump();
            await harness.tapWhenReady(tester, find.byTooltip('Enviar'));
            await harness.pumpUntilFound(tester, find.text(commentText));
            expect(backend.tableRows('review_comments'), hasLength(1));

            await harness.tapWhenReady(tester, find.byTooltip('Responder'));
            await harness.pumpUntilFound(
              tester,
              find.textContaining('Respondiendo a @playerone'),
            );
            const replyText = 'Respuesta en Web';
            await tester.enterText(threadInput, replyText);
            await tester.pump();
            await harness.tapWhenReady(tester, find.byTooltip('Enviar'));
            await harness.pumpUntilFound(tester, find.text(replyText));
            expect(backend.tableRows('review_comments'), hasLength(2));

            await tester.ensureVisible(find.text(replyText));
            await harness.settleFrames(tester, count: 4);
            await tester.ensureVisible(find.byTooltip('Eliminar').last);
            await harness.settleFrames(tester, count: 4);

            await harness.tapWhenReady(
              tester,
              find.byTooltip('Eliminar'),
              useLast: true,
            );
            await harness.pumpUntilFound(tester, find.byType(AlertDialog));
            await pumpBrowserHistoryEvents(tester);
            await harness.tapWhenReady(
              tester,
              find.descendant(
                of: find.byType(AlertDialog),
                matching: find.text('Eliminar'),
              ),
              useLast: true,
            );
            await harness.pumpUntilGone(tester, find.text(replyText));
            await pumpBrowserHistoryEvents(tester);
            expect(find.text(commentText), findsOneWidget);
            expect(backend.tableRows('review_comments'), hasLength(1));

            // 6. Volver a /actividad con Atrás del navegador y abrir Notificaciones (/actividad/notificaciones)
            goBackInBrowserHistory();
            await pumpBrowserHistoryEvents(tester);
            expect(SessionState.instance.currentTabIndex.value, 2);
            expect(getWebPathname(), '/actividad');

            await harness.tapWhenReady(
              tester,
              find.byTooltip('Notificaciones'),
            );
            await harness.pumpUntilFound(
              tester,
              find.byType(NotificationsFeedScreen),
            );
            await pumpBrowserHistoryEvents(tester);
            expect(getWebPathname(), '/actividad/notificaciones');
            expect(SessionState.instance.unreadNotificationsCount.value, 0);
            expect(
              find.text('Amigo Gamer le dio like a tu reseña de Elden Ring'),
              findsOneWidget,
            );
          },
        );
      });
    });

    const collectionsTestName =
        'Web E2E — Mis Juegos (filtro rápido), Colecciones, edición rankeada y retorno con Atrás del navegador';
    testWidgets(collectionsTestName, (tester) async {
      await webRunner.runTracked(collectionsTestName, () async {
        final seeded = FakeSupabaseBackend()
          ..seedUserGame(
            gameId: FakeSupabaseBackend.eldenRingId,
            status: 'playing',
          )
          ..seedUserGame(
            gameId: FakeSupabaseBackend.hollowKnightId,
            status: 'playing',
          )
          ..seedUserGame(
            gameId: FakeSupabaseBackend.witcher3Id,
            status: 'playing',
          )
          ..seedUserGame(
            gameId: FakeSupabaseBackend.baldursGate3Id,
            status: 'to_play',
          )
          ..seedUserGame(
            gameId: FakeSupabaseBackend.eldenRingDlcId,
            status: 'to_play',
          )
          ..seedCollection(
            userId: FakeSupabaseBackend.primaryUserId,
            name: 'Backlog Web',
            description: 'Pendientes en navegador',
            gameIds: <int>[
              FakeSupabaseBackend.eldenRingId,
              FakeSupabaseBackend.hollowKnightId,
            ],
          );

        await harness.run(
          tester,
          customBackend: seeded,
          loggedIn: true,
          (backend) async {
            await pumpBrowserHistoryEvents(tester);

            await harness.tapTab(tester, 'Mis juegos');
            await pumpBrowserHistoryEvents(tester);
            expect(getWebPathname(), '/mis-juegos');
            await harness.pumpUntilFound(tester, find.text('Jugando'));

            final quickFilter = find.byWidgetPredicate(
              (w) =>
                  w is TextField &&
                  w.decoration?.hintText ==
                      'Filtrar juegos en curso o por jugar…',
            );
            await harness.pumpUntilFound(tester, quickFilter);
            await tester.enterText(quickFilter, 'Baldur');
            await harness.settleFrames(tester, count: 6);
            expect(
              harness.findGameCardByTitle("Baldur's Gate 3"),
              findsOneWidget,
            );
            expect(harness.findGameCardByTitle('Hollow Knight'), findsNothing);

            await harness.tapWhenReady(
              tester,
              harness.findCorpusIcon(CorpusIconKind.clear),
            );
            await harness.pumpUntilFound(
              tester,
              harness.findGameCardByTitle('Hollow Knight'),
            );

            // Colecciones -> abrir detalle y activar ranking
            await harness.tapWhenReady(tester, find.text('Colecciones'));
            await harness.pumpUntilFound(tester, find.text('Backlog Web'));
            await harness.tapWhenReady(tester, find.text('Backlog Web'));
            await harness.pumpUntilFound(
              tester,
              find.byType(GroupDetailScreen),
            );
            await pumpBrowserHistoryEvents(tester);

            await harness.tapWhenReady(
              tester,
              find.byTooltip('Editar colección'),
            );
            await harness.pumpUntilFound(
              tester,
              find.text('Editar colección'),
            );
            await pumpBrowserHistoryEvents(tester);

            final dialogFields = find.descendant(
              of: find.byType(AlertDialog),
              matching: find.byType(TextField),
            );
            await tester.enterText(dialogFields.at(0), 'Top Web');
            await harness.tapWhenReady(
              tester,
              find.descendant(
                of: find.byType(AlertDialog),
                matching: find.text('Colección rankeada'),
              ),
            );
            await harness.tapWhenReady(
              tester,
              find.widgetWithText(FilledButton, 'Guardar'),
            );
            await harness.pumpUntilFound(tester, find.text('Top Web'));
            await pumpBrowserHistoryEvents(tester);
            expect(find.text('#1'), findsOneWidget);
            expect(find.text('#2'), findsOneWidget);

            goBackInBrowserHistory();
            await pumpBrowserHistoryEvents(tester);
            expect(SessionState.instance.currentTabIndex.value, 3);
            expect(getWebPathname(), '/mis-juegos');
            expect(find.byType(GroupDetailScreen), findsNothing);
          },
        );
      });
    });

    const profileAchievementsHofTestName =
        'Web E2E — Perfil, Diario, Logros (/perfil/logros), HallOfFameSelector y EditProfile';
    testWidgets(profileAchievementsHofTestName, (tester) async {
      await webRunner.runTracked(profileAchievementsHofTestName, () async {
        final seeded = FakeSupabaseBackend()
          ..seedAchievementsCatalog()
          ..seedBeatenGame(
            gameId: FakeSupabaseBackend.eldenRingId,
            rating: 10.0,
            comment: 'Diario 2026 web',
            createdAt: '2026-05-15T12:00:00Z',
          )
          ..seedBeatenGame(
            gameId: FakeSupabaseBackend.hollowKnightId,
            rating: 9.0,
            comment: 'Diario 2025 web',
            createdAt: '2025-11-12T12:00:00Z',
          )
          ..seedUserAchievement(achievementId: 'fromsoftware_1');

        await harness.run(
          tester,
          customBackend: seeded,
          loggedIn: true,
          (backend) async {
            await pumpBrowserHistoryEvents(tester);

            await harness.tapTab(tester, 'Perfil');
            await pumpBrowserHistoryEvents(tester);
            expect(getWebPathname(), '/perfil');
            await harness.pumpUntilFound(
              tester,
              find.byType(ProfileGiantStats),
            );
            expect(find.byType(ProfileRatingsHistogram), findsOneWidget);

            // 1. Diario + filtro por año
            await harness.tapWhenReady(
              tester,
              find.descendant(
                of: find.byType(ProfileScreen),
                matching: find.text('Diario'),
              ),
            );
            await harness.pumpUntilFound(tester, find.text('Mayo, 2026'));
            expect(find.text('Noviembre, 2025'), findsOneWidget);

            await harness.tapWhenReady(
              tester,
              find.byType(DropdownButtonFormField<int?>),
            );
            await harness.tapWhenReady(tester, find.text('2025'), useLast: true);
            await harness.settleFrames(tester, count: 6);
            expect(find.text('Noviembre, 2025'), findsOneWidget);
            expect(find.text('Mayo, 2026'), findsNothing);

            await harness.tapWhenReady(
              tester,
              find.byType(DropdownButtonFormField<int?>),
            );
            await harness.tapWhenReady(tester, find.text('Todos'), useLast: true);
            await harness.pumpUntilFound(tester, find.text('Mayo, 2026'));

            // 2. Logros -> /perfil/logros -> /perfil/logros/fromsoftware y vuelta con Atrás
            await harness.tapWhenReady(
              tester,
              find.byType(LevelProgressBar),
            );
            await harness.pumpUntilFound(
              tester,
              find.byType(AchievementsScreen),
            );
            await pumpBrowserHistoryEvents(tester);
            expect(getWebPathname(), '/perfil/logros');

            await harness.tapWhenReady(tester, find.text('FromSoftware'));
            await harness.pumpUntilFound(
              tester,
              find.byType(AchievementGamesScreen),
            );
            await pumpBrowserHistoryEvents(tester);
            expect(getWebPathname(), '/perfil/logros/fromsoftware');
            await harness.pumpUntilFound(
              tester,
              find.text('1 juegos completados'),
            );

            goBackInBrowserHistory();
            await pumpBrowserHistoryEvents(tester);
            expect(getWebPathname(), '/perfil/logros');
            expect(find.byType(AchievementGamesScreen), findsNothing);

            goBackInBrowserHistory();
            await pumpBrowserHistoryEvents(tester);
            expect(getWebPathname(), '/perfil');
            expect(find.byType(AchievementsScreen), findsNothing);

            // 3. EditProfileScreen + HallOfFameSelectorScreen -> Guardar sin saltar a Inicio
            await harness.tapWhenReady(
              tester,
              harness.findCorpusIcon(CorpusIconKind.settings),
            );
            await harness.pumpUntilFound(tester, find.byType(SettingsScreen));
            await pumpBrowserHistoryEvents(tester);

            await harness.tapWhenReady(tester, find.text('Cuenta'));
            await harness.pumpUntilFound(
              tester,
              find.byType(EditProfileScreen),
            );
            await pumpBrowserHistoryEvents(tester);

            final hofTitle = find.text('Hall of Fame (Toca para editar)');
            await tester.scrollUntilVisible(
              hofTitle,
              250,
              scrollable: find.byType(Scrollable).last,
            );
            await harness.settleFrames(tester, count: 6);

            final hofRow = find.byWidgetPredicate(
              (w) =>
                  w is Row &&
                  w.mainAxisAlignment == MainAxisAlignment.spaceBetween &&
                  w.children.length == 5,
            );
            final firstHofSlot = find
                .descendant(
                  of: hofRow,
                  matching: find.byType(GestureDetector),
                )
                .first;

            await harness.tapWhenReady(tester, firstHofSlot);
            await harness.pumpUntilFound(
              tester,
              find.byType(HallOfFameSelectorScreen),
            );
            await pumpBrowserHistoryEvents(tester);

            final selectorSearch = find.byWidgetPredicate(
              (w) =>
                  w is TextField &&
                  w.decoration?.hintText == 'Buscar juego...',
            );
            await tester.enterText(selectorSearch, 'Elden');
            await harness.settleFrames(tester, count: 4);

            await harness.tapWhenReady(
              tester,
              find.descendant(
                of: find.byType(GridView),
                matching: find.byType(GestureDetector),
              ).first,
            );
            await harness.pumpUntilGone(
              tester,
              find.byType(HallOfFameSelectorScreen),
            );
            await pumpBrowserHistoryEvents(tester);

            expect(
              SessionState.instance.currentTabIndex.value,
              4,
              reason:
                  'Tras fijar juego en HallOfFameSelectorScreen debe volver a EditProfile en Perfil (4)',
            );
            expect(find.byType(EditProfileScreen), findsOneWidget);
            expect(
              backend.tableRows('hall_of_fame').where(
                    (r) =>
                        r['pin_order'] == 1 &&
                        r['game_id'] == FakeSupabaseBackend.eldenRingId,
                  ),
              hasLength(1),
            );

            final xboxBadge = find.byKey(const ValueKey('xbox'));
            await tester.ensureVisible(xboxBadge);
            await harness.tapWhenReady(tester, xboxBadge);
            await harness.tapWhenReady(
              tester,
              find.text('Guardar Cambios'),
              useLast: true,
            );
            await harness.pumpUntilGone(tester, find.byType(EditProfileScreen));
            await pumpBrowserHistoryEvents(tester);

            expect(SessionState.instance.currentTabIndex.value, 4);
            expect(getWebPathname(), '/perfil');
            expect(find.byType(SettingsScreen), findsOneWidget);
          },
        );
      });
    });

    const coldDeepLinkTestName =
        'Web E2E — Deep link en frío /buscar/119133?style=persona5 y retorno al pulsar pestaña activa';
    testWidgets(coldDeepLinkTestName, (tester) async {
      await webRunner.runTracked(coldDeepLinkTestName, () async {
        web.window.history.replaceState(
          null,
          '',
          '/buscar/${FakeSupabaseBackend.eldenRingId}?style=persona5&utm_source=dropme',
        );

        await harness.run(
          tester,
          loggedIn: true,
          (backend) async {
            await harness.pumpUntilFound(
              tester,
              find.byType(GameDetailsScreen),
            );
            await pumpBrowserHistoryEvents(tester);

            expect(SessionState.instance.currentTabIndex.value, 1);
            expect(
              getWebPathname(),
              '/buscar/${FakeSupabaseBackend.eldenRingId}',
            );
            expect(web.window.location.search, contains('style=persona5'));
            expect(
              web.window.location.search,
              isNot(contains('utm_source')),
            );
            expect(find.text('Elden Ring'), findsWidgets);

            // Re-pulsar Explorar vuelve a la raíz de búsqueda conservando ?style=
            await harness.tapTab(tester, 'Explorar');
            await pumpBrowserHistoryEvents(tester);

            expect(find.byType(GameDetailsScreen), findsNothing);
            expect(find.byType(SearchScreen).hitTestable(), findsOneWidget);
            expect(getWebPathname(), '/buscar');
            expect(web.window.location.search, contains('style=persona5'));
          },
        );
      });
    });

    const brokenDeepLinkMobileTestName =
        'Web E2E — Deep link roto (/buscar/99999999) se recupera y navegación Web móvil (412x915)';
    testWidgets(brokenDeepLinkMobileTestName, (tester) async {
      await webRunner.runTracked(brokenDeepLinkMobileTestName, () async {
        web.window.history.replaceState(null, '', '/buscar/99999999');

        await harness.run(
          tester,
          viewportSize: CorpusTestHarness.mobileSize,
          floatingMobileNav: false,
          loggedIn: true,
          (backend) async {
            await pumpBrowserHistoryEvents(tester);

            expect(SessionState.instance.currentTabIndex.value, 1);
            expect(find.byType(GameDetailsScreen), findsNothing);
            expect(find.byType(SearchScreen).hitTestable(), findsOneWidget);
            expect(getWebPathname(), '/buscar');

            await harness.tapTab(tester, 'Inicio');
            await pumpBrowserHistoryEvents(tester);
            expect(getWebPathname(), '/inicio');

            await harness.tapTab(tester, 'Mis juegos');
            await pumpBrowserHistoryEvents(tester);
            expect(getWebPathname(), '/mis-juegos');

            await harness.tapTab(tester, 'Perfil');
            await pumpBrowserHistoryEvents(tester);
            expect(getWebPathname(), '/perfil');

            expect(tester.takeException(), isNull);
          },
        );
      });
    });

    const appearanceAndStashWebTestName =
        'Web E2E — Apariencia (ocultar .corpuspack en Web) e Importación Stash CSV en memoria (withData)';
    testWidgets(appearanceAndStashWebTestName, (tester) async {
      await webRunner.runTracked(appearanceAndStashWebTestName, () async {
        await harness.run(
          tester,
          loggedIn: true,
          (backend) async {
            await pumpBrowserHistoryEvents(tester);
            await openSettingsFromProfile(tester);

            // 1. AppearanceScreen en Web oculta botón de importar .corpuspack y cambia ThemeMode
            await harness.tapWhenReady(tester, find.text('Apariencia'));
            await harness.pumpUntilFound(tester, find.byType(AppearanceScreen));
            await pumpBrowserHistoryEvents(tester);

            expect(
              find.text('Importar addon (.corpuspack)'),
              findsNothing,
            );
            await tester.dragUntilVisible(
              find.text('Oscuro'),
              find.byType(ListView).last,
              const Offset(0, -250),
            );
            await harness.tapWhenReady(tester, find.text('Claro'));
            await harness.settleFrames(tester, count: 4);
            expect(themeNotifier.currentMode, ThemeMode.light);

            await harness.tapWhenReady(tester, find.text('Oscuro'));
            await harness.settleFrames(tester, count: 4);
            expect(themeNotifier.currentMode, ThemeMode.dark);

            goBackInBrowserHistory();
            await pumpBrowserHistoryEvents(tester);
            expect(find.byType(SettingsScreen), findsOneWidget);

            // 2. Integraciones -> Importar desde Stash con bytes en memoria (withData: kIsWeb)
            await harness.tapWhenReady(tester, find.text('Integraciones'));
            await harness.pumpUntilFound(
              tester,
              find.byType(IntegrationsScreen),
            );
            await pumpBrowserHistoryEvents(tester);

            const csvData =
                'title,status,rating,comment,platform\n'
                'Elden Ring,beaten,9.5,Obra maestra web,PC\n'
                'Hollow,playing,,En progreso web,PC\n'
                'Juego Inexistente XYZ 9999,wishlist,,Deseado web,PC\n';
            harness.enqueuePickedFile(
              name: 'stash_web.csv',
              bytes: Uint8List.fromList(utf8.encode(csvData)),
            );

            await harness.tapWhenReady(
              tester,
              find.text('Importar desde Stash'),
            );
            await harness.pumpUntilFound(
              tester,
              find.byType(ImportPreviewScreen),
            );
            await pumpBrowserHistoryEvents(tester);

            expect(find.text('Listos (1)'), findsOneWidget);
            expect(find.text('Dudas (1)'), findsOneWidget);
            expect(find.text('No encontrados (1)'), findsOneWidget);

            await harness.tapWhenReady(tester, find.text('Dudas (1)'));
            await harness.pumpUntilFound(tester, find.text('CSV: "Hollow"'));
            await harness.tapWhenReady(
              tester,
              find.textContaining('Hollow Knight (2017)'),
            );
            await harness.pumpUntilFound(tester, find.text('Listos (2)'));

            await harness.tapWhenReady(
              tester,
              find.text('Importar 2 juegos a mi biblioteca'),
            );
            await harness.pumpUntilFound(
              tester,
              find.text('¡Importación completada con éxito! (2 juegos)'),
            );
            await harness.pumpUntilGone(
              tester,
              find.byType(ImportPreviewScreen),
            );
            await pumpBrowserHistoryEvents(tester);

            expect(SessionState.instance.currentTabIndex.value, 4);
            expect(getWebPathname(), '/perfil');
            final savedIds = backend
                .tableRows('user_games')
                .where((ug) => ug['user_id'] == FakeSupabaseBackend.primaryUserId)
                .map((ug) => ug['game_id'])
                .toSet();
            expect(
              savedIds,
              containsAll(<int>[
                FakeSupabaseBackend.eldenRingId,
                FakeSupabaseBackend.hollowKnightId,
              ]),
            );
            expect(tester.takeException(), isNull);
          },
        );
      });
    });
  });
}
