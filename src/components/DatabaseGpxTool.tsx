import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Discipline, GpxPoint, GpxRouteItem } from '../types';
import {
  computeTrackStats,
  haversineKm,
  parseGpxXml,
  triggerGpxDownload,
} from '../utils/gpx';
import {
  computeOverviewZoom,
  drawGroundMapTiles,
  getMapStyleSpec,
  latLonToWorldPx,
  MapStyleId,
  subscribeTileLoads,
} from '../utils/mapTiles';
import { GpxScopeSvg } from './GpxScopeSvg';
import { ModalDialog } from './ModalDialog';

type SortOption =
  | 'nearest-gps'
  | 'newest'
  | 'shortest'
  | 'longest'
  | 'highest-elev'
  | 'alpha-az'
  | 'by-city'
  | 'oldest';

type ElevFilter = 'all' | 'flat' | 'hilly' | 'mountain';

interface DatabaseGpxToolProps {
  routes: GpxRouteItem[];
  onAddRoute: (route: GpxRouteItem) => void;
  onUpdateRoute: (route: GpxRouteItem) => void;
  onClearSamples: () => void;
  onRestoreSamples: () => void;
  onSendToRaceMaster: (route: GpxRouteItem) => void;
  onSendToAnimator: (route: GpxRouteItem) => void;
  onNavigateToBuilder: () => void;
}

export const DatabaseGpxTool: React.FC<DatabaseGpxToolProps> = ({
  routes,
  onAddRoute,
  onUpdateRoute,
  onClearSamples,
  onRestoreSamples,
  onSendToRaceMaster,
  onSendToAnimator,
  onNavigateToBuilder,
}) => {
  const [disciplineFilter, setDisciplineFilter] = useState<'ALL' | Discipline>(
    'ALL'
  );
  const [sortBy, setSortBy] = useState<SortOption>('newest');
  const [elevFilter, setElevFilter] = useState<ElevFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');

  // Async states for GPS & GPX file upload (R-27: Loading, Error, Empty)
  const [userCoords, setUserCoords] = useState<GpxPoint | null>(null);
  const [gpsStatus, setGpsStatus] = useState<'idle' | 'loading' | 'error'>(
    'idle'
  );
  const [gpsErrorMsg, setGpsErrorMsg] = useState('');

  const [uploadState, setUploadState] = useState<{
    status: 'idle' | 'loading' | 'error' | 'success';
    message: string;
  }>({ status: 'idle', message: '' });

  // Upload dialog state
  const [pendingUpload, setPendingUpload] = useState<{
    title: string;
    city: string;
    discipline: Discipline;
    uploader: string;
    note: string;
    points: GpxPoint[];
  } | null>(null);

  // Modals for Detail and Saran Nama
  const [detailRoute, setDetailRoute] = useState<GpxRouteItem | null>(null);
  const [saranRoute, setSaranRoute] = useState<GpxRouteItem | null>(null);
  const [newNameSuggestion, setNewNameSuggestion] = useState('');

  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleSortChange = (nextSort: SortOption) => {
    setSortBy(nextSort);
    if (nextSort === 'nearest-gps' && !userCoords) {
      if (!('geolocation' in navigator)) {
        setGpsStatus('error');
        setGpsErrorMsg(
          'Browser ini tidak mendukung fitur GPS Geolocation. Urutan dikembalikan ke Rute Terbaru.'
        );
        setSortBy('newest');
        return;
      }
      setGpsStatus('loading');
      setGpsErrorMsg('');
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          setUserCoords({
            lat: pos.coords.latitude,
            lon: pos.coords.longitude,
            ele: pos.coords.altitude ?? 0,
          });
          setGpsStatus('idle');
        },
        (err) => {
          setGpsStatus('error');
          setGpsErrorMsg(
            `Akses lokasi GPS ditolak atau gagal (${err.message}). Izinkan lokasi di browser atau gunakan urutan Berdasarkan Kota.`
          );
        },
        { timeout: 8000 }
      );
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadState({
      status: 'loading',
      message: `Sedang membaca koordinat dari ${file.name}...`,
    });

    try {
      const text = await file.text();
      const parsed = parseGpxXml(text);
      const cleanFileName = file.name.replace(/\.[^/.]+$/, '');
      setPendingUpload({
        title: parsed.name || cleanFileName,
        city: '',
        discipline: 'ROAD',
        uploader: '',
        note: '',
        points: parsed.points,
      });
      setUploadState({ status: 'idle', message: '' });
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Gagal membaca file GPX yang dipilih.';
      setUploadState({ status: 'error', message: msg });
    } finally {
      e.target.value = '';
    }
  };

  const finalizeUpload = (e: React.FormEvent) => {
    e.preventDefault();
    if (!pendingUpload) return;
    const stats = computeTrackStats(pendingUpload.points);
    const created: GpxRouteItem = {
      id: `user-gpx-${Date.now()}`,
      title: pendingUpload.title.trim() || 'Rute GPX Tanpa Judul',
      city: pendingUpload.city.trim() || 'Indonesia',
      discipline: pendingUpload.discipline,
      distanceKm: stats.distanceKm,
      elevGainM: stats.elevGainM,
      elevLossM: stats.elevLossM,
      uploader: pendingUpload.uploader.trim() || 'Pelari Yuklari',
      note: pendingUpload.note.trim() || undefined,
      suggestedNames: [],
      createdAt: new Date().toISOString(),
      isSample: false,
      featured: true,
      points: pendingUpload.points,
    };
    onAddRoute(created);
    setPendingUpload(null);
    setUploadState({
      status: 'success',
      message: `Rute "${created.title}" (${created.distanceKm} km, +${created.elevGainM} m) berhasil ditambahkan ke Database GPX.`,
    });
  };

  const filteredRoutes = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = routes.filter((r) => {
      if (disciplineFilter !== 'ALL' && r.discipline !== disciplineFilter) {
        return false;
      }
      if (elevFilter === 'flat' && r.elevGainM >= 100) return false;
      if (
        elevFilter === 'hilly' &&
        (r.elevGainM < 100 || r.elevGainM > 300)
      ) {
        return false;
      }
      if (elevFilter === 'mountain' && r.elevGainM <= 300) return false;

      if (q) {
        const hay = `${r.title} ${r.city} ${r.discipline} ${r.note ?? ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      switch (sortBy) {
        case 'nearest-gps': {
          if (!userCoords) return 0;
          const distA = a.points[0] ? haversineKm(userCoords, a.points[0]) : 99999;
          const distB = b.points[0] ? haversineKm(userCoords, b.points[0]) : 99999;
          return distA - distB;
        }
        case 'newest':
          return (
            new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
          );
        case 'oldest':
          return (
            new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
          );
        case 'shortest':
          return a.distanceKm - b.distanceKm;
        case 'longest':
          return b.distanceKm - a.distanceKm;
        case 'highest-elev':
          return b.elevGainM - a.elevGainM;
        case 'alpha-az':
          return a.title.localeCompare(b.title, 'id');
        case 'by-city':
          return a.city.localeCompare(b.city, 'id');
        default:
          return 0;
      }
    });
  }, [routes, disciplineFilter, elevFilter, searchQuery, sortBy, userCoords]);

  const hasSampleRoutes = routes.some((r) => r.isSample);

  const handleSubmitSuggestion = (e: React.FormEvent) => {
    e.preventDefault();
    if (!saranRoute || !newNameSuggestion.trim()) return;
    const updated: GpxRouteItem = {
      ...saranRoute,
      suggestedNames: [
        ...saranRoute.suggestedNames,
        newNameSuggestion.trim(),
      ],
    };
    onUpdateRoute(updated);
    setSaranRoute(updated);
    setNewNameSuggestion('');
  };

  const applySuggestedName = (name: string) => {
    if (!saranRoute) return;
    const updated: GpxRouteItem = {
      ...saranRoute,
      title: name,
    };
    onUpdateRoute(updated);
    setSaranRoute(updated);
  };

  return (
    <section aria-labelledby="db-gpx-heading">
      <div className="page-header">
        <div>
          <h1 id="db-gpx-heading" className="page-title">
            Database GPX
          </h1>
          <p className="page-desc">
            Kumpulan jalur Road Running, Trail Running, dan Trekking Gunung.
            Unggah file <code className="mono">.gpx</code> milik Anda atau unduh
            jalur siap pakai ke jam tangan GPS.
          </p>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px' }}>
          <input
            ref={fileInputRef}
            type="file"
            accept=".gpx,.xml,application/gpx+xml,text/xml"
            onChange={handleFileChange}
            style={{ display: 'none' }}
            aria-label="Pilih file GPX untuk diunggah"
          />
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => fileInputRef.current?.click()}
          >
            Unggah File .GPX
          </button>
          <button
            type="button"
            className="btn"
            onClick={onNavigateToBuilder}
          >
            Gambar Rute Baru
          </button>
        </div>
      </div>

      {/* Honest provenance banner for sample data (R-23, R-38) */}
      {hasSampleRoutes && (
        <div className="status-banner">
          <div style={{ fontSize: '0.86rem', color: 'var(--text-secondary)' }}>
            Rute berlabel <strong className="mono">CONTOH</strong> adalah data
            sampel demonstrasi agar Anda dapat langsung menguji unduhan{' '}
            <code className="mono">.gpx</code> dan profil elevasi.
          </div>
          <button
            type="button"
            className="btn btn-compact"
            onClick={onClearSamples}
          >
            Sembunyikan Data Contoh
          </button>
        </div>
      )}

      {/* Loading & Error states (R-27) */}
      {gpsStatus === 'loading' && (
        <div className="status-banner" role="status" aria-live="polite">
          <span>Meminta koordinat GPS perangkat untuk mengurutkan rute terdekat...</span>
        </div>
      )}

      {gpsStatus === 'error' && (
        <div className="status-banner error" role="alert">
          <span>{gpsErrorMsg}</span>
          <button
            type="button"
            className="btn btn-compact"
            onClick={() => {
              setGpsStatus('idle');
              setSortBy('newest');
            }}
          >
            Gunakan Urutan Terbaru
          </button>
        </div>
      )}

      {uploadState.status === 'loading' && (
        <div className="status-banner" role="status" aria-live="polite">
          <span>{uploadState.message}</span>
        </div>
      )}

      {uploadState.status === 'error' && (
        <div className="status-banner error" role="alert">
          <span>Gagal mengunggah GPX: {uploadState.message}</span>
          <button
            type="button"
            className="btn btn-compact"
            onClick={() => setUploadState({ status: 'idle', message: '' })}
          >
            Tutup Pesan
          </button>
        </div>
      )}

      {uploadState.status === 'success' && (
        <div className="status-banner ok" role="status">
          <span>{uploadState.message}</span>
          <button
            type="button"
            className="btn btn-compact"
            onClick={() => setUploadState({ status: 'idle', message: '' })}
          >
            Selesai
          </button>
        </div>
      )}

      {/* Discipline Tabs */}
      <div
        className="segmented-row"
        role="group"
        aria-label="Filter kategori olahraga"
        style={{ marginBottom: '16px' }}
      >
        {(
          [
            { id: 'ALL', label: 'Semua Kategori' },
            { id: 'ROAD', label: 'Road Run' },
            { id: 'TRAIL', label: 'Trail Run' },
            { id: 'TREK', label: 'Trek & Pendakian' },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            className="seg-btn"
            aria-pressed={disciplineFilter === tab.id}
            onClick={() => setDisciplineFilter(tab.id)}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Filter Bar matching Images 2 & 3 */}
      <div className="gpx-filter-bar panel" style={{ padding: '16px' }}>
        <div className="field-group">
          <label htmlFor="gpx-search" className="field-label">
            Cari Rute atau Kota
          </label>
          <input
            id="gpx-search"
            type="search"
            className="input-control"
            placeholder="Ketik nama jalur atau kota (contoh: Batu, 5K, Bandung)..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </div>

        <div className="field-group">
          <label htmlFor="gpx-sort" className="field-label">
            Urutan
          </label>
          <select
            id="gpx-sort"
            className="select-control"
            value={sortBy}
            onChange={(e) => handleSortChange(e.target.value as SortOption)}
          >
            <option value="nearest-gps">Lokasi Terdekat (GPS)</option>
            <option value="newest">Rute Terbaru</option>
            <option value="shortest">Jarak Terpendek</option>
            <option value="longest">Jarak Terpanjang</option>
            <option value="highest-elev">Elevasi Tertinggi</option>
            <option value="alpha-az">Abjad Judul (A - Z)</option>
            <option value="by-city">Berdasarkan Kota</option>
            <option value="oldest">Terlama</option>
          </select>
        </div>

        <div className="field-group">
          <label htmlFor="gpx-elev" className="field-label">
            Karakter Elevasi
          </label>
          <select
            id="gpx-elev"
            className="select-control"
            value={elevFilter}
            onChange={(e) => setElevFilter(e.target.value as ElevFilter)}
          >
            <option value="all">Semua elevasi</option>
            <option value="flat">Datar (&lt; 100 m)</option>
            <option value="hilly">Berbukit (100 - 300 m)</option>
            <option value="mountain">Pegunungan (&gt; 300 m)</option>
          </select>
        </div>

        <div>
          <button
            type="button"
            className="btn"
            onClick={() => {
              setDisciplineFilter('ALL');
              setSortBy('newest');
              setElevFilter('all');
              setSearchQuery('');
            }}
          >
            Reset Filter
          </button>
        </div>
      </div>

      {/* Empty States (R-27: distinct cause & next action for empty DB vs empty filter) */}
      {routes.length === 0 ? (
        <div className="panel" style={{ textAlign: 'center', padding: '36px 20px' }}>
          <h2 style={{ marginTop: 0, fontSize: '1.18rem' }}>
            Database GPX Masih Kosong
          </h2>
          <p style={{ color: 'var(--text-secondary)', maxWidth: '52ch', margin: '8px auto 20px' }}>
            Belum ada file rute yang tersimpan karena data contoh telah disembunyikan.
            Unggah file <code className="mono">.gpx</code> dari perangkat Anda, buat rute baru, atau tampilkan kembali rute contoh.
          </p>
          <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: '10px' }}>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => fileInputRef.current?.click()}
            >
              Unggah File .GPX
            </button>
            <button type="button" className="btn" onClick={onNavigateToBuilder}>
              Buat Rute Lari Baru
            </button>
            <button type="button" className="btn" onClick={onRestoreSamples}>
              Muat Ulang Rute Contoh
            </button>
          </div>
        </div>
      ) : filteredRoutes.length === 0 ? (
        <div className="panel" style={{ textAlign: 'center', padding: '36px 20px' }}>
          <h2 style={{ marginTop: 0, fontSize: '1.18rem' }}>
            Tidak Ada Rute yang Cocok dengan Filter
          </h2>
          <p style={{ color: 'var(--text-secondary)', maxWidth: '52ch', margin: '8px auto 20px' }}>
            Kombinasi pencarian, kategori olahraga, atau karakter elevasi saat ini
            tidak menemukan rute yang sesuai dari {routes.length} rute tersimpan.
          </p>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => {
              setDisciplineFilter('ALL');
              setElevFilter('all');
              setSearchQuery('');
            }}
          >
            Tampilkan Semua Rute ({routes.length})
          </button>
        </div>
      ) : (
        <div className="gpx-grid">
          {filteredRoutes.map((route) => {
            const initial = route.uploader.trim().charAt(0).toUpperCase() || 'Y';
            const gpsDistKm =
              userCoords && route.points[0]
                ? haversineKm(userCoords, route.points[0])
                : null;

            return (
              <article key={route.id} className="gpx-card">
                <div className="gpx-scope-frame">
                  <span className="scope-tag-city">{route.city}</span>
                  <span className="scope-tag-type mono">{route.discipline}</span>
                  <GpxScopeSvg points={route.points} title={route.title} />
                  <span className="scope-tag-badge mono">
                    <span className="scope-dot-static" aria-hidden="true" />
                    GPX SCOPE
                  </span>
                  <span className="scope-source-badge mono">
                    {route.isSample ? 'CONTOH' : 'RUTE ANDA'}
                  </span>
                </div>

                <h2
                  className={`gpx-card-title ${
                    route.featured ? 'featured' : ''
                  }`}
                >
                  {route.title}
                </h2>

                {gpsDistKm !== null && (
                  <div
                    className="mono"
                    style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}
                  >
                    Jarak dari GPS Anda: {gpsDistKm.toFixed(1)} km
                  </div>
                )}

                <div className="gpx-stats-trio">
                  <div className="gpx-stat-cell">
                    <span className="gpx-stat-label">Jarak</span>
                    <span className="gpx-stat-val mono">
                      {route.distanceKm.toFixed(2)} km
                    </span>
                  </div>
                  <div className="gpx-stat-cell">
                    <span className="gpx-stat-label">Elev Gain</span>
                    <span
                      className="gpx-stat-val mono"
                      style={{ color: 'var(--gain-ink)' }}
                    >
                      +{route.elevGainM} m
                    </span>
                  </div>
                  <div className="gpx-stat-cell">
                    <span className="gpx-stat-label">Elev Loss</span>
                    <span
                      className="gpx-stat-val mono"
                      style={{ color: 'var(--loss-ink)' }}
                    >
                      -{route.elevLossM} m
                    </span>
                  </div>
                </div>

                {route.note && (
                  <div className="gpx-note-box">{route.note}</div>
                )}

                <div className="gpx-card-footer">
                  <div className="uploader-chip">
                    <span className="uploader-initial" aria-hidden="true">
                      {initial}
                    </span>
                    <span className="uploader-name">{route.uploader}</span>
                  </div>

                  <div className="gpx-actions-row">
                    <button
                      type="button"
                      className="btn btn-compact"
                      onClick={() => onSendToAnimator(route)}
                    >
                      Animasi
                    </button>
                    <button
                      type="button"
                      className="btn btn-compact"
                      onClick={() => setSaranRoute(route)}
                    >
                      Saran Nama
                    </button>
                    <button
                      type="button"
                      className="btn btn-compact"
                      onClick={() => setDetailRoute(route)}
                    >
                      Detail
                    </button>
                    <button
                      type="button"
                      className="btn btn-primary btn-compact"
                      onClick={() => triggerGpxDownload(route)}
                    >
                      Unduh
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Pending Upload Metadata Modal */}
      {pendingUpload && (
        <ModalDialog
          title="Lengkapi Informasi File GPX"
          onClose={() => setPendingUpload(null)}
        >
          <form onSubmit={finalizeUpload} style={{ display: 'grid', gap: '14px' }}>
            <div className="inset-box mono" style={{ fontSize: '0.84rem' }}>
              Terbaca {pendingUpload.points.length} titik koordinat | Estimasi
              jarak {computeTrackStats(pendingUpload.points).distanceKm} km | +
              {computeTrackStats(pendingUpload.points).elevGainM} m
            </div>

            <div className="field-group">
              <label htmlFor="up-title" className="field-label">
                Nama Rute
              </label>
              <input
                id="up-title"
                className="input-control"
                required
                value={pendingUpload.title}
                onChange={(e) =>
                  setPendingUpload({ ...pendingUpload, title: e.target.value })
                }
                placeholder="Contoh: Loop Pagi Kebun Raya 8K"
              />
            </div>

            <div className="two-col-grid">
              <div className="field-group">
                <label htmlFor="up-city" className="field-label">
                  Kota / Kawasan
                </label>
                <input
                  id="up-city"
                  className="input-control"
                  required
                  value={pendingUpload.city}
                  onChange={(e) =>
                    setPendingUpload({ ...pendingUpload, city: e.target.value })
                  }
                  placeholder="Contoh: Bogor"
                />
              </div>

              <div className="field-group">
                <label htmlFor="up-disc" className="field-label">
                  Kategori Olahraga
                </label>
                <select
                  id="up-disc"
                  className="select-control"
                  value={pendingUpload.discipline}
                  onChange={(e) =>
                    setPendingUpload({
                      ...pendingUpload,
                      discipline: e.target.value as Discipline,
                    })
                  }
                >
                  <option value="ROAD">ROAD (Jalan Raya / Aspal)</option>
                  <option value="TRAIL">TRAIL (Lari Lintas Alam)</option>
                  <option value="TREK">TREK (Pendakian / Hiking)</option>
                </select>
              </div>
            </div>

            <div className="field-group">
              <label htmlFor="up-author" className="field-label">
                Nama Pengunggah (Opsional)
              </label>
              <input
                id="up-author"
                className="input-control"
                value={pendingUpload.uploader}
                onChange={(e) =>
                  setPendingUpload({
                    ...pendingUpload,
                    uploader: e.target.value,
                  })
                }
                placeholder="Nama atau inisial Anda"
              />
            </div>

            <div className="field-group">
              <label htmlFor="up-note" className="field-label">
                Catatan Permukaan / Sumber Air (Opsional)
              </label>
              <textarea
                id="up-note"
                className="textarea-control"
                value={pendingUpload.note}
                onChange={(e) =>
                  setPendingUpload({ ...pendingUpload, note: e.target.value })
                }
                placeholder="Tulis kondisi permukaan jalur, titik air, atau jam terbaik..."
              />
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
              <button
                type="button"
                className="btn"
                onClick={() => setPendingUpload(null)}
              >
                Batal
              </button>
              <button type="submit" className="btn btn-primary">
                Simpan ke Database GPX
              </button>
            </div>
          </form>
        </ModalDialog>
      )}

      {/* Saran Nama Modal */}
      {saranRoute && (
        <ModalDialog
          title={`Saran Nama: ${saranRoute.title}`}
          onClose={() => setSaranRoute(null)}
        >
          <p style={{ marginTop: 0, color: 'var(--text-secondary)', fontSize: '0.9rem' }}>
            Ajukan nama jalur yang lebih dikenali komunitas lokal di{' '}
            <strong>{saranRoute.city}</strong>, atau pilih salah satu usulan di
            bawah untuk diterapkan.
          </p>

          {saranRoute.suggestedNames.length === 0 ? (
            <div className="inset-box" style={{ marginBottom: '14px', fontSize: '0.88rem' }}>
              Belum ada usulan nama alternatif untuk jalur ini. Jadilah yang
              pertama menambahkan saran nama di bawah.
            </div>
          ) : (
            <div style={{ display: 'grid', gap: '8px', marginBottom: '16px' }}>
              {saranRoute.suggestedNames.map((name, idx) => (
                <div
                  key={`${name}-${idx}`}
                  className="inset-box"
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '10px',
                  }}
                >
                  <span style={{ fontWeight: 600 }}>{name}</span>
                  <button
                    type="button"
                    className="btn btn-compact"
                    onClick={() => applySuggestedName(name)}
                  >
                    Pakai Nama Ini
                  </button>
                </div>
              ))}
            </div>
          )}

          <form onSubmit={handleSubmitSuggestion} style={{ display: 'grid', gap: '12px' }}>
            <div className="field-group">
              <label htmlFor="saran-input" className="field-label">
                Usulan Nama Rute Baru
              </label>
              <input
                id="saran-input"
                className="input-control"
                required
                value={newNameSuggestion}
                onChange={(e) => setNewNameSuggestion(e.target.value)}
                placeholder="Masukkan saran nama rute yang spesifik..."
              />
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
              <button type="submit" className="btn btn-primary">
                Simpan Saran Nama
              </button>
            </div>
          </form>
        </ModalDialog>
      )}

      {/* Detail & Elevation Profile Modal */}
      {detailRoute && (
        <ModalDialog
          title={detailRoute.title}
          onClose={() => setDetailRoute(null)}
        >
          <RouteDetailContent
            route={detailRoute}
            onDownload={() => triggerGpxDownload(detailRoute)}
            onSendToAnimator={() => {
              onSendToAnimator(detailRoute);
              setDetailRoute(null);
            }}
            onSendToRaceMaster={() => {
              onSendToRaceMaster(detailRoute);
              setDetailRoute(null);
            }}
          />
        </ModalDialog>
      )}
    </section>
  );
};

const RouteDetailContent: React.FC<{
  route: GpxRouteItem;
  onDownload: () => void;
  onSendToAnimator: () => void;
  onSendToRaceMaster: () => void;
}> = ({ route, onDownload, onSendToAnimator, onSendToRaceMaster }) => {
  const mapCanvasRef = useRef<HTMLCanvasElement>(null);
  const [tileTick, setTileTick] = useState<number>(0);

  const detailMapStyle: MapStyleId =
    route.discipline === 'ROAD' ? 'osm-standard' : 'cyclosm-topo';

  useEffect(() => {
    return subscribeTileLoads(() => {
      setTileTick((t) => (t + 1) % 100000);
    });
  }, []);

  useEffect(() => {
    const canvas = mapCanvasRef.current;
    if (!canvas || route.points.length < 2) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    const spec = getMapStyleSpec(detailMapStyle);

    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = spec.bgFallback;
    ctx.fillRect(0, 0, w, h);

    const ov = computeOverviewZoom(
      route.points,
      w * 0.84,
      h * 0.8,
      spec.maxZoom
    );
    const centerWorld = latLonToWorldPx(
      ov.centerLat,
      ov.centerLon,
      ov.tileZoom
    );

    ctx.save();
    ctx.translate(w / 2, h / 2);
    ctx.scale(ov.zoomScale, ov.zoomScale);

    drawGroundMapTiles(
      ctx,
      detailMapStyle,
      ov.tileZoom,
      centerWorld.wx,
      centerWorld.wy,
      w,
      h,
      ov.zoomScale,
      1
    );

    const invZ = 1 / Math.max(0.3, ov.zoomScale);
    const projected = route.points.map((pt) => {
      const wp = latLonToWorldPx(pt.lat, pt.lon, ov.tileZoom);
      return { x: wp.wx - centerWorld.wx, y: wp.wy - centerWorld.wy };
    });

    ctx.beginPath();
    projected.forEach((p, idx) => {
      if (idx === 0) ctx.moveTo(p.x, p.y);
      else ctx.lineTo(p.x, p.y);
    });
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.88)';
    ctx.lineWidth = 10 * invZ;
    ctx.stroke();

    ctx.strokeStyle = '#09273C';
    ctx.lineWidth = 7.4 * invZ;
    ctx.stroke();

    ctx.strokeStyle = route.discipline === 'ROAD' ? '#0284C7' : '#EA580C';
    ctx.lineWidth = 4.6 * invZ;
    ctx.stroke();

    // Start & Finish Pins
    const sPt = projected[0];
    const ePt = projected[projected.length - 1];
    ctx.fillStyle = '#10B981';
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 2.2 * invZ;
    ctx.beginPath();
    ctx.arc(sPt.x, sPt.y, 6.5 * invZ, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#F43F5E';
    ctx.beginPath();
    ctx.arc(ePt.x, ePt.y, 6.5 * invZ, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.restore();

    // Attribution badge
    ctx.font = '500 10px "Plus Jakarta Sans", sans-serif';
    const attrW = ctx.measureText(spec.attribution).width + 14;
    ctx.fillStyle = 'rgba(11, 15, 25, 0.78)';
    ctx.beginPath();
    ctx.roundRect(w - attrW - 10, h - 24, attrW, 17, 5);
    ctx.fill();
    ctx.fillStyle = '#CBD5E1';
    ctx.textAlign = 'right';
    ctx.fillText(spec.attribution, w - 17, h - 12);
  }, [route, detailMapStyle, tileTick]);

  const elevations = route.points.map((p) => p.ele);
  const minEle = Math.min(...elevations);
  const maxEle = Math.max(...elevations);
  const eleSpan = Math.max(maxEle - minEle, 10);

  const chartW = 560;
  const chartH = 136;
  const pad = 18;

  const coordList = route.points.map((p, idx) => {
    const x =
      pad + (idx / Math.max(route.points.length - 1, 1)) * (chartW - pad * 2);
    const y =
      chartH - pad - ((p.ele - minEle) / eleSpan) * (chartH - pad * 2);
    return { x, y };
  });

  const profilePoints = coordList
    .map((c) => `${c.x.toFixed(1)},${c.y.toFixed(1)}`)
    .join(' ');
  const areaPoints =
    coordList.length > 1
      ? `${pad},${chartH - pad} ${profilePoints} ${chartW - pad},${chartH - pad}`
      : '';

  const avgGrade =
    route.distanceKm > 0
      ? ((route.elevGainM / (route.distanceKm * 1000)) * 100).toFixed(1)
      : '0.0';

  const roadMin = Math.round(route.distanceKm * 6);
  const trailMin = Math.round(route.distanceKm * 7 + route.elevGainM / 15);
  const trekMin = Math.round(
    (route.distanceKm / 4) * 60 + (route.elevGainM / 600) * 60
  );

  const fmtMin = (m: number) => {
    const h = Math.floor(m / 60);
    const rem = m % 60;
    return h > 0 ? `${h}j ${rem}m` : `${rem} menit`;
  };

  return (
    <div style={{ display: 'grid', gap: '14px' }}>
      <div className="three-col-grid">
        <div className="inset-box">
          <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
            Lokasi &amp; Disiplin
          </div>
          <div style={{ fontWeight: 700, marginTop: '2px' }}>
            {route.city} ({route.discipline})
          </div>
        </div>
        <div className="inset-box">
          <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
            Jarak &amp; Gain Elevasi
          </div>
          <div className="mono" style={{ fontWeight: 700, marginTop: '2px' }}>
            {route.distanceKm.toFixed(2)} km | +{route.elevGainM} m
          </div>
        </div>
        <div className="inset-box">
          <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
            Rentang Mdpl &amp; Titik Peta
          </div>
          <div className="mono" style={{ fontWeight: 700, marginTop: '2px' }}>
            {Math.round(minEle)}-{Math.round(maxEle)} m ({route.points.length} titik)
          </div>
        </div>
      </div>

      {/* Real Street / Topo Map Preview */}
      <div>
        <div
          style={{
            fontSize: '0.82rem',
            fontWeight: 600,
            marginBottom: '6px',
            color: 'var(--text-secondary)',
          }}
        >
          Peta Jalur Asli ({route.discipline === 'ROAD' ? 'Peta Jalan OSM' : 'Peta Kontur Gunung'} | Gradien rata-rata {avgGrade}%)
        </div>
        <canvas
          ref={mapCanvasRef}
          width={640}
          height={250}
          aria-label={`Peta jalur asli ${route.title}`}
          style={{
            width: '100%',
            height: 'auto',
            display: 'block',
            borderRadius: '10px',
            border: '1px solid var(--border-control)',
          }}
        />
      </div>

      {/* Elevation Profile Chart */}
      <div>
        <div
          style={{
            fontSize: '0.82rem',
            fontWeight: 600,
            marginBottom: '6px',
            color: 'var(--text-secondary)',
          }}
        >
          Profil Ketinggian Jalur ({Math.round(minEle)} mdpl s/d{' '}
          {Math.round(maxEle)} mdpl)
        </div>
        <div
          style={{
            background: 'var(--scope-bg)',
            border: '1px solid #1E273B',
            borderRadius: '10px',
            padding: '10px',
          }}
        >
          <svg
            viewBox={`0 0 ${chartW} ${chartH}`}
            width="100%"
            height="136"
            role="img"
            aria-label={`Grafik profil elevasi ${route.title} dari ${Math.round(minEle)} mdpl hingga ${Math.round(maxEle)} mdpl`}
          >
            <defs>
              <linearGradient id="detail-elev-fill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#B8FF00" stopOpacity="0.28" />
                <stop offset="100%" stopColor="#B8FF00" stopOpacity="0.02" />
              </linearGradient>
            </defs>
            <line
              x1={pad}
              y1={chartH - pad}
              x2={chartW - pad}
              y2={chartH - pad}
              stroke="var(--scope-grid)"
              strokeWidth="1"
            />
            {areaPoints && (
              <polygon points={areaPoints} fill="url(#detail-elev-fill)" />
            )}
            <polyline
              points={profilePoints}
              fill="none"
              stroke="var(--scope-track)"
              strokeWidth="2.5"
              strokeLinejoin="round"
            />
          </svg>
        </div>
      </div>

      <div className="three-col-grid">
        <div className="inset-box">
          <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
            Estimasi Lari Road (Pace 6:00)
          </div>
          <div className="mono" style={{ fontWeight: 700, marginTop: '3px' }}>
            {fmtMin(roadMin)}
          </div>
        </div>
        <div className="inset-box">
          <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
            Estimasi Trail Run (GAP Moderat)
          </div>
          <div className="mono" style={{ fontWeight: 700, marginTop: '3px' }}>
            {fmtMin(trailMin)}
          </div>
        </div>
        <div className="inset-box">
          <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
            Estimasi Trekking (Rumus Naismith)
          </div>
          <div className="mono" style={{ fontWeight: 700, marginTop: '3px' }}>
            {fmtMin(trekMin)}
          </div>
        </div>
      </div>

      {route.note && (
        <div className="inset-box" style={{ fontSize: '0.86rem' }}>
          <strong>Catatan Lapangan:</strong> {route.note}
        </div>
      )}

      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          gap: '8px',
          paddingTop: '4px',
        }}
      >
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
          <button type="button" className="btn" onClick={onSendToAnimator}>
            Buat Video Animasi 3D
          </button>
          <button type="button" className="btn" onClick={onSendToRaceMaster}>
            Strategi Race Master
          </button>
        </div>
        <button type="button" className="btn btn-primary" onClick={onDownload}>
          Unduh File .GPX ({route.distanceKm.toFixed(2)} km)
        </button>
      </div>
    </div>
  );
};
