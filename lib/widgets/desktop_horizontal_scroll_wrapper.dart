import 'package:flutter/material.dart';
import 'package:corpus/globals.dart';
import 'package:corpus/widgets/corpus_icon_kind.dart';
import 'package:corpus/widgets/corpus_tabler_icon.dart';

/// Contenedor compartido para filas horizontales con scroll y flechas de
/// navegación izquierda/derecha en escritorio (`HorizontalGameRow`,
/// `ExploreBundleRow`).
class DesktopHorizontalScrollWrapper extends StatefulWidget {
  final double height;
  final int itemCount;
  final Object? listIdentity;
  final Widget Function(BuildContext context, ScrollController controller)
      listBuilder;
  final VoidCallback? onEndReached;

  const DesktopHorizontalScrollWrapper({
    super.key,
    required this.height,
    required this.itemCount,
    this.listIdentity,
    required this.listBuilder,
    this.onEndReached,
  });

  @override
  State<DesktopHorizontalScrollWrapper> createState() =>
      _DesktopHorizontalScrollWrapperState();
}

class _DesktopHorizontalScrollWrapperState
    extends State<DesktopHorizontalScrollWrapper> {
  final ScrollController _scrollController = ScrollController();
  final ValueNotifier<bool> _canScrollLeft = ValueNotifier<bool>(false);
  final ValueNotifier<bool> _canScrollRight = ValueNotifier<bool>(false);
  double _lastNotifiedMaxExtent = -1.0;

  @override
  void initState() {
    super.initState();
    _scrollController.addListener(_onScroll);
    WidgetsBinding.instance.addPostFrameCallback((_) => _updateScrollArrows());
  }

  @override
  void didUpdateWidget(covariant DesktopHorizontalScrollWrapper oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.listIdentity != widget.listIdentity ||
        widget.itemCount < oldWidget.itemCount) {
      _lastNotifiedMaxExtent = -1.0;
    } else if (widget.itemCount > oldWidget.itemCount) {
      _lastNotifiedMaxExtent = -1.0;
    }
    if (oldWidget.itemCount != widget.itemCount) {
      WidgetsBinding.instance.addPostFrameCallback(
        (_) => _updateScrollArrows(),
      );
    }
  }

  @override
  void dispose() {
    _scrollController.removeListener(_onScroll);
    _scrollController.dispose();
    _canScrollLeft.dispose();
    _canScrollRight.dispose();
    super.dispose();
  }

  void _updateScrollArrows() {
    if (!mounted || !_scrollController.hasClients) return;
    final position = _scrollController.position;
    _canScrollLeft.value = position.pixels > 1.0;
    _canScrollRight.value = position.pixels < (position.maxScrollExtent - 1.0);
  }

  void _onScroll() {
    _updateScrollArrows();
    if (widget.onEndReached == null || !_scrollController.hasClients) return;
    final position = _scrollController.position;
    if (!position.hasContentDimensions) return;
    final max = position.maxScrollExtent;
    if (max > 0 &&
        _scrollController.offset >= max - 80 &&
        _lastNotifiedMaxExtent != max) {
      _lastNotifiedMaxExtent = max;
      widget.onEndReached!();
    }
  }

  void _scrollBy(int direction) {
    if (!_scrollController.hasClients) return;
    final position = _scrollController.position;
    final step = (position.viewportDimension * 0.75).clamp(240.0, 500.0);
    final target = (position.pixels + direction * step).clamp(
      0.0,
      position.maxScrollExtent,
    );
    _scrollController.animateTo(
      target,
      duration: const Duration(milliseconds: 500),
      curve: Curves.easeInOut,
    );
  }

  @override
  Widget build(BuildContext context) {
    final isDesktop = MediaQuery.sizeOf(context).width > kDesktopBreakpoint;

    return SizedBox(
      height: widget.height,
      child: NotificationListener<ScrollMetricsNotification>(
        onNotification: (_) {
          _updateScrollArrows();
          return false;
        },
        child: Stack(
          clipBehavior: Clip.none,
          children: [
            widget.listBuilder(context, _scrollController),
            ValueListenableBuilder<bool>(
              valueListenable: _canScrollLeft,
              builder: (context, canLeft, _) {
                if (!isDesktop || !canLeft) return const SizedBox.shrink();
                return _ScrollArrowButton(
                  isLeft: true,
                  onPressed: () => _scrollBy(-1),
                );
              },
            ),
            ValueListenableBuilder<bool>(
              valueListenable: _canScrollRight,
              builder: (context, canRight, _) {
                if (!isDesktop || !canRight) return const SizedBox.shrink();
                return _ScrollArrowButton(
                  isLeft: false,
                  onPressed: () => _scrollBy(1),
                );
              },
            ),
          ],
        ),
      ),
    );
  }
}

class _ScrollArrowButton extends StatelessWidget {
  final bool isLeft;
  final VoidCallback onPressed;

  const _ScrollArrowButton({
    required this.isLeft,
    required this.onPressed,
  });

  @override
  Widget build(BuildContext context) {
    return Positioned(
      left: isLeft ? 8 : null,
      right: isLeft ? null : 8,
      top: 0,
      bottom: 0,
      child: Center(
        child: Container(
          decoration: BoxDecoration(
            color: Colors.black.withValues(alpha: 0.6),
            shape: BoxShape.circle,
          ),
          child: IconButton(
            tooltip: isLeft
                ? 'Desplazar a la izquierda'
                : 'Desplazar a la derecha',
            icon: CorpusTablerIcon(
              isLeft ? CorpusIconKind.chevronLeft : CorpusIconKind.chevronRight,
              color: Colors.white,
            ),
            onPressed: onPressed,
          ),
        ),
      ),
    );
  }
}
