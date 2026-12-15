import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.threekingdoms.offense',
  appName: '三國破陣錄',
  webDir: 'dist',
  backgroundColor: '#1b130c',
  server: {
    androidScheme: 'https',
  },
  android: {
    backgroundColor: '#1b130c',
    allowMixedContent: true,
  },
  ios: {
    contentInset: 'always',
  },
};

export default config;
