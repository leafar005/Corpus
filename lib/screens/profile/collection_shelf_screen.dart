import 'dart:async';

import 'package:flutter/material.dart';
import 'package:corpus/routes/app_navigation_controller.dart';
import 'package:corpus/widgets/corpus_icon_kind.dart';
import 'package:corpus/widgets/corpus_section_title.dart';
import 'package:corpus/widgets/corpus_tabler_icon.dart';
import '../../repositories/collection_repository.dart';

import '../my_games/collection_tab.dart';

/// Pantalla de depuración: estantería virtual de juegos por plataforma.
/// Ruta: `/private/collection`
class CollectionShelfScreen extends StatefulWidget {
  const CollectionShelfScreen({super.key, this.repository});

  final CollectionRepository? repository;

  @override
  State<CollectionShelfScreen> createState() => _CollectionShelfScreenState();
}

class _CollectionShelfScreenState extends State<CollectionShelfScreen> {
  final _tabKey = GlobalKey<CollectionTabState>();
  late final CollectionRepository _repo =
      widget.repository ?? CollectionRepository();
  StreamSubscription<dynamic>? _authSub;
  bool _isTabLoading = true;

  String? get _userId => _repo.currentUserId;

  @override
  void initState() {
    super.initState();
    _authSub = _repo.onAuthEvent.listen((_) {
      if (mounted) setState(() {});
    });
  }

  @override
  void dispose() {
    _authSub?.cancel();
    super.dispose();
  }

  Future<void> _reload() => _tabKey.currentState?.reload() ?? Future.value();

  @override
  Widget build(BuildContext context) {
    final userId = _userId;

    return Scaffold(
      appBar: AppBar(
        leading: BackButton(
          onPressed: () => AppNavigationController.instance.requestBack(context),
        ),
        title: const CorpusScreenTitle('Mi Estantería'),
        actions: [
          IconButton(
            icon: const CorpusTablerIcon(CorpusIconKind.refresh),
            tooltip: 'Recargar',
            onPressed: _isTabLoading ? null : _reload,
          ),
        ],
      ),
      bottomNavigationBar: userId != null
          ? Material(
              elevation: 8,
              color: Theme.of(context).colorScheme.surface,
              child: SafeArea(
                top: false,
                child: Padding(
                  padding: const EdgeInsets.fromLTRB(16, 10, 16, 10),
                  child: CollectionShelfActionBar(
                    onBulkAdd: () => _tabKey.currentState?.openBulkAdd(),
                    onAddGame: () => _tabKey.currentState?.openAddGame(),
                  ),
                ),
              ),
            )
          : null,
      body: userId == null
          ? Center(
              child: Padding(
                padding: const EdgeInsets.all(24),
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    CorpusTablerIcon(
                      CorpusIconKind.shelves,
                      size: 64,
                      color: Theme.of(context).colorScheme.onSurfaceVariant,
                    ),
                    const SizedBox(height: 16),
                    Text(
                      'Inicia sesión para ver tu estantería',
                      textAlign: TextAlign.center,
                      style: Theme.of(context).textTheme.titleMedium,
                    ),
                  ],
                ),
              ),
            )
          : RefreshIndicator(
              onRefresh: _reload,
              child: CustomScrollView(
                physics: const AlwaysScrollableScrollPhysics(),
                slivers: [
                  CollectionTab(
                    key: _tabKey,
                    userId: userId,
                    showInlineActions: false,
                    horizontalPadding: 20,
                    onLoadingChanged: (loading) {
                      if (mounted && _isTabLoading != loading) {
                        setState(() => _isTabLoading = loading);
                      }
                    },
                  ),
                ],
              ),
            ),
    );
  }
}
