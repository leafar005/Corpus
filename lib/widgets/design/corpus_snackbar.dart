import 'package:flutter/material.dart';

import '../../theme/corpus_theme_extension.dart';

enum CorpusSnackBarVariant { info, success, error }

/// Shows a themed snackbar message.
void showCorpusSnackBar(
  BuildContext context, {
  required String message,
  CorpusSnackBarVariant variant = CorpusSnackBarVariant.info,
  Duration duration = const Duration(seconds: 3),
}) {
  final cs = Theme.of(context).colorScheme;
  final ext = CorpusThemeExtension.of(context);

  final (bg, fg) = switch (variant) {
    CorpusSnackBarVariant.success => (const Color(0xFF2E7D32), Colors.white),
    CorpusSnackBarVariant.error => (cs.error, cs.onError),
    CorpusSnackBarVariant.info => (cs.inverseSurface, cs.onInverseSurface),
  };

  final messenger = ScaffoldMessenger.maybeOf(context);
  if (messenger == null) return;

  messenger
    ..hideCurrentSnackBar()
    ..showSnackBar(
      SnackBar(
        content: Text(message, style: TextStyle(color: fg)),
        backgroundColor: bg,
        behavior: SnackBarBehavior.floating,
        shape: RoundedRectangleBorder(borderRadius: ext.radiusMedium),
        duration: duration,
      ),
    );
}
