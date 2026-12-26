type CapacitorGlobal = {
  Capacitor?: {
    isNativePlatform?: () => boolean
    getPlatform?: () => string
  }
}

export function isNative() {
  return Boolean((globalThis as CapacitorGlobal).Capacitor?.isNativePlatform?.())
}

export function isAndroid() {
  return (globalThis as CapacitorGlobal).Capacitor?.getPlatform?.() === 'android'
}
