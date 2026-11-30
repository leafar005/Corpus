import 'package:flutter/material.dart';
import 'package:corpus/widgets/corpus_icon_kind.dart';
import 'package:corpus/widgets/corpus_tabler_icon.dart';

import '../../services/user_settings_service.dart';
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
    return UserSettingsService().saveHomeAppearanceSettings(
      order: _order,
      hidden: _hiddenItems,
      anticipatedCountdownStyle: _anticipatedCountdownStyle,
      wishlistCountdownStyle: _wishlistCountdownStyle,
      bundlesEndingSoonDays: _bundlesEndingSoonDays,
    );
  }

  void _onReorderItem(int oldIndex, int newIndex) {
    setState(() {
      if (newIndex > oldIndex) {
        newIndex -= 1;
      }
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
          content: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              // ignore: deprecated_member_use
              RadioListTile<String>(
                title: const Text('Completa (Días, Horas, Minutos)'),
                value: 'full',
                // ignore: deprecated_member_use
                groupValue: currentStyle,
                // ignore: deprecated_member_use
                onChanged: (value) => Navigator.pop(context, value),
              ),
              // ignore: deprecated_member_use
              RadioListTile<String>(
                title: const Text('Solo días totales'),
                value: 'days_only',
                // ignore: deprecated_member_use
                groupValue: currentStyle,
                // ignore: deprecated_member_use
                onChanged: (value) => Navigator.pop(context, value),
              ),
            ],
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
      defaultIcon: CorpusIconKind.ViewCarouselOutlined,
      strikeThroughHiddenLabels: true,
      onReorder: _onReorderItem,
      onToggleVisibility: _toggleVisibility,
      extraTrailingActionsBuilder: (context, key) {
        if (key == 'anticipated_games' || key == 'wishlist_anticipated') {
          return [
            IconButton(
              icon: const CorpusTablerIcon(CorpusIconKind.SettingsOutlined),
              onPressed: () => _showCountdownStyleDialog(key),
            ),
          ];
        }
        if (key == 'bundles_ending_soon') {
          return [
            IconButton(
              icon: const CorpusTablerIcon(CorpusIconKind.SettingsOutlined),
              onPressed: _showBundlesDaysDialog,
            ),
          ];
        }
        return const [];
      },
    );
  }
}
