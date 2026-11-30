import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:corpus/state/session_state.dart';
import 'package:corpus/theme/app_theme.dart';

void main() {
  group('ThemeNotifier (Estado del Tema Global)', () {
    setUp(() {
      SharedPreferences.setMockInitialValues({});
    });

    test(
      'Actualiza currentMode a ThemeMode.dark y emite evento de cambio',
      () async {
        final notifier = ThemeNotifier();
        await notifier.initialize();
        bool notified = false;
        notifier.addListener(() {
          notified = true;
        });

        await notifier.setTheme(ThemeMode.dark);

        expect(notifier.currentMode, ThemeMode.dark);
        expect(notified, isTrue);
      },
    );

    test(
      'Actualiza seedColor a Colors.green y emite evento de cambio',
      () async {
        final notifier = ThemeNotifier();
        await notifier.initialize();
        bool notified = false;
        notifier.addListener(() {
          notified = true;
        });

        await notifier.setColor(Colors.green);

        expect(notifier.seedColor.toARGB32(), Colors.green.toARGB32());
        expect(notified, isTrue);
      },
    );
  });

  group('SessionState & SessionScope (BUG-98 / ARQ-02)', () {
    setUp(() {
      SharedPreferences.setMockInitialValues({});
    });

    test('Incrementa libraryUpdate.value en +1 al llamar notifyLibraryUpdated()', () {
      final session = SessionState();
      addTearDown(session.dispose);
      final initialValue = session.libraryUpdate.value;
      int notifiedCount = 0;

      void listener() {
        notifiedCount++;
      }

      session.libraryUpdate.addListener(listener);
      session.notifyLibraryUpdated();

      expect(session.libraryUpdate.value, initialValue + 1);
      expect(notifiedCount, 1);

      session.libraryUpdate.removeListener(listener);
    });

    test('resetea scrollToTopFor y contadores de sesión', () {
      final session = SessionState();
      addTearDown(session.dispose);
      session.unreadActivityCount.value = 4;
      session.unreadFriendRequestsCount.value = 2;
      session.unreadNotificationsCount.value = 7;
      session.currentTabIndex.value = 3;
      for (final tab in CorpusTab.values) {
        session.scrollToTopFor(tab).value = tab.index + 5;
      }

      session.resetValuesToDefaults();

      expect(session.unreadActivityCount.value, 0);
      expect(session.unreadFriendRequestsCount.value, 0);
      expect(session.unreadNotificationsCount.value, 0);
      expect(session.currentTabIndex.value, 0);
      for (final tab in CorpusTab.values) {
        expect(session.scrollToTopFor(tab).value, 0);
      }
    });

    test('markStoriesViewedLocal evita notificaciones redundantes si no hay nuevos IDs', () {
      final session = SessionState();
      addTearDown(session.dispose);
      int notifyCount = 0;
      session.viewedStoryIds.addListener(() => notifyCount++);

      session.markStoriesViewedLocal(['s1', 's2']);
      expect(notifyCount, 1);
      expect(session.viewedStoryIds.value, {'s1', 's2'});

      // Re-adding already-seen IDs must not emit redundant notification
      session.markStoriesViewedLocal(['s1']);
      expect(notifyCount, 1);

      session.markStoriesViewedLocal(['s2', 's3']);
      expect(notifyCount, 2);
      expect(session.viewedStoryIds.value, {'s1', 's2', 's3'});
    });

    test('dispose marca isDisposed y es idempotente', () {
      final session = SessionState();
      expect(session.isDisposed, isFalse);

      session.dispose();
      expect(session.isDisposed, isTrue);

      expect(() => session.dispose(), returnsNormally);
    });

    test('mutadores tras dispose son no-op seguros', () {
      final session = SessionState()..dispose();
      expect(() {
        session.selectTab(CorpusTab.activity);
        session.notifyLibraryUpdated();
        session.markStoriesViewedLocal(['s-after-dispose']);
        session.triggerScrollToTop(CorpusTab.activity);
      }, returnsNormally);
    });

    test('SessionState.instance recrea una instancia viva si la actual fue eliminada', () {
      final disposed = SessionState()..dispose();
      SessionState.setCurrent(disposed);

      final recreated = SessionState.instance;
      expect(recreated.isDisposed, isFalse);
      expect(identical(recreated, disposed), isFalse);
      expect(() => recreated.notifyLibraryUpdated(), returnsNormally);
    });

    testWidgets('SessionScope.of(context) provee la instancia inyectada', (tester) async {
      final session = SessionState();
      addTearDown(session.dispose);
      SessionState? resolved;

      await tester.pumpWidget(
        SessionScope(
          state: session,
          child: Builder(
            builder: (context) {
              resolved = SessionScope.of(context);
              return const SizedBox.shrink();
            },
          ),
        ),
      );

      expect(resolved, same(session));
    });

    testWidgets(
      'SessionScope.of(context) hace fallback a instancia viva si el scope está disposed',
      (tester) async {
        final disposed = SessionState()..dispose();
        SessionState? resolved;

        await tester.pumpWidget(
          SessionScope(
            state: disposed,
            child: Builder(
              builder: (context) {
                resolved = SessionScope.of(context);
                return const SizedBox.shrink();
              },
            ),
          ),
        );

        expect(resolved, isNotNull);
        expect(resolved!.isDisposed, isFalse);
        expect(identical(resolved, disposed), isFalse);
      },
    );
  });
}
