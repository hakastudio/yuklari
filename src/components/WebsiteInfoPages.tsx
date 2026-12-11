import React, { useState } from 'react';
import { AppViewId } from '../types';

/* ==================== 1. TENTANG YUKLARI ==================== */
interface TentangPageProps {
  onNavigate: (view: AppViewId) => void;
}

export const TentangPage: React.FC<TentangPageProps> = ({ onNavigate }) => {
  return (
    <section aria-labelledby="tentang-heading" className="prose-layout">
      <div className="page-header" style={{ marginBottom: '4px' }}>
        <div>
          <h1 id="tentang-heading" className="page-title">
            Tentang Yuklari
          </h1>
          <p className="page-desc">
            Suite alat olahraga luar ruang berbasis web untuk pelari jalan raya,
            pelari lintas alam (trail), pesepeda, dan pendaki gunung di
            Indonesia.
          </p>
        </div>
      </div>

      <div className="prose-split-main">
        <article className="prose-card">
          <h2>Metode &amp; Rumus Teknis di Balik Layar</h2>
          <ul>
            <li>
              <strong>Kalkulasi Jarak &amp; Elevasi GPX:</strong> Menghitung
              jarak permukaan bumi menggunakan rumus Haversine (radius bumi 6.371
              km) di atas koordinat WGS84, dengan pengelompokan akumulasi
              tanjakan (<code className="mono">+m</code>) dan turunan (
              <code className="mono">-m</code>) serta dukungan tag waypoint{' '}
              <code className="mono">&lt;wpt&gt;</code>.
            </li>
            <li>
              <strong>Trail Grade Adjusted Pace (GAP):</strong> Mengonversi pace
              aktual di medan menanjak atau menurun ke pace setara permukaan datar
              dengan mempertimbangkan persentase gradien serta faktor kekasaran
              permukaan tanah, akar, dan batuan.
            </li>
            <li>
              <strong>Estimasi Pendakian Gunung:</strong> Menggunakan dasar
              perhitungan Naismith yang dikombinasikan dengan penyesuaian berat
              carrier, rasio istirahat terjadwal, serta koreksi ketinggian di atas
              2.400 mdpl.
            </li>
            <li>
              <strong>Zona Detak Jantung &amp; Prediksi Lomba:</strong> Menghitung
              lima zona latihan berbasis Heart Rate Reserve (metode Karvonen) dan
              ekuivalensi jarak lomba dengan formula eksponen kelelahan Riegel.
            </li>
            <li>
              <strong>Studio Video Animasi .MP4 &amp; .WebM:</strong> Menggunakan
              WebCodecs <code className="mono">VideoEncoder</code> dan{' '}
              <code className="mono">mp4-muxer</code> untuk menyusun file video
              H.264 langsung di browser perangkat pengguna dengan interpolasi
              600 sub-frame dan trek audio stereo sintetis.
            </li>
          </ul>
        </article>

        <div className="prose-stack">
          <article className="prose-card">
            <h2>Mengapa Yuklari Dibangun</h2>
            <p>
              Pelari dan pendaki di Indonesia sering harus membuka banyak aplikasi
              berbeda hanya untuk menyiapkan satu sesi latihan atau pendakian: satu
              situs untuk menggambar jalur GPX, kalkulator terpisah untuk menghitung
              waktu tanjakan gunung, spreadsheet untuk Cut-Off Time pos logistik,
              serta aplikasi berbayar terpisah untuk membuat video animasi rute
              Strava.
            </p>
            <p>
              Yuklari menyatukan sepuluh alat tersebut dalam satu antarmuka
              bertema gelap kontras tinggi untuk persiapan subuh maupun pembacaan
              jalur GPX di lapangan, serta mendukung instalasi PWA dan aplikasi
              Android APK offline.
            </p>
          </article>

          <article className="prose-card">
            <h2>Cakupan Wilayah Nusantara</h2>
            <p>
              Pembuat rute Yuklari menyediakan 66+ titik referensi perkotaan,
              kampus, stadion, perbukitan trail, dan jalur gunung dari Aceh hingga
              Papua. Cakupan Sumatera dan Jawa diperdalam secara khusus, termasuk
              14 kawasan di Lampung seperti Stadion Sumpah Pemuda PKOR Way Halim,
              Kampus Unila, Kampus ITERA, UIN Raden Intan, CFD Tugu Adipura hingga
              Stadion Pahoman, Tahura Wan Abdul Rachman, serta gunung-gunung seperti
              Rajabasa, Tanggamus, Seminung, dan Pesagi.
            </p>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', paddingTop: '6px' }}>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => onNavigate('buat-rute')}
              >
                Buka Buat Rute Nusantara
              </button>
              <button
                type="button"
                className="btn"
                onClick={() => onNavigate('legal-keselamatan')}
              >
                Baca Penafian Keselamatan
              </button>
            </div>
          </article>
        </div>
      </div>
    </section>
  );
};

/* ==================== 2. PANDUAN & FAQ ==================== */
interface PanduanPageProps {
  onNavigate: (view: AppViewId) => void;
}

const FAQ_ITEMS: Array<{ q: string; a: string }> = [
  {
    q: 'Bagaimana cara mengubah aktivitas lari atau sepeda dari Strava menjadi video animasi .MP4?',
    a: 'Buka aktivitas Anda di Strava Web, klik menu titik tiga (...) di sebelah kiri, lalu pilih Export GPX atau Export Original (.tcx). Setelah itu masuk ke menu Animasi Lari (GPS/Strava) di Yuklari, buka tab File Strava / Jam, unggah file tersebut, pilih ikon bergerak (Pelari, Pendaki, Sepeda, Motor, atau Mobil), atur ukuran video seperti 1080p Full HD rasio 9:16, lalu tekan tombol Buat & Unduh Video .MP4.',
  },
  {
    q: 'Jika tidak ada file .GPX dari Strava, apakah saya tetap bisa membuat animasi?',
    a: 'Bisa. Anda memiliki tiga cara lain: (1) gunakan tab Polyline Strava untuk menempelkan string summary_polyline atau JSON aktivitas Strava, (2) pilih rute siap pakai dari Database Yuklari (termasuk Stadion Sumpah Pemuda PKOR, Unila, ITERA, Bandung, hingga Gunung Butak), atau (3) gunakan tab Live GPS untuk merekam jalur saat berlari langsung lewat browser ponsel.',
  },
  {
    q: 'Ukuran video mana yang sebaiknya dipilih untuk WhatsApp dibandingkan Instagram Reels atau TikTok?',
    a: 'Untuk dibagikan cepat ke grup WhatsApp agar ukuran file ringan, pilih 480p SD atau 720p HD. Untuk kualitas paling tajam di Instagram Reels, TikTok, atau YouTube Shorts, pilih rasio 9:16 Vertikal dengan resolusi 1080p Full HD atau 1440p 2K QHD.',
  },
  {
    q: 'Bagaimana cara memasukkan rute hasil Buat Rute Lari ke jam tangan Garmin, Coros, Suunto, atau ponsel?',
    a: 'Setelah menyusun titik jalur dan memberi tanda POI (Simpang, Water Station, Pos Pendakian, Mata Air, atau Puncak) di menu Buat Rute Lari, klik Unduh File .GPX. File tersebut menggunakan standar GPX 1.1 dengan tag <trkpt> dan <wpt> yang dapat langsung diimpor ke Garmin Connect, aplikasi Coros, Suunto App, Strava Routes, maupun aplikasi peta offline gunung seperti OsmAnd atau Gaia GPS.',
  },
  {
    q: 'Apakah data rute, kalender latihan, dan rekaman GPS saya dikirim ke server Yuklari?',
    a: 'Tidak. Seluruh pembacaan file, kalkulasi rumus olahraga, perekaman Live GPS, dan perenderan video MP4 berjalan 100% di browser perangkat Anda. Data rute tambahan dan kalender hanya disimpan secara lokal di localStorage browser Anda dan dapat dihapus kapan saja melalui halaman Kebijakan Privasi.',
  },
];

export const PanduanPage: React.FC<PanduanPageProps> = ({ onNavigate }) => {
  const [openIndex, setOpenIndex] = useState<number | null>(0);

  return (
    <section aria-labelledby="panduan-heading" className="prose-layout">
      <div className="page-header" style={{ marginBottom: '4px' }}>
        <div>
          <h1 id="panduan-heading" className="page-title">
            Panduan Penggunaan &amp; Tanya Jawab (FAQ)
          </h1>
          <p className="page-desc">
            Langkah praktis menggunakan fitur GPX, kalkulator medan, manajemen
            Cut-Off Time, dan ekspor video animasi di Yuklari.
          </p>
        </div>
      </div>

      <div className="prose-split-aside">
        <aside className="prose-stack prose-sticky-aside">
          <article className="prose-card">
            <h2>Alur Cepat Persiapan Lomba atau Pendakian</h2>
            <ol>
              <li>
                <strong>Siapkan Jalur:</strong> Cari rute di{' '}
                <strong>Database GPX</strong> atau buat rute baru pada{' '}
                <strong>Buat Rute Lari</strong> lengkap dengan titik Water Station
                dan Mata Air.
              </li>
              <li>
                <strong>Hitung Target Waktu:</strong> Gunakan{' '}
                <strong>Running Calculator</strong> untuk mencari Pace Road, GAP
                Trail, atau waktu pendakian Naismith sesuai berat carrier.
              </li>
              <li>
                <strong>Uji Batas Cut-Off Time:</strong> Kirim rute dari Database
                GPX ke <strong>Race Master</strong> untuk mengecek margin waktu tiap
                pos dan mencatat kebutuhan cairan/karbohidrat.
              </li>
              <li>
                <strong>Bagikan Hasil Lari:</strong> Unggah file rekaman ke{' '}
                <strong>Animasi Lari</strong> untuk mengekspor video{' '}
                <code className="mono">.MP4</code> dengan karakter pelari, sepeda,
                atau kendaraan.
              </li>
            </ol>
          </article>

          <article className="prose-card">
            <h2>Akses Cepat Perangkat</h2>
            <p>
              Butuh mencoba langsung setelah membaca panduan? Pilih salah satu
              perangkat utama berikut atau laporkan masukan rute komunitas.
            </p>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px' }}>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => onNavigate('animasi-lari')}
              >
                Coba Studio Animasi .MP4
              </button>
              <button
                type="button"
                className="btn"
                onClick={() => onNavigate('kontak')}
              >
                Kirim Masukan atau Usulan Rute
              </button>
            </div>
          </article>
        </aside>

        <div className="prose-stack" style={{ gap: '12px' }}>
          <h2 style={{ margin: '0 0 2px', fontSize: '1.22rem' }}>
            Pertanyaan Umum Seputar Yuklari
          </h2>
          {FAQ_ITEMS.map((item, idx) => {
            const isOpen = openIndex === idx;
            return (
              <div key={item.q} className="faq-item">
                <button
                  type="button"
                  className="faq-trigger"
                  aria-expanded={isOpen}
                  onClick={() => setOpenIndex(isOpen ? null : idx)}
                >
                  <span>{item.q}</span>
                  <span className="mono" style={{ fontSize: '0.82rem', color: 'var(--text-accent)', flexShrink: 0 }}>
                    {isOpen ? 'Tutup' : 'Buka'}
                  </span>
                </button>
                {isOpen && <div className="faq-body">{item.a}</div>}
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
};

/* ==================== 3. HALAMAN LEGAL (SYARAT, PRIVASI, KESELAMATAN) ==================== */
interface LegalPageProps {
  activeDoc: 'legal-syarat' | 'legal-privasi' | 'legal-keselamatan';
  onSelectDoc: (doc: 'legal-syarat' | 'legal-privasi' | 'legal-keselamatan') => void;
  onClearLocalData: () => void;
  onNavigate: (view: AppViewId) => void;
}

export const LegalPage: React.FC<LegalPageProps> = ({
  activeDoc,
  onSelectDoc,
  onClearLocalData,
  onNavigate,
}) => {
  const [clearedMsg, setClearedMsg] = useState<string>('');

  const handleClear = () => {
    onClearLocalData();
    setClearedMsg(
      'Seluruh data rute tambahan, jadwal kalender lokal, dan draf pesan di browser telah dihapus dan dikembalikan ke kondisi awal.'
    );
  };

  return (
    <section aria-labelledby="legal-heading" className="prose-layout">
      <div className="page-header" style={{ marginBottom: '4px' }}>
        <div>
          <h1 id="legal-heading" className="page-title">
            Informasi Legal, Privasi &amp; Keselamatan
          </h1>
          <p className="page-desc">
            Ketentuan penggunaan perangkat Yuklari, pengelolaan data lokasi GPX,
            dan batasan tanggung jawab keselamatan olahraga luar ruang.
          </p>
        </div>
      </div>

      <div
        className="segmented-row"
        role="tablist"
        aria-label="Pilih dokumen legal"
      >
        <button
          type="button"
          role="tab"
          className="seg-btn"
          aria-selected={activeDoc === 'legal-syarat'}
          onClick={() => onSelectDoc('legal-syarat')}
        >
          Syarat &amp; Ketentuan
        </button>
        <button
          type="button"
          role="tab"
          className="seg-btn"
          aria-selected={activeDoc === 'legal-privasi'}
          onClick={() => onSelectDoc('legal-privasi')}
        >
          Kebijakan Privasi &amp; Data GPS
        </button>
        <button
          type="button"
          role="tab"
          className="seg-btn"
          aria-selected={activeDoc === 'legal-keselamatan'}
          onClick={() => onSelectDoc('legal-keselamatan')}
        >
          Penafian Keselamatan &amp; Medis
        </button>
      </div>

      {clearedMsg && (
        <div className="status-banner ok" role="status">
          <span>{clearedMsg}</span>
          <button
            type="button"
            className="btn btn-compact"
            onClick={() => setClearedMsg('')}
          >
            Tutup
          </button>
        </div>
      )}

      <div className="prose-split-main">
        <div className="prose-stack">
          {activeDoc === 'legal-syarat' && (
            <article className="prose-card">
              <h2>Syarat &amp; Ketentuan Penggunaan Yuklari</h2>
              <p className="mono" style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>
                Pembaruan terakhir: 10 Desember 2026
              </p>
              <p>
                Dengan menggunakan situs web dan perangkat alat olahraga Yuklari,
                Anda menyetujui ketentuan berikut:
              </p>
              <ul>
                <li>
                  <strong>Kepemilikan Hasil Karya Pengguna:</strong> Seluruh file
                  yang Anda buat atau ekspor melalui Yuklari (termasuk file rute{' '}
                  <code className="mono">.gpx</code>, video animasi{' '}
                  <code className="mono">.mp4</code> atau{' '}
                  <code className="mono">.webm</code>, poster{' '}
                  <code className="mono">.png</code>, tabel strategi{' '}
                  <code className="mono">.csv</code>, dan kalender{' '}
                  <code className="mono">.ics</code>) sepenuhnya menjadi milik Anda
                  dan bebas digunakan untuk keperluan pribadi maupun komunitas.
                </li>
                <li>
                  <strong>Rute Contoh &amp; Koordinat Referensi:</strong> Data
                  rute berlabel <code className="mono">CONTOH</code> serta daftar
                  titik referensi Indonesia disediakan sebagai ilustrasi awal untuk
                  memudahkan perencanaan. Pengguna wajib memverifikasi kembali
                  kondisi akses jalan, gerbang kampus/stadion, izin kawasan, serta
                  status jalur pendakian sebelum berangkat ke lapangan.
                </li>
                <li>
                  <strong>Penggunaan Wajar:</strong> Pengguna dilarang mengubah atau
                  menyalahgunakan metadata jalur GPX untuk menyesatkan pelari atau
                  pendaki lain ke area terlarang atau berbahaya.
                </li>
                <li>
                  <strong>Ketersediaan Fitur:</strong> Yuklari disediakan
                  sebagaimana adanya (<code className="mono">as-is</code>). Fitur
                  perekaman video <code className="mono">.mp4</code> bergantung
                  pada dukungan WebCodecs atau MediaRecorder pada browser perangkat
                  pengguna.
                </li>
              </ul>
            </article>
          )}

          {activeDoc === 'legal-privasi' && (
            <article className="prose-card">
              <h2>Kebijakan Privasi &amp; Pengelolaan Data GPS</h2>
              <p className="mono" style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>
                Pembaruan terakhir: 11 Desember 2026
              </p>
              <ul>
                <li>
                  <strong>Pemrosesan 100% di Sisi Klien (Browser):</strong>{' '}
                  Yuklari tidak mengunggah file <code className="mono">.gpx</code>,{' '}
                  <code className="mono">.tcx</code>, string polyline Strava, maupun
                  video hasil render Anda ke server jarak jauh. Seluruh proses baca
                  dan tulis berlangsung di memori browser perangkat Anda.
                </li>
                <li>
                  <strong>Izin Lokasi GPS (Geolocation):</strong> Sensor lokasi
                  browser hanya diakses ketika Anda menekan tombol fitur yang
                  membutuhkannya secara eksplisit (seperti urutan{' '}
                  <em>Lokasi Terdekat (GPS)</em>, tombol{' '}
                  <em>Pusatkan ke GPS Saya</em>, atau perekam <em>Live GPS</em>)
                  dan dapat Anda cabut kapan saja lewat pengaturan izin browser.
                </li>
                <li>
                  <strong>Penyimpanan Lokal (<code className="mono">localStorage</code> &amp; Cache Offline PWA):</strong>{' '}
                  Untuk menjaga kenyamanan tanpa login akun, Yuklari menyimpan
                  daftar rute yang Anda buat (<code className="mono">yuklari-routes-v4</code>),
                  agenda kalender (<code className="mono">yuklari-calendar-v1</code>),
                  dan draf formulir kontak (<code className="mono">yuklari-contact-drafts-v1</code>)
                  secara lokal di perangkat Anda, serta menyimpan aset antarmuka pada
                  cache Service Worker (<code className="mono">yuklari-pwa-v7</code>) agar
                  aplikasi dapat dibuka saat sinyal lemah di jalur gunung.
                </li>
              </ul>
            </article>
          )}

          {activeDoc === 'legal-keselamatan' && (
            <article className="prose-card">
              <h2>Penafian Keselamatan Olahraga, Medis &amp; Navigasi Gunung</h2>
              <p className="mono" style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>
                Wajib dibaca sebelum berlari jarak jauh atau mendaki gunung
              </p>
              <ul>
                <li>
                  <strong>Bukan Nasihat Medis:</strong> Zona detak jantung Karvonen,
                  program latihan mingguan, Smart Mileage Builder, dan rekomendasi
                  Form Analisis merupakan alat bantu edukasi olahraga, bukan
                  diagnosis atau pengganti konsultasi dokter. Hentikan aktivitas dan
                  hubungi tenaga medis jika merasakan nyeri dada, pusing berat, atau
                  cedera akut.
                </li>
                <li>
                  <strong>Navigasi Lapangan &amp; Pendakian:</strong> Jalur yang
                  digambar di atas kanvas vektor bersifat garis perkiraan koordinat.
                  Saat berlari di kota, patuhi rambu lalu lintas dan trotoar. Saat
                  beraktivitas trail atau mendaki gunung, wajib mengurus izin resmi
                  SIMAKSI atau pendaftaran basecamp, memeriksa prakiraan cuaca BMKG,
                  membawa logistik darurat, serta tidak hanya bergantung pada satu
                  layar baterai ponsel.
                </li>
                <li>
                  <strong>Estimasi Waktu &amp; Cut-Off Time:</strong> Perhitungan
                  waktu Trail GAP, Naismith, serta Race Master bersifat perkiraan
                  matematis. Kondisi aktual di lapangan seperti hujan, lumpur,
                  kelelahan, atau antrean jalur dapat memperlambat waktu tempuh.
                </li>
              </ul>
            </article>
          )}
        </div>

        <aside className="prose-stack prose-sticky-aside">
          <article className="prose-card">
            <h2>Ringkasan &amp; Kontrol Data Lokal</h2>
            <p>
              Seluruh dokumen legal berlaku untuk penggunaan aplikasi web
              yuklari.biz.id maupun paket Android APK resmi Yuklari. Data rute
              dan agenda latihan Anda tetap berada di perangkat sendiri.
            </p>
            <div className="inset-box" style={{ display: 'grid', gap: '8px' }}>
              <strong style={{ fontSize: '0.9rem' }}>Bersihkan Penyimpanan Browser</strong>
              <span style={{ fontSize: '0.84rem', color: 'var(--text-secondary)' }}>
                Hapus seluruh rute buatan sendiri, jadwal kalender lokal, dan
                draf pesan yang tersimpan pada browser ini dengan satu klik.
              </span>
              <div>
                <button
                  type="button"
                  className="btn btn-compact"
                  onClick={handleClear}
                >
                  Hapus Seluruh Data Tersimpan Lokal
                </button>
              </div>
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', paddingTop: '4px' }}>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => onNavigate('database-gpx')}
              >
                Kembali ke Database GPX
              </button>
              <button
                type="button"
                className="btn"
                onClick={() => onNavigate('kontak')}
              >
                Hubungi Pengelola / Lapor Jalur
              </button>
            </div>
          </article>
        </aside>
      </div>
    </section>
  );
};

/* ==================== 4. KONTAK & USULAN RUTE ==================== */
export interface ContactDraft {
  id: string;
  senderName: string;
  topic: string;
  region: string;
  message: string;
  createdAt: string;
}

interface KontakPageProps {
  drafts: ContactDraft[];
  onSaveDraft: (draft: ContactDraft) => void;
  onDeleteDraft: (id: string) => void;
}

export const KontakPage: React.FC<KontakPageProps> = ({
  drafts,
  onSaveDraft,
  onDeleteDraft,
}) => {
  const [senderName, setSenderName] = useState('');
  const [topic, setTopic] = useState('Usulan Zona / Rute Baru Indonesia');
  const [region, setRegion] = useState('');
  const [message, setMessage] = useState('');
  const [statusNote, setStatusNote] = useState<{
    kind: 'idle' | 'ok' | 'error';
    text: string;
    mailtoHref?: string;
    plainSummary?: string;
  }>({ kind: 'idle', text: '' });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!senderName.trim() || !message.trim()) {
      setStatusNote({
        kind: 'error',
        text: 'Mohon isi Nama / Komunitas serta Detail Pesan terlebih dahulu.',
      });
      return;
    }

    const created: ContactDraft = {
      id: `draft-${Date.now()}`,
      senderName: senderName.trim(),
      topic,
      region: region.trim() || 'Umum / Nasional',
      message: message.trim(),
      createdAt: new Date().toISOString(),
    };
    onSaveDraft(created);

    const summary = `[Yuklari - ${created.topic}]\nPengirim: ${created.senderName}\nWilayah: ${created.region}\n\n${created.message}`;
    const mailtoHref = `mailto:?subject=${encodeURIComponent(
      `[Yuklari] ${created.topic} - ${created.region}`
    )}&body=${encodeURIComponent(summary)}`;

    setStatusNote({
      kind: 'ok',
      text: 'Karena Yuklari berjalan mandiri tanpa server penerima surat, catatan Anda telah disimpan lokal di perangkat. Anda dapat menyalin teksnya atau membukanya di aplikasi email Anda.',
      mailtoHref,
      plainSummary: summary,
    });
    setSenderName('');
    setRegion('');
    setMessage('');
  };

  const handleCopyText = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setStatusNote((prev) => ({
        ...prev,
        text: 'Teks laporan berhasil disalin ke papan klip (clipboard).',
      }));
    } catch {
      setStatusNote((prev) => ({
        ...prev,
        text: 'Browser menolak akses clipboard otomatis. Silakan salin manual dari kotak riwayat draf di bawah.',
      }));
    }
  };

  return (
    <section aria-labelledby="kontak-heading" className="prose-layout">
      <div className="page-header" style={{ marginBottom: '4px' }}>
        <div>
          <h1 id="kontak-heading" className="page-title">
            Kontak &amp; Usulan Rute Komunitas
          </h1>
          <p className="page-desc">
            Laporkan perbaikan koordinat jalur, ajukan penambahan zona stadion
            atau gunung baru di daerah Anda, atau kirim saran pengembangan alat.
          </p>
        </div>
      </div>

      {statusNote.kind !== 'idle' && (
        <div
          className={`status-banner ${statusNote.kind === 'error' ? 'error' : 'ok'}`}
          role={statusNote.kind === 'error' ? 'alert' : 'status'}
          style={{ display: 'grid', gap: '10px' }}
        >
          <span>{statusNote.text}</span>
          {statusNote.plainSummary && (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
              <button
                type="button"
                className="btn btn-primary btn-compact"
                onClick={() => handleCopyText(statusNote.plainSummary!)}
              >
                Salin Teks Laporan
              </button>
              {statusNote.mailtoHref && (
                <a className="btn btn-compact" href={statusNote.mailtoHref}>
                  Buka di Aplikasi Email
                </a>
              )}
            </div>
          )}
        </div>
      )}

      <div className="prose-split-main">
        <form
          className="prose-card"
          onSubmit={handleSubmit}
          style={{ display: 'grid', gap: '14px' }}
        >
          <h2>Formulir Catatan &amp; Usulan Rute</h2>

          <div className="two-col-grid">
            <div className="field-group">
              <label htmlFor="kt-name" className="field-label">
                Nama atau Komunitas Lari / Pendaki
              </label>
              <input
                id="kt-name"
                className="input-control"
                required
                value={senderName}
                onChange={(e) => setSenderName(e.target.value)}
                placeholder="Nama Anda atau nama komunitas"
              />
            </div>

            <div className="field-group">
              <label htmlFor="kt-topic" className="field-label">
                Topik Pesan
              </label>
              <select
                id="kt-topic"
                className="select-control"
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
              >
                <option value="Usulan Zona / Rute Baru Indonesia">
                  Usulan Zona / Rute Baru Indonesia
                </option>
                <option value="Koreksi Koordinat atau Elevasi GPX">
                  Koreksi Koordinat atau Elevasi GPX
                </option>
                <option value="Kendala Ekspor Video MP4 / Strava">
                  Kendala Ekspor Video MP4 / Strava
                </option>
                <option value="Saran Fitur Olahraga Baru">
                  Saran Fitur Olahraga Baru
                </option>
              </select>
            </div>
          </div>

          <div className="field-group">
            <label htmlFor="kt-region" className="field-label">
              Kota, Kampus, Stadion, atau Gunung Terkait
            </label>
            <input
              id="kt-region"
              className="input-control"
              value={region}
              onChange={(e) => setRegion(e.target.value)}
              placeholder="Contoh: Stadion Sumpah Pemuda Bandar Lampung / Gunung Dempo"
            />
          </div>

          <div className="field-group">
            <label htmlFor="kt-msg" className="field-label">
              Detail Usulan atau Kendala
            </label>
            <textarea
              id="kt-msg"
              className="textarea-control"
              required
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Tuliskan detail jalur, koordinat, atau saran perbaikan..."
            />
          </div>

          <div>
            <button type="submit" className="btn btn-primary">
              Siapkan &amp; Simpan Catatan
            </button>
          </div>
        </form>

        <article className="prose-card prose-sticky-aside">
          <h2>Riwayat Catatan Tersimpan Lokal ({drafts.length})</h2>
          {drafts.length === 0 ? (
            <div className="inset-box" style={{ fontSize: '0.88rem' }}>
              Belum ada catatan yang dibuat. Gunakan formulir di samping untuk
              menyusun usulan rute atau laporan bug yang siap disalin atau dikirim
              via email.
            </div>
          ) : (
            <div style={{ display: 'grid', gap: '10px' }}>
              {drafts.map((d) => {
                const body = `[Yuklari - ${d.topic}]\nPengirim: ${d.senderName}\nWilayah: ${d.region}\n\n${d.message}`;
                return (
                  <div
                    key={d.id}
                    className="inset-box"
                    style={{ display: 'grid', gap: '8px' }}
                  >
                    <div
                      style={{
                        display: 'flex',
                        flexWrap: 'wrap',
                        justifyContent: 'space-between',
                        gap: '8px',
                      }}
                    >
                      <strong>
                        {d.topic} ({d.region})
                      </strong>
                      <span
                        className="mono"
                        style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}
                      >
                        {d.senderName} | {d.createdAt.slice(0, 10)}
                      </span>
                    </div>
                    <p style={{ margin: 0, fontSize: '0.88rem' }}>{d.message}</p>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                      <button
                        type="button"
                        className="btn btn-compact"
                        onClick={() => handleCopyText(body)}
                      >
                        Salin Teks
                      </button>
                      <button
                        type="button"
                        className="btn btn-compact"
                        onClick={() => onDeleteDraft(d.id)}
                      >
                        Hapus
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </article>
      </div>
    </section>
  );
};
