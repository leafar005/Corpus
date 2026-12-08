import 'package:corpus/models/models.dart';
import 'package:corpus/repositories/activity_repository.dart';
import 'package:corpus/utils/comment_thread_utils.dart';
import 'package:corpus/utils/safe_change_notifier.dart';
import 'package:flutter/widgets.dart';
import 'package:image_picker/image_picker.dart';

/// Controlador compartido para el hilo de likes y comentarios de cualquier
/// `feed_post` (individual de reseña o post agrupado).
class PostThreadController extends SafeChangeNotifier {
  PostThreadController({
    String? initialPostId,
    this.reviewId,
    PostStats? initialStats,
    ActivityRepository? repo,
  }) : _injectedRepo = repo,
       _postId = _normalizePostId(initialPostId ?? initialStats?.postId),
       _likesCount = initialStats?.likesCount ?? 0,
       _hasLiked = initialStats?.likedByMe ?? false,
       _commentsCount = initialStats?.commentsCount ?? 0;

  static String? _normalizePostId(String? id) =>
      (id == null || id.isEmpty) ? null : id;

  final ActivityRepository? _injectedRepo;
  late final ActivityRepository _repo = _injectedRepo ?? ActivityRepository();
  final String? reviewId;

  String? _postId;
  int _likesCount;
  int _commentsCount;
  bool _hasLiked;
  List<Map<String, dynamic>> _comments = [];
  List<Map<String, dynamic>> _threadedComments = const [];
  bool _isLoading = true;
  bool _isSubmitting = false;
  bool _isTogglingLike = false;
  final Set<String> _deletingCommentIds = <String>{};
  String? _replyToCommentId;
  String? _replyToUsername;
  String? _replyPrefix;

  String? get postId => _postId;
  int get likesCount => _likesCount;
  int get commentsCount =>
      _comments.isNotEmpty ? _comments.length : _commentsCount;
  bool get hasLiked => _hasLiked;
  List<Map<String, dynamic>> get comments => _comments;
  List<Map<String, dynamic>> get threadedComments => _threadedComments;
  bool get isLoading => _isLoading;
  bool get isSubmitting => _isSubmitting;
  String? get replyToCommentId => _replyToCommentId;
  String? get replyToUsername => _replyToUsername;

  String _stripActiveReplyPrefix(String text) {
    final activePrefix = _replyPrefix;
    if (activePrefix != null && text.startsWith(activePrefix)) {
      return text.substring(activePrefix.length);
    }
    return text;
  }

  /// Inicia una respuesta a [comment], actualizando el prefijo `@usuario` en [textController].
  void startReply(
    Map<String, dynamic> comment,
    TextEditingController textController, [
    FocusNode? focusNode,
  ]) {
    final commentId = comment['id'];
    if (commentId is! String || commentId.isEmpty) return;

    final user = comment['users'] as Map<String, dynamic>?;
    final rawUsername =
        (user?['username'] ?? user?['display_name'])?.toString().trim();
    final targetUsername =
        (rawUsername != null && rawUsername.isNotEmpty) ? rawUsername : 'Usuario';
    final prefix = '@$targetUsername ';
    final withoutOldPrefix = _stripActiveReplyPrefix(textController.text);

    _replyToCommentId = commentId;
    _replyToUsername = targetUsername;
    _replyPrefix = prefix;
    textController.text = prefix + withoutOldPrefix;
    textController.selection = TextSelection.fromPosition(
      TextPosition(offset: textController.text.length),
    );
    notifyListeners();
    focusNode?.requestFocus();
  }

  /// Limpia la respuesta activa y opcionalmente elimina el prefijo `@usuario`.
  void clearReplyTarget([TextEditingController? textController]) {
    if (_replyToCommentId == null) return;
    _replyToCommentId = null;
    _replyToUsername = null;
    if (textController != null) {
      textController.text = _stripActiveReplyPrefix(textController.text);
    }
    _replyPrefix = null;
    notifyListeners();
  }

  void _setComments(List<Map<String, dynamic>> nextComments) {
    _comments = nextComments;
    _threadedComments = orderCommentsThreaded(nextComments);
  }

  PostStats? get currentStats => _postId == null
      ? null
      : PostStats(
          postId: _postId!,
          likesCount: _likesCount,
          commentsCount: commentsCount,
          likedByMe: _hasLiked,
        );

  String? get _currentUserId => _repo.currentUserId;

  void updatePostId(String? newPostId) {
    final normalized = _normalizePostId(newPostId);
    if (normalized == null || normalized == _postId) return;
    _postId = normalized;
    notifyListeners();
  }

  Future<String?> _ensurePostId() async {
    if (_postId != null) return _postId;
    if (reviewId == null) return null;
    _postId = _normalizePostId(
      await _repo.resolvePostIdForReview(reviewId!, create: true),
    );
    if (_postId != null) {
      notifyListeners();
    }
    return _postId;
  }

  Future<void> fetchInteractions({bool resolveLatestReviewPost = false}) async {
    final userId = _currentUserId;

    try {
      if ((_postId == null || resolveLatestReviewPost) && reviewId != null) {
        final resolved = _normalizePostId(
          await _repo.resolvePostIdForReview(reviewId!, create: false),
        );
        if (isDisposed) return;
        if (resolveLatestReviewPost || resolved != null) {
          _postId = resolved;
        }
      }

      final pid = _postId;
      if (pid == null) {
        _likesCount = 0;
        _hasLiked = false;
        _setComments(const []);
        _commentsCount = 0;
        _isLoading = false;
        notifyListeners();
        return;
      }

      final result = await _repo.fetchInteractions(pid, userId ?? '');
      if (isDisposed) return;
      _likesCount = result.likesCount;
      _hasLiked = userId != null && result.hasLiked;
      _setComments(result.comments);
      _commentsCount = result.comments.length;
      _isLoading = false;
      notifyListeners();
    } catch (e) {
      debugPrint('[PostThreadController] fetchInteractions failed: $e');
      if (isDisposed) return;
      _isLoading = false;
      notifyListeners();
    }
  }

  Future<void> toggleLike() async {
    final userId = _currentUserId;
    if (userId == null || _isTogglingLike || isDisposed) return;

    _isTogglingLike = true;
    final wasLiked = _hasLiked;
    final prevCount = _likesCount;
    _hasLiked = !wasLiked;
    _likesCount = (prevCount + (wasLiked ? -1 : 1)).clamp(0, 1 << 30);
    notifyListeners();

    try {
      final pid = await _ensurePostId();
      if (isDisposed) return;
      if (pid == null) {
        _hasLiked = wasLiked;
        _likesCount = prevCount;
        notifyListeners();
        return;
      }

      await _repo.toggleLike(
        postId: pid,
        userId: userId,
        currentlyLiked: wasLiked,
      );
    } catch (e) {
      if (!isDisposed) {
        _hasLiked = wasLiked;
        _likesCount = prevCount;
        notifyListeners();
      }
      rethrow;
    } finally {
      _isTogglingLike = false;
    }
  }

  Future<bool> submitComment({
    required String? content,
    XFile? commentImage,
    Map<String, dynamic>? attachedGame,
    String? parentCommentId,
  }) async {
    if (_isSubmitting || isDisposed) return false;
    final userId = _currentUserId;
    if (userId == null) return false;

    final trimmed = content?.trim() ?? '';
    if (trimmed.isEmpty && commentImage == null && attachedGame == null) {
      return false;
    }

    _isSubmitting = true;
    notifyListeners();

    try {
      final pid = await _ensurePostId();
      if (isDisposed || pid == null) return false;

      final targetParentId = parentCommentId ?? _replyToCommentId;
      final inserted = await _repo.submitComment(
        postId: pid,
        userId: userId,
        content: trimmed,
        commentImage: commentImage,
        attachedGame: attachedGame,
        parentCommentId: targetParentId,
      );
      if (isDisposed) return false;
      _replyToCommentId = null;
      _replyToUsername = null;
      _replyPrefix = null;
      if (inserted.isNotEmpty) {
        _setComments([..._comments, inserted]);
        _commentsCount = _comments.length;
      } else {
        await fetchInteractions();
      }
      return true;
    } finally {
      if (!isDisposed) {
        _isSubmitting = false;
        notifyListeners();
      }
    }
  }

  Future<void> deleteComment(String commentId, {String? imageUrl}) async {
    if (commentId.isEmpty || _deletingCommentIds.contains(commentId)) return;
    _deletingCommentIds.add(commentId);
    try {
      await _repo.deleteComment(commentId: commentId, imageUrl: imageUrl);
      if (isDisposed) return;
      final updated = _comments
          .where(
            (c) => c['id'] != commentId && c['parent_comment_id'] != commentId,
          )
          .toList();
      _setComments(updated);
      _commentsCount = updated.length;
      notifyListeners();
    } finally {
      _deletingCommentIds.remove(commentId);
    }
  }
}
