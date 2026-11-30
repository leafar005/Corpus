import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:corpus/repositories/activity_repository.dart';
import 'package:corpus/screens/activity/activity_story_controller.dart';
import 'package:corpus/state/session_state.dart';

class _FakeActivityRepository extends ActivityRepository {
  _FakeActivityRepository({
    this.shouldThrowOnToggleLike = false,
  });

  bool shouldThrowOnToggleLike;

  final List<List<String>> viewedCalls = [];
  int likesCountOnServer = 5;
  bool hasLikedOnServer = false;

  @override
  String? get currentUserId => 'me-1';

  @override
  Future<void> markStoriesViewed({
    required String userId,
    required List<String> activityIds,
  }) async {
    viewedCalls.add(List<String>.from(activityIds));
  }

  @override
  Future<ReviewInteractionsResult> fetchInteractions(
    String postId,
    String currentUserId,
  ) async {
    return ReviewInteractionsResult(
      comments: const [],
      likesCount: likesCountOnServer,
      hasLiked: hasLikedOnServer,
    );
  }

  @override
  Future<String?> resolvePostIdForReview(
    String reviewId, {
    bool create = false,
  }) async {
    return 'post-resolved-$reviewId';
  }

  @override
  Future<void> toggleLike({
    required String postId,
    required String userId,
    required bool currentlyLiked,
  }) async {
    if (shouldThrowOnToggleLike) {
      throw Exception('network error');
    }
    hasLikedOnServer = !currentlyLiked;
    likesCountOnServer += currentlyLiked ? -1 : 1;
  }
}

StoryGroup _buildGroup(String userId, List<Map<String, dynamic>> activities) {
  return StoryGroup(
    userData: {'id': userId, 'username': 'user_$userId'},
    activities: activities,
  );
}

void main() {
  group('ActivityStoryController (ARQ-19)', () {
    test('handles empty or activity-less groups without Supabase.initialize', () {
      final repo = _FakeActivityRepository();
      final session = SessionState();
      addTearDown(session.dispose);

      final controller = ActivityStoryController(
        groups: [
          _buildGroup('u1', const []),
        ],
        initialGroupIndex: 0,
        repo: repo,
        sessionState: session,
      );
      addTearDown(controller.dispose);

      expect(controller.isEmpty, isTrue);
      expect(controller.isOwnActivity, isFalse);
      expect(controller.goNext(), StoryNavResult.closeViewer);
      expect(controller.goPrevious(), StoryNavResult.closeViewer);
    });

    test('navigates across slides and groups forward/backward and handles pause', () {
      final repo = _FakeActivityRepository();
      final session = SessionState();
      addTearDown(session.dispose);

      final controller = ActivityStoryController(
        groups: [
          _buildGroup('u1', [
            {'id': 'a1', 'status': 'playing'},
            {'id': 'a2', 'status': 'beaten'},
          ]),
          _buildGroup('u2', [
            {'id': 'b1', 'status': 'completed'},
          ]),
        ],
        initialGroupIndex: 0,
        repo: repo,
        sessionState: session,
      );
      addTearDown(controller.dispose);

      expect(controller.groupIndex, 0);
      expect(controller.activityIndex, 0);

      // Pause toggle
      expect(controller.setPaused(true), isTrue);
      expect(controller.isPaused, isTrue);
      expect(controller.setPaused(true), isFalse);

      // Slide 0 -> Slide 1 in Group 0
      expect(controller.goNext(), StoryNavResult.advancedSlide);
      expect(controller.groupIndex, 0);
      expect(controller.activityIndex, 1);

      // Group 0 -> Group 1
      expect(controller.goNext(), StoryNavResult.advancedGroup);
      expect(controller.groupIndex, 1);
      expect(controller.activityIndex, 0);

      // End of last group closes viewer
      expect(controller.goNext(), StoryNavResult.closeViewer);

      // Navigate backwards
      expect(controller.goPrevious(), StoryNavResult.advancedGroup);
      expect(controller.groupIndex, 0);
      expect(controller.activityIndex, 1);

      expect(controller.goPrevious(), StoryNavResult.advancedSlide);
      expect(controller.groupIndex, 0);
      expect(controller.activityIndex, 0);

      // At very first slide
      expect(controller.goPrevious(), StoryNavResult.resetCurrentSlide);

      // Direct group jumps
      expect(controller.goNextGroup(), StoryNavResult.advancedGroup);
      expect(controller.groupIndex, 1);
      expect(controller.goNextGroup(), StoryNavResult.closeViewer);
      expect(controller.goPreviousGroup(), StoryNavResult.advancedGroup);
      expect(controller.groupIndex, 0);
    });

    testWidgets(
      'init marks story viewed in SessionState post-frame and syncs repository',
      (tester) async {
        final repo = _FakeActivityRepository();
        final session = SessionState();
        addTearDown(session.dispose);

        final controller = ActivityStoryController(
          groups: [
            _buildGroup('u2', [
              {
                'id': 'story-100',
                'status': 'completed',
                'post_id': 'post-100',
                '_review': {'id': 'rev-1'},
                '_post': {
                  'id': 'post-100',
                  'likes_count': 2,
                  'liked_by_me': false,
                },
              },
            ]),
          ],
          initialGroupIndex: 0,
          repo: repo,
          sessionState: session,
        );
        addTearDown(controller.dispose);

        controller.init();
        await tester.pumpWidget(const SizedBox.shrink());
        await tester.pump();

        expect(session.viewedStoryIds.value, contains('story-100'));
        expect(repo.viewedCalls, [
          ['story-100'],
        ]);
        expect(controller.likesCount, 5);
        expect(controller.hasLiked, isFalse);
      },
    );

    testWidgets(
      'toggleLike updates optimistically and rolls back on failure',
      (tester) async {
        final repo = _FakeActivityRepository(shouldThrowOnToggleLike: false);
        final session = SessionState();
        addTearDown(session.dispose);

        final controller = ActivityStoryController(
          groups: [
            _buildGroup('u2', [
              {
                'id': 'story-200',
                'status': 'completed',
                'post_id': 'post-200',
                '_review': {'id': 'rev-2'},
                '_post': {
                  'id': 'post-200',
                  'likes_count': 5,
                  'liked_by_me': false,
                },
              },
            ]),
          ],
          initialGroupIndex: 0,
          repo: repo,
          sessionState: session,
        );
        addTearDown(controller.dispose);

        controller.init();
        await tester.pumpWidget(const SizedBox.shrink());
        await tester.pump();

        // Successful like
        await controller.toggleLike();
        expect(controller.hasLiked, isTrue);
        expect(controller.likesCount, 6);

        // Failing unlike triggers optimistic change then rolls back
        repo.shouldThrowOnToggleLike = true;
        final future = controller.toggleLike();
        expect(controller.hasLiked, isFalse);
        expect(controller.likesCount, 5);

        await future;
        expect(controller.hasLiked, isTrue);
        expect(controller.likesCount, 6);
      },
    );
  });
}
