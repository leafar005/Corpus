import 'package:corpus/models/models.dart';
import 'package:corpus/utils/game_status_ui.dart';
import 'package:corpus/repositories/activity_repository.dart';
import 'package:corpus/routes/app_navigation_controller.dart';
import 'package:corpus/routes/corpus_router.dart';
import 'package:corpus/screens/activity/activity_formatters.dart';
import 'package:corpus/screens/activity/widgets/comment_composer.dart';
import 'package:corpus/screens/activity/widgets/comment_thread_section.dart';
import 'package:corpus/screens/activity/widgets/post_action_bar.dart';
import 'package:corpus/screens/activity/widgets/post_thread_controller.dart';
import 'package:corpus/theme/corpus_theme_extension.dart';
import 'package:corpus/utils/format_utils.dart';
import 'package:corpus/widgets/corpus_icon_kind.dart';
import 'package:corpus/widgets/corpus_network_image.dart';
import 'package:corpus/widgets/corpus_section_title.dart';
import 'package:corpus/widgets/corpus_tabler_icon.dart';
import 'package:corpus/widgets/corpus_user_avatar.dart';
import 'package:flutter/material.dart';
import 'package:image_picker/image_picker.dart';

/// Pantalla de detalle para publicaciones agrupadas (varios juegos en un
/// mismo `feed_post`), con cuadrícula de juegos e hilo propio de likes y
/// comentarios.
class GroupedPostDetailsScreen extends StatefulWidget {
  const GroupedPostDetailsScreen({
    super.key,
    required this.postId,
    this.actorData,
    this.status,
    this.createdAt,
    this.initialGames,
    this.initialStats,
    this.focusComment = false,
    this.repository,
  });

  final String postId;
  final Map<String, dynamic>? actorData;
  final String? status;
  final String? createdAt;
  final List<Map<String, dynamic>>? initialGames;
  final PostStats? initialStats;
  final bool focusComment;
  final ActivityRepository? repository;

  @override
  State<GroupedPostDetailsScreen> createState() =>
      _GroupedPostDetailsScreenState();
}

class _GroupedPostDetailsScreenState extends State<GroupedPostDetailsScreen> {
  late final ActivityRepository _repo = widget.repository ?? ActivityRepository();
  late final PostThreadController _threadController;
  final TextEditingController _commentController = TextEditingController();
  final FocusNode _commentFocusNode = FocusNode();

  Map<String, dynamic>? _actorData;
  String? _status;
  String? _createdAt;
  List<Map<String, dynamic>> _games = [];
  bool _isLoadingItems = false;
  String? _itemsError;
  late bool _pendingFocusComment;

  XFile? _commentImage;
  Map<String, dynamic>? _selectedGameForComment;

  @override
  void initState() {
    super.initState();
    _actorData = widget.actorData;
    _status = widget.status;
    _createdAt = widget.createdAt;
    _pendingFocusComment = widget.focusComment;
    _games = widget.initialGames != null
        ? List<Map<String, dynamic>>.from(widget.initialGames!)
        : <Map<String, dynamic>>[];

    _threadController = PostThreadController(
      initialPostId: widget.postId,
      initialStats: widget.initialStats,
      repo: _repo,
    );
    _threadController.addListener(_maybeRequestPendingFocus);
    _threadController.fetchInteractions().then((_) => _maybeRequestPendingFocus());

    if (_games.isEmpty || _actorData == null || _status == null) {
      _loadPostItems();
    }
  }

  void _maybeRequestPendingFocus() {
    if (!mounted ||
        !_pendingFocusComment ||
        _isLoadingItems ||
        _threadController.isLoading) {
      return;
    }
    _pendingFocusComment = false;
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (mounted) _commentFocusNode.requestFocus();
    });
  }

  @override
  void dispose() {
    _threadController.removeListener(_maybeRequestPendingFocus);
    _threadController.dispose();
    _commentController.dispose();
    _commentFocusNode.dispose();
    super.dispose();
  }

  Future<void> _loadPostItems() async {
    setState(() {
      _isLoadingItems = true;
      _itemsError = null;
    });
    try {
      final items = await _repo.fetchPostItems(widget.postId);
      if (!mounted) return;
      if (items.isNotEmpty) {
        final first = items.first;
        final meta = first['metadata'] as Map<String, dynamic>? ?? {};
        final loadedGames = items
            .map((item) => item['games'])
            .whereType<Map<String, dynamic>>()
            .toList();
        setState(() {
          _actorData ??= first['users'] as Map<String, dynamic>?;
          _status ??= meta['status'] as String?;
          _createdAt ??= first['created_at'] as String?;
          if (loadedGames.isNotEmpty) {
            _games = loadedGames;
          }
        });
      }
    } catch (e) {
      debugPrint('[GroupedPostDetailsScreen] fetchPostItems failed: $e');
      if (mounted) {
        setState(() {
          _itemsError = 'No se pudieron cargar los juegos de esta publicación.';
        });
      }
    } finally {
      if (mounted) {
        setState(() => _isLoadingItems = false);
        _maybeRequestPendingFocus();
      }
    }
  }

  Future<void> _toggleLike() async {
    try {
      await _threadController.toggleLike();
    } catch (e) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text('No se pudo actualizar el like: $e')),
      );
    }
  }

  Future<void> _submitComment() async {
    final content = _commentController.text.trim();
    if (content.isEmpty &&
        _commentImage == null &&
        _selectedGameForComment == null) {
      return;
    }

    try {
      final sent = await _threadController.submitComment(
        content: content,
        commentImage: _commentImage,
        attachedGame: _selectedGameForComment,
      );
      if (!mounted || !sent) return;
      setState(() {
        _commentController.clear();
        _commentImage = null;
        _selectedGameForComment = null;
      });
    } catch (e) {
      if (!mounted) return;
      ScaffoldMessenger.of(
        context,
      ).showSnackBar(SnackBar(content: Text('Error al enviar comentario: $e')));
    }
  }

  Future<void> _deleteComment(String commentId, String? imageUrl) async {
    try {
      await _threadController.deleteComment(commentId, imageUrl: imageUrl);
      if (!mounted) return;
      ScaffoldMessenger.of(
        context,
      ).showSnackBar(const SnackBar(content: Text('Comentario eliminado')));
    } catch (e) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text('Error al eliminar comentario: $e')),
      );
    }
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final currentUserId = _repo.currentUserId;
    final actor = _actorData;
    final actorName = actor != null
        ? ActivityFormatters.displayName(actor)
        : 'Actividad';
    final username = (actor?['username'] as String?)?.trim();
    final avatarUrl = actor?['avatar_url'] as String?;
    final status = _status;
    final statusText = status != null && status.isNotEmpty
        ? GameStatus.labelForString(status)
        : '';
    final Widget? statusWidget = statusText.isEmpty
        ? null
        : Row(
            mainAxisSize: MainAxisSize.min,
            children: [
              CorpusTablerIcon(
                GameStatusUi.iconForString(status ?? ''),
                size: 18,
                color: theme.colorScheme.onSurfaceVariant,
              ),
              const SizedBox(width: 6),
              Flexible(
                child: Text(
                  statusText,
                  style: TextStyle(
                    fontSize: 16,
                    color: theme.colorScheme.onSurfaceVariant,
                  ),
                ),
              ),
            ],
          );
    final dateStr = _createdAt != null ? formatDateLong(_createdAt) : '';

    return Scaffold(
      backgroundColor: theme.scaffoldBackgroundColor,
      appBar: AppBar(
        leading: IconButton(
          icon: const CorpusTablerIcon(CorpusIconKind.arrowBack),
          onPressed: () =>
              AppNavigationController.instance.requestBack(context),
        ),
        title: const CorpusScreenTitle(
          'Publicación',
          abbreviateIfLong: true,
          trailingBalanceWidth:
              CorpusVisuallyBalancedTitle.defaultLeadingWidth,
        ),
        backgroundColor: Colors.transparent,
        elevation: 0,
      ),
      body: _isLoadingItems && _games.isEmpty
          ? const Center(child: CircularProgressIndicator())
          : Column(
              children: [
                Expanded(
                  child: SingleChildScrollView(
                    child: Padding(
                      padding: const EdgeInsets.all(16.0),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          // User Info
                          GestureDetector(
                            onTap: actor?['id'] == null
                                ? null
                                : () => context.pushProfile(
                                    userId: actor!['id'] as String,
                                  ),
                            child: Row(
                              children: [
                                CorpusUserAvatar(
                                  url: avatarUrl,
                                  radius: 24,
                                  backgroundColor:
                                      theme.colorScheme.surfaceContainerHighest,
                                  fallback: const Center(
                                    child: CorpusTablerIcon(
                                      CorpusIconKind.person,
                                    ),
                                  ),
                                ),
                                const SizedBox(width: 12),
                                Expanded(
                                  child: Column(
                                    crossAxisAlignment:
                                        CrossAxisAlignment.start,
                                    children: [
                                      Text(
                                        actorName,
                                        maxLines: 1,
                                        overflow: TextOverflow.ellipsis,
                                        style: const TextStyle(
                                          fontSize: 18,
                                          fontWeight: FontWeight.bold,
                                        ),
                                      ),
                                      if (username != null &&
                                          username.isNotEmpty)
                                        Text(
                                          '@$username',
                                          maxLines: 1,
                                          overflow: TextOverflow.ellipsis,
                                          style: TextStyle(
                                            fontSize: 14,
                                            color: theme
                                                .colorScheme
                                                .onSurfaceVariant,
                                          ),
                                        ),
                                    ],
                                  ),
                                ),
                              ],
                            ),
                          ),
                          if (statusWidget != null) ...[
                            const SizedBox(height: 16),
                            statusWidget,
                          ],
                          const SizedBox(height: 16),

                          // Game covers (100x140)
                          if (_games.isNotEmpty)
                            Wrap(
                              spacing: 14,
                              runSpacing: 16,
                              children: [
                                for (final game in _games)
                                  _GroupedGameTile(gameData: game),
                              ],
                            )
                          else if (_itemsError != null)
                            Row(
                              children: [
                                Expanded(
                                  child: Text(
                                    _itemsError!,
                                    style: theme.textTheme.bodyMedium?.copyWith(
                                      color: theme.colorScheme.error,
                                    ),
                                  ),
                                ),
                                TextButton(
                                  onPressed: _loadPostItems,
                                  child: const Text('Reintentar'),
                                ),
                              ],
                            )
                          else
                            Text(
                              'No se pudieron cargar los juegos de esta publicación.',
                              style: theme.textTheme.bodyMedium?.copyWith(
                                color: theme.colorScheme.onSurfaceVariant,
                              ),
                            ),

                          const SizedBox(height: 32),

                          // Date
                          if (dateStr.isNotEmpty)
                            Text(
                              dateStr,
                              style: TextStyle(
                                color: theme.colorScheme.onSurfaceVariant,
                                fontSize: 14,
                              ),
                            ),

                          const SizedBox(height: 16),
                          Divider(
                            color: theme.colorScheme.onSurface.withValues(
                              alpha: 0.24,
                            ),
                          ),
                          const SizedBox(height: 8),

                          ListenableBuilder(
                            listenable: _threadController,
                            builder: (context, _) {
                              if (_threadController.isLoading &&
                                  _threadController.comments.isEmpty) {
                                return const Padding(
                                  padding: EdgeInsets.symmetric(vertical: 24),
                                  child: Center(
                                    child: CircularProgressIndicator(),
                                  ),
                                );
                              }
                              return Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  // Like and Comment Buttons
                                  PostActionBar(
                                    outlined: true,
                                    likesCount: _threadController.likesCount,
                                    commentsCount:
                                        _threadController.comments.length,
                                    likedByMe: _threadController.hasLiked,
                                    onLikeTap: _toggleLike,
                                    onCommentTap: () =>
                                        _commentFocusNode.requestFocus(),
                                  ),
                                  const SizedBox(height: 24),

                                  // Comments List
                                  if (_threadController.comments.isNotEmpty) ...[
                                    CommentThreadSection(
                                      comments:
                                          _threadController.threadedComments,
                                      isPreThreaded: true,
                                      currentUserId: currentUserId,
                                      authorId: actor?['id'] as String?,
                                      onReply: (comment) =>
                                          _threadController.startReply(
                                            comment,
                                            _commentController,
                                            _commentFocusNode,
                                          ),
                                      onDeleteComment: _deleteComment,
                                    ),
                                    const SizedBox(height: 24),
                                  ],
                                ],
                              );
                            },
                          ),
                        ],
                      ),
                    ),
                  ),
                ),
                ListenableBuilder(
                  listenable: _threadController,
                  builder: (context, _) {
                    if (_isLoadingItems || _threadController.isLoading) {
                      return const SizedBox.shrink();
                    }
                    return CommentComposer(
                      controller: _commentController,
                      focusNode: _commentFocusNode,
                      isSubmitting: _threadController.isSubmitting,
                      onSubmit: _submitComment,
                      replyToCommentId: _threadController.replyToCommentId,
                      replyToUsername: _threadController.replyToUsername,
                      onClearReply: () => _threadController.clearReplyTarget(
                        _commentController,
                      ),
                      selectedImage: _commentImage,
                      onImageChanged: (img) =>
                          setState(() => _commentImage = img),
                      selectedGame: _selectedGameForComment,
                      onGameChanged: (game) =>
                          setState(() => _selectedGameForComment = game),
                      suggestedGames: _games,
                    );
                  },
                ),
              ],
            ),
    );
  }
}

class _GroupedGameTile extends StatelessWidget {
  const _GroupedGameTile({required this.gameData});

  final Map<String, dynamic> gameData;

  void _openGame(BuildContext context, Game game) {
    context.openGameDetailsAdaptive(game);
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final game = Game.fromMap(gameData);
    final title =
        (gameData['title'] ?? gameData['name'])?.toString() ?? 'Juego';
    final coverUrl = gameData['cover_url'] as String?;

    return SizedBox(
      width: 100,
      child: MouseRegion(
        cursor: SystemMouseCursors.click,
        child: GestureDetector(
          onTap: () => _openGame(context, game),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              ClipRRect(
                borderRadius: CorpusThemeExtension.of(context).radiusSmall,
                child: SizedBox(
                  width: 100,
                  height: 140,
                  child: coverUrl != null && coverUrl.isNotEmpty
                      ? CorpusNetworkImage(
                          url: coverUrl,
                          width: 100,
                          height: 140,
                          fit: BoxFit.cover,
                        )
                      : Container(
                          color: theme.primaryColorDark,
                          child: Center(
                            child: CorpusTablerIcon(
                              CorpusIconKind.videogameAsset,
                              color: theme.colorScheme.onSurface.withValues(
                                alpha: 0.54,
                              ),
                            ),
                          ),
                        ),
                ),
              ),
              const SizedBox(height: 6),
              Text(
                title,
                maxLines: 2,
                overflow: TextOverflow.ellipsis,
                style: const TextStyle(
                  fontSize: 13,
                  fontWeight: FontWeight.w600,
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
