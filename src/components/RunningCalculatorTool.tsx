import React, { useState } from 'react';

type CalcTab = 'road-pace' | 'trail-gap' | 'trek-naismith' | 'zones';

function formatPace(secPerKm: number): string {
  if (!Number.isFinite(secPerKm) || secPerKm <= 0) return '00:00';
  const total = Math.round(secPerKm);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function formatDuration(totalSec: number): string {
  if (!Number.isFinite(totalSec) || totalSec <= 0) return '00:00:00';
  const rounded = Math.round(totalSec);
  const h = Math.floor(rounded / 3600);
  const m = Math.floor((rounded % 3600) / 60);
  const s = rounded % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(
    s
  ).padStart(2, '0')}`;
}

export const RunningCalculatorTool: React.FC = () => {
  const [tab, setTab] = useState<CalcTab>('road-pace');

  // Tab 1: Road Pace & Splits
  const [distanceKm, setDistanceKm] = useState<number>(10);
  const [hours, setHours] = useState<number>(0);
  const [minutes, setMinutes] = useState<number>(52);
  const [seconds, setSeconds] = useState<number>(30);
  const [splitStrategy, setSplitStrategy] = useState<
    'even' | 'negative' | 'positive'
  >('negative');

  // Tab 2: Trail Grade Adjusted Pace (GAP)
  const [trailDistKm, setTrailDistKm] = useState<number>(8);
  const [trailElevDeltaM, setTrailElevDeltaM] = useState<number>(480);
  const [trailDurationMin, setTrailDurationMin] = useState<number>(68);
  const [surfaceFactor, setSurfaceFactor] = useState<number>(1.08);

  // Tab 3: Trekking Naismith + Carrier Load
  const [trekDistKm, setTrekDistKm] = useState<number>(7.5);
  const [trekGainM, setTrekGainM] = useState<number>(1350);
  const [trekLossM, setTrekLossM] = useState<number>(200);
  const [packWeightKg, setPackWeightKg] = useState<number>(12);
  const [summitAltM, setSummitAltM] = useState<number>(2868);

  // Tab 4: Training Zones (Karvonen + Race Equivalency)
  const [refRaceKm, setRefRaceKm] = useState<number>(5);
  const [refRaceMin, setRefRaceMin] = useState<number>(25);
  const [maxHr, setMaxHr] = useState<number>(188);
  const [restHr, setRestHr] = useState<number>(56);

  // Calculations Tab 1
  const totalRoadSec = hours * 3600 + minutes * 60 + seconds;
  const paceSecPerKm = distanceKm > 0 ? totalRoadSec / distanceKm : 0;
  const speedKmh = totalRoadSec > 0 ? (distanceKm / totalRoadSec) * 3600 : 0;

  const splitStep = distanceKm > 25 ? 5 : distanceKm > 12 ? 2 : 1;
  const splitRows: Array<{ kmLabel: string; segPace: string; cumTime: string }> =
    [];
  if (distanceKm > 0 && totalRoadSec > 0) {
    const count = Math.ceil(distanceKm / splitStep);
    let cumSec = 0;
    for (let i = 1; i <= count; i++) {
      const endKm = Math.min(i * splitStep, distanceKm);
      const prevKm = (i - 1) * splitStep;
      const segLen = endKm - prevKm;
      const progress = (i - 0.5) / count - 0.5; // -0.5 to +0.5
      const factor =
        splitStrategy === 'negative'
          ? 1 - progress * 0.06
          : splitStrategy === 'positive'
          ? 1 + progress * 0.06
          : 1;
      const segPaceSec = paceSecPerKm * factor;
      cumSec += segPaceSec * segLen;
      splitRows.push({
        kmLabel: `${endKm.toFixed(endKm % 1 === 0 ? 0 : 2)} km`,
        segPace: `${formatPace(segPaceSec)} /km`,
        cumTime: formatDuration(cumSec),
      });
    }
  }

  // Calculations Tab 2 (Minetti / Trail GAP approximation)
  const gradePct =
    trailDistKm > 0 ? (trailElevDeltaM / (trailDistKm * 1000)) * 100 : 0;
  const actualTrailPaceSec =
    trailDistKm > 0 ? (trailDurationMin * 60) / trailDistKm : 0;
  // Uphill adds ~3.3% effort per 1% positive grade; steep downhill > -12% adds eccentric braking penalty
  const gradeCostMultiplier =
    gradePct >= 0
      ? 1 + gradePct * 0.034 + Math.pow(Math.max(0, gradePct) / 15, 2) * 0.15
      : gradePct >= -10
      ? Math.max(0.84, 1 + gradePct * 0.016)
      : 0.84 + Math.abs(gradePct + 10) * 0.022;
  const gapPaceSec =
    actualTrailPaceSec / (gradeCostMultiplier * surfaceFactor);

  // Calculations Tab 3 (Naismith + Langmuir + Pack Load + Altitude > 2500m)
  const baseWalkHours = trekDistKm / 4.2;
  const climbHours = trekGainM / 550;
  const steepDescentHours = trekLossM / 1200;
  const packMultiplier = 1 + Math.max(0, packWeightKg - 5) * 0.018;
  const altitudeMultiplier =
    summitAltM > 2400 ? 1 + ((summitAltM - 2400) / 1000) * 0.14 : 1;
  const movingHours =
    (baseWalkHours + climbHours + steepDescentHours) *
    packMultiplier *
    altitudeMultiplier;
  const restHours = movingHours * 0.2;
  const totalTrekHours = movingHours + restHours;
  const waterLiters = Number((movingHours * 0.55).toFixed(1));

  // Calculations Tab 4 (Zones & Riegel Race Predictor)
  const refPaceSec = refRaceKm > 0 ? (refRaceMin * 60) / refRaceKm : 300;
  const hrReserve = Math.max(40, maxHr - restHr);
  const calcKarvonen = (pct: number) => Math.round(restHr + hrReserve * pct);
  const riegelPredict = (targetKm: number) =>
    refRaceMin * 60 * Math.pow(targetKm / Math.max(refRaceKm, 0.5), 1.06);

  const zones = [
    {
      zone: 'Z1 Pemulihan (Recovery)',
      hr: `${calcKarvonen(0.5)} - ${calcKarvonen(0.6)} bpm`,
      pace: `${formatPace(refPaceSec * 1.34)} - ${formatPace(
        refPaceSec * 1.45
      )} /km`,
      purpose: 'Jogging ringan pasca long run atau jeda antar interval.',
    },
    {
      zone: 'Z2 Aerobik (Easy / Long Run)',
      hr: `${calcKarvonen(0.6)} - ${calcKarvonen(0.72)} bpm`,
      pace: `${formatPace(refPaceSec * 1.2)} - ${formatPace(
        refPaceSec * 1.33
      )} /km`,
      purpose: 'Fondasi daya tahan mitokondria untuk Road, Ultra Trail, & Trek.',
    },
    {
      zone: 'Z3 Tempo / Marathon Effort',
      hr: `${calcKarvonen(0.73)} - ${calcKarvonen(0.82)} bpm`,
      pace: `${formatPace(refPaceSec * 1.09)} - ${formatPace(
        refPaceSec * 1.18
      )} /km`,
      purpose: 'Ritme stabil setengah maraton, maraton, atau tanjakan panjang.',
    },
    {
      zone: 'Z4 Ambang Laktat (Threshold)',
      hr: `${calcKarvonen(0.83)} - ${calcKarvonen(0.9)} bpm`,
      pace: `${formatPace(refPaceSec * 1.02)} - ${formatPace(
        refPaceSec * 1.08
      )} /km`,
      purpose: 'Meningkatkan batas pembersihan asam laktat selama 20-40 menit.',
    },
    {
      zone: 'Z5 VO2Max Interval',
      hr: `${calcKarvonen(0.91)} - ${maxHr} bpm`,
      pace: `${formatPace(refPaceSec * 0.93)} - ${formatPace(
        refPaceSec * 1.0
      )} /km`,
      purpose: 'Repetisi pendek 400m-1000m untuk kapasitas oksigen maksimal.',
    },
  ];

  return (
    <section aria-labelledby="calc-heading">
      <div className="page-header">
        <div>
          <h1 id="calc-heading" className="page-title">
            Running, Trail & Trekking Calculator
          </h1>
          <p className="page-desc">
            Hitung target pace dan split jalan raya, konversi Grade Adjusted
            Pace (GAP) untuk tanjakan trail, estimasi waktu pendakian gunung
            dengan beban carrier, serta zona detak jantung latihan.
          </p>
        </div>
      </div>

      <div
        className="segmented-row"
        role="tablist"
        aria-label="Mode kalkulator olahraga"
        style={{ marginBottom: '20px' }}
      >
        {(
          [
            { id: 'road-pace', label: 'Pace & Split Road' },
            { id: 'trail-gap', label: 'Trail GAP (Tanjakan)' },
            { id: 'trek-naismith', label: 'Estimasi Pendakian Trek' },
            { id: 'zones', label: 'Zona HR & Prediksi Lomba' },
          ] as const
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            className="seg-btn"
            aria-selected={tab === item.id}
            onClick={() => setTab(item.id)}
          >
            {item.label}
          </button>
        ))}
      </div>

      {tab === 'road-pace' && (
        <div className="split-workbench">
          <div className="panel" style={{ display: 'grid', gap: '14px' }}>
            <div className="field-group">
              <label htmlFor="rc-preset" className="field-label">
                Pilih Jarak Cepat
              </label>
              <div className="segmented-row">
                {[
                  { label: '5K', val: 5 },
                  { label: '10K', val: 10 },
                  { label: 'HM 21.1K', val: 21.0975 },
                  { label: 'FM 42.2K', val: 42.195 },
                ].map((p) => (
                  <button
                    key={p.label}
                    type="button"
                    className="btn btn-compact"
                    onClick={() => setDistanceKm(p.val)}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="field-group">
              <label htmlFor="rc-dist" className="field-label">
                Jarak Tempuh (km)
              </label>
              <input
                id="rc-dist"
                type="number"
                min={0.1}
                step={0.01}
                className="input-control mono"
                value={distanceKm}
                onChange={(e) => setDistanceKm(Math.max(0, Number(e.target.value)))}
              />
            </div>

            <div className="three-col-grid">
              <div className="field-group">
                <label htmlFor="rc-h" className="field-label">
                  Jam
                </label>
                <input
                  id="rc-h"
                  type="number"
                  min={0}
                  max={48}
                  className="input-control mono"
                  value={hours}
                  onChange={(e) => setHours(Math.max(0, Number(e.target.value)))}
                />
              </div>
              <div className="field-group">
                <label htmlFor="rc-m" className="field-label">
                  Menit
                </label>
                <input
                  id="rc-m"
                  type="number"
                  min={0}
                  max={59}
                  className="input-control mono"
                  value={minutes}
                  onChange={(e) => setMinutes(Math.max(0, Number(e.target.value)))}
                />
              </div>
              <div className="field-group">
                <label htmlFor="rc-s" className="field-label">
                  Detik
                </label>
                <input
                  id="rc-s"
                  type="number"
                  min={0}
                  max={59}
                  className="input-control mono"
                  value={seconds}
                  onChange={(e) => setSeconds(Math.max(0, Number(e.target.value)))}
                />
              </div>
            </div>

            <div className="field-group">
              <label htmlFor="rc-strat" className="field-label">
                Pola Distribusi Split
              </label>
              <select
                id="rc-strat"
                className="select-control"
                value={splitStrategy}
                onChange={(e) =>
                  setSplitStrategy(
                    e.target.value as 'even' | 'negative' | 'positive'
                  )
                }
              >
                <option value="negative">
                  Negative Split (Mulai 3% lebih santai, finis lebih cepat)
                </option>
                <option value="even">Even Split (Pace konstan dari awal)</option>
                <option value="positive">
                  Positive Split (Cepat di paruh awal)
                </option>
              </select>
            </div>
          </div>

          <div className="panel" style={{ display: 'grid', gap: '16px' }}>
            <div className="three-col-grid">
              <div className="inset-box">
                <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                  Rata-Rata Pace
                </div>
                <div
                  className="mono"
                  style={{
                    fontSize: '1.45rem',
                    fontWeight: 700,
                    color: 'var(--text-accent)',
                  }}
                >
                  {formatPace(paceSecPerKm)} /km
                </div>
              </div>
              <div className="inset-box">
                <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                  Kecepatan Lari
                </div>
                <div
                  className="mono"
                  style={{ fontSize: '1.45rem', fontWeight: 700 }}
                >
                  {speedKmh.toFixed(2)} km/j
                </div>
              </div>
              <div className="inset-box">
                <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                  Split 400m Track
                </div>
                <div
                  className="mono"
                  style={{ fontSize: '1.45rem', fontWeight: 700 }}
                >
                  {Math.round(paceSecPerKm * 0.4)} dtk
                </div>
              </div>
            </div>

            {splitRows.length === 0 ? (
              <div className="inset-box">
                Masukkan jarak dan waktu tempuh lebih dari 0 untuk menampilkan
                tabel split per kilometer.
              </div>
            ) : (
              <div className="table-scroll">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Titik Jarak</th>
                      <th>Target Pace Segmen</th>
                      <th>Waktu Kumulatif</th>
                    </tr>
                  </thead>
                  <tbody>
                    {splitRows.map((row) => (
                      <tr key={row.kmLabel}>
                        <td data-label="Titik Jarak" className="mono">
                          {row.kmLabel}
                        </td>
                        <td data-label="Target Pace Segmen" className="mono">
                          {row.segPace}
                        </td>
                        <td data-label="Waktu Kumulatif" className="mono">
                          {row.cumTime}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {tab === 'trail-gap' && (
        <div className="split-workbench">
          <div className="panel" style={{ display: 'grid', gap: '14px' }}>
            <div className="field-group">
              <label htmlFor="gap-dist" className="field-label">
                Jarak Segmen Trail (km)
              </label>
              <input
                id="gap-dist"
                type="number"
                min={0.2}
                step={0.1}
                className="input-control mono"
                value={trailDistKm}
                onChange={(e) =>
                  setTrailDistKm(Math.max(0.1, Number(e.target.value)))
                }
              />
            </div>

            <div className="field-group">
              <label htmlFor="gap-elev" className="field-label">
                Perubahan Elevasi Bersih (m, isi negatif untuk turunan)
              </label>
              <input
                id="gap-elev"
                type="number"
                step={10}
                className="input-control mono"
                value={trailElevDeltaM}
                onChange={(e) => setTrailElevDeltaM(Number(e.target.value))}
              />
            </div>

            <div className="field-group">
              <label htmlFor="gap-time" className="field-label">
                Durasi Tempuh Segmen (menit)
              </label>
              <input
                id="gap-time"
                type="number"
                min={1}
                className="input-control mono"
                value={trailDurationMin}
                onChange={(e) =>
                  setTrailDurationMin(Math.max(1, Number(e.target.value)))
                }
              />
            </div>

            <div className="field-group">
              <label htmlFor="gap-surf" className="field-label">
                Karakter Permukaan Trail
              </label>
              <select
                id="gap-surf"
                className="select-control"
                value={surfaceFactor}
                onChange={(e) => setSurfaceFactor(Number(e.target.value))}
              >
                <option value={1.04}>Jalan Makadam / Gravel Padat (1.04x)</option>
                <option value={1.08}>Single Track Tanah Hutan (1.08x)</option>
                <option value={1.16}>Akar Licin & Lumpur Basah (1.16x)</option>
                <option value={1.24}>Batu Teknis / Pasir Vulkanik (1.24x)</option>
              </select>
            </div>
          </div>

          <div className="panel" style={{ display: 'grid', gap: '16px' }}>
            <div className="three-col-grid">
              <div className="inset-box">
                <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                  Setara Pace Datar (GAP)
                </div>
                <div
                  className="mono"
                  style={{
                    fontSize: '1.45rem',
                    fontWeight: 700,
                    color: 'var(--text-accent)',
                  }}
                >
                  {formatPace(gapPaceSec)} /km
                </div>
              </div>
              <div className="inset-box">
                <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                  Pace Aktual di Medan
                </div>
                <div
                  className="mono"
                  style={{ fontSize: '1.45rem', fontWeight: 700 }}
                >
                  {formatPace(actualTrailPaceSec)} /km
                </div>
              </div>
              <div className="inset-box">
                <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                  Gradien Rata-Rata
                </div>
                <div
                  className="mono"
                  style={{ fontSize: '1.45rem', fontWeight: 700 }}
                >
                  {gradePct >= 0 ? `+${gradePct.toFixed(1)}%` : `${gradePct.toFixed(1)}%`}
                </div>
              </div>
            </div>

            <div className="inset-box" style={{ fontSize: '0.9rem' }}>
              <strong>Rekomendasi Teknik Medan:</strong>{' '}
              {gradePct > 12
                ? 'Gradien di atas +12%: transisi ke power hiking (tangan menekan paha atau gunakan trekking pole) lebih hemat oksigen dibanding memaksakan berlari.'
                : gradePct > 5
                ? 'Gradien tanjakan moderat (+5% s/d +12%): perpendek langkah, jaga cadence sekitar 170+ spm, dan arahkan pandangan 3 meter ke depan.'
                : gradePct < -12
                ? 'Turunan curam (<-12%): buka siku sedikit untuk keseimbangan, daratkan kaki tepat di bawah pusat gravitasi agar quadriceps tidak cepat terbakar.'
                : 'Gradien landai: pertahankan ritme napas aerobik dan waspadai pijakan akar/batu.'}
            </div>
          </div>
        </div>
      )}

      {tab === 'trek-naismith' && (
        <div className="split-workbench">
          <div className="panel" style={{ display: 'grid', gap: '14px' }}>
            <div className="two-col-grid">
              <div className="field-group">
                <label htmlFor="tk-dist" className="field-label">
                  Jarak Jalur Pendakian (km)
                </label>
                <input
                  id="tk-dist"
                  type="number"
                  min={0.5}
                  step={0.1}
                  className="input-control mono"
                  value={trekDistKm}
                  onChange={(e) =>
                    setTrekDistKm(Math.max(0.5, Number(e.target.value)))
                  }
                />
              </div>

              <div className="field-group">
                <label htmlFor="tk-pack" className="field-label">
                  Berat Carrier / Daypack (kg)
                </label>
                <input
                  id="tk-pack"
                  type="number"
                  min={0}
                  max={35}
                  className="input-control mono"
                  value={packWeightKg}
                  onChange={(e) =>
                    setPackWeightKg(Math.max(0, Number(e.target.value)))
                  }
                />
              </div>
            </div>

            <div className="two-col-grid">
              <div className="field-group">
                <label htmlFor="tk-gain" className="field-label">
                  Total Tanjakan / Elev Gain (+m)
                </label>
                <input
                  id="tk-gain"
                  type="number"
                  min={0}
                  step={25}
                  className="input-control mono"
                  value={trekGainM}
                  onChange={(e) =>
                    setTrekGainM(Math.max(0, Number(e.target.value)))
                  }
                />
              </div>

              <div className="field-group">
                <label htmlFor="tk-loss" className="field-label">
                  Total Turunan / Elev Loss (-m)
                </label>
                <input
                  id="tk-loss"
                  type="number"
                  min={0}
                  step={25}
                  className="input-control mono"
                  value={trekLossM}
                  onChange={(e) =>
                    setTrekLossM(Math.max(0, Number(e.target.value)))
                  }
                />
              </div>
            </div>

            <div className="field-group">
              <label htmlFor="tk-alt" className="field-label">
                Elevasi Titik Tertinggi / Puncak (mdpl)
              </label>
              <input
                id="tk-alt"
                type="number"
                min={0}
                max={5000}
                step={50}
                className="input-control mono"
                value={summitAltM}
                onChange={(e) =>
                  setSummitAltM(Math.max(0, Number(e.target.value)))
                }
              />
            </div>
          </div>

          <div className="panel" style={{ display: 'grid', gap: '16px' }}>
            <div className="three-col-grid">
              <div className="inset-box">
                <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                  Total Estimasi Pendakian
                </div>
                <div
                  className="mono"
                  style={{
                    fontSize: '1.4rem',
                    fontWeight: 700,
                    color: 'var(--text-accent)',
                  }}
                >
                  {Math.floor(totalTrekHours)}j{' '}
                  {Math.round((totalTrekHours % 1) * 60)}m
                </div>
              </div>
              <div className="inset-box">
                <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                  Waktu Bergerak Aktif
                </div>
                <div
                  className="mono"
                  style={{ fontSize: '1.4rem', fontWeight: 700 }}
                >
                  {Math.floor(movingHours)}j{' '}
                  {Math.round((movingHours % 1) * 60)}m
                </div>
              </div>
              <div className="inset-box">
                <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                  Cadangan Air Minimal
                </div>
                <div
                  className="mono"
                  style={{ fontSize: '1.4rem', fontWeight: 700 }}
                >
                  {waterLiters} Liter
                </div>
              </div>
            </div>

            <div className="inset-box" style={{ fontSize: '0.9rem' }}>
              <div>
                <strong>Rincian Perhitungan Naismith + Koreksi Beban:</strong>
              </div>
              <ul style={{ margin: '8px 0 0', paddingLeft: '18px' }}>
                <li>
                  Jeda istirahat terjadwal sudah termasuk{' '}
                  <strong className="mono">
                    {Math.round(restHours * 60)} menit
                  </strong>{' '}
                  (10-12 menit setiap jam pendakian).
                </li>
                <li>
                  Faktor koreksi beban carrier {packWeightKg} kg:{' '}
                  <strong className="mono">
                    +{Math.round((packMultiplier - 1) * 100)}%
                  </strong>{' '}
                  waktu tempuh.
                </li>
                {summitAltM > 2400 && (
                  <li>
                    Koreksi tipisnya oksigen di atas 2.400 mdpl ({summitAltM}{' '}
                    mdpl):{' '}
                    <strong className="mono">
                      +{Math.round((altitudeMultiplier - 1) * 100)}%
                    </strong>{' '}
                    waktu tempuh.
                  </li>
                )}
              </ul>
            </div>
          </div>
        </div>
      )}

      {tab === 'zones' && (
        <div className="split-workbench">
          <div className="panel" style={{ display: 'grid', gap: '14px' }}>
            <div className="field-group">
              <label htmlFor="zn-dist" className="field-label">
                Jarak Tes Lari / Lomba Terakhir (km)
              </label>
              <select
                id="zn-dist"
                className="select-control"
                value={refRaceKm}
                onChange={(e) => setRefRaceKm(Number(e.target.value))}
              >
                <option value={3}>Tes Cooper / 3 km</option>
                <option value={5}>Lomba / Time Trial 5K</option>
                <option value={10}>Lomba / Time Trial 10K</option>
                <option value={21.0975}>Half Marathon (21.1K)</option>
              </select>
            </div>

            <div className="field-group">
              <label htmlFor="zn-min" className="field-label">
                Waktu Tempuh Tes Tersebut (menit)
              </label>
              <input
                id="zn-min"
                type="number"
                min={8}
                max={300}
                className="input-control mono"
                value={refRaceMin}
                onChange={(e) =>
                  setRefRaceMin(Math.max(5, Number(e.target.value)))
                }
              />
            </div>

            <div className="two-col-grid">
              <div className="field-group">
                <label htmlFor="zn-maxhr" className="field-label">
                  Detak Jantung Maks (Max HR)
                </label>
                <input
                  id="zn-maxhr"
                  type="number"
                  min={120}
                  max={225}
                  className="input-control mono"
                  value={maxHr}
                  onChange={(e) => setMaxHr(Number(e.target.value))}
                />
              </div>

              <div className="field-group">
                <label htmlFor="zn-resthr" className="field-label">
                  HR Istirahat Bangun Tidur
                </label>
                <input
                  id="zn-resthr"
                  type="number"
                  min={35}
                  max={105}
                  className="input-control mono"
                  value={restHr}
                  onChange={(e) => setRestHr(Number(e.target.value))}
                />
              </div>
            </div>

            <div className="inset-box">
              <div
                style={{
                  fontSize: '0.8rem',
                  color: 'var(--text-muted)',
                  marginBottom: '6px',
                }}
              >
                Prediksi Waktu Ekuivalen (Formula Riegel)
              </div>
              <div
                className="two-col-grid mono"
                style={{ fontSize: '0.86rem' }}
              >
                <div>5K: {formatDuration(riegelPredict(5))}</div>
                <div>10K: {formatDuration(riegelPredict(10))}</div>
                <div>HM: {formatDuration(riegelPredict(21.0975))}</div>
                <div>FM: {formatDuration(riegelPredict(42.195))}</div>
              </div>
            </div>
          </div>

          <div className="panel">
            <div className="table-scroll">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Zona Latihan</th>
                    <th>Detak Jantung (Karvonen)</th>
                    <th>Rentang Pace</th>
                    <th>Fungsi Fisiologis</th>
                  </tr>
                </thead>
                <tbody>
                  {zones.map((z) => (
                    <tr key={z.zone}>
                      <td data-label="Zona Latihan" style={{ fontWeight: 600 }}>
                        {z.zone}
                      </td>
                      <td data-label="Detak Jantung" className="mono">
                        {z.hr}
                      </td>
                      <td data-label="Rentang Pace" className="mono">
                        {z.pace}
                      </td>
                      <td data-label="Fungsi Fisiologis" className="td-stack">
                        <span>{z.purpose}</span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
