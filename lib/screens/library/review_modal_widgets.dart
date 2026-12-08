import 'dart:io';

import 'package:corpus/models/models.dart';
import 'package:corpus/utils/format_utils.dart';
import 'package:corpus/widgets/corpus_icon_kind.dart';
import 'package:corpus/widgets/corpus_network_image.dart';
import 'package:corpus/widgets/corpus_tabler_icon.dart';
import 'package:corpus/widgets/corpus_user_avatar.dart';
import 'package:flutter/foundation.dart' show ValueListenable, kIsWeb;
import 'package:flutter/material.dart';
import 'package:image_picker/image_picker.dart';
import '../../theme/corpus_theme_extension.dart';

/// Devuelve la abreviatura de mes en español (`ene`..`dic`) para fechas de reseña.
String reviewModalMonthAbbr(int month) {
  const months = [
    'ene',
    'feb',
    'mar',
    'abr',
    'may',
    'jun',
    'jul',
    'ago',
    'sep',
    'oct',
    'nov',
    'dic',
  ];
  return months[(month - 1).clamp(0, 11)];
}

/// Slider de sub-rating reutilizable para la modal de reseñas.
///
/// Muestra un label con icono + slider de 0-10 con resolución 0.1 + valor numérico.
///
/// Extraído de `review_modal.dart` (Auditoría Fase 3, ADR-002).
class ReviewSubRatingSlider extends StatelessWidget {
  const ReviewSubRatingSlider({
    super.key,
    required this.label,
    required this.icon,
    required this.value,
    required this.onChanged,
    required this.formatRating,
  });

  final String label;
  final CorpusIconKind icon;
  final double value;
  final ValueChanged<double> onChanged;
  final String Function(double) formatRating;

  @override
  Widget build(BuildContext context) {
    final cs = Theme.of(context).colorScheme;
    final muted = cs.onSurfaceVariant;
    final primary = cs.primary;
    final ratingLabel = value > 0 ? formatRating(value) : '-';

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Row(
          children: [
            CorpusTablerIcon(icon, size: 16, color: muted),
            const SizedBox(width: 8),
            Text(label, style: TextStyle(fontSize: 13, color: muted)),
          ],
        ),
        Row(
          children: [
            Expanded(
              child: Slider(
                value: value.clamp(0.0, 10.0),
                min: 0,
                max: 10,
                divisions: 100,
                activeColor: primary,
                label: ratingLabel,
                onChanged: onChanged,
              ),
            ),
            SizedBox(
              width: 32,
              child: Text(
                ratingLabel,
                textAlign: TextAlign.right,
                style: TextStyle(
                  fontWeight: FontWeight.bold,
                  fontSize: 13,
                  color: primary,
                ),
              ),
            ),
          ],
        ),
      ],
    );
  }
}

/// Chip de selección estilizado para la modal de reseñas (estado, tipo de
/// completado, etc.).
///
/// Extraído de `review_modal.dart` (Auditoría Fase 3, ADR-002).
class ReviewChoiceChip extends StatelessWidget {
  const ReviewChoiceChip({
    super.key,
    required this.value,
    required this.label,
    required this.icon,
    required this.currentValue,
    required this.color,
    required this.onSelected,
  });

  final String value;
  final String label;
  final CorpusIconKind icon;
  final String currentValue;
  final Color color;
  final ValueChanged<String> onSelected;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final cs = theme.colorScheme;
    final ext = theme.extension<CorpusThemeExtension>();
    final isSelected = currentValue == value;
    final textColor = isSelected
        ? (color == cs.secondary ? theme.scaffoldBackgroundColor : Colors.white)
        : cs.onSurface.withValues(alpha: 0.7);

    return ChoiceChip(
      label: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          CorpusTablerIcon(
            icon,
            size: 18,
            color: isSelected ? textColor : cs.onSurfaceVariant,
          ),
          const SizedBox(width: 6),
          Text(label),
        ],
      ),
      selected: isSelected,
      onSelected: (_) => onSelected(value),
      selectedColor: color,
      backgroundColor: cs.surface,
      labelStyle: TextStyle(
        color: textColor,
        fontWeight: isSelected ? FontWeight.bold : FontWeight.normal,
      ),
      shape: RoundedRectangleBorder(
        borderRadius: ext?.radiusLarge ?? BorderRadius.circular(20),
      ),
      side: BorderSide(color: isSelected ? color : cs.onSurfaceVariant),
      showCheckmark: false,
    );
  }
}

/// Imagen removible con botón X en la esquina.
///
/// Usado en la sección de capturas de la modal de reseñas.
///
/// Extraído de `review_modal.dart` (Auditoría Fase 3, ADR-002).
class RemovableImageCard extends StatelessWidget {
  const RemovableImageCard({
    super.key,
    required this.imageWidget,
    required this.onRemove,
  });

  final Widget imageWidget;
  final VoidCallback onRemove;

  @override
  Widget build(BuildContext context) {
    final radiusSmall =
        Theme.of(context).extension<CorpusThemeExtension>()?.radiusSmall ??
        BorderRadius.circular(8);
    return Stack(
      children: [
        Container(
          margin: const EdgeInsets.only(right: 8, top: 8),
          decoration: BoxDecoration(borderRadius: radiusSmall),
          clipBehavior: Clip.hardEdge,
          child: imageWidget,
        ),
        Positioned(
          top: 0,
          right: 0,
          child: Semantics(
            button: true,
            label: 'Eliminar imagen',
            child: GestureDetector(
              behavior: HitTestBehavior.opaque,
              onTap: onRemove,
              child: SizedBox(
                width: 48,
                height: 48,
                child: Align(
                  alignment: Alignment.topRight,
                  child: Container(
                    padding: const EdgeInsets.all(2),
                    decoration: const BoxDecoration(
                      color: Colors.red,
                      shape: BoxShape.circle,
                    ),
                    child: const CorpusTablerIcon(
                      CorpusIconKind.close,
                      size: 16,
                      color: Colors.white,
                    ),
                  ),
                ),
              ),
            ),
          ),
        ),
      ],
    );
  }
}

/// Botón estilizado para elegir el estado del juego en [ReviewModal].
class ReviewStatusOptionButton extends StatelessWidget {
  const ReviewStatusOptionButton({
    super.key,
    required this.value,
    required this.label,
    required this.icon,
    required this.currentValue,
    required this.color,
    required this.onSelected,
  });

  final String value;
  final String label;
  final CorpusIconKind icon;
  final String currentValue;
  final Color color;
  final ValueChanged<String> onSelected;

  @override
  Widget build(BuildContext context) {
    final sel = currentValue == value;
    final radius =
        Theme.of(context).extension<CorpusThemeExtension>()?.radiusLarge ??
        BorderRadius.circular(12);
    final onSurface = Theme.of(context).colorScheme.onSurface;
    final onSurfaceVariant = Theme.of(context).colorScheme.onSurfaceVariant;
    final labelColor = sel
        ? (color.computeLuminance() > 0.5 ? onSurface : Colors.white)
        : onSurface;

    return SizedBox(
      width: double.infinity,
      child: Material(
        color: Colors.transparent,
        child: InkWell(
          onTap: () => onSelected(value),
          borderRadius: radius,
          child: Ink(
            decoration: BoxDecoration(
              color: sel
                  ? color
                  : Theme.of(context).colorScheme.surfaceContainerHighest,
              borderRadius: radius,
              border: Border.all(
                color: sel ? color : onSurfaceVariant.withValues(alpha: 0.45),
                width: sel ? 2 : 1,
              ),
              boxShadow: sel
                  ? [
                      BoxShadow(
                        color: color.withValues(alpha: 0.35),
                        blurRadius: 6,
                        offset: const Offset(0, 2),
                      ),
                    ]
                  : null,
            ),
            child: Padding(
              padding: const EdgeInsets.symmetric(vertical: 14, horizontal: 16),
              child: Row(
                mainAxisAlignment: MainAxisAlignment.center,
                children: [
                  CorpusTablerIcon(icon, size: 22, color: labelColor),
                  const SizedBox(width: 10),
                  Flexible(
                    child: Text(
                      label,
                      overflow: TextOverflow.ellipsis,
                      maxLines: 1,
                      style: TextStyle(
                        fontSize: 15,
                        fontWeight: sel ? FontWeight.bold : FontWeight.w600,
                        color: labelColor,
                      ),
                    ),
                  ),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}

/// Sección de chips para "Tipo de completado" (terminado) / "Modo de juego" (jugando).
class ReviewCompletionTypeSection extends StatelessWidget {
  const ReviewCompletionTypeSection({
    super.key,
    required this.status,
    required this.completionType,
    required this.onChanged,
  });

  final String status;
  final String completionType;
  final ValueChanged<String> onChanged;

  @override
  Widget build(BuildContext context) {
    final primary = Theme.of(context).colorScheme.primary;
    final subtitleColor = Theme.of(context).colorScheme.onSurfaceVariant;

    if (status == 'beaten') {
      return Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text('Tipo de completado', style: TextStyle(color: subtitleColor)),
          const SizedBox(height: 12),
          Wrap(
            spacing: 8,
            runSpacing: 8,
            children: [
              ReviewChoiceChip(
                value: 'none',
                label: 'Nada',
                icon: CorpusIconKind.doNotDisturbAlt,
                currentValue: completionType,
                color: primary,
                onSelected: onChanged,
              ),
              ReviewChoiceChip(
                value: 'story',
                label: 'Historia',
                icon: CorpusIconKind.autoStories,
                currentValue: completionType,
                color: primary,
                onSelected: onChanged,
              ),
              ReviewChoiceChip(
                value: 'story_extras',
                label: 'Historia + Extras',
                icon: CorpusIconKind.extensionFilled,
                currentValue: completionType,
                color: primary,
                onSelected: onChanged,
              ),
              ReviewChoiceChip(
                value: '100_percent',
                label: 'Platino',
                icon: CorpusIconKind.emojiEvents,
                currentValue: completionType,
                color: primary,
                onSelected: onChanged,
              ),
            ],
          ),
        ],
      );
    }

    if (status == 'playing') {
      return Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text('Modo de juego', style: TextStyle(color: subtitleColor)),
          const SizedBox(height: 12),
          Wrap(
            spacing: 8,
            runSpacing: 8,
            children: [
              ReviewChoiceChip(
                value: 'none',
                label: 'Nada',
                icon: CorpusIconKind.doNotDisturbAlt,
                currentValue: completionType,
                color: primary,
                onSelected: onChanged,
              ),
              ReviewChoiceChip(
                value: 'endless',
                label: 'Sin Fin',
                icon: CorpusIconKind.allInclusive,
                currentValue: completionType,
                color: primary,
                onSelected: onChanged,
              ),
              ReviewChoiceChip(
                value: 'on_hold',
                label: 'En Pausa',
                icon: CorpusIconKind.pause,
                currentValue: completionType,
                color: primary,
                onSelected: onChanged,
              ),
            ],
          ),
        ],
      );
    }

    return const SizedBox.shrink();
  }
}

/// Slider de "Nota" y desglose por categorías para reseñas terminadas o abandonadas.
class ReviewRatingSection extends StatelessWidget {
  const ReviewRatingSection({
    super.key,
    required this.status,
    required this.ratingListenable,
    required this.gameplayListenable,
    required this.narrativeListenable,
    required this.soundtrackListenable,
    required this.visualsListenable,
    required this.onRatingChanged,
    required this.onGameplayChanged,
    required this.onNarrativeChanged,
    required this.onSoundtrackChanged,
    required this.onVisualsChanged,
  });

  final String status;
  final ValueListenable<double> ratingListenable;
  final ValueListenable<double> gameplayListenable;
  final ValueListenable<double> narrativeListenable;
  final ValueListenable<double> soundtrackListenable;
  final ValueListenable<double> visualsListenable;
  final ValueChanged<double> onRatingChanged;
  final ValueChanged<double> onGameplayChanged;
  final ValueChanged<double> onNarrativeChanged;
  final ValueChanged<double> onSoundtrackChanged;
  final ValueChanged<double> onVisualsChanged;

  @override
  Widget build(BuildContext context) {
    if (status != 'beaten' && status != 'abandoned') {
      return const SizedBox.shrink();
    }

    final secondary = Theme.of(context).colorScheme.secondary;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(
          'Nota',
          style: TextStyle(
            color: Theme.of(context).colorScheme.onSurfaceVariant,
          ),
        ),
        ValueListenableBuilder<double>(
          valueListenable: ratingListenable,
          builder: (context, rating, _) {
            final safeRating = rating.clamp(0.0, 10.0);
            return Row(
              children: [
                Expanded(
                  child: Slider(
                    value: safeRating,
                    min: 0,
                    max: 10,
                    divisions: 100,
                    activeColor: secondary,
                    label: safeRating > 0 ? formatRating(safeRating) : '-',
                    onChanged: onRatingChanged,
                  ),
                ),
                SizedBox(
                  width: 40,
                  child: Text(
                    safeRating > 0 ? formatRating(safeRating) : '-',
                    textAlign: TextAlign.right,
                    style: TextStyle(
                      fontWeight: FontWeight.bold,
                      fontSize: 18,
                      color: secondary,
                    ),
                  ),
                ),
              ],
            );
          },
        ),
        Theme(
          data: Theme.of(context).copyWith(dividerColor: Colors.transparent),
          child: ExpansionTile(
            tilePadding: EdgeInsets.zero,
            title: const Text('Desglosar nota', style: TextStyle(fontSize: 14)),
            children: [
              ValueListenableBuilder<double>(
                valueListenable: gameplayListenable,
                builder: (context, val, _) => ReviewSubRatingSlider(
                  label: 'Gameplay',
                  icon: CorpusIconKind.sportsEsports,
                  value: val,
                  formatRating: formatRating,
                  onChanged: onGameplayChanged,
                ),
              ),
              ValueListenableBuilder<double>(
                valueListenable: narrativeListenable,
                builder: (context, val, _) => ReviewSubRatingSlider(
                  label: 'Narrativa',
                  icon: CorpusIconKind.autoStories,
                  value: val,
                  formatRating: formatRating,
                  onChanged: onNarrativeChanged,
                ),
              ),
              ValueListenableBuilder<double>(
                valueListenable: soundtrackListenable,
                builder: (context, val, _) => ReviewSubRatingSlider(
                  label: 'Banda Sonora',
                  icon: CorpusIconKind.musicNote,
                  value: val,
                  formatRating: formatRating,
                  onChanged: onSoundtrackChanged,
                ),
              ),
              ValueListenableBuilder<double>(
                valueListenable: visualsListenable,
                builder: (context, val, _) => ReviewSubRatingSlider(
                  label: 'Gráficos',
                  icon: CorpusIconKind.brush,
                  value: val,
                  formatRating: formatRating,
                  onChanged: onVisualsChanged,
                ),
              ),
            ],
          ),
        ),
      ],
    );
  }
}

/// Campo de reseña escrita e imágenes adjuntas compartido entre móvil y escritorio.
class ReviewCommentAndImagesSection extends StatelessWidget {
  const ReviewCommentAndImagesSection({
    super.key,
    required this.status,
    required this.isDesktop,
    required this.commentController,
    required this.existingImages,
    required this.newImages,
    required this.onRemoveExisting,
    required this.onRemoveNew,
    required this.onPickImages,
  });

  final String status;
  final bool isDesktop;
  final TextEditingController commentController;
  final List<String> existingImages;
  final List<XFile> newImages;
  final ValueChanged<String> onRemoveExisting;
  final ValueChanged<XFile> onRemoveNew;
  final VoidCallback onPickImages;

  Widget _buildExistingImagePreview(
    String url, {
    double? width,
    double? height,
  }) {
    return CorpusNetworkImage(
      url: url,
      fit: BoxFit.cover,
      width: width,
      height: height,
      cacheWidth: 400,
    );
  }

  Widget _buildNewImagePreview(XFile file, {double? width, double? height}) {
    if (kIsWeb) {
      return CorpusNetworkImage(
        url: file.path,
        fit: BoxFit.cover,
        width: width,
        height: height,
        cacheWidth: 400,
      );
    }
    return Image.file(
      File(file.path),
      fit: BoxFit.cover,
      width: width,
      height: height,
      cacheWidth: 400,
    );
  }

  @override
  Widget build(BuildContext context) {
    if (status != 'beaten' && status != 'abandoned') {
      return const SizedBox.shrink();
    }

    final hasImages = existingImages.isNotEmpty || newImages.isNotEmpty;
    final previewSize = isDesktop ? 80.0 : double.infinity;

    final imageCards = <Widget>[
      ...existingImages.map(
        (url) => RemovableImageCard(
          imageWidget: _buildExistingImagePreview(
            url,
            width: previewSize,
            height: previewSize,
          ),
          onRemove: () => onRemoveExisting(url),
        ),
      ),
      ...newImages.map(
        (file) => RemovableImageCard(
          imageWidget: _buildNewImagePreview(
            file,
            width: previewSize,
            height: previewSize,
          ),
          onRemove: () => onRemoveNew(file),
        ),
      ),
    ];

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(
          'Reseña',
          style: TextStyle(
            color: Theme.of(context).colorScheme.onSurfaceVariant,
          ),
        ),
        const SizedBox(height: 8),
        TextField(
          controller: commentController,
          maxLines: isDesktop ? 12 : 4,
          minLines: isDesktop ? 9 : 2,
          textCapitalization: TextCapitalization.sentences,
          decoration: const InputDecoration(
            hintText: '¿Qué te pareció el juego?',
            border: OutlineInputBorder(),
          ),
        ),
        const SizedBox(height: 12),
        if (hasImages) ...[
          if (isDesktop)
            SizedBox(
              height: 90,
              child: ListView(
                scrollDirection: Axis.horizontal,
                children: imageCards,
              ),
            )
          else
            GridView.count(
              shrinkWrap: true,
              physics: const NeverScrollableScrollPhysics(),
              crossAxisCount: 2,
              mainAxisSpacing: 0,
              crossAxisSpacing: 0,
              childAspectRatio: 16 / 9,
              children: imageCards,
            ),
          const SizedBox(height: 12),
        ],
        if (existingImages.length + newImages.length < 4)
          OutlinedButton.icon(
            icon: const CorpusTablerIcon(
              CorpusIconKind.addPhotoAlternate,
              size: 18,
            ),
            label: const Text('Adjuntar imagen (máx 4)'),
            onPressed: onPickImages,
          ),
      ],
    );
  }
}

/// Sección "Información Extra" (rejugada, cooperativo, plataforma, tiempo, fechas, progreso).
class ReviewExtraInfoSection extends StatelessWidget {
  const ReviewExtraInfoSection({
    super.key,
    required this.status,
    required this.isReplay,
    required this.onReplayChanged,
    required this.replayNumberController,
    required this.onReplayNumberChanged,
    required this.friendsFuture,
    required this.partnerSearchController,
    required this.partnerIds,
    required this.onAddPartner,
    required this.onRemovePartner,
    required this.platforms,
    required this.selectedPlatform,
    required this.onPlatformChanged,
    required this.playTimeController,
    required this.playedFrom,
    required this.playedUntil,
    required this.onPickPlayedFrom,
    required this.onPickPlayedUntil,
    required this.progressListenable,
    required this.onProgressChanged,
  });

  final String status;
  final bool isReplay;
  final ValueChanged<bool> onReplayChanged;
  final TextEditingController replayNumberController;
  final ValueChanged<int> onReplayNumberChanged;
  final Future<List<UserProfile>> friendsFuture;
  final TextEditingController partnerSearchController;
  final List<String> partnerIds;
  final ValueChanged<String> onAddPartner;
  final ValueChanged<String> onRemovePartner;
  final List<String> platforms;
  final String? selectedPlatform;
  final ValueChanged<String?> onPlatformChanged;
  final TextEditingController playTimeController;
  final DateTime? playedFrom;
  final DateTime? playedUntil;
  final VoidCallback onPickPlayedFrom;
  final VoidCallback onPickPlayedUntil;
  final ValueListenable<int> progressListenable;
  final ValueChanged<int> onProgressChanged;

  static bool _isCollectionOnly(String s) =>
      s == GameStatus.wishlist.dbValue || s == GameStatus.toPlay.dbValue;

  Widget _buildFields(BuildContext context) {
    final hintColor = Theme.of(context).colorScheme.onSurfaceVariant;
    final primary = Theme.of(context).colorScheme.primary;

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Row(
          children: [
            Text('Rejugada', style: TextStyle(color: hintColor, fontSize: 13)),
            const Spacer(),
            Switch(
              value: isReplay,
              onChanged: onReplayChanged,
              activeThumbColor: primary,
            ),
          ],
        ),
        if (isReplay)
          Padding(
            padding: const EdgeInsets.only(bottom: 16),
            child: Row(
              children: [
                Text(
                  'Nº de rejugada',
                  style: TextStyle(color: hintColor, fontSize: 13),
                ),
                const SizedBox(width: 12),
                SizedBox(
                  width: 60,
                  child: TextField(
                    keyboardType: TextInputType.number,
                    textAlign: TextAlign.center,
                    decoration: const InputDecoration(
                      border: OutlineInputBorder(),
                      contentPadding: EdgeInsets.symmetric(vertical: 8),
                    ),
                    controller: replayNumberController,
                    onChanged: (val) {
                      final n = int.tryParse(val.trim());
                      if (n != null) {
                        onReplayNumberChanged(n);
                      }
                    },
                  ),
                ),
              ],
            ),
          ),
        FutureBuilder<List<UserProfile>>(
          future: friendsFuture,
          builder: (context, snapshot) {
            if (snapshot.connectionState == ConnectionState.waiting) {
              return const Center(child: CircularProgressIndicator());
            }
            final friends = snapshot.data ?? [];
            if (friends.isEmpty) {
              return const SizedBox.shrink();
            }

            return Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  'Compañero (Cooperativo)',
                  style: TextStyle(color: hintColor, fontSize: 13),
                ),
                const SizedBox(height: 8),
                LayoutBuilder(
                  builder: (context, constraints) {
                    final availableFriends = friends
                        .where((f) => !partnerIds.contains(f.id))
                        .toList();
                    return DropdownMenu<String>(
                      controller: partnerSearchController,
                      hintText: 'Buscar y añadir amigo...',
                      enableSearch: true,
                      enableFilter: true,
                      width: constraints.maxWidth,
                      dropdownMenuEntries: availableFriends
                          .map<DropdownMenuEntry<String>>(
                            (f) => DropdownMenuEntry<String>(
                              value: f.id,
                              label: f.effectiveName,
                              leadingIcon: CorpusUserAvatar(
                                url: f.avatarUrl,
                                radius: 12,
                                fallbackIconSize: 16,
                              ),
                            ),
                          )
                          .toList(),
                      onSelected: (selectedId) {
                        if (selectedId != null) {
                          onAddPartner(selectedId);
                        }
                      },
                    );
                  },
                ),
                if (partnerIds.isNotEmpty) ...[
                  const SizedBox(height: 12),
                  Container(
                    decoration: BoxDecoration(
                      border: Border.all(
                        color: Theme.of(
                          context,
                        ).dividerColor.withValues(alpha: 0.1),
                      ),
                      borderRadius: BorderRadius.circular(12),
                    ),
                    child: Column(
                      children: partnerIds.map<Widget>((id) {
                        final friend = friends.firstWhere(
                          (f) => f.id == id,
                          orElse: () => UserProfile(
                            id: id,
                            username: 'Desconocido',
                          ),
                        );
                        return ListTile(
                          leading: CorpusUserAvatar(
                            url: friend.avatarUrl,
                            radius: 16,
                            fallbackIconSize: 16,
                          ),
                          title: Text(friend.effectiveName),
                          trailing: IconButton(
                            icon: const CorpusTablerIcon(
                              CorpusIconKind.removeCircleOutline,
                              color: Colors.redAccent,
                            ),
                            onPressed: () => onRemovePartner(id),
                          ),
                        );
                      }).toList(),
                    ),
                  ),
                ],
                const SizedBox(height: 16),
              ],
            );
          },
        ),
        if (platforms.isNotEmpty) ...[
          Text('Plataforma', style: TextStyle(color: hintColor, fontSize: 13)),
          const SizedBox(height: 8),
          DropdownButtonFormField<String>(
            isExpanded: true,
            initialValue: platforms.contains(selectedPlatform)
                ? selectedPlatform
                : null,
            decoration: const InputDecoration(
              border: OutlineInputBorder(),
              contentPadding: EdgeInsets.symmetric(horizontal: 12, vertical: 8),
            ),
            dropdownColor: Theme.of(context).colorScheme.surfaceContainerHighest,
            items: platforms
                .map(
                  (p) => DropdownMenuItem<String>(
                    value: p,
                    child: Text(
                      p,
                      overflow: TextOverflow.ellipsis,
                      style: const TextStyle(fontSize: 14),
                    ),
                  ),
                )
                .toList(),
            onChanged: onPlatformChanged,
            hint: const Text(
              'Seleccionar plataforma',
              overflow: TextOverflow.ellipsis,
            ),
          ),
          const SizedBox(height: 16),
        ],
        Text(
          'Tiempo de juego (horas)',
          style: TextStyle(color: hintColor, fontSize: 13),
        ),
        const SizedBox(height: 8),
        TextField(
          controller: playTimeController,
          keyboardType: const TextInputType.numberWithOptions(decimal: true),
          decoration: const InputDecoration(
            border: OutlineInputBorder(),
            hintText: 'Ej: 45.5',
            contentPadding: EdgeInsets.symmetric(horizontal: 12, vertical: 8),
          ),
        ),
        const SizedBox(height: 16),
        Text(
          'Fecha de juego',
          style: TextStyle(color: hintColor, fontSize: 13),
        ),
        const SizedBox(height: 8),
        Row(
          children: [
            Expanded(
              child: OutlinedButton.icon(
                icon: const CorpusTablerIcon(
                  CorpusIconKind.calendarToday,
                  size: 16,
                ),
                label: Text(
                  playedFrom != null
                      ? '${playedFrom!.day} ${reviewModalMonthAbbr(playedFrom!.month)} ${playedFrom!.year}'
                      : 'Desde',
                  style: const TextStyle(fontSize: 13),
                ),
                onPressed: onPickPlayedFrom,
              ),
            ),
            Padding(
              padding: const EdgeInsets.symmetric(horizontal: 8),
              child: Text('-', style: TextStyle(color: hintColor)),
            ),
            Expanded(
              child: OutlinedButton.icon(
                icon: const CorpusTablerIcon(
                  CorpusIconKind.calendarToday,
                  size: 16,
                ),
                label: Text(
                  playedUntil != null
                      ? '${playedUntil!.day} ${reviewModalMonthAbbr(playedUntil!.month)} ${playedUntil!.year}'
                      : 'Hasta',
                  style: const TextStyle(fontSize: 13),
                ),
                onPressed: onPickPlayedUntil,
              ),
            ),
          ],
        ),
        const SizedBox(height: 16),
        Text('Progreso', style: TextStyle(color: hintColor, fontSize: 13)),
        ValueListenableBuilder<int>(
          valueListenable: progressListenable,
          builder: (context, progressPercent, _) {
            final safePercent = progressPercent.clamp(0, 100);
            return Row(
              children: [
                Expanded(
                  child: Slider(
                    value: safePercent.toDouble(),
                    min: 0,
                    max: 100,
                    divisions: 100,
                    activeColor: primary,
                    label: '$safePercent%',
                    onChanged: (val) => onProgressChanged(val.round()),
                  ),
                ),
                SizedBox(
                  width: 48,
                  child: Text(
                    '$safePercent%',
                    textAlign: TextAlign.right,
                    style: TextStyle(
                      fontWeight: FontWeight.bold,
                      fontSize: 13,
                      color: primary,
                    ),
                  ),
                ),
              ],
            );
          },
        ),
      ],
    );
  }

  @override
  Widget build(BuildContext context) {
    if (_isCollectionOnly(status)) {
      return const SizedBox.shrink();
    }
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        if (status == 'playing') ...[
          Text(
            'Información Extra',
            style: TextStyle(
              color: Theme.of(context).colorScheme.onSurfaceVariant,
              fontWeight: FontWeight.w600,
            ),
          ),
          const SizedBox(height: 12),
        ],
        Theme(
          data: Theme.of(context).copyWith(dividerColor: Colors.transparent),
          child: status == 'playing'
              ? _buildFields(context)
              : ExpansionTile(
                  tilePadding: EdgeInsets.zero,
                  title: const Text(
                    'Información Extra',
                    style: TextStyle(fontSize: 14),
                  ),
                  children: [_buildFields(context)],
                ),
        ),
      ],
    );
  }
}
