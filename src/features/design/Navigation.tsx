import { Section } from '../../ui/Primitives'
import { Tabs } from '../../ui/Tabs'

const panels = [
  { title: 'Info', content: 'Metadatos, plataformas, duración y enlaces del juego.' },
  { title: 'Comunidad', content: 'Reseñas, valoraciones y actividad de amigos.' },
  { title: 'Media', content: 'Capturas, vídeos y arte del juego.' },
  { title: 'Relacionados', content: 'Secuelas, expansiones y juegos de la misma saga.' },
]
export function Navigation() {
  return <Section title="Pestañas de ficha"><Tabs label="Ficha de juego" panels={panels} /></Section>
}
