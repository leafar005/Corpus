import 'package:flutter/material.dart';
import 'package:corpus/globals.dart';
import 'package:corpus/widgets/corpus_tabler_icon.dart';
import 'package:corpus/widgets/corpus_icon_kind.dart';
import 'package:corpus/routes/corpus_router.dart';
import '../../repositories/achievements_repository.dart';
import '../../theme/corpus_theme_extension.dart';
import '../../utils/achievement_ui_utils.dart';
import '../../utils/achievement_utils.dart';

class ProfileAchievementsTab extends StatefulWidget {
  final String userId;
  final bool isOwnProfile;

  const ProfileAchievementsTab({
    super.key,
    required this.userId,
    required this.isOwnProfile,
  });

  @override
  State<ProfileAchievementsTab> createState() => _ProfileAchievementsTabState();
}

class _ProfileAchievementsTabState extends State<ProfileAchievementsTab> {
  bool _isLoading = true;
  int _loadEpoch = 0;
  List<Map<String, dynamic>> _achievedList = [];
  Map<String, List<Map<String, dynamic>>> _sagaMilestones = {};

  @override
  void initState() {
    super.initState();
    _fetchAchievements();
  }

  @override
  void didUpdateWidget(covariant ProfileAchievementsTab oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.userId != widget.userId ||
        oldWidget.isOwnProfile != widget.isOwnProfile) {
      if (oldWidget.userId != widget.userId) {
        _isLoading = true;
      }
      _fetchAchievements();
    }
  }

  Future<void> _fetchAchievements() async {
    final epoch = ++_loadEpoch;
    try {
      final data = await AchievementsRepository().fetchAll(widget.userId);
      if (!mounted || epoch != _loadEpoch) return;
      final unlockedMap = data.unlocked;
      final latestByGroup = AchievementUtils.latestUnlockedByGroup(unlockedMap);

      final combinedBeatenList = AchievementUtils.deduplicateLibraryItems(
        data.reviews,
        data.userGames,
        completedOnly: true,
      );

      final catalog = AchievementUtils.groupAchievementsCatalog(
        data.achievements,
      );
      final grouped = catalog.grouped;
      final sagaMilestones = catalog.milestones;

      final Map<String, int> sagaProgress =
          AchievementUtils.calculateSagaProgress(
            combinedBeatenList,
            grouped.values.toList(),
          );

      final List<Map<String, dynamic>> candidateList = grouped.values.toList();
      final List<Map<String, dynamic>> filteredAchieved = [];

      for (final ach in candidateList) {
        final String aId = ach['id']?.toString() ?? '';
        final String groupId = AchievementUtils.extractSagaGroupId(aId);
        final milestonesData =
            sagaMilestones[groupId] ??
            <Map<String, dynamic>>[
              {'target': 1},
            ];
        final milestones = milestonesData
            .map((e) => (e['target'] as num?)?.toInt() ?? 1)
            .toList();
        final currentProgress = sagaProgress[groupId] ?? 0;

        final unlockedDate = latestByGroup[groupId] ?? unlockedMap[aId];
        final isUnlocked =
            unlockedDate != null ||
            (milestones.isNotEmpty && currentProgress >= milestones.first);

        final sortRank = _getAchievementSortRank(
          currentProgress,
          milestones,
          isUnlocked,
        );
        if (sortRank > 0) {
          ach['_sortRank'] = sortRank;
          ach['_groupId'] = groupId;
          ach['_currentProgress'] = currentProgress;
          ach['_milestones'] = milestones;
          ach['_isUnlocked'] = isUnlocked;
          ach['_unlockedDate'] = unlockedDate;
          ach['_displayDescription'] = _getCurrentMilestoneDescription(
            groupId,
            currentProgress,
            ach['description']?.toString() ?? '',
            sagaMilestones,
          );
          ach['xp_reward'] = _getAchievedMilestoneXp(
            groupId,
            currentProgress,
            (ach['xp_reward'] as num?)?.toInt() ?? 0,
            sagaMilestones,
          );
          filteredAchieved.add(ach);
        }
      }

      // Ordenar de más a menos experiencia conseguida en el logro (XP) -> Nombre
      filteredAchieved.sort((a, b) {
        final int xpA = (a['xp_reward'] as num?)?.toInt() ?? 0;
        final int xpB = (b['xp_reward'] as num?)?.toInt() ?? 0;
        if (xpA != xpB) {
          return xpB.compareTo(xpA);
        }
        return (a['name'] ?? '').toString().compareTo(
          (b['name'] ?? '').toString(),
        );
      });

      if (mounted && epoch == _loadEpoch) {
        setState(() {
          _achievedList = filteredAchieved;
          _sagaMilestones = sagaMilestones;
          _isLoading = false;
        });
      }
    } catch (e) {
      debugPrint('[ProfileAchievementsTab] Error fetching achievements: $e');
      if (mounted && epoch == _loadEpoch) {
        setState(() => _isLoading = false);
      }
    }
  }

  /// Rango de ordenación de hitos (4=Oro, 3=Un solo hito, 2=Plata, 1=Bronce, 0=Ninguno)
  int _getAchievementSortRank(
    int currentProgress,
    List<int> milestones,
    bool isUnlocked,
  ) {
    final int totalStages = milestones.length;
    if (totalStages <= 1) {
      return isUnlocked ? 3 : 0;
    }
    int stageIdx = 0;
    for (int i = 0; i < totalStages; i++) {
      if (currentProgress >= milestones[i]) {
        stageIdx = i + 1;
      }
    }
    if (totalStages == 2 && stageIdx == 2) {
      stageIdx = 3; // Mapear hito 2 de 2 a Oro
    }
    if (stageIdx >= 3) return 4; // Oro (3 o más hitos alcanzados)
    if (stageIdx == 2) return 2; // Plata
    if (stageIdx == 1) return 1; // Bronce
    return 0; // Bloqueado (0 hitos alcanzados)
  }

  String _getCurrentMilestoneDescription(
    String groupId,
    int currentProgress,
    String fallback, [
    Map<String, List<Map<String, dynamic>>>? milestonesMap,
  ]) {
    final milestonesData = (milestonesMap ?? _sagaMilestones)[groupId];
    if (milestonesData == null || milestonesData.isEmpty) return fallback;
    for (int i = milestonesData.length - 1; i >= 0; i--) {
      final target = (milestonesData[i]['target'] as num?)?.toInt() ?? 1;
      if (currentProgress >= target) {
        return milestonesData[i]['description']?.toString() ?? fallback;
      }
    }
    return milestonesData.first['description']?.toString() ?? fallback;
  }

  int _getAchievedMilestoneXp(
    String groupId,
    int currentProgress,
    int fallback, [
    Map<String, List<Map<String, dynamic>>>? milestonesMap,
  ]) {
    final milestonesData = (milestonesMap ?? _sagaMilestones)[groupId];
    if (milestonesData == null || milestonesData.isEmpty) return fallback;
    int achievedXp = fallback;
    for (final m in milestonesData) {
      final target = (m['target'] as num?)?.toInt() ?? 1;
      if (currentProgress >= target) {
        achievedXp = (m['xp'] as num?)?.toInt() ?? fallback;
      } else {
        break;
      }
    }
    return achievedXp;
  }

  void _onAchievementTap(Map<String, dynamic> achievement) {
    if (!widget.isOwnProfile) {
      return; // Inhabilitado si estás viendo un perfil ajeno
    }

    final String groupId = achievement['_groupId']?.toString() ?? '';
    final igdbIds = AchievementUtils.resolveIgdbIdsForGroup(groupId);
    if (igdbIds == null) return;

    final int? companyId = igdbIds['companyId'];
    final int? collectionId = igdbIds['collectionId'];
    final int? franchiseId = igdbIds['franchiseId'];
    final int? collectionId2 = igdbIds['collectionId2'];
    final int? franchiseId2 = igdbIds['franchiseId2'];

    if (companyId != null || collectionId != null || franchiseId != null) {
      final milestones =
          (achievement['_milestones'] as List<int>?) ?? const <int>[1];
      final badgeStyle = AchievementUiUtils.resolveBadgeStyle(
        achievement: achievement,
        currentProgress: (achievement['_currentProgress'] as int?) ?? 0,
        milestones: milestones,
        isUnlocked: achievement['_isUnlocked'] == true,
      );

      context
          .pushAchievementGames(
            AchievementGamesArgs(
              userId: widget.userId,
              achievementId: groupId,
              achievementName: achievement['name']?.toString() ?? '',
              companyId: companyId,
              collectionId: collectionId,
              franchiseId: franchiseId,
              collectionId2: collectionId2,
              franchiseId2: franchiseId2,
              milestones:
                  _sagaMilestones[groupId] ??
                  <Map<String, dynamic>>[
                    {'target': 1, 'xp': 10},
                  ],
              achievementIcon: badgeStyle.icon,
              achievementColor: badgeStyle.color,
            ),
          )
          .then((_) {
            if (mounted) _fetchAchievements();
          });
    }
  }

  @override
  Widget build(BuildContext context) {
    if (_isLoading) {
      return const SliverToBoxAdapter(
        child: Padding(
          padding: EdgeInsets.symmetric(vertical: 48),
          child: Center(child: CircularProgressIndicator()),
        ),
      );
    }

    if (_achievedList.isEmpty) {
      return SliverToBoxAdapter(
        child: Padding(
          padding: const EdgeInsets.symmetric(vertical: 48),
          child: Center(
            child: Column(
              mainAxisAlignment: MainAxisAlignment.center,
              children: [
                CorpusTablerIcon(
                  CorpusIconKind.emojiEventsOutlined,
                  size: 48,
                  color: Theme.of(
                    context,
                  ).colorScheme.onSurfaceVariant.withValues(alpha: 0.5),
                ),
                const SizedBox(height: 16),
                Text(
                  'Aún no hay logros conseguidos en este perfil',
                  style: TextStyle(
                    fontSize: 16,
                    color: Theme.of(context).colorScheme.onSurfaceVariant,
                  ),
                ),
              ],
            ),
          ),
        ),
      );
    }

    return SliverMainAxisGroup(
      slivers: [
        SliverToBoxAdapter(
          child: Padding(
            padding: const EdgeInsets.only(bottom: 16),
            child: Text(
              'Logros e Hitos Conseguidos (${_achievedList.length})',
              style: const TextStyle(fontSize: 20, fontWeight: FontWeight.bold),
            ),
          ),
        ),
        SliverGrid(
          gridDelegate: const SliverGridDelegateWithMaxCrossAxisExtent(
            maxCrossAxisExtent: 180,
            mainAxisSpacing: 12,
            crossAxisSpacing: 12,
            mainAxisExtent: 235,
          ),
          delegate: SliverChildBuilderDelegate((context, index) {
            final achievement = _achievedList[index];
            final milestones =
                (achievement['_milestones'] as List<int>?) ?? const <int>[1];
            final currentProgress =
                (achievement['_currentProgress'] as int?) ?? 0;
            final isUnlocked = achievement['_isUnlocked'] == true;
            final unlockedDate = achievement['_unlockedDate'] as DateTime?;

            final badgeStyle = AchievementUiUtils.resolveBadgeStyle(
              achievement: achievement,
              currentProgress: currentProgress,
              milestones: milestones,
              isUnlocked: isUnlocked,
            );
            final Color badgeColor = badgeStyle.color;
            final Color borderColor = badgeStyle.borderColor;
            final CorpusIconKind badgeIcon = badgeStyle.icon;

            return Card(
              margin: EdgeInsets.zero,
              elevation: 2,
              color: Theme.of(context).colorScheme.surface,
              shape: RoundedRectangleBorder(
                borderRadius: CorpusThemeExtension.of(context).radiusLarge,
                side: BorderSide(color: borderColor, width: 1.5),
              ),
              child: InkWell(
                borderRadius: CorpusThemeExtension.of(context).radiusLarge,
                onTap: widget.isOwnProfile
                    ? () => _onAchievementTap(achievement)
                    : null,
                child: Padding(
                  padding: const EdgeInsets.all(12),
                  child: Column(
                    mainAxisAlignment: MainAxisAlignment.center,
                    children: [
                      Container(
                        padding: const EdgeInsets.all(10),
                        decoration: BoxDecoration(
                          color: badgeColor.withValues(alpha: 0.15),
                          shape: BoxShape.circle,
                        ),
                        child: CorpusTablerIcon(
                          badgeIcon,
                          size: 32,
                          color: badgeColor,
                        ),
                      ),
                      const SizedBox(height: 8),
                      Text(
                        achievement['name']?.toString() ?? '',
                        textAlign: TextAlign.center,
                        maxLines: 2,
                        overflow: TextOverflow.ellipsis,
                        style: const TextStyle(
                          fontWeight: FontWeight.bold,
                          fontSize: 15,
                        ),
                      ),
                      const SizedBox(height: 2),
                      Text(
                        badgeStyle.label,
                        textAlign: TextAlign.center,
                        style: TextStyle(
                          color: badgeColor,
                          fontWeight: FontWeight.w700,
                          fontSize: 12,
                        ),
                      ),
                      const SizedBox(height: 6),
                      Text(
                        (achievement['_displayDescription'] ??
                                achievement['description'] ??
                                '')
                            .toString(),
                        textAlign: TextAlign.center,
                        maxLines: 2,
                        overflow: TextOverflow.ellipsis,
                        style: TextStyle(
                          color: Theme.of(context).colorScheme.onSurfaceVariant,
                          fontSize: 11,
                        ),
                      ),
                      const Spacer(),
                      Text(
                        unlockedDate != null
                            ? '${unlockedDate.day.toString().padLeft(2, '0')}/${unlockedDate.month.toString().padLeft(2, '0')}/${unlockedDate.year}'
                            : 'Desbloqueado',
                        style: TextStyle(
                          color: badgeColor,
                          fontWeight: FontWeight.bold,
                          fontSize: 11,
                        ),
                      ),
                    ],
                  ),
                ),
              ),
            );
          }, childCount: _achievedList.length),
        ),
        SliverToBoxAdapter(
          child: SizedBox(height: getBottomSpacer(context)),
        ),
      ],
    );
  }
}
