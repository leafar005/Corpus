import type { Game } from '../catalog/model'

export const sagaCatalog: Record<
  string,
  { companyId?: number; franchiseId?: number; franchiseId2?: number; collectionId?: number }
> = {
  kojima: { companyId: 170 },
  fromsoftware: { companyId: 1012 },
  nintendo: { companyId: 70 },
  capcom: { companyId: 37 },
  naughty_dog: { companyId: 401 },
  rockstar: { companyId: 29 },
  cd_projekt: { companyId: 908 },
  valve: { companyId: 56 },
  square_enix: { companyId: 26 },
  bethesda: { companyId: 16565 },
  konami: { companyId: 129 },
  remedy: { companyId: 305 },
  team_ninja: { companyId: 769 },
  pokemon: { companyId: 1617 },
  zelda: { collectionId: 106 },
  mario: { collectionId: 240 },
  halo: { franchiseId: 137 },
  sonic: { collectionId: 2156 },
  persona: { franchiseId: 552, franchiseId2: 538 },
  dark_souls: { collectionId: 543, franchiseId: 1124 },
  assassins_creed: { franchiseId: 571 },
  yakuza: { franchiseId: 1467 },
  resident_evil: { franchiseId: 29 },
  final_fantasy: { franchiseId: 4 },
  call_of_duty: { franchiseId: 726 },
  elder_scrolls: { franchiseId: 456 },
  god_of_war: { franchiseId: 2098 },
  tomb_raider: { franchiseId: 279 },
  monster_hunter: { franchiseId: 824 },
  kingdom_hearts: { franchiseId: 720 },
  silent_hill: { franchiseId: 554 },
  metroid: { franchiseId: 756 },
  kirby: { franchiseId: 789 },
  devil_may_cry: { franchiseId: 834 },
  castlevania: { franchiseId: 895 },
  mass_effect: { franchiseId: 1048 },
  doom: { franchiseId: 798 },
  bioshock: { collectionId: 1 },
  borderlands: { franchiseId: 808 },
  metro: { franchiseId: 1344 },
  dead_space: { franchiseId: 1386 },
  xenoblade: { franchiseId: 4564 },
}
export function sagaGame(game: Game) {
  const title = game.title.toLowerCase()
  const dev = game.developer.name.toLowerCase()
  const saga = [...game.collections, ...game.franchises].map((item) => item.name.toLowerCase()).join(' ')
  const notCrossover = ![
    'smash bros',
    'project x zone',
    'vs. capcom',
    'vs capcom',
    'all-stars',
    'fortnite',
    'dead by daylight',
    'teppen',
    'poker night',
    'nintendo land',
    'cross tag',
  ].some((part) => title.includes(part))
  const singlePlayer = game.modes.some((mode) => mode.toLowerCase().includes('single player'))
  return {
    id: game.id,
    title,
    dev,
    saga,
    notCrossover,
    singlePlayer,
    category: game.category,
    releaseAt: game.releaseAt,
  }
}
export type SagaInput = { games: ReturnType<typeof sagaGame>[]; groups: string[] }
export function sagaProgress({ games, groups }: SagaInput) {
  const result = new Map<string, number[]>()
  for (const slug of groups)
    result.set(
      slug,
      games.filter((game) => matchesSaga(slug, game)).map((game) => game.id),
    )
  return result
}
export function matchesSaga(groupId: string, game: ReturnType<typeof sagaGame>) {
  if (game.category === 1 || Date.parse(game.releaseAt) > Date.now()) return false
  const { title, dev, saga, notCrossover, singlePlayer } = game
  switch (groupId) {
    // Estudios principales
    case 'kojima':
      return (
        dev.includes('kojima') ||
        saga.includes('metal gear') ||
        title.includes('metal gear') ||
        saga.includes('zone of the enders') ||
        title.includes('zone of the enders') ||
        title.includes('death stranding') ||
        title.includes('snatcher') ||
        title.includes('policenauts') ||
        saga.includes('boktai')
      )
    case 'fromsoftware':
      return (
        dev.includes('fromsoftware') ||
        saga.includes("demon's souls") ||
        title.includes("demon's souls") ||
        title.includes('demon souls') ||
        saga.includes('dark souls') ||
        title.includes('dark souls') ||
        saga.includes('elden ring') ||
        title.includes('elden ring') ||
        saga.includes('bloodborne') ||
        title.includes('bloodborne') ||
        saga.includes('sekiro') ||
        title.includes('sekiro') ||
        saga.includes('armored core') ||
        title.includes('armored core')
      )
    case 'nintendo':
      return (
        dev.includes('nintendo') ||
        dev.includes('hal laboratory') ||
        dev.includes('intelligent systems') ||
        dev.includes('game freak') ||
        dev.includes('monolith soft') ||
        dev.includes('retro studios') ||
        dev.includes('next level games') ||
        dev.includes('grezzo') ||
        dev.includes('good-feel') ||
        dev.includes('nd cube') ||
        dev.includes('sora ltd') ||
        dev.includes('camelot') ||
        dev.includes('creatures inc') ||
        /\bmario\b/i.test(saga) ||
        /\bmario\b/i.test(title) ||
        saga.includes('zelda') ||
        title.includes('zelda') ||
        saga.includes('pokemon') ||
        saga.includes('pokémon') ||
        title.includes('pokemon') ||
        title.includes('pokémon') ||
        saga.includes('metroid') ||
        title.includes('metroid') ||
        saga.includes('kirby') ||
        title.includes('kirby') ||
        saga.includes('donkey kong') ||
        title.includes('donkey kong') ||
        saga.includes('fire emblem') ||
        title.includes('fire emblem') ||
        saga.includes('splatoon') ||
        title.includes('splatoon') ||
        saga.includes('pikmin') ||
        title.includes('pikmin') ||
        saga.includes('animal crossing') ||
        title.includes('animal crossing') ||
        saga.includes('star fox') ||
        title.includes('star fox') ||
        saga.includes('xenoblade') ||
        title.includes('xenoblade') ||
        title.includes('smash bros')
      )
    case 'capcom':
      return (
        dev.includes('capcom') ||
        dev.includes('blue castle') ||
        dev.includes('ninja theory') ||
        dev.includes('neobards') ||
        dev.includes('m-two') ||
        dev.includes('hexadrive') ||
        dev.includes('qloc') ||
        dev.includes('tose') ||
        (notCrossover &&
          (saga.includes('resident evil') ||
            title.includes('resident evil') ||
            saga.includes('monster hunter') ||
            title.includes('monster hunter') ||
            saga.includes('devil may cry') ||
            title.includes('devil may cry') ||
            saga.includes('street fighter') ||
            title.includes('street fighter') ||
            saga.includes('mega man') ||
            title.includes('mega man') ||
            saga.includes('ace attorney') ||
            title.includes('ace attorney') ||
            saga.includes('dead rising') ||
            title.includes('dead rising') ||
            saga.includes("dragon's dogma") ||
            title.includes("dragon's dogma") ||
            saga.includes('onimusha') ||
            title.includes('onimusha') ||
            saga.includes('dino crisis') ||
            title.includes('dino crisis') ||
            saga.includes('okami') ||
            title.includes('okami') ||
            saga.includes('darkstalkers') ||
            title.includes('darkstalkers')))
      )
    case 'naughty_dog':
      return (
        dev.includes('naughty dog') ||
        (notCrossover &&
          (saga.includes('uncharted') ||
            title.includes('uncharted') ||
            saga.includes('the last of us') ||
            title.includes('last of us') ||
            saga.includes('jak and daxter') ||
            title.includes('jak and daxter') ||
            saga.includes('crash bandicoot') ||
            title.includes('crash bandicoot')))
      )
    case 'rockstar':
      return (
        dev.includes('rockstar') ||
        (notCrossover &&
          (saga.includes('grand theft auto') ||
            title.includes('grand theft auto') ||
            /\bgta\b/i.test(saga) ||
            /\bgta\b/i.test(title) ||
            saga.includes('red dead') ||
            title.includes('red dead') ||
            saga.includes('max payne') ||
            title.includes('max payne') ||
            /\bbully\b/i.test(saga) ||
            /\bbully\b/i.test(title) ||
            title.includes('l.a. noire')))
      )
    case 'cd_projekt':
      return (
        dev.includes('cd projekt') ||
        (notCrossover &&
          (saga.includes('witcher') ||
            title.includes('witcher') ||
            saga.includes('cyberpunk') ||
            title.includes('cyberpunk')))
      )
    case 'valve':
      return (
        dev.includes('valve') ||
        dev.includes('crowbar collective') ||
        title.includes('black mesa') ||
        saga.includes('half-life') ||
        title.includes('half-life') ||
        saga.includes('portal') ||
        title.includes('portal') ||
        saga.includes('left 4 dead') ||
        title.includes('left 4 dead') ||
        saga.includes('counter-strike') ||
        title.includes('counter-strike') ||
        saga.includes('team fortress') ||
        title.includes('team fortress')
      )
    case 'square_enix':
      return (
        dev.includes('square enix') ||
        dev.includes('square-enix') ||
        dev.includes('squaresoft') ||
        /\benix\b/i.test(dev) ||
        dev.includes('tri-ace') ||
        dev.includes('tokyo rpg factory') ||
        dev.includes('luminous productions') ||
        (notCrossover &&
          (saga.includes('final fantasy') ||
            title.includes('final fantasy') ||
            saga.includes('dragon quest') ||
            title.includes('dragon quest') ||
            saga.includes('kingdom hearts') ||
            title.includes('kingdom hearts') ||
            saga.includes('tomb raider') ||
            title.includes('tomb raider') ||
            /\bnier\b/i.test(saga) ||
            /\bnier\b/i.test(title) ||
            saga.includes('chrono') ||
            title.includes('chrono') ||
            /\bmana\b/i.test(saga) ||
            /\bmana\b/i.test(title) ||
            saga.includes('star ocean') ||
            title.includes('star ocean') ||
            saga.includes('valkyrie profile') ||
            title.includes('valkyrie profile') ||
            saga.includes('parasite eve') ||
            title.includes('parasite eve')))
      )
    case 'bethesda':
      return (
        dev.includes('bethesda') ||
        dev.includes('zenimax') ||
        dev.includes('arkane') ||
        dev.includes('id software') ||
        dev.includes('machinegames') ||
        dev.includes('tango gameworks') ||
        (notCrossover &&
          (saga.includes('elder scrolls') ||
            title.includes('elder scrolls') ||
            saga.includes('fallout') ||
            title.includes('fallout') ||
            /\bdoom\b/i.test(saga) ||
            /\bdoom\b/i.test(title) ||
            saga.includes('wolfenstein') ||
            title.includes('wolfenstein') ||
            saga.includes('dishonored') ||
            title.includes('dishonored') ||
            /\bprey\b/i.test(saga) ||
            /\bprey\b/i.test(title) ||
            saga.includes('evil within') ||
            title.includes('evil within')))
      )
    case 'konami':
      return (
        dev.includes('konami') ||
        dev.includes('kojima productions') ||
        dev.includes('bloober team') ||
        dev.includes('mercurysteam') ||
        dev.includes('platinumgames') ||
        dev.includes('hexadrive') ||
        dev.includes('double helix') ||
        dev.includes('climax') ||
        dev.includes('wayforward') ||
        (notCrossover &&
          (saga.includes('metal gear') ||
            title.includes('metal gear') ||
            saga.includes('silent hill') ||
            title.includes('silent hill') ||
            saga.includes('castlevania') ||
            title.includes('castlevania') ||
            saga.includes('contra') ||
            title.includes('contra') ||
            saga.includes('pro evolution') ||
            title.includes('efootball') ||
            saga.includes('suikoden') ||
            title.includes('suikoden') ||
            saga.includes('bomberman') ||
            title.includes('bomberman') ||
            saga.includes('frogger') ||
            title.includes('frogger') ||
            saga.includes('zone of the enders') ||
            title.includes('zone of the enders')))
      )
    case 'remedy':
      return (
        dev.includes('remedy') ||
        saga.includes('alan wake') ||
        title.includes('alan wake') ||
        saga.includes('max payne') ||
        title.includes('max payne') ||
        /\bcontrol\b/i.test(saga) ||
        title == 'control' ||
        title.startsWith('control:') ||
        title.startsWith('control ')
      )
    case 'team_ninja':
      return (
        dev.includes('team ninja') ||
        dev.includes('koei tecmo') ||
        (notCrossover &&
          (saga.includes('ninja gaiden') ||
            title.includes('ninja gaiden') ||
            saga.includes('nioh') ||
            title.includes('nioh') ||
            saga.includes('dead or alive') ||
            title.includes('dead or alive')))
      )

    // Estudios heredados extra (compatibilidad con filas antiguas)
    case 'ubisoft':
      return dev.includes('ubisoft')
    case 'ea':
      return dev.includes('electronic arts') || /\bea\b/i.test(dev)
    case 'sony':
      return (
        dev.includes('sony') ||
        dev.includes('naughty dog') ||
        dev.includes('santa monica') ||
        dev.includes('insomniac') ||
        dev.includes('guerrilla')
      )
    case 'atlus':
      return dev.includes('atlus')
    case 'sega':
      return dev.includes('sega')

    // Sagas y franquicias
    case 'pokemon':
      return (
        notCrossover &&
        (saga.includes('pokemon') ||
          saga.includes('pokémon') ||
          title.includes('pokemon') ||
          title.includes('pokémon'))
      )
    case 'zelda':
      return notCrossover && (saga.includes('zelda') || title.includes('zelda'))
    case 'mario':
      return notCrossover && (/\bmario\b/i.test(saga) || /\bmario\b/i.test(title))
    case 'halo':
      return notCrossover && (/\bhalo\b/i.test(saga) || /\bhalo\b/i.test(title))
    case 'sonic':
      return notCrossover && (saga.includes('sonic') || title.includes('sonic'))
    case 'persona':
      return (
        notCrossover &&
        (saga.includes('persona') ||
          saga.includes('shin megami tensei') ||
          title.includes('persona') ||
          title.includes('shin megami tensei'))
      )
    case 'dark_souls':
      return notCrossover && (saga.includes('dark souls') || title.includes('dark souls'))
    case 'assassins_creed':
      return (
        notCrossover &&
        (saga.includes("assassin's creed") ||
          saga.includes('assassins creed') ||
          title.includes("assassin's creed") ||
          title.includes('assassins creed'))
      )
    case 'yakuza':
      return (
        notCrossover &&
        (saga.includes('yakuza') ||
          saga.includes('like a dragon') ||
          title.includes('yakuza') ||
          title.includes('like a dragon'))
      )
    case 'resident_evil':
      return notCrossover && (saga.includes('resident evil') || title.includes('resident evil'))
    case 'final_fantasy':
      return notCrossover && (saga.includes('final fantasy') || title.includes('final fantasy'))
    case 'call_of_duty':
      return notCrossover && (saga.includes('call of duty') || title.includes('call of duty'))
    case 'elder_scrolls':
      return notCrossover && (saga.includes('elder scrolls') || title.includes('elder scrolls'))
    case 'god_of_war':
      return notCrossover && (saga.includes('god of war') || title.includes('god of war'))
    case 'tomb_raider':
      return notCrossover && (saga.includes('tomb raider') || title.includes('tomb raider'))
    case 'monster_hunter':
      return notCrossover && (saga.includes('monster hunter') || title.includes('monster hunter'))
    case 'kingdom_hearts':
      return notCrossover && (saga.includes('kingdom hearts') || title.includes('kingdom hearts'))
    case 'silent_hill':
      return notCrossover && (saga.includes('silent hill') || title.includes('silent hill'))
    case 'metroid':
      return notCrossover && (saga.includes('metroid') || title.includes('metroid'))
    case 'kirby':
      return notCrossover && (saga.includes('kirby') || title.includes('kirby'))
    case 'devil_may_cry':
      return notCrossover && (saga.includes('devil may cry') || title.includes('devil may cry'))
    case 'castlevania':
      return notCrossover && (saga.includes('castlevania') || title.includes('castlevania'))
    case 'mass_effect':
      return notCrossover && (saga.includes('mass effect') || title.includes('mass effect'))
    case 'doom':
      return notCrossover && (/\bdoom\b/i.test(saga) || /\bdoom\b/i.test(title))
    case 'bioshock':
      return notCrossover && (saga.includes('bioshock') || title.includes('bioshock'))
    case 'borderlands':
      return notCrossover && (saga.includes('borderlands') || title.includes('borderlands'))
    case 'metro':
      return (
        notCrossover &&
        !saga.includes('metroid') &&
        !title.includes('metroid') &&
        (/\bmetro\b/i.test(saga) ||
          title.includes('metro 2033') ||
          title.includes('metro: last light') ||
          title.includes('metro exodus'))
      )
    case 'dead_space':
      return notCrossover && (saga.includes('dead space') || title.includes('dead space'))
    case 'xenoblade':
      return notCrossover && (saga.includes('xenoblade') || title.includes('xenoblade'))

    // Sagas heredadas extra (compatibilidad con ProfileAchievementsTab)
    case 'gta':
      return (
        notCrossover &&
        (saga.includes('grand theft auto') ||
          title.includes('grand theft auto') ||
          /\bgta\b/i.test(saga) ||
          /\bgta\b/i.test(title))
      )
    case 'metal_gear':
      return notCrossover && (saga.includes('metal gear') || title.includes('metal gear'))
    case 'fallout':
      return notCrossover && (saga.includes('fallout') || title.includes('fallout'))
    case 'witcher':
      return notCrossover && (saga.includes('witcher') || title.includes('witcher'))
    case 'street_fighter':
      return notCrossover && (saga.includes('street fighter') || title.includes('street fighter'))
    case 'mortal_kombat':
      return notCrossover && (saga.includes('mortal kombat') || title.includes('mortal kombat'))
    case 'tekken':
      return notCrossover && (saga.includes('tekken') || title.includes('tekken'))
    case 'far_cry':
      return notCrossover && (saga.includes('far cry') || title.includes('far cry'))
    case 'need_for_speed':
      return notCrossover && (saga.includes('need for speed') || title.includes('need for speed'))
    case 'crash_bandicoot':
      return notCrossover && (saga.includes('crash bandicoot') || title.includes('crash bandicoot'))
    case 'spyro':
      return notCrossover && (saga.includes('spyro') || title.includes('spyro'))
    case 'ratchet':
      return notCrossover && (saga.includes('ratchet') || title.includes('ratchet'))
    case 'uncharted':
      return notCrossover && (saga.includes('uncharted') || title.includes('uncharted'))
    case 'dragon_quest':
      return notCrossover && (saga.includes('dragon quest') || title.includes('dragon quest'))
    case 'tales_of':
      return notCrossover && (saga.includes('tales of') || title.includes('tales of'))

    // Logros generales
    case 'lone_wolf':
      return singlePlayer

    default:
      return false
  }
}
