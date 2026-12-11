import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'id.biz.yuklari',
  appName: 'yuklari',
  webDir: 'dist',
  backgroundColor: '#070A12',
  android: {
    allowMixedContent: false,
    backgroundColor: '#070A12',
  },
  server: {
    androidScheme: 'https',
  },
};

export default config;
