import 'package:flutter_test/flutter_test.dart';
import 'package:corpus/utils/achievement_utils.dart';

void main() {
  group('AchievementUtils parity across screens (BUG-11 / ARQ-18)', () {
    final mixedReviews = <Map<String, dynamic>>[
      {
        'status': 'beaten',
        'games': {
          'igdb_id': 101,
          'title': 'The Last of Us Part II',
          'developer': 'Naughty Dog',
          'publisher': 'Sony Interactive Entertainment',
          'category': 0,
        },
      },
      {
        'status': 'completed',
        'games': {
          'igdb_id': 102,
          'title': 'The Witcher 3: Wild Hunt',
          'developer': 'CD Projekt Red',
          'publisher': 'CD Projekt',
          'category': 0,
        },
      },
      {
        'status': 'terminado',
        'games': {
          'igdb_id': 103,
          'title': 'Alan Wake 2',
          'developer': 'Remedy Entertainment',
          'publisher': 'Epic Games Publishing',
          'category': 0,
        },
      },
      // Should be excluded because status is not finished
      {
        'status': 'playing',
        'games': {
          'igdb_id': 104,
          'title': 'Dark Souls III',
          'developer': 'FromSoftware',
          'publisher': 'Bandai Namco',
          'category': 0,
        },
      },
      // DLC (category 1) must be excluded even when completed
      {
        'status': 'completed',
        'games': {
          'igdb_id': 105,
          'title': 'DOOM Eternal: The Ancient Gods',
          'developer': 'id Software',
          'publisher': 'Bethesda Softworks',
          'category': 1,
        },
      },
      // Word-boundary traps: must NOT match square_enix, halo, or doom
      {
        'status': 'beaten',
        'games': {
          'igdb_id': 106,
          'title': 'Dauntless',
          'developer': 'Phoenix Labs',
          'publisher': 'Phoenix Labs',
          'category': 0,
        },
      },
      {
        'status': 'completed',
        'games': {
          'igdb_id': 107,
          'title': 'The Thalos Principle',
          'developer': 'Croteam',
          'publisher': 'Devolver Digital',
          'category': 0,
        },
      },
      {
        'status': 'beaten',
        'games': {
          'igdb_id': 108,
          'title': 'Doomsday Hunters',
          'developer': 'Moregames',
          'publisher': 'Indie',
          'category': 0,
        },
      },
    ];

    final mixedUserGames = <Map<String, dynamic>>[
      // Duplicate igdb_id=101 across reviews & user_games: must count once
      {
        'status': 'completed',
        'games': {
          'igdb_id': 101,
          'title': 'The Last of Us Part II',
          'developer': 'Naughty Dog',
          'publisher': 'Sony Interactive Entertainment',
          'category': 0,
        },
      },
      {
        'status': 'completed',
        'games': {
          'igdb_id': 201,
          'title': 'DOOM (2016)',
          'developer': 'id Software',
          'publisher': 'Bethesda Softworks',
          'category': 0,
        },
      },
      {
        'status': 'beaten',
        'games': {
          'igdb_id': 202,
          'title': 'Dark Souls II',
          'developer': 'FromSoftware',
          'publisher': 'Bandai Namco',
          'category': 0,
        },
      },
      {
        'status': 'completed',
        'games': {
          'igdb_id': 203,
          'title': 'Assassin\'s Creed II',
          'developer': 'Ubisoft Montreal',
          'publisher': 'Ubisoft',
          'category': 0,
        },
      },
      {
        'status': 'terminado',
        'games': {
          'igdb_id': 204,
          'title': 'Persona 5 Royal',
          'developer': 'Atlus',
          'publisher': 'Atlus',
          'category': 0,
        },
      },
      {
        'status': 'completed',
        'games': {
          'igdb_id': 205,
          'title': 'Grand Theft Auto V',
          'developer': 'Rockstar North',
          'publisher': 'Rockstar Games',
          'category': 0,
        },
      },
      // Future release must be excluded
      {
        'status': 'beaten',
        'games': {
          'igdb_id': 206,
          'title': 'The Witcher IV',
          'developer': 'CD Projekt Red',
          'publisher': 'CD Projekt',
          'release_date': DateTime.now()
              .add(const Duration(days: 365))
              .toIso8601String(),
          'category': 0,
        },
      },
    ];

    test('deduplicateLibraryItems includes beaten/completed/terminado without duplicates', () {
      final deduped = AchievementUtils.deduplicateLibraryItems(
        mixedReviews,
        mixedUserGames,
        completedOnly: true,
      );

      final ids = deduped
          .map((e) => (e['games'] as Map)['igdb_id'] as int)
          .toSet();
      expect(ids, containsAll([101, 102, 103, 201, 202, 203, 204, 205]));
      expect(ids, isNot(contains(104))); // playing excluded
      expect(deduped.where((e) => (e['games'] as Map)['igdb_id'] == 101), hasLength(1));
    });

    test(
      'calculateSagaProgress, countCompletedForGroup, and matchingCompletedGamesForGroup return identical counts',
      () {
        final deduped = AchievementUtils.deduplicateLibraryItems(
          mixedReviews,
          mixedUserGames,
          completedOnly: true,
        );
        final sagaCounts = AchievementUtils.calculateSagaProgress(deduped);

        const testedGroups = <String, int>{
          'naughty_dog': 1,
          'cd_projekt': 1,
          'remedy': 1,
          'dark_souls': 1,
          'doom': 1,
          'ubisoft': 1,
          'atlus': 1,
          'gta': 1,
          'witcher': 1,
          'square_enix': 0,
          'halo': 0,
        };

        for (final entry in testedGroups.entries) {
          final groupId = entry.key;
          final expectedCount = entry.value;

          final controllerCount = sagaCounts[groupId] ?? 0;
          final helperCount = AchievementUtils.countCompletedForGroup(
            groupId,
            deduped,
          );
          final screenGamesCount =
              AchievementUtils.matchingCompletedGamesForGroup(
                groupId,
                deduped,
              ).length;

          expect(
            controllerCount,
            expectedCount,
            reason: 'calculateSagaProgress mismatch for $groupId',
          );
          expect(
            helperCount,
            controllerCount,
            reason: 'countCompletedForGroup mismatch for $groupId',
          );
          expect(
            screenGamesCount,
            controllerCount,
            reason: 'matchingCompletedGamesForGroup mismatch for $groupId',
          );
        }
      },
    );

    test('computeMilestonePercentage produces identical percentages across tiers', () {
      const milestones = [
        {'id': 'witcher_1', 'target': 1},
        {'id': 'witcher_3', 'target': 3},
        {'id': 'witcher_all', 'target': 4},
      ];

      expect(AchievementUtils.computeMilestonePercentage(0, milestones), 0.0);
      expect(AchievementUtils.computeMilestonePercentage(1, milestones), closeTo(1 / 3, 1e-6));
      expect(AchievementUtils.computeMilestonePercentage(3, milestones), closeTo(3 / 4, 1e-6));
      expect(AchievementUtils.computeMilestonePercentage(5, milestones), 1.0);
    });
  });
}
