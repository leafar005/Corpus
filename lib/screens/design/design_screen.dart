import 'package:flutter/material.dart';

import 'package:corpus/globals.dart';
import 'package:corpus/routes/app_navigation_controller.dart';
import 'package:corpus/widgets/corpus_section_title.dart';
import '../../widgets/design/corpus_tabs.dart';
import 'sections/design_buttons_section.dart';
import 'sections/design_feedback_section.dart';
import 'sections/design_foundations_section.dart';
import 'sections/design_inputs_section.dart';
import 'sections/design_navigation_section.dart';
import 'sections/design_selection_section.dart';
import 'sections/design_surfaces_section.dart';

/// Living style guide — components and rules are added here incrementally.
class DesignScreen extends StatefulWidget {
  const DesignScreen({super.key});

  @override
  State<DesignScreen> createState() => _DesignScreenState();
}

class _DesignScreenState extends State<DesignScreen> {
  int _categoryIndex = 0;

  static const _categories = [
    'Fundamentos',
    'Botones',
    'Inputs',
    'Selección',
    'Navegación',
    'Feedback',
    'Superficies',
  ];

  Widget _sectionForIndex(int index) => switch (index) {
    0 => const DesignFoundationsSection(),
    1 => const DesignButtonsSection(),
    2 => const DesignInputsSection(),
    3 => const DesignSelectionSection(),
    4 => const DesignNavigationSection(),
    5 => const DesignFeedbackSection(),
    6 => const DesignSurfacesSection(),
    _ => const SizedBox.shrink(),
  };

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final isDesktop = MediaQuery.sizeOf(context).width >= kDesktopBreakpoint;

    return Scaffold(
      backgroundColor: theme.scaffoldBackgroundColor,
      appBar: AppBar(
        leading: BackButton(
          onPressed: () => AppNavigationController.instance.requestBack(context),
        ),
        title: const CorpusScreenTitle('Sistema de Diseño'),
        backgroundColor: Colors.transparent,
        elevation: 0,
      ),
      body: SafeArea(
        child: Align(
          alignment: Alignment.topCenter,
          child: ConstrainedBox(
            constraints: BoxConstraints(
              maxWidth: isDesktop ? 840 : double.infinity,
            ),
            child: CustomScrollView(
              slivers: [
                SliverToBoxAdapter(
                  child: CorpusTabs(
                    labels: _categories,
                    selectedIndex: _categoryIndex,
                    onChanged: (i) => setState(() => _categoryIndex = i),
                    isScrollable: true,
                    contentPadding: EdgeInsets.all(isDesktop ? 24 : 16),
                    child: _sectionForIndex(_categoryIndex),
                  ),
                ),
                SliverToBoxAdapter(
                  child: SizedBox(height: isDesktop ? 48 : 32),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
