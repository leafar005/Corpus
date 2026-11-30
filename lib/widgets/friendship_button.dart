import 'package:flutter/material.dart';
import 'package:corpus/widgets/corpus_tabler_icon.dart';
import 'package:corpus/widgets/corpus_icon_kind.dart';
import '../repositories/social_repository.dart';

class FriendshipButton extends StatefulWidget {
  final String targetUserId;
  final bool isIconOnly;
  final FriendshipStatus? initialStatus;
  final void Function(FriendshipStatus newStatus)? onStatusChanged;
  final SocialRepository? socialRepository;

  const FriendshipButton({
    super.key,
    required this.targetUserId,
    this.isIconOnly = false,
    this.initialStatus,
    this.onStatusChanged,
    this.socialRepository,
  });

  @override
  State<FriendshipButton> createState() => _FriendshipButtonState();
}

enum FriendshipStatus { loading, none, friends, sent, received, me }

class _FriendshipButtonState extends State<FriendshipButton> {
  late final SocialRepository _socialRepo =
      widget.socialRepository ?? SocialRepository();
  FriendshipStatus _status = FriendshipStatus.loading;
  bool _isProcessing = false;

  String get _myId => _socialRepo.currentUserId ?? '';

  @override
  void initState() {
    super.initState();
    if (widget.initialStatus != null) {
      _status = _myId == widget.targetUserId
          ? FriendshipStatus.me
          : widget.initialStatus!;
    } else {
      _checkStatus();
    }
  }

  @override
  void didUpdateWidget(covariant FriendshipButton oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.targetUserId != widget.targetUserId) {
      if (widget.initialStatus != null) {
        _status = _myId == widget.targetUserId
            ? FriendshipStatus.me
            : widget.initialStatus!;
      } else {
        _status = FriendshipStatus.loading;
        _checkStatus();
      }
    } else if (widget.initialStatus != null &&
        widget.initialStatus != oldWidget.initialStatus) {
      _status = _myId == widget.targetUserId
          ? FriendshipStatus.me
          : widget.initialStatus!;
    }
  }

  Future<void> _checkStatus() async {
    if (_myId.isEmpty) {
      if (mounted) setState(() => _status = FriendshipStatus.none);
      return;
    }
    if (_myId == widget.targetUserId) {
      if (mounted) setState(() => _status = FriendshipStatus.me);
      return;
    }

    try {
      final relation = await _socialRepo.fetchFriendshipRelation(
        widget.targetUserId,
      );

      if (!mounted) return;

      if (relation.status == null) {
        setState(() => _status = FriendshipStatus.none);
      } else if (relation.status == 'accepted') {
        setState(() => _status = FriendshipStatus.friends);
      } else if (relation.iSent) {
        setState(() => _status = FriendshipStatus.sent);
      } else {
        setState(() => _status = FriendshipStatus.received);
      }
    } catch (e) {
      debugPrint('Error checking friendship: $e');
      if (mounted) setState(() => _status = FriendshipStatus.none);
    }
  }

  Future<void> _sendRequest() async {
    if (_myId.isEmpty) return;
    setState(() => _isProcessing = true);
    try {
      await _socialRepo.sendFriendRequest(widget.targetUserId);
      if (mounted) {
        setState(() => _status = FriendshipStatus.sent);
        widget.onStatusChanged?.call(FriendshipStatus.sent);
      }
    } catch (e) {
      debugPrint('[FriendshipButton] Error enviando solicitud: $e');
      if (mounted) setState(() => _status = FriendshipStatus.none);
    }
    if (mounted) setState(() => _isProcessing = false);
  }

  Future<void> _cancelRequest() async {
    if (_myId.isEmpty) return;
    setState(() => _isProcessing = true);
    try {
      await _socialRepo.cancelSentRequest(widget.targetUserId);
      if (mounted) {
        setState(() => _status = FriendshipStatus.none);
        widget.onStatusChanged?.call(FriendshipStatus.none);
      }
    } catch (e) {
      debugPrint('[FriendshipButton] Error cancelando solicitud: $e');
      if (mounted) setState(() => _status = FriendshipStatus.sent);
    }
    if (mounted) setState(() => _isProcessing = false);
  }

  Future<void> _acceptRequest() async {
    if (_myId.isEmpty) return;
    setState(() => _isProcessing = true);
    try {
      await _socialRepo.acceptFriendRequest(widget.targetUserId);
      if (mounted) {
        setState(() => _status = FriendshipStatus.friends);
        widget.onStatusChanged?.call(FriendshipStatus.friends);
      }
    } catch (e) {
      debugPrint('[FriendshipButton] Error aceptando solicitud: $e');
      if (mounted) setState(() => _status = FriendshipStatus.received);
    }
    if (mounted) setState(() => _isProcessing = false);
  }

  Future<void> _removeFriend() async {
    if (_myId.isEmpty) return;
    setState(() => _isProcessing = true);
    try {
      await _socialRepo.removeFriend(widget.targetUserId);
      if (mounted) {
        setState(() => _status = FriendshipStatus.none);
        widget.onStatusChanged?.call(FriendshipStatus.none);
      }
    } catch (e) {
      debugPrint('[FriendshipButton] Error eliminando amistad: $e');
      if (mounted) setState(() => _status = FriendshipStatus.friends);
    }
    if (mounted) setState(() => _isProcessing = false);
  }

  @override
  Widget build(BuildContext context) {
    if (_status == FriendshipStatus.loading ||
        _myId.isEmpty ||
        _status == FriendshipStatus.me) {
      return const SizedBox.shrink();
    }

    if (_isProcessing) {
      return const SizedBox(
        width: 24,
        height: 24,
        child: CircularProgressIndicator(strokeWidth: 2),
      );
    }

    switch (_status) {
      case FriendshipStatus.none:
        if (widget.isIconOnly) {
          return IconButton(
            icon: const CorpusTablerIcon(CorpusIconKind.PersonAddAlt1Rounded),
            onPressed: _sendRequest,
            tooltip: 'Añadir amigo',
          );
        }
        return ElevatedButton.icon(
          onPressed: _sendRequest,
          icon: const CorpusTablerIcon(CorpusIconKind.PersonAddAlt1Rounded, size: 18),
          label: const Text('Añadir amigo'),
        );

      case FriendshipStatus.sent:
        if (widget.isIconOnly) {
          return IconButton(
            icon: CorpusTablerIcon(CorpusIconKind.CancelScheduleSendRounded,
              color: Theme.of(context).colorScheme.error,
            ),
            onPressed: _cancelRequest,
            tooltip: 'Cancelar solicitud',
          );
        }
        return OutlinedButton.icon(
          onPressed: _cancelRequest,
          icon: const CorpusTablerIcon(CorpusIconKind.CancelScheduleSendRounded, size: 18),
          label: const Text('Cancelar solicitud'),
          style: OutlinedButton.styleFrom(
            foregroundColor: Theme.of(context).colorScheme.error,
          ),
        );

      case FriendshipStatus.received:
        if (widget.isIconOnly) {
          return IconButton(
            icon: const CorpusTablerIcon(CorpusIconKind.CheckCircleRounded, color: Colors.green),
            onPressed: _acceptRequest,
            tooltip: 'Aceptar solicitud',
          );
        }
        return ElevatedButton.icon(
          onPressed: _acceptRequest,
          icon: const CorpusTablerIcon(CorpusIconKind.CheckCircleRounded, size: 18),
          label: const Text('Aceptar solicitud'),
          style: ElevatedButton.styleFrom(
            backgroundColor: Colors.green,
            foregroundColor: Colors.white,
          ),
        );

      case FriendshipStatus.friends:
        if (widget.isIconOnly) {
          return IconButton(
            icon: const CorpusTablerIcon(CorpusIconKind.PersonRemoveRounded),
            onPressed: _removeFriend,
            tooltip: 'Eliminar amigo',
          );
        }
        return OutlinedButton.icon(
          onPressed: _removeFriend,
          icon: const CorpusTablerIcon(CorpusIconKind.PersonRemoveRounded, size: 18),
          label: const Text('Amigos'),
        );
      default:
        return const SizedBox.shrink();
    }
  }
}
