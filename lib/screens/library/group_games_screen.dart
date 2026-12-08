import 'package:flutter/material.dart';
import 'package:corpus/globals.dart';
import '../../utils/igdb_constants.dart';
import '../../services/igdb_service.dart';
import '../../widgets/game_card.dart';
import '../../models/models.dart';
import '../../widgets/corpus_section_title.dart';

class GroupGamesScreen extends StatefulWidget {
  final String title;
  final int collectionId;
  final bool isFranchise;
  final bool isCompany;
  final bool isPublisher;

  const GroupGamesScreen({
    super.key,
    required this.title,
    required this.collectionId,
    this.isFranchise = false,
    this.isCompany = false,
    this.isPublisher = false,
  });

  @override
  State<GroupGamesScreen> createState() => _GroupGamesScreenState();
}

class _GroupGamesScreenState extends State<GroupGamesScreen> {
  List<Game> _games = const [];
  bool _isLoading = true;
  String? _error;

  @override
  void initState() {
    super.initState();
    _loadGames();
  }

  Future<void> _loadGames() async {
    setState(() {
      _isLoading = true;
      _error = null;
    });
    try {
      final rawGames = widget.isCompany
          ? await IGDBService.getAchievementGames(
              companyId: widget.collectionId,
              asPublisher: widget.isPublisher,
              limit: 100,
            )
          : await IGDBService.getGamesByCollection(
              widget.collectionId,
              isFranchise: widget.isFranchise,
            );
      final parsed = rawGames
          .whereType<Map>()
          .map((g) => Game.fromMap(Map<String, dynamic>.from(g)))
          .toList();
      if (mounted) {
        setState(() {
          _games = parsed;
          _isLoading = false;
        });
      }
    } catch (e) {
      debugPrint('[GroupGamesScreen] Error loading games: $e');
      if (mounted) {
        setState(() {
          _error = 'No se pudieron cargar los juegos. Inténtalo de nuevo.';
          _isLoading = false;
        });
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: CorpusScreenTitle(widget.title)),
      body: _isLoading
          ? const Center(child: CircularProgressIndicator())
          : _error != null
          ? Center(
              child: Padding(
                padding: const EdgeInsets.all(24),
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Text(
                      _error!,
                      textAlign: TextAlign.center,
                      style: TextStyle(
                        color: Theme.of(context).colorScheme.error,
                      ),
                    ),
                    const SizedBox(height: 12),
                    FilledButton.tonal(
                      onPressed: _loadGames,
                      child: const Text('Reintentar'),
                    ),
                  ],
                ),
              ),
            )
          : _games.isEmpty
          ? const Center(
              child: Text(
                'No se encontraron juegos para esta saga/franquicia.',
              ),
            )
          : GridView.builder(
              padding: EdgeInsets.fromLTRB(
                16,
                16,
                16,
                16 + getBottomSpacer(context),
              ),
              gridDelegate: const SliverGridDelegateWithMaxCrossAxisExtent(
                maxCrossAxisExtent: 160,
                childAspectRatio: IgdbConstants.coverAspectRatio,
                crossAxisSpacing: 16,
                mainAxisSpacing: 16,
              ),
              itemCount: _games.length,
              itemBuilder: (context, index) {
                return GameCard(
                  game: _games[index],
                  onReturn: () {},
                );
              },
            ),
    );
  }
}
