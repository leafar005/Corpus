import 'dart:async';
import 'dart:math';

import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';

import '../../../state/session_state.dart';

/// Duración del crossfade de fondo cuando el cambio es AUTOMÁTICO (lo dispara
/// el Timer periódico). Antes este tiempo salía de aplicar un
/// Interval(0.0, 0.2) sobre `_panController` (duración = switchDuration,
/// 10s/15s), resultando en un crossfade de 2-3s, percibido como lento.
/// Ahora es una duración fija e independiente del tiempo que el juego lleva
/// en pantalla.
const Duration kHeroAutoCrossFadeDuration = Duration(milliseconds: 500);

/// Duración del crossfade cuando el cambio lo dispara el USUARIO (tap en la
/// mitad izquierda/derecha del carrusel). Debe ser mucho más corta que la
/// automática: el usuario ya está mirando el carrusel y espera respuesta
/// inmediata. Si en dispositivo se sigue viendo raro, bajar a
/// `Duration.zero` para un corte seco sin crossfade.
const Duration kHeroManualCrossFadeDuration = Duration(milliseconds: 120);

/// Capturas en alta resolución fijas (assets) compartidas por los héroes de
/// invitado y estado vacío.
const List<String> kHeroFallbackAssetImages = [
  'assets/guest_showcase/cyberpunk01.jpg',
  'assets/guest_showcase/rdr201.jpg',
  'assets/guest_showcase/eldenring01.jpg',
  'assets/guest_showcase/tlou201.jpg',
  'assets/guest_showcase/ghostoftsushima01.jpg',
  'assets/guest_showcase/deathstranding01.jpg',
  'assets/guest_showcase/godofwar01.jpg',
  'assets/guest_showcase/cyberpunk02.jpg',
  'assets/guest_showcase/rdr202.jpg',
  'assets/guest_showcase/eldenring02.jpg',
  'assets/guest_showcase/tlou202.jpg',
  'assets/guest_showcase/ghostoftsushima02.jpg',
  'assets/guest_showcase/deathstranding02.jpg',
  'assets/guest_showcase/godofwar02.jpg',
  'assets/guest_showcase/cyberpunk03.jpg',
  'assets/guest_showcase/rdr203.jpg',
  'assets/guest_showcase/eldenring03.jpg',
  'assets/guest_showcase/tlou203.jpg',
  'assets/guest_showcase/ghostoftsushima03.jpg',
  'assets/guest_showcase/deathstranding03.jpg',
  'assets/guest_showcase/godofwar03.jpg',
];

/// Motor unificado de carrusel de fondo con paneo horizontal, crossfade,
/// degradado inferior, navegación táctil opcional y barras de progreso para
/// los héroes de Inicio (`HeroShowcase`, `GuestHeroShowcase`, `EmptyPlayingHero`).
class HeroBackdropCarousel extends StatefulWidget {
  final int itemCount;
  final ImageProvider? Function(int index) imageProviderBuilder;
  final Object? Function(int index)? itemIdentityBuilder;
  final Duration switchDuration;
  final bool? enableAutoPlay;
  final double scrimAlpha;
  final bool enableInitialFade;
  final bool enableTapNavigation;
  final bool showProgressBars;
  final bool randomInitialIndex;
  final ValueListenable<bool>? pauseAnimationsListenable;
  final Widget Function(BuildContext context, int activeIndex) overlayBuilder;

  const HeroBackdropCarousel({
    super.key,
    required this.itemCount,
    required this.imageProviderBuilder,
    this.itemIdentityBuilder,
    required this.switchDuration,
    this.enableAutoPlay,
    this.scrimAlpha = 0.7,
    this.enableInitialFade = true,
    this.enableTapNavigation = false,
    this.showProgressBars = false,
    this.randomInitialIndex = false,
    this.pauseAnimationsListenable,
    required this.overlayBuilder,
  });

  @override
  State<HeroBackdropCarousel> createState() => _HeroBackdropCarouselState();
}

class _HeroBackdropCarouselState extends State<HeroBackdropCarousel>
    with TickerProviderStateMixin {
  final Random _random = Random();

  Timer? _timer;
  int _activeIndex = 0;

  ImageProvider? _previousProvider;
  double _previousPanValue = 1.0;
  ImageProvider? _currentProvider;
  Object? _activeIdentity;

  late AnimationController _panController;
  late AnimationController _crossFadeController;
  late AnimationController _initialFadeController;
  late Animation<double> _fadeAnimation;

  bool? _effectiveAutoPlay;

  bool get _isPaused => widget.pauseAnimationsListenable?.value ?? false;

  void _onPauseChanged() {
    if (!mounted) return;
    if (_isPaused) {
      _timer?.cancel();
      _timer = null;
      if (_panController.isAnimating) {
        _panController.stop(canceled: false);
      }
    } else {
      if (widget.itemCount > 0 &&
          _panController.value < 1.0 &&
          !_panController.isAnimating) {
        _panController.forward();
      }
      _syncAutoPlayTimer(forceRestart: true);
    }
  }

  @override
  void initState() {
    super.initState();
    widget.pauseAnimationsListenable?.addListener(_onPauseChanged);
    _panController = AnimationController(
      vsync: this,
      duration: widget.switchDuration,
    );
    // Controla ÚNICAMENTE el crossfade entre capturas. Antes dependía de
    // _panController (duración = switchDuration); ahora es independiente para
    // poder ser rápido en automático y casi instantáneo en manual.
    _crossFadeController = AnimationController(
      vsync: this,
      duration: kHeroAutoCrossFadeDuration,
    );
    _crossFadeController.addStatusListener((status) {
      if (status == AnimationStatus.completed &&
          _previousProvider != null &&
          mounted) {
        setState(() => _previousProvider = null);
      }
    });
    _initialFadeController = AnimationController(
      vsync: this,
      duration: const Duration(seconds: 2),
      value: widget.enableInitialFade ? 0.0 : 1.0,
    );
    _fadeAnimation = CurvedAnimation(
      parent: _crossFadeController,
      curve: Curves.easeOut,
    );

    if (widget.itemCount > 0) {
      final initialIdx = widget.randomInitialIndex
          ? _random.nextInt(widget.itemCount)
          : 0;
      _applyIndex(initialIdx, fromInitState: true);
      if (widget.enableInitialFade) {
        _initialFadeController.forward();
      }
    }
  }

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    _syncAutoPlayTimer();
  }

  @override
  void didUpdateWidget(covariant HeroBackdropCarousel oldWidget) {
    super.didUpdateWidget(oldWidget);

    if (oldWidget.pauseAnimationsListenable !=
        widget.pauseAnimationsListenable) {
      oldWidget.pauseAnimationsListenable?.removeListener(_onPauseChanged);
      widget.pauseAnimationsListenable?.addListener(_onPauseChanged);
      _onPauseChanged();
    }

    if (widget.itemCount <= 0) {
      _timer?.cancel();
      _timer = null;
      _activeIndex = 0;
      _activeIdentity = null;
      _currentProvider = null;
      _previousProvider = null;
      return;
    }

    _activeIndex = _activeIndex % widget.itemCount;

    final durationChanged = oldWidget.switchDuration != widget.switchDuration;
    if (durationChanged) {
      _panController.duration = widget.switchDuration;
    }

    if (oldWidget.itemCount <= 0 && widget.itemCount > 0) {
      final initialIdx = widget.randomInitialIndex
          ? _random.nextInt(widget.itemCount)
          : 0;
      _applyIndex(initialIdx);
      if (widget.enableInitialFade) {
        _initialFadeController.forward(from: 0.0);
      }
    } else if (_activeIdentity != null && widget.itemIdentityBuilder != null) {
      bool stillPresent = false;
      for (var i = 0; i < widget.itemCount; i++) {
        if (widget.itemIdentityBuilder!(i) == _activeIdentity) {
          stillPresent = true;
          _activeIndex = i;
          break;
        }
      }
      if (!stillPresent) {
        _previousProvider = null;
        _applyIndex(0);
      }
    }

    if (durationChanged ||
        _timer == null ||
        oldWidget.enableAutoPlay != widget.enableAutoPlay ||
        oldWidget.itemCount != widget.itemCount) {
      _syncAutoPlayTimer(forceRestart: durationChanged);
    }
  }

  void _syncAutoPlayTimer({bool forceRestart = false}) {
    final shouldAutoPlay =
        widget.enableAutoPlay ??
        SessionScope.of(context).enablePeriodicAnimations;
    if (_isPaused) {
      _effectiveAutoPlay = shouldAutoPlay;
      _timer?.cancel();
      _timer = null;
      return;
    }
    if (!forceRestart && _effectiveAutoPlay == shouldAutoPlay && (_timer != null) == shouldAutoPlay) {
      return;
    }
    _effectiveAutoPlay = shouldAutoPlay;
    _timer?.cancel();
    _timer = null;
    if (shouldAutoPlay && widget.itemCount > 0) {
      _timer = Timer.periodic(widget.switchDuration, (_) => _pickNext());
    }
  }

  void _restartTimerIfEnabled() {
    _timer?.cancel();
    _timer = null;
    if (_isPaused) return;
    final shouldAutoPlay =
        widget.enableAutoPlay ??
        SessionScope.of(context).enablePeriodicAnimations;
    if (shouldAutoPlay && widget.itemCount > 0) {
      _timer = Timer.periodic(widget.switchDuration, (_) => _pickNext());
    }
  }

  void _applyIndex(
    int nextIndex, {
    bool manual = false,
    bool fromInitState = false,
  }) {
    if (widget.itemCount <= 0) return;

    // Si había un crossfade en curso (el usuario ha tocado varias veces
    // seguidas antes de que terminara el anterior), lo completamos
    // instantáneamente ANTES de tomar el snapshot de "previous".
    _crossFadeController.value = 1.0;

    final safeIndex = nextIndex % widget.itemCount;
    final nextProvider = widget.imageProviderBuilder(safeIndex);
    final nextIdentity = widget.itemIdentityBuilder?.call(safeIndex);

    if (fromInitState) {
      _previousProvider = _currentProvider;
      _previousPanValue = _panController.value;
      _currentProvider = nextProvider;
      _activeIndex = safeIndex;
      _activeIdentity = nextIdentity;
    } else {
      setState(() {
        _previousProvider = _currentProvider;
        _previousPanValue = _panController.value;
        _currentProvider = nextProvider;
        _activeIndex = safeIndex;
        _activeIdentity = nextIdentity;
      });
    }

    if (_isPaused) {
      _panController.value = 0.0;
    } else {
      _panController.forward(from: 0.0);
    }
    _crossFadeController.duration = manual
        ? kHeroManualCrossFadeDuration
        : kHeroAutoCrossFadeDuration;
    _crossFadeController.forward(from: 0.0);
  }

  void _pickNext({bool manual = false}) {
    if (widget.itemCount <= 0) return;
    if (manual) {
      _restartTimerIfEnabled();
    }
    _applyIndex((_activeIndex + 1) % widget.itemCount, manual: manual);
  }

  void _pickPrevious() {
    if (widget.itemCount <= 0) return;
    _restartTimerIfEnabled();
    _applyIndex(
      (_activeIndex - 1 + widget.itemCount) % widget.itemCount,
      manual: true,
    );
  }

  @override
  void dispose() {
    widget.pauseAnimationsListenable?.removeListener(_onPauseChanged);
    _timer?.cancel();
    _panController.dispose();
    _crossFadeController.dispose();
    _initialFadeController.dispose();
    super.dispose();
  }

  Widget _buildScaledImage(
    ImageProvider provider,
    int targetCacheWidth,
  ) {
    return Transform.scale(
      scale: 1.08,
      child: Image(
        image: ResizeImage.resizeIfNeeded(
          targetCacheWidth,
          null,
          provider,
        ),
        fit: BoxFit.cover,
        width: double.infinity,
        height: double.infinity,
        frameBuilder: (context, child, frame, wasSynchronouslyLoaded) {
          if (wasSynchronouslyLoaded) return child;
          return AnimatedOpacity(
            opacity: frame == null ? 0 : 1,
            duration: const Duration(seconds: 1),
            curve: Curves.easeOut,
            child: child,
          );
        },
        errorBuilder: (_, _, _) => const ColoredBox(color: Colors.black),
      ),
    );
  }

  Widget _buildProgressBars() {
    final count = widget.itemCount;
    if (!widget.showProgressBars || count <= 1) return const SizedBox.shrink();

    return Row(
      children: List.generate(count, (index) {
        double progress = 0.0;
        if (index < _activeIndex) {
          progress = 1.0;
        } else if (index == _activeIndex) {
          progress = _panController.value;
        }

        return Expanded(
          child: Padding(
            padding: const EdgeInsets.symmetric(horizontal: 2.0),
            child: Stack(
              children: [
                Container(
                  height: 4,
                  decoration: BoxDecoration(
                    color: Colors.white.withValues(alpha: 0.1),
                    borderRadius: BorderRadius.circular(2),
                  ),
                ),
                FractionallySizedBox(
                  widthFactor: progress,
                  child: Container(
                    height: 4,
                    decoration: BoxDecoration(
                      color: Colors.white.withValues(alpha: 0.35),
                      borderRadius: BorderRadius.circular(2),
                    ),
                  ),
                ),
              ],
            ),
          ),
        );
      }),
    );
  }

  @override
  Widget build(BuildContext context) {
    if (widget.itemCount <= 0) {
      return Container(color: Colors.black);
    }

    final staticOverlay = Stack(
      clipBehavior: Clip.none,
      fit: StackFit.expand,
      children: [
        if (widget.enableTapNavigation)
          Row(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Expanded(
                child: GestureDetector(
                  behavior: HitTestBehavior.opaque,
                  onTap: _pickPrevious,
                  child: Container(),
                ),
              ),
              Expanded(
                child: GestureDetector(
                  behavior: HitTestBehavior.opaque,
                  onTap: () => _pickNext(manual: true),
                  child: Container(),
                ),
              ),
            ],
          ),
        const _BottomFadeGradient(),
        RepaintBoundary(
          child: SafeArea(
            child: widget.overlayBuilder(context, _activeIndex),
          ),
        ),
        if (widget.showProgressBars)
          RepaintBoundary(
            child: SafeArea(
              child: Align(
                alignment: Alignment.topCenter,
                child: Padding(
                  padding: const EdgeInsets.symmetric(
                    horizontal: 16.0,
                    vertical: 8.0,
                  ),
                  child: AnimatedBuilder(
                    animation: _panController,
                    builder: (context, _) => _buildProgressBars(),
                  ),
                ),
              ),
            ),
          ),
      ],
    );

    final dpr = MediaQuery.devicePixelRatioOf(context);
    final fallbackWidth = MediaQuery.sizeOf(context).width;

    return LayoutBuilder(
      builder: (context, constraints) {
        final cw = constraints.hasBoundedWidth && constraints.maxWidth.isFinite
            ? constraints.maxWidth
            : fallbackWidth;
        final targetCacheWidth = (cw * dpr).round().clamp(480, 1280);

        final prevLayer = _previousProvider != null
            ? ClipRect(
                child: Transform.translate(
                  offset: Offset(
                    (1.0 - (_previousPanValue * 2)) * (cw * 0.04),
                    0,
                  ),
                  child: _buildScaledImage(
                    _previousProvider!,
                    targetCacheWidth,
                  ),
                ),
              )
            : null;

        final Widget currentLayer = _currentProvider == null
            ? const ColoredBox(color: Colors.black)
            : AnimatedBuilder(
                animation: _panController,
                child: RepaintBoundary(
                  child: _buildScaledImage(
                    _currentProvider!,
                    targetCacheWidth,
                  ),
                ),
                builder: (context, child) {
                  final offsetX =
                      (1.0 - (_panController.value * 2)) * (cw * 0.04);
                  return ClipRect(
                    child: Transform.translate(
                      offset: Offset(offsetX, 0),
                      child: child,
                    ),
                  );
                },
              );

        final content = Stack(
          clipBehavior: Clip.none,
          fit: StackFit.expand,
          children: [
            Positioned.fill(
              child: RepaintBoundary(
                child: Stack(
                  clipBehavior: Clip.none,
                  fit: StackFit.expand,
                  children: [
                    const ColoredBox(color: Colors.black),
                    ?prevLayer,
                    FadeTransition(
                      opacity:
                          _previousProvider == null && widget.enableInitialFade
                              ? const AlwaysStoppedAnimation<double>(1.0)
                              : _fadeAnimation,
                      child: currentLayer,
                    ),
                    if (widget.scrimAlpha > 0)
                      ColoredBox(
                        key: const ValueKey('hero_backdrop_scrim'),
                        color: Colors.black.withValues(alpha: widget.scrimAlpha),
                      ),
                  ],
                ),
              ),
            ),
            staticOverlay,
          ],
        );

        return widget.enableInitialFade
            ? FadeTransition(opacity: _initialFadeController, child: content)
            : content;
      },
    );
  }
}

/// Layout responsivo compartido entre las variantes de Hero (vertical u horizontal).
class HeroResponsiveLayout extends StatelessWidget {
  final Widget textSection;
  final Widget? trailingSection;
  final double portraitTopFactor;
  final double portraitMaxHeightFactor;

  const HeroResponsiveLayout({
    super.key,
    required this.textSection,
    this.trailingSection,
    this.portraitTopFactor = 0.10,
    this.portraitMaxHeightFactor = 0.90,
  });

  @override
  Widget build(BuildContext context) {
    return LayoutBuilder(
      builder: (context, constraints) {
        final isPortrait = constraints.maxHeight > constraints.maxWidth;

        if (isPortrait) {
          return Stack(
            clipBehavior: Clip.none,
            children: [
              Positioned(
                top: constraints.maxHeight * portraitTopFactor,
                left: 24,
                right: 24,
                child: ConstrainedBox(
                  constraints: BoxConstraints(
                    maxHeight: constraints.maxHeight * portraitMaxHeightFactor,
                  ),
                  child: textSection,
                ),
              ),
              if (trailingSection != null)
                Positioned(bottom: -40, right: 16, child: trailingSection!),
            ],
          );
        }

        return Padding(
          padding: const EdgeInsets.symmetric(horizontal: 48.0, vertical: 32.0),
          child: Row(
            children: [
              Expanded(
                flex: 3,
                child: Align(
                  alignment: Alignment.centerLeft,
                  child: textSection,
                ),
              ),
              Expanded(
                flex: 2,
                child: trailingSection != null
                    ? Align(
                        alignment: Alignment.centerRight,
                        child: trailingSection!,
                      )
                    : const SizedBox.shrink(),
              ),
            ],
          ),
        );
      },
    );
  }
}

class _BottomFadeGradient extends StatelessWidget {
  const _BottomFadeGradient();

  @override
  Widget build(BuildContext context) {
    final bgColor = Theme.of(context).scaffoldBackgroundColor;
    return Positioned(
      bottom: -1,
      left: 0,
      right: 0,
      height: 350,
      child: IgnorePointer(
        child: Container(
          decoration: BoxDecoration(
            gradient: LinearGradient(
              begin: Alignment.topCenter,
              end: Alignment.bottomCenter,
              stops: const [0.0, 0.4, 0.7, 1.0],
              colors: [
                bgColor.withValues(alpha: 0.0),
                bgColor.withValues(alpha: 0.4),
                bgColor.withValues(alpha: 0.8),
                bgColor,
              ],
            ),
          ),
        ),
      ),
    );
  }
}
