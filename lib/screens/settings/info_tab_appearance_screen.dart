import 'package:flutter/material.dart';
import 'package:corpus/widgets/corpus_icon_kind.dart';
import 'package:corpus/widgets/corpus_tabler_icon.dart';

import '../../services/user_settings_service.dart';
import '../../state/session_state.dart';
import '../../utils/appearance_sections_config.dart';
import 'widgets/reorderable_sections_editor.dart';

class InfoTabAppearanceScreen extends StatefulWidget {
  const InfoTabAppearanceScreen({super.key});

  @override
  State<InfoTabAppearanceScreen> createState() =>
      _InfoTabAppearanceScreenState();
}

class _InfoTabAppearanceScreenState extends State<InfoTabAppearanceScreen> {
  List<String> _order = [];
  Set<String> _hiddenItems = {};
  bool _isLoading = true;
  Future<void> _saveQueue = Future<void>.value();

  @override
  void initState() {
    super.initState();
    _loadPreferences();
  }

  Future<void> _loadPreferences() async {
    final settings = await UserSettingsService().loadInfoTabAppearanceSettings();

    if (mounted) {
      setState(() {
        _order = settings.order;
        _hiddenItems = settings.hidden;
        _isLoading = false;
      });
    }
  }

  Future<void> _savePreferences() {
    final order = List<String>.from(_order);
    final hidden = Set<String>.from(_hiddenItems);
    final session = SessionScope.maybeOf(context);

    final next = _saveQueue.then((_) async {
      await UserSettingsService().saveInfoTabAppearance(
        order: order,
        hidden: hidden,
      );
      session?.notifyInfoTabAppearanceUpdated();
    });
    _saveQueue = next.catchError((_) {});
    return next;
  }

  void _onReorderItem(int oldIndex, int newIndex) {
    setState(() {
      final item = _order.removeAt(oldIndex);
      _order.insert(newIndex, item);
    });
    _savePreferences();
  }

  void _toggleVisibility(String key, bool isVisible) {
    setState(() {
      if (isVisible) {
        _hiddenItems.remove(key);
      } else {
        _hiddenItems.add(key);
      }
    });
    _savePreferences();
  }

  void _resetToDefault() {
    setState(() {
      _order = List<String>.from(InfoTabSectionsConfig.defaultOrder);
      _hiddenItems.clear();
    });
    _savePreferences();
  }

  @override
  Widget build(BuildContext context) {
    return ReorderableSectionsEditor(
      title: 'Personalizar pestaña Información',
      appBarBackgroundColor: Theme.of(context).scaffoldBackgroundColor,
      appBarActions: [
        IconButton(
          icon: const CorpusTablerIcon(CorpusIconKind.restartAlt),
          tooltip: 'Restablecer por defecto',
          onPressed: _resetToDefault,
        ),
      ],
      description:
          'Arrastra para reordenar las secciones y usa el interruptor para ocultar o mostrar cada una en los detalles del juego.',
      descriptionPadding: const EdgeInsets.fromLTRB(16.0, 12.0, 16.0, 20.0),
      descriptionStyle: TextStyle(
        color: Theme.of(context).colorScheme.onSurfaceVariant,
        fontSize: 14,
      ),
      isLoading: _isLoading,
      order: _order,
      hiddenItems: _hiddenItems,
      itemLabels: InfoTabSectionsConfig.itemLabels,
      itemIcons: InfoTabSectionsConfig.itemIcons,
      boldVisibleLabels: true,
      onReorder: _onReorderItem,
      onToggleVisibility: _toggleVisibility,
    );
  }
}
