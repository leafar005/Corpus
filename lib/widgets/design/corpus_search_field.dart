import 'package:flutter/material.dart';
import 'package:corpus/widgets/corpus_icon_kind.dart';
import 'package:corpus/widgets/corpus_tabler_icon.dart';

import '../../theme/corpus_theme_extension.dart';

/// Shared search bar matching Corpus's pill-rounded search styling.
class CorpusSearchField extends StatefulWidget {
  final TextEditingController? controller;
  final String hint;
  final ValueChanged<String>? onChanged;
  final ValueChanged<String>? onSubmitted;
  final VoidCallback? onClear;
  final bool? showClear;
  final bool isDense;
  final EdgeInsetsGeometry? contentPadding;
  final TextAlignVertical? textAlignVertical;
  final double iconSize;
  final double clearIconSize;
  final String? suffixText;

  const CorpusSearchField({
    super.key,
    this.controller,
    required this.hint,
    this.onChanged,
    this.onSubmitted,
    this.onClear,
    this.showClear,
    this.isDense = false,
    this.contentPadding,
    this.textAlignVertical,
    this.iconSize = 20,
    this.clearIconSize = 18,
    this.suffixText,
  });

  @override
  State<CorpusSearchField> createState() => _CorpusSearchFieldState();
}

class _CorpusSearchFieldState extends State<CorpusSearchField> {
  TextEditingController? _internalController;

  TextEditingController get _controller =>
      widget.controller ?? (_internalController ??= TextEditingController());

  @override
  void dispose() {
    _internalController?.dispose();
    super.dispose();
  }

  void _handleClear() {
    _controller.clear();
    if (widget.onClear != null) {
      widget.onClear!();
    } else {
      widget.onChanged?.call('');
    }
  }

  @override
  Widget build(BuildContext context) {
    final cs = Theme.of(context).colorScheme;
    final radiusMedium = CorpusThemeExtension.of(context).radiusMedium;
    final searchBorder = OutlineInputBorder(
      borderRadius: radiusMedium,
      borderSide: BorderSide.none,
    );

    return ValueListenableBuilder<TextEditingValue>(
      valueListenable: _controller,
      builder: (context, value, _) {
        final hasText = widget.showClear ?? value.text.isNotEmpty;
        return TextField(
          controller: _controller,
          textAlignVertical: widget.textAlignVertical,
          onChanged: widget.onChanged,
          onSubmitted: widget.onSubmitted,
          decoration: InputDecoration(
            hintText: widget.hint,
            prefixIcon: CorpusTablerIcon(
              CorpusIconKind.search,
              size: widget.iconSize,
            ),
            suffixIcon: hasText
                ? IconButton(
                    tooltip: 'Limpiar búsqueda',
                    icon: CorpusTablerIcon(
                      CorpusIconKind.clear,
                      size: widget.clearIconSize,
                    ),
                    onPressed: _handleClear,
                  )
                : null,
            suffixText: widget.suffixText,
            border: searchBorder,
            enabledBorder: searchBorder,
            focusedBorder: searchBorder,
            filled: true,
            fillColor: cs.surfaceContainerHighest,
            isDense: widget.isDense,
            contentPadding: widget.contentPadding,
          ),
        );
      },
    );
  }
}
