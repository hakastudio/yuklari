# R8 / ProGuard hardening for Play Store release builds
-keepattributes *Annotation*,Signature,InnerClasses,EnclosingMethod

# Keep Capacitor bridge interfaces & JS bridge methods
-keepclassmembers class id.biz.yuklari.MainActivity$YuklariAndroidBridge {
    @android.webkit.JavascriptInterface <methods>;
}
-keepclassmembers class * {
    @com.getcapacitor.PluginMethod <methods>;
}
-keep class com.getcapacitor.** { *; }

# Strip verbose debug logging in release APK/AAB
-assumenosideeffects class android.util.Log {
    public static boolean isLoggable(java.lang.String, int);
    public static int v(...);
    public static int d(...);
    public static int i(...);
}
