import 'package:flutter/material.dart';
import 'package:corpus/widgets/corpus_icon_kind.dart';
import 'package:corpus/widgets/corpus_tabler_icon.dart';

import '../../services/user_settings_service.dart';
import '../../state/session_state.dart';
import '../../utils/appearance_sections_config.dart';
import 'widgets/reorderable_sections_editor.dart';

class HomeAppearanceScreen extends StatefulWidget {
  const HomeAppearanceScreen({super.key});

  @override
  State<HomeAppearanceScreen> createState() => _HomeAppearanceScreenState();
}

class _HomeAppearanceScreenState extends State<HomeAppearanceScreen> {
  List<String> _order = [];
  Set<String> _hiddenItems = {};
  String _anticipatedCountdownStyle = 'full';
  String _wishlistCountdownStyle = 'full';
  int _bundlesEndingSoonDays = 3;
  bool _isLoading = true;
  Future<void> _saveQueue = Future<void>.value();

  @override
  void initState() {
    super.initState();
    _loadPreferences();
  }

  Future<void> _loadPreferences() async {
    final settings = await UserSettingsService().loadHomeAppearanceSettings();

    if (mounted) {
      setState(() {
        _order = settings.order;
        _hiddenItems = settings.hidden;
        _anticipatedCountdownStyle = settings.anticipatedStyle;
        _wishlistCountdownStyle = settings.wishlistStyle;
        _bundlesEndingSoonDays = settings.bundlesDays;
        _isLoading = false;
      });
    }
  }

  Future<void> _savePreferences() {
    final order = List<String>.from(_order);
    final hidden = Set<String>.from(_hiddenItems);
    final anticipatedStyle = _anticipatedCountdownStyle;
    final wishlistStyle = _wishlistCountdownStyle;
    final bundlesDays = _bundlesEndingSoonDays;
    final session = SessionScope.maybeOf(context);

    final next = _saveQueue.then((_) async {
      await UserSettingsService().saveHomeAppearanceSettings(
        order: order,
        hidden: hidden,
        anticipatedCountdownStyle: anticipatedStyle,
        wishlistCountdownStyle: wishlistStyle,
        bundlesEndingSoonDays: bundlesDays,
      );
      session?.notifyHomeAppearanceUpdated();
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

  Future<void> _showCountdownStyleDialog(String key) async {
    final currentStyle = key == 'wishlist_anticipated'
        ? _wishlistCountdownStyle
        : _anticipatedCountdownStyle;

    final result = await showDialog<String>(
      context: context,
      builder: (context) {
        return AlertDialog(
          title: Text(
            key == 'wishlist_anticipated'
                ? 'Formato de Cuenta Atrás (Wishlist)'
                : 'Formato de Cuenta Atrás (Anticipados)',
          ),
          content: RadioGroup<String>(
            groupValue: currentStyle,
            onChanged: (value) => Navigator.pop(context, value),
            child: const Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                RadioListTile<String>(
                  title: Text('Completa (Días, Horas, Minutos)'),
                  value: 'full',
                ),
                RadioListTile<String>(
                  title: Text('Solo días totales'),
                  value: 'days_only',
                ),
              ],
            ),
          ),
        );
      },
    );

    if (result != null && result != currentStyle && mounted) {
      setState(() {
        if (key == 'wishlist_anticipated') {
          _wishlistCountdownStyle = result;
        } else {
          _anticipatedCountdownStyle = result;
        }
      });
      _savePreferences();
    }
  }

  Future<void> _showBundlesDaysDialog() async {
    int tempDays = _bundlesEndingSoonDays;

    final result = await showDialog<int>(
      context: context,
      builder: (context) {
        return StatefulBuilder(
          builder: (context, setStateDialog) {
            return AlertDialog(
              title: const Text('Oportunidades Finales'),
              content: Column(
                mainAxisSize: MainAxisSize.min,
                children: [
                  Text(
                    'Mostrar bundles que terminen en los próximos $tempDays días:',
                  ),
                  const SizedBox(height: 16),
                  Slider(
                    value: tempDays.toDouble(),
                    min: 1,
                    max: 5,
                    divisions: 4,
                    label: tempDays.toString(),
                    onChanged: (value) {
                      setStateDialog(() {
                        tempDays = value.toInt();
                      });
                    },
                  ),
                ],
              ),
              actions: [
                TextButton(
                  onPressed: () => Navigator.pop(context),
                  child: const Text('Cancelar'),
                ),
                TextButton(
                  onPressed: () => Navigator.pop(context, tempDays),
                  child: const Text('Guardar'),
                ),
              ],
            );
          },
        );
      },
    );

    if (result != null && result != _bundlesEndingSoonDays && mounted) {
      setState(() {
        _bundlesEndingSoonDays = result;
      });
      _savePreferences();
    }
  }

  @override
  Widget build(BuildContext context) {
    return ReorderableSectionsEditor(
      title: 'Personalizar Inicio',
      description:
          'Mantén pulsado y arrastra para reordenar las secciones en la pantalla de inicio. También puedes ocultarlas usando los interruptores.',
      isLoading: _isLoading,
      order: _order,
      hiddenItems: _hiddenItems,
      itemLabels: HomeSectionsConfig.itemLabels,
      itemIcons: HomeSectionsConfig.itemIcons,
      defaultIcon: CorpusIconKind.viewCarouselOutlined,
      strikeThroughHiddenLabels: true,
      onReorder: _onReorderItem,
      onToggleVisibility: _toggleVisibility,
      extraTrailingActionsBuilder: (context, key) {
        if (key == 'anticipated_games' || key == 'wishlist_anticipated') {
          return [
            IconButton(
              icon: const CorpusTablerIcon(CorpusIconKind.settingsOutlined),
              onPressed: () => _showCountdownStyleDialog(key),
            ),
          ];
        }
        if (key == 'bundles_ending_soon') {
          return [
            IconButton(
              icon: const CorpusTablerIcon(CorpusIconKind.settingsOutlined),
              onPressed: _showBundlesDaysDialog,
            ),
          ];
        }
        return const [];
      },
    );
  }
}
