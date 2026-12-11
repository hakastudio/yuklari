import React, { useEffect, useState } from 'react';

const TRACK_DISTANCES = [
  { meters: 200, label: '200 m (0.5 Putaran)' },
  { meters: 300, label: '300 m (0.75 Putaran)' },
  { meters: 400, label: '400 m (1 Putaran Standar)' },
  { meters: 600, label: '600 m (1.5 Putaran)' },
  { meters: 800, label: '800 m (2 Putaran)' },
  { meters: 1000, label: '1.000 m (2.5 Putaran)' },
  { meters: 1200, label: '1.200 m (3 Putaran)' },
  { meters: 1600, label: '1.600 m (4 Putaran / Mile)' },
];

function fmtStopwatch(ms: number): string {
  const totalTenths = Math.floor(ms / 100);
  const tenths = totalTenths % 10;
  const totalSec = Math.floor(totalTenths / 10);
  const s = totalSec % 60;
  const m = Math.floor(totalSec / 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${tenths}`;
}

export const CoachTrackmasterTool: React.FC = () => {
  const [paceMin, setPaceMin] = useState<number>(4);
  const [paceSec, setPaceSec] = useState<number>(30);
  const [repDistanceM, setRepDistanceM] = useState<number>(400);
  const [repsCount, setRepsCount] = useState<number>(8);

  // Live Lap Timer
  const [running, setRunning] = useState<boolean>(false);
  const [elapsedMs, setElapsedMs] = useState<number>(0);
  const [laps, setLaps] = useState<Array<{ num: number; lapMs: number; totalMs: number }>>([]);

  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => {
      setElapsedMs((prev) => prev + 100);
    }, 100);
    return () => window.clearInterval(id);
  }, [running]);

  const paceTotalSecPerKm = paceMin * 60 + paceSec;
  const targetRepSec = (paceTotalSecPerKm * repDistanceM) / 1000;
  const recommendedRestSec = Math.round(
    repDistanceM <= 400 ? targetRepSec * 0.85 : targetRepSec * 0.65
  );

  const recordLap = () => {
    const prevTotal = laps.length > 0 ? laps[0].totalMs : 0;
    const lapMs = elapsedMs - prevTotal;
    setLaps((prev) => [
      { num: prev.length + 1, lapMs, totalMs: elapsedMs },
      ...prev,
    ]);
  };

  const resetStopwatch = () => {
    setRunning(false);
    setElapsedMs(0);
    setLaps([]);
  };

  return (
    <section aria-labelledby="tm-heading">
      <div className="page-header">
        <div>
          <h1 id="tm-heading" className="page-title">
            Coach Trackmaster (Lintasan 400m)
          </h1>
          <p className="page-desc">
            Kalkulator split interval lintasan atletik 400 meter lengkap dengan
            pencatat waktu putaran (Live Lap Stopwatch) untuk memantau akurasi
            pace tiap repetisi.
          </p>
        </div>
      </div>

      <div className="split-workbench">
        <div className="panel" style={{ display: 'grid', gap: '16px' }}>
          <h2 style={{ margin: 0, fontSize: '1.08rem' }}>
            Target Sesi Interval Lintasan
          </h2>

          <div className="two-col-grid">
            <div className="field-group">
              <label htmlFor="tm-min" className="field-label">
                Target Pace (Menit / km)
              </label>
              <input
                id="tm-min"
                type="number"
                min={2}
                max={12}
                className="input-control mono"
                value={paceMin}
                onChange={(e) => setPaceMin(Math.max(2, Number(e.target.value)))}
              />
            </div>
            <div className="field-group">
              <label htmlFor="tm-sec" className="field-label">
                Detik / km
              </label>
              <input
                id="tm-sec"
                type="number"
                min={0}
                max={59}
                className="input-control mono"
                value={paceSec}
                onChange={(e) =>
                  setPaceSec(Math.max(0, Math.min(59, Number(e.target.value))))
                }
              />
            </div>
          </div>

          <div className="two-col-grid">
            <div className="field-group">
              <label htmlFor="tm-dist" className="field-label">
                Jarak per Repetisi
              </label>
              <select
                id="tm-dist"
                className="select-control"
                value={repDistanceM}
                onChange={(e) => setRepDistanceM(Number(e.target.value))}
              >
                {TRACK_DISTANCES.map((d) => (
                  <option key={d.meters} value={d.meters}>
                    {d.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="field-group">
              <label htmlFor="tm-reps" className="field-label">
                Jumlah Repetisi
              </label>
              <input
                id="tm-reps"
                type="number"
                min={1}
                max={30}
                className="input-control mono"
                value={repsCount}
                onChange={(e) =>
                  setRepsCount(Math.max(1, Number(e.target.value)))
                }
              />
            </div>
          </div>

          <div className="inset-box">
            <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
              Resep Latihan Hari Ini
            </div>
            <div
              className="mono"
              style={{
                fontSize: '1.25rem',
                fontWeight: 700,
                color: 'var(--text-accent)',
                marginTop: '4px',
              }}
            >
              {repsCount} x {repDistanceM}m @ {targetRepSec.toFixed(1)} detik
            </div>
            <div style={{ fontSize: '0.86rem', color: 'var(--text-secondary)', marginTop: '4px' }}>
              Jogging pemulihan antar set: <strong>{recommendedRestSec} detik</strong>{' '}
              | Total volume inti:{' '}
              <strong>{((repsCount * repDistanceM) / 1000).toFixed(1)} km</strong>
            </div>
          </div>

          <div className="table-scroll">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Jarak Lintasan</th>
                  <th>Putaran</th>
                  <th>Target Split</th>
                </tr>
              </thead>
              <tbody>
                {TRACK_DISTANCES.map((d) => {
                  const sec = (paceTotalSecPerKm * d.meters) / 1000;
                  const m = Math.floor(sec / 60);
                  const rem = (sec % 60).toFixed(1);
                  return (
                    <tr key={d.meters}>
                      <td data-label="Jarak Lintasan" className="mono">
                        {d.meters} m
                      </td>
                      <td data-label="Putaran" className="mono">
                        {(d.meters / 400).toFixed(2)} lap
                      </td>
                      <td
                        data-label="Target Split"
                        className="mono"
                        style={{ fontWeight: 600 }}
                      >
                        {m > 0 ? `${m}m ${rem}d` : `${rem} detik`}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {/* Live Lap Stopwatch */}
        <div className="panel" style={{ display: 'grid', gap: '16px' }}>
          <h2 style={{ margin: 0, fontSize: '1.08rem' }}>
            Stopwatch Pencatat Split Putaran
          </h2>

          <div
            className="inset-box"
            style={{ textAlign: 'center', padding: '22px 14px' }}
          >
            <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
              Waktu Berjalan (Target per repetisi: {targetRepSec.toFixed(1)} dtk)
            </div>
            <div
              className="mono"
              style={{
                fontSize: 'clamp(2.1rem, 4vw, 3rem)',
                fontWeight: 700,
                color: 'var(--text-accent)',
                letterSpacing: '0.02em',
                margin: '6px 0 16px',
              }}
            >
              {fmtStopwatch(elapsedMs)}
            </div>

            <div
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                justifyContent: 'center',
                gap: '10px',
              }}
            >
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => setRunning((r) => !r)}
              >
                {running ? 'Jeda Timer' : elapsedMs > 0 ? 'Lanjutkan' : 'Mulai Lari'}
              </button>
              <button
                type="button"
                className="btn"
                disabled={!running && elapsedMs === 0}
                onClick={recordLap}
              >
                Catat Split ({repDistanceM}m)
              </button>
              <button
                type="button"
                className="btn"
                disabled={elapsedMs === 0 && laps.length === 0}
                onClick={resetStopwatch}
              >
                Reset
              </button>
            </div>
          </div>

          {laps.length === 0 ? (
            <div className="inset-box" style={{ fontSize: '0.88rem' }}>
              Belum ada putaran tercatat. Tekan <strong>Mulai Lari</strong> saat
              atlet berangkat, lalu tekan{' '}
              <strong>Catat Split ({repDistanceM}m)</strong> setiap melewati
              garis lintasan untuk membandingkan deviasi terhadap target.
            </div>
          ) : (
            <div className="table-scroll">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Repetisi</th>
                    <th>Waktu Split</th>
                    <th>Selisih Target</th>
                    <th>Waktu Total</th>
                  </tr>
                </thead>
                <tbody>
                  {laps.map((lap) => {
                    const diffSec = lap.lapMs / 1000 - targetRepSec;
                    const absDiff = Math.abs(diffSec).toFixed(1);
                    return (
                      <tr key={lap.num}>
                        <td data-label="Repetisi" className="mono">
                          Rep #{lap.num}
                        </td>
                        <td
                          data-label="Waktu Split"
                          className="mono"
                          style={{ fontWeight: 600 }}
                        >
                          {fmtStopwatch(lap.lapMs)}
                        </td>
                        <td data-label="Selisih Target" className="mono">
                          {Math.abs(diffSec) <= 1.2 ? (
                            <span style={{ color: 'var(--gain-ink)' }}>
                              Tepat ({diffSec >= 0 ? `+${absDiff}` : `-${absDiff}`}d)
                            </span>
                          ) : diffSec < 0 ? (
                            <span style={{ color: 'var(--gain-ink)' }}>
                              Lebih cepat (-{absDiff}d)
                            </span>
                          ) : (
                            <span style={{ color: 'var(--loss-ink)' }}>
                              Melambat (+{absDiff}d)
                            </span>
                          )}
                        </td>
                        <td data-label="Waktu Total" className="mono">
                          {fmtStopwatch(lap.totalMs)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </section>
  );
};
