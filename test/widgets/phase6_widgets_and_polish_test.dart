import 'package:corpus/state/session_state.dart';
import 'package:corpus/theme/corpus_theme_extension.dart';
import 'package:corpus/theme/style_pack.dart';
import 'package:corpus/widgets/corpus_icon_kind.dart';
import 'package:corpus/widgets/corpus_network_image.dart';
import 'package:corpus/widgets/corpus_tabler_icon.dart';
import 'package:corpus/widgets/corpus_user_avatar.dart';
import 'package:corpus/widgets/design/corpus_card.dart';
import 'package:corpus/widgets/design/corpus_search_field.dart';
import 'package:corpus/widgets/design/corpus_slider.dart';
import 'package:corpus/widgets/design/corpus_snackbar.dart';
import 'package:corpus/widgets/design/corpus_switch.dart';
import 'package:corpus/widgets/design/corpus_tabs.dart';
import 'package:corpus/widgets/design/corpus_text_field.dart';
import 'package:corpus/widgets/milestone_progress_bar.dart';
import 'package:corpus/widgets/p5r_dynamic_frame.dart';
import 'package:corpus/widgets/p5r_ransom_title.dart';
import 'package:corpus/widgets/typewriter_text.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  Widget wrap(Widget child, {StylePack? pack}) {
    final p = pack ?? StylePack.defaultPack();
    return MaterialApp(
      theme: ThemeData(
        colorScheme: ColorScheme.fromSeed(seedColor: p.seedColor),
        extensions: [CorpusThemeExtension.fromPack(p)],
      ),
      home: Scaffold(body: Center(child: child)),
    );
  }

  testWidgets(
    'CorpusTablerIcon applies direct ColorFilter without ColorFiltered wrapper and renders videogameAssetOff slash',
    (tester) async {
      await tester.pumpWidget(
        wrap(
          const Row(
            children: [
              CorpusTablerIcon(CorpusIconKind.search, color: Colors.amber),
              CorpusTablerIcon(CorpusIconKind.videogameAssetOff),
              CorpusTablerIcon(CorpusIconKind.deleteOutline),
              CorpusTablerIcon(CorpusIconKind.cancelOutlined),
              CorpusTablerIcon(CorpusIconKind.paletteOutlined),
              CorpusTablerIcon(CorpusIconKind.editOutlined),
            ],
          ),
        ),
      );

      expect(
        find.descendant(
          of: find.byType(CorpusTablerIcon),
          matching: find.byType(ColorFiltered),
        ),
        findsNothing,
      );
      expect(
        find.descendant(
          of: find.byWidgetPredicate(
            (w) =>
                w is CorpusTablerIcon &&
                w.kind == CorpusIconKind.videogameAssetOff,
          ),
          matching: find.byType(CustomPaint),
        ),
        findsWidgets,
      );
    },
  );

  testWidgets(
    'CorpusUserAvatar short-circuits empty/null URL without mounting CorpusNetworkImage',
    (tester) async {
      await tester.pumpWidget(
        wrap(
          const Column(
            children: [
              CorpusUserAvatar(url: null),
              CorpusUserAvatar(url: '   '),
            ],
          ),
        ),
      );
      expect(find.byType(CorpusNetworkImage), findsNothing);

      await tester.pumpWidget(
        wrap(const CorpusUserAvatar(url: 'https://example.com/avatar.png')),
      );
      expect(find.byType(CorpusNetworkImage), findsOneWidget);
    },
  );

  testWidgets('CorpusNetworkImage derives cacheHeight from finite height', (
    tester,
  ) async {
    await tester.pumpWidget(
      wrap(
        const CorpusNetworkImage(
          url: 'https://example.com/cover.jpg',
          height: 120,
          debugForceWebBranch: true,
        ),
      ),
    );

    final image = tester.widget<Image>(find.byType(Image));
    expect(image.image, isA<ResizeImage>());
    final resized = image.image as ResizeImage;
    expect(resized.height, isNotNull);
    expect(resized.width, isNull);
  });

  testWidgets(
    'TypewriterText and P5rRansomTitle handle emoji graphemes and empty text safely',
    (tester) async {
      await tester.pumpWidget(
        wrap(
          const Column(
            children: [
              TypewriterText(
                spans: [TextSpan(text: 'Hola 🎮🔥')],
                instant: true,
              ),
              P5rRansomTitle(text: '   '),
              P5rRansomTitle(text: 'Juego 🎮🔥', compact: true),
            ],
          ),
        ),
      );

      expect(tester.takeException(), isNull);
      expect(find.text('🎮'), findsWidgets);
      expect(find.text('🔥'), findsWidgets);
      expect(find.text('Hola 🎮🔥', findRichText: true), findsOneWidget);
    },
  );

  testWidgets(
    'P5rDynamicBackground cleans up shared periodic timer on dispose',
    (tester) async {
      final session = SessionState(enablePeriodicAnimations: true);
      await tester.pumpWidget(
        SessionScope(
          state: session,
          child: const MaterialApp(
            home: Scaffold(
              body: Column(
                children: [
                  SizedBox(
                    width: 60,
                    height: 30,
                    child: P5rDynamicBackground(backgroundColor: Colors.red),
                  ),
                  SizedBox(
                    width: 60,
                    height: 30,
                    child: P5rDynamicBackground(backgroundColor: Colors.blue),
                  ),
                ],
              ),
            ),
          ),
        ),
      );

      await tester.pump(kP5rFrameInterval);
      await tester.pumpWidget(const SizedBox.shrink());
      expect(tester.takeException(), isNull);
      session.dispose();
    },
  );

  testWidgets(
    'Design widgets handle edge cases (non-scrollable tabs, minLines, slider bounds, card ink, switch label tap, snackbar without messenger)',
    (tester) async {
      var switched = false;
      var cardTapped = false;

      await tester.pumpWidget(
        MaterialApp(
          theme: ThemeData(
            colorScheme: ColorScheme.fromSeed(
              seedColor: StylePack.defaultPack().seedColor,
            ),
            extensions: [CorpusThemeExtension.fromPack(StylePack.defaultPack())],
          ),
          home: SingleChildScrollView(
            child: Column(
              children: [
                CorpusTabs(
                  labels: const ['Uno', 'Dos'],
                  selectedIndex: 0,
                  isScrollable: false,
                  onChanged: (_) {},
                ),
                Material(
                  type: MaterialType.transparency,
                  child: Column(
                    children: [
                      const CorpusTextArea(minLines: 4, maxLines: 6),
                      CorpusSlider(
                        value: double.nan,
                        min: 5,
                        max: 5,
                        onChanged: (_) {},
                      ),
                      StatefulBuilder(
                        builder: (context, setLocalState) {
                          return CorpusSwitch(
                            value: switched,
                            label: 'Activar alerta',
                            onChanged: (v) =>
                                setLocalState(() => switched = v),
                          );
                        },
                      ),
                    ],
                  ),
                ),
                CorpusCard(
                  onTap: () => cardTapped = true,
                  child: const Text('Tarjeta'),
                ),
                const MilestoneProgressBar(
                  current: 1,
                  milestones: [
                    {'target': 0, 'xp': 10},
                    {'target': 5, 'xp': 50},
                  ],
                  color: Colors.blue,
                  backgroundColor: Colors.grey,
                ),
              ],
            ),
          ),
        ),
      );

      expect(tester.takeException(), isNull);

      final tf = tester.widget<TextField>(find.byType(TextField));
      expect(tf.minLines, 4);

      await tester.tap(find.text('Tarjeta'));
      expect(cardTapped, isTrue);

      await tester.tap(find.text('Activar alerta'));
      await tester.pump();
      expect(switched, isTrue);

      late BuildContext orphanContext;
      await tester.pumpWidget(
        Directionality(
          textDirection: TextDirection.ltr,
          child: Builder(
            builder: (context) {
              orphanContext = context;
              return const SizedBox.shrink();
            },
          ),
        ),
      );
      showCorpusSnackBar(orphanContext, message: 'Sin ScaffoldMessenger');
      expect(tester.takeException(), isNull);
    },
  );

  testWidgets('CorpusSearchField updates clear button and invokes onClear', (
    tester,
  ) async {
    final controller = TextEditingController();
    var cleared = false;

    await tester.pumpWidget(
      wrap(
        CorpusSearchField(
          controller: controller,
          hint: 'Buscar título...',
          onClear: () => cleared = true,
        ),
      ),
    );

    expect(find.byIcon(Icons.clear), findsNothing);
    expect(
      find.byWidgetPredicate(
        (w) => w is CorpusTablerIcon && w.kind == CorpusIconKind.clear,
      ),
      findsNothing,
    );

    await tester.enterText(find.byType(TextField), 'Metaphor');
    await tester.pump();

    final clearFinder = find.byWidgetPredicate(
      (w) => w is CorpusTablerIcon && w.kind == CorpusIconKind.clear,
    );
    expect(clearFinder, findsOneWidget);

    await tester.tap(clearFinder);
    await tester.pump();
    expect(controller.text, isEmpty);
    expect(cleared, isTrue);
    controller.dispose();
  });
}
