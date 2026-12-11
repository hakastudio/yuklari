import React from 'react';
import ReactDOM from 'react-dom/client';
import { App } from './App';
import './styles.css';

const isNativeAndroidApp =
  typeof window !== 'undefined' &&
  Boolean(
    window.YuklariAndroidBridge?.isNativeAndroid?.() ||
      window.Capacitor?.isNativePlatform?.()
  );

if (typeof document !== 'undefined' && isNativeAndroidApp) {
  document.documentElement.classList.add('is-native-apk');
}

if ('serviceWorker' in navigator && !isNativeAndroidApp) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {
      // Service worker registration skipped if blocked by browser policy
    });
  });
}

ReactDOM.createRoot(document.getElementById('root') as HTMLElement).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
