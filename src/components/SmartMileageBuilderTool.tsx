import React, { useMemo, useState } from 'react';

export const SmartMileageBuilderTool: React.FC = () => {
  const [startKm, setStartKm] = useState<number>(20);
  const [startElevM, setStartElevM] = useState<number>(250);
  const [weeklyRatePct, setWeeklyRatePct] = useState<number>(10);
  const [weeks, setWeeks] = useState<number>(10);
  const [cutbackCycle, setCutbackCycle] = useState<3 | 4>(4);

  const schedule = useMemo(() => {
    const rows: Array<{
      week: number;
      type: 'BUILD' | 'RECOVERY';
      km: number;
      elevM: number;
      longRunKm: number;
      deltaPct: number;
    }> = [];

    let currentBaseKm = startKm;
    let currentBaseElev = startElevM;

    for (let w = 1; w <= weeks; w++) {
      const isRecovery = w > 1 && w % cutbackCycle === 0;
      if (w === 1) {
        rows.push({
          week: 1,
          type: 'BUILD',
          km: Number(startKm.toFixed(1)),
          elevM: Math.round(startElevM),
          longRunKm: Number((startKm * 0.36).toFixed(1)),
          deltaPct: 0,
        });
        continue;
      }

      if (isRecovery) {
        const recKm = currentBaseKm * 0.75;
        const recElev = currentBaseElev * 0.75;
        rows.push({
          week: w,
          type: 'RECOVERY',
          km: Number(recKm.toFixed(1)),
          elevM: Math.round(recElev),
          longRunKm: Number((recKm * 0.34).toFixed(1)),
          deltaPct: -25,
        });
      } else {
        const prevBuildKm = currentBaseKm;
        currentBaseKm = currentBaseKm * (1 + weeklyRatePct / 100);
        currentBaseElev = currentBaseElev * (1 + weeklyRatePct / 100);
        const pct =
          prevBuildKm > 0
            ? Math.round(((currentBaseKm - prevBuildKm) / prevBuildKm) * 100)
            : 0;
        rows.push({
          week: w,
          type: 'BUILD',
          km: Number(currentBaseKm.toFixed(1)),
          elevM: Math.round(currentBaseElev),
          longRunKm: Number((currentBaseKm * 0.36).toFixed(1)),
          deltaPct: pct,
        });
      }
    }

    return rows;
  }, [startKm, startElevM, weeklyRatePct, weeks, cutbackCycle]);

  const maxKm = Math.max(...schedule.map((s) => s.km), 1);
  const isRiskyRate = weeklyRatePct > 12;

  return (
    <section aria-labelledby="mb-heading">
      <div className="page-header">
        <div>
          <h1 id="mb-heading" className="page-title">
            Smart Mileage & Vertical Builder
          </h1>
          <p className="page-desc">
            Rancang kenaikan jarak mingguan (km) sekaligus akumulasi tanjakan
            vertikal (+m) secara bertahap dengan minggu deload otomatis guna
            mencegah cedera tendon dan shin splints.
          </p>
        </div>
      </div>

      {isRiskyRate && (
        <div className="status-banner warn" role="alert">
          <span>
            Kenaikan <strong>{weeklyRatePct}% per minggu</strong> melampaui
            ambang aman jaringan ikat (&le; 10-12%). Risiko cedera overuse
            meningkat tajam terutama pada jalur trail dan beban turun gunung.
          </span>
          <button
            type="button"
            className="btn btn-compact"
            onClick={() => setWeeklyRatePct(10)}
          >
            Turunkan ke Batas Aman 10%
          </button>
        </div>
      )}

      <div className="split-workbench">
        <div className="panel" style={{ display: 'grid', gap: '14px' }}>
          <div className="field-group">
            <label htmlFor="mb-km" className="field-label">
              Mileage Mingguan Saat Ini (km/minggu)
            </label>
            <input
              id="mb-km"
              type="number"
              min={5}
              max={200}
              className="input-control mono"
              value={startKm}
              onChange={(e) => setStartKm(Math.max(1, Number(e.target.value)))}
            />
          </div>

          <div className="field-group">
            <label htmlFor="mb-elev" className="field-label">
              Total Elevasi Mingguan Saat Ini (+m/minggu)
            </label>
            <input
              id="mb-elev"
              type="number"
              min={0}
              max={10000}
              step={50}
              className="input-control mono"
              value={startElevM}
              onChange={(e) =>
                setStartElevM(Math.max(0, Number(e.target.value)))
              }
            />
          </div>

          <div className="field-group">
            <label htmlFor="mb-rate" className="field-label">
              Persentase Kenaikan Tiap Minggu Build ({weeklyRatePct}%)
            </label>
            <input
              id="mb-rate"
              type="range"
              min={5}
              max={20}
              step={1}
              value={weeklyRatePct}
              onChange={(e) => setWeeklyRatePct(Number(e.target.value))}
              style={{ minHeight: '44px' }}
            />
          </div>

          <div className="two-col-grid">
            <div className="field-group">
              <label htmlFor="mb-weeks" className="field-label">
                Durasi Siklus (Minggu)
              </label>
              <select
                id="mb-weeks"
                className="select-control"
                value={weeks}
                onChange={(e) => setWeeks(Number(e.target.value))}
              >
                <option value={6}>6 Minggu</option>
                <option value={8}>8 Minggu</option>
                <option value={10}>10 Minggu</option>
                <option value={12}>12 Minggu</option>
                <option value={16}>16 Minggu</option>
              </select>
            </div>

            <div className="field-group">
              <label htmlFor="mb-cut" className="field-label">
                Siklus Minggu Pemulihan
              </label>
              <select
                id="mb-cut"
                className="select-control"
                value={cutbackCycle}
                onChange={(e) =>
                  setCutbackCycle(Number(e.target.value) as 3 | 4)
                }
              >
                <option value={3}>Tiap Minggu ke-3 (-25%)</option>
                <option value={4}>Tiap Minggu ke-4 (-25%)</option>
              </select>
            </div>
          </div>

          <div className="inset-box">
            <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
              Puncak Volume di Akhir Siklus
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
              {maxKm.toFixed(1)} km / +{Math.max(...schedule.map((s) => s.elevM))}{' '}
              m
            </div>
          </div>
        </div>

        <div className="panel" style={{ display: 'grid', gap: '16px' }}>
          <h2 style={{ margin: 0, fontSize: '1.05rem' }}>
            Progresi Volume & Tanjakan Mingguan ({weeks} Minggu)
          </h2>

          <div style={{ display: 'grid', gap: '10px' }}>
            {schedule.map((row) => {
              const barPct = Math.max(8, Math.round((row.km / maxKm) * 100));
              return (
                <div key={row.week} className="inset-box">
                  <div
                    style={{
                      display: 'flex',
                      flexWrap: 'wrap',
                      justifyContent: 'space-between',
                      gap: '8px',
                      marginBottom: '6px',
                      fontSize: '0.86rem',
                    }}
                  >
                    <strong>
                      Minggu {row.week}{' '}
                      {row.type === 'RECOVERY'
                        ? '(Pemulihan -25%)'
                        : row.deltaPct > 0
                        ? `(+${row.deltaPct}%)`
                        : '(Awal)'}
                    </strong>
                    <span className="mono">
                      {row.km} km | Long Run {row.longRunKm} km |{' '}
                      <span style={{ color: 'var(--gain-ink)' }}>
                        +{row.elevM} m
                      </span>
                    </span>
                  </div>
                  <div
                    style={{
                      width: '100%',
                      height: '12px',
                      background: 'var(--bg-canvas)',
                      borderRadius: '6px',
                      border: '1px solid var(--border-subtle)',
                      overflow: 'hidden',
                    }}
                  >
                    <div
                      style={{
                        width: `${barPct}%`,
                        height: '100%',
                        background:
                          row.type === 'RECOVERY'
                            ? 'var(--gain-ink)'
                            : 'var(--accent-fill)',
                      }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
};
