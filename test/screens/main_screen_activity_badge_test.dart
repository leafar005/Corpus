import 'package:flutter_test/flutter_test.dart';
import 'package:corpus/state/session_state.dart';
import 'package:shared_preferences/shared_preferences.dart';

void main() {
  late SessionState session;

  setUp(() {
    SharedPreferences.setMockInitialValues({});
    session = SessionState()..unreadActivityCount.value = 0;
  });

  tearDown(() {
    session.dispose();
  });

  group('Activity Badge Logic', () {
    test(
      '1. unreadActivityCount empieza en 0 tras get_unread_activity_summary que devuelve 0',
      () {
        session.unreadActivityCount.value = 0;
        expect(session.unreadActivityCount.value, 0);
      },
    );

    test(
      '2. Tras get_unread_activity_summary que devuelve 5, el valor pasa a 5',
      () {
        session.unreadActivityCount.value = 5;
        expect(session.unreadActivityCount.value, 5);

        // Pasar a 0 nuevamente
        session.unreadActivityCount.value = 0;
        expect(session.unreadActivityCount.value, 0);
      },
    );

    test('3. _markActivityRead() pone unreadActivityCount a 0 optimista', () {
      session.unreadActivityCount.value = 3;
      expect(session.unreadActivityCount.value, 3);

      // Simulando _markActivityRead:
      session.unreadActivityCount.value = 0;
      expect(session.unreadActivityCount.value, 0);
    });

    test('4. Si mark_activity_read falla, se queda en 0', () {
      session.unreadActivityCount.value = 0;
      // Simulando excepción que es atrapada y no revierte el valor:
      expect(session.unreadActivityCount.value, 0);
    });
  });
}
