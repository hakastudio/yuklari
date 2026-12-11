package id.biz.yuklari;

import android.annotation.SuppressLint;
import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.provider.MediaStore;
import android.util.Base64;
import android.view.View;
import android.webkit.JavascriptInterface;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.widget.Toast;

import androidx.activity.OnBackPressedCallback;
import androidx.core.content.FileProvider;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsControllerCompat;

import com.getcapacitor.BridgeActivity;

import java.io.File;
import java.io.FileOutputStream;
import java.io.OutputStream;

public class MainActivity extends BridgeActivity {
    private static final int MAX_EXPORT_BYTES = 120 * 1024 * 1024;
    private OnBackPressedCallback backCallback;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        configureSystemBars();
        configureWebViewSecurityAndUi();
        configureBackNavigation();
    }

    private void configureSystemBars() {
        WindowCompat.setDecorFitsSystemWindows(getWindow(), false);
        getWindow().setStatusBarColor(Color.parseColor("#070A12"));
        getWindow().setNavigationBarColor(Color.parseColor("#070A12"));

        WindowInsetsControllerCompat controller =
                WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView());
        if (controller != null) {
            controller.setAppearanceLightStatusBars(false);
            controller.setAppearanceLightNavigationBars(false);
        }
    }

    @SuppressLint("SetJavaScriptEnabled")
    @SuppressWarnings("deprecation")
    private void configureWebViewSecurityAndUi() {
        if (getBridge() == null || getBridge().getWebView() == null) {
            return;
        }
        WebView webView = getBridge().getWebView();
        webView.setBackgroundColor(Color.parseColor("#070A12"));
        webView.setOverScrollMode(View.OVER_SCROLL_NEVER);
        webView.setHorizontalScrollBarEnabled(false);

        WebSettings settings = webView.getSettings();
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(true);
        settings.setAllowFileAccessFromFileURLs(false);
        settings.setAllowUniversalAccessFromFileURLs(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        settings.setGeolocationEnabled(true);

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            settings.setSafeBrowsingEnabled(true);
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            settings.setAlgorithmicDarkeningAllowed(false);
        } else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            settings.setForceDark(WebSettings.FORCE_DARK_OFF);
        }

        webView.addJavascriptInterface(new YuklariAndroidBridge(), "YuklariAndroidBridge");
    }

    private void configureBackNavigation() {
        backCallback = new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                if (getBridge() == null || getBridge().getWebView() == null) {
                    setEnabled(false);
                    getOnBackPressedDispatcher().onBackPressed();
                    return;
                }
                getBridge().getWebView().evaluateJavascript(
                        "(function(){return window.__yuklariHandleAndroidBack ? window.__yuklariHandleAndroidBack() : 'exit';})();",
                        value -> {
                            if (value == null || value.contains("exit")) {
                                setEnabled(false);
                                getOnBackPressedDispatcher().onBackPressed();
                                setEnabled(true);
                            }
                        }
                );
            }
        };
        getOnBackPressedDispatcher().addCallback(this, backCallback);
    }

    public final class YuklariAndroidBridge {
        @JavascriptInterface
        public boolean isNativeAndroid() {
            return true;
        }

        @JavascriptInterface
        public boolean saveFileFromBase64(String rawFilename, String rawMimeType, String base64Payload) {
            if (base64Payload == null || base64Payload.isEmpty()) {
                return false;
            }
            String safeName = sanitizeFilename(rawFilename);
            String mimeType = sanitizeMimeType(rawMimeType);

            byte[] data;
            try {
                data = Base64.decode(base64Payload, Base64.DEFAULT);
            } catch (IllegalArgumentException ex) {
                return false;
            }

            if (data.length == 0 || data.length > MAX_EXPORT_BYTES) {
                return false;
            }

            try {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    ContentResolver resolver = getContentResolver();
                    ContentValues values = new ContentValues();
                    values.put(MediaStore.Downloads.DISPLAY_NAME, safeName);
                    values.put(MediaStore.Downloads.MIME_TYPE, mimeType);
                    values.put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS + "/Yuklari");
                    values.put(MediaStore.Downloads.IS_PENDING, 1);

                    Uri collection = MediaStore.Downloads.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY);
                    Uri itemUri = resolver.insert(collection, values);
                    if (itemUri != null) {
                        try (OutputStream out = resolver.openOutputStream(itemUri)) {
                            if (out != null) {
                                out.write(data);
                            }
                        }
                        values.clear();
                        values.put(MediaStore.Downloads.IS_PENDING, 0);
                        resolver.update(itemUri, values, null, null);
                        showToast("Tersimpan ke Download/Yuklari/" + safeName);
                        return true;
                    }
                }

                File exportsDir = new File(getCacheDir(), "exports");
                if (!exportsDir.exists() && !exportsDir.mkdirs()) {
                    return false;
                }
                File outFile = new File(exportsDir, safeName);
                try (FileOutputStream fos = new FileOutputStream(outFile)) {
                    fos.write(data);
                }
                Uri contentUri = FileProvider.getUriForFile(
                        MainActivity.this,
                        getPackageName() + ".fileprovider",
                        outFile
                );
                Intent shareIntent = new Intent(Intent.ACTION_SEND);
                shareIntent.setType(mimeType);
                shareIntent.putExtra(Intent.EXTRA_STREAM, contentUri);
                shareIntent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                runOnUiThread(() -> startActivity(Intent.createChooser(shareIntent, "Simpan atau Bagikan " + safeName)));
                return true;
            } catch (Exception ex) {
                showToast("Gagal menyimpan file di perangkat.");
                return false;
            }
        }

        private void showToast(String message) {
            runOnUiThread(() -> Toast.makeText(MainActivity.this, message, Toast.LENGTH_LONG).show());
        }

        private String sanitizeFilename(String input) {
            if (input == null || input.trim().isEmpty()) {
                return "yuklari-export.bin";
            }
            String cleaned = input.trim().replaceAll("[^a-zA-Z0-9._-]", "_");
            if (cleaned.startsWith(".")) {
                cleaned = "yuklari" + cleaned;
            }
            return cleaned.length() > 96 ? cleaned.substring(cleaned.length() - 96) : cleaned;
        }

        private String sanitizeMimeType(String input) {
            if (input == null || input.trim().isEmpty() || input.length() > 80) {
                return "application/octet-stream";
            }
            int semi = input.indexOf(';');
            String clean = (semi >= 0 ? input.substring(0, semi) : input).trim();
            return clean.contains("/") ? clean : "application/octet-stream";
        }
    }
}
