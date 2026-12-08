import 'package:flutter/material.dart';
import 'package:corpus/widgets/corpus_icon_kind.dart';
import 'package:corpus/widgets/corpus_network_image.dart';
import 'package:corpus/widgets/corpus_tabler_icon.dart';

/// Avatar circular centralizado con caché de red y fallback consistente.
///
/// Si [url] es nula o está vacía, muestra directamente el icono de fallback
/// sin instanciar [CorpusNetworkImage].
class CorpusUserAvatar extends StatelessWidget {
  const CorpusUserAvatar({
    super.key,
    required this.url,
    this.radius = 20,
    this.backgroundColor,
    this.fallback,
    this.fallbackIconSize,
    this.fallbackIconColor,
    this.child,
  });

  final String? url;
  final double radius;
  final Color? backgroundColor;
  final Widget? fallback;
  final double? fallbackIconSize;
  final Color? fallbackIconColor;
  final Widget? child;

  @override
  Widget build(BuildContext context) {
    final cs = Theme.of(context).colorScheme;
    final trimmedUrl = url?.trim() ?? '';
    final hasUrl = trimmedUrl.isNotEmpty;
    final diameter = radius * 2;
    final resolvedBg = backgroundColor ?? cs.surfaceContainerHighest;

    final fallbackWidget =
        fallback ??
        Center(
          child: CorpusTablerIcon(
            CorpusIconKind.person,
            size: fallbackIconSize ?? radius,
            color: fallbackIconColor ?? cs.onSurfaceVariant,
          ),
        );

    return CircleAvatar(
      radius: radius,
      backgroundColor: resolvedBg,
      child: ClipOval(
        child: SizedBox(
          width: diameter,
          height: diameter,
          child:
              child ??
              (hasUrl
                  ? CorpusNetworkImage(
                      url: trimmedUrl,
                      width: diameter,
                      height: diameter,
                      fit: BoxFit.cover,
                      placeholder: fallbackWidget,
                    )
                  : fallbackWidget),
        ),
      ),
    );
  }
}
