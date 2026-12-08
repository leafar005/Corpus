// lib/utils/achievement_utils.dart

/// Utilidades canónicas de dominio y emparejamiento de logros / sagas.
///
/// Fuente única de verdad compartida entre `ProfileAchievementsTab`,
/// `AchievementsController` y `AchievementGamesScreen`.
class AchievementUtils {
  static final RegExp _tierSuffixRegex = RegExp(r'_(\d+|all)$');
  static final RegExp _numericSuffixRegex = RegExp(r'_(\d+)$');
  static final RegExp _parenSuffixRegex = RegExp(r'\s*\(.*\)');
  static final RegExp _trailingNumberRegex = RegExp(r'\s+\d+$');

  static final RegExp _enixRegex = RegExp(r'\benix\b', caseSensitive: false);
  static final RegExp _haloRegex = RegExp(r'\bhalo\b', caseSensitive: false);
  static final RegExp _doomRegex = RegExp(r'\bdoom\b', caseSensitive: false);
  static final RegExp _marioRegex = RegExp(r'\bmario\b', caseSensitive: false);
  static final RegExp _controlRegex = RegExp(
    r'\bcontrol\b',
    caseSensitive: false,
  );
  static final RegExp _eaRegex = RegExp(r'\bea\b', caseSensitive: false);
  static final RegExp _gtaRegex = RegExp(r'\bgta\b', caseSensitive: false);
  static final RegExp _metroRegex = RegExp(r'\bmetro\b', caseSensitive: false);
  static final RegExp _preyRegex = RegExp(r'\bprey\b', caseSensitive: false);
  static final RegExp _bullyRegex = RegExp(r'\bbully\b', caseSensitive: false);
  static final RegExp _nierRegex = RegExp(r'\bnier\b', caseSensitive: false);
  static final RegExp _manaRegex = RegExp(r'\bmana\b', caseSensitive: false);

  /// Extrae el identificador de grupo/saga eliminando sufijos `_1`, `_3`, `_all`.
  static String extractSagaGroupId(String achievementId) {
    final trimmed = achievementId.trim();
    final match = _tierSuffixRegex.firstMatch(trimmed);
    if (match != null) {
      return trimmed.substring(0, trimmed.length - match.group(0)!.length);
    }
    return trimmed;
  }

  /// Calcula en `O(M)` la fecha más reciente de desbloqueo por grupo/saga.
  static Map<String, DateTime> latestUnlockedByGroup(
    Map<String, DateTime> unlocked,
  ) {
    final byGroup = <String, DateTime>{};
    for (final entry in unlocked.entries) {
      final groupId = extractSagaGroupId(entry.key);
      final existing = byGroup[groupId];
      if (existing == null || entry.value.isAfter(existing)) {
        byGroup[groupId] = entry.value;
      }
    }
    return byGroup;
  }

  /// Limpia sufijos entre paréntesis o niveles numéricos finales del nombre de saga.
  static String cleanSagaBaseName(String rawName) {
    return rawName
        .replaceAll(_parenSuffixRegex, '')
        .replaceAll(_trailingNumberRegex, '')
        .trim();
  }

  /// Indica si un estado de juego en biblioteca o reseña cuenta como completado
  /// para el progreso de logros/sagas (`beaten`, `completed`, `terminado`).
  static bool isCompletedStatus(Object? rawStatus) {
    final st = rawStatus?.toString().toLowerCase().trim() ?? '';
    return st == 'beaten' || st == 'completed' || st == 'terminado';
  }

  /// Extrae el `igdb_id` entero de un mapa de juego o ítem con `games`.
  static int? _extractGameId(dynamic item) {
    if (item is! Map) return null;
    final nested = item['games'];
    final Map<dynamic, dynamic> game = nested is Map ? nested : item;
    final raw = game['igdb_id'] ?? game['id'];
    if (raw is int) return raw;
    if (raw is num) return raw.toInt();
    return int.tryParse(raw?.toString() ?? '');
  }

  /// Combina filas de `reviews` y `user_games` deduplicando por `igdb_id`.
  /// Si existe una entrada finalizada (`beaten` / `completed` / `terminado`)
  /// en cualquiera de las dos fuentes, prevalece sobre entradas no finalizadas.
  static List<Map<String, dynamic>> deduplicateLibraryItems(
    Iterable<dynamic> reviews,
    Iterable<dynamic> userGames, {
    bool completedOnly = false,
  }) {
    final unique = <int, Map<String, dynamic>>{};
    for (final raw in [...reviews, ...userGames]) {
      if (raw is! Map) continue;
      final item = Map<String, dynamic>.from(raw);
      final isDone = isCompletedStatus(item['status']);
      if (completedOnly && !isDone) continue;
      final game = item['games'];
      if (game is! Map) continue;
      final gameId = _extractGameId(item);
      if (gameId == null) continue;

      final existing = unique[gameId];
      if (existing == null) {
        unique[gameId] = item;
      } else {
        final existingDone = isCompletedStatus(existing['status']);
        if (!existingDone || isDone) {
          unique[gameId] = item;
        }
      }
    }
    return unique.values.toList(growable: false);
  }

  /// Comprueba si el juego es elegible para logros (excluye DLCs y lanzamientos futuros).
  static bool isEligibleGameForAchievements(Map<String, dynamic> game) {
    final rawCategory = game['category'] ?? game['game_type'];
    final category = rawCategory is num
        ? rawCategory.toInt()
        : int.tryParse(rawCategory?.toString() ?? '');
    if (category == 1) return false;

    final rawReleaseDate = game['release_date'];
    if (rawReleaseDate != null) {
      final releaseDate = rawReleaseDate is DateTime
          ? rawReleaseDate
          : DateTime.tryParse(rawReleaseDate.toString());
      if (releaseDate != null && releaseDate.isAfter(DateTime.now())) {
        return false;
      }
    }
    return true;
  }

  /// Detecta crossovers/colaboraciones excluidos de franquicias individuales.
  static bool isCrossoverTitle(String lowerTitle) {
    return lowerTitle.contains('smash bros') ||
        lowerTitle.contains('project x zone') ||
        lowerTitle.contains('vs. capcom') ||
        lowerTitle.contains('vs capcom') ||
        lowerTitle.contains('all-stars') ||
        lowerTitle.contains('fortnite') ||
        lowerTitle.contains('dead by daylight') ||
        lowerTitle.contains('teppen') ||
        lowerTitle.contains('poker night') ||
        lowerTitle.contains('nintendo land') ||
        lowerTitle.contains('cross tag');
  }

  /// Resuelve el `target` de un hito leyendo `saga_target` con fallback al sufijo del ID.
  static int resolveMilestoneTarget(Map<String, dynamic> row) {
    final rawSagaTarget = row['saga_target'];
    final explicit = rawSagaTarget is num
        ? rawSagaTarget.toInt()
        : int.tryParse(rawSagaTarget?.toString() ?? '');
    if (explicit != null && explicit > 1) {
      return explicit;
    }

    final aId = row['id']?.toString() ?? '';
    if (aId == 'lone_wolf') return 50;

    final matchSuffix = _numericSuffixRegex.firstMatch(aId);
    if (matchSuffix != null) {
      return int.tryParse(matchSuffix.group(1) ?? '') ?? 1;
    }
    if (aId.endsWith('_all')) {
      if (aId.startsWith('fromsoftware') || aId.startsWith('zelda')) {
        return 7;
      }
      if (aId.startsWith('mario')) {
        return 15;
      }
      if (aId.startsWith('dark_souls')) {
        return 3;
      }
    }
    if (explicit != null && explicit > 0) {
      return explicit;
    }
    return 1;
  }

  /// Agrupa filas de la tabla `achievements` en sagas/grupos con sus hitos ordenados.
  static ({
    Map<String, Map<String, dynamic>> grouped,
    Map<String, List<Map<String, dynamic>>> milestones,
  })
  groupAchievementsCatalog(List<Map<String, dynamic>> rawAchievements) {
    final Map<String, Map<String, dynamic>> grouped = {};
    final Map<String, List<Map<String, dynamic>>> milestones = {};

    for (final ach in rawAchievements) {
      final String name = (ach['name'] ?? '').toString();
      final String baseName = cleanSagaBaseName(name);
      final String aId = (ach['id'] ?? '').toString();
      final String groupId = extractSagaGroupId(aId);
      final int target = resolveMilestoneTarget(ach);
      final int xpReward = (ach['xp_reward'] as num?)?.toInt() ?? 0;

      if (!grouped.containsKey(groupId)) {
        grouped[groupId] = Map<String, dynamic>.from(ach)
          ..['name'] = baseName
          ..['original_name'] = name;
        milestones[groupId] = [
          {
            'target': target,
            'xp': xpReward,
            'description': ach['description'],
          },
        ];
      } else {
        milestones[groupId]!.add({
          'target': target,
          'xp': xpReward,
          'description': ach['description'],
        });
        final int currentXpReward =
            (grouped[groupId]!['xp_reward'] as num?)?.toInt() ?? 0;
        if (xpReward > currentXpReward) {
          grouped[groupId]!
            ..['id'] = aId
            ..['name'] = baseName
            ..['description'] = ach['description']
            ..['xp_reward'] = ach['xp_reward']
            ..['rarity'] = ach['rarity']
            ..['original_name'] = name;
        }
      }
    }

    for (final list in milestones.values) {
      list.sort((a, b) => (a['target'] as int).compareTo(b['target'] as int));
    }

    return (grouped: grouped, milestones: milestones);
  }

  static _NormalizedGameFields _normalizeGame(Map<String, dynamic> game) {
    final title = (game['title'] ?? game['name'] ?? '').toString().toLowerCase();
    final dev = (game['developer'] ?? '').toString().toLowerCase();
    final colJson = game['collection'];
    String col = '';
    if (colJson is String) {
      col = colJson.toLowerCase();
    } else if (colJson is Map && colJson['name'] != null) {
      col = colJson['name'].toString().toLowerCase();
    }
    final rawFranchises = game['franchises'];
    final fra = rawFranchises is List
        ? rawFranchises
              .map((e) => e is Map ? (e['name'] ?? '') : e)
              .join(' ')
              .toLowerCase()
        : '';
    final saga = '$col $fra'.trim();
    final rawModes = game['game_modes'];
    final isSinglePlayer =
        rawModes is List &&
        rawModes.any(
          (m) => m.toString().toLowerCase().contains('single player'),
        );
    return _NormalizedGameFields(
      title: title,
      dev: dev,
      saga: saga,
      isCrossover: isCrossoverTitle(title),
      isSinglePlayer: isSinglePlayer,
    );
  }

  static bool _matchesNormalized(String groupId, _NormalizedGameFields f) {
    final title = f.title;
    final dev = f.dev;
    final saga = f.saga;
    final notCrossover = !f.isCrossover;

    switch (groupId) {
      // Estudios principales
      case 'kojima':
        return dev.contains('kojima') ||
            saga.contains('metal gear') ||
            title.contains('metal gear') ||
            saga.contains('zone of the enders') ||
            title.contains('zone of the enders') ||
            title.contains('death stranding') ||
            title.contains('snatcher') ||
            title.contains('policenauts') ||
            saga.contains('boktai');
      case 'fromsoftware':
        return dev.contains('fromsoftware') ||
            saga.contains("demon's souls") ||
            title.contains("demon's souls") ||
            title.contains('demon souls') ||
            saga.contains('dark souls') ||
            title.contains('dark souls') ||
            saga.contains('elden ring') ||
            title.contains('elden ring') ||
            saga.contains('bloodborne') ||
            title.contains('bloodborne') ||
            saga.contains('sekiro') ||
            title.contains('sekiro') ||
            saga.contains('armored core') ||
            title.contains('armored core');
      case 'nintendo':
        return dev.contains('nintendo') ||
            dev.contains('hal laboratory') ||
            dev.contains('intelligent systems') ||
            dev.contains('game freak') ||
            dev.contains('monolith soft') ||
            dev.contains('retro studios') ||
            dev.contains('next level games') ||
            dev.contains('grezzo') ||
            dev.contains('good-feel') ||
            dev.contains('nd cube') ||
            dev.contains('sora ltd') ||
            dev.contains('camelot') ||
            dev.contains('creatures inc') ||
            _marioRegex.hasMatch(saga) ||
            _marioRegex.hasMatch(title) ||
            saga.contains('zelda') ||
            title.contains('zelda') ||
            saga.contains('pokemon') ||
            saga.contains('pokémon') ||
            title.contains('pokemon') ||
            title.contains('pokémon') ||
            saga.contains('metroid') ||
            title.contains('metroid') ||
            saga.contains('kirby') ||
            title.contains('kirby') ||
            saga.contains('donkey kong') ||
            title.contains('donkey kong') ||
            saga.contains('fire emblem') ||
            title.contains('fire emblem') ||
            saga.contains('splatoon') ||
            title.contains('splatoon') ||
            saga.contains('pikmin') ||
            title.contains('pikmin') ||
            saga.contains('animal crossing') ||
            title.contains('animal crossing') ||
            saga.contains('star fox') ||
            title.contains('star fox') ||
            saga.contains('xenoblade') ||
            title.contains('xenoblade') ||
            title.contains('smash bros');
      case 'capcom':
        return dev.contains('capcom') ||
            dev.contains('blue castle') ||
            dev.contains('ninja theory') ||
            dev.contains('neobards') ||
            dev.contains('m-two') ||
            dev.contains('hexadrive') ||
            dev.contains('qloc') ||
            dev.contains('tose') ||
            (notCrossover &&
                (saga.contains('resident evil') ||
                    title.contains('resident evil') ||
                    saga.contains('monster hunter') ||
                    title.contains('monster hunter') ||
                    saga.contains('devil may cry') ||
                    title.contains('devil may cry') ||
                    saga.contains('street fighter') ||
                    title.contains('street fighter') ||
                    saga.contains('mega man') ||
                    title.contains('mega man') ||
                    saga.contains('ace attorney') ||
                    title.contains('ace attorney') ||
                    saga.contains('dead rising') ||
                    title.contains('dead rising') ||
                    saga.contains("dragon's dogma") ||
                    title.contains("dragon's dogma") ||
                    saga.contains('onimusha') ||
                    title.contains('onimusha') ||
                    saga.contains('dino crisis') ||
                    title.contains('dino crisis') ||
                    saga.contains('okami') ||
                    title.contains('okami') ||
                    saga.contains('darkstalkers') ||
                    title.contains('darkstalkers')));
      case 'naughty_dog':
        return dev.contains('naughty dog') ||
            (notCrossover &&
                (saga.contains('uncharted') ||
                    title.contains('uncharted') ||
                    saga.contains('the last of us') ||
                    title.contains('last of us') ||
                    saga.contains('jak and daxter') ||
                    title.contains('jak and daxter') ||
                    saga.contains('crash bandicoot') ||
                    title.contains('crash bandicoot')));
      case 'rockstar':
        return dev.contains('rockstar') ||
            (notCrossover &&
                (saga.contains('grand theft auto') ||
                    title.contains('grand theft auto') ||
                    _gtaRegex.hasMatch(saga) ||
                    _gtaRegex.hasMatch(title) ||
                    saga.contains('red dead') ||
                    title.contains('red dead') ||
                    saga.contains('max payne') ||
                    title.contains('max payne') ||
                    _bullyRegex.hasMatch(saga) ||
                    _bullyRegex.hasMatch(title) ||
                    title.contains('l.a. noire')));
      case 'cd_projekt':
        return dev.contains('cd projekt') ||
            (notCrossover &&
                (saga.contains('witcher') ||
                    title.contains('witcher') ||
                    saga.contains('cyberpunk') ||
                    title.contains('cyberpunk')));
      case 'valve':
        return dev.contains('valve') ||
            dev.contains('crowbar collective') ||
            title.contains('black mesa') ||
            saga.contains('half-life') ||
            title.contains('half-life') ||
            saga.contains('portal') ||
            title.contains('portal') ||
            saga.contains('left 4 dead') ||
            title.contains('left 4 dead') ||
            saga.contains('counter-strike') ||
            title.contains('counter-strike') ||
            saga.contains('team fortress') ||
            title.contains('team fortress');
      case 'square_enix':
        return dev.contains('square enix') ||
            dev.contains('square-enix') ||
            dev.contains('squaresoft') ||
            _enixRegex.hasMatch(dev) ||
            dev.contains('tri-ace') ||
            dev.contains('tokyo rpg factory') ||
            dev.contains('luminous productions') ||
            (notCrossover &&
                (saga.contains('final fantasy') ||
                    title.contains('final fantasy') ||
                    saga.contains('dragon quest') ||
                    title.contains('dragon quest') ||
                    saga.contains('kingdom hearts') ||
                    title.contains('kingdom hearts') ||
                    saga.contains('tomb raider') ||
                    title.contains('tomb raider') ||
                    _nierRegex.hasMatch(saga) ||
                    _nierRegex.hasMatch(title) ||
                    saga.contains('chrono') ||
                    title.contains('chrono') ||
                    _manaRegex.hasMatch(saga) ||
                    _manaRegex.hasMatch(title) ||
                    saga.contains('star ocean') ||
                    title.contains('star ocean') ||
                    saga.contains('valkyrie profile') ||
                    title.contains('valkyrie profile') ||
                    saga.contains('parasite eve') ||
                    title.contains('parasite eve')));
      case 'bethesda':
        return dev.contains('bethesda') ||
            dev.contains('zenimax') ||
            dev.contains('arkane') ||
            dev.contains('id software') ||
            dev.contains('machinegames') ||
            dev.contains('tango gameworks') ||
            (notCrossover &&
                (saga.contains('elder scrolls') ||
                    title.contains('elder scrolls') ||
                    saga.contains('fallout') ||
                    title.contains('fallout') ||
                    _doomRegex.hasMatch(saga) ||
                    _doomRegex.hasMatch(title) ||
                    saga.contains('wolfenstein') ||
                    title.contains('wolfenstein') ||
                    saga.contains('dishonored') ||
                    title.contains('dishonored') ||
                    _preyRegex.hasMatch(saga) ||
                    _preyRegex.hasMatch(title) ||
                    saga.contains('evil within') ||
                    title.contains('evil within')));
      case 'konami':
        return dev.contains('konami') ||
            dev.contains('kojima productions') ||
            dev.contains('bloober team') ||
            dev.contains('mercurysteam') ||
            dev.contains('platinumgames') ||
            dev.contains('hexadrive') ||
            dev.contains('double helix') ||
            dev.contains('climax') ||
            dev.contains('wayforward') ||
            (notCrossover &&
                (saga.contains('metal gear') ||
                    title.contains('metal gear') ||
                    saga.contains('silent hill') ||
                    title.contains('silent hill') ||
                    saga.contains('castlevania') ||
                    title.contains('castlevania') ||
                    saga.contains('contra') ||
                    title.contains('contra') ||
                    saga.contains('pro evolution') ||
                    title.contains('efootball') ||
                    saga.contains('suikoden') ||
                    title.contains('suikoden') ||
                    saga.contains('bomberman') ||
                    title.contains('bomberman') ||
                    saga.contains('frogger') ||
                    title.contains('frogger') ||
                    saga.contains('zone of the enders') ||
                    title.contains('zone of the enders')));
      case 'remedy':
        return dev.contains('remedy') ||
            saga.contains('alan wake') ||
            title.contains('alan wake') ||
            saga.contains('max payne') ||
            title.contains('max payne') ||
            _controlRegex.hasMatch(saga) ||
            title == 'control' ||
            title.startsWith('control:') ||
            title.startsWith('control ');
      case 'team_ninja':
        return dev.contains('team ninja') ||
            dev.contains('koei tecmo') ||
            (notCrossover &&
                (saga.contains('ninja gaiden') ||
                    title.contains('ninja gaiden') ||
                    saga.contains('nioh') ||
                    title.contains('nioh') ||
                    saga.contains('dead or alive') ||
                    title.contains('dead or alive')));

      // Estudios heredados extra (compatibilidad con filas antiguas)
      case 'ubisoft':
        return dev.contains('ubisoft');
      case 'ea':
        return dev.contains('electronic arts') || _eaRegex.hasMatch(dev);
      case 'sony':
        return dev.contains('sony') ||
            dev.contains('naughty dog') ||
            dev.contains('santa monica') ||
            dev.contains('insomniac') ||
            dev.contains('guerrilla');
      case 'atlus':
        return dev.contains('atlus');
      case 'sega':
        return dev.contains('sega');

      // Sagas y franquicias
      case 'pokemon':
        return notCrossover &&
            (saga.contains('pokemon') ||
                saga.contains('pokémon') ||
                title.contains('pokemon') ||
                title.contains('pokémon'));
      case 'zelda':
        return notCrossover &&
            (saga.contains('zelda') || title.contains('zelda'));
      case 'mario':
        return notCrossover &&
            (_marioRegex.hasMatch(saga) || _marioRegex.hasMatch(title));
      case 'halo':
        return notCrossover &&
            (_haloRegex.hasMatch(saga) || _haloRegex.hasMatch(title));
      case 'sonic':
        return notCrossover &&
            (saga.contains('sonic') || title.contains('sonic'));
      case 'persona':
        return notCrossover &&
            (saga.contains('persona') ||
                saga.contains('shin megami tensei') ||
                title.contains('persona') ||
                title.contains('shin megami tensei'));
      case 'dark_souls':
        return notCrossover &&
            (saga.contains('dark souls') || title.contains('dark souls'));
      case 'assassins_creed':
        return notCrossover &&
            (saga.contains("assassin's creed") ||
                saga.contains('assassins creed') ||
                title.contains("assassin's creed") ||
                title.contains('assassins creed'));
      case 'yakuza':
        return notCrossover &&
            (saga.contains('yakuza') ||
                saga.contains('like a dragon') ||
                title.contains('yakuza') ||
                title.contains('like a dragon'));
      case 'resident_evil':
        return notCrossover &&
            (saga.contains('resident evil') || title.contains('resident evil'));
      case 'final_fantasy':
        return notCrossover &&
            (saga.contains('final fantasy') || title.contains('final fantasy'));
      case 'call_of_duty':
        return notCrossover &&
            (saga.contains('call of duty') || title.contains('call of duty'));
      case 'elder_scrolls':
        return notCrossover &&
            (saga.contains('elder scrolls') || title.contains('elder scrolls'));
      case 'god_of_war':
        return notCrossover &&
            (saga.contains('god of war') || title.contains('god of war'));
      case 'tomb_raider':
        return notCrossover &&
            (saga.contains('tomb raider') || title.contains('tomb raider'));
      case 'monster_hunter':
        return notCrossover &&
            (saga.contains('monster hunter') ||
                title.contains('monster hunter'));
      case 'kingdom_hearts':
        return notCrossover &&
            (saga.contains('kingdom hearts') ||
                title.contains('kingdom hearts'));
      case 'silent_hill':
        return notCrossover &&
            (saga.contains('silent hill') || title.contains('silent hill'));
      case 'metroid':
        return notCrossover &&
            (saga.contains('metroid') || title.contains('metroid'));
      case 'kirby':
        return notCrossover &&
            (saga.contains('kirby') || title.contains('kirby'));
      case 'devil_may_cry':
        return notCrossover &&
            (saga.contains('devil may cry') || title.contains('devil may cry'));
      case 'castlevania':
        return notCrossover &&
            (saga.contains('castlevania') || title.contains('castlevania'));
      case 'mass_effect':
        return notCrossover &&
            (saga.contains('mass effect') || title.contains('mass effect'));
      case 'doom':
        return notCrossover &&
            (_doomRegex.hasMatch(saga) || _doomRegex.hasMatch(title));
      case 'bioshock':
        return notCrossover &&
            (saga.contains('bioshock') || title.contains('bioshock'));
      case 'borderlands':
        return notCrossover &&
            (saga.contains('borderlands') || title.contains('borderlands'));
      case 'metro':
        return notCrossover &&
            !saga.contains('metroid') &&
            !title.contains('metroid') &&
            (_metroRegex.hasMatch(saga) ||
                title.contains('metro 2033') ||
                title.contains('metro: last light') ||
                title.contains('metro exodus'));
      case 'dead_space':
        return notCrossover &&
            (saga.contains('dead space') || title.contains('dead space'));
      case 'xenoblade':
        return notCrossover &&
            (saga.contains('xenoblade') || title.contains('xenoblade'));

      // Sagas heredadas extra (compatibilidad con ProfileAchievementsTab)
      case 'gta':
        return notCrossover &&
            (saga.contains('grand theft auto') ||
                title.contains('grand theft auto') ||
                _gtaRegex.hasMatch(saga) ||
                _gtaRegex.hasMatch(title));
      case 'metal_gear':
        return notCrossover &&
            (saga.contains('metal gear') || title.contains('metal gear'));
      case 'fallout':
        return notCrossover &&
            (saga.contains('fallout') || title.contains('fallout'));
      case 'witcher':
        return notCrossover &&
            (saga.contains('witcher') || title.contains('witcher'));
      case 'street_fighter':
        return notCrossover &&
            (saga.contains('street fighter') ||
                title.contains('street fighter'));
      case 'mortal_kombat':
        return notCrossover &&
            (saga.contains('mortal kombat') || title.contains('mortal kombat'));
      case 'tekken':
        return notCrossover &&
            (saga.contains('tekken') || title.contains('tekken'));
      case 'far_cry':
        return notCrossover &&
            (saga.contains('far cry') || title.contains('far cry'));
      case 'need_for_speed':
        return notCrossover &&
            (saga.contains('need for speed') ||
                title.contains('need for speed'));
      case 'crash_bandicoot':
        return notCrossover &&
            (saga.contains('crash bandicoot') ||
                title.contains('crash bandicoot'));
      case 'spyro':
        return notCrossover &&
            (saga.contains('spyro') || title.contains('spyro'));
      case 'ratchet':
        return notCrossover &&
            (saga.contains('ratchet') || title.contains('ratchet'));
      case 'uncharted':
        return notCrossover &&
            (saga.contains('uncharted') || title.contains('uncharted'));
      case 'dragon_quest':
        return notCrossover &&
            (saga.contains('dragon quest') || title.contains('dragon quest'));
      case 'tales_of':
        return notCrossover &&
            (saga.contains('tales of') || title.contains('tales of'));

      // Logros generales
      case 'lone_wolf':
        return f.isSinglePlayer;

      default:
        return false;
    }
  }

  /// Lista ordenada de todos los grupos evaluados canónicamente en progreso de sagas.
  static const List<String> allProgressGroupIds = [
    // Estudios principales
    'kojima',
    'fromsoftware',
    'nintendo',
    'capcom',
    'naughty_dog',
    'rockstar',
    'cd_projekt',
    'valve',
    'square_enix',
    'bethesda',
    'konami',
    'remedy',
    'team_ninja',
    // Estudios heredados extra
    'ubisoft',
    'ea',
    'sony',
    'atlus',
    'sega',
    // Sagas y franquicias principales
    'pokemon',
    'zelda',
    'mario',
    'halo',
    'sonic',
    'persona',
    'dark_souls',
    'assassins_creed',
    'yakuza',
    'resident_evil',
    'final_fantasy',
    'call_of_duty',
    'elder_scrolls',
    'god_of_war',
    'tomb_raider',
    'monster_hunter',
    'kingdom_hearts',
    'silent_hill',
    'metroid',
    'kirby',
    'devil_may_cry',
    'castlevania',
    'mass_effect',
    'doom',
    'bioshock',
    'borderlands',
    'metro',
    'dead_space',
    'xenoblade',
    // Sagas heredadas extra
    'gta',
    'metal_gear',
    'fallout',
    'witcher',
    'street_fighter',
    'mortal_kombat',
    'tekken',
    'far_cry',
    'need_for_speed',
    'crash_bandicoot',
    'spyro',
    'ratchet',
    'uncharted',
    'dragon_quest',
    'tales_of',
    // Generales
    'lone_wolf',
  ];

  /// Indica si un juego (mapa crudo de `games`) pertenece a [groupId] tras
  /// aplicar filtros globales de DLC, fecha futura y exclusión de crossovers.
  static bool matchesGroup(String groupId, Map<String, dynamic> game) {
    if (!isEligibleGameForAchievements(game)) return false;
    final normalized = _normalizeGame(game);
    return _matchesNormalized(extractSagaGroupId(groupId), normalized);
  }

  /// Calcula cuántos juegos elegibles completados (`beaten`, `completed`, `terminado`)
  /// en [items] aplican a cada grupo/saga/estudio.
  ///
  /// Deduplica por `igdb_id` internamente cuando hay ID disponible.
  static Map<String, int> calculateSagaProgress(
    Iterable<dynamic> items, [
    List<Map<String, dynamic>>? achievementsList,
  ]) {
    final counts = <String, int>{};
    final seenGameIds = <int>{};

    for (final item in items) {
      if (item is! Map) continue;
      if (!isCompletedStatus(item['status'])) continue;
      final rawGame = item['games'];
      if (rawGame is! Map) continue;
      final game = Map<String, dynamic>.from(rawGame);
      if (!isEligibleGameForAchievements(game)) continue;

      final gameId = _extractGameId(item);
      if (gameId != null && !seenGameIds.add(gameId)) continue;

      final normalized = _normalizeGame(game);
      for (final groupId in allProgressGroupIds) {
        if (_matchesNormalized(groupId, normalized)) {
          counts[groupId] = (counts[groupId] ?? 0) + 1;
        }
      }
    }
    return counts;
  }

  /// Devuelve el listado deduplicado de juegos completados que pertenecen a
  /// [groupId] (usado por `AchievementGamesScreen` para paridad exacta).
  static List<Map<String, dynamic>> matchingCompletedGamesForGroup(
    String groupId,
    Iterable<dynamic> items,
  ) {
    final canonicalGroupId = extractSagaGroupId(groupId);
    final seenGameIds = <int>{};
    final matched = <Map<String, dynamic>>[];

    for (final item in items) {
      if (item is! Map) continue;
      if (!isCompletedStatus(item['status'])) continue;
      final rawGame = item['games'];
      if (rawGame is! Map) continue;
      final game = Map<String, dynamic>.from(rawGame);
      if (!isEligibleGameForAchievements(game)) continue;

      final gameId = _extractGameId(item);
      if (gameId != null && !seenGameIds.add(gameId)) continue;

      final normalized = _normalizeGame(game);
      if (_matchesNormalized(canonicalGroupId, normalized)) {
        final gMap = Map<String, dynamic>.from(game);
        gMap['id'] = gMap['igdb_id'] ?? gMap['id'];
        gMap['name'] = gMap['title'] ?? gMap['name'];
        matched.add(gMap);
      }
    }
    return matched;
  }

  /// Cuenta cuántos juegos completados aplican a [groupId] en [items].
  static int countCompletedForGroup(String groupId, Iterable<dynamic> items) {
    return matchingCompletedGamesForGroup(groupId, items).length;
  }

  /// Calcula el porcentaje de progreso (`0.0..1.0`) hacia el siguiente hito o el total.
  static double computeMilestonePercentage(
    int completedCount,
    List<Map<String, dynamic>> milestones,
  ) {
    if (milestones.isEmpty) return 0.0;
    final sortedTargets = milestones
        .map((m) => (m['target'] as num?)?.toInt() ?? 1)
        .toList()
      ..sort();
    int currentTarget = sortedTargets.last;
    for (final t in sortedTargets) {
      if (completedCount < t) {
        currentTarget = t;
        break;
      }
    }
    if (currentTarget <= 0) return 0.0;
    return (completedCount / currentTarget).clamp(0.0, 1.0);
  }

  /// Filtra resultados crudos de IGDB para excluir colaboraciones/crossovers en
  /// sagas y distribuciones regionales en Capcom (companyId == 37).
  static bool shouldIncludeIgdbCatalogGame(
    Map<String, dynamic> game, {
    int? companyId,
    int? collectionId,
    int? franchiseId,
  }) {
    final gTitle = (game['name'] ?? game['title'] ?? '').toString().toLowerCase();
    if ((franchiseId != null || collectionId != null) &&
        isCrossoverTitle(gTitle)) {
      return false;
    }
    if (companyId == 37) {
      if (gTitle.contains('god of war') ||
          gTitle.contains('grand theft auto') ||
          gTitle.contains('gta ') ||
          gTitle.contains('warcraft') ||
          gTitle.contains('baldurs gate') ||
          gTitle.contains('half-life')) {
        return false;
      }
    }
    return true;
  }

  /// Busca la configuración de compañía/colección/franquicia IGDB para un [groupId].
  static Map<String, int?>? resolveIgdbIdsForGroup(String groupId) {
    final exact = achievementIgdbIds[groupId];
    if (exact != null) return exact;
    for (final entry in achievementIgdbIds.entries) {
      if (groupId.startsWith(entry.key)) {
        return entry.value;
      }
    }
    return null;
  }

  /// IDs de compañías IGDB cuyos logros de catálogo exigen `developer = true`
  /// para evitar atribuirles juegos donde solo actuaron como distribuidoras.
  static const Set<int> developerOnlyCompanyIds = {
    37,    // Capcom
    129,   // Konami
    1012,  // FromSoftware
    26,    // Square Enix
    56,    // Valve
    305,   // Remedy
    401,   // Naughty Dog
    908,   // CD Projekt RED
    170,   // Kojima Productions
    769,   // Team Ninja
  };

  static const Map<String, Map<String, int?>> achievementIgdbIds = {
    'kojima': {'companyId': 170},
    'fromsoftware': {'companyId': 1012},
    'nintendo': {'companyId': 70},
    'capcom': {'companyId': 37},
    'naughty_dog': {'companyId': 401},
    'rockstar': {'companyId': 29},
    'cd_projekt': {'companyId': 908},
    'valve': {'companyId': 56},
    'square_enix': {'companyId': 26},
    'bethesda': {'companyId': 16565},
    'konami': {'companyId': 129},
    'remedy': {'companyId': 305},
    'team_ninja': {'companyId': 769},
    'pokemon': {'companyId': 1617},
    'zelda': {'collectionId': 106},
    'mario': {'collectionId': 240},
    'halo': {'franchiseId': 137},
    'sonic': {'collectionId': 2156},
    'persona': {'franchiseId': 552, 'franchiseId2': 538},
    'dark_souls': {'collectionId': 543, 'franchiseId': 1124},
    'assassins_creed': {'franchiseId': 571},
    'yakuza': {'franchiseId': 1467},
    'resident_evil': {'franchiseId': 29},
    'final_fantasy': {'franchiseId': 4},
    'call_of_duty': {'franchiseId': 726},
    'elder_scrolls': {'franchiseId': 456},
    'god_of_war': {'franchiseId': 2098},
    'tomb_raider': {'franchiseId': 279},
    'monster_hunter': {'franchiseId': 824},
    'kingdom_hearts': {'franchiseId': 720},
    'silent_hill': {'franchiseId': 554},
    'metroid': {'franchiseId': 756},
    'kirby': {'franchiseId': 789},
    'devil_may_cry': {'franchiseId': 834},
    'castlevania': {'franchiseId': 895},
    'mass_effect': {'franchiseId': 1048},
    'doom': {'franchiseId': 798},
    'bioshock': {'collectionId': 1},
    'borderlands': {'franchiseId': 808},
    'metro': {'franchiseId': 1344},
    'dead_space': {'franchiseId': 1386},
    'xenoblade': {'franchiseId': 4564},
  };
}

class _NormalizedGameFields {
  const _NormalizedGameFields({
    required this.title,
    required this.dev,
    required this.saga,
    required this.isCrossover,
    required this.isSinglePlayer,
  });

  final String title;
  final String dev;
  final String saga;
  final bool isCrossover;
  final bool isSinglePlayer;
}
