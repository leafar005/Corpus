import 'package:flutter/material.dart';
import 'package:corpus/widgets/corpus_tabler_icon.dart';
import 'package:corpus/widgets/corpus_icon_kind.dart';
import '../../repositories/profile_repository.dart';
import '../../theme/corpus_theme_extension.dart';
import '../../utils/igdb_constants.dart';
import '../../widgets/corpus_section_title.dart';
import 'package:corpus/routes/app_navigation_controller.dart';
import '../../utils/validation_utils.dart';
import '../../widgets/corpus_network_image.dart';

class HallOfFameSelectorScreen extends StatefulWidget {
  final int pinOrder;
  final ProfileRepository? profileRepository;

  const HallOfFameSelectorScreen({
    super.key,
    required this.pinOrder,
    this.profileRepository,
  });

  @override
  State<HallOfFameSelectorScreen> createState() =>
      _HallOfFameSelectorScreenState();
}

class _HallOfFameSelectorScreenState extends State<HallOfFameSelectorScreen> {
  late final ProfileRepository _profileRepo =
      widget.profileRepository ?? ProfileRepository();
  bool _isLoading = true;
  List<Map<String, dynamic>> _beatenGames = [];
  String _searchQuery = '';

  @override
  void initState() {
    super.initState();
    _fetchBeatenGames();
  }

  Future<void> _fetchBeatenGames() async {
    final userId = _profileRepo.currentUserId;
    if (userId == null) {
      if (mounted) setState(() => _isLoading = false);
      return;
    }
    try {
      final gamesList = await _profileRepo.fetchBeatenGamesForHallOfFame();

      if (mounted) {
        setState(() {
          _beatenGames = gamesList;
          _isLoading = false;
        });
      }
    } catch (e) {
      debugPrint('[HallOfFameSelector] Error cargando completados: $e');
      if (mounted) setState(() => _isLoading = false);
    }
  }

  Future<void> _selectGame(int gameId) async {
    if (widget.pinOrder < 1 || widget.pinOrder > 5 || gameId <= 0) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Selección no válida.')),
      );
      return;
    }
    setState(() => _isLoading = true);
    if (_profileRepo.currentUserId == null) {
      if (mounted) setState(() => _isLoading = false);
      return;
    }

    try {
      await _profileRepo.upsertHallOfFameSlot(
        pinOrder: widget.pinOrder,
        gameId: gameId,
      );

      if (mounted) {
        Navigator.pop(context, true);
        AppNavigationController.instance
            .syncBrowserHistoryAfterProgrammaticPop();
      }
    } catch (e) {
      debugPrint('[HallOfFameSelector] Error seleccionando juego: $e');
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text(
              friendlyErrorMessage(
                e,
                fallback: 'No se pudo actualizar el Hall of Fame.',
              ),
            ),
          ),
        );
        setState(() => _isLoading = false);
      }
    }
  }

  Future<void> _removeGame() async {
    if (widget.pinOrder < 1 || widget.pinOrder > 5) return;
    setState(() => _isLoading = true);
    if (_profileRepo.currentUserId == null) {
      if (mounted) setState(() => _isLoading = false);
      return;
    }

    try {
      await _profileRepo.removeHallOfFameSlot(widget.pinOrder);

      if (mounted) {
        Navigator.pop(context, true);
        AppNavigationController.instance
            .syncBrowserHistoryAfterProgrammaticPop();
      }
    } catch (e) {
      debugPrint('[HallOfFameSelector] Error quitando juego: $e');
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text(
              friendlyErrorMessage(
                e,
                fallback: 'No se pudo quitar el juego del Hall of Fame.',
              ),
            ),
          ),
        );
        setState(() => _isLoading = false);
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final filteredGames = _beatenGames.where((game) {
      final title = (game['title'] ?? game['name'] ?? '')
          .toString()
          .toLowerCase();
      return title.contains(_searchQuery.toLowerCase());
    }).toList();

    return Scaffold(
      backgroundColor: Theme.of(context).scaffoldBackgroundColor,
      appBar: AppBar(
        title: CorpusScreenTitle('Pin #${widget.pinOrder}'),
        backgroundColor: Theme.of(context).colorScheme.surface,
        actions: [
          IconButton(
            icon: const CorpusTablerIcon(CorpusIconKind.DeleteOutline, color: Colors.red),
            tooltip: 'Vaciar hueco',
            onPressed: _removeGame,
          ),
        ],
      ),
      body: _isLoading
          ? const Center(child: CircularProgressIndicator())
          : _beatenGames.isEmpty
          ? const Center(
              child: Text('No tienes juegos completados para destacar.'),
            )
          : Column(
              children: [
                Padding(
                  padding: const EdgeInsets.all(16.0),
                  child: TextField(
                    decoration: InputDecoration(
                      hintText: 'Buscar juego...',
                      prefixIcon: const CorpusTablerIcon(CorpusIconKind.Search),
                      border: OutlineInputBorder(
                        borderRadius: BorderRadius.circular(12),
                      ),
                      contentPadding: const EdgeInsets.symmetric(vertical: 0),
                    ),
                    onChanged: (value) {
                      setState(() {
                        _searchQuery = value;
                      });
                    },
                  ),
                ),
                if (filteredGames.isEmpty)
                  const Expanded(
                    child: Center(
                      child: Text('No se encontraron juegos con ese nombre.'),
                    ),
                  )
                else
                  Expanded(
                    child: GridView.builder(
                      padding: const EdgeInsets.symmetric(horizontal: 16),
                      gridDelegate:
                          const SliverGridDelegateWithMaxCrossAxisExtent(
                            maxCrossAxisExtent: 140,
                            childAspectRatio: IgdbConstants.coverAspectRatio,
                            crossAxisSpacing: 12,
                            mainAxisSpacing: 12,
                          ),
                      itemCount: filteredGames.length,
                      itemBuilder: (context, index) {
                        final game = filteredGames[index];
                        final coverUrl = (game['cover_url'] as String?) ?? '';

                        return GestureDetector(
                          onTap: () =>
                              _selectGame(game['igdb_id'] ?? game['id']),
                          child: ClipRRect(
                            borderRadius: CorpusThemeExtension.of(context).radiusSmall,
                            child: coverUrl.isNotEmpty
                                ? CorpusNetworkImage(
                                    url: coverUrl,
                                    cacheWidth: 280,
                                    fit: BoxFit.cover,
                                  )
                                : Container(
                                    color: Theme.of(context).primaryColorDark,
                                  ),
                          ),
                        );
                      },
                    ),
                  ),
              ],
            ),
    );
  }
}
