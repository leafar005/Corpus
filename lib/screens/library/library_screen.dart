import 'package:flutter/material.dart';
import 'package:corpus/widgets/corpus_tabler_icon.dart';
import 'package:corpus/widgets/corpus_icon_kind.dart';
import 'package:corpus/utils/igdb_constants.dart';
import 'package:corpus/globals.dart';
import 'package:corpus/repositories/auth_repository.dart';
import 'package:corpus/repositories/review_repository.dart';
import 'package:corpus/routes/corpus_router.dart';
import 'package:corpus/screens/library/game_details/game_details_controller.dart';
import 'package:corpus/services/user_settings_service.dart';
import 'package:corpus/state/session_state.dart';
import 'package:corpus/widgets/game_card.dart';
import 'package:corpus/models/models.dart';
import 'package:corpus/widgets/corpus_section_title.dart';

class LibraryScreen extends StatefulWidget {
  const LibraryScreen({
    super.key,
    this.reviewRepository,
    this.authRepository,
    this.settingsService,
  });

  final ReviewRepository? reviewRepository;
  final AuthRepository? authRepository;
  final UserSettingsService? settingsService;

  @override
  State<LibraryScreen> createState() => _LibraryScreenState();
}

class _LibraryScreenState extends State<LibraryScreen> {
  late final ReviewRepository _reviewRepo =
      widget.reviewRepository ?? ReviewRepository();
  late final AuthRepository _authRepo =
      widget.authRepository ?? AuthRepository();
  late final UserSettingsService _settingsService =
      widget.settingsService ?? UserSettingsService();

  late Future<List<({Game game, double rating})>> _gamesFuture;
  SessionState? _session;

  @override
  void initState() {
    super.initState();
    _gamesFuture = _fetchMyGames();
  }

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    final session = SessionScope.of(context);
    if (_session != session) {
      _session?.libraryUpdate.removeListener(_reloadGames);
      _session = session;
      _session?.libraryUpdate.addListener(_reloadGames);
    }
  }

  @override
  void dispose() {
    _session?.libraryUpdate.removeListener(_reloadGames);
    super.dispose();
  }

  void _reloadGames() {
    if (!mounted) return;
    setState(() {
      _gamesFuture = _fetchMyGames();
    });
  }

  Future<List<({Game game, double rating})>> _fetchMyGames() async {
    final rows = await _reviewRepo.fetchAllUserLibraryGames();
    final parsed = <({Game game, double rating})>[];
    for (final row in rows) {
      final rawGame = row['games'];
      if (rawGame is! Map) continue;
      final rating = (row['rating'] as num?)?.toDouble() ?? 0.0;
      parsed.add((
        game: Game.fromMap(Map<String, dynamic>.from(rawGame)),
        rating: rating,
      ));
    }
    return parsed;
  }

  Future<void> _signOut() async {
    try {
      await _settingsService.setMainTabIndex(0);
      if (mounted) SessionScope.of(context).resetValuesToDefaults();
      GameDetailsController.clearSessionCache();
      await _authRepo.signOut();
    } catch (e) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text('No se pudo cerrar sesión: $e')),
      );
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: const CorpusScreenTitle('Mi Biblioteca'),
        actions: [
          IconButton(
            icon: const CorpusTablerIcon(CorpusIconKind.search),
            onPressed: () async {
              await context.pushSearch();
              if (!mounted) return;
              _reloadGames();
            },
          ),
          IconButton(
            icon: const CorpusTablerIcon(CorpusIconKind.logout),
            onPressed: _signOut,
          ),
        ],
      ),
      body: FutureBuilder<List<({Game game, double rating})>>(
        future: _gamesFuture,
        builder: (context, snapshot) {
          // 1. Estado de carga
          if (snapshot.connectionState == ConnectionState.waiting) {
            return const Center(child: CircularProgressIndicator());
          }
          // 2. Estado de error (ej. sin internet)
          if (snapshot.hasError) {
            return Center(
              child: Text(
                'Oops, no hemos podido cargar tu biblioteca.\nRevisa tu conexión a internet.',
                textAlign: TextAlign.center,
                style: TextStyle(
                  color: Theme.of(context).colorScheme.error,
                  fontSize: 16,
                ),
              ),
            );
          }

          final myGames = snapshot.data ?? [];

          // 3. Estado vacío (cuando la nube dice que tienes 0 juegos)
          if (myGames.isEmpty) {
            return Center(
              child: Column(
                mainAxisAlignment: MainAxisAlignment.center,
                children: [
                  CorpusTablerIcon(CorpusIconKind.videogameAssetOff,
                    size: 80,
                    color: Theme.of(context).colorScheme.onSurfaceVariant,
                  ),
                  const SizedBox(height: 16),
                  const Text(
                    'Tu biblioteca está vacía',
                    style: TextStyle(fontSize: 24, fontWeight: FontWeight.bold),
                  ),
                  const SizedBox(height: 8),
                  Text(
                    'Pulsa el botón + para añadir\ntus primeros juegos.',
                    style: TextStyle(
                      fontSize: 16,
                      color: Theme.of(context).colorScheme.onSurfaceVariant,
                    ),
                    textAlign: TextAlign.center,
                  ),
                ],
              ),
            );
          }

          // 4. Estado de éxito (dibujamos la cuadrícula real)
          return GridView.builder(
            padding: EdgeInsets.only(
              left: 8.0,
              right: 8.0,
              top: 8.0,
              bottom: getBottomSpacer(context),
            ),
            gridDelegate: const SliverGridDelegateWithMaxCrossAxisExtent(
              maxCrossAxisExtent: 150, // Anchura máxima ideal de cada carátula
              childAspectRatio: IgdbConstants.coverAspectRatio,
              crossAxisSpacing: 8,
              mainAxisSpacing: 8,
            ),
            itemCount: myGames.length,
            itemBuilder: (context, index) {
              final entry = myGames[index];

              return GameCard(
                game: entry.game,
                isInLibrary: true,
                userRating: entry.rating,
                onReturn: _reloadGames,
              );
            },
          );
        },
      ),
      floatingActionButton: FloatingActionButton(
        onPressed: () async {
          await context.pushSearch();
          if (!mounted) return;
          _reloadGames();
        },
        child: const CorpusTablerIcon(CorpusIconKind.add),
      ),
    );
  }
}
