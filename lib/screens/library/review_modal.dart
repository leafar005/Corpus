import 'package:flutter/material.dart';
import 'package:corpus/widgets/corpus_tabler_icon.dart';
import 'package:corpus/widgets/corpus_icon_kind.dart';
import 'package:corpus/globals.dart';
import 'package:corpus/routes/app_navigation_controller.dart';
import 'package:image_picker/image_picker.dart';
import '../../repositories/review_repository.dart';
import '../../models/models.dart';
import '../../state/session_state.dart';
import '../../utils/game_status_ui.dart';
import 'review_modal_widgets.dart';

/// Callback invocado cuando el usuario pulsa "Guardar/Publicar Reseña".
/// Firma idéntica a [_GameDetailsScreenState._saveReview].
typedef OnSaveReview =
    Future<bool> Function({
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
      required DateTime? reviewDate,
      required List<XFile> newImages,
      required List<String> existingImages,
      required List<String> partnerIds,
    });

/// Modal bottom sheet de creación/edición de reseña.
///
/// Extraído de [_GameDetailsScreenState._showReviewModal] para reducir el
/// tamaño de game_details_screen.dart y facilitar el testing independiente.
///
/// Uso:
/// ```dart
/// ReviewModal.show(
///   context: context,
///   gameData: widget.gameData,
///   enrichedData: _enrichedData,
///   existingReview: _reviews.isNotEmpty ? _reviews.first : null,
///   currentRating: _rating,
///   currentStatus: _status,
///   initialComment: _commentController.text,
///   onSave: _saveReview,
/// );
/// ```
class ReviewModal {
  ReviewModal._();

  static void show({
    required BuildContext context,
    required Map<String, dynamic> gameData,
    required Map<String, dynamic> enrichedData,
    Review? existingReview,
    List<String>? currentPartnerIds,
    required double currentRating,
    required double currentRatingGameplay,
    required double currentRatingNarrative,
    required double currentRatingSoundtrack,
    required double currentRatingVisuals,
    required String currentStatus,
    String initialComment = '',
    String initialCompletionType = 'story',
    String? initialPlatform,
    double? initialPlayTimeHours,
    bool initialIsReplay = false,
    int? initialReplayNumber,
    DateTime? initialPlayedFrom,
    DateTime? initialPlayedUntil,
    int initialProgressPercent = 0,
    DateTime? initialReviewDate,
    List<String>? initialExistingImages,
    List<XFile>? initialNewImages,
    required OnSaveReview onSave,
    bool inLibrary = false,
  }) {
    showModalBottomSheet(
      context: context,
      isScrollControlled: true,
      backgroundColor: Theme.of(context).colorScheme.surface,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(20)),
      ),
      constraints: BoxConstraints(
        maxWidth: MediaQuery.sizeOf(context).width > kDesktopBreakpoint
            ? 880
            : 640,
      ),
      builder: (_) => _ReviewModalContent(
        gameData: gameData,
        enrichedData: enrichedData,
        existingReview: existingReview,
        currentPartnerIds: currentPartnerIds,
        currentRating: currentRating,
        currentRatingGameplay: currentRatingGameplay,
        currentRatingNarrative: currentRatingNarrative,
        currentRatingSoundtrack: currentRatingSoundtrack,
        currentRatingVisuals: currentRatingVisuals,
        currentStatus: currentStatus,
        initialComment: initialComment,
        initialCompletionType: initialCompletionType,
        initialPlatform: initialPlatform,
        initialPlayTimeHours: initialPlayTimeHours,
        initialIsReplay: initialIsReplay,
        initialReplayNumber: initialReplayNumber,
        initialPlayedFrom: initialPlayedFrom,
        initialPlayedUntil: initialPlayedUntil,
        initialProgressPercent: initialProgressPercent,
        initialReviewDate: initialReviewDate,
        initialExistingImages: initialExistingImages,
        initialNewImages: initialNewImages,
        onSave: onSave,
        inLibrary: inLibrary,
      ),
    );
  }
}

class _ReviewModalContent extends StatefulWidget {
  final Map<String, dynamic> gameData;
  final Map<String, dynamic> enrichedData;
  final Review? existingReview;
  final List<String>? currentPartnerIds;
  final double currentRating;
  final double currentRatingGameplay;
  final double currentRatingNarrative;
  final double currentRatingSoundtrack;
  final double currentRatingVisuals;
  final String currentStatus;
  final String initialComment;
  final String initialCompletionType;
  final String? initialPlatform;
  final double? initialPlayTimeHours;
  final bool initialIsReplay;
  final int? initialReplayNumber;
  final DateTime? initialPlayedFrom;
  final DateTime? initialPlayedUntil;
  final int initialProgressPercent;
  final DateTime? initialReviewDate;
  final List<String>? initialExistingImages;
  final List<XFile>? initialNewImages;
  final OnSaveReview onSave;
  final bool inLibrary;

  const _ReviewModalContent({
    required this.gameData,
    required this.enrichedData,
    this.existingReview,
    this.currentPartnerIds,
    required this.currentRating,
    required this.currentRatingGameplay,
    required this.currentRatingNarrative,
    required this.currentRatingSoundtrack,
    required this.currentRatingVisuals,
    required this.currentStatus,
    this.initialComment = '',
    this.initialCompletionType = 'story',
    this.initialPlatform,
    this.initialPlayTimeHours,
    this.initialIsReplay = false,
    this.initialReplayNumber,
    this.initialPlayedFrom,
    this.initialPlayedUntil,
    this.initialProgressPercent = 0,
    this.initialReviewDate,
    this.initialExistingImages,
    this.initialNewImages,
    required this.onSave,
    this.inLibrary = false,
  });

  @override
  State<_ReviewModalContent> createState() => _ReviewModalContentState();
}

class _ReviewModalContentState extends State<_ReviewModalContent> {
  /// Delega en [ReviewRepository.fetchFriendsForCoopPicker] para obtener
  /// los amigos del usuario actual.
  Future<List<UserProfile>> _fetchFriends() =>
      ReviewRepository().fetchFriendsForCoopPicker();

  // ── Estado del formulario ─────────────────────────────────────────────
  late final ValueNotifier<double> ratingNotifier;
  late final ValueNotifier<double> gameplayNotifier;
  late final ValueNotifier<double> narrativeNotifier;
  late final ValueNotifier<double> soundtrackNotifier;
  late final ValueNotifier<double> visualsNotifier;
  late final ValueNotifier<int> progressNotifier;

  late String reviewStatus;
  late String reviewCompletionType;
  late bool reviewIsReplay;
  late int reviewReplayNumber;
  String? reviewPlatform;
  DateTime? reviewPlayedFrom;
  DateTime? reviewPlayedUntil;
  DateTime? reviewDate;
  late final DateTime? initialReviewDate;
  late final String initialReviewStatus;
  bool userPickedReviewDate = false;

  late final TextEditingController reviewCommentController;
  late final TextEditingController partnerSearchController;
  late final TextEditingController replayNumberController;
  late final TextEditingController playTimeController;
  late final ScrollController scrollController;
  late List<String> reviewPartnerIds;
  late final Future<List<UserProfile>> friendsFuture;
  late List<XFile> newImages;
  late List<String> existingImages;
  late final List<String> platforms;
  late bool statusStepConfirmed;
  bool isLocalSaving = false;
  late final String? reviewId;

  @override
  void initState() {
    super.initState();
    final hasReview = widget.existingReview != null;
    final r = widget.existingReview;

    ratingNotifier = ValueNotifier<double>(
      (hasReview ? (r!.rating ?? 0) : widget.currentRating).clamp(0.0, 10.0),
    );
    gameplayNotifier = ValueNotifier<double>(
      (hasReview ? (r!.ratingGameplay ?? 0) : widget.currentRatingGameplay)
          .clamp(0.0, 10.0),
    );
    narrativeNotifier = ValueNotifier<double>(
      (hasReview ? (r!.ratingNarrative ?? 0) : widget.currentRatingNarrative)
          .clamp(0.0, 10.0),
    );
    soundtrackNotifier = ValueNotifier<double>(
      (hasReview ? (r!.ratingSoundtrack ?? 0) : widget.currentRatingSoundtrack)
          .clamp(0.0, 10.0),
    );
    visualsNotifier = ValueNotifier<double>(
      (hasReview ? (r!.ratingVisuals ?? 0) : widget.currentRatingVisuals)
          .clamp(0.0, 10.0),
    );
    progressNotifier = ValueNotifier<int>(
      (hasReview ? (r!.progressPercent ?? 0) : widget.initialProgressPercent)
          .clamp(0, 100),
    );

    reviewStatus = r != null ? r.status.dbValue : widget.currentStatus;
    final rawCompletion = r?.completionType;
    reviewCompletionType =
        (r != null && rawCompletion != null && rawCompletion.isNotEmpty)
        ? rawCompletion
        : (isCollectionOnlyStatus(reviewStatus)
              ? 'none'
              : widget.initialCompletionType);
    reviewIsReplay = hasReview ? r!.isReplay : widget.initialIsReplay;
    reviewReplayNumber =
        (hasReview ? r!.replayNumber : widget.initialReplayNumber) ?? 1;
    reviewPlatform = hasReview ? r!.platform : widget.initialPlatform;
    reviewPlayedFrom = hasReview ? r!.playedFrom : widget.initialPlayedFrom;
    reviewPlayedUntil = hasReview ? r!.playedUntil : widget.initialPlayedUntil;
    reviewDate = hasReview ? r!.createdAt : widget.initialReviewDate;
    initialReviewDate = reviewDate;
    initialReviewStatus = reviewStatus;

    reviewCommentController = TextEditingController(
      text: hasReview ? (r!.comment ?? '') : widget.initialComment,
    );
    reviewId = (r != null && r.id.isNotEmpty) ? r.id : null;
    partnerSearchController = TextEditingController();
    replayNumberController = TextEditingController(
      text: reviewReplayNumber.toString(),
    );
    final resolvedPlayTime =
        hasReview ? r!.playTimeHours : widget.initialPlayTimeHours;
    playTimeController = TextEditingController(
      text: resolvedPlayTime != null ? resolvedPlayTime.toString() : '',
    );
    reviewPartnerIds = List<String>.from(widget.currentPartnerIds ?? []);
    friendsFuture = _fetchFriends();

    newImages = widget.initialNewImages != null
        ? List<XFile>.from(widget.initialNewImages!)
        : [];
    existingImages = hasReview
        ? List<String>.from(r!.imageUrls)
        : (widget.initialExistingImages != null
              ? List<String>.from(widget.initialExistingImages!)
              : []);

    final rawPlatforms =
        (widget.gameData['platforms'] as List?)?.isNotEmpty == true
        ? widget.gameData['platforms'] as List
        : (widget.enrichedData['platforms'] as List? ?? const []);
    platforms = rawPlatforms
        .map((p) => p is Map ? p['name']?.toString() : p?.toString())
        .whereType<String>()
        .map((p) => p.trim())
        .where((p) => p.isNotEmpty)
        .toSet()
        .toList();

    statusStepConfirmed = hasReview || widget.inLibrary;
    scrollController = ScrollController();
  }

  @override
  void dispose() {
    ratingNotifier.dispose();
    gameplayNotifier.dispose();
    narrativeNotifier.dispose();
    soundtrackNotifier.dispose();
    visualsNotifier.dispose();
    progressNotifier.dispose();
    reviewCommentController.dispose();
    partnerSearchController.dispose();
    replayNumberController.dispose();
    playTimeController.dispose();
    scrollController.dispose();
    super.dispose();
  }

  Future<void> _pickImages() async {
    try {
      final picker = ImagePicker();
      final pickedFiles = await picker.pickMultiImage(
        imageQuality: 70,
        maxWidth: 1080,
      );
      if (!mounted) return;
      if (pickedFiles.isNotEmpty) {
        setState(() {
          final remaining = 4 - existingImages.length - newImages.length;
          if (remaining > 0) {
            newImages.addAll(pickedFiles.take(remaining));
          }
        });
      }
    } catch (e) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text('No se pudieron seleccionar imágenes: $e')),
      );
    }
  }

  /// Aplica un cambio de estado desde los chips de "Estado".
  bool isCollectionOnlyStatus(String s) =>
      s == GameStatus.wishlist.dbValue || s == GameStatus.toPlay.dbValue;

  void applyStatusChange(String v) {
    if (!userPickedReviewDate) {
      if (v == initialReviewStatus) {
        reviewDate = initialReviewDate;
      } else if (reviewStatus != v) {
        reviewDate = DateTime.now();
      }
    }
    reviewStatus = v;
    if (isCollectionOnlyStatus(v)) {
      reviewCompletionType = 'none';
    } else if (reviewCompletionType == 'none' || reviewCompletionType.isEmpty) {
      reviewCompletionType = widget.initialCompletionType != 'none'
          ? widget.initialCompletionType
          : 'story';
    }
  }

  Future<void> _pickPlayedDate({required bool isFrom}) async {
    final initial = isFrom
        ? (reviewPlayedFrom ?? DateTime.now())
        : (reviewPlayedUntil ?? DateTime.now());
    final picked = await showDatePicker(
      context: context,
      initialDate: initial,
      firstDate: DateTime(2000),
      lastDate: DateTime.now().add(const Duration(days: 365)),
    );
    if (!mounted || picked == null) return;
    setState(() {
      if (isFrom) {
        reviewPlayedFrom = picked;
      } else {
        reviewPlayedUntil = picked;
      }
    });
  }

  @override
  Widget build(BuildContext context) {
    final hasReview = widget.existingReview != null;
    // Determina si el modal debe usar el layout de escritorio
    // (columnas) o el móvil (apilado), reevaluado en cada rebuild.
    final bool isDesktop =
        MediaQuery.sizeOf(context).width > kDesktopBreakpoint;

    Color statusColor(String s) => GameStatusUi.colorForString(context, s);

    List<Widget> buildStatusButtons() {
      const statusOptions = [
        GameStatus.wishlist,
        GameStatus.toPlay,
        GameStatus.playing,
        GameStatus.beaten,
        GameStatus.abandoned,
      ];
      return [
        for (final statusOption in statusOptions)
          ReviewStatusOptionButton(
            value: statusOption.dbValue,
            label: statusOption.shortLabel,
            icon: statusOption.icon,
            currentValue: reviewStatus,
            color: statusColor(statusOption.dbValue),
            onSelected: (v) {
              setState(() {
                applyStatusChange(v);
                statusStepConfirmed = true;
              });
            },
          ),
      ];
    }

    Widget buildCompletionSection() => ReviewCompletionTypeSection(
          status: reviewStatus,
          completionType: reviewCompletionType,
          onChanged: (v) => setState(() => reviewCompletionType = v),
        );

    Widget buildRatingSection() => ReviewRatingSection(
          status: reviewStatus,
          ratingListenable: ratingNotifier,
          gameplayListenable: gameplayNotifier,
          narrativeListenable: narrativeNotifier,
          soundtrackListenable: soundtrackNotifier,
          visualsListenable: visualsNotifier,
          onRatingChanged: (val) => ratingNotifier.value = val,
          onGameplayChanged: (val) => gameplayNotifier.value = val,
          onNarrativeChanged: (val) => narrativeNotifier.value = val,
          onSoundtrackChanged: (val) => soundtrackNotifier.value = val,
          onVisualsChanged: (val) => visualsNotifier.value = val,
        );

    Widget buildCommentSection() => ReviewCommentAndImagesSection(
          status: reviewStatus,
          isDesktop: isDesktop,
          commentController: reviewCommentController,
          existingImages: existingImages,
          newImages: newImages,
          onRemoveExisting: (url) =>
              setState(() => existingImages.remove(url)),
          onRemoveNew: (file) => setState(() => newImages.remove(file)),
          onPickImages: _pickImages,
        );

    Widget buildExtraInfoSection() => ReviewExtraInfoSection(
          status: reviewStatus,
          isReplay: reviewIsReplay,
          onReplayChanged: (val) => setState(() => reviewIsReplay = val),
          replayNumberController: replayNumberController,
          onReplayNumberChanged: (n) => reviewReplayNumber = n,
          friendsFuture: friendsFuture,
          partnerSearchController: partnerSearchController,
          partnerIds: reviewPartnerIds,
          onAddPartner: (id) {
            setState(() {
              reviewPartnerIds.add(id);
              partnerSearchController.clear();
            });
          },
          onRemovePartner: (id) =>
              setState(() => reviewPartnerIds.remove(id)),
          platforms: platforms,
          selectedPlatform: reviewPlatform,
          onPlatformChanged: (val) => setState(() => reviewPlatform = val),
          playTimeController: playTimeController,
          playedFrom: reviewPlayedFrom,
          playedUntil: reviewPlayedUntil,
          onPickPlayedFrom: () => _pickPlayedDate(isFrom: true),
          onPickPlayedUntil: () => _pickPlayedDate(isFrom: false),
          progressListenable: progressNotifier,
          onProgressChanged: (val) => progressNotifier.value = val,
        );

    // Más aire lateral en escritorio, ahora que el modal es más
    // ancho — evita que el contenido quede pegado a los bordes.
    final double horizontalPadding = isDesktop ? 40.0 : 24.0;

    return Padding(
      padding: EdgeInsets.only(
        bottom: MediaQuery.viewInsetsOf(context).bottom,
        top: isDesktop ? 32 : 24,
      ),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          Padding(
            padding: EdgeInsets.symmetric(horizontal: horizontalPadding),
            child: Row(
              children: [
                Expanded(
                  child: Text(
                    hasReview ? 'Editar Reseña' : 'Añadir Reseña',
                    style: const TextStyle(
                      fontSize: 20,
                      fontWeight: FontWeight.bold,
                    ),
                  ),
                ),
                TextButton.icon(
                  icon: const CorpusTablerIcon(
                    CorpusIconKind.editCalendar,
                    size: 16,
                  ),
                  label: Text(() {
                    final displayDate = reviewDate ?? initialReviewDate;
                    return displayDate != null
                        ? '${displayDate.day} ${reviewModalMonthAbbr(displayDate.month)} ${displayDate.year}'
                        : 'Fecha';
                  }(), style: const TextStyle(fontSize: 12)),
                  style: TextButton.styleFrom(
                    foregroundColor:
                        Theme.of(context).colorScheme.onSurfaceVariant,
                    padding: const EdgeInsets.symmetric(
                      horizontal: 8,
                      vertical: 4,
                    ),
                  ),
                  onPressed: () async {
                    final d = await showDatePicker(
                      context: context,
                      initialDate:
                          reviewDate ?? initialReviewDate ?? DateTime.now(),
                      firstDate: DateTime(1970),
                      lastDate: DateTime.now().add(const Duration(days: 1)),
                    );
                    if (!mounted) return;
                    if (d != null) {
                      setState(() {
                        userPickedReviewDate = true;
                        reviewDate = d;
                      });
                    }
                  },
                ),
              ],
            ),
          ),
          const SizedBox(height: 24),
          Flexible(
            child: PrimaryScrollController(
              controller: scrollController,
              child: Scrollbar(
                controller: scrollController,
                child: SingleChildScrollView(
                  controller: scrollController,
                  child: Padding(
                    padding: EdgeInsets.symmetric(
                      horizontal: horizontalPadding,
                    ),
                    child: Column(
                      mainAxisSize: MainAxisSize.min,
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        if (!statusStepConfirmed) ...[
                          Text(
                            'Estado',
                            style: TextStyle(
                              color: Theme.of(
                                context,
                              ).colorScheme.onSurfaceVariant,
                            ),
                          ),
                          const SizedBox(height: 12),
                          if (isDesktop)
                            Wrap(
                              spacing: 10,
                              runSpacing: 8,
                              children: buildStatusButtons(),
                            )
                          else
                            Column(
                              children: [
                                for (final entry
                                    in buildStatusButtons().asMap().entries) ...[
                                  if (entry.key > 0) const SizedBox(height: 8),
                                  entry.value,
                                ],
                              ],
                            ),
                        ] else ...[
                          Row(
                            children: [
                              IconButton(
                                icon: const CorpusTablerIcon(
                                  CorpusIconKind.arrowBack,
                                ),
                                tooltip: 'Cambiar estado',
                                onPressed: () => setState(
                                  () => statusStepConfirmed = false,
                                ),
                                visualDensity: VisualDensity.compact,
                                padding: EdgeInsets.zero,
                                constraints: const BoxConstraints(
                                  minWidth: 36,
                                  minHeight: 36,
                                ),
                              ),
                              CorpusTablerIcon(
                                GameStatusUi.iconForString(reviewStatus),
                                size: 20,
                                color: statusColor(reviewStatus),
                              ),
                              const SizedBox(width: 8),
                              Text(
                                GameStatus.labelForString(reviewStatus),
                                style: TextStyle(
                                  fontSize: 16,
                                  fontWeight: FontWeight.bold,
                                  color: statusColor(reviewStatus),
                                ),
                              ),
                            ],
                          ),
                        ],
                        if (statusStepConfirmed) ...[
                          const SizedBox(height: 16),
                          if (!isDesktop) ...[
                            buildCompletionSection(),
                            if (reviewStatus == 'beaten' ||
                                reviewStatus == 'playing')
                              const SizedBox(height: 24),
                            buildRatingSection(),
                            if (reviewStatus == 'beaten' ||
                                reviewStatus == 'abandoned') ...[
                              const SizedBox(height: 16),
                              buildCommentSection(),
                              const SizedBox(height: 12),
                            ],
                            buildExtraInfoSection(),
                          ] else if (!isCollectionOnlyStatus(reviewStatus)) ...[
                            Row(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                SizedBox(
                                  width: 320,
                                  child: Column(
                                    crossAxisAlignment:
                                        CrossAxisAlignment.start,
                                    children: [
                                      buildCompletionSection(),
                                      const SizedBox(height: 16),
                                      buildRatingSection(),
                                      if (reviewStatus != 'playing') ...[
                                        const SizedBox(height: 16),
                                        buildExtraInfoSection(),
                                      ],
                                    ],
                                  ),
                                ),
                                const SizedBox(width: 32),
                                Expanded(
                                  child: reviewStatus == 'playing'
                                      ? buildExtraInfoSection()
                                      : buildCommentSection(),
                                ),
                              ],
                            ),
                          ],
                        ],
                      ],
                    ),
                  ),
                ),
              ),
            ),
          ),
                  if (statusStepConfirmed) ...[
                    // ── Botón guardar ─────────────────────────────────────
                    const SizedBox(height: 24),
                    Padding(
                      padding: EdgeInsets.symmetric(
                        horizontal: horizontalPadding,
                      ),
                      child: SizedBox(
                        width: double.infinity,
                        height: 50,
                        child: ElevatedButton(
                          onPressed: isLocalSaving
                              ? null
                              : () async {
                                  if (!isCollectionOnlyStatus(reviewStatus)) {
                                    if (reviewPlayedFrom != null &&
                                        reviewPlayedUntil != null &&
                                        reviewPlayedFrom!.isAfter(
                                          reviewPlayedUntil!,
                                        )) {
                                      ScaffoldMessenger.of(context).showSnackBar(
                                        const SnackBar(
                                          content: Text(
                                            'La fecha de inicio no puede ser posterior a la fecha de fin',
                                          ),
                                        ),
                                      );
                                      return;
                                    }

                                    final rawPlayTime = playTimeController.text
                                        .trim()
                                        .replaceAll(',', '.');
                                    if (rawPlayTime.isNotEmpty) {
                                      final parsedHours = double.tryParse(
                                        rawPlayTime,
                                      );
                                      if (parsedHours == null ||
                                          parsedHours < 0) {
                                        ScaffoldMessenger.of(
                                          context,
                                        ).showSnackBar(
                                          const SnackBar(
                                            content: Text(
                                              'Introduce un tiempo de juego válido (≥ 0)',
                                            ),
                                          ),
                                        );
                                        return;
                                      }
                                    }

                                    if (reviewIsReplay) {
                                      final parsedReplay = int.tryParse(
                                        replayNumberController.text.trim(),
                                      );
                                      if (parsedReplay != null &&
                                          parsedReplay <= 0) {
                                        ScaffoldMessenger.of(
                                          context,
                                        ).showSnackBar(
                                          const SnackBar(
                                            content: Text(
                                              'El número de rejugada debe ser mayor que 0',
                                            ),
                                          ),
                                        );
                                        return;
                                      }
                                    }
                                  }

                                  setState(() => isLocalSaving = true);
                                  var savedAndClosed = false;
                                  try {
                                    final success = await widget.onSave(
                                      reviewId: reviewId,
                                      rating: ratingNotifier.value,
                                      ratingGameplay: gameplayNotifier.value,
                                      ratingNarrative: narrativeNotifier.value,
                                      ratingSoundtrack:
                                          soundtrackNotifier.value,
                                      ratingVisuals: visualsNotifier.value,
                                      comment: reviewCommentController.text,
                                      status: reviewStatus,
                                      completionType:
                                          isCollectionOnlyStatus(reviewStatus)
                                          ? 'none'
                                          : reviewCompletionType,
                                      isReplay:
                                          !isCollectionOnlyStatus(
                                            reviewStatus,
                                          ) &&
                                          reviewIsReplay,
                                      replayNumber: reviewIsReplay
                                          ? (int.tryParse(
                                                  replayNumberController.text
                                                      .trim(),
                                                ) ??
                                                reviewReplayNumber)
                                          : null,
                                      platform: reviewPlatform,
                                      playTimeHours: double.tryParse(
                                        playTimeController.text
                                            .trim()
                                            .replaceAll(',', '.'),
                                      ),
                                      playedFrom: reviewPlayedFrom,
                                      playedUntil: reviewPlayedUntil,
                                      progressPercent:
                                          progressNotifier.value > 0
                                          ? progressNotifier.value
                                          : null,
                                      reviewDate:
                                          (hasReview &&
                                              !userPickedReviewDate &&
                                              reviewStatus ==
                                                  initialReviewStatus)
                                          ? null
                                          : reviewDate,
                                      newImages: newImages,
                                      existingImages: existingImages,
                                      partnerIds: reviewPartnerIds,
                                    );
                                    if (!mounted || !context.mounted) return;
                                    if (success) {
                                      final route = ModalRoute.of(context);
                                      if (route != null && route.isCurrent) {
                                        savedAndClosed = true;
                                        Navigator.of(context).pop();
                                        AppNavigationController.instance
                                            .syncBrowserHistoryAfterProgrammaticPop();
                                      }
                                    }
                                  } catch (e) {
                                    if (mounted && context.mounted) {
                                      ScaffoldMessenger.of(
                                        context,
                                      ).showSnackBar(
                                        SnackBar(
                                          content: Text(
                                            'Error al guardar la reseña: $e',
                                          ),
                                        ),
                                      );
                                    }
                                  } finally {
                                    if (mounted && !savedAndClosed) {
                                      setState(() => isLocalSaving = false);
                                    }
                                  }
                                },
                          style: ElevatedButton.styleFrom(
                            backgroundColor: Theme.of(
                              context,
                            ).colorScheme.secondary,
                            foregroundColor: Theme.of(
                              context,
                            ).scaffoldBackgroundColor,
                          ),
                          child: isLocalSaving
                              ? SizedBox(
                                  width: 20,
                                  height: 20,
                                  child: CircularProgressIndicator(
                                    strokeWidth: 2,
                                    color: Theme.of(
                                      context,
                                    ).scaffoldBackgroundColor,
                                  ),
                                )
                              : Text(
                                  isCollectionOnlyStatus(reviewStatus) ||
                                          reviewStatus == 'playing'
                                      ? 'Guardar'
                                      : 'Guardar Reseña',
                                  style: const TextStyle(
                                    fontWeight: FontWeight.bold,
                                    fontSize: 16,
                                  ),
                                ),
                        ),
                      ),
                    ),
                  ],
                  ValueListenableBuilder<bool>(
                    valueListenable: SessionScope.of(context).floatingMobileNav,
                    builder: (context, _, _) => SizedBox(
                      height: 16.0 + getFloatingNavModalInset(context),
                    ),
                  ),
                ],
              ),
            );
  }
}
