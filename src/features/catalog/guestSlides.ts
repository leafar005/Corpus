import firstWide from './cyberpunk-wide.webp'

const assets = import.meta.glob<string>(
  ['../../../assets/guest_showcase/*.jpg', '!../../../assets/guest_showcase/cyberpunk01.jpg'],
  { eager: true, import: 'default', query: '?url' },
)

export const guestExtraSlides = ['01', '02', '03']
  .flatMap((index) =>
    ['cyberpunk', 'rdr2', 'eldenring', 'tlou2', 'ghostoftsushima', 'deathstranding', 'godofwar'].map(
      (name) =>
        name === 'cyberpunk' && index === '01'
          ? firstWide
          : assets['../../../assets/guest_showcase/' + name + index + '.jpg'],
    ),
  )
  .filter((url): url is string => Boolean(url))
