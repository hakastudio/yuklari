import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'id.biz.yuklari',
  appName: 'Yuklari',
  webDir: 'dist',
  backgroundColor: '#070A12',
  android: {
    allowMixedContent: false,
    backgroundColor: '#070A12',
    adjustMarginsForEdgeToEdge: 'force',
    webContentsDebuggingEnabled: false,
  },
  server: {
    androidScheme: 'https',
    allowNavigation: [],
  },
};

export default config;
