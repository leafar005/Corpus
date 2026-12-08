import 'dart:async';
import 'package:flutter/material.dart';
import 'package:corpus/widgets/corpus_tabler_icon.dart';
import 'package:corpus/widgets/corpus_icon_kind.dart';
import 'package:corpus/globals.dart';
import 'package:corpus/repositories/auth_repository.dart';
import 'package:corpus/repositories/integrations_repository.dart';
import 'package:corpus/services/import_service.dart';
import 'package:corpus/routes/app_routes.dart';
import 'package:corpus/routes/corpus_router.dart';
import '../../widgets/corpus_section_title.dart';

class SteamImportProgressScreen extends StatefulWidget {
  final int minPlaytimeMinutes;
  final IntegrationsRepository? repository;

  const SteamImportProgressScreen({
    super.key,
    required this.minPlaytimeMinutes,
    this.repository,
  });

  @override
  State<SteamImportProgressScreen> createState() =>
      _SteamImportProgressScreenState();
}

class _SteamImportProgressScreenState extends State<SteamImportProgressScreen> {
  late final IntegrationsRepository _repo =
      widget.repository ?? IntegrationsRepository();
  RealtimeUnsubscribe? _unsubscribe;

  String _status = 'Iniciando importación...';
  int _processedGames = 0;
  int _totalGames = 0;
  bool _isError = false;
  bool _isDone = false;
  final List<CsvGameRow> _accumulatedRows = [];

  @override
  void initState() {
    super.initState();
    if (_repo.currentUserId == null) {
      _isError = true;
      _status = 'Inicia sesión para importar tu biblioteca de Steam.';
      return;
    }
    _subscribeToProgress();
    _runImportLoop();
  }

  void _subscribeToProgress() {
    _unsubscribe = _repo.subscribeSteamImportJobs(
      onRecord: (newRecord) {
        if (!mounted || _isDone || _isError) return;
        final status = newRecord['status']?.toString();
        // La respuesta HTTP del bucle es autoritativa para done/error;
        // aquí solo reflejamos el progreso en vivo sin abortar por filas previas.
        if (status == 'failed' || status == 'completed') return;
        setState(() {
          _processedGames = (newRecord['processed_games'] as num?)?.toInt() ?? 0;
          _totalGames = (newRecord['total_games'] as num?)?.toInt() ?? 0;
          _status = _totalGames > 0
              ? 'Procesando $_processedGames de $_totalGames juegos...'
              : 'Preparando importación...';
        });
      },
    );
  }

  Future<void> _runImportLoop() async {
    const maxIterations = 250;
    var iterations = 0;
    bool done = false;
    while (!done && !_isError && mounted) {
      if (++iterations > maxIterations) {
        if (mounted) {
          setState(() {
            _isError = true;
            _status = 'La importación superó el tiempo límite permitido.';
          });
        }
        break;
      }
      try {
        final data = await _repo.invokeSteamLibraryImportBatch(
          minPlaytimeMinutes: widget.minPlaytimeMinutes,
        );
        if (!mounted) return;
        if (data != null) {
          final catalogList = data['catalogGames'] as List<dynamic>? ?? const [];
          final userList = data['userGames'] as List<dynamic>? ?? const [];

          final catalogById = <int, Map<String, dynamic>>{};
          for (final raw in catalogList) {
            if (raw is! Map) continue;
            final cid = (raw['igdb_id'] as num?)?.toInt();
            if (cid != null) {
              catalogById[cid] = Map<String, dynamic>.from(raw);
            }
          }

          for (final ug in userList) {
            if (ug is! Map) continue;
            final gameId = (ug['game_id'] as num?)?.toInt();
            if (gameId == null) continue;
            final cg = catalogById[gameId];
            if (cg != null) {
              _accumulatedRows.add(
                CsvGameRow(
                  title: cg['title']?.toString() ?? 'Desconocido',
                  igdbId: gameId,
                  status: 'beaten',
                  matchStatus: 'matched',
                  igdbData: cg,
                  steamOwned: true,
                  steamPlaytimeMinutes:
                      (ug['steam_playtime_minutes'] as num?)?.toInt(),
                  isSteamOnly: gameId < 0,
                  steamLastPlayedAt: ug['steam_last_played_at']?.toString(),
                ),
              );
            }
          }

          if (data['done'] == true) {
            done = true;
            if (mounted) {
              if (_accumulatedRows.isEmpty) {
                setState(() {
                  _isDone = true;
                  _status =
                      'No se encontraron juegos nuevos con el filtro seleccionado.';
                });
              } else {
                setState(() {
                  _isDone = true;
                  _status = '¡Importación completada!';
                });
                context.pushReplacementRoute(
                  AppRoutes.importPreview,
                  arguments: ImportPreviewArgs(rows: _accumulatedRows),
                );
              }
            }
          } else {
            await Future.delayed(const Duration(seconds: 2));
          }
        } else {
          done = true;
          if (mounted) {
            setState(() {
              _isError = true;
              _status = 'Respuesta vacía';
            });
          }
        }
      } on IntegrationException catch (e) {
        done = true;
        if (mounted) {
          setState(() {
            _isError = true;
            if (e.isPrivateProfile || e.message.contains('PRIVATE_PROFILE')) {
              _status =
                  'Tu perfil de Steam es privado. Por favor, haz pública tu biblioteca en Steam y vuelve a intentarlo.';
            } else {
              _status = 'Error en la Edge Function: ${e.message}';
            }
          });
        }
      } catch (e) {
        done = true;
        if (mounted) {
          setState(() {
            _isError = true;
            _status = 'Error inesperado: $e';
          });
        }
      }
    }
  }

  @override
  void dispose() {
    final unsubscribe = _unsubscribe;
    _unsubscribe = null;
    if (unsubscribe != null) {
      unawaited(unsubscribe());
    }
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final progress = _totalGames > 0
        ? (_processedGames / _totalGames).clamp(0.0, 1.0)
        : 0.0;

    return PopScope(
      canPop: _isDone || _isError,
      child: Scaffold(
        appBar: AppBar(
          title: const CorpusScreenTitle('Progreso de Importación'),
          automaticallyImplyLeading:
              _isDone || _isError, // Solo permitir salir si acabó o falló
        ),
      body: SingleChildScrollView(
        padding: EdgeInsets.only(
          top: 32.0,
          bottom: getBottomSpacer(context),
          left: 24.0,
          right: 24.0,
        ),
        child: Center(
          child: Column(
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              if (!_isDone && !_isError)
                const CircularProgressIndicator()
              else if (_isDone)
                const CorpusTablerIcon(CorpusIconKind.checkCircle, color: Colors.green, size: 64)
              else
                const CorpusTablerIcon(CorpusIconKind.error, color: Colors.red, size: 64),

              const SizedBox(height: 32),
              Text(
                _status,
                textAlign: TextAlign.center,
                style: const TextStyle(fontSize: 16),
              ),
              const SizedBox(height: 32),

              if (!_isError && !_isDone) ...[
                LinearProgressIndicator(value: progress),
                const SizedBox(height: 8),
                Text('$_processedGames / $_totalGames'),
              ],

              if (_isDone || _isError) ...[
                const SizedBox(height: 32),
                ElevatedButton(
                  onPressed: () => Navigator.of(context).pop(),
                  child: const Text('Volver'),
                ),
              ],
            ],
          ),
        ),
      ),
      ),
    );
  }
}
