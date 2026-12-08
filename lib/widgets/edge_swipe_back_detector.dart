import 'dart:io' show Platform;

import 'package:flutter/foundation.dart' show kIsWeb;
import 'package:flutter/material.dart';

import '../routes/app_navigation_controller.dart';

/// Captures an iOS/macOS left-edge swipe to trigger back navigation when
/// [PopScope] disables the native interactive pop gesture.
class EdgeSwipeBackDetector extends StatefulWidget {
  final Widget child;

  const EdgeSwipeBackDetector({super.key, required this.child});

  @override
  State<EdgeSwipeBackDetector> createState() => _EdgeSwipeBackDetectorState();
}

class _EdgeSwipeBackDetectorState extends State<EdgeSwipeBackDetector> {
  static const double _edgeThresholdPx = 24.0;
  static const double _triggerDistancePx = 48.0;
  static const double _triggerVelocityPxPerSec = 350.0;

  bool _trackingEdgeSwipe = false;
  double _accumulatedDx = 0.0;
  bool _triggered = false;

  void _resetTracking() {
    _trackingEdgeSwipe = false;
    _accumulatedDx = 0.0;
    _triggered = false;
  }

  @override
  Widget build(BuildContext context) {
    if (kIsWeb || !(Platform.isIOS || Platform.isMacOS)) {
      return widget.child;
    }

    return GestureDetector(
      behavior: HitTestBehavior.translucent,
      onHorizontalDragStart: (details) {
        _trackingEdgeSwipe = details.globalPosition.dx < _edgeThresholdPx;
        _accumulatedDx = 0.0;
        _triggered = false;
      },
      onHorizontalDragUpdate: (details) {
        if (!_trackingEdgeSwipe || _triggered) return;
        _accumulatedDx += details.primaryDelta ?? 0.0;
        if (_accumulatedDx > _triggerDistancePx) {
          _triggered = true;
          _trackingEdgeSwipe = false;
          AppNavigationController.instance.requestBack(context);
        }
      },
      onHorizontalDragEnd: (details) {
        final velocity = details.primaryVelocity ?? 0.0;
        if (_trackingEdgeSwipe &&
            !_triggered &&
            velocity > _triggerVelocityPxPerSec &&
            _accumulatedDx > 16.0) {
          _triggered = true;
          AppNavigationController.instance.requestBack(context);
        }
        _resetTracking();
      },
      onHorizontalDragCancel: _resetTracking,
      child: widget.child,
    );
  }
}
