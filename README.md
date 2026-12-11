<div align="center">

<h1>yuklari</h1>

<p><strong>Aplikasi Android &amp; Web PWA untuk komunitas Road Running, Trail Running, dan Trekking Gunung Nusantara, lengkap dengan Animasi Rute Peta 3D + Audio MP4 serta 10 Perangkat Pelatihan langsung di HP!</strong></p>

<p>
  <a href="https://github.com/hakastudio/yuklari/releases">
    <img src="https://img.shields.io/badge/DOWNLOAD%20APK-v1.1.0-B8FF00?style=for-the-badge&labelColor=111625" alt="Download APK v1.1.0" />
  </a>
  <img src="https://img.shields.io/badge/ANDROID-6.0%2B%20(API%2023%2B%20|%20SDK%2035)-22E5B6?style=for-the-badge&labelColor=111625" alt="Android 6.0+ SDK 35" />
  <img src="https://img.shields.io/badge/SIGNING-APK%20v1%2Fv2%2Fv3%20%2B%20AAB-38BDF8?style=for-the-badge&labelColor=111625" alt="APK v1 v2 v3 dan AAB" />
</p>

<table>
  <tr>
    <td align="center" width="33%">
      <img src="docs/showcase-1.png" alt="Animasi Rute Peta 3D dan Audio Yuklari" width="260" /><br />
      <sub><strong>Animasi Rute Peta 3D &amp; Audio</strong></sub>
    </td>
    <td align="center" width="33%">
      <img src="docs/showcase-2.png" alt="Karakter 3D Chibi, Peta Asli dan MP4 Stereo" width="260" /><br />
      <sub><strong>3D Chibi, Peta Asli &amp; MP4 Stereo</strong></sub>
    </td>
    <td align="center" width="33%">
      <img src="docs/showcase-3.png" alt="10 Perangkat Lari, Trail dan Gunung" width="260" /><br />
      <sub><strong>10 Perangkat Lari &amp; Gunung</strong></sub>
    </td>
  </tr>
</table>

</div>

---

## Download APK & Play Store AAB

Unduh versi terbaru `v1.1.0` langsung dari halaman [GitHub Releases](https://github.com/hakastudio/yuklari/releases/tag/v1.1.0):

- `arm64-v8a` (`yuklari-v1.1.0-arm64-v8a.apk`, ~1.2 MB) | Direkomendasikan untuk mayoritas HP Android 64-bit modern
- `armeabi-v7a` (`yuklari-v1.1.0-armeabi-v7a.apk`, ~1.2 MB) | Untuk HP Android 32-bit / perangkat lawas
- `universal` (`yuklari-v1.1.0-universal.apk`, ~1.2 MB) | Kompatibel untuk semua arsitektur perangkat
- `playstore-aab` (`yuklari-v1.1.0-playstore.aab`, ~1.6 MB) | Bundel Android App Bundle bertanda tangan untuk unggah ke Google Play Console

### Peningkatan Keamanan & Tampilan Android (`v1.1.0`)

- **Kompatibel Android 15 (Target SDK 35) & Notch Safe-Area**: Penyesuaian margin `edge-to-edge` otomatis, tema gelap terkunci (`#070A12`), penonaktifan *Force Dark* otomatis OEM agar warna tetap akurat, serta dukungan tombol Back fisik/gestur untuk menutup modal dan kembali halaman.
- **Standar Keamanan Play Protect & Play Store**: `usesCleartextTraffic="false"` dengan `network_security_config.xml` ketat HTTPS-only (`certificates src="system"`), `allowBackup="false"` dengan aturan `dataExtractionRules`, R8 code minification & resource shrinking aktif, WebView aman (`allowFileAccess=false`, Safe Browsing aktif, zero mixed content, `webContentsDebuggingEnabled=false`), FileProvider terbatas ke direktori ekspor khusus, serta penandatanganan APK Signature Scheme **v1, v2, dan v3** plus **`.aab`**.
- **Ekspor File Native Android**: Unduhan `.GPX`, video `.MP4/.WebM`, poster `.PNG`, `.CSV`, dan kalender `.ICS` tersimpan langsung ke `Download/Yuklari` (Android 10+) tanpa izin penyimpanan berisiko.

Atau akses langsung versi Web App (PWA) di [yuklari.biz.id](https://yuklari.biz.id).

---

## 10 Perangkat Olahraga Terpadu

1. **Database GPX Nusantara**: Koleksi rute real OpenStreetMap / OSRM untuk kota, stadion, kampus, trail, dan puncak gunung (Bandar Lampung, Jakarta GBK, Bandung Dago/Tahura, Yogyakarta UGM, Bukit Tunggul, Gunung Butak, Gunung Merbabu, dan Gunung Rinjani) lengkap dengan pratinjau peta asli, profil elevasi, serta ekspor `.GPX`.
2. **Buat Rute Lari & Trekking Nusantara**: Arsitek koordinat WGS84 dengan referensi zona kota/gunung seluruh Indonesia dan tombol **Ikuti Jalan Peta Asli (OSM)**.
3. **Animasi Peta 3D, Karakter Chibi & Audio Video (.MP4 / .WebM)**:
   - Peta latar OpenStreetMap, Esri World Topo, OpenTopoMap, Citra Satelit 3D Earth, dan Peta Malam gelap.
   - Kamera **3D Miring Diagonal** & **3D Lurus Ikuti Jalan**, posisi HUD aman untuk **Story 9:16**, karakter **3D Chibi 360 derajat** (pelari, pesepeda helm toska, skuter, pendaki trail, motor, mobil 4WD).
   - Impor Strava `.GPX` / `.TCX` / `.GeoJSON`, Strava Polyline, rekaman **Live GPS**, musik stereo tersinkron durasi + unggah lagu sendiri, dan ekspor `480p` hingga `1440p 2K`.
4. **Running Calculator**: Kalkulator Pace Road, Split 400m/KM, Prediksi Riegel, Trail **GAP**, Rumus Naismith, dan Zona Detak Jantung Karvonen.
5. **Buat Program Lari**: Program periodisasi 5K s/d Full Marathon, Trail, dan persiapan Trekking dengan kirim otomatis ke kalender.
6. **Smart Mileage Builder**: Perencana progresi jarak dan tanjakan mingguan aman dengan minggu pemulihan (*deload*).
7. **Form Analisis**: Evaluasi panjang langkah, rasio tinggi badan, cadence sasaran, dan rekomendasi teknik.
8. **Running Calendar Pro**: Agenda latihan bulanan lokal lengkap dengan ekspor `.ICS`.
9. **Coach Trackmaster**: Target split lintasan 400m + stopwatch pencatat repetisi langsung.
10. **Race Master**: Strategi checkpoint, estimasi jam tiba tiap pos, status *Cut-Off Time* (COT), dan nutrisi.

---

## Build Sendiri Dari Sumber

### Prasyarat Web & Android APK

- **Deno 2+** (atau Node.js 20+)
- **Java OpenJDK 21** (`JAVA_HOME`)
- **Android SDK 35** (`ANDROID_HOME`)

### Menjalankan Web Lokal

```bash
deno install --node-modules-dir=auto
deno task dev
```

### Kompilasi File APK (arm64-v8a, armeabi-v7a, universal)

```powershell
.\scripts\build-apk.ps1 -Variant release
```

Hasil `.apk` siap pasang akan tersimpan otomatis ke folder `release-apk/`.

---

## Deploy Web ke Cloudflare Workers

Konfigurasi aset statis tersedia di `wrangler.jsonc`:

```bash
deno task build
deno run -A npm:wrangler deploy
```
