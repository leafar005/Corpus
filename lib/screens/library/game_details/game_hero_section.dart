import 'package:corpus/widgets/corpus_section_title.dart';
import 'package:flutter/material.dart';
import 'package:corpus/widgets/corpus_tabler_icon.dart';
import 'package:corpus/widgets/corpus_icon_kind.dart';

import 'game_details_controller.dart';
import 'game_reviews_card.dart';
import 'package:corpus/routes/corpus_router.dart';
import '../../../models/models.dart';
import '../../../widgets/full_screen_gallery.dart';
import '../../../theme/corpus_theme_extension.dart';
import '../../../widgets/corpus_network_image.dart';
import '../../../widgets/corpus_user_avatar.dart';
import '../../../widgets/design/corpus_button.dart';
import 'package:corpus/utils/game_status_ui.dart';
import 'package:corpus/utils/igdb_constants.dart';
import '../../../widgets/p5r_dynamic_frame.dart';
import '../../../state/session_state.dart';
import 'package:corpus/routes/app_navigation_controller.dart';

class GameHeroSection extends StatelessWidget {
  final Game gameData;
  final GameDetailsController controller;
  final bool isDesktop;

  final VoidCallback onShowReviewModal;
  final void Function(Review review) onEditReview;
  final void Function(Review review) onDeleteReview;

  final int? resolvedCategory;
  final String? categoryLabel;
  final ({int id, String? name})? originalGame;
  final void Function(({int id, String? name}))? onNavigateToGame;

  final Widget tabsSliver;
  final Widget tabContentSliver;

  const GameHeroSection({
    super.key,
    required this.gameData,
    required this.controller,
    required this.isDesktop,
    required this.onShowReviewModal,
    required this.onEditReview,
    required this.onDeleteReview,
    this.resolvedCategory,
    this.categoryLabel,
    this.originalGame,
    this.onNavigateToGame,
    required this.tabsSliver,
    required this.tabContentSliver,
  });

  Future<void> _showFriendGameActivity(
    BuildContext context,
    Map<String, dynamic> user,
    String status,
  ) async {
    final friendId = user['id'];
    if (friendId == null) return;

    final igdbId = gameData.igdbId;
    if (igdbId == 0) return;

    BuildContext? dialogContext;
    var dialogOpen = true;
    showDialog<void>(
      context: context,
      barrierDismissible: false,
      routeSettings: const RouteSettings(name: 'loading_dialog'),
      builder: (dCtx) {
        dialogContext = dCtx;
        return const PopScope(
          canPop: false,
          child: Center(child: CircularProgressIndicator()),
        );
      },
    );

    void closeLoadingDialog() {
      if (!dialogOpen) return;
      dialogOpen = false;
      final dCtx = dialogContext;
      if (dCtx != null && dCtx.mounted) {
        Navigator.of(dCtx).pop();
      }
    }

    try {
      final data = await controller.fetchFriendActivityForGame(
        userId: friendId,
        gameId: igdbId,
      );

      closeLoadingDialog();
      if (!context.mounted) return;

      if (data.review != null) {
        context.pushReviewDetails(
          gameData,
          user,
          data.review!,
          postId: PostStats.fromDynamic(data.review!['_post'])?.postId,
        );
      } else {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(
            content: Text('Este estado no tiene una reseña asociada.'),
          ),
        );
      }
    } catch (e) {
      closeLoadingDialog();
      if (!context.mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text('Error al cargar la actividad: $e')),
      );
    }
  }

  Widget _buildFriendsWithGame(BuildContext context) {
    final friendsWithGame = controller.friendsWithGame;
    if (friendsWithGame.isEmpty) {
      return const SliverToBoxAdapter(child: SizedBox.shrink());
    }

    return SliverToBoxAdapter(
      child: Padding(
        padding: EdgeInsets.only(
          top: 12,
          bottom: 8,
          left: isDesktop ? 0 : 24,
          right: isDesktop ? 0 : 24,
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            const Text(
              '¿Quién lo tiene?',
              style: TextStyle(fontSize: 20, fontWeight: FontWeight.bold),
            ),
            const SizedBox(height: 12),
            Wrap(
              spacing: 8,
              runSpacing: 8,
              children: friendsWithGame.map((f) {
                final user = f['users'] as Map<String, dynamic>? ?? {};
                final avatarUrl = user['avatar_url'] as String?;
                final displayName =
                    user['display_name'] as String? ??
                    user['username'] as String? ??
                    '?';
                final status = f['status'] as String? ?? 'wishlist';
                final rating = f['rating'] != null
                    ? double.tryParse(f['rating'].toString())
                    : null;
                String formattedRating = '';
                if (rating != null) {
                  formattedRating = rating == rating.truncateToDouble()
                      ? rating.toInt().toString()
                      : rating.toStringAsFixed(1);
                }

                final statusColor = GameStatusUi.colorForString(context, status);
                final statusIcon = GameStatusUi.iconForString(status);
                final statusLabel = status == 'wishlist'
                    ? 'Lo quiere'
                    : GameStatus.labelForString(status);
                return GestureDetector(
                  onTap: () => _showFriendGameActivity(context, user, status),
                  child: Tooltip(
                    message: '$displayName · $statusLabel',
                    child: Stack(
                      clipBehavior: Clip.none,
                      children: [
                        CorpusUserAvatar(
                          url: avatarUrl,
                          radius: 34,
                          fallbackIconSize: 34,
                        ),
                        Positioned(
                          bottom: -2,
                          right: -2,
                          child:
                              (status == 'beaten' || status == 'completed') &&
                                  rating != null
                              ? Container(
                                  width: 28,
                                  height: 28,
                                  padding: const EdgeInsets.all(2),
                                  decoration: BoxDecoration(
                                    color: const Color(0xFFF2EAE9),
                                    shape: BoxShape.circle,
                                    border: Border.all(
                                      color: Colors.black12,
                                      width: 1,
                                    ),
                                  ),
                                  alignment: Alignment.center,
                                  child: FittedBox(
                                    fit: BoxFit.scaleDown,
                                    child: Text(
                                      formattedRating,
                                      maxLines: 1,
                                      softWrap: false,
                                      style: const TextStyle(
                                        color: Colors.black87,
                                        fontWeight: FontWeight.w700,
                                        fontSize: 12,
                                        height: 1.0,
                                      ),
                                    ),
                                  ),
                                )
                              : Container(
                                  padding: const EdgeInsets.all(6),
                                  decoration: BoxDecoration(
                                    color: statusColor,
                                    shape: BoxShape.circle,
                                  ),
                                  child: CorpusTablerIcon(
                                    statusIcon,
                                    size: 18,
                                    color: Colors.white,
                                  ),
                                ),
                        ),
                      ],
                    ),
                  ),
                );
              }).toList(),
            ),
          ],
        ),
      ),
    );
  }

  void _openEditOrFallbackReview(BuildContext context) {
    if (controller.isLoadingUserData) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text('Cargando tus datos, inténtalo en un momento.'),
        ),
      );
      return;
    }
    if (controller.reviews.isNotEmpty) {
      onEditReview(controller.reviews.first);
      return;
    }
    onShowReviewModal();
  }

  Future<void> _confirmAndDeleteFromLibrary(BuildContext context) async {
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (dialogContext) => AlertDialog(
        title: const Text('Borrar juego'),
        content: const Text(
          '¿Estás seguro de que quieres eliminar este juego de tu biblioteca? Se borrarán todas las reseñas y rejugadas asociadas.',
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(dialogContext, false),
            child: const Text('Cancelar'),
          ),
          TextButton(
            onPressed: () {
              Navigator.pop(dialogContext, true);
              AppNavigationController.instance
                  .syncBrowserHistoryAfterProgrammaticPop();
            },
            child: const Text(
              'Borrar',
              style: TextStyle(color: Colors.red),
            ),
          ),
        ],
      ),
    );
    if (confirmed != true || !context.mounted) return;

    try {
      await controller.deleteFromLibrary();
      if (!context.mounted) return;
      SessionScope.of(context).notifyLibraryUpdated();
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Juego eliminado de la biblioteca')),
      );
    } catch (e) {
      if (!context.mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text('Error al eliminar de la biblioteca: $e')),
      );
    }
  }

  Widget _buildStatusButton(BuildContext context) {
    if (controller.isGuest) {
      return const SizedBox(
        width: double.infinity,
        child: ElevatedButton(
          onPressed: null,
          child: Text('Iniciar sesión para registrar'),
        ),
      );
    }

    final inLibrary = controller.inLibrary;
    final status = controller.status;

    final color = inLibrary
        ? GameStatusUi.colorForString(context, status)
        : Theme.of(context).colorScheme.primary;

    final btnText = inLibrary
        ? GameStatus.labelForString(status)
        : 'Añadir a Biblioteca';

    final icon = inLibrary
        ? GameStatusUi.iconForString(status)
        : CorpusIconKind.add;
    final textColor = color == Theme.of(context).colorScheme.secondary
        ? Theme.of(context).scaffoldBackgroundColor
        : Colors.white;

    return Row(
      children: [
        Expanded(
          child: CorpusButton(
            onPressed: () {
              if (inLibrary) {
                _openEditOrFallbackReview(context);
              } else {
                onShowReviewModal();
              }
            },
            icon: icon,
            label: btnText,
            backgroundColor: color,
            foregroundColor: textColor,
            expand: true,
            height: 50,
          ),
        ),
        if (inLibrary) ...[
          const SizedBox(width: 8),
          PopupMenuButton<String>(
            tooltip: 'Opciones',
            offset: const Offset(0, 50),
            shape: RoundedRectangleBorder(
              borderRadius: CorpusThemeExtension.of(context).radiusMedium,
            ),
            child: Builder(
              builder: (context) {
                final ext = CorpusThemeExtension.of(context);
                final menuBgColor = Colors.grey.shade900;
                const menuIconColor = Colors.white;

                if (ext.useDynamicFrames) {
                  return P5rDynamicFrame(
                    backgroundColor: menuBgColor,
                    padding: EdgeInsets.zero,
                    borderColor: Colors.black,
                    borderWidth: 2,
                    child: const SizedBox(
                      width: 50,
                      height: 50,
                      child: Center(
                        child: CorpusTablerIcon(
                          CorpusIconKind.moreVert,
                          color: menuIconColor,
                          size: 20,
                        ),
                      ),
                    ),
                  );
                } else {
                  return Material(
                    color: menuBgColor,
                    borderRadius: ext.radiusMedium,
                    elevation: inLibrary ? 0 : 2,
                    child: const SizedBox(
                      width: 50,
                      height: 50,
                      child: Center(
                        child: CorpusTablerIcon(
                          CorpusIconKind.moreVert,
                          color: menuIconColor,
                          size: 20,
                        ),
                      ),
                    ),
                  );
                }
              },
            ),
            onSelected: (value) async {
              if (value == 'add') {
                onShowReviewModal();
              } else if (value == 'edit') {
                _openEditOrFallbackReview(context);
              } else if (value == 'delete') {
                await _confirmAndDeleteFromLibrary(context);
              }
            },
            itemBuilder: (context) => <PopupMenuEntry<String>>[
              const PopupMenuItem<String>(
                value: 'add',
                child: Row(
                  children: [
                    CorpusTablerIcon(CorpusIconKind.add, size: 20),
                    SizedBox(width: 8),
                    Text('Añadir reseña'),
                  ],
                ),
              ),
              const PopupMenuItem<String>(
                value: 'edit',
                child: Row(
                  children: [
                    CorpusTablerIcon(CorpusIconKind.edit, size: 20),
                    SizedBox(width: 8),
                    Text('Editar'),
                  ],
                ),
              ),
              const PopupMenuItem<String>(
                value: 'delete',
                child: Row(
                  children: [
                    CorpusTablerIcon(
                      CorpusIconKind.delete,
                      size: 20,
                      color: Colors.redAccent,
                    ),
                    SizedBox(width: 8),
                    Text(
                      'Borrar juego',
                      style: TextStyle(color: Colors.redAccent),
                    ),
                  ],
                ),
              ),
            ],
          ),
        ],
      ],
    );
  }

  static int? _parseInt(dynamic value) {
    if (value is int) return value;
    if (value is num) return value.toInt();
    if (value == null) return null;
    return int.tryParse(value.toString());
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final enrichedData = controller.enrichedData;

    final String? coverUrl =
        gameData.coverUrl ?? enrichedData['cover_url'];

    final String name = gameData.title.isNotEmpty
        ? gameData.title
        : (enrichedData['title'] ??
              enrichedData['name'] ??
              'Desconocido');

    final hasDeveloper =
        gameData.developer != null &&
        gameData.developer != 'Desconocido' &&
        gameData.developer != 'Desarrollador desconocido';
    final developer = hasDeveloper
        ? gameData.developer!
        : (enrichedData['developer'] ?? 'Desconocido');
    final developerId = _parseInt(
      gameData.developerId ?? enrichedData['developer_id'],
    );

    final hasPublisher =
        gameData.publisher != null &&
        gameData.publisher!.isNotEmpty;
    final publisher = hasPublisher
        ? gameData.publisher!
        : enrichedData['publisher'];
    final publisherId = _parseInt(
      gameData.publisherId ?? enrichedData['publisher_id'],
    );

    String releaseDate = 'Fecha desconocida';
    final rawReleaseDate =
        gameData.releaseDate ?? enrichedData['release_date'];
    if (rawReleaseDate != null) {
      final date = DateTime.tryParse(rawReleaseDate.toString());
      if (date != null) {
        const months = [
          'Enero',
          'Febrero',
          'Marzo',
          'Abril',
          'Mayo',
          'Junio',
          'Julio',
          'Agosto',
          'Septiembre',
          'Octubre',
          'Noviembre',
          'Diciembre',
        ];
        releaseDate =
            '${date.day} de ${months[date.month - 1]} de ${date.year}';
      }
    }

    final ext = CorpusThemeExtension.of(context);
    final coverArtWidget = Container(
      decoration: BoxDecoration(
        borderRadius: ext.radiusMedium,
        boxShadow: [
          BoxShadow(
            color: Colors.black.withValues(alpha: 0.5),
            blurRadius: 15,
            offset: const Offset(0, 8),
          ),
        ],
      ),
      child: ClipRRect(
        borderRadius: ext.radiusMedium,
        child: AspectRatio(
          aspectRatio: 3 / 4,
          child: coverUrl != null
              ? CorpusNetworkImage(url: coverUrl, fit: BoxFit.cover)
              : Container(
                  color: theme.colorScheme.surfaceContainerHighest,
                  child: const CorpusTablerIcon(
                    CorpusIconKind.videogameAsset,
                    size: 50,
                  ),
                ),
        ),
      ),
    );

    final developerWidget = InkWell(
      borderRadius: BorderRadius.circular(4),
      onTap: developerId != null
          ? () {
              context.pushGroupGames(
                developer.toString(),
                developerId,
                isCompany: true,
              );
            }
          : null,
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          CorpusTablerIcon(
            CorpusIconKind.business,
            size: 16,
            color: theme.colorScheme.onSurface.withValues(alpha: 0.9),
          ),
          const SizedBox(width: 4),
          Flexible(
            child: Text(
              developer,
              style: TextStyle(
                fontSize: 16,
                color: theme.colorScheme.onSurface.withValues(alpha: 0.9),
                fontWeight: FontWeight.w500,
                shadows: theme.brightness == Brightness.dark
                    ? const [Shadow(color: Colors.black54, blurRadius: 4)]
                    : null,
              ),
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
            ),
          ),
        ],
      ),
    );

    final publisherWidget =
        (publisher != null && publisher.toString().isNotEmpty)
        ? InkWell(
            borderRadius: BorderRadius.circular(4),
            onTap: publisherId != null
                ? () {
                    context.pushGroupGames(
                      publisher.toString(),
                      publisherId,
                      isCompany: true,
                    );
                  }
                : null,
            child: Row(
              mainAxisSize: MainAxisSize.min,
              children: [
                CorpusTablerIcon(
                  CorpusIconKind.storefront,
                  size: 16,
                  color: theme.colorScheme.onSurface.withValues(alpha: 0.9),
                ),
                const SizedBox(width: 4),
                Flexible(
                  child: Text(
                    publisher,
                    style: TextStyle(
                      fontSize: 16,
                      color: theme.colorScheme.onSurface.withValues(alpha: 0.9),
                      fontWeight: FontWeight.w500,
                      shadows: theme.brightness == Brightness.dark
                          ? const [Shadow(color: Colors.black54, blurRadius: 4)]
                          : null,
                    ),
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                  ),
                ),
              ],
            ),
          )
        : null;

    final headerInfoWidget = Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      mainAxisAlignment: MainAxisAlignment.end,
      children: [
        if (resolvedCategory != null &&
            !IgdbConstants.isMainGame(resolvedCategory))
          Padding(
            padding: const EdgeInsets.only(bottom: 8.0),
            child: Wrap(
              spacing: 8,
              runSpacing: 8,
              crossAxisAlignment: WrapCrossAlignment.center,
              children: [
                Container(
                  padding: const EdgeInsets.symmetric(
                    horizontal: 8,
                    vertical: 4,
                  ),
                  decoration: BoxDecoration(
                    color: IgdbConstants.getCategoryColor(
                      resolvedCategory!,
                      themeSecondary: theme.colorScheme.secondary,
                    ),
                    borderRadius: BorderRadius.circular(4),
                  ),
                  child: Text(
                    categoryLabel ??
                        IgdbConstants.getCategoryName(resolvedCategory!),
                    style: const TextStyle(
                      fontSize: 12,
                      color: Colors.black87,
                      fontWeight: FontWeight.bold,
                    ),
                  ),
                ),
                if (originalGame != null)
                  ActionChip(
                    label: const Text('Ver juego original'),
                    avatar: const CorpusTablerIcon(
                      CorpusIconKind.arrowForward,
                      size: 16,
                    ),
                    onPressed: () {
                      if (onNavigateToGame != null) {
                        onNavigateToGame!(originalGame!);
                      }
                    },
                    backgroundColor: theme.colorScheme.surface.withValues(
                      alpha: 0.8,
                    ),
                    labelStyle: TextStyle(
                      color: theme.colorScheme.onSurface,
                      fontSize: 12,
                    ),
                    padding: EdgeInsets.zero,
                    visualDensity: VisualDensity.compact,
                  ),
              ],
            ),
          ),
        Text(
          name,
          style: TextStyle(
            fontSize: 28,
            fontWeight: FontWeight.w900,
            height: 1.1,
            color: theme.colorScheme.onSurface,
            shadows: theme.brightness == Brightness.dark
                ? const [Shadow(color: Colors.black54, blurRadius: 10)]
                : null,
          ),
          maxLines: 3,
          overflow: TextOverflow.ellipsis,
        ),
        const SizedBox(height: 8),
        Padding(
          padding: const EdgeInsets.symmetric(vertical: 4),
          child: isDesktop
              ? Row(
                  children: [
                    Flexible(child: developerWidget),
                    if (publisherWidget != null) ...[
                      Text(
                        '  ·  ',
                        style: TextStyle(
                          fontSize: 16,
                          color: theme.colorScheme.onSurface.withValues(
                            alpha: 0.5,
                          ),
                        ),
                      ),
                      Flexible(child: publisherWidget),
                    ],
                  ],
                )
              : Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    developerWidget,
                    if (publisherWidget != null) ...[
                      const SizedBox(height: 4),
                      publisherWidget,
                    ],
                  ],
                ),
        ),
        const SizedBox(height: 4),
        Row(
          children: [
            CorpusTablerIcon(
              CorpusIconKind.calendarToday,
              size: 16,
              color: theme.colorScheme.onSurface.withValues(alpha: 0.7),
            ),
            const SizedBox(width: 4),
            Flexible(
              child: Text(
                releaseDate,
                maxLines: 2,
                overflow: TextOverflow.ellipsis,
                style: TextStyle(
                  fontSize: 14,
                  color: theme.colorScheme.onSurface.withValues(alpha: 0.7),
                  shadows: theme.brightness == Brightness.dark
                      ? const [Shadow(color: Colors.black54, blurRadius: 4)]
                      : null,
                ),
              ),
            ),
          ],
        ),
      ],
    );

    final interactiveWidget = Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        _buildStatusButton(context),
        GameReviewsCard(
          reviews: controller.reviews,
          gameData: gameData,
          userData: controller.userData,
          partnersData: controller.partnersData,
          isDesktop: isDesktop,
          onEditReview: onEditReview,
          onDeleteReview: onDeleteReview,
          onShowFullScreenGallery: (context, urls, index) =>
              showFullScreenGallery(context, urls, index),
        ),
      ],
    );

    return SliverMainAxisGroup(
      slivers: [
        SliverPersistentHeader(
          pinned: true,
          delegate: _GameDetailsHeaderDelegate(
            topPadding: MediaQuery.paddingOf(context).top,
            backgroundColor: theme.scaffoldBackgroundColor,
            title: name,
            screenshotNotifier: controller.selectedScreenshotNotifier,
          ),
        ),
        if (isDesktop)
          SliverPadding(
            padding: const EdgeInsets.symmetric(
              horizontal: 40.0,
              vertical: 24.0,
            ),
            sliver: SliverCrossAxisGroup(
              slivers: [
                SliverConstrainedCrossAxis(
                  maxExtent: 280,
                  sliver: SliverMainAxisGroup(
                    slivers: [
                      SliverToBoxAdapter(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.stretch,
                          children: [
                            coverArtWidget,
                            const SizedBox(height: 24),
                            interactiveWidget,
                          ],
                        ),
                      ),
                      _buildFriendsWithGame(context),
                    ],
                  ),
                ),
                const SliverConstrainedCrossAxis(
                  maxExtent: 40,
                  sliver: SliverToBoxAdapter(child: SizedBox.shrink()),
                ),
                SliverCrossAxisExpanded(
                  flex: 1,
                  sliver: SliverMainAxisGroup(
                    slivers: [
                      SliverToBoxAdapter(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            headerInfoWidget,
                            const SizedBox(height: 12),
                          ],
                        ),
                      ),
                      tabsSliver,
                      tabContentSliver,
                    ],
                  ),
                ),
              ],
            ),
          )
        else
          SliverMainAxisGroup(
            slivers: [
              SliverToBoxAdapter(
                child: Padding(
                  padding: const EdgeInsets.all(24.0),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Row(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          SizedBox(width: 120, child: coverArtWidget),
                          const SizedBox(width: 16),
                          Expanded(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [headerInfoWidget],
                            ),
                          ),
                        ],
                      ),
                      const SizedBox(height: 24),
                      interactiveWidget,
                    ],
                  ),
                ),
              ),
              _buildFriendsWithGame(context),
              const SliverToBoxAdapter(child: SizedBox(height: 12)),
              tabsSliver,
              tabContentSliver,
            ],
          ),
      ],
    );
  }
}

class _GameDetailsHeaderDelegate extends SliverPersistentHeaderDelegate {
  final double topPadding;
  final String title;
  final Color backgroundColor;
  final ValueNotifier<String?> screenshotNotifier;

  _GameDetailsHeaderDelegate({
    required this.topPadding,
    required this.title,
    required this.backgroundColor,
    required this.screenshotNotifier,
  });

  @override
  double get minExtent => 56.0 + topPadding;

  @override
  double get maxExtent => 250.0 + topPadding;

  @override
  Widget build(
    BuildContext context,
    double shrinkOffset,
    bool overlapsContent,
  ) {
    final theme = Theme.of(context);
    final double maxShrink = maxExtent - minExtent;
    final double progress = maxShrink > 0
        ? (shrinkOffset / maxShrink).clamp(0.0, 1.0)
        : 0.0;
    final double titleOpacity = ((progress - 0.6) / 0.4).clamp(0.0, 1.0);
    final foregroundColor =
        Color.lerp(Colors.white, theme.colorScheme.onSurface, titleOpacity) ??
        theme.colorScheme.onSurface;

    return Container(
      color: backgroundColor,
      child: Stack(
        fit: StackFit.expand,
        children: [
          Positioned(
            top: -shrinkOffset * 0.5,
            left: 0,
            right: 0,
            height: maxExtent,
            child: Stack(
              children: [
                Positioned.fill(
                  child: ValueListenableBuilder<String?>(
                    valueListenable: screenshotNotifier,
                    builder: (context, selectedScreenshotUrl, _) {
                      return AnimatedSwitcher(
                        duration: const Duration(milliseconds: 1000),
                        child: selectedScreenshotUrl != null
                            ? CorpusNetworkImage(
                                url: selectedScreenshotUrl,
                                key: ValueKey(selectedScreenshotUrl),
                                fit: BoxFit.cover,
                                width: double.infinity,
                                height: double.infinity,
                              )
                            : Container(
                                key: const ValueKey('placeholder'),
                                color: backgroundColor,
                              ),
                      );
                    },
                  ),
                ),
                Positioned.fill(
                  child: DecoratedBox(
                    decoration: BoxDecoration(
                      color: Colors.black.withValues(alpha: 0.3),
                    ),
                  ),
                ),
                Positioned(
                  top: -2,
                  bottom: -2,
                  left: 0,
                  right: 0,
                  child: DecoratedBox(
                    decoration: BoxDecoration(
                      gradient: LinearGradient(
                        begin: Alignment.bottomCenter,
                        end: Alignment.topCenter,
                        stops: const [
                          0.0,
                          0.12,
                          0.22,
                          0.35,
                          0.5,
                          0.65,
                          0.8,
                          1.0,
                        ],
                        colors: [
                          backgroundColor,
                          backgroundColor.withValues(alpha: 0.9),
                          backgroundColor.withValues(alpha: 0.7),
                          backgroundColor.withValues(alpha: 0.5),
                          backgroundColor.withValues(alpha: 0.3),
                          backgroundColor.withValues(alpha: 0.15),
                          backgroundColor.withValues(alpha: 0.05),
                          Colors.transparent,
                        ],
                      ),
                    ),
                  ),
                ),
              ],
            ),
          ),
          Positioned(
            top: topPadding,
            left: 0,
            right: 0,
            height: 56.0,
            child: Container(
              color: backgroundColor.withValues(alpha: titleOpacity * 0.9),
              child: AppBar(
                backgroundColor: Colors.transparent,
                elevation: 0,
                leading: IconButton(
                  icon: CorpusTablerIcon(
                    CorpusIconKind.arrowBack,
                    color: foregroundColor,
                  ),
                  onPressed: () =>
                      AppNavigationController.instance.requestBack(context),
                ),
                title: titleOpacity > 0.01
                    ? CorpusPackAwareTitle(
                        title,
                        abbreviateIfLong: true,
                        baseFontSize: 20,
                        color: foregroundColor.withValues(alpha: titleOpacity),
                      )
                    : null,
                centerTitle: false,
              ),
            ),
          ),
        ],
      ),
    );
  }

  @override
  bool shouldRebuild(covariant _GameDetailsHeaderDelegate oldDelegate) {
    return topPadding != oldDelegate.topPadding ||
        title != oldDelegate.title ||
        backgroundColor != oldDelegate.backgroundColor ||
        screenshotNotifier != oldDelegate.screenshotNotifier;
  }
}
