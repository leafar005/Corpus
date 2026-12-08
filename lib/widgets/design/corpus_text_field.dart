import 'package:flutter/material.dart';
import 'package:corpus/widgets/corpus_tabler_icon.dart';
import 'package:corpus/widgets/corpus_icon_kind.dart';

import '../../theme/corpus_theme_extension.dart';

/// Themed text field that respects the active [StylePack].
class CorpusTextField extends StatelessWidget {
  final TextEditingController? controller;
  final String? label;
  final String? hint;
  final String? helperText;
  final String? errorText;
  final CorpusIconKind? prefixIcon;
  final CorpusIconKind? suffixIcon;
  final VoidCallback? onSuffixTap;
  final String? suffixTooltip;
  final bool obscureText;
  final bool enabled;
  final int? minLines;
  final int maxLines;
  final TextInputType? keyboardType;
  final TextInputAction? textInputAction;
  final ValueChanged<String>? onChanged;
  final ValueChanged<String>? onSubmitted;

  const CorpusTextField({
    super.key,
    this.controller,
    this.label,
    this.hint,
    this.helperText,
    this.errorText,
    this.prefixIcon,
    this.suffixIcon,
    this.onSuffixTap,
    this.suffixTooltip,
    this.obscureText = false,
    this.enabled = true,
    this.minLines,
    this.maxLines = 1,
    this.keyboardType,
    this.textInputAction,
    this.onChanged,
    this.onSubmitted,
  });

  @override
  Widget build(BuildContext context) {
    final ext = CorpusThemeExtension.of(context);
    final cs = Theme.of(context).colorScheme;
    final hasError = errorText != null && errorText!.isNotEmpty;
    final resolvedMinLines = minLines != null && minLines! > maxLines
        ? maxLines
        : minLines;

    return TextField(
      controller: controller,
      obscureText: obscureText,
      enabled: enabled,
      minLines: resolvedMinLines,
      maxLines: maxLines,
      keyboardType: keyboardType,
      textInputAction: textInputAction,
      onChanged: onChanged,
      onSubmitted: onSubmitted,
      style: TextStyle(color: cs.onSurface),
      cursorColor: cs.primary,
      decoration: InputDecoration(
        labelText: label,
        hintText: hint,
        helperText: helperText,
        errorText: hasError ? errorText : null,
        prefixIcon: prefixIcon != null ? CorpusTablerIcon(prefixIcon!) : null,
        suffixIcon: suffixIcon != null
            ? IconButton(
                icon: CorpusTablerIcon(suffixIcon!),
                tooltip: suffixTooltip,
                onPressed: enabled ? onSuffixTap : null,
              )
            : null,
        filled: true,
        fillColor: enabled
            ? cs.surface
            : cs.surfaceContainerHighest.withValues(alpha: 0.5),
        border: OutlineInputBorder(borderRadius: ext.radiusMedium),
        enabledBorder: OutlineInputBorder(
          borderRadius: ext.radiusMedium,
          borderSide: BorderSide(
            color: cs.outlineVariant.withValues(alpha: 0.6),
          ),
        ),
        focusedBorder: OutlineInputBorder(
          borderRadius: ext.radiusMedium,
          borderSide: BorderSide(color: cs.primary, width: 2),
        ),
        errorBorder: OutlineInputBorder(
          borderRadius: ext.radiusMedium,
          borderSide: BorderSide(color: cs.error),
        ),
        focusedErrorBorder: OutlineInputBorder(
          borderRadius: ext.radiusMedium,
          borderSide: BorderSide(color: cs.error, width: 2),
        ),
        disabledBorder: OutlineInputBorder(
          borderRadius: ext.radiusMedium,
          borderSide: BorderSide(
            color: cs.outlineVariant.withValues(alpha: 0.3),
          ),
        ),
      ),
    );
  }
}

/// Multiline variant with sensible defaults for review comments, etc.
class CorpusTextArea extends StatelessWidget {
  final TextEditingController? controller;
  final String? label;
  final String? hint;
  final int minLines;
  final int maxLines;
  final ValueChanged<String>? onChanged;

  const CorpusTextArea({
    super.key,
    this.controller,
    this.label,
    this.hint,
    this.minLines = 3,
    this.maxLines = 6,
    this.onChanged,
  });

  @override
  Widget build(BuildContext context) {
    return CorpusTextField(
      controller: controller,
      label: label,
      hint: hint,
      minLines: minLines,
      maxLines: maxLines,
      keyboardType: TextInputType.multiline,
      textInputAction: TextInputAction.newline,
      onChanged: onChanged,
    );
  }
}
