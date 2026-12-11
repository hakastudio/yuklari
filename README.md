# yuklari

Platform web app (PWA) dan aplikasi Android untuk komunitas **Road Running**, **Trail Running**, dan **Trekking Gunung** di Indonesia.

Website resmi: [yuklari.biz.id](https://yuklari.biz.id)

---

## Fitur & 10 Perangkat Olahraga Terpadu

1. **Database GPX Nusantara**
   - Koleksi rute real berbasis jaringan jalan dan jalur pendakian OpenStreetMap / OSRM (Bandar Lampung, Jakarta GBK, Bandung Dago/Tahura, Yogyakarta UGM, Bukit Tunggul, Gunung Butak, Gunung Merbabu, dan Gunung Rinjani).
   - Dilengkapi pratinjau peta asli, grafik profil elevasi, filter disiplin (`ROAD` / `TRAIL` / `TREK`), pengurutan jarak terdekat GPS, unggah `.GPX`, serta unduh GPX siap pakai ke jam tangan GPS.
2. **Buat Rute Lari & Trekking Nusantara**
   - Pembuat rute berbasis koordinat WGS84 dengan zona referensi kota, stadion, kampus, dan gunung se-Indonesia (Sumatera, Jawa, Bali & Nusa Tenggara, Kalimantan, Sulawesi, Maluku & Papua).
   - Mendukung tombol **Ikuti Jalan Peta Asli (OSM)** agar waypoint menempel langsung ke belokan jalan peta sebenarnya, penanda POI (`WS`, `POS`, `AIR`, `TOP`), dan ekspor `.GPX`.
3. **Animasi Peta 3D, Karakter Chibi & Audio Video (.MP4 / .WebM)**
   - Studio pembuat video perjalanan olahraga di atas peta jalan OSM, peta kontur pegunungan (CyclOSM Topo / World Topo), citra satelit 3D Earth, atau peta malam bebas watermark.
   - Pilihan kamera **3D Miring Diagonal** & **3D Lurus Ikuti Jalan**, tata letak aman untuk **Story 9:16** (Instagram Story, TikTok, WhatsApp Status), serta karakter animasi **3D Chibi** (pelari, pesepeda helm toska, skuter, pendaki trail, motor touring, mobil 4WD).
   - Mendukung impor file Strava (`.GPX`, `.TCX`, `.GeoJSON`), Strava Polyline, rekaman **Live GPS**, musik stereo bawaan atau unggah lagu sendiri (`.MP3` / `.WAV` / `.M4A`), hingga ekspor **480p - 1440p 2K** dengan audio AAC/Opus.
4. **Running Calculator**: Kalkulator Pace Road Run, Split 400m/KM, Prediksi Waktu Riegel, Trail **GAP** (Grade Adjusted Pace), Rumus Naismith, dan Zona Detak Jantung Karvonen.
5. **Buat Program Lari**: Generator program latihan periodisasi multi-minggu (5K s/d Full Marathon, Trail, dan persiapan Trekking) yang dapat dikirim langsung ke kalender.
6. **Smart Mileage Builder**: Perencana progresi jarak dan elevasi mingguan aman dengan siklus minggu pemulihan (*deload*).
7. **Form Analisis**: Evaluasi panjang langkah (*stride length*), rasio tinggi badan, cadence sasaran, dan rekomendasi teknik lari/trekking.
8. **Running Calendar Pro**: Agenda latihan bulanan lokal lengkap dengan ekspor file kalender `.ICS`.
9. **Coach Trackmaster**: Kalkulator target split lintasan 400m + stopwatch pencatat repetisi langsung.
10. **Race Master**: Strategi checkpoint, estimasi jam tiba per pos, status aman *Cut-Off Time* (COT), dan rencana nutrisi.

---

## Teknologi

- **Frontend**: React 18, TypeScript, Vite 5
- **Video & Audio Engine**: HTML5 Canvas 2D/2.5D, WebCodecs (`VideoEncoder` / `AudioEncoder`), `mp4-muxer` (H.264 + AAC/Opus), Web Audio API
- **Peta & Rute**: OpenStreetMap Tiles, CyclOSM Topo, Esri World Topo / Imagery, OSRM Foot Routing
- **PWA & Hosting**: Service Worker (`public/sw.js`), Web Manifest (`public/manifest.webmanifest`), Cloudflare Workers Static Assets (`wrangler.jsonc`)
- **Android Native**: Capacitor 7 (`id.biz.yuklari`, proyek native lengkap di folder `android/`)

---

## Menjalankan Pengembangan Web Lokal

### Menggunakan Deno (direkomendasikan)

```bash
deno install --node-modules-dir=auto
deno task dev
```

Build produksi:

```bash
deno task build
```

### Menggunakan Node.js / npm

```bash
npm install
npm run dev
npm run build
```

---

## Build Aplikasi Android & File .APK

Proyek ini sudah dikonfigurasi menggunakan **Capacitor Android** pada direktori `android/` (ID Paket: `id.biz.yuklari`) dengan dukungan izin sensor GPS (`ACCESS_FINE_LOCATION` & `ACCESS_COARSE_LOCATION`), akses jaringan peta, ikon peluncur gelap yuklari, serta splash screen `#070A12`.

### Prasyarat Kompilasi APK

- **Java JDK 17 atau JDK 21**
- **Android Studio** atau **Android SDK (Command-line Tools)** dengan `ANDROID_HOME` terkonfigurasi

### Opsi 1: Lewat Skrip PowerShell (Windows)

```powershell
# Membangun dist/, menyinkronkan ke Capacitor Android, dan mengompilasi release-apk/yuklari-debug.apk
.\scripts\build-apk.ps1 -Variant debug
```

Untuk varian rilis (`app-release-unsigned.apk`):

```powershell
.\scripts\build-apk.ps1 -Variant release
```

### Opsi 2: Lewat Android Studio (GUI)

1. Bangun aset web terbaru dan sinkronkan ke proyek Android:
   ```bash
   deno task build
   deno run -A npm:@capacitor/cli sync android
   ```
   *(Atau `npm run cap:sync` jika memakai Node.js)*
2. Buka folder `android/` di **Android Studio** (`npm run cap:open`).
3. Tunggu sinkronisasi Gradle selesai, lalu pilih menu **Build > Build Bundle(s) / APK(s) > Build APK(s)**.
4. File `.apk` siap instal berada di `android/app/build/outputs/apk/debug/app-debug.apk`.

### Opsi 3: Lewat Gradle CLI Langsung

```bash
deno task build
deno run -A npm:@capacitor/cli sync android
cd android
./gradlew assembleDebug
```

---

## Deploy Web ke Cloudflare Workers

Konfigurasi aset statis sudah tersedia di `wrangler.jsonc`:

```bash
npm run build
npx wrangler deploy
```

Atau hubungkan repositori GitHub `hakastudio/yuklari` ke **Cloudflare Workers Builds** dengan konfigurasi:
- **Build command**: `npm run build`
- **Deploy command**: `npx wrangler deploy`
- **Output / Assets directory**: `./dist`

---

## Struktur Direktori

```text
yuklari/
|-- android/                 # Proyek native Android Gradle (Capacitor)
|-- public/                  # Ikon PWA, Service Worker, latar kontur SVG, logo resmi
|-- scripts/
|   |-- build-apk.ps1        # Skrip otomatis build dist + sync + compile APK
|-- src/
|   |-- components/          # Seluruh 10 tools & halaman informasi situs
|   |-- data/                # Database GPX real & zona koordinat Nusantara
|   |-- utils/               # Engine peta 2.5D, audio stereo, aktor 3D Chibi, muxer MP4
|-- capacitor.config.ts      # Konfigurasi Capacitor Android (id.biz.yuklari)
|-- package.json
|-- wrangler.jsonc           # Konfigurasi deploy Cloudflare Workers Static Assets
```
