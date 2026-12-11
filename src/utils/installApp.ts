import { useEffect, useState } from 'react';

export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

const APK_RELEASE_BASE =
  'https://github.com/hakastudio/yuklari/releases/download/v1.1.0';

export const ANDROID_APK_DOWNLOADS = {
  releasePage: 'https://github.com/hakastudio/yuklari/releases/tag/v1.1.0',
  arm64: `${APK_RELEASE_BASE}/yuklari-v1.1.0-arm64-v8a.apk`,
  armeabi: `${APK_RELEASE_BASE}/yuklari-v1.1.0-armeabi-v7a.apk`,
  universal: `${APK_RELEASE_BASE}/yuklari-v1.1.0-universal.apk`,
};

export function isNativeOrStandaloneApp(): boolean {
  if (typeof window === 'undefined') return false;
  const standalone =
    window.matchMedia?.('(display-mode: standalone)').matches ||
    (window.navigator as { standalone?: boolean }).standalone === true;
  return Boolean(
    window.YuklariAndroidBridge?.isNativeAndroid?.() ||
      window.Capacitor?.isNativePlatform?.() ||
      standalone
  );
}

export function isMobileBrowserDevice(): boolean {
  if (typeof window === 'undefined') return true;
  const narrowViewport =
    window.matchMedia?.('(max-width: 1079px)').matches ?? false;
  const mobileUa = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(
    window.navigator.userAgent || ''
  );
  return narrowViewport || mobileUa;
}

export function useDesktopWebsiteInstall() {
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [canShowDesktopInstall, setCanShowDesktopInstall] = useState<boolean>(
    () => !isNativeOrStandaloneApp() && !isMobileBrowserDevice()
  );

  useEffect(() => {
    const updateVisibility = () => {
      setCanShowDesktopInstall(
        !isNativeOrStandaloneApp() && !isMobileBrowserDevice()
      );
    };

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
      updateVisibility();
    };

    const onAppInstalled = () => {
      setDeferredPrompt(null);
      setCanShowDesktopInstall(false);
    };

    const mediaQuery = window.matchMedia?.('(max-width: 1079px)');
    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onAppInstalled);
    mediaQuery?.addEventListener('change', updateVisibility);

    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onAppInstalled);
      mediaQuery?.removeEventListener('change', updateVisibility);
    };
  }, []);

  const triggerPwaInstall = async (): Promise<'accepted' | 'dismissed' | 'unavailable'> => {
    if (!deferredPrompt) return 'unavailable';
    await deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === 'accepted') {
      setDeferredPrompt(null);
    }
    return outcome;
  };

  return {
    canShowDesktopInstall,
    hasPwaPrompt: Boolean(deferredPrompt),
    triggerPwaInstall,
  };
}
