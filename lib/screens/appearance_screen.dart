import 'package:flutter/material.dart';
import 'package:corpus/widgets/corpus_tabler_icon.dart';
import 'package:corpus/widgets/corpus_icon_kind.dart';
import 'package:corpus/globals.dart';
import 'package:corpus/routes/corpus_router.dart';
import '../theme/corpus_theme_extension.dart';
import '../widgets/corpus_section_title.dart';
import 'package:corpus/utils/igdb_constants.dart';
import '../services/user_settings_service.dart';
import '../state/session_state.dart';

class AppearanceScreen extends StatefulWidget {
  const AppearanceScreen({super.key});

  @override
  State<AppearanceScreen> createState() => _AppearanceScreenState();
}

class _AppearanceScreenState extends State<AppearanceScreen> {
  Future<void> _prefsQueue = Future<void>.value();

  Future<void> _enqueuePref(Future<void> Function() task) {
    final next = _prefsQueue.then((_) => task());
    _prefsQueue = next.catchError((_) {});
    return next;
  }

  static const List<Color> _availableColors = [
    Colors.deepPurpleAccent,
    Colors.blueAccent,
    Colors.teal,
    Colors.green,
    Colors.amber,
    Colors.orange,
    Colors.redAccent,
    Colors.pinkAccent,
  ];

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: Theme.of(context).scaffoldBackgroundColor,
      appBar: AppBar(
        title: const CorpusScreenTitle('Apariencia'),
        backgroundColor: Theme.of(context).scaffoldBackgroundColor,
        elevation: 0,
        leading: const BackButton(),
      ),
      body: ListenableBuilder(
        listenable: themeNotifier,
        builder: (context, _) => ListView(
          padding: EdgeInsets.only(
            top: 8,
            bottom: getBottomSpacer(context),
            left: 16,
            right: 16,
          ),
          children: [
            const SizedBox(height: 16),
            const Text(
              'Tema de la aplicación',
              style: TextStyle(fontSize: 18, fontWeight: FontWeight.bold),
            ),
            const SizedBox(height: 16),
            _buildThemeOptions(),

            // ── Accent colour ───────────────────────────────────────────
            const SizedBox(height: 32),
            const Text(
              'Color principal',
              style: TextStyle(fontSize: 18, fontWeight: FontWeight.bold),
            ),
            const SizedBox(height: 8),
            Text(
              'Elige el tono que dominará los elementos visuales de Corpus.',
              style: TextStyle(
                color: Theme.of(context).colorScheme.onSurfaceVariant,
              ),
            ),
            const SizedBox(height: 24),
            _buildColorPicker(),

            // ── Screen customisation ────────────────────────────────────
            const SizedBox(height: 32),
            const Text(
              'Personalización de pantallas',
              style: TextStyle(fontSize: 18, fontWeight: FontWeight.bold),
            ),
            const SizedBox(height: 16),
            _buildHomeTabTile(),
            const SizedBox(height: 12),
            _buildInfoTabTile(),

            if (MediaQuery.sizeOf(context).width <= kDesktopBreakpoint) ...[
              const SizedBox(height: 32),
              const Text(
                'Cuadrícula en móviles',
                style: TextStyle(fontSize: 18, fontWeight: FontWeight.bold),
              ),
              const SizedBox(height: 8),
              Text(
                'Selecciona cuántas columnas quieres ver en las listas de juegos (perfil, búsqueda, etc).',
                style: TextStyle(
                  color: Theme.of(context).colorScheme.onSurfaceVariant,
                ),
              ),
              const SizedBox(height: 16),
              _buildGridColumnSelector(),
              const SizedBox(height: 16),
              _buildFloatingNavSelector(),
            ],

            const SizedBox(height: 24),
          ],
        ),
      ),
    );
  }

  Widget _buildHomeTabTile() {
    return Material(
      color: Theme.of(context).colorScheme.surface,
      borderRadius: CorpusThemeExtension.of(context).radiusLarge,
      child: ListTile(
        leading: CorpusTablerIcon(CorpusIconKind.dashboardCustomizeOutlined,
          color: Theme.of(context).colorScheme.primary,
        ),
        title: const Text(
          'Personalizar Inicio',
          style: TextStyle(fontWeight: FontWeight.bold),
        ),
        subtitle: const Text('Orden y visibilidad de las secciones'),
        trailing: const CorpusTablerIcon(CorpusIconKind.chevronRight),
        shape: RoundedRectangleBorder(
          borderRadius: CorpusThemeExtension.of(context).radiusLarge,
        ),
        onTap: () {
          context.pushHomeAppearance();
        },
      ),
    );
  }

  Widget _buildInfoTabTile() {
    return Material(
      color: Theme.of(context).colorScheme.surface,
      borderRadius: CorpusThemeExtension.of(context).radiusLarge,
      child: ListTile(
        leading: CorpusTablerIcon(CorpusIconKind.viewListOutlined,
          color: Theme.of(context).colorScheme.primary,
        ),
        title: const Text(
          'Personalizar pestaña Información',
          style: TextStyle(fontWeight: FontWeight.bold),
        ),
        subtitle: const Text('Orden y visibilidad de los campos'),
        trailing: const CorpusTablerIcon(CorpusIconKind.chevronRight),
        shape: RoundedRectangleBorder(
          borderRadius: CorpusThemeExtension.of(context).radiusLarge,
        ),
        onTap: () {
          context.pushInfoTabAppearance();
        },
      ),
    );
  }

  Widget _buildThemeOptions() {
    return Material(
      color: Theme.of(context).colorScheme.surface,
      borderRadius: CorpusThemeExtension.of(context).radiusLarge,
      child: Column(
        children: [
          _buildThemeTile(
            title: 'Sistema',
            icon: CorpusIconKind.brightnessAuto,
            mode: ThemeMode.system,
          ),
          const Divider(height: 1, indent: 56),
          _buildThemeTile(
            title: 'Claro',
            icon: CorpusIconKind.lightMode,
            mode: ThemeMode.light,
          ),
          const Divider(height: 1, indent: 56),
          _buildThemeTile(
            title: 'Oscuro',
            icon: CorpusIconKind.darkMode,
            mode: ThemeMode.dark,
          ),
        ],
      ),
    );
  }

  Widget _buildThemeTile({
    required String title,
    required CorpusIconKind icon,
    required ThemeMode mode,
  }) {
    final isSelected = themeNotifier.currentMode == mode;
    return ListTile(
      leading: CorpusTablerIcon(icon,
        color: isSelected
            ? Theme.of(context).colorScheme.primary
            : Theme.of(context).colorScheme.onSurfaceVariant,
      ),
      title: Text(
        title,
        style: TextStyle(
          fontWeight: isSelected ? FontWeight.bold : FontWeight.normal,
        ),
      ),
      trailing: isSelected
          ? CorpusTablerIcon(CorpusIconKind.checkCircle,
              color: Theme.of(context).colorScheme.primary,
            )
          : null,
      shape: RoundedRectangleBorder(
        borderRadius: CorpusThemeExtension.of(context).radiusLarge,
      ),
      onTap: () => _enqueuePref(() => themeNotifier.setTheme(mode)),
    );
  }

  Widget _buildColorPicker() {
    final isMobile = MediaQuery.sizeOf(context).width <= kDesktopBreakpoint;
    // An item is 60px wide. Spacing is 16px.
    // Width for N items = (N * 60) + ((N - 1) * 16)
    // 4 items: 4 * 60 + 3 * 16 = 240 + 48 = 288
    // 8 items: 8 * 60 + 7 * 16 = 480 + 112 = 592
    final double maxWidth = isMobile ? 288.0 : 592.0;

    return Center(
      child: SizedBox(
        width: maxWidth,
        child: Wrap(
          spacing: 16,
          runSpacing: 16,
          alignment: WrapAlignment.center,
          children: _availableColors.map((color) {
            final isSelected = themeNotifier.seedColor == color;
            return GestureDetector(
              onTap: () => _enqueuePref(() => themeNotifier.setColor(color)),
              child: AnimatedContainer(
                duration: const Duration(milliseconds: 200),
                width: 60,
                height: 60,
                decoration: BoxDecoration(
                  color: color,
                  shape: BoxShape.circle,
                  border: Border.all(
                    color: isSelected
                        ? Theme.of(context).colorScheme.onSurface
                        : Colors.transparent,
                    width: 3,
                  ),
                  boxShadow: [
                    if (isSelected)
                      BoxShadow(
                        color: color.withValues(alpha: 0.5),
                        blurRadius: 12,
                        spreadRadius: 2,
                      ),
                  ],
                ),
                child: isSelected
                    ? const CorpusTablerIcon(CorpusIconKind.check, color: Colors.white, size: 30)
                    : null,
              ),
            );
          }).toList(),
        ),
      ),
    );
  }

  Widget _buildGridColumnSelector() {
    final session = SessionScope.of(context);
    return ValueListenableBuilder<int>(
      valueListenable: session.mobileGridColumns,
      builder: (context, currentColumns, child) {
        return Row(
          mainAxisAlignment: MainAxisAlignment.spaceEvenly,
          children: [2, 3, 4].map((columns) {
            final isSelected = currentColumns == columns;
            final ext = CorpusThemeExtension.of(context);

            return GestureDetector(
              onTap: () {
                session.mobileGridColumns.value = columns;
                _enqueuePref(
                  () => UserSettingsService().setMobileGridColumns(columns),
                );
              },
              child: AnimatedContainer(
                duration: const Duration(milliseconds: 200),
                width: 80,
                height: 80,
                decoration: BoxDecoration(
                  color: isSelected
                      ? Theme.of(
                          context,
                        ).colorScheme.primary.withValues(alpha: 0.15)
                      : Theme.of(context).colorScheme.surface,
                  borderRadius: ext.radiusMedium,
                  border: Border.all(
                    color: isSelected
                        ? Theme.of(context).colorScheme.primary
                        : Theme.of(
                            context,
                          ).colorScheme.outlineVariant.withValues(alpha: 0.5),
                    width: isSelected ? 2 : 1,
                  ),
                ),
                padding: const EdgeInsets.all(8),
                child: Column(
                  mainAxisAlignment: MainAxisAlignment.center,
                  children: [
                    Row(
                      mainAxisAlignment: MainAxisAlignment.center,
                      children: List.generate(columns, (index) {
                        const spacing = 4.0;
                        final totalSpacing = spacing * (columns - 1);
                        final mockCoverWidth = (56.0 - totalSpacing) / columns;
                        final mockCoverHeight =
                            mockCoverWidth / IgdbConstants.coverAspectRatio;

                        return Container(
                          width: mockCoverWidth,
                          height: mockCoverHeight,
                          margin: EdgeInsets.only(
                            right: index < columns - 1 ? spacing : 0,
                          ),
                          decoration: BoxDecoration(
                            color: isSelected
                                ? Theme.of(context).colorScheme.primary
                                : Theme.of(context).colorScheme.onSurface
                                      .withValues(alpha: 0.3),
                            borderRadius: BorderRadius.circular(
                              3,
                            ), // Slight radius
                          ),
                        );
                      }),
                    ),
                    const Spacer(),
                    Text(
                      '$columns',
                      style: TextStyle(
                        fontWeight: isSelected
                            ? FontWeight.bold
                            : FontWeight.normal,
                        color: isSelected
                            ? Theme.of(context).colorScheme.primary
                            : Theme.of(context).colorScheme.onSurface,
                      ),
                    ),
                  ],
                ),
              ),
            );
          }).toList(),
        );
      },
    );
  }

  Widget _buildFloatingNavSelector() {
    final session = SessionScope.of(context);
    return ValueListenableBuilder<bool>(
      valueListenable: session.floatingMobileNav,
      builder: (context, isFloating, child) {
        return SwitchListTile(
          contentPadding: EdgeInsets.zero,
          title: const Text(
            'Menú de navegación flotante',
            style: TextStyle(fontSize: 18, fontWeight: FontWeight.bold),
          ),
          subtitle: Padding(
            padding: const EdgeInsets.only(top: 8.0),
            child: Text(
              'Desactívalo para anclar el menú a la parte inferior de la pantalla.',
              style: TextStyle(
                color: Theme.of(context).colorScheme.onSurfaceVariant,
              ),
            ),
          ),
          value: isFloating,
          onChanged: (value) {
            session.floatingMobileNav.value = value;
            _enqueuePref(
              () => UserSettingsService().setFloatingMobileNav(value),
            );
          },
        );
      },
    );
  }
}
