import 'package:flutter_test/flutter_test.dart';
import 'package:corpus/models/models.dart';

void main() {
  group('UserGame model (ARQ-09 / ARQ-10)', () {
    test('fromMap parses nested game, completion_type, partners and rating', () {
      final userGame = UserGame.fromMap(const {
        'user_id': 'u-1',
        'game_id': 420,
        'status': 'completed',
        'rating_gameplay': 9.0,
        'rating_narrative': 8.0,
        'rating_soundtrack': 9.0,
        'rating_visuals': 10.0,
        'comment': 'Obra maestra',
        'completion_type': '100_percent',
        'partner_ids': ['u-2'],
        'partners': [
          {'id': 'u-2', 'username': 'ally', 'display_name': 'Ally'},
        ],
        'play_count': 2,
        'games': {'igdb_id': 420, 'title': 'Hades'},
      });

      expect(userGame.userId, 'u-1');
      expect(userGame.gameId, 420);
      expect(userGame.status, GameStatus.completed);
      expect(userGame.completionType, '100_percent');
      expect(userGame.playCount, 2);
      expect(userGame.game?.title, 'Hades');
      expect(userGame.partners.single.displayName, 'Ally');
      expect(userGame.effectiveRating, 9.0);
      expect(userGame.displayRating, 9.0);
    });

    test('partnerIds and partners lists are unmodifiable', () {
      final userGame = UserGame.fromMap(const {
        'user_id': 'u-1',
        'game_id': 1,
        'status': 'playing',
        'partner_ids': ['p-1'],
        'partners': [
          {'id': 'p-1', 'username': 'mate'},
        ],
      });

      expect(() => userGame.partnerIds.add('p-2'), throwsUnsupportedError);
      expect(
        () => userGame.partners.add(UserProfile(id: 'p-2', username: 'other')),
        throwsUnsupportedError,
      );
    });

    test('copyWith clears nullable fields when passed null explicitly', () {
      final original = UserGame(
        userId: 'u-1',
        gameId: 10,
        status: GameStatus.beaten,
        rating: 8.5,
        comment: 'Nice',
        completionType: 'story',
        game: const Game(igdbId: 10, title: 'Celeste'),
      );

      final cleared = original.copyWith(
        rating: null,
        comment: null,
        completionType: null,
        game: null,
      );

      expect(cleared.rating, isNull);
      expect(cleared.comment, isNull);
      expect(cleared.completionType, isNull);
      expect(cleared.game, isNull);
      expect(cleared.status, GameStatus.beaten);
    });

    test('value equality and hashCode compare all fields', () {
      final a = UserGame(
        userId: 'u-1',
        gameId: 10,
        status: GameStatus.playing,
        rating: 8.0,
        partnerIds: const ['p-1'],
      );
      final b = UserGame(
        userId: 'u-1',
        gameId: 10,
        status: GameStatus.playing,
        rating: 8.0,
        partnerIds: const ['p-1'],
      );
      final c = b.copyWith(status: GameStatus.completed);

      expect(a, equals(b));
      expect(a.hashCode, equals(b.hashCode));
      expect(a, isNot(equals(c)));
    });
  });
}
