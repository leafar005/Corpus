import type { CapacitorConfig } from '@capacitor/cli'

const config: CapacitorConfig = {
  appId: 'com.rafaelcasado.corpus.corpus',
  appName: 'Corpus',
  webDir: 'dist',
  loggingBehavior: 'none',
  server: { androidScheme: 'https', hostname: 'localhost' },
  android: { allowMixedContent: false, webContentsDebuggingEnabled: false },
  plugins: {
    SystemBars: { insetsHandling: 'native' },
    PushNotifications: { presentationOptions: [] },
    LocalNotifications: { smallIcon: 'ic_notification', iconColor: '#7E57C2' },
  },
}
export default config
