declare global {
  interface Window {
    YuklariAndroidBridge?: {
      isNativeAndroid?: () => boolean;
      saveFileFromBase64?: (
        filename: string,
        mimeType: string,
        base64Payload: string
      ) => boolean;
    };
    Capacitor?: {
      isNativePlatform?: () => boolean;
    };
    __yuklariHandleAndroidBack?: () => 'handled' | 'exit';
  }
}

function triggerAnchorDownload(href: string, filename: string): void {
  const a = document.createElement('a');
  a.href = href;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Gagal membaca file unduhan.'));
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const commaIdx = result.indexOf(',');
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.readAsDataURL(blob);
  });
}

/**
 * Menyelaraskan unduhan file di browser web maupun APK Android (Capacitor WebView).
 */
export async function downloadBlobFile(
  blob: Blob,
  filename: string
): Promise<void> {
  const bridge = window.YuklariAndroidBridge;
  if (bridge?.isNativeAndroid?.() && bridge.saveFileFromBase64) {
    const base64 = await blobToBase64(blob);
    const saved = bridge.saveFileFromBase64(
      filename,
      blob.type || 'application/octet-stream',
      base64
    );
    if (saved) return;
  }

  const url = URL.createObjectURL(blob);
  triggerAnchorDownload(url, filename);
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export function downloadDataUrlFile(dataUrl: string, filename: string): void {
  const bridge = window.YuklariAndroidBridge;
  if (bridge?.isNativeAndroid?.() && bridge.saveFileFromBase64) {
    const commaIdx = dataUrl.indexOf(',');
    if (commaIdx > 0) {
      const header = dataUrl.slice(0, commaIdx);
      const mimeMatch = /^data:([^;]+)/.exec(header);
      const mime = mimeMatch ? mimeMatch[1] : 'image/png';
      const base64 = dataUrl.slice(commaIdx + 1);
      if (bridge.saveFileFromBase64(filename, mime, base64)) {
        return;
      }
    }
  }
  triggerAnchorDownload(dataUrl, filename);
}
