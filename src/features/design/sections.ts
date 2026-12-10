export const guideSections = [
  { slug: 'fundamentos', label: 'Fundamentos', load: async () => ({ Component: (await import('./Foundations')).Foundations }) },
  { slug: 'botones', label: 'Botones', load: async () => ({ Component: (await import('./Controls')).Buttons }) },
  { slug: 'inputs', label: 'Campos', load: async () => ({ Component: (await import('./Controls')).Inputs }) },
  { slug: 'seleccion', label: 'Selección', load: async () => ({ Component: (await import('./Controls')).Selection }) },
  { slug: 'navegacion', label: 'Navegación', load: async () => ({ Component: (await import('./Navigation')).Navigation }) },
  { slug: 'feedback', label: 'Feedback', load: async () => ({ Component: (await import('./Feedback')).Feedback }) },
  { slug: 'superficies', label: 'Superficies', load: async () => ({ Component: (await import('./Surfaces')).Surfaces }) },
] as const
