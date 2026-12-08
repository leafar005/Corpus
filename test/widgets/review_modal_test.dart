import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:corpus/models/models.dart';
import 'package:corpus/screens/library/review_modal.dart';
import 'package:corpus/theme/corpus_theme_extension.dart';
import 'package:corpus/widgets/corpus_icon_kind.dart';
import 'package:corpus/widgets/corpus_tabler_icon.dart';
import 'package:cross_file/cross_file.dart';

import 'package:supabase_flutter/supabase_flutter.dart';
import 'package:shared_preferences/shared_preferences.dart';

Finder findCorpusIcon(CorpusIconKind kind) => find.byWidgetPredicate(
  (w) => w is CorpusTablerIcon && w.kind == kind,
);

void main() {
  setUpAll(() async {
    SharedPreferences.setMockInitialValues({});
    await Supabase.initialize(
      url: 'https://mock.supabase.co',
      publishableKey: 'mock-key',
    );
  });

  group('ReviewModal Widget Tests (Prioridad 4 - Modal de Reseñas)', () {
    testWidgets(
      'Al pulsar el chip "Wishlist", los sliders de nota, tiempo jugadas y fechas desaparecen al instante',
      (WidgetTester tester) async {
        await tester.pumpWidget(
          MaterialApp(
            theme: ThemeData(extensions: const [CorpusThemeExtension()]),
            home: Scaffold(
              body: Builder(
                builder: (context) => Center(
                  child: ElevatedButton(
                    onPressed: () {
                      ReviewModal.show(
                        context: context,
                        gameData: {'title': 'The Legend of Zelda'},
                        enrichedData: {},
                        currentRating: 9.0,
                        currentRatingGameplay: 0,
                        currentRatingNarrative: 0,
                        currentRatingSoundtrack: 0,
                        currentRatingVisuals: 0,
                        currentStatus: 'beaten',
                        inLibrary: true,
                        onSave:
                            ({
                              String? reviewId,
                              required double rating,
                              required double ratingGameplay,
                              required double ratingNarrative,
                              required double ratingSoundtrack,
                              required double ratingVisuals,
                              required String comment,
                              required String status,
                              required String completionType,
                              required bool isReplay,
                              required int? replayNumber,
                              required String? platform,
                              required double? playTimeHours,
                              required DateTime? playedFrom,
                              required DateTime? playedUntil,
                              required int? progressPercent,
                              required List<XFile> newImages,
                              required List<String> existingImages,
                              required List<String> partnerIds,
                              required DateTime? reviewDate,
                            }) async => true,
                      );
                    },
                    child: const Text('Abrir Modal'),
                  ),
                ),
              ),
            ),
          ),
        );

        // 1. Pulsar para abrir el modal
        await tester.tap(find.text('Abrir Modal'));
        await tester.pump();
        await tester.pump(const Duration(milliseconds: 500));

        // Verificar que aparece el título del modal y los campos de notas/extras porque status='beaten'
        expect(find.text('Añadir Reseña'), findsOneWidget);
        expect(find.text('Nota'), findsOneWidget);
        expect(find.text('Desglosar nota'), findsOneWidget);
        expect(find.text('Información Extra'), findsOneWidget);

        // 2. Volver al selector y pulsar "Wishlist"
        await tester.tap(findCorpusIcon(CorpusIconKind.arrowBack));
        await tester.pump();
        await tester.tap(find.text('Wishlist'));
        await tester.pump();
        await tester.pump(const Duration(milliseconds: 500));

        // 3. Verificar que los sliders de nota y los campos de tiempo/información extra han desaparecido
        expect(find.text('Nota'), findsNothing);
        expect(find.text('Desglosar nota'), findsNothing);
        expect(find.text('Información Extra'), findsNothing);

        // El estado seleccionado y el botón de guardar siguen presentes
        expect(find.text('Wishlist'), findsOneWidget);
        expect(find.text('Guardar'), findsOneWidget);

        // 4. Cambiar a "Terminado" y verificar que reaparecen
        await tester.tap(findCorpusIcon(CorpusIconKind.arrowBack));
        await tester.pump();
        await tester.tap(find.text('Terminado'));
        await tester.pump();
        await tester.pump(const Duration(milliseconds: 500));
        expect(find.text('Nota'), findsOneWidget);
        expect(find.text('Información Extra'), findsOneWidget);
      },
    );

    testWidgets(
      'Al pulsar "Jugando", se ocultan nota/reseña y la información extra queda visible',
      (WidgetTester tester) async {
        await tester.pumpWidget(
          MaterialApp(
            theme: ThemeData(extensions: const [CorpusThemeExtension()]),
            home: Scaffold(
              body: Builder(
                builder: (context) => Center(
                  child: ElevatedButton(
                    onPressed: () {
                      ReviewModal.show(
                        context: context,
                        gameData: {'title': 'Hollow Knight'},
                        enrichedData: {},
                        currentRating: 9.0,
                        currentRatingGameplay: 0,
                        currentRatingNarrative: 0,
                        currentRatingSoundtrack: 0,
                        currentRatingVisuals: 0,
                        currentStatus: 'beaten',
                        inLibrary: true,
                        onSave:
                            ({
                              String? reviewId,
                              required double rating,
                              required double ratingGameplay,
                              required double ratingNarrative,
                              required double ratingSoundtrack,
                              required double ratingVisuals,
                              required String comment,
                              required String status,
                              required String completionType,
                              required bool isReplay,
                              required int? replayNumber,
                              required String? platform,
                              required double? playTimeHours,
                              required DateTime? playedFrom,
                              required DateTime? playedUntil,
                              required int? progressPercent,
                              required List<XFile> newImages,
                              required List<String> existingImages,
                              required List<String> partnerIds,
                              required DateTime? reviewDate,
                            }) async => true,
                      );
                    },
                    child: const Text('Abrir Modal'),
                  ),
                ),
              ),
            ),
          ),
        );

        await tester.tap(find.text('Abrir Modal'));
        await tester.pump();
        await tester.pump(const Duration(milliseconds: 500));

        await tester.tap(findCorpusIcon(CorpusIconKind.arrowBack));
        await tester.pump();
        await tester.tap(find.text('Jugando'));
        await tester.pump();
        await tester.pump(const Duration(milliseconds: 500));

        expect(find.text('Nota'), findsNothing);
        expect(find.text('Desglosar nota'), findsNothing);
        expect(find.text('Reseña'), findsNothing);
        expect(find.text('Información Extra'), findsOneWidget);
        expect(find.text('Tiempo de juego (horas)'), findsOneWidget);
        expect(find.text('Guardar'), findsOneWidget);
      },
    );

    testWidgets(
      'Cambiar de Jugando a Terminado en reseña existente envía reviewDate actual al guardar',
      (WidgetTester tester) async {
        final weekAgo = DateTime.now().subtract(const Duration(days: 7));
        DateTime? capturedReviewDate;
        String? capturedStatus;
        String? capturedReviewId;

        await tester.pumpWidget(
          MaterialApp(
            theme: ThemeData(extensions: const [CorpusThemeExtension()]),
            home: Scaffold(
              body: Builder(
                builder: (context) => Center(
                  child: ElevatedButton(
                    onPressed: () {
                      ReviewModal.show(
                        context: context,
                        gameData: {'igdb_id': 100, 'title': 'Alan Wake 2'},
                        enrichedData: {},
                        existingReview: Review(
                          id: 'rev-playing-1',
                          userId: 'u1',
                          gameId: 100,
                          status: GameStatus.playing,
                          createdAt: weekAgo,
                        ),
                        currentRating: 0,
                        currentRatingGameplay: 0,
                        currentRatingNarrative: 0,
                        currentRatingSoundtrack: 0,
                        currentRatingVisuals: 0,
                        currentStatus: 'playing',
                        inLibrary: true,
                        onSave:
                            ({
                              String? reviewId,
                              required double rating,
                              required double ratingGameplay,
                              required double ratingNarrative,
                              required double ratingSoundtrack,
                              required double ratingVisuals,
                              required String comment,
                              required String status,
                              required String completionType,
                              required bool isReplay,
                              required int? replayNumber,
                              required String? platform,
                              required double? playTimeHours,
                              required DateTime? playedFrom,
                              required DateTime? playedUntil,
                              required int? progressPercent,
                              required List<XFile> newImages,
                              required List<String> existingImages,
                              required List<String> partnerIds,
                              required DateTime? reviewDate,
                            }) async {
                              capturedReviewId = reviewId;
                              capturedStatus = status;
                              capturedReviewDate = reviewDate;
                              return true;
                            },
                      );
                    },
                    child: const Text('Abrir Modal'),
                  ),
                ),
              ),
            ),
          ),
        );

        await tester.tap(find.text('Abrir Modal'));
        await tester.pumpAndSettle();

        final beforeTap = DateTime.now().subtract(const Duration(seconds: 1));
        await tester.tap(findCorpusIcon(CorpusIconKind.arrowBack));
        await tester.pumpAndSettle();
        await tester.tap(find.text('Terminado'));
        await tester.pumpAndSettle();

        await tester.tap(find.text('Guardar Reseña'));
        await tester.pumpAndSettle();

        expect(capturedReviewId, 'rev-playing-1');
        expect(capturedStatus, 'beaten');
        expect(capturedReviewDate, isNotNull);
        expect(capturedReviewDate!.isAfter(beforeTap), isTrue);
      },
    );

    testWidgets(
      'Editar comentario de reseña existente sin cambiar estado ni fecha envía reviewDate == null',
      (WidgetTester tester) async {
        final weekAgo = DateTime.now().subtract(const Duration(days: 7));
        DateTime? capturedReviewDate = DateTime(2000);
        String? capturedComment;

        await tester.pumpWidget(
          MaterialApp(
            theme: ThemeData(extensions: const [CorpusThemeExtension()]),
            home: Scaffold(
              body: Builder(
                builder: (context) => Center(
                  child: ElevatedButton(
                    onPressed: () {
                      ReviewModal.show(
                        context: context,
                        gameData: {'igdb_id': 100, 'title': 'Alan Wake 2'},
                        enrichedData: {},
                        existingReview: Review(
                          id: 'rev-beaten-1',
                          userId: 'u1',
                          gameId: 100,
                          status: GameStatus.beaten,
                          rating: 9.0,
                          comment: 'Texto original',
                          createdAt: weekAgo,
                        ),
                        currentRating: 9.0,
                        currentRatingGameplay: 0,
                        currentRatingNarrative: 0,
                        currentRatingSoundtrack: 0,
                        currentRatingVisuals: 0,
                        currentStatus: 'beaten',
                        inLibrary: true,
                        onSave:
                            ({
                              String? reviewId,
                              required double rating,
                              required double ratingGameplay,
                              required double ratingNarrative,
                              required double ratingSoundtrack,
                              required double ratingVisuals,
                              required String comment,
                              required String status,
                              required String completionType,
                              required bool isReplay,
                              required int? replayNumber,
                              required String? platform,
                              required double? playTimeHours,
                              required DateTime? playedFrom,
                              required DateTime? playedUntil,
                              required int? progressPercent,
                              required List<XFile> newImages,
                              required List<String> existingImages,
                              required List<String> partnerIds,
                              required DateTime? reviewDate,
                            }) async {
                              capturedComment = comment;
                              capturedReviewDate = reviewDate;
                              return true;
                            },
                      );
                    },
                    child: const Text('Abrir Modal'),
                  ),
                ),
              ),
            ),
          ),
        );

        await tester.tap(find.text('Abrir Modal'));
        await tester.pumpAndSettle();

        final commentField = find.byWidgetPredicate(
          (w) =>
              w is TextField &&
              w.decoration?.hintText == '¿Qué te pareció el juego?',
        );
        await tester.enterText(commentField, 'Texto editado sin erratas');
        await tester.pump();

        await tester.tap(find.text('Guardar Reseña'));
        await tester.pumpAndSettle();

        expect(capturedComment, 'Texto editado sin erratas');
        expect(capturedReviewDate, isNull);
      },
    );

    testWidgets(
      'Elegir fecha manualmente en el calendario antes de cambiar estado conserva la fecha elegida',
      (WidgetTester tester) async {
        final initialDate = DateTime(2026, 11, 20);
        DateTime? capturedReviewDate;

        await tester.pumpWidget(
          MaterialApp(
            theme: ThemeData(extensions: const [CorpusThemeExtension()]),
            home: Scaffold(
              body: Builder(
                builder: (context) => Center(
                  child: ElevatedButton(
                    onPressed: () {
                      ReviewModal.show(
                        context: context,
                        gameData: {'igdb_id': 100, 'title': 'Alan Wake 2'},
                        enrichedData: {},
                        existingReview: Review(
                          id: 'rev-playing-2',
                          userId: 'u1',
                          gameId: 100,
                          status: GameStatus.playing,
                          createdAt: initialDate,
                        ),
                        currentRating: 0,
                        currentRatingGameplay: 0,
                        currentRatingNarrative: 0,
                        currentRatingSoundtrack: 0,
                        currentRatingVisuals: 0,
                        currentStatus: 'playing',
                        inLibrary: true,
                        onSave:
                            ({
                              String? reviewId,
                              required double rating,
                              required double ratingGameplay,
                              required double ratingNarrative,
                              required double ratingSoundtrack,
                              required double ratingVisuals,
                              required String comment,
                              required String status,
                              required String completionType,
                              required bool isReplay,
                              required int? replayNumber,
                              required String? platform,
                              required double? playTimeHours,
                              required DateTime? playedFrom,
                              required DateTime? playedUntil,
                              required int? progressPercent,
                              required List<XFile> newImages,
                              required List<String> existingImages,
                              required List<String> partnerIds,
                              required DateTime? reviewDate,
                            }) async {
                              capturedReviewDate = reviewDate;
                              return true;
                            },
                      );
                    },
                    child: const Text('Abrir Modal'),
                  ),
                ),
              ),
            ),
          ),
        );

        await tester.tap(find.text('Abrir Modal'));
        await tester.pumpAndSettle();

        await tester.tap(findCorpusIcon(CorpusIconKind.editCalendar));
        await tester.pumpAndSettle();
        await tester.tap(find.text('15'));
        await tester.pump();
        await tester.tap(find.text('OK'));
        await tester.pumpAndSettle();

        await tester.tap(findCorpusIcon(CorpusIconKind.arrowBack));
        await tester.pumpAndSettle();
        await tester.tap(find.text('Terminado'));
        await tester.pumpAndSettle();

        await tester.tap(find.text('Guardar Reseña'));
        await tester.pumpAndSettle();

        expect(capturedReviewDate, DateTime(2026, 11, 15));
      },
    );
  });
}
