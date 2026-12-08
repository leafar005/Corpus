import 'package:corpus/globals.dart';
import 'package:corpus/widgets/corpus_icon_kind.dart';
import 'package:corpus/widgets/corpus_tabler_icon.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'corpus_network_image.dart';

class FullScreenGallery extends StatefulWidget {
  final List<String> imageUrls;
  final int initialIndex;

  const FullScreenGallery({
    super.key,
    required this.imageUrls,
    this.initialIndex = 0,
  });

  @override
  State<FullScreenGallery> createState() => _FullScreenGalleryState();
}

class _FullScreenGalleryState extends State<FullScreenGallery> {
  late PageController _pageController;
  late int _currentIndex;

  @override
  void initState() {
    super.initState();
    _currentIndex = widget.imageUrls.isEmpty
        ? 0
        : widget.initialIndex.clamp(0, widget.imageUrls.length - 1);
    _pageController = PageController(initialPage: _currentIndex);
  }

  @override
  void dispose() {
    _pageController.dispose();
    super.dispose();
  }

  void _nextPage() {
    if (_currentIndex < widget.imageUrls.length - 1) {
      _pageController.nextPage(
        duration: const Duration(milliseconds: 300),
        curve: Curves.easeInOut,
      );
    }
  }

  void _previousPage() {
    if (_currentIndex > 0) {
      _pageController.previousPage(
        duration: const Duration(milliseconds: 300),
        curve: Curves.easeInOut,
      );
    }
  }

  @override
  Widget build(BuildContext context) {
    final screenWidth = MediaQuery.sizeOf(context).width;
    final dpr = MediaQuery.devicePixelRatioOf(context);
    final cacheWidth = (screenWidth * dpr).round().clamp(256, 1920);
    final isDesktop = screenWidth > kDesktopBreakpoint;

    return Focus(
      autofocus: true,
      onKeyEvent: (node, event) {
        if (event is KeyDownEvent) {
          if (event.logicalKey == LogicalKeyboardKey.arrowLeft) {
            _previousPage();
            return KeyEventResult.handled;
          } else if (event.logicalKey == LogicalKeyboardKey.arrowRight) {
            _nextPage();
            return KeyEventResult.handled;
          } else if (event.logicalKey == LogicalKeyboardKey.escape) {
            Navigator.of(context).pop();
            return KeyEventResult.handled;
          }
        }
        return KeyEventResult.ignored;
      },
      child: Dialog(
        backgroundColor: Colors.transparent,
        insetPadding: EdgeInsets.zero,
        child: Stack(
          fit: StackFit.expand,
          children: [
            GestureDetector(
              behavior: HitTestBehavior.opaque,
              onTap: () => Navigator.of(context).pop(),
              child: widget.imageUrls.isEmpty
                  ? const Center(
                      child: CorpusTablerIcon(
                        CorpusIconKind.errorOutline,
                        size: 56,
                        color: Colors.white54,
                      ),
                    )
                  : PageView.builder(
                      controller: _pageController,
                      itemCount: widget.imageUrls.length,
                      onPageChanged: (index) {
                        setState(() {
                          _currentIndex = index;
                        });
                      },
                      itemBuilder: (context, index) {
                        final imageUrl = widget.imageUrls[index].trim();
                        if (imageUrl.isEmpty) {
                          return const Center(
                            child: CorpusTablerIcon(
                              CorpusIconKind.errorOutline,
                              size: 48,
                              color: Colors.white54,
                            ),
                          );
                        }
                        return InteractiveViewer(
                          minScale: 1.0,
                          maxScale: 4.0,
                          child: Center(
                            child: CorpusNetworkImage(
                              url: imageUrl,
                              fit: BoxFit.contain,
                              cacheWidth: cacheWidth,
                            ),
                          ),
                        );
                      },
                    ),
            ),
            Positioned(
              top: 16,
              right: 16,
              child: SafeArea(
                child: IconButton(
                  tooltip: 'Cerrar galería',
                  icon: const CorpusTablerIcon(
                    CorpusIconKind.close,
                    color: Colors.white,
                    size: 32,
                  ),
                  onPressed: () => Navigator.of(context).pop(),
                ),
              ),
            ),
            if (isDesktop && widget.imageUrls.length > 1) ...[
              if (_currentIndex > 0)
                Positioned(
                  left: 16,
                  top: 0,
                  bottom: 0,
                  child: Center(
                    child: Container(
                      decoration: BoxDecoration(
                        color: Colors.black.withValues(alpha: 0.5),
                        shape: BoxShape.circle,
                      ),
                      child: IconButton(
                        tooltip: 'Imagen anterior',
                        icon: const CorpusTablerIcon(
                          CorpusIconKind.chevronLeft,
                          color: Colors.white,
                          size: 36,
                        ),
                        onPressed: _previousPage,
                      ),
                    ),
                  ),
                ),
              if (_currentIndex < widget.imageUrls.length - 1)
                Positioned(
                  right: 16,
                  top: 0,
                  bottom: 0,
                  child: Center(
                    child: Container(
                      decoration: BoxDecoration(
                        color: Colors.black.withValues(alpha: 0.5),
                        shape: BoxShape.circle,
                      ),
                      child: IconButton(
                        tooltip: 'Imagen siguiente',
                        icon: const CorpusTablerIcon(
                          CorpusIconKind.chevronRight,
                          color: Colors.white,
                          size: 36,
                        ),
                        onPressed: _nextPage,
                      ),
                    ),
                  ),
                ),
            ],
          ],
        ),
      ),
    );
  }
}

void showFullScreenGallery(
  BuildContext context,
  List<String> imageUrls,
  int initialIndex,
) {
  showDialog(
    context: context,
    builder: (context) =>
        FullScreenGallery(imageUrls: imageUrls, initialIndex: initialIndex),
  );
}
