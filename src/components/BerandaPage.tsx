import React, { useMemo, useState } from 'react';
import { AppViewId, Discipline, GpxRouteItem, ToolId } from '../types';
import { INDONESIA_REFERENCE_ZONES } from '../data/indonesiaRegions';
import { GpxScopeSvg } from './GpxScopeSvg';
import { DesktopInstallButton } from './SiteChrome';

interface BerandaPageProps {
  routes: GpxRouteItem[];
  onNavigate: (view: AppViewId) => void;
  onOpenRouteInAnimator: (route: GpxRouteItem) => void;
}

const DISCIPLINE_WORKFLOWS: Record<
  Discipline,
  {
    title: string;
    summary: string;
    points: string[];
    actions: Array<{ id: ToolId; label: string }>;
  }
> = {
  ROAD: {
    title: 'Road Running, CFD Kota & Lintasan Atletik',
    summary:
      'Dirancang untuk pelari 5K, 10K, Half Marathon, hingga Full Marathon di jalan raya aspal, lingkar kampus, dan lintasan 400m.',
    points: [
      'Hitung strategi pace Negative Split, Even Split, serta konversi waktu split 200m hingga 1.600m di lintasan atletik.',
      'Susun rute kota dari database titik referensi perkotaan (Bandar Lampung PKOR/Unila/ITERA, Jakarta GBK, Bandung, Surabaya, Medan, hingga Makassar).',
      'Catat lap repetisi interval secara langsung di Coach Trackmaster atau ubah file Strava menjadi video animasi .MP4 rasio Reels.',
    ],
    actions: [
      { id: 'running-calculator', label: 'Buka Kalkulator Pace' },
      { id: 'coach-trackmaster', label: 'Buka Coach Trackmaster' },
      { id: 'animasi-lari', label: 'Buat Video Animasi .MP4' },
    ],
  },
  TRAIL: {
    title: 'Trail Running, Perbukitan & Ultra Mountain',
    summary:
      'Menghitung biaya energi pada tanjakan curam, permukaan tanah licin atau berbatu, serta manajemen pos logistik lomba trail.',
    points: [
      'Konversi kecepatan medan menanjak ke Grade Adjusted Pace (GAP) dengan faktor permukaan makadam, akar hutan, maupun batuan teknis.',
      'Rencanakan waktu tiba di setiap Water Station dan margin aman Cut-Off Time (COT) lengkap dengan jadwal hidrasi dan karbohidrat.',
      'Kenaikan volume jarak mingguan dan akumulasi tanjakan (+m) dijaga oleh Smart Mileage Builder dengan minggu pemulihan otomatis.',
    ],
    actions: [
      { id: 'race-master', label: 'Buka Race Master COT' },
      { id: 'mileage-builder', label: 'Buka Smart Mileage Builder' },
      { id: 'buat-rute', label: 'Gambar Rute Trail' },
    ],
  },
  TREK: {
    title: 'Trekking & Pendakian Gunung Nusantara',
    summary:
      'Membantu persiapan fisik sebelum naik gunung, estimasi jam pendakian bersama beban carrier, dan pembuatan jalur GPX berlabel pos.',
    points: [
      'Estimasi waktu pendakian menggunakan rumus Naismith yang disesuaikan berat carrier (kg), waktu istirahat, serta ketinggian puncak di atas 2.400 mdpl.',
      'Tandai titik Sumber Mata Air, Pos/Shelter, dan Puncak saat menggambar jalur lalu ekspor menjadi tag <wpt> di dalam file .GPX.',
      'Tersedia 28 titik referensi gunung Indonesia di Buat Rute Lari, mulai dari Kerinci, Dempo, Pesagi, Rajabasa, Gede, Slamet, Merbabu, Semeru, hingga Rinjani.',
    ],
    actions: [
      { id: 'buat-rute', label: 'Rancang Jalur Pendakian' },
      { id: 'running-calculator', label: 'Hitung Estimasi Naismith' },
      { id: 'program-lari', label: 'Program Fisik Pendakian' },
    ],
  },
};

const TOOL_DIRECTORY_GROUPS: Array<{
  groupTitle: string;
  items: Array<{ id: ToolId; name: string; desc: string }>;
}> = [
  {
    groupTitle: 'Navigasi Rute, GPX & Video Animasi',
    items: [
      {
        id: 'database-gpx',
        name: 'Database GPX',
        desc: 'Jelajahi, filter elevasi/jarak, unggah file .gpx, lihat profil ketinggian, dan unduh jalur ke jam GPS.',
      },
      {
        id: 'buat-rute',
        name: 'Buat Rute Lari',
        desc: 'Plot jalur dari 66+ zona Indonesia (termasuk 14 zona Lampung) atau koordinat bebas lengkap dengan waypoint POI.',
      },
      {
        id: 'animasi-lari',
        name: 'Animasi Lari (GPS/Strava)',
        desc: 'Render rute Strava (.gpx/.tcx/Polyline) atau rekaman Live GPS menjadi video .MP4 atau .WebM dengan ikon bergerak.',
      },
    ],
  },
  {
    groupTitle: 'Kalkulasi Pace, Lintasan & Strategi Lomba',
    items: [
      {
        id: 'running-calculator',
        name: 'Running Calculator',
        desc: 'Pace & split road, Trail GAP tanjakan, estimasi trekking Naismith dengan beban carrier, serta zona HR Karvonen.',
      },
      {
        id: 'coach-trackmaster',
        name: 'Coach Trackmaster',
        desc: 'Kalkulator split lintasan 400m (200m s/d 1.600m) beserta stopwatch pencatat deviasi putaran secara langsung.',
      },
      {
        id: 'race-master',
        name: 'Race Master',
        desc: 'Matriks perkiraan jam tiba pos/WS, pemantau batas aman Cut-Off Time (COT), rencana nutrisi, dan ekspor .CSV.',
      },
    ],
  },
  {
    groupTitle: 'Periodisasi Program, Kalender & Evaluasi Form',
    items: [
      {
        id: 'program-lari',
        name: 'Buat Program Lari',
        desc: 'Susun jadwal latihan 6-12 minggu untuk Road 5K s/d Marathon, Trail 25K/50K, dan persiapan fisik gunung.',
      },
      {
        id: 'mileage-builder',
        name: 'Smart Mileage Builder',
        desc: 'Atur progresi kilometer dan tanjakan mingguan dengan minggu deload otomatis serta peringatan ambang aman.',
      },
      {
        id: 'calendar-pro',
        name: 'Running Calendar Pro',
        desc: 'Catat agenda latihan bulanan, tandai sesi selesai, pantau total volume, dan ekspor file kalender .ICS.',
      },
      {
        id: 'form-analisis',
        name: 'Form Analisis',
        desc: 'Evaluasi panjang langkah, rasio terhadap tinggi badan, indikasi overstriding, dan penyesuaian postur medan.',
      },
    ],
  },
];

export const BerandaPage: React.FC<BerandaPageProps> = ({
  routes,
  onNavigate,
  onOpenRouteInAnimator,
}) => {
  const [previewDiscipline, setPreviewDiscipline] = useState<Discipline>('ROAD');
  const [workflowTab, setWorkflowTab] = useState<Discipline>('ROAD');

  const previewRoute = useMemo(() => {
    const match = routes.find((r) => r.discipline === previewDiscipline);
    return match ?? routes[0] ?? null;
  }, [routes, previewDiscipline]);

  const activeWorkflow = DISCIPLINE_WORKFLOWS[workflowTab];
  const zoneCount = INDONESIA_REFERENCE_ZONES.length;

  return (
    <div>
      {/* SECTION 1: ASYMMETRIC HERO (No eyebrow pill badge above H1, specific CTAs) */}
      <section className="hero-split" aria-labelledby="hero-title">
        <div>
          <h1 id="hero-title" className="hero-headline">
            Perangkat rute GPX, kalkulator pace, dan video animasi lari untuk
            jalan raya, trail, dan pendakian.
          </h1>
          <p className="hero-lead">
            Yuklari menggabungkan 10 alat perencanaan olahraga luar ruang dalam
            satu tempat. Rancang rute Nusantara, hitung kebutuhan medan
            menanjak, susun jadwal latihan, hingga ekspor video animasi jalur
            .MP4 langsung dari browser tanpa perlu akun berbayar.
          </p>
          <div className="hero-cta-row">
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => onNavigate('database-gpx')}
            >
              Buka Database GPX
            </button>
            <button
              type="button"
              className="btn"
              onClick={() => onNavigate('animasi-lari')}
            >
              Buat Video Animasi .MP4
            </button>
            <button
              type="button"
              className="btn"
              onClick={() => onNavigate('buat-rute')}
            >
              Rancang Rute Nusantara
            </button>
            <DesktopInstallButton className="btn desktop-web-only" />
          </div>
        </div>

        {/* Interactive Live GPX Scope Preview Card */}
        <div className="panel" style={{ display: 'grid', gap: '12px' }}>
          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: '8px',
            }}
          >
            <span
              className="mono"
              style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}
            >
              PRATINJAU INTERAKTIF GPX SCOPE
            </span>
            <div
              className="segmented-row"
              role="group"
              aria-label="Pilih contoh rute disiplin olahraga"
            >
              {(['ROAD', 'TRAIL', 'TREK'] as const).map((d) => (
                <button
                  key={d}
                  type="button"
                  className="seg-btn"
                  style={{ minHeight: '44px', padding: '6px 11px', fontSize: '0.8rem' }}
                  aria-pressed={previewDiscipline === d}
                  onClick={() => setPreviewDiscipline(d)}
                >
                  {d}
                </button>
              ))}
            </div>
          </div>

          {previewRoute ? (
            <>
              <div className="gpx-scope-frame">
                <span className="scope-tag-city">{previewRoute.city}</span>
                <span className="scope-tag-type mono">
                  {previewRoute.discipline}
                </span>
                <GpxScopeSvg
                  points={previewRoute.points}
                  title={previewRoute.title}
                />
                <span className="scope-tag-badge mono">
                  <span className="scope-dot-static" aria-hidden="true" />
                  GPX SCOPE
                </span>
                <span className="scope-source-badge mono">
                  {previewRoute.isSample ? 'CONTOH' : 'RUTE ANDA'}
                </span>
              </div>

              <div>
                <h2 className="gpx-card-title featured" style={{ marginBottom: '10px' }}>
                  {previewRoute.title}
                </h2>
                <div className="gpx-stats-trio">
                  <div className="gpx-stat-cell">
                    <span className="gpx-stat-label">Jarak</span>
                    <span className="gpx-stat-val mono">
                      {previewRoute.distanceKm.toFixed(2)} km
                    </span>
                  </div>
                  <div className="gpx-stat-cell">
                    <span className="gpx-stat-label">Elev Gain</span>
                    <span
                      className="gpx-stat-val mono"
                      style={{ color: 'var(--gain-ink)' }}
                    >
                      +{previewRoute.elevGainM} m
                    </span>
                  </div>
                  <div className="gpx-stat-cell">
                    <span className="gpx-stat-label">Elev Loss</span>
                    <span
                      className="gpx-stat-val mono"
                      style={{ color: 'var(--loss-ink)' }}
                    >
                      -{previewRoute.elevLossM} m
                    </span>
                  </div>
                </div>
              </div>

              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                <button
                  type="button"
                  className="btn btn-primary btn-compact"
                  style={{ flex: '1 1 160px' }}
                  onClick={() => onOpenRouteInAnimator(previewRoute)}
                >
                  Putar di Studio Animasi
                </button>
                <button
                  type="button"
                  className="btn btn-compact"
                  style={{ flex: '1 1 150px' }}
                  onClick={() => onNavigate('database-gpx')}
                >
                  Lihat Semua Rute
                </button>
              </div>
            </>
          ) : (
            <div className="inset-box">
              Data rute sedang kosong. Buka Database GPX untuk mengunggah file{' '}
              <code className="mono">.gpx</code> atau memuat ulang sampel rute.
            </div>
          )}
        </div>
      </section>

      {/* SECTION 2: DISCIPLINE WORKFLOW SWITCHER (Asymmetric Left-Nav / Right-Detail) */}
      <section className="site-section" aria-labelledby="disc-section-title">
        <h2 id="disc-section-title" className="section-heading">
          Satu Alur Kerja untuk Tiga Medan Utama
        </h2>
        <p className="section-sub">
          Pilih kategori aktivitas Anda untuk melihat perangkat apa saja yang
          disiapkan di Yuklari.
        </p>

        <div className="discipline-split">
          <div
            className="discipline-tab-list"
            role="tablist"
            aria-label="Pilih kategori olahraga"
          >
            {(
              [
                {
                  id: 'ROAD',
                  label: 'Road Running & Lintasan',
                  sub: '5K, 10K, Half Marathon, Marathon, Interval 400m',
                },
                {
                  id: 'TRAIL',
                  label: 'Trail Running & Perbukitan',
                  sub: 'GAP tanjakan, Cut-Off Time WS, Ultra 25K-50K',
                },
                {
                  id: 'TREK',
                  label: 'Trekking & Pendakian Gunung',
                  sub: 'Estimasi Naismith + Carrier, Waypoint Pos & Mata Air',
                },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                role="tab"
                className="tool-nav-btn"
                aria-selected={workflowTab === item.id}
                aria-current={workflowTab === item.id ? 'true' : undefined}
                onClick={() => setWorkflowTab(item.id)}
                style={{
                  border: '1px solid var(--border-subtle)',
                  borderColor:
                    workflowTab === item.id
                      ? 'var(--text-accent)'
                      : 'var(--border-subtle)',
                  background:
                    workflowTab === item.id
                      ? 'var(--bg-active-nav)'
                      : 'var(--bg-card)',
                  padding: '14px 16px',
                }}
              >
                <div
                  style={{
                    fontWeight: 700,
                    color:
                      workflowTab === item.id
                        ? 'var(--text-accent)'
                        : 'var(--text-primary)',
                  }}
                >
                  {item.label}
                </div>
                <div
                  style={{
                    fontSize: '0.82rem',
                    fontWeight: 500,
                    color: 'var(--text-secondary)',
                    marginTop: '3px',
                  }}
                >
                  {item.sub}
                </div>
              </button>
            ))}
          </div>

          <div className="panel" style={{ display: 'grid', gap: '14px', alignContent: 'start' }}>
            <h3 style={{ margin: 0, fontSize: '1.2rem' }}>
              {activeWorkflow.title}
            </h3>
            <p
              style={{
                margin: 0,
                color: 'var(--text-secondary)',
                fontSize: '0.94rem',
              }}
            >
              {activeWorkflow.summary}
            </p>
            <ul
              style={{
                margin: 0,
                paddingLeft: '20px',
                display: 'grid',
                gap: '8px',
                color: 'var(--text-secondary)',
                fontSize: '0.92rem',
              }}
            >
              {activeWorkflow.points.map((pt) => (
                <li key={pt}>{pt}</li>
              ))}
            </ul>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', paddingTop: '4px' }}>
              {activeWorkflow.actions.map((act, idx) => (
                <button
                  key={act.id}
                  type="button"
                  className={idx === 0 ? 'btn btn-primary' : 'btn'}
                  onClick={() => onNavigate(act.id)}
                >
                  {act.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 3: SCANNABLE DIRECTORY OF ALL 10 TOOLS */}
      <section className="site-section" aria-labelledby="dir-section-title">
        <h2 id="dir-section-title" className="section-heading">
          Daftar Lengkap 10 Perangkat Yuklari
        </h2>
        <p className="section-sub">
          Klik langsung nama alat di bawah untuk membuka ruang kerjanya.
        </p>

        <div style={{ display: 'grid', gap: '24px' }}>
          {TOOL_DIRECTORY_GROUPS.map((grp) => (
            <div key={grp.groupTitle} style={{ display: 'grid', gap: '10px' }}>
              <h3
                style={{
                  margin: 0,
                  fontSize: '0.95rem',
                  color: 'var(--text-accent)',
                }}
              >
                {grp.groupTitle}
              </h3>
              <div className="tool-directory-list">
                {grp.items.map((tool) => (
                  <button
                    key={tool.id}
                    type="button"
                    className="tool-directory-row"
                    onClick={() => onNavigate(tool.id)}
                  >
                    <span style={{ fontWeight: 700, fontSize: '0.98rem' }}>
                      {tool.name}
                    </span>
                    <span
                      style={{
                        fontSize: '0.88rem',
                        color: 'var(--text-secondary)',
                      }}
                    >
                      {tool.desc}
                    </span>
                    <span
                      className="mono"
                      style={{
                        fontSize: '0.8rem',
                        fontWeight: 600,
                        color: 'var(--text-accent)',
                      }}
                    >
                      Buka Alat
                    </span>
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* SECTION 4: FACTUAL ARCHITECTURE & NUSANTARA COVERAGE */}
      <section className="site-section" aria-labelledby="arch-section-title">
        <h2 id="arch-section-title" className="section-heading">
          Berjalan Lokal di Perangkat, Siap Pakai di Seluruh Indonesia
        </h2>
        <div className="three-col-grid" style={{ marginTop: '18px' }}>
          <div className="prose-card">
            <h3 style={{ margin: 0, fontSize: '1.02rem' }}>
              Privasi &amp; Pengolahan Lokal
            </h3>
            <p>
              Pembacaan file <code className="mono">.gpx</code>,{' '}
              <code className="mono">.tcx</code>, string polyline Strava, hingga
              encoding video <code className="mono">.mp4</code> diproses di
              browser Anda sendiri tanpa mengirim koordinat ke server pihak
              ketiga.
            </p>
          </div>
          <div className="prose-card">
            <h3 style={{ margin: 0, fontSize: '1.02rem' }}>
              {zoneCount} Zona Referensi Nusantara
            </h3>
            <p>
              Mencakup kota besar, kampus, stadion, perbukitan trail, dan gunung
              di Sumatera (termasuk 14 titik di Lampung), Jawa, Bali, Nusa
              Tenggara, Kalimantan, Sulawesi, hingga Papua, ditambah input
              koordinat bebas.
            </p>
          </div>
          <div className="prose-card">
            <h3 style={{ margin: 0, fontSize: '1.02rem' }}>
              Siap Ekspor ke Perangkat Lain
            </h3>
            <p>
              Unduh jalur ke format <code className="mono">.gpx</code> dengan
              waypoint pos, jadwal kalender <code className="mono">.ics</code>,
              tabel strategi lomba <code className="mono">.csv</code>, serta
              video animasi <code className="mono">.mp4</code> atau poster{' '}
              <code className="mono">.png</code>.
            </p>
          </div>
        </div>

        <div
          className="panel"
          style={{
            marginTop: '24px',
            display: 'flex',
            flexWrap: 'wrap',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '14px',
          }}
        >
          <div>
            <strong style={{ fontSize: '1rem' }}>
              Pelajari cara penggunaan atau baca ketentuan data GPS
            </strong>
            <div
              style={{
                fontSize: '0.88rem',
                color: 'var(--text-secondary)',
                marginTop: '3px',
              }}
            >
              Panduan ekspor Strava, penjelasan rumus, serta dokumen privasi dan
              keselamatan tersedia lengkap.
            </div>
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
            <button
              type="button"
              className="btn"
              onClick={() => onNavigate('panduan')}
            >
              Baca Panduan &amp; FAQ
            </button>
            <button
              type="button"
              className="btn"
              onClick={() => onNavigate('legal-privasi')}
            >
              Kebijakan Privasi
            </button>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => onNavigate('database-gpx')}
            >
              Mulai di Database GPX
            </button>
          </div>
        </div>
      </section>
    </div>
  );
};
