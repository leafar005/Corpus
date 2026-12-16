import { useId, type CSSProperties } from 'react'
import {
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
  const id = useId()
  const Icon = emblems[slug]?.[0] ?? IconRosette
  const metal =
    earned === 0
      ? ['#d2dee9', '#768298', '#4b5669']
      : earned === total
        ? ['#fff8c7', '#ffcf54', '#a45014']
        : earned * 2 >= total
          ? ['#f9ffff', '#cee2fa', '#657d99']
          : ['#ffe2ae', '#ef995a', '#903e28']
  const fill = 'url(#' + id + ')'
  return (
    <div className={s.medal} data-saga={slug} aria-hidden>
      <svg viewBox="0 0 96 96" fill={fill}>
        <defs>
          <linearGradient id={id} x2="1" y2=".38">
            <stop stopColor={metal[2]} />
            <stop offset=".32" stopColor={metal[0]} />
            <stop offset=".67" stopColor={metal[1]} />
            <stop offset="1" stopColor={metal[2]} />
          </linearGradient>
        </defs>
        <path
          d="M25 19H6Q7 48 35 50M71 19H90Q89 48 61 50"
          fill="none"
          stroke={fill}
          strokeLinejoin="round"
          strokeWidth="6"
        />
        <path d="M44 56H52L55 72L67 77V82H29V77L41 72Z" />
        <path d="M20 12H76C75 48 64 62 48 66C32 62 21 48 20 12Z" />
        <rect x="17" y="8" width="62" height="7" rx="3.5" />
        <path fill="#fff" opacity=".5" d="M22 9H73L70 10.5H22Z" />
        <rect x="25" y="79" width="46" height="9" rx="3" fill="#263045" stroke={metal[1]} strokeWidth="2" />
        <path fill="var(--saga)" d="M36 82H60V85H36Z" />
        <circle cx="48" cy="37" r="20" fill="#151a29" stroke={metal[0]} strokeWidth="2" />
        <circle cx="48" cy="37" r="17" fill="var(--saga)" fillOpacity=".15" />
        <Icon x={35} y={24} size={26} color="var(--saga)" stroke={2.2} />
      </svg>
    </div>
  )
}
