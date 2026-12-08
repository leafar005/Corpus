import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mocktail/mocktail.dart';
import 'package:corpus/repositories/activity_repository.dart';
import 'package:corpus/repositories/auth_repository.dart';
import 'package:corpus/repositories/notifications_repository.dart';
import 'package:corpus/repositories/review_repository.dart';
import 'package:corpus/repositories/social_repository.dart';
import 'package:corpus/screens/activity/activity_formatters.dart';
import 'package:corpus/screens/auth/login_screen.dart';
import 'package:corpus/screens/auth/register_screen.dart';
import 'package:corpus/screens/design/sections/design_navigation_section.dart';
import 'package:corpus/screens/design/sections/design_selection_section.dart';
import 'package:corpus/screens/main/main_screen_controller.dart';
import 'package:corpus/screens/my_games/widgets/group_form_dialog.dart';
import 'package:corpus/screens/social/friends_screen.dart';
import 'package:corpus/services/user_settings_service.dart';
import 'package:corpus/state/session_state.dart';
import 'package:corpus/theme/corpus_theme_extension.dart';
import 'package:corpus/widgets/guest_login_prompt.dart';

class _MockAuthRepository extends Mock implements AuthRepository {}

class _MockUserSettingsService extends Mock implements UserSettingsService {}

class _MockSocialRepository extends Mock implements SocialRepository {}

class _MockActivityRepository extends Mock implements ActivityRepository {}

class _MockNotificationsRepository extends Mock
    implements NotificationsRepository {}

Widget _wrapWithTheme(Widget child) {
  return MaterialApp(
    theme: ThemeData(extensions: const [CorpusThemeExtension()]),
    home: Scaffold(body: child),
  );
}

void main() {
  group('Phase 5 domain regression tests', () {
    test(
      'ActivityFormatters.displayName falls back on blank display_name and formatRelativeDate handles future timestamps (BUG-123)',
      () {
        expect(
          ActivityFormatters.displayName({
            'display_name': '   ',
            'username': 'player_one',
          }),
          'player_one',
        );
        expect(
          ActivityFormatters.displayName({'display_name': '', 'username': ''}),
          'Usuario',
        );

        final future = DateTime.now()
            .toUtc()
            .add(const Duration(minutes: 15))
            .toIso8601String();
        expect(ActivityFormatters.formatRelativeDate(future), 'hace un momento');
      },
    );

    test(
      'ReviewRepository.resolveEffectiveJournalDate prioritizes effective_date > played_until > played_from > created_at (BUG-62)',
      () {
        final effective = ReviewRepository.resolveEffectiveJournalDate({
          'effective_date': '2025-11-01T00:00:00Z',
          'played_until': '2025-10-01T00:00:00Z',
          'played_from': '2025-09-01T00:00:00Z',
          'created_at': '2025-08-01T00:00:00Z',
        });
        expect(effective, DateTime.utc(2025, 11, 1));

        final until = ReviewRepository.resolveEffectiveJournalDate({
          'played_until': '2025-10-02T00:00:00Z',
          'played_from': '2025-09-02T00:00:00Z',
          'created_at': '2025-08-02T00:00:00Z',
        });
        expect(until, DateTime.utc(2025, 10, 2));

        final from = ReviewRepository.resolveEffectiveJournalDate({
          'played_from': '2025-09-03T00:00:00Z',
          'created_at': '2025-08-03T00:00:00Z',
        });
        expect(from, DateTime.utc(2025, 9, 3));

        final created = ReviewRepository.resolveEffectiveJournalDate({
          'created_at': '2025-08-04T00:00:00Z',
        });
        expect(created, DateTime.utc(2025, 8, 4));
      },
    );

    testWidgets(
      'GroupFormDialog validates empty name and pops trimmed GroupFormResult cleanly (BUG-65)',
      (tester) async {
        GroupFormResult? result;
        await tester.pumpWidget(
          MaterialApp(
            home: Builder(
              builder: (context) => Scaffold(
                body: ElevatedButton(
                  onPressed: () async {
                    result = await showDialog<GroupFormResult>(
                      context: context,
                      builder: (_) => const GroupFormDialog(
                        title: 'Nueva colección',
                        confirmLabel: 'Crear',
                      ),
                    );
                  },
                  child: const Text('Abrir'),
                ),
              ),
            ),
          ),
        );

        await tester.tap(find.text('Abrir'));
        await tester.pumpAndSettle();

        await tester.tap(find.text('Crear'));
        await tester.pump();
        expect(find.text('El nombre es obligatorio'), findsOneWidget);
        expect(result, isNull);

        await tester.enterText(
          find.byType(TextFormField).first,
          '  JRPG Favoritos  ',
        );
        await tester.tap(find.text('Crear'));
        await tester.pumpAndSettle();

        expect(result, isNotNull);
        expect(result!.name, 'JRPG Favoritos');
        expect(result!.isRanked, isFalse);
      },
    );

    testWidgets(
      'LoginScreen & RegisterScreen validate client inputs and preserve leading/trailing password spaces (BUG-80)',
      (tester) async {
        final mockAuth = _MockAuthRepository();
        final mockSettings = _MockUserSettingsService();

        when(
          () => mockAuth.signInWithPassword(
            email: 'user@example.com',
            password: '  pass with spaces  ',
          ),
        ).thenAnswer((_) async {});
        when(() => mockSettings.setMainTabIndex(0)).thenAnswer((_) async {});

        await tester.pumpWidget(
          MaterialApp(
            theme: ThemeData(extensions: const [CorpusThemeExtension()]),
            home: LoginScreen(
              authRepository: mockAuth,
              settingsService: mockSettings,
            ),
          ),
        );

        await tester.enterText(find.byType(TextField).at(0), 'bad-email');
        await tester.enterText(find.byType(TextField).at(1), 'secret123');
        final loginBtn = find.widgetWithText(ElevatedButton, 'Iniciar sesión');
        await tester.ensureVisible(loginBtn);
        await tester.tap(loginBtn);
        await tester.pump();
        expect(
          find.text('Introduce un correo electrónico válido'),
          findsOneWidget,
        );
        verifyNever(
          () => mockAuth.signInWithPassword(
            email: any(named: 'email'),
            password: any(named: 'password'),
          ),
        );

        await tester.enterText(
          find.byType(TextField).at(0),
          '  user@example.com ',
        );
        await tester.enterText(
          find.byType(TextField).at(1),
          '  pass with spaces  ',
        );
        await tester.ensureVisible(loginBtn);
        await tester.tap(loginBtn);
        await tester.pumpAndSettle();

        verify(
          () => mockAuth.signInWithPassword(
            email: 'user@example.com',
            password: '  pass with spaces  ',
          ),
        ).called(1);
        verify(() => mockSettings.setMainTabIndex(0)).called(1);

        // RegisterScreen rejects <8 character password without calling repository
        await tester.pumpWidget(
          MaterialApp(
            key: UniqueKey(),
            theme: ThemeData(extensions: const [CorpusThemeExtension()]),
            home: RegisterScreen(
              authRepository: mockAuth,
              settingsService: mockSettings,
            ),
          ),
        );

        await tester.enterText(find.byType(TextField).at(0), 'alice');
        await tester.enterText(find.byType(TextField).at(1), 'a@b.com');
        await tester.enterText(find.byType(TextField).at(2), '1234567');
        final registerBtn = find.widgetWithText(ElevatedButton, 'Completar registro');
        await tester.ensureVisible(registerBtn);
        await tester.tap(registerBtn);
        await tester.pumpAndSettle();
        expect(
          find.text('La contraseña debe tener al menos 8 caracteres.'),
          findsOneWidget,
        );
      },
    );

    test(
      'MainScreenController uses FIFO bounded eviction and keeps activity badge at 0 on Activity tab (BUG-82)',
      () async {
        final social = _MockSocialRepository();
        final activity = _MockActivityRepository();
        final notif = _MockNotificationsRepository();
        final session = SessionState();
        var onActivityTab = false;
        void Function(Map<String, dynamic>)? capturedOnInsert;

        when(() => social.currentUserId).thenReturn('me');
        when(() => social.fetchPendingReceivedCount()).thenAnswer((_) async => 2);
        when(
          () => social.subscribePendingFriendRequests(
            userId: 'me',
            onNewPendingRequest: any(named: 'onNewPendingRequest'),
            onPendingChanged: any(named: 'onPendingChanged'),
            onReconnected: any(named: 'onReconnected'),
          ),
        ).thenReturn(() async {});

        when(() => activity.fetchUnreadActivityCount()).thenAnswer((_) async => 4);
        when(() => activity.markActivityRead()).thenAnswer((_) async {});
        when(
          () => activity.subscribeActivityFeedBadge(
            userId: 'me',
            onInsert: any(named: 'onInsert'),
            onReconnected: any(named: 'onReconnected'),
          ),
        ).thenAnswer((invocation) {
          capturedOnInsert =
              invocation.namedArguments[#onInsert]
                  as void Function(Map<String, dynamic>);
          return () async {};
        });

        when(() => notif.fetchUnreadCount()).thenAnswer((_) async => 1);
        when(
          () => notif.subscribeNotificationsBadge(
            userId: 'me',
            onChanged: any(named: 'onChanged'),
            onReconnected: any(named: 'onReconnected'),
          ),
        ).thenReturn(() async {});

        final controller = MainScreenController(
          isOnActivityTab: () => onActivityTab,
          socialRepo: social,
          activityRepo: activity,
          notificationsRepo: notif,
          sessionState: session,
        );
        controller.init();
        await Future<void>.delayed(Duration.zero);

        expect(session.unreadActivityCount.value, 4);
        session.unreadActivityCount.value = 0;

        // Emit 51 unique (user, game) pairs; FIFO retains entry 51 after evicting entry 1
        for (var i = 1; i <= 51; i++) {
          capturedOnInsert!.call({
            'user_id': 'u1',
            'game_id': i,
            'post_id': 'post-$i',
          });
        }
        expect(session.unreadActivityCount.value, 51);

        // Duplicate entry 51 must STILL be deduplicated (unlike full .clear())
        capturedOnInsert!.call({
          'user_id': 'u1',
          'game_id': 51,
          'post_id': 'post-51',
        });
        expect(session.unreadActivityCount.value, 51);

        // When user is currently on Activity tab, fetchInitialBadges must keep badge at 0
        onActivityTab = true;
        await controller.fetchInitialBadges();
        expect(session.unreadActivityCount.value, 0);

        controller.dispose();
        session.dispose();
      },
    );

    testWidgets(
      'FriendsScreen clamps initialIndex, shows retryable error state, shows guest prompt, and Design sections work (BUG-85, BUG-86, BUG-165)',
      (tester) async {
        final mockSocial = _MockSocialRepository();
        when(() => mockSocial.currentUserId).thenReturn('me');
        when(
          () => mockSocial.fetchReceivedRequests(),
        ).thenThrow(Exception('boom'));
        when(() => mockSocial.fetchSentRequests()).thenAnswer((_) async => []);
        when(() => mockSocial.fetchMyFriends()).thenAnswer((_) async => []);

        await tester.pumpWidget(
          MaterialApp(
            theme: ThemeData(extensions: const [CorpusThemeExtension()]),
            home: FriendsScreen(initialIndex: 99, repository: mockSocial),
          ),
        );
        await tester.pumpAndSettle();

        expect(find.text('No se pudieron cargar tus amigos.'), findsOneWidget);
        expect(find.text('Reintentar'), findsOneWidget);

        // Guest state renders GuestLoginPrompt
        when(() => mockSocial.currentUserId).thenReturn(null);
        await tester.pumpWidget(
          MaterialApp(
            theme: ThemeData(extensions: const [CorpusThemeExtension()]),
            home: FriendsScreen(repository: mockSocial),
          ),
        );
        await tester.pump();
        expect(find.byType(GuestLoginPrompt), findsOneWidget);

        // Design sections (BUG-165)
        await tester.pumpWidget(
          _wrapWithTheme(
            const SingleChildScrollView(
              child: Column(
                children: [DesignNavigationSection(), DesignSelectionSection()],
              ),
            ),
          ),
        );
        expect(find.text('Contenido 1'), findsOneWidget);
        expect(find.text('Contenu 1'), findsNothing);

        await tester.tap(find.text('Co-op'));
        await tester.pump();
        // Tapping Co-op toggles cleanly without errors
        expect(tester.takeException(), isNull);
      },
    );
  });
}
