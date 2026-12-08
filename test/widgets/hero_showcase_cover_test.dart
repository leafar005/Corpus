import 'dart:async';
import 'dart:convert';
import 'dart:io';
import 'dart:typed_data';

import 'package:corpus/screens/home/hero_showcase.dart';
import 'package:corpus/screens/home/widgets/hero_backdrop_carousel.dart';
import 'package:corpus/widgets/corpus_network_image.dart';
import 'package:corpus/widgets/typewriter_text.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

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

class _ControllableHttpController {
  final List<Uri> requestedUris = <Uri>[];
  final Map<String, Completer<void>> _gates = <String, Completer<void>>{};
  bool failAll = false;

  Completer<void> holdUriContaining(String fragment) {
    final completer = Completer<void>();
    _gates[fragment] = completer;
    return completer;
  }

  Future<void> waitGateFor(Uri uri) async {
    requestedUris.add(uri);
    for (final entry in _gates.entries) {
      if (uri.toString().contains(entry.key) && !entry.value.isCompleted) {
        await entry.value.future;
      }
    }
  }
}

class _ControllableImageHttpOverrides extends HttpOverrides {
  _ControllableImageHttpOverrides(this.controller);

  final _ControllableHttpController controller;

  @override
  HttpClient createHttpClient(SecurityContext? context) =>
      _ControllableHttpClient(controller);
}

class _ControllableHttpClient implements HttpClient {
  _ControllableHttpClient(this.controller);

  final _ControllableHttpController controller;

  @override
  bool autoUncompress = true;

  @override
  Duration? connectionTimeout;

  @override
  Duration idleTimeout = const Duration(seconds: 15);

  @override
  int? maxConnectionsPerHost;

  @override
  String? userAgent;

  Future<HttpClientRequest> _openUri(Uri url) async =>
      _ControllableHttpClientRequest(url, controller);

  @override
  Future<HttpClientRequest> getUrl(Uri url) => _openUri(url);

  @override
  Future<HttpClientRequest> openUrl(String method, Uri url) => _openUri(url);

  @override
  Future<HttpClientRequest> get(String host, int port, String path) =>
      _openUri(Uri(host: host, port: port, path: path));

  @override
  Future<HttpClientRequest> open(
    String method,
    String host,
    int port,
    String path,
  ) =>
      _openUri(Uri(host: host, port: port, path: path));

  @override
  Future<HttpClientRequest> delete(String host, int port, String path) =>
      _openUri(Uri(host: host, port: port, path: path));

  @override
  Future<HttpClientRequest> deleteUrl(Uri url) => _openUri(url);

  @override
  Future<HttpClientRequest> head(String host, int port, String path) =>
      _openUri(Uri(host: host, port: port, path: path));

  @override
  Future<HttpClientRequest> headUrl(Uri url) => _openUri(url);

  @override
  Future<HttpClientRequest> patch(String host, int port, String path) =>
      _openUri(Uri(host: host, port: port, path: path));

  @override
  Future<HttpClientRequest> patchUrl(Uri url) => _openUri(url);

  @override
  Future<HttpClientRequest> post(String host, int port, String path) =>
      _openUri(Uri(host: host, port: port, path: path));

  @override
  Future<HttpClientRequest> postUrl(Uri url) => _openUri(url);

  @override
  Future<HttpClientRequest> put(String host, int port, String path) =>
      _openUri(Uri(host: host, port: port, path: path));

  @override
  Future<HttpClientRequest> putUrl(Uri url) => _openUri(url);

  @override
  void addCredentials(
    Uri url,
    String realm,
    HttpClientCredentials credentials,
  ) {}

  @override
  void addProxyCredentials(
    String host,
    int port,
    String realm,
    HttpClientCredentials credentials,
  ) {}

  @override
  set authenticate(
    Future<bool> Function(Uri url, String scheme, String? realm)? f,
  ) {}

  @override
  set authenticateProxy(
    Future<bool> Function(
      String host,
      int port,
      String scheme,
      String? realm,
    )? f,
  ) {}

  @override
  set badCertificateCallback(
    bool Function(X509Certificate cert, String host, int port)? callback,
  ) {}

  @override
  void close({bool force = false}) {}

  @override
  set connectionFactory(
    Future<ConnectionTask<Socket>> Function(
      Uri url,
      String? proxyHost,
      int? proxyPort,
    )? f,
  ) {}

  @override
  set findProxy(String Function(Uri url)? f) {}

  @override
  set keyLog(Function(String line)? callback) {}
}

class _ControllableHttpClientRequest implements HttpClientRequest {
  _ControllableHttpClientRequest(this._uri, this._controller);

  final Uri _uri;
  final _ControllableHttpController _controller;

  @override
  bool bufferOutput = true;

  @override
  int contentLength = -1;

  @override
  Encoding encoding = utf8;

  @override
  bool followRedirects = true;

  @override
  int maxRedirects = 5;

  @override
  bool persistentConnection = true;

  @override
  void abort([Object? exception, StackTrace? stackTrace]) {}

  @override
  void add(List<int> data) {}

  @override
  void addError(Object error, [StackTrace? stackTrace]) {}

  @override
  Future<void> addStream(Stream<List<int>> stream) async {}

  @override
  Future<HttpClientResponse> close() async {
    await _controller.waitGateFor(_uri);
    return _ControllableHttpClientResponse(
      statusCode: _controller.failAll ? HttpStatus.notFound : HttpStatus.ok,
      bytes: _controller.failAll ? <int>[] : _kTransparentPng,
    );
  }

  @override
  HttpConnectionInfo? get connectionInfo => null;

  @override
  List<Cookie> get cookies => <Cookie>[];

  @override
  Future<HttpClientResponse> get done async => _ControllableHttpClientResponse(
    statusCode: _controller.failAll ? HttpStatus.notFound : HttpStatus.ok,
    bytes: _controller.failAll ? <int>[] : _kTransparentPng,
  );

  @override
  Future<void> flush() async {}

  @override
  HttpHeaders get headers => _FakeHttpHeaders();

  @override
  String get method => 'GET';

  @override
  Uri get uri => _uri;

  @override
  void write(Object? object) {}

  @override
  void writeAll(Iterable<dynamic> objects, [String separator = '']) {}

  @override
  void writeCharCode(int charCode) {}

  @override
  void writeln([Object? object = '']) {}
}

class _ControllableHttpClientResponse extends Stream<List<int>>
    implements HttpClientResponse {
  _ControllableHttpClientResponse({
    required this.statusCode,
    required this.bytes,
  });

  @override
  final int statusCode;
  final List<int> bytes;

  @override
  X509Certificate? get certificate => null;

  @override
  HttpClientResponseCompressionState get compressionState =>
      HttpClientResponseCompressionState.notCompressed;

  @override
  HttpConnectionInfo? get connectionInfo => null;

  @override
  int get contentLength => bytes.length;

  @override
  List<Cookie> get cookies => <Cookie>[];

  @override
  Future<Socket> detachSocket() =>
      throw UnsupportedError('detachSocket no soportado');

  @override
  HttpHeaders get headers => _FakeHttpHeaders();

  @override
  bool get isRedirect => false;

  @override
  StreamSubscription<List<int>> listen(
    void Function(List<int> event)? onData, {
    Function? onError,
    void Function()? onDone,
    bool? cancelOnError,
  }) {
    return Stream<List<int>>.fromIterable(<List<int>>[
      Uint8List.fromList(bytes),
    ]).listen(
      onData,
      onError: onError,
      onDone: onDone,
      cancelOnError: cancelOnError,
    );
  }

  @override
  bool get persistentConnection => false;

  @override
  String get reasonPhrase => statusCode == HttpStatus.ok ? 'OK' : 'Not Found';

  @override
  Future<HttpClientResponse> redirect([
    String? method,
    Uri? url,
    bool? followLoops,
  ]) async =>
      this;

  @override
  List<RedirectInfo> get redirects => <RedirectInfo>[];
}

class _FakeHttpHeaders implements HttpHeaders {
  @override
  bool chunkedTransferEncoding = false;

  @override
  int contentLength = -1;

  @override
  ContentType? contentType;

  @override
  DateTime? date;

  @override
  DateTime? expires;

  @override
  String? host;

  @override
  DateTime? ifModifiedSince;

  @override
  bool persistentConnection = false;

  @override
  int? port;

  @override
  List<String>? operator [](String name) => null;

  @override
  void add(String name, Object value, {bool preserveHeaderCase = false}) {}

  @override
  void clear() {}

  @override
  void forEach(void Function(String name, List<String> values) action) {}

  @override
  void noFolding(String name) {}

  @override
  void remove(String name, Object value) {}

  @override
  void removeAll(String name) {}

  @override
  void set(String name, Object value, {bool preserveHeaderCase = false}) {}

  @override
  String? value(String name) => null;
}

Map<String, dynamic> _playingGame({
  required int id,
  required String title,
  required String coverId,
}) {
  return <String, dynamic>{
    'id': id,
    'game_id': id,
    'games': <String, dynamic>{
      'igdb_id': id,
      'title': title,
      'cover_url':
          'https://images.igdb.com/igdb/image/upload/t_cover_big/$coverId.jpg',
    },
    'screenshots_list': <String>[],
  };
}

void main() {
  late _ControllableHttpController httpController;
  HttpOverrides? previousOverrides;

  setUp(() {
    PaintingBinding.instance.imageCache.clear();
    PaintingBinding.instance.imageCache.clearLiveImages();
    httpController = _ControllableHttpController();
    previousOverrides = HttpOverrides.current;
    HttpOverrides.global = _ControllableImageHttpOverrides(httpController);
  });

  tearDown(() {
    HttpOverrides.global = previousOverrides;
    PaintingBinding.instance.imageCache.clear();
    PaintingBinding.instance.imageCache.clearLiveImages();
  });

  testWidgets(
    'CorpusNetworkImage en modo web conserva width y height antes, durante error y tras decodificar',
    (tester) async {
      final gate = httpController.holdUriContaining('delayed_cover');

      await tester.pumpWidget(
        const MaterialApp(
          home: Scaffold(
            body: Align(
              alignment: Alignment.centerRight,
              child: CorpusNetworkImage(
                url: 'https://images.igdb.com/igdb/image/upload/t_cover_big_2x/delayed_cover.jpg',
                width: 240,
                height: 340,
                debugForceWebBranch: true,
              ),
            ),
          ),
        ),
      );

      // Frame inicial mientras frame == null y !wasSynchronouslyLoaded
      await tester.pump();
      expect(
        tester.getSize(find.byType(CorpusNetworkImage)),
        const Size(240, 340),
      );

      // Libera respuesta HTTP y decodifica
      gate.complete();
      await tester.pump();
      await tester.pump(const Duration(milliseconds: 50));
      expect(
        tester.getSize(find.byType(CorpusNetworkImage)),
        const Size(240, 340),
      );

      // Caso URL vacía y caso error HTTP
      httpController.failAll = true;
      await tester.pumpWidget(
        const MaterialApp(
          home: Scaffold(
            body: Row(
              children: [
                Expanded(
                  child: Align(
                    alignment: Alignment.centerRight,
                    child: CorpusNetworkImage(
                      key: Key('empty_url'),
                      url: '',
                      width: 240,
                      height: 340,
                      debugForceWebBranch: true,
                    ),
                  ),
                ),
                Expanded(
                  child: Align(
                    alignment: Alignment.centerRight,
                    child: CorpusNetworkImage(
                      key: Key('error_url'),
                      url: 'https://images.igdb.com/igdb/image/upload/t_cover_big_2x/missing.jpg',
                      width: 240,
                      height: 340,
                      debugForceWebBranch: true,
                    ),
                  ),
                ),
              ],
            ),
          ),
        ),
      );
      await tester.pumpAndSettle();

      expect(
        tester.getSize(find.byKey(const Key('empty_url'))),
        const Size(240, 340),
      );
      expect(
        tester.getSize(find.byKey(const Key('error_url'))),
        const Size(240, 340),
      );
    },
  );

  testWidgets(
    'HeroShowcase en desktop 1920x810 renderiza carátula de 240x340, usa t_cover_big_2x y FilterQuality.medium',
    (tester) async {
      await tester.binding.setSurfaceSize(const Size(1920, 810));
      addTearDown(() => tester.binding.setSurfaceSize(null));

      await tester.pumpWidget(
        MaterialApp(
          home: Scaffold(
            body: SizedBox(
              width: 1920,
              height: 810,
              child: HeroShowcase(
                playingGames: <Map<String, dynamic>>[
                  _playingGame(id: 1, title: 'DreadOut', coverId: 'co_dread'),
                ],
                userName: 'Rafa',
                enableAutoPlay: false,
                debugForceWebImage: true,
              ),
            ),
          ),
        ),
      );

      await tester.pump();
      await tester.pump(const Duration(milliseconds: 50));

      final coverWidget = tester.widget<CorpusNetworkImage>(
        find.byType(CorpusNetworkImage),
      );
      expect(coverWidget.width, 240.0);
      expect(coverWidget.height, 340.0);
      expect(
        coverWidget.url,
        'https://images.igdb.com/igdb/image/upload/t_cover_big_2x/co_dread.jpg',
      );
      expect(coverWidget.filterQuality, FilterQuality.medium);
      expect(coverWidget.cacheWidth, greaterThanOrEqualTo(528));
      expect(
        tester.getSize(find.byType(CorpusNetworkImage)),
        const Size(240, 340),
      );
    },
  );

  testWidgets(
    'HeroShowcase no desplaza horizontalmente la carátula durante la primera pasada con imágenes sin cachear',
    (tester) async {
      await tester.binding.setSurfaceSize(const Size(1920, 810));
      addTearDown(() => tester.binding.setSurfaceSize(null));

      final gate2 = httpController.holdUriContaining('co_second');
      final gate3 = httpController.holdUriContaining('co_third');

      await tester.pumpWidget(
        MaterialApp(
          home: Scaffold(
            body: SizedBox(
              width: 1920,
              height: 810,
              child: HeroShowcase(
                playingGames: <Map<String, dynamic>>[
                  _playingGame(id: 1, title: 'Juego 1', coverId: 'co_first'),
                  _playingGame(id: 2, title: 'Juego 2', coverId: 'co_second'),
                  _playingGame(id: 3, title: 'Juego 3', coverId: 'co_third'),
                ],
                userName: 'Rafa',
                enableAutoPlay: false,
                debugForceWebImage: true,
              ),
            ),
          ),
        ),
      );

      await tester.pumpAndSettle();

      final initialRect = tester.getRect(find.byType(CorpusNetworkImage));
      expect(initialRect.size, const Size(240, 340));

      // Tocar mitad derecha para pasar al Juego 2 (co_second sigue pendiente de descarga)
      await tester.tapAt(const Offset(1600, 405));
      for (var i = 0; i < 6; i++) {
        await tester.pump(const Duration(milliseconds: 50));
        final rects = find
            .byType(CorpusNetworkImage)
            .evaluate()
            .map((e) => tester.getRect(find.byWidget(e.widget)))
            .toList();
        expect(rects, isNotEmpty);
        for (final rect in rects) {
          expect(rect.left, closeTo(initialRect.left, 0.01));
          expect(rect.right, closeTo(initialRect.right, 0.01));
          expect(rect.size, const Size(240, 340));
        }
      }

      // Completa co_second y avanza al Juego 3 (co_third aún pendiente)
      gate2.complete();
      await tester.pumpAndSettle();

      await tester.tapAt(const Offset(1600, 405));
      for (var i = 0; i < 6; i++) {
        await tester.pump(const Duration(milliseconds: 50));
        final rects = find
            .byType(CorpusNetworkImage)
            .evaluate()
            .map((e) => tester.getRect(find.byWidget(e.widget)))
            .toList();
        expect(rects, isNotEmpty);
        for (final rect in rects) {
          expect(rect.left, closeTo(initialRect.left, 0.01));
          expect(rect.right, closeTo(initialRect.right, 0.01));
          expect(rect.size, const Size(240, 340));
        }
      }

      gate3.complete();
      await tester.pumpAndSettle();

      final finalRect = tester.getRect(find.byType(CorpusNetworkImage));
      expect(finalRect.left, closeTo(initialRect.left, 0.01));
      expect(finalRect.right, closeTo(initialRect.right, 0.01));
    },
  );

  testWidgets(
    'HeroShowcase aplica Theme.of(context).primaryColor al título del juego en TypewriterText',
    (tester) async {
      const expectedPrimary = Color(0xFFAB47BC);
      await tester.binding.setSurfaceSize(const Size(1280, 800));
      addTearDown(() => tester.binding.setSurfaceSize(null));

      await tester.pumpWidget(
        MaterialApp(
          theme: ThemeData.dark().copyWith(primaryColor: expectedPrimary),
          home: Scaffold(
            body: SizedBox(
              width: 1280,
              height: 800,
              child: HeroShowcase(
                playingGames: <Map<String, dynamic>>[
                  _playingGame(id: 1, title: 'DreadOut', coverId: 'co_dread'),
                ],
                userName: 'Rafa',
                enableAutoPlay: false,
                debugForceWebImage: true,
              ),
            ),
          ),
        ),
      );

      await tester.pumpAndSettle();

      final richTexts = tester.widgetList<RichText>(
        find.descendant(
          of: find.byType(HeroShowcase),
          matching: find.byType(RichText),
        ),
      );

      TextSpan? titleSpan;
      for (final richText in richTexts) {
        richText.text.visitChildren((span) {
          if (span is TextSpan && span.text == 'DreadOut') {
            titleSpan = span;
            return false;
          }
          return true;
        });
        if (titleSpan != null) break;
      }

      expect(titleSpan, isNotNull);
      expect(titleSpan!.style?.color, expectedPrimary);
    },
  );

  testWidgets(
    'TypewriterText recupera caracteres cuando un frame tarda más que baseCharDuration y completa borrado/escritura',
    (tester) async {
      await tester.pumpWidget(
        MaterialApp(
          home: Scaffold(
            body: TypewriterText(
              baseCharDuration: const Duration(milliseconds: 15),
              stopwatchFactory: () => _FakeStopwatch(120),
              spans: const <TextSpan>[TextSpan(text: 'Hola mundo!')],
            ),
          ),
        ),
      );

      // Con stopwatch simulando 120 ms tras un único timer de ~20 ms, avanza varios
      // caracteres en un solo tick en lugar de bloquearse a 1 carácter por frame.
      await tester.pump(const Duration(milliseconds: 25));

      final partialRich = tester.widget<RichText>(find.byType(RichText));
      final partialText = partialRich.text.toPlainText();
      expect(partialText.length, greaterThan(1));

      // Termina de escribir todo el texto
      await tester.pumpAndSettle();
      expect(
        tester.widget<RichText>(find.byType(RichText)).text.toPlainText(),
        'Hola mundo!',
      );

      // Cambia el texto para activar borrado hasta el prefijo común + reescritura
      await tester.pumpWidget(
        MaterialApp(
          home: Scaffold(
            body: TypewriterText(
              baseCharDuration: const Duration(milliseconds: 15),
              stopwatchFactory: () => _FakeStopwatch(120),
              spans: const <TextSpan>[TextSpan(text: 'Hola Corpus')],
            ),
          ),
        ),
      );

      await tester.pumpAndSettle();
      expect(
        tester.widget<RichText>(find.byType(RichText)).text.toPlainText(),
        'Hola Corpus',
      );
    },
  );

  testWidgets(
    'HeroBackdropCarousel elimina la capa previa cuando finaliza el crossfade',
    (tester) async {
      await tester.pumpWidget(
        MaterialApp(
          home: Scaffold(
            body: SizedBox(
              width: 800,
              height: 600,
              child: HeroBackdropCarousel(
                itemCount: 2,
                switchDuration: const Duration(seconds: 10),
                enableAutoPlay: false,
                enableTapNavigation: true,
                enableInitialFade: false,
                imageProviderBuilder: (index) => NetworkImage(
                  'https://images.igdb.com/igdb/image/upload/t_1080p/sc_$index.jpg',
                ),
                overlayBuilder: (_, _) => const SizedBox.shrink(),
              ),
            ),
          ),
        ),
      );

      await tester.pumpAndSettle();
      expect(find.byType(Image), findsOneWidget);

      // Tap en la mitad derecha para iniciar cambio manual (120 ms crossfade)
      await tester.tapAt(const Offset(650, 300));
      await tester.pump();
      expect(find.byType(Image), findsNWidgets(2));

      // Tras finalizar el crossfade, se desmonta la capa previa
      await tester.pump(const Duration(milliseconds: 150));
      await tester.pump();
      expect(find.byType(Image), findsOneWidget);
    },
  );

  testWidgets(
    'HeroBackdropCarousel mantiene el filtro oscuro (scrim) fijo a ancho completo durante todo el paneo',
    (tester) async {
      await tester.pumpWidget(
        MaterialApp(
          home: Scaffold(
            body: Center(
              child: SizedBox(
                width: 800,
                height: 600,
                child: HeroBackdropCarousel(
                  itemCount: 2,
                  switchDuration: const Duration(seconds: 10),
                  enableAutoPlay: false,
                  enableInitialFade: false,
                  imageProviderBuilder: (index) => NetworkImage(
                    'https://images.igdb.com/igdb/image/upload/t_1080p/sc_$index.jpg',
                  ),
                  overlayBuilder: (_, _) => const SizedBox.shrink(),
                ),
              ),
            ),
          ),
        ),
      );

      final scrimFinder = find.byKey(const ValueKey('hero_backdrop_scrim'));
      expect(scrimFinder, findsOneWidget);
      final initialRect = tester.getRect(scrimFinder);
      expect(initialRect.size, const Size(800, 600));

      // Mitad del paneo (5 s)
      await tester.pump(const Duration(seconds: 5));
      expect(tester.getRect(scrimFinder), initialRect);

      // Final del paneo (10 s)
      await tester.pump(const Duration(seconds: 5));
      expect(tester.getRect(scrimFinder), initialRect);
    },
  );
}

class _FakeStopwatch implements Stopwatch {
  _FakeStopwatch(this._elapsedMs);

  final int _elapsedMs;
  bool _running = false;

  @override
  Duration get elapsed => Duration(milliseconds: _elapsedMs);

  @override
  int get elapsedMilliseconds => _running ? _elapsedMs : 0;

  @override
  int get elapsedMicroseconds => elapsedMilliseconds * 1000;

  @override
  int get elapsedTicks => elapsedMilliseconds;

  @override
  int get frequency => 1000;

  @override
  bool get isRunning => _running;

  @override
  void reset() {}

  @override
  void start() => _running = true;

  @override
  void stop() => _running = false;
}
