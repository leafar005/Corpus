import 'dart:async';
import 'dart:convert';
import 'dart:io';

import 'package:path/path.dart' as p;

Future<void> main(List<String> args) async {
  var target = 'integration_test/web_app_e2e_test.dart';
  var skipBuild = false;

  for (final arg in args) {
    if (arg == '--skip-build') {
      skipBuild = true;
    } else if (!arg.startsWith('-')) {
      target = arg;
    }
  }

  final outputDir = p.join('build', 'web_e2e');
  if (!skipBuild) {
    stdout.writeln('Building web E2E bundle from $target...');
    final flutterExe = Platform.isWindows ? 'flutter.bat' : 'flutter';
    final buildProcess = await Process.start(flutterExe, <String>[
      'build',
      'web',
      '--profile',
      '--no-web-resources-cdn',
      '--no-wasm-dry-run',
      '--no-tree-shake-icons',
      '-t',
      target,
      '-o',
      outputDir,
    ], mode: ProcessStartMode.inheritStdio);
    final buildExit = await buildProcess.exitCode;
    if (buildExit != 0) {
      stderr.writeln('flutter build web failed with exit code $buildExit.');
      exit(buildExit);
    }
  }

  final webRoot = Directory(outputDir);
  if (!webRoot.existsSync()) {
    stderr.writeln('Build directory does not exist: ${webRoot.path}');
    exit(2);
  }

  final reportCompleter = Completer<Map<String, dynamic>>();
  final server = await HttpServer.bind(InternetAddress.loopbackIPv4, 0);
  final port = server.port;
  stdout.writeln('Serving Web E2E bundle at http://127.0.0.1:$port/inicio');

  unawaited(
    server.forEach((HttpRequest request) async {
      try {
        final path = request.uri.path;
        if (request.method == 'POST' && path == '/__e2e_log__') {
          final body = await utf8.decoder.bind(request).join();
          for (final line in LineSplitter.split(body)) {
            stdout.writeln('[WEB] $line');
          }
          request.response
            ..statusCode = HttpStatus.ok
            ..headers.contentType = ContentType.json
            ..write('{"ok":true}');
          await request.response.close();
          return;
        }

        if (request.method == 'POST' && path == '/__e2e_report__') {
          final body = await utf8.decoder.bind(request).join();
          final decoded = jsonDecode(body);
          if (decoded is Map<String, dynamic> && !reportCompleter.isCompleted) {
            reportCompleter.complete(decoded);
          } else if (decoded is Map && !reportCompleter.isCompleted) {
            reportCompleter.complete(Map<String, dynamic>.from(decoded));
          }
          request.response
            ..statusCode = HttpStatus.ok
            ..headers.contentType = ContentType.json
            ..write('{"ok":true}');
          await request.response.close();
          return;
        }

        if (request.method != 'GET' && request.method != 'HEAD') {
          request.response.statusCode = HttpStatus.methodNotAllowed;
          await request.response.close();
          return;
        }

        var relative = path.startsWith('/') ? path.substring(1) : path;
        if (relative.isEmpty) {
          relative = 'index.html';
        }
        final rootPath = p.canonicalize(webRoot.path);
        var candidatePath = p.canonicalize(p.join(rootPath, relative));
        if (!p.isWithin(rootPath, candidatePath) && candidatePath != rootPath) {
          request.response.statusCode = HttpStatus.forbidden;
          await request.response.close();
          return;
        }

        var file = File(candidatePath);
        if (!file.existsSync()) {
          final hasExtension = p.extension(relative).isNotEmpty;
          if (!hasExtension) {
            file = File(p.join(rootPath, 'index.html'));
          }
        }

        if (!file.existsSync()) {
          request.response.statusCode = HttpStatus.notFound;
          await request.response.close();
          return;
        }

        request.response.statusCode = HttpStatus.ok;
        request.response.headers.contentType = _contentTypeFor(file.path);
        if (request.method == 'HEAD') {
          request.response.headers.contentLength = file.lengthSync();
          await request.response.close();
          return;
        }
        await request.response.addStream(file.openRead());
        await request.response.close();
      } catch (e) {
        try {
          request.response.statusCode = HttpStatus.internalServerError;
          request.response.write('Server error: $e');
          await request.response.close();
        } catch (_) {}
      }
    }),
  );

  final browserExe = _findBrowserExecutable();
  if (browserExe == null) {
    await server.close(force: true);
    stderr.writeln(
      'Could not find Microsoft Edge or Google Chrome executable.',
    );
    exit(2);
  }

  final userDataDir = await Directory.systemTemp.createTemp('corpus_web_e2e_');
  Process? browserProcess;
  try {
    stdout.writeln('Launching headless browser: $browserExe');
    browserProcess = await Process.start(browserExe, <String>[
      '--headless=new',
      '--disable-gpu',
      if (Platform.isLinux) ...<String>[
        '--no-sandbox',
        '--disable-dev-shm-usage',
      ],
      '--no-first-run',
      '--no-default-browser-check',
      '--disable-extensions',
      '--disable-background-timer-throttling',
      '--disable-renderer-backgrounding',
      '--disable-backgrounding-occluded-windows',
      '--user-data-dir=${userDataDir.path}',
      '--window-size=1400,1050',
      'http://127.0.0.1:$port/inicio',
    ]);

    unawaited(
      utf8.decoder
          .bind(browserProcess.stderr)
          .transform(const LineSplitter())
          .listen((line) {
            if (line.contains('INFO:CONSOLE') ||
                line.contains('DevTools listening')) {
              stdout.writeln('[BROWSER] $line');
            }
          })
          .asFuture<void>(),
    );

    final report = await reportCompleter.future.timeout(
      const Duration(seconds: 240),
    );

    final results = (report['results'] as List<dynamic>? ?? const <dynamic>[])
        .whereType<Map<dynamic, dynamic>>()
        .toList();

    stdout.writeln('\n=== Web E2E Results (${results.length} tests) ===');
    for (final item in results) {
      final name = item['name']?.toString() ?? '<unnamed>';
      final itemPassed = item['passed'] == true;
      final error = item['error']?.toString();
      if (itemPassed) {
        stdout.writeln('[PASS] $name');
      } else {
        stdout.writeln('[FAIL] $name');
        if (error != null && error.isNotEmpty) {
          stdout.writeln(error);
        }
      }
    }

    final allPassed = report['passed'] == true;
    stdout.writeln(allPassed ? '\nALL WEB E2E PASSED' : '\nWEB E2E FAILED');
    exitCode = allPassed ? 0 : 1;
  } on TimeoutException {
    stderr.writeln('Timed out after 240s waiting for /__e2e_report__.');
    exitCode = 1;
  } finally {
    if (browserProcess != null) {
      browserProcess.kill(ProcessSignal.sigkill);
      try {
        await browserProcess.exitCode.timeout(const Duration(seconds: 3));
      } catch (_) {}
    }
    await server.close(force: true);
    if (userDataDir.existsSync()) {
      try {
        await userDataDir.delete(recursive: true);
      } catch (_) {}
    }
  }
}

String? _findBrowserExecutable() {
  final env = Platform.environment;
  for (final envKey in const <String>['CHROME_EXECUTABLE', 'CHROME_BIN']) {
    final override = env[envKey]?.trim();
    if (override != null &&
        override.isNotEmpty &&
        File(override).existsSync()) {
      return override;
    }
  }

  final candidates = <String>[
    if (Platform.isWindows) ...<String>[
      if (env['PROGRAMFILES(X86)'] != null)
        p.join(
          env['PROGRAMFILES(X86)']!,
          'Microsoft',
          'Edge',
          'Application',
          'msedge.exe',
        ),
      if (env['PROGRAMFILES'] != null)
        p.join(
          env['PROGRAMFILES']!,
          'Microsoft',
          'Edge',
          'Application',
          'msedge.exe',
        ),
      if (env['LOCALAPPDATA'] != null)
        p.join(
          env['LOCALAPPDATA']!,
          'Microsoft',
          'Edge',
          'Application',
          'msedge.exe',
        ),
      if (env['PROGRAMFILES'] != null)
        p.join(
          env['PROGRAMFILES']!,
          'Google',
          'Chrome',
          'Application',
          'chrome.exe',
        ),
      if (env['PROGRAMFILES(X86)'] != null)
        p.join(
          env['PROGRAMFILES(X86)']!,
          'Google',
          'Chrome',
          'Application',
          'chrome.exe',
        ),
      if (env['LOCALAPPDATA'] != null)
        p.join(
          env['LOCALAPPDATA']!,
          'Google',
          'Chrome',
          'Application',
          'chrome.exe',
        ),
    ],
    if (Platform.isLinux) ...<String>[
      '/usr/bin/google-chrome-stable',
      '/usr/bin/google-chrome',
      '/opt/google/chrome/chrome',
      '/usr/bin/chromium-browser',
      '/usr/bin/chromium',
      '/snap/bin/chromium',
    ],
    if (Platform.isMacOS) ...<String>[
      '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
      '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
      '/Applications/Chromium.app/Contents/MacOS/Chromium',
    ],
  ];
  for (final candidate in candidates) {
    if (File(candidate).existsSync()) {
      return candidate;
    }
  }

  if (!Platform.isWindows) {
    for (final cmd in const <String>[
      'google-chrome-stable',
      'google-chrome',
      'chromium-browser',
      'chromium',
    ]) {
      final result = Process.runSync('which', <String>[cmd]);
      if (result.exitCode == 0) {
        final resolved = result.stdout
            .toString()
            .trim()
            .split('\n')
            .first
            .trim();
        if (resolved.isNotEmpty && File(resolved).existsSync()) {
          return resolved;
        }
      }
    }
  }

  return null;
}

ContentType _contentTypeFor(String filePath) {
  switch (p.extension(filePath).toLowerCase()) {
    case '.html':
      return ContentType.html;
    case '.js':
    case '.mjs':
      return ContentType('application', 'javascript', charset: 'utf-8');
    case '.wasm':
      return ContentType('application', 'wasm');
    case '.json':
      return ContentType.json;
    case '.css':
      return ContentType('text', 'css', charset: 'utf-8');
    case '.png':
      return ContentType('image', 'png');
    case '.jpg':
    case '.jpeg':
      return ContentType('image', 'jpeg');
    case '.svg':
      return ContentType('image', 'svg+xml', charset: 'utf-8');
    case '.ttf':
    case '.otf':
      return ContentType('font', 'ttf');
    case '.woff2':
      return ContentType('font', 'woff2');
    default:
      return ContentType.binary;
  }
}
