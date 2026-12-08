import 'package:flutter/material.dart';
import 'package:corpus/widgets/corpus_icon_kind.dart';
import 'package:corpus/widgets/corpus_tabler_icon.dart';
import 'package:corpus/widgets/design/corpus_snackbar.dart';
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
  int _checkSeq = 0;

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
      _checkSeq++;
      _isProcessing = false;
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
      _checkSeq++;
      _status = _myId == widget.targetUserId
          ? FriendshipStatus.me
          : widget.initialStatus!;
    }
  }

  Future<void> _checkStatus() async {
    final seq = ++_checkSeq;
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

      if (!mounted || seq != _checkSeq) return;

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
      if (mounted && seq == _checkSeq) {
        setState(() => _status = FriendshipStatus.none);
      }
    }
  }

  Future<void> _runMutation({
    required Future<void> Function() action,
    required FriendshipStatus successStatus,
    required FriendshipStatus fallbackStatus,
    required String errorMessage,
  }) async {
    if (_isProcessing || _myId.isEmpty) return;
    setState(() => _isProcessing = true);
    try {
      await action();
      if (mounted) {
        setState(() => _status = successStatus);
        widget.onStatusChanged?.call(successStatus);
      }
    } catch (e) {
      debugPrint('[FriendshipButton] $errorMessage: $e');
      if (mounted) {
        setState(() => _status = fallbackStatus);
        showCorpusSnackBar(
          context,
          message: errorMessage,
          variant: CorpusSnackBarVariant.error,
        );
      }
    } finally {
      if (mounted) setState(() => _isProcessing = false);
    }
  }

  Future<void> _sendRequest() => _runMutation(
    action: () => _socialRepo.sendFriendRequest(widget.targetUserId),
    successStatus: FriendshipStatus.sent,
    fallbackStatus: FriendshipStatus.none,
    errorMessage: 'No se pudo enviar la solicitud',
  );

  Future<void> _cancelRequest() => _runMutation(
    action: () => _socialRepo.cancelSentRequest(widget.targetUserId),
    successStatus: FriendshipStatus.none,
    fallbackStatus: FriendshipStatus.sent,
    errorMessage: 'No se pudo cancelar la solicitud',
  );

  Future<void> _acceptRequest() => _runMutation(
    action: () => _socialRepo.acceptFriendRequest(widget.targetUserId),
    successStatus: FriendshipStatus.friends,
    fallbackStatus: FriendshipStatus.received,
    errorMessage: 'No se pudo aceptar la solicitud',
  );

  Future<void> _removeFriend() => _runMutation(
    action: () => _socialRepo.removeFriend(widget.targetUserId),
    successStatus: FriendshipStatus.none,
    fallbackStatus: FriendshipStatus.friends,
    errorMessage: 'No se pudo eliminar de amigos',
  );

  @override
  Widget build(BuildContext context) {
    if (_status == FriendshipStatus.loading ||
        _myId.isEmpty ||
        _status == FriendshipStatus.me) {
      return const SizedBox.shrink();
    }

    if (_isProcessing) {
      return SizedBox(
        width: widget.isIconOnly ? 48 : null,
        height: 48,
        child: const Center(
          child: SizedBox(
            width: 20,
            height: 20,
            child: CircularProgressIndicator(strokeWidth: 2),
          ),
        ),
      );
    }

    switch (_status) {
      case FriendshipStatus.none:
        if (widget.isIconOnly) {
          return IconButton(
            icon: const CorpusTablerIcon(CorpusIconKind.personAdd),
            onPressed: _sendRequest,
            tooltip: 'Añadir amigo',
          );
        }
        return ElevatedButton.icon(
          onPressed: _sendRequest,
          icon: const CorpusTablerIcon(CorpusIconKind.personAdd, size: 18),
          label: const Text('Añadir amigo'),
        );

      case FriendshipStatus.sent:
        if (widget.isIconOnly) {
          return IconButton(
            icon: CorpusTablerIcon(CorpusIconKind.cancelScheduleSendRounded,
              color: Theme.of(context).colorScheme.error,
            ),
            onPressed: _cancelRequest,
            tooltip: 'Cancelar solicitud',
          );
        }
        return OutlinedButton.icon(
          onPressed: _cancelRequest,
          icon: const CorpusTablerIcon(CorpusIconKind.cancelScheduleSendRounded, size: 18),
          label: const Text('Cancelar solicitud'),
          style: OutlinedButton.styleFrom(
            foregroundColor: Theme.of(context).colorScheme.error,
          ),
        );

      case FriendshipStatus.received:
        if (widget.isIconOnly) {
          return IconButton(
            icon: const CorpusTablerIcon(CorpusIconKind.checkCircle, color: Colors.green),
            onPressed: _acceptRequest,
            tooltip: 'Aceptar solicitud',
          );
        }
        return ElevatedButton.icon(
          onPressed: _acceptRequest,
          icon: const CorpusTablerIcon(CorpusIconKind.checkCircle, size: 18),
          label: const Text('Aceptar solicitud'),
          style: ElevatedButton.styleFrom(
            backgroundColor: Colors.green,
            foregroundColor: Colors.white,
          ),
        );

      case FriendshipStatus.friends:
        if (widget.isIconOnly) {
          return IconButton(
            icon: const CorpusTablerIcon(CorpusIconKind.personRemoveRounded),
            onPressed: _removeFriend,
            tooltip: 'Eliminar amigo',
          );
        }
        return OutlinedButton.icon(
          onPressed: _removeFriend,
          icon: const CorpusTablerIcon(CorpusIconKind.personRemoveRounded, size: 18),
          label: const Text('Amigos'),
        );
      default:
        return const SizedBox.shrink();
    }
  }
}
