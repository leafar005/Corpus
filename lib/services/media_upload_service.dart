import 'dart:math';

import 'package:cross_file/cross_file.dart';
import 'package:flutter/foundation.dart';
import 'package:supabase_flutter/supabase_flutter.dart';

import '../utils/image_compressor.dart';
import '../utils/postgrest_utils.dart';

/// Servicio compartido de compresión y subida de imágenes a Supabase Storage
/// (`user_uploads`) con concurrencia acotada y rollback ante fallos parciales.
class MediaUploadService {
  MediaUploadService({SupabaseClient? client}) : _injectedClient = client;

  final SupabaseClient? _injectedClient;

  SupabaseClient get _client => _injectedClient ?? Supabase.instance.client;

  /// Sube múltiples imágenes comprimidas en lotes de [maxConcurrent],
  /// haciendo rollback de las rutas ya subidas si cualquiera falla.
  Future<List<String>> uploadUserImages({
    required String userId,
    required List<XFile> files,
    int maxConcurrent = 3,
  }) async {
    requireAuthenticatedUserId(_client, expectedUserId: userId);
    if (files.isEmpty) return [];

    final uploadedPaths = <String>[];
    final urls = List<String?>.filled(files.length, null);
    final random = Random();
    final baseTimestamp = DateTime.now().millisecondsSinceEpoch;

    try {
      for (var start = 0; start < files.length; start += maxConcurrent) {
        final end = (start + maxConcurrent).clamp(0, files.length);
        await Future.wait([
          for (var i = start; i < end; i++)
            () async {
              final compressed = await ImageCompressor.compressImageWithMeta(
                files[i],
              );
              final fileName =
                  '${userId}_${baseTimestamp}_${i}_${random.nextInt(1 << 20)}.${compressed.extension}';
              final path = '$userId/$fileName';
              await _client.storage.from('user_uploads').uploadBinary(
                    path,
                    compressed.bytes,
                    fileOptions: FileOptions(contentType: compressed.contentType),
                  );
              uploadedPaths.add(path);
              urls[i] = _client.storage.from('user_uploads').getPublicUrl(path);
            }(),
        ]);
      }
      return urls.whereType<String>().toList();
    } catch (e) {
      debugPrint('[MediaUploadService] Error uploading images, rolling back: $e');
      if (uploadedPaths.isNotEmpty) {
        try {
          await _client.storage.from('user_uploads').remove(uploadedPaths);
        } catch (rollbackErr) {
          debugPrint(
            '[MediaUploadService] Error rolling back images: $rollbackErr',
          );
        }
      }
      rethrow;
    }
  }

  /// Comprime y sube una única imagen de comentario para [userId], devolviendo su URL pública.
  Future<String> uploadSingleUserImage({
    required String userId,
    required XFile file,
  }) async {
    final urls = await uploadUserImages(
      userId: userId,
      files: [file],
      maxConcurrent: 1,
    );
    return urls.first;
  }
}
