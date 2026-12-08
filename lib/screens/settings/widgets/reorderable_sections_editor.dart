import 'package:flutter/material.dart';
import 'package:corpus/globals.dart';
import 'package:corpus/theme/corpus_theme_extension.dart';
import 'package:corpus/widgets/corpus_icon_kind.dart';
import 'package:corpus/widgets/corpus_section_title.dart';
import 'package:corpus/widgets/corpus_tabler_icon.dart';

/// Editor reutilizable de secciones reordenables con interruptores de visibilidad
/// y acciones personalizadas por elemento, usado por `HomeAppearanceScreen` y
/// `InfoTabAppearanceScreen`.
class ReorderableSectionsEditor extends StatelessWidget {
  final String title;
  final List<Widget>? appBarActions;
  final Color? appBarBackgroundColor;
  final String description;
  final TextStyle? descriptionStyle;
  final EdgeInsetsGeometry descriptionPadding;
  final bool isLoading;
  final List<String> order;
  final Set<String> hiddenItems;
  final Map<String, String> itemLabels;
  final Map<String, CorpusIconKind> itemIcons;
  final CorpusIconKind defaultIcon;
  final void Function(int oldIndex, int newIndex) onReorder;
  final void Function(String key, bool isVisible) onToggleVisibility;
  final List<Widget> Function(BuildContext context, String key)?
      extraTrailingActionsBuilder;
  final bool boldVisibleLabels;
  final bool strikeThroughHiddenLabels;

  const ReorderableSectionsEditor({
    super.key,
    required this.title,
    this.appBarActions,
    this.appBarBackgroundColor,
    required this.description,
    this.descriptionStyle,
    this.descriptionPadding = const EdgeInsets.all(16.0),
    required this.isLoading,
    required this.order,
    required this.hiddenItems,
    required this.itemLabels,
    required this.itemIcons,
    this.defaultIcon = CorpusIconKind.infoOutline,
    required this.onReorder,
    required this.onToggleVisibility,
    this.extraTrailingActionsBuilder,
    this.boldVisibleLabels = false,
    this.strikeThroughHiddenLabels = false,
  });

  @override
  Widget build(BuildContext context) {
    final colorScheme = Theme.of(context).colorScheme;

    if (isLoading) {
      return Scaffold(
        backgroundColor: Theme.of(context).scaffoldBackgroundColor,
        appBar: AppBar(
          title: CorpusScreenTitle(title),
          backgroundColor: appBarBackgroundColor ?? Colors.transparent,
          elevation: 0,
          actions: appBarActions,
        ),
        body: const Center(child: CircularProgressIndicator()),
      );
    }

    return Scaffold(
      backgroundColor: Theme.of(context).scaffoldBackgroundColor,
      appBar: AppBar(
        title: CorpusScreenTitle(title),
        backgroundColor: appBarBackgroundColor ?? Colors.transparent,
        elevation: 0,
        actions: appBarActions,
      ),
      body: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Padding(
            padding: descriptionPadding,
            child: Text(
              description,
              style: descriptionStyle ??
                  TextStyle(
                    color: colorScheme.onSurface.withValues(alpha: 0.7),
                    fontSize: 14,
                  ),
            ),
          ),
          Expanded(
            child: ReorderableListView.builder(
              buildDefaultDragHandles: false,
              padding: EdgeInsets.only(
                top: 8,
                bottom: getBottomSpacer(context),
                left: 16,
                right: 16,
              ),
              itemCount: order.length,
              onReorderItem: onReorder,
              proxyDecorator: (child, index, animation) {
                return Material(
                  color: Colors.transparent,
                  shadowColor: Theme.of(
                    context,
                  ).shadowColor.withValues(alpha: 0.2),
                  elevation: 8,
                  child: child,
                );
              },
              itemBuilder: (context, index) {
                final key = order[index];
                final isVisible = !hiddenItems.contains(key);
                final label = itemLabels[key] ?? key;
                final icon = itemIcons[key] ?? defaultIcon;
                final extraActions =
                    extraTrailingActionsBuilder?.call(context, key) ?? const [];

                return Container(
                  key: ValueKey(key),
                  margin: const EdgeInsets.only(bottom: 8),
                  decoration: BoxDecoration(
                    color: colorScheme.surface,
                    borderRadius: CorpusThemeExtension.of(context).radiusMedium,
                    border: Border.all(
                      color: isVisible
                          ? colorScheme.outline.withValues(alpha: 0.2)
                          : Colors.transparent,
                    ),
                  ),
                  child: ListTile(
                    leading: CorpusTablerIcon(
                      icon,
                      color: isVisible
                          ? colorScheme.primary
                          : colorScheme.onSurfaceVariant,
                    ),
                    title: Text(
                      label,
                      style: TextStyle(
                        fontWeight: boldVisibleLabels && isVisible
                            ? FontWeight.bold
                            : FontWeight.normal,
                        color: isVisible
                            ? colorScheme.onSurface
                            : colorScheme.onSurfaceVariant,
                        decoration: strikeThroughHiddenLabels && !isVisible
                            ? TextDecoration.lineThrough
                            : null,
                      ),
                    ),
                    trailing: Row(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        ...extraActions,
                        Switch(
                          value: isVisible,
                          activeThumbColor: colorScheme.primary,
                          onChanged: (value) => onToggleVisibility(key, value),
                        ),
                        const SizedBox(width: 8),
                        ReorderableDragStartListener(
                          index: index,
                          child: CorpusTablerIcon(
                            CorpusIconKind.dragHandle,
                            color: colorScheme.onSurfaceVariant,
                          ),
                        ),
                      ],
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
