import 'package:flutter/material.dart';
import '../../../repositories/achievements_repository.dart';
import '../../../utils/achievement_utils.dart';
import '../../../utils/safe_change_notifier.dart';

/// Controller para [AchievementsScreen].
///
/// Encapsula todas las queries (delegadas a [AchievementsRepository] con
/// [Future.wait] paralelo) y delega el cálculo y agrupación de sagas en
/// [AchievementUtils] como fuente única de verdad.
class AchievementsController extends SafeChangeNotifier {
  AchievementsController({
    required this.userId,
    required this.initialXp,
    AchievementsRepository? repo,
  }) : _repo = repo ?? AchievementsRepository();

  final String userId;
  int initialXp;

  final AchievementsRepository _repo;

  // ── Estado público ─────────────────────────────────────────────────────────

  bool isLoading = true;
  int currentXp = 0;
  int _loadEpoch = 0;
  List<Map<String, dynamic>> allAchievements = [];
  Map<String, DateTime> unlockedAchievements = {};
  Map<String, int> sagaProgress = {};
  Map<String, List<Map<String, dynamic>>> sagaMilestones = {};

  // ── Carga de datos ─────────────────────────────────────────────────────────

  /// Carga en paralelo todas las queries y procesa los resultados.
  Future<void> load() async {
    final epoch = ++_loadEpoch;
    isLoading = true;
    currentXp = currentXp > 0 ? currentXp : initialXp;
    notify();

    try {
      final data = await _repo.fetchAll(userId);
      if (epoch != _loadEpoch || isDisposed) return;

      initialXp = data.xp;
      currentXp = data.xp;

      final beatenList = AchievementUtils.deduplicateLibraryItems(
        data.reviews,
        data.userGames,
        completedOnly: true,
      );

      final catalog = AchievementUtils.groupAchievementsCatalog(
        data.achievements,
      );
      final grouped = catalog.grouped;
      final milestones = catalog.milestones;

      // ── Calcular progreso de cada saga ────────────────────────────────────
      final progress = calculateSagaProgress(
        beatenList,
        grouped.values.toList(),
      );

      // ── Ordenar: en progreso → completados → sin empezar; luego por XP ────
      final sorted = grouped.values.toList();
      sorted.sort((a, b) {
        final String gIdA = AchievementUtils.extractSagaGroupId(
          a['id']?.toString() ?? '',
        );
        final String gIdB = AchievementUtils.extractSagaGroupId(
          b['id']?.toString() ?? '',
        );
        final int progA = progress[gIdA] ?? 0;
        final int progB = progress[gIdB] ?? 0;

        final List<Map<String, dynamic>> msA =
            milestones[gIdA] ??
            [
              {'target': 1},
            ];
        final List<Map<String, dynamic>> msB =
            milestones[gIdB] ??
            [
              {'target': 1},
            ];
        final int maxA = msA.isNotEmpty
            ? ((msA.last['target'] as num?)?.toInt() ?? 1)
            : 1;
        final int maxB = msB.isNotEmpty
            ? ((msB.last['target'] as num?)?.toInt() ?? 1)
            : 1;

        final bool unlockedA =
            data.unlocked.containsKey(a['id']?.toString() ?? '') ||
            data.unlocked.keys.any(
              (k) => k == gIdA || k.startsWith('${gIdA}_'),
            ) ||
            progA >= maxA;
        final bool unlockedB =
            data.unlocked.containsKey(b['id']?.toString() ?? '') ||
            data.unlocked.keys.any(
              (k) => k == gIdB || k.startsWith('${gIdB}_'),
            ) ||
            progB >= maxB;

        int cat(int prog, int maxT, bool unlocked) {
          if (prog >= maxT || (unlocked && maxT <= 1)) {
            return 1; // completo → abajo
          }
          if (prog > 0) return 0; // en progreso → arriba
          return 2; // sin empezar → al final
        }

        final int catA = cat(progA, maxA, unlockedA);
        final int catB = cat(progB, maxB, unlockedB);
        if (catA != catB) return catA.compareTo(catB);

        final int xpA = (a['xp_reward'] as num?)?.toInt() ?? 0;
        final int xpB = (b['xp_reward'] as num?)?.toInt() ?? 0;
        if (xpA != xpB) return xpB.compareTo(xpA);

        return (a['name'] ?? '').toString().compareTo(
          (b['name'] ?? '').toString(),
        );
      });

      allAchievements = sorted;
      unlockedAchievements = data.unlocked;
      sagaProgress = progress;
      sagaMilestones = milestones;
      isLoading = false;
    } catch (e) {
      debugPrint('[AchievementsController] Error: $e');
      if (epoch == _loadEpoch && !isDisposed) {
        isLoading = false;
      }
    }

    if (epoch == _loadEpoch && !isDisposed) {
      notify();
    }
  }

  /// Delegación a [AchievementUtils.calculateSagaProgress] mantenida por
  /// compatibilidad con tests existentes.
  static Map<String, int> calculateSagaProgress(
    List<dynamic> beatenList,
    List<Map<String, dynamic>> achievementsList,
  ) => AchievementUtils.calculateSagaProgress(beatenList, achievementsList);
}
