import 'package:flutter/material.dart';
import 'package:corpus/widgets/corpus_icon_kind.dart';

import '../../../widgets/design/corpus_button.dart';
import '../../../widgets/design/corpus_icon_button.dart';
import '../../../widgets/design/corpus_section.dart';
import '../../../widgets/design/corpus_snackbar.dart';

class DesignButtonsSection extends StatelessWidget {
  const DesignButtonsSection({super.key});

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        CorpusSection(
          title: 'Variantes',
          subtitle: 'Primary, secondary, outline, ghost, accent y destructive.',
          child: Wrap(
            spacing: 12,
            runSpacing: 12,
            children: [
              CorpusButton(
                label: 'Primary',
                icon: CorpusIconKind.playArrowRounded,
                onPressed: () => showCorpusSnackBar(
                  context,
                  message: 'Acción Primary ejecutada',
                ),
              ),
              CorpusButton(
                label: 'Secondary',
                variant: CorpusButtonVariant.secondary,
                onPressed: () => showCorpusSnackBar(
                  context,
                  message: 'Acción Secondary ejecutada',
                ),
              ),
              CorpusButton(
                label: 'Outline',
                variant: CorpusButtonVariant.outline,
                onPressed: () => showCorpusSnackBar(
                  context,
                  message: 'Acción Outline ejecutada',
                ),
              ),
              CorpusButton(
                label: 'Ghost',
                variant: CorpusButtonVariant.ghost,
                onPressed: () => showCorpusSnackBar(
                  context,
                  message: 'Acción Ghost ejecutada',
                ),
              ),
              CorpusButton(
                label: 'Accent',
                variant: CorpusButtonVariant.accent,
                onPressed: () => showCorpusSnackBar(
                  context,
                  message: 'Acción Accent ejecutada',
                ),
              ),
              CorpusButton(
                label: 'Destructive',
                variant: CorpusButtonVariant.destructive,
                onPressed: () => showCorpusSnackBar(
                  context,
                  message: 'Acción destructiva de prueba',
                  variant: CorpusSnackBarVariant.error,
                ),
              ),
              const CorpusButton(label: 'Deshabilitado', onPressed: null),
            ],
          ),
        ),
        const SizedBox(height: 32),
        CorpusSection(
          title: 'Tamaños',
          subtitle: 'Small, medium y large.',
          child: Wrap(
            spacing: 12,
            runSpacing: 12,
            crossAxisAlignment: WrapCrossAlignment.center,
            children: [
              CorpusButton(
                label: 'Small',
                size: CorpusButtonSize.small,
                onPressed: () => showCorpusSnackBar(
                  context,
                  message: 'Botón Small pulsado',
                ),
              ),
              CorpusButton(
                label: 'Medium',
                onPressed: () => showCorpusSnackBar(
                  context,
                  message: 'Botón Medium pulsado',
                ),
              ),
              CorpusButton(
                label: 'Large',
                size: CorpusButtonSize.large,
                icon: CorpusIconKind.arrowForward,
                iconTrailing: true,
                onPressed: () => showCorpusSnackBar(
                  context,
                  message: 'Botón Large pulsado',
                ),
              ),
            ],
          ),
        ),
        const SizedBox(height: 32),
        CorpusSection(
          title: 'Ancho completo',
          subtitle: 'Para acciones principales de modal o pantalla.',
          child: CorpusButton(
            label: 'Guardar cambios',
            expand: true,
            icon: CorpusIconKind.check,
            onPressed: () => showCorpusSnackBar(
              context,
              message: 'Botón ancho completo pulsado',
            ),
          ),
        ),
        const SizedBox(height: 32),
        CorpusSection(
          title: 'Icon buttons',
          subtitle: '40dp táctil + tooltip.',
          child: Wrap(
            spacing: 8,
            runSpacing: 8,
            children: [
              CorpusIconButton(
                icon: CorpusIconKind.favoriteBorder,
                tooltip: 'Me gusta',
                onPressed: () => showCorpusSnackBar(
                  context,
                  message: 'Marcado como favorito',
                ),
              ),
              CorpusIconButton(
                icon: CorpusIconKind.share,
                tooltip: 'Compartir',
                onPressed: () => showCorpusSnackBar(
                  context,
                  message: 'Enlace copiado',
                ),
              ),
              const CorpusIconButton(icon: CorpusIconKind.block, onPressed: null),
            ],
          ),
        ),
      ],
    );
  }
}
