import 'dart:ui';

import 'package:corpus/routes/corpus_router.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../../models/models.dart';
import '../../repositories/activity_repository.dart';
import '../../state/session_state.dart';
import '../../widgets/corpus_network_image.dart';
import 'activity_formatters.dart';
import 'activity_story_controller.dart';
import 'widgets/story_bottom_bar.dart';
import 'widgets/story_slides.dart';

export 'activity_story_controller.dart' show StoryGroup;

/// Visor de "historias" generadas automáticamente a partir del feed de actividad.
class ActivityStoryViewer extends StatefulWidget {
  const ActivityStoryViewer({
    super.key,
    required this.groups,
    required this.initialGroupIndex,
    this.initialActivityIndex = 0,
    this.repository,
  });

  final List<StoryGroup> groups;
  final int initialGroupIndex;
  final int initialActivityIndex;
  final ActivityRepository? repository;

  @override
  State<ActivityStoryViewer> createState() => _ActivityStoryViewerState();
}

class _ActivityStoryViewerState extends State<ActivityStoryViewer>
    with SingleTickerProviderStateMixin {
  static const _slideDuration = Duration(seconds: 10);

  late final ActivityStoryController _controller;
  final _commentController = TextEditingController();
  final _commentFocusNode = FocusNode();
  final _scrollController = ScrollController();

  late final AnimationController _progressController;
  bool _hasPopped = false;

  @override
  void initState() {
    super.initState();
    _controller = ActivityStoryController(
      groups: widget.groups,
      initialGroupIndex: widget.initialGroupIndex,
      initialActivityIndex: widget.initialActivityIndex,
      repo: widget.repository,
      sessionState: SessionScope.of(context),
    );
    _progressController = AnimationController(
      vsync: this,
      duration: _slideDuration,
    )..addStatusListener(_onProgressComplete);
    _commentFocusNode.addListener(_onCommentFocusChanged);

    if (_controller.isEmpty) {
      WidgetsBinding.instance.addPostFrameCallback((_) {
        _closeViewer();
      });
      return;
    }

    _controller.init();
    _startSlide();
  }

  void _closeViewer() {
    if (_hasPopped || !mounted) return;
    _hasPopped = true;
    final nav = Navigator.of(context);
    if (nav.canPop()) {
      nav.pop();
    }
  }

  @override
  void dispose() {
    _commentFocusNode.removeListener(_onCommentFocusChanged);
    _commentController.dispose();
    _commentFocusNode.dispose();
    _scrollController.dispose();
    _progressController.dispose();
    _controller.dispose();
    super.dispose();
  }

  void _onCommentFocusChanged() {
    _togglePause(_commentFocusNode.hasFocus);
  }

  void _onProgressComplete(AnimationStatus status) {
    if (status == AnimationStatus.completed && !_controller.isPaused) {
      _handleNavResult(_controller.goNext());
    }
  }

  void _startSlide() {
    _progressController
      ..duration = _slideDuration
      ..reset();
    if (!_controller.isPaused) {
      _progressController.forward();
    }
  }

  void _handleNavResult(StoryNavResult result) {
    switch (result) {
      case StoryNavResult.closeViewer:
        _closeViewer();
      case StoryNavResult.resetCurrentSlide:
        _progressController.reset();
        if (!_controller.isPaused) {
          _progressController.forward();
        }
      case StoryNavResult.advancedSlide:
      case StoryNavResult.advancedGroup:
        _commentController.clear();
        if (_scrollController.hasClients) _scrollController.jumpTo(0);
        _startSlide();
    }
  }

  void _togglePause(bool paused) {
    if (!_controller.setPaused(paused)) return;
    if (paused) {
      _progressController.stop();
    } else {
      _progressController.forward();
    }
  }

  Future<void> _submitComment() async {
    try {
      final submitted = await _controller.submitComment(_commentController.text);
      if (submitted && mounted) {
        _commentController.clear();
      }
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text('Error al enviar comentario: $e')),
        );
      }
    }
  }

  void _openGameDetails(Map<String, dynamic> gameData) {
    _togglePause(true);
    context.openGameDetailsAdaptive(Game.fromMap(gameData)).then((_) {
      if (mounted) _togglePause(false);
    });
  }

  void _openFullReview(
    Map<String, dynamic> gameData,
    Map<String, dynamic> review,
  ) {
    final reviewPostId = PostStats.fromDynamic(review['_post'])?.postId;
    final postId = (reviewPostId != null && reviewPostId.isNotEmpty)
        ? reviewPostId
        : null;
    _togglePause(true);
    final navigator = Navigator.of(context);
    navigator.pop();
    navigator.context.pushReviewDetails(
      Game.fromMap(gameData),
      _controller.currentUserData,
      review,
      postId: postId,
    );
  }

  @override
  Widget build(BuildContext context) {
    if (_controller.isEmpty) {
      return const Scaffold(
        backgroundColor: Colors.black,
        body: SizedBox.shrink(),
      );
    }

    final cs = Theme.of(context).colorScheme;
    final isMobile =
        Theme.of(context).platform == TargetPlatform.iOS ||
        Theme.of(context).platform == TargetPlatform.android;

    return Scaffold(
      backgroundColor: cs.scrim,
      resizeToAvoidBottomInset: true,
      body: Focus(
        autofocus: true,
        onKeyEvent: (node, event) {
          if (event is KeyDownEvent) {
            if (event.logicalKey == LogicalKeyboardKey.arrowLeft) {
              _handleNavResult(_controller.goPrevious());
              return KeyEventResult.handled;
            } else if (event.logicalKey == LogicalKeyboardKey.arrowRight) {
              _handleNavResult(_controller.goNext());
              return KeyEventResult.handled;
            }
          }
          return KeyEventResult.ignored;
        },
        child: Dismissible(
          key: const Key('story_dismiss'),
          direction: isMobile ? DismissDirection.down : DismissDirection.none,
          resizeDuration: null,
          onUpdate: (details) {
            if (details.progress > 0) {
              if (!_controller.isPaused) _togglePause(true);
            } else {
              if (_controller.isPaused) _togglePause(false);
            }
          },
          onDismissed: (_) => _closeViewer(),
          child: ListenableBuilder(
            listenable: _controller,
            builder: (context, _) {
              final activity = _controller.currentActivity;
              final userData = _controller.currentUserData;
              final review = _controller.currentReview;
              final gameData = activity['games'] as Map<String, dynamic>? ?? {};
              final meta = activity['metadata'] as Map<String, dynamic>? ?? {};

              final gameTitle = gameData['title'] as String? ?? 'Juego desconocido';
              final coverUrl = gameData['cover_url'] as String?;
              final actionType =
                  activity['action_type'] as String? ?? 'status_change';
              final status =
                  meta['status'] as String? ?? review?['status'] as String?;
              final dateStr = ActivityFormatters.formatRelativeDate(
                activity['created_at'] as String? ?? '',
              );

              final userId = userData['id'] as String?;
              final isOwn = _controller.isOwnActivity;
              final displayName = ActivityFormatters.displayName(userData);
              final avatarUrl = userData['avatar_url'] as String?;

              final actionText = ActivityFormatters.actionText(
                actionType,
                status,
                isOwnActivity: isOwn,
              );
              final actionIcon = ActivityFormatters.actionIcon(
                actionType,
                status,
              );
              final actionColor = ActivityFormatters.actionColor(
                actionType,
                status,
                context,
              );

              final rating = review != null
                  ? (review['rating'] as num?)?.toDouble()
                  : (meta['rating'] as num?)?.toDouble();
              final comment =
                  review?['comment'] as String? ??
                  meta['comment'] as String? ??
                  '';
              final playTimeHours =
                  (review?['play_time_hours'] as num?)?.toDouble();
              final replayCount = review?['replay_count'] as int? ?? 0;

              return AnimatedSwitcher(
                duration: const Duration(milliseconds: 300),
                transitionBuilder: (child, animation) {
                  final isEntering = child.key == ValueKey(_controller.groupIndex);
                  final slideOffset = isEntering
                      ? _controller.slideDirection.toDouble()
                      : -_controller.slideDirection.toDouble();

                  final offsetAnimation = Tween<Offset>(
                    begin: Offset(slideOffset, 0.0),
                    end: Offset.zero,
                  ).animate(animation);

                  return SlideTransition(position: offsetAnimation, child: child);
                },
                child: Stack(
                  key: ValueKey(_controller.groupIndex),
                  fit: StackFit.expand,
                  children: [
                    if (coverUrl != null)
                      Positioned.fill(
                        child: RepaintBoundary(
                          child: ImageFiltered(
                            imageFilter: ImageFilter.blur(
                              sigmaX: 12,
                              sigmaY: 12,
                            ),
                            child: CorpusNetworkImage(
                              url: coverUrl,
                              cacheWidth: 96,
                              fit: BoxFit.cover,
                              width: double.infinity,
                              height: double.infinity,
                            ),
                          ),
                        ),
                      ),
                    Positioned.fill(
                      child: DecoratedBox(
                        decoration: BoxDecoration(
                          gradient: LinearGradient(
                            begin: Alignment.topCenter,
                            end: Alignment.bottomCenter,
                            colors: [
                              cs.scrim.withValues(alpha: 0.6),
                              cs.scrim.withValues(alpha: 0.35),
                              cs.scrim.withValues(alpha: 0.92),
                            ],
                          ),
                        ),
                      ),
                    ),
                    SafeArea(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.stretch,
                        children: [
                          StoryProgressBars(
                            totalCount:
                                _controller.groups[_controller.groupIndex]
                                    .activities
                                    .length,
                            currentIndex: _controller.activityIndex,
                            progressAnimation: _progressController,
                          ),
                          StoryHeader(
                            userId: userId,
                            avatarUrl: avatarUrl,
                            isOwn: isOwn,
                            displayName: displayName,
                            dateStr: dateStr,
                          ),
                          Expanded(
                            child: Stack(
                              children: [
                                SingleChildScrollView(
                                  controller: _scrollController,
                                  padding: EdgeInsets.fromLTRB(
                                    20,
                                    8,
                                    20,
                                    _controller.isReviewSlide ? 8 : 24,
                                  ),
                                  child: ActivityRepository.isGroupedActivity(
                                        activity,
                                      )
                                      ? StoryGroupedStatusSlide(
                                          activity: activity,
                                          actionIcon: actionIcon,
                                          actionColor: actionColor,
                                          isOwn: isOwn,
                                          displayName: displayName,
                                          status: status,
                                          onOpenGameDetails: _openGameDetails,
                                        )
                                      : activity['action_type'] == 'reviewed' &&
                                            review != null
                                      ? StoryReviewSlide(
                                          gameData: gameData,
                                          review: review,
                                          gameTitle: gameTitle,
                                          coverUrl: coverUrl,
                                          status: status,
                                          rating: rating,
                                          comment: comment,
                                          playTimeHours: playTimeHours,
                                          replayCount: replayCount,
                                          isOwn: isOwn,
                                          displayName: displayName,
                                          onOpenGameDetails: _openGameDetails,
                                          onOpenFullReview: _openFullReview,
                                        )
                                      : StoryStatusSlide(
                                          gameData: gameData,
                                          gameTitle: gameTitle,
                                          coverUrl: coverUrl,
                                          actionIcon: actionIcon,
                                          actionColor: actionColor,
                                          actionText: actionText,
                                          isOwn: isOwn,
                                          displayName: displayName,
                                          status: status,
                                          rating: rating,
                                          comment: comment,
                                          onOpenGameDetails: _openGameDetails,
                                        ),
                                ),
                                GestureDetector(
                                  onHorizontalDragUpdate: (_) {
                                    if (!_controller.isPaused) {
                                      _togglePause(true);
                                    }
                                  },
                                  onHorizontalDragEnd: (details) {
                                    _togglePause(false);
                                    final velocity =
                                        details.primaryVelocity ?? 0;
                                    if (velocity < -300) {
                                      _handleNavResult(
                                        _controller.goNextGroup(),
                                      );
                                    } else if (velocity > 300) {
                                      _handleNavResult(
                                        _controller.goPreviousGroup(),
                                      );
                                    }
                                  },
                                  child: Row(
                                    children: [
                                      Expanded(
                                        flex: 1,
                                        child: GestureDetector(
                                          behavior: HitTestBehavior.translucent,
                                          onTapDown: (_) => _togglePause(true),
                                          onTapUp: (_) => _togglePause(false),
                                          onTapCancel: () =>
                                              _togglePause(false),
                                          onTap: () => _handleNavResult(
                                            _controller.goPrevious(),
                                          ),
                                        ),
                                      ),
                                      Expanded(
                                        flex: 2,
                                        child: GestureDetector(
                                          behavior: HitTestBehavior.translucent,
                                          onTapDown: (_) => _togglePause(true),
                                          onTapUp: (_) => _togglePause(false),
                                          onTapCancel: () =>
                                              _togglePause(false),
                                        ),
                                      ),
                                      Expanded(
                                        flex: 1,
                                        child: GestureDetector(
                                          behavior: HitTestBehavior.translucent,
                                          onTapDown: (_) => _togglePause(true),
                                          onTapUp: (_) => _togglePause(false),
                                          onTapCancel: () =>
                                              _togglePause(false),
                                          onTap: () => _handleNavResult(
                                            _controller.goNext(),
                                          ),
                                        ),
                                      ),
                                    ],
                                  ),
                                ),
                              ],
                            ),
                          ),
                          if (_controller.isReviewSlide)
                            StoryBottomBar(
                              hasLiked: _controller.hasLiked,
                              likesCount: _controller.likesCount,
                              isSubmittingComment:
                                  _controller.isSubmittingComment,
                              commentController: _commentController,
                              commentFocusNode: _commentFocusNode,
                              onToggleLike: _controller.toggleLike,
                              onSubmitComment: _submitComment,
                            ),
                        ],
                      ),
                    ),
                  ],
                ),
              );
            },
          ),
        ),
      ),
    );
  }
}
