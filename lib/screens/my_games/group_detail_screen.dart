import 'package:flutter/material.dart';
import 'package:corpus/globals.dart';
import 'package:corpus/state/session_state.dart';
import 'package:corpus/widgets/corpus_icon_kind.dart';
import 'package:corpus/widgets/corpus_tabler_icon.dart';
import 'package:corpus/widgets/design/corpus_empty_state.dart';
import 'package:corpus/widgets/design/corpus_search_field.dart';
import 'package:corpus/widgets/design/corpus_snackbar.dart';
import '../../models/models.dart';
import '../../repositories/game_group_repository.dart';
import '../../widgets/game_card.dart';
import 'widgets/game_search_picker_sheet.dart';
import 'widgets/group_form_dialog.dart';

/// Vista de detalle de una colección.
///
/// Parámetros:
/// - [userId] — propietario de la colección (puede ser otro usuario).
/// - [isRanked] — si true muestra el número de posición en cada tarjeta.
class GroupDetailScreen extends StatefulWidget {
  const GroupDetailScreen({
    super.key,
    required this.userId,
    required this.groupId,
    required this.initialName,
    this.isRanked = false,
    this.onChanged,
    this.repository,
  });

  final String userId;
  final String groupId;
  final String initialName;
  final bool isRanked;
  final VoidCallback? onChanged;
  final GameGroupRepository? repository;

  @override
  State<GroupDetailScreen> createState() => _GroupDetailScreenState();
}

class _GroupDetailScreenState extends State<GroupDetailScreen> {
  late final GameGroupRepository _repository =
      widget.repository ?? GameGroupRepository();

  GameGroup? _group;
  bool _loading = true;
  int _reorderSeq = 0;
  String? _error;

  final TextEditingController _searchController = TextEditingController();
  String _searchQuery = '';

  bool get _isOwner => _repository.currentUserId == widget.userId;

  bool get _isRanked => _group?.isRanked ?? widget.isRanked;

  @override
  void initState() {
    super.initState();
    _load();
    _searchController.addListener(() {
      final next = _searchController.text.toLowerCase();
      if (next == _searchQuery) return;
      setState(() => _searchQuery = next);
    });
  }

  @override
  void dispose() {
    _searchController.dispose();
    super.dispose();
  }

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _error = null;
    });

    try {
      final group = await _repository.fetchGroupDetail(
        widget.groupId,
        widget.userId,
      );
      if (!mounted) return;
      setState(() {
        _group = group;
        _loading = false;
        if (group == null) _error = 'Colección no encontrada';
      });
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _loading = false;
        _error = 'No se pudo cargar la colección';
      });
    }
  }

  List<GameGroupItem> get _filteredItems {
    final items = _group?.items ?? [];
    final q = _searchQuery.trim();
    if (q.isEmpty) return items;
    return items.where((i) {
      return i.game?.title.toLowerCase().contains(q) ?? false;
    }).toList();
  }

  Future<void> _addGame() async {
    if (!_isOwner) return;
    final excludeIds = (_group?.items ?? []).map((i) => i.gameId).toSet();

    final game = await showGameSearchPicker(
      context,
      excludeGameIds: excludeIds,
      title: 'Añadir a la colección',
      subtitle: 'Elige entre tus juegos terminados',
    );

    if (!mounted || game == null) return;

    try {
      await _repository.addGameToGroup(groupId: widget.groupId, game: game);
      widget.onChanged?.call();
      await _load();
      if (mounted) {
        showCorpusSnackBar(
          context,
          message: '«${game.title}» añadido',
          variant: CorpusSnackBarVariant.success,
        );
      }
    } catch (_) {
      if (mounted) {
        showCorpusSnackBar(
          context,
          message:
              'No se pudo añadir el juego (¿ya está en la colección?)',
          variant: CorpusSnackBarVariant.error,
        );
      }
    }
  }

  Future<void> _removeItem(GameGroupItem item) async {
    if (!_isOwner) return;
    final confirm = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Quitar de la colección'),
        content: Text(
          '¿Quitar «${item.game?.title ?? 'este juego'}» de la colección?',
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(ctx, false),
            child: const Text('Cancelar'),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(ctx, true),
            child: const Text('Quitar'),
          ),
        ],
      ),
    );

    if (!mounted || confirm != true) return;

    try {
      await _repository.removeGameFromGroup(item.id);
      if (!mounted) return;
      widget.onChanged?.call();
      await _load();
    } catch (_) {
      if (mounted) {
        showCorpusSnackBar(
          context,
          message: 'No se pudo quitar el juego de la colección',
          variant: CorpusSnackBarVariant.error,
        );
      }
    }
  }

  Future<bool> _onReorder(int oldIndex, int newIndex) async {
    final items = List<GameGroupItem>.from(_group?.items ?? []);
    if (oldIndex < 0 ||
        oldIndex >= items.length ||
        newIndex < 0 ||
        newIndex >= items.length ||
        oldIndex == newIndex) {
      return false;
    }
    final previousGroup = _group;
    final seq = ++_reorderSeq;
    final moved = items.removeAt(oldIndex);
    items.insert(newIndex, moved);

    setState(() {
      _group = _group?.copyWith(items: items);
    });

    try {
      await _repository.reorderItems(
        widget.groupId,
        items.map((i) => i.id).toList(),
      );
      widget.onChanged?.call();
      return true;
    } catch (_) {
      if (mounted && seq == _reorderSeq) {
        setState(() {
          _group = previousGroup;
        });
        showCorpusSnackBar(
          context,
          message: 'No se pudo guardar el nuevo orden',
          variant: CorpusSnackBarVariant.error,
        );
      }
      return false;
    }
  }

  Future<void> _openReorderSheet() async {
    if (!_isOwner) return;
    var items = List<GameGroupItem>.from(_group?.items ?? []);
    if (items.length < 2) return;

    await showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      useSafeArea: true,
      builder: (ctx) {
        return StatefulBuilder(
          builder: (ctx, setSheetState) {
            return SizedBox(
              height: MediaQuery.sizeOf(ctx).height * 0.7,
              child: Column(
                children: [
                  const SizedBox(height: 8),
                  Center(
                    child: Container(
                      width: 40,
                      height: 4,
                      decoration: BoxDecoration(
                        color: Theme.of(ctx).colorScheme.outlineVariant,
                        borderRadius: BorderRadius.circular(2),
                      ),
                    ),
                  ),
                  Padding(
                    padding: const EdgeInsets.fromLTRB(16, 12, 8, 8),
                    child: Row(
                      children: [
                        Expanded(
                          child: Text(
                            'Reordenar juegos',
                            style:
                                Theme.of(ctx).textTheme.titleMedium?.copyWith(
                                      fontWeight: FontWeight.bold,
                                    ),
                          ),
                        ),
                        IconButton(
                          icon: const CorpusTablerIcon(CorpusIconKind.close),
                          onPressed: () => Navigator.pop(ctx),
                        ),
                      ],
                    ),
                  ),
                  const Divider(height: 1),
                  Expanded(
                    child: ReorderableListView.builder(
                      itemCount: items.length,
                      onReorderItem: (oldIdx, newIdx) async {
                        await _onReorder(oldIdx, newIdx);
                        if (!ctx.mounted) return;
                        setSheetState(() {
                          items = List<GameGroupItem>.from(
                            _group?.items ?? [],
                          );
                        });
                      },
                      itemBuilder: (ctx, index) {
                        final item = items[index];
                        return ListTile(
                          key: ValueKey(item.id),
                          leading: Row(
                            mainAxisSize: MainAxisSize.min,
                            children: [
                              const CorpusTablerIcon(
                                CorpusIconKind.dragHandle,
                              ),
                              const SizedBox(width: 8),
                              if (_isRanked)
                                SizedBox(
                                  width: 30,
                                  child: Text(
                                    '#${index + 1}',
                                    style: TextStyle(
                                      fontWeight: FontWeight.bold,
                                      color: _rankBadgeStyle(
                                        ctx,
                                        index + 1,
                                      ).accent,
                                    ),
                                  ),
                                ),
                            ],
                          ),
                          title: Text(
                            item.game?.title ?? 'Juego',
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                          ),
                        );
                      },
                    ),
                  ),
                ],
              ),
            );
          },
        );
      },
    );
    if (mounted) {
      await _load();
    }
  }

  Future<void> _editCollection() async {
    if (!_isOwner) return;
    final group = _group;
    if (group == null) return;

    final result = await showDialog<GroupFormResult>(
      context: context,
      builder: (_) => GroupFormDialog(
        title: 'Editar colección',
        confirmLabel: 'Guardar',
        initialName: group.name,
        initialDescription: group.description ?? '',
        initialIsRanked: group.isRanked,
        rankedSubtitle: 'Muestra número de posición (#1, #2…) en cada juego',
      ),
    );

    if (result == null || !mounted) return;

    try {
      await _repository.updateGroup(
        groupId: widget.groupId,
        name: result.name,
        description: result.description,
        isRanked: result.isRanked,
      );
      if (!mounted) return;
      widget.onChanged?.call();
      await _load();
      if (mounted) {
        showCorpusSnackBar(
          context,
          message: 'Colección actualizada',
          variant: CorpusSnackBarVariant.success,
        );
      }
    } catch (e) {
      if (mounted) {
        showCorpusSnackBar(
          context,
          message: 'No se pudieron guardar los cambios',
          variant: CorpusSnackBarVariant.error,
        );
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final items = _filteredItems;

    return Scaffold(
      appBar: AppBar(
        title: Text(_group?.name ?? widget.initialName),
        actions: [
          if (_isOwner) ...[
            if ((_group?.items.length ?? 0) >= 2)
              IconButton(
                icon: const CorpusTablerIcon(CorpusIconKind.dragHandle),
                tooltip: 'Reordenar juegos',
                onPressed: _openReorderSheet,
              ),
            IconButton(
              icon: const CorpusTablerIcon(CorpusIconKind.editOutlined),
              tooltip: 'Editar colección',
              onPressed: _editCollection,
            ),
            IconButton(
              icon: const CorpusTablerIcon(CorpusIconKind.add),
              tooltip: 'Añadir juego',
              onPressed: _addGame,
            ),
          ],
        ],
      ),
      body: _buildBody(items),
    );
  }

  Widget _buildBody(List<GameGroupItem> items) {
    if (_loading) {
      return const Center(child: CircularProgressIndicator());
    }

    if (_error != null) {
      return Center(
        child: CorpusEmptyState(
          icon: CorpusIconKind.errorOutline,
          title: _error!,
          actionLabel: 'Reintentar',
          actionIcon: CorpusIconKind.refresh,
          onAction: _load,
        ),
      );
    }

    final allItems = _group?.items ?? [];
    final isDesktop = MediaQuery.sizeOf(context).width > kDesktopBreakpoint;
    final horizontalPadding = isDesktop ? 40.0 : 16.0;
    final colorScheme = Theme.of(context).colorScheme;
    final description = _group?.description?.trim() ?? '';

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        // ── Cabecera de metadatos y descripción ───────────────────
        Padding(
          padding: EdgeInsets.fromLTRB(
            horizontalPadding,
            10,
            horizontalPadding,
            4,
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              if (description.isNotEmpty) ...[
                Text(
                  description,
                  style: TextStyle(
                    fontSize: 14,
                    color: colorScheme.onSurfaceVariant,
                  ),
                ),
                const SizedBox(height: 8),
              ],
              Wrap(
                spacing: 8,
                runSpacing: 6,
                crossAxisAlignment: WrapCrossAlignment.center,
                children: [
                  Container(
                    padding: const EdgeInsets.symmetric(
                      horizontal: 9,
                      vertical: 4,
                    ),
                    decoration: BoxDecoration(
                      color: colorScheme.surfaceContainerHighest,
                      borderRadius: BorderRadius.circular(999),
                    ),
                    child: Text(
                      allItems.length == 1
                          ? '1 juego'
                          : '${allItems.length} juegos',
                      style: TextStyle(
                        fontSize: 12,
                        fontWeight: FontWeight.w600,
                        color: colorScheme.onSurfaceVariant,
                      ),
                    ),
                  ),
                  if (_isRanked)
                    Container(
                      padding: const EdgeInsets.symmetric(
                        horizontal: 9,
                        vertical: 4,
                      ),
                      decoration: BoxDecoration(
                        color: colorScheme.primary.withValues(alpha: 0.14),
                        borderRadius: BorderRadius.circular(999),
                      ),
                      child: Row(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          CorpusTablerIcon(
                            CorpusIconKind.emojiEventsOutlined,
                            size: 13,
                            color: colorScheme.primary,
                          ),
                          const SizedBox(width: 4),
                          Text(
                            'Colección rankeada',
                            style: TextStyle(
                              fontSize: 12,
                              fontWeight: FontWeight.w700,
                              color: colorScheme.primary,
                            ),
                          ),
                        ],
                      ),
                    ),
                ],
              ),
            ],
          ),
        ),
        // ── Buscador ──────────────────────────────────────────────
        if (allItems.isNotEmpty)
          Padding(
            padding: EdgeInsets.fromLTRB(
              horizontalPadding,
              8,
              horizontalPadding,
              8,
            ),
            child: SizedBox(
              height: 44,
              child: CorpusSearchField(
                controller: _searchController,
                hint: 'Buscar juego en la colección…',
                showClear: _searchQuery.isNotEmpty,
                onClear: () => _searchController.clear(),
                textAlignVertical: TextAlignVertical.center,
                contentPadding: const EdgeInsets.symmetric(
                  horizontal: 14,
                  vertical: 0,
                ),
              ),
            ),
          ),
        // ── Contenido ─────────────────────────────────────────────
        Expanded(
          child: allItems.isEmpty
              ? Center(
                  child: CorpusEmptyState(
                    icon: CorpusIconKind.videogameAsset,
                    title: 'Colección vacía',
                    subtitle: _isOwner
                        ? 'Añade juegos a esta colección en el orden que prefieras.'
                        : 'Esta colección aún no tiene juegos.',
                    actionLabel: _isOwner ? 'Añadir juego' : null,
                    actionIcon: _isOwner ? CorpusIconKind.add : null,
                    onAction: _isOwner ? _addGame : null,
                  ),
                )
              : items.isEmpty
                  ? Center(
                      child: CorpusEmptyState(
                        icon: CorpusIconKind.search,
                        title: 'Sin resultados',
                        subtitle:
                            'No hay juegos que coincidan con "$_searchQuery".',
                      ),
                    )
                  : _buildGridView(items, horizontalPadding),
        ),
      ],
    );
  }

  // ── Vista mosaico (GameCards) ──────────────────────────────────────────────

  Widget _buildGridView(List<GameGroupItem> items, double horizontalPadding) {
    final allGroupItems = _group?.items ?? [];
    final rankByItemId = {
      for (var i = 0; i < allGroupItems.length; i++) allGroupItems[i].id: i + 1,
    };

    return ValueListenableBuilder<int>(
      valueListenable: SessionScope.of(context).mobileGridColumns,
      builder: (context, columns, _) {
        return GridView.builder(
          padding: EdgeInsets.fromLTRB(
            horizontalPadding,
            8,
            horizontalPadding,
            getBottomSpacer(context),
          ),
          gridDelegate: getCorpusGridDelegate(
            context,
            columns,
            desktopMaxExtent: 130.0,
            spacing: 12.0,
          ),
          itemCount: items.length,
          itemBuilder: (context, index) {
            final item = items[index];
            final game = item.game;
            if (game == null) return const SizedBox.shrink();

            final rankNum = rankByItemId[item.id] ?? (index + 1);
            final rankColors = _rankBadgeStyle(context, rankNum);

            return Stack(
              fit: StackFit.expand,
              children: [
                GameCard(
                  key: ValueKey(item.id),
                  game: game,
                  isInLibrary: item.libraryStatus != null,
                  onReturn: _load,
                ),
                if (_isRanked)
                  Positioned(
                    top: 6,
                    left: 6,
                    child: IgnorePointer(
                      child: Container(
                        padding: const EdgeInsets.symmetric(
                          horizontal: 8,
                          vertical: 3,
                        ),
                        decoration: BoxDecoration(
                          color: rankColors.background,
                          borderRadius: BorderRadius.circular(8),
                          border: Border.all(
                            color: rankColors.accent,
                            width: 1.5,
                          ),
                          boxShadow: [
                            BoxShadow(
                              color: Colors.black.withValues(alpha: 0.45),
                              blurRadius: 4,
                            ),
                          ],
                        ),
                        child: Text(
                          '#$rankNum',
                          style: TextStyle(
                            color: rankColors.accent,
                            fontSize: 12,
                            fontWeight: FontWeight.w800,
                          ),
                        ),
                      ),
                    ),
                  ),
                if (_isOwner)
                  Positioned(
                    top: 4,
                    right: 4,
                    child: Material(
                      color: Colors.black.withValues(alpha: 0.65),
                      shape: const CircleBorder(),
                      child: InkWell(
                        customBorder: const CircleBorder(),
                        onTap: () => _removeItem(item),
                        child: const Padding(
                          padding: EdgeInsets.all(5),
                          child: CorpusTablerIcon(
                            CorpusIconKind.close,
                            size: 14,
                            color: Colors.white,
                          ),
                        ),
                      ),
                    ),
                  ),
              ],
            );
          },
        );
      },
    );
  }

  ({Color background, Color accent}) _rankBadgeStyle(
    BuildContext context,
    int rankNum,
  ) {
    return switch (rankNum) {
      1 => (
        background: const Color(0xFF2B2105).withValues(alpha: 0.92),
        accent: const Color(0xFFFFD700), // Oro
      ),
      2 => (
        background: const Color(0xFF1E242B).withValues(alpha: 0.92),
        accent: const Color(0xFFD6DEE8), // Plata
      ),
      3 => (
        background: const Color(0xFF2A190B).withValues(alpha: 0.92),
        accent: const Color(0xFFE08B44), // Bronce
      ),
      _ => (
        background: Colors.black.withValues(alpha: 0.82),
        accent: Theme.of(context).colorScheme.primary,
      ),
    };
  }
}
