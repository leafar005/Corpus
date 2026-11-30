import 'dart:convert';

import 'package:corpus/utils/web_js.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:integration_test/integration_test.dart';
import 'package:web/web.dart' as web;

import '../../test/integration/helpers/integration_test_harness.dart';

/// Coordinador compartido para suites E2E Web ejecutadas en navegador real
/// mediante `tool/run_web_e2e.dart`.
class WebE2eRunner {
  WebE2eRunner._(this.binding);

  factory WebE2eRunner.ensureInitialized() {
    configureWebUrlStrategy();
    final binding = IntegrationTestWidgetsFlutterBinding.ensureInitialized();
    binding.framePolicy = LiveTestWidgetsFlutterBindingFramePolicy.onlyPumps;
    binding.testTextInput.register();
    return WebE2eRunner._(binding);
  }

  final IntegrationTestWidgetsFlutterBinding binding;
  final List<Map<String, Object?>> recordedResults = <Map<String, Object?>>[];

  Future<void> log(String message) async {
    try {
      await http
          .post(
            Uri.parse('${web.window.location.origin}/__e2e_log__'),
            body: message,
          )
          .timeout(const Duration(seconds: 2));
    } catch (_) {}
  }

  Future<void> runTracked(
    String name,
    Future<void> Function() body,
  ) async {
    await log('START: $name');
    try {
      await body();
      recordedResults.add(<String, Object?>{
        'name': name,
        'passed': true,
      });
      await log('PASS: $name');
    } catch (error, stackTrace) {
      final details = '$error\n$stackTrace';
      recordedResults.add(<String, Object?>{
        'name': name,
        'passed': false,
        'error': details,
      });
      await log('FAIL: $name -> $error');
      rethrow;
    }
  }

  Future<void> sendReport() async {
    final allPassed = recordedResults.every((r) => r['passed'] == true);
    try {
      await http
          .post(
            Uri.parse('${web.window.location.origin}/__e2e_report__'),
            headers: const <String, String>{'content-type': 'application/json'},
            body: jsonEncode(<String, Object?>{
              'passed': allPassed,
              'results': recordedResults,
            }),
          )
          .timeout(const Duration(seconds: 5));
    } catch (_) {}
  }

  /// Espera un pequeño intervalo real de reloj para que se completen los eventos
  /// asíncronos del navegador (`popstate`, `history`, etc.) y bombea varios frames.
  Future<void> pumpBrowserHistoryEvents(
    WidgetTester tester,
    CorpusTestHarness harness,
  ) async {
    await Future<void>.delayed(const Duration(milliseconds: 300));
    await harness.settleFrames(tester, count: 8);
  }
}
