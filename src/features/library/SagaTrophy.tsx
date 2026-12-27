import type { CSSProperties } from 'react'
import {
  IconLock,
  IconTrophy,
  IconTrophyFilled,
  IconRosette,
  IconFingerprint,
  IconMoon,
  IconDeviceGamepad2,
  IconBolt,
  IconPaw,
  IconStar,
  IconFeather,
  IconSettings,
  IconDiamond,
  IconMountain,
  IconWaveSine,
  IconLamp2,
  IconWind,
  IconPokeball,
  IconTriangle,
  IconMushroom,
  IconPlanet,
  IconCircleDashed,
  IconMasksTheater,
  IconFlame,
  IconYinYang,
  IconBiohazard,
  IconCrystalBall,
  IconTarget,
  IconBook,
  IconSkull,
  IconCompass,
  IconHeart,
  IconEye,
  IconAtom,
  IconMeteor,
  IconBuildingCastle,
  IconRocket,
  IconFlameFilled,
  IconAnchor,
  IconRadioactive,
  IconTrain,
  IconAlien,
  IconSnowflake,
} from '@tabler/icons-react'
import s from './awards.module.css'

const emblems: Record<string, [typeof IconRosette, string]> = {
  kojima: [IconFingerprint, '#5acce6'],
  fromsoftware: [IconMoon, '#b09eda'],
  nintendo: [IconDeviceGamepad2, '#ff5567'],
  capcom: [IconBolt, '#f6c240'],
  naughty_dog: [IconPaw, '#f47a69'],
  rockstar: [IconStar, '#f7a834'],
  cd_projekt: [IconFeather, '#f33b54'],
  valve: [IconSettings, '#f88a54'],
  square_enix: [IconDiamond, '#e96385'],
  bethesda: [IconMountain, '#95cae9'],
  konami: [IconWaveSine, '#f16d84'],
  remedy: [IconLamp2, '#69e1b5'],
  team_ninja: [IconWind, '#67b5e3'],
  pokemon: [IconPokeball, '#f45151'],
  zelda: [IconTriangle, '#48c58f'],
  mario: [IconMushroom, '#ef4556'],
  halo: [IconPlanet, '#87c297'],
  sonic: [IconCircleDashed, '#4490fe'],
  persona: [IconMasksTheater, '#fe3775'],
  dark_souls: [IconFlame, '#ff883b'],
  assassins_creed: [IconFeather, '#69c5da'],
  yakuza: [IconYinYang, '#c4465e'],
  resident_evil: [IconBiohazard, '#a9cc55'],
  final_fantasy: [IconCrystalBall, '#71cbff'],
  call_of_duty: [IconTarget, '#b0c376'],
  elder_scrolls: [IconBook, '#d2b984'],
  god_of_war: [IconSkull, '#f7624c'],
  tomb_raider: [IconCompass, '#58caba'],
  monster_hunter: [IconPaw, '#92d34a'],
  kingdom_hearts: [IconHeart, '#9588f2'],
  silent_hill: [IconEye, '#c29376'],
  metroid: [IconAtom, '#ed9623'],
  kirby: [IconStar, '#ff98c4'],
  devil_may_cry: [IconMeteor, '#dc4661'],
  castlevania: [IconBuildingCastle, '#a07ce6'],
  mass_effect: [IconRocket, '#5faaf9'],
  doom: [IconFlameFilled, '#c93d2c'],
  bioshock: [IconAnchor, '#50c2c3'],
  borderlands: [IconRadioactive, '#f5bb46'],
  metro: [IconTrain, '#85aabd'],
  dead_space: [IconAlien, '#38dec0'],
  xenoblade: [IconSnowflake, '#e9687f'],
  lone_wolf: [IconMoon, '#97a2ce'],
}

export function sagaStyle(slug: string) {
  return { '--saga': emblems[slug]?.[1] ?? 'var(--seed)' } as CSSProperties
}

export function SagaTrophy({ slug, earned, total }: { slug: string; earned: number; total: number }) {
  const Emblem = emblems[slug]?.[0] ?? IconRosette
  const state = earned === 0 ? 'locked' : earned === total ? 'complete' : 'progress'
  const Mark = state === 'locked' ? IconLock : state === 'complete' ? IconTrophyFilled : IconTrophy
  return (
    <span className={s.medal} data-saga={slug} data-award-state={state} aria-hidden>
      <Emblem stroke={1.85} />
      <span><Mark stroke={2.2} /></span>
    </span>
  )
}
