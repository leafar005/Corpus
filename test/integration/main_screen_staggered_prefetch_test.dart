import 'dart:async';

import 'package:corpus/screens/activity/activity_screen.dart';
import 'package:corpus/screens/home/home_screen.dart';
import 'package:corpus/screens/library/search_screen.dart';
import 'package:corpus/screens/my_games/my_games_screen.dart';
import 'package:corpus/screens/profile/profile_screen.dart';
import 'package:corpus/state/session_state.dart';
import 'package:flutter_test/flutter_test.dart';

import 'helpers/fake_supabase_backend.dart';
import 'helpers/integration_test_harness.dart';

void main() {
  late CorpusTestHarness harness;

  setUp(() {
    harness = CorpusTestHarness();
  });

  group('MainScreen precarga escalonada de pestañas', () {
    testWidgets(
      'No precarga ninguna pestaña mientras Inicio sigue cargando, y tras terminar precarga Actividad → Perfil → Explorar → Mis juegos',
      (tester) async {
        final igdbCompleter = Completer<void>();
        final seededBackend = FakeSupabaseBackend(seedSocialData: true)
          ..igdbProxyGate = igdbCompleter.future;

        await harness.run(
          tester,
          (backend) async {
            // Mientras Inicio no termine su carga inicial (Fase 2 retenida),
            // ninguna otra pestaña debe montarse ni siquiera en Offstage.
            await tester.pump(const Duration(seconds: 2));

            expect(
              find.byType(HomeScreen, skipOffstage: false),
              findsOneWidget,
            );
            expect(
              find.byType(ActivityScreen, skipOffstage: false),
              findsNothing,
            );
            expect(
              find.byType(ProfileScreen, skipOffstage: false),
              findsNothing,
            );
            expect(
              find.byType(SearchScreen, skipOffstage: false),
              findsNothing,
            );
            expect(
              find.byType(MyGamesScreen, skipOffstage: false),
              findsNothing,
            );

            // Liberar la carga de Inicio.
            backend.igdbProxyGate = null;
            igdbCompleter.complete();
            await tester.pump(const Duration(milliseconds: 100));

            // Justo al terminar Inicio aún no debe haberse montado ninguna otra
            // pestaña porque el primer intervalo de 450 ms está en curso.
            expect(
              find.byType(ActivityScreen, skipOffstage: false),
              findsNothing,
            );
            expect(
              find.byType(ProfileScreen, skipOffstage: false),
              findsNothing,
            );
            expect(
              find.byType(SearchScreen, skipOffstage: false),
              findsNothing,
            );
            expect(
              find.byType(MyGamesScreen, skipOffstage: false),
              findsNothing,
            );

            // Paso 1: Actividad.
            await tester.pump(const Duration(milliseconds: 450));
            await tester.pump(const Duration(milliseconds: 20));
            expect(
              find.byType(ActivityScreen, skipOffstage: false),
              findsOneWidget,
            );
            expect(
              find.byType(ActivityScreen, skipOffstage: true),
              findsNothing,
            );
            expect(
              find.byType(ProfileScreen, skipOffstage: false),
              findsNothing,
            );
            expect(
              find.byType(SearchScreen, skipOffstage: false),
              findsNothing,
            );
            expect(
              find.byType(MyGamesScreen, skipOffstage: false),
              findsNothing,
            );

            // Paso 2: Perfil.
            await tester.pump(const Duration(milliseconds: 450));
            await tester.pump(const Duration(milliseconds: 20));
            expect(
              find.byType(ProfileScreen, skipOffstage: false),
              findsOneWidget,
            );
            expect(
              find.byType(SearchScreen, skipOffstage: false),
              findsNothing,
            );
            expect(
              find.byType(MyGamesScreen, skipOffstage: false),
              findsNothing,
            );

            // Paso 3: Explorar.
            await tester.pump(const Duration(milliseconds: 450));
            await tester.pump(const Duration(milliseconds: 20));
            expect(
              find.byType(SearchScreen, skipOffstage: false),
              findsOneWidget,
            );
            expect(
              find.byType(MyGamesScreen, skipOffstage: false),
              findsNothing,
            );

            // Paso 4: Mis juegos.
            await tester.pump(const Duration(milliseconds: 450));
            await tester.pump(const Duration(milliseconds: 20));
            expect(
              find.byType(MyGamesScreen, skipOffstage: false),
              findsOneWidget,
            );
          },
          customBackend: seededBackend,
          loggedIn: true,
        );
      },
    );

    testWidgets(
      'Precargar Actividad en segundo plano mantiene intacto el badge de posts sin leer hasta entrar en la pestaña',
      (tester) async {
        final seededBackend = FakeSupabaseBackend(seedSocialData: true);
        seededBackend.setLastActivityReadAt(
          FakeSupabaseBackend.primaryUserId,
          DateTime.now().toUtc().subtract(const Duration(hours: 2)),
        );
        seededBackend.seedRecentFriendActivity(
          userId: FakeSupabaseBackend.friendUserId,
          gameId: FakeSupabaseBackend.eldenRingId,
          comment: 'Post sin leer precargado',
          age: const Duration(minutes: 20),
        );
        seededBackend.seedRecentFriendActivity(
          userId: FakeSupabaseBackend.friendUserId,
          gameId: FakeSupabaseBackend.witcher3Id,
          comment: 'Segundo post sin leer',
          age: const Duration(minutes: 10),
        );

        await harness.run(
          tester,
          (backend) async {
            for (var i = 0; i < 6; i++) {
              await tester.pump(const Duration(milliseconds: 450));
            }
            await harness.settleFrames(tester, count: 6);

            expect(find.byType(HomeScreen, skipOffstage: false), findsOneWidget);
            expect(
              find.byType(ActivityScreen, skipOffstage: false),
              findsOneWidget,
            );
            expect(
              find.byType(ProfileScreen, skipOffstage: false),
              findsOneWidget,
            );
            expect(
              find.byType(SearchScreen, skipOffstage: false),
              findsOneWidget,
            );
            expect(
              find.byType(MyGamesScreen, skipOffstage: false),
              findsOneWidget,
            );

            // El badge de Actividad sin leer debe seguir mostrando 2 posts y no
            // haber llamado a mark_activity_read en el servidor.
            expect(SessionState.instance.unreadActivityCount.value, 2);
            expect(
              backend.requestedPaths.any(
                (p) => p.contains('mark_activity_read'),
              ),
              isFalse,
            );

            // Al entrar en Actividad, el badge se limpia y el contenido ya está listo.
            await harness.tapTab(tester, 'Actividad');
            expect(SessionState.instance.unreadActivityCount.value, 0);
            expect(
              backend.requestedPaths.any(
                (p) => p.contains('mark_activity_read'),
              ),
              isTrue,
            );
            expect(
              find.textContaining('Post sin leer precargado', findRichText: true),
              findsWidgets,
            );
          },
          customBackend: seededBackend,
          loggedIn: true,
        );
      },
    );
  });
}
