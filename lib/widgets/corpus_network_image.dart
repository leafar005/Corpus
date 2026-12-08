import 'package:cached_network_image/cached_network_image.dart';
import 'package:flutter/foundation.dart' show kIsWeb;
import 'package:flutter/material.dart';

/// Widget de imagen de red centralizado para Corpus.
///
/// En web usa [Image.network] con fade-in nativo (la caché de disco no es
/// compatible con Flutter Web; el navegador ya gestiona su propia caché HTTP).
/// En móvil/desktop usa [CachedNetworkImage] para cachear en disco y evitar
/// re-descargas y parpadeos en el scroll.
///
/// Parámetros:
/// - [url]          URL de la imagen. Si está vacía o es null, muestra [placeholder].
/// - [fit]          BoxFit (por defecto cover).
/// - [width]/[height] Dimensiones opcionales.
/// - [placeholder]  Widget mostrado mientras carga o si la URL es vacía.
/// - [cacheWidth]   Hint de ancho de decodificación.
/// - [cacheHeight]  Hint de alto de decodificación.
class CorpusNetworkImage extends StatelessWidget {
  const CorpusNetworkImage({
    super.key,
    required this.url,
    this.fit = BoxFit.cover,
    this.width,
    this.height,
    this.placeholder,
    this.cacheWidth,
    this.cacheHeight,
    this.maxWidthDiskCache,
    this.maxHeightDiskCache,
    this.alignment = Alignment.center,
    this.filterQuality = FilterQuality.low,
    @visibleForTesting this.debugForceWebBranch,
  });

  final String? url;
  final BoxFit fit;
  final double? width;
  final double? height;
  final Widget? placeholder;
  final int? cacheWidth;
  final int? cacheHeight;
  final int? maxWidthDiskCache;
  final int? maxHeightDiskCache;
  final Alignment alignment;
  final FilterQuality filterQuality;
  final bool? debugForceWebBranch;

  static const Duration _fadeDuration = Duration(milliseconds: 300);

  Widget _empty(BuildContext context) {
    final content =
        placeholder ??
        Container(color: Theme.of(context).colorScheme.surfaceContainerHighest);
    if (width != null || height != null) {
      return SizedBox(width: width, height: height, child: content);
    }
    return content;
  }

  @override
  Widget build(BuildContext context) {
    final src = url?.trim() ?? '';
    if (src.isEmpty) return _empty(context);

    final dpr = MediaQuery.devicePixelRatioOf(context);
    final int? effectiveCacheWidth =
        cacheWidth ??
        ((width != null && width!.isFinite && width! > 0)
            ? (width! * dpr).round().clamp(64, 1280)
            : null);
    final int? effectiveCacheHeight =
        cacheHeight ??
        ((effectiveCacheWidth == null &&
                height != null &&
                height!.isFinite &&
                height! > 0)
            ? (height! * dpr).round().clamp(64, 1280)
            : null);

    // Web: CachedNetworkImage usa sqflite que no soporta web.
    // El navegador ya cachea automáticamente las respuestas HTTP.
    final useWebBranch = debugForceWebBranch ?? kIsWeb;
    if (useWebBranch) {
      return Image.network(
        src,
        fit: fit,
        width: width,
        height: height,
        alignment: alignment,
        filterQuality: filterQuality,
        cacheWidth: effectiveCacheWidth,
        cacheHeight: effectiveCacheHeight,
        frameBuilder: (context, child, frame, wasSynchronouslyLoaded) {
          if (wasSynchronouslyLoaded || frame != null) return child;
          return _empty(context);
        },
        errorBuilder: (context, error, stackTrace) => _empty(context),
      );
    }

    // Móvil / Desktop: caché en disco + fade-in
    return CachedNetworkImage(
      imageUrl: src,
      fit: fit,
      width: width,
      height: height,
      alignment: alignment,
      filterQuality: filterQuality,
      memCacheWidth: effectiveCacheWidth,
      memCacheHeight: effectiveCacheHeight,
      maxWidthDiskCache: maxWidthDiskCache,
      maxHeightDiskCache: maxHeightDiskCache,
      fadeInDuration: _fadeDuration,
      fadeOutDuration: const Duration(milliseconds: 100),
      placeholder: (context, url) => _empty(context),
      errorWidget: (context, url, error) => _empty(context),
    );
  }
}
