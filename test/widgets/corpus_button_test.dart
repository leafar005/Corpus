import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:corpus/widgets/design/corpus_button.dart';

void main() {
  Widget wrap(Widget child) {
    return MaterialApp(
      home: Scaffold(body: Center(child: child)),
    );
  }

  testWidgets('CorpusButton renders label and responds to tap', (tester) async {
    var tapped = false;
    await tester.pumpWidget(
      wrap(CorpusButton(label: 'Probar', onPressed: () => tapped = true)),
    );

    expect(find.text('Probar'), findsOneWidget);
    await tester.tap(find.text('Probar'));
    expect(tapped, isTrue);
  });

  testWidgets('CorpusButton soporta CorpusButtonVariant.destructive', (
    tester,
  ) async {
    var pressed = false;
    await tester.pumpWidget(
      wrap(
        CorpusButton(
          label: 'Eliminar',
          variant: CorpusButtonVariant.destructive,
          onPressed: () => pressed = true,
        ),
      ),
    );

    expect(find.text('Eliminar'), findsOneWidget);
    await tester.tap(find.text('Eliminar'));
    expect(pressed, isTrue);
  });
}
