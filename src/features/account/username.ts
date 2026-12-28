export const validUsername = (name: string) => /^[a-zA-Z0-9_.-]{3,30}$/.test(name.trim())
export const usernameHint = 'Usa de 3 a 30 letras, números, puntos, guiones o guiones bajos.'
