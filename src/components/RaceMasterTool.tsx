import React, { useEffect, useState } from 'react';
import { Discipline, GpxRouteItem, RaceCheckpoint } from '../types';

const DEFAULT_CHECKPOINTS: RaceCheckpoint[] = [
  {
    id: 'cp-1',
    name: 'WS 1 / Pintu Hutan',
    distanceKm: 6.5,
    elevGainM: 310,
    elevLossM: 90,
    cutOffMinutes: 95,
    nutritionPlan: '1 Gel (25g karbo) + 350 ml air elektrolit',
  },
  {
    id: 'cp-2',
    name: 'WS 2 / Punggungan Tengah',
    distanceKm: 13.8,
    elevGainM: 640,
    elevLossM: 180,
    cutOffMinutes: 220,
    nutritionPlan: '1 Gel + 1 pisang + isi ulang softflask 500 ml',
  },
  {
    id: 'cp-3',
    name: 'WS 3 / Lembah Sungai',
    distanceKm: 19.4,
    elevGainM: 180,
    elevLossM: 720,
    cutOffMinutes: 310,
    nutritionPlan: 'Kapsul garam + 400 ml air + kurma/wafel',
  },
  {
    id: 'cp-4',
    name: 'Garis Finish',
    distanceKm: 25.0,
    elevGainM: 220,
    elevLossM: 360,
    cutOffMinutes: 420,
    nutritionPlan: '200 ml air + recovery karbohidrat-protein',
  },
];

function formatClock(startHHMM: string, elapsedMin: number): string {
  const [hh, mm] = startHHMM.split(':').map((n) => Number(n) || 0);
  const totalMin = (hh * 60 + mm + Math.round(elapsedMin)) % (24 * 60);
  const outH = Math.floor(totalMin / 60);
  const outM = totalMin % 60;
  return `${String(outH).padStart(2, '0')}:${String(outM).padStart(2, '0')}`;
}

function formatElapsed(min: number): string {
  const total = Math.max(0, Math.round(min));
  const h = Math.floor(total / 60);
  const m = total % 60;
  return `${h}j ${String(m).padStart(2, '0')}m`;
}

interface RaceMasterToolProps {
  importedRoute: GpxRouteItem | null;
}

export const RaceMasterTool: React.FC<RaceMasterToolProps> = ({
  importedRoute,
}) => {
  const [eventName, setEventName] = useState<string>('Strategi Mountain Trail 25K');
  const [discipline, setDiscipline] = useState<Discipline>('TRAIL');
  const [startTime, setStartTime] = useState<string>('05:30');
  const [baseFlatPaceMin, setBaseFlatPaceMin] = useState<number>(6.2);
  const [fatiguePct, setFatiguePct] = useState<number>(8);
  const [checkpoints, setCheckpoints] =
    useState<RaceCheckpoint[]>(DEFAULT_CHECKPOINTS);

  // Add checkpoint form
  const [cpName, setCpName] = useState('');
  const [cpKm, setCpKm] = useState<number>(10);
  const [cpGain, setCpGain] = useState<number>(200);
  const [cpCot, setCpCot] = useState<string>('150');
  const [cpNutri, setCpNutri] = useState('1 Gel + 400 ml air');

  useEffect(() => {
    if (!importedRoute) return;
    setEventName(`Strategi Rute: ${importedRoute.title}`);
    setDiscipline(importedRoute.discipline);
    setBaseFlatPaceMin(
      importedRoute.discipline === 'ROAD'
        ? 5.5
        : importedRoute.discipline === 'TRAIL'
        ? 6.5
        : 13.5
    );
    const totalKm = Math.max(1, importedRoute.distanceKm);
    const ratios = [0.33, 0.66, 1.0];
    setCheckpoints(
      ratios.map((r, i) => ({
        id: `imp-${i}-${Date.now()}`,
        name:
          i === 2
            ? `Finish (${importedRoute.city})`
            : `Pos / Checkpoint ${i + 1}`,
        distanceKm: Number((totalKm * r).toFixed(2)),
        elevGainM: Math.round(importedRoute.elevGainM / 3),
        elevLossM: Math.round(importedRoute.elevLossM / 3),
        cutOffMinutes: null,
        nutritionPlan:
          i === 2
            ? 'Hidrasi pemulihan di garis akhir'
            : '350-500 ml air + 30g karbohidrat',
      }))
    );
  }, [importedRoute]);

  const sortedCps = [...checkpoints].sort(
    (a, b) => a.distanceKm - b.distanceKm
  );

  let cumulativeMin = 0;
  let prevKm = 0;
  const maxDist = sortedCps[sortedCps.length - 1]?.distanceKm || 1;

  const computedRows = sortedCps.map((cp) => {
    const segKm = Math.max(0.1, cp.distanceKm - prevKm);
    const progressFactor = 1 + (cp.distanceKm / maxDist) * (fatiguePct / 100);
    // Climb time penalty: 1 min per 15m gain for runners, 1 min per 10m gain for trekking
    const climbDivisor = discipline === 'TREK' ? 10 : 15;
    const descentPenalty = cp.elevLossM / 45;
    const segMin =
      segKm * baseFlatPaceMin * progressFactor +
      cp.elevGainM / climbDivisor +
      descentPenalty;

    cumulativeMin += segMin;
    prevKm = cp.distanceKm;

    const cotMargin =
      cp.cutOffMinutes !== null
        ? Math.round(cp.cutOffMinutes - cumulativeMin)
        : null;

    return {
      ...cp,
      segKm: Number(segKm.toFixed(2)),
      segPace: (segMin / segKm).toFixed(2),
      elapsedMin: cumulativeMin,
      clockArrival: formatClock(startTime, cumulativeMin),
      cotMargin,
    };
  });

  const handleAddCp = (e: React.FormEvent) => {
    e.preventDefault();
    if (!cpName.trim()) return;
    const next: RaceCheckpoint = {
      id: `cp-${Date.now()}`,
      name: cpName.trim(),
      distanceKm: cpKm,
      elevGainM: cpGain,
      elevLossM: Math.round(cpGain * 0.5),
      cutOffMinutes: cpCot.trim() ? Number(cpCot) : null,
      nutritionPlan: cpNutri.trim() || 'Air + Elektrolit',
    };
    setCheckpoints([...checkpoints, next]);
    setCpName('');
  };

  const downloadCsvPaceBand = () => {
    const header =
      'Checkpoint,Jarak Kumulatif (km),Elev Gain Segmen (+m),Estimasi Durasi,Jam Tiba,Cut-Off (menit),Margin COT (menit),Rencana Nutrisi\n';
    const body = computedRows
      .map(
        (r) =>
          `"${r.name}",${r.distanceKm},${r.elevGainM},"${formatElapsed(
            r.elapsedMin
          )}","${r.clockArrival}",${r.cutOffMinutes ?? ''},${
            r.cotMargin ?? ''
          },"${r.nutritionPlan.replace(/"/g, '""')}"`
      )
      .join('\n');
    const blob = new Blob([header + body], {
      type: 'text/csv;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'yuklari-race-master-plan.csv';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const hasTightOrFailedCot = computedRows.some(
    (r) => r.cotMargin !== null && r.cotMargin < 15
  );

  return (
    <section aria-labelledby="rm-heading">
      <div className="page-header">
        <div>
          <h1 id="rm-heading" className="page-title">
            Race Master & Checkpoint Planner
          </h1>
          <p className="page-desc">
            Susun strategi waktu tiba tiap Water Station atau Pos Pendakian,
            pantau batas aman Cut-Off Time (COT), dan jadwalkan asupan nutrisi
            per segmen.
          </p>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px' }}>
          <button
            type="button"
            className="btn btn-primary"
            disabled={computedRows.length === 0}
            onClick={downloadCsvPaceBand}
          >
            Unduh Tabel Strategi (.CSV)
          </button>
        </div>
      </div>

      {hasTightOrFailedCot && (
        <div className="status-banner warn" role="alert">
          <span>
            Perhatian COT: Terdapat checkpoint dengan selisih waktu kurang dari
            15 menit atau melewati batas Cut-Off Time. Pertimbangkan menaikkan
            pace dasar atau memangkas waktu berhenti di pos.
          </span>
        </div>
      )}

      <div
        className="panel"
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 180px), 1fr))',
          gap: '14px',
          marginBottom: '20px',
        }}
      >
        <div className="field-group">
          <label htmlFor="rm-name" className="field-label">
            Nama Event / Pendakian
          </label>
          <input
            id="rm-name"
            className="input-control"
            value={eventName}
            onChange={(e) => setEventName(e.target.value)}
          />
        </div>

        <div className="field-group">
          <label htmlFor="rm-disc" className="field-label">
            Kategori Medan
          </label>
          <select
            id="rm-disc"
            className="select-control"
            value={discipline}
            onChange={(e) => setDiscipline(e.target.value as Discipline)}
          >
            <option value="ROAD">ROAD (Jalan Raya)</option>
            <option value="TRAIL">TRAIL (Lintas Alam)</option>
            <option value="TREK">TREK (Pendakian Gunung)</option>
          </select>
        </div>

        <div className="field-group">
          <label htmlFor="rm-start" className="field-label">
            Jam Flag-Off / Start
          </label>
          <input
            id="rm-start"
            type="time"
            className="input-control mono"
            value={startTime}
            onChange={(e) => setStartTime(e.target.value)}
          />
        </div>

        <div className="field-group">
          <label htmlFor="rm-pace" className="field-label">
            Pace Dasar Datar (menit/km)
          </label>
          <input
            id="rm-pace"
            type="number"
            min={3}
            max={25}
            step={0.1}
            className="input-control mono"
            value={baseFlatPaceMin}
            onChange={(e) =>
              setBaseFlatPaceMin(Math.max(2.5, Number(e.target.value)))
            }
          />
        </div>

        <div className="field-group">
          <label htmlFor="rm-fat" className="field-label">
            Faktor Kelelahan Akhir ({fatiguePct}%)
          </label>
          <input
            id="rm-fat"
            type="number"
            min={0}
            max={35}
            className="input-control mono"
            value={fatiguePct}
            onChange={(e) =>
              setFatiguePct(Math.max(0, Number(e.target.value)))
            }
          />
        </div>
      </div>

      {computedRows.length === 0 ? (
        <div className="panel" style={{ textAlign: 'center', padding: '32px 20px', marginBottom: '20px' }}>
          <h2 style={{ marginTop: 0, fontSize: '1.15rem' }}>
            Daftar Checkpoint Masih Kosong
          </h2>
          <p style={{ color: 'var(--text-secondary)', maxWidth: '50ch', margin: '8px auto 18px' }}>
            Tambahkan minimal satu Water Station atau Pos Pendakian melalui
            formulir di bawah, atau muat template lomba Trail 25K.
          </p>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => setCheckpoints(DEFAULT_CHECKPOINTS)}
          >
            Muat Template Trail 25K
          </button>
        </div>
      ) : (
        <div className="panel" style={{ marginBottom: '20px' }}>
          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: '10px',
              marginBottom: '12px',
            }}
          >
            <h2 style={{ margin: 0, fontSize: '1.08rem' }}>{eventName}</h2>
            <button
              type="button"
              className="btn btn-compact"
              onClick={() => setCheckpoints([])}
            >
              Kosongkan Semua Pos
            </button>
          </div>

          <div className="table-scroll">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Pos / WS</th>
                  <th>Jarak</th>
                  <th>Tanjakan Segmen</th>
                  <th>Target Durasi</th>
                  <th>Jam Tiba</th>
                  <th>Status COT</th>
                  <th>Rencana Nutrisi</th>
                  <th>Aksi</th>
                </tr>
              </thead>
              <tbody>
                {computedRows.map((row) => (
                  <tr key={row.id}>
                    <td data-label="Pos / WS" style={{ fontWeight: 600 }}>
                      {row.name}
                    </td>
                    <td data-label="Jarak" className="mono">
                      {row.distanceKm} km
                    </td>
                    <td
                      data-label="Tanjakan Segmen"
                      className="mono"
                      style={{ color: 'var(--gain-ink)' }}
                    >
                      +{row.elevGainM} m
                    </td>
                    <td data-label="Target Durasi" className="mono">
                      {formatElapsed(row.elapsedMin)}
                    </td>
                    <td
                      data-label="Jam Tiba"
                      className="mono"
                      style={{ fontWeight: 700, color: 'var(--text-accent)' }}
                    >
                      {row.clockArrival}
                    </td>
                    <td data-label="Status COT" className="mono">
                      {row.cotMargin === null ? (
                        'Tanpa COT'
                      ) : row.cotMargin >= 15 ? (
                        <span style={{ color: 'var(--gain-ink)' }}>
                          Aman (+{row.cotMargin}m)
                        </span>
                      ) : row.cotMargin >= 0 ? (
                        <span style={{ color: 'var(--warn-ink)' }}>
                          Ketat (+{row.cotMargin}m)
                        </span>
                      ) : (
                        <span style={{ color: 'var(--loss-ink)' }}>
                          Lewat COT ({row.cotMargin}m)
                        </span>
                      )}
                    </td>
                    <td data-label="Rencana Nutrisi" className="td-stack">
                      <span>{row.nutritionPlan}</span>
                    </td>
                    <td data-label="Aksi">
                      <button
                        type="button"
                        className="btn btn-compact"
                        onClick={() =>
                          setCheckpoints((prev) =>
                            prev.filter((item) => item.id !== row.id)
                          )
                        }
                      >
                        Hapus
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <form
        className="panel"
        onSubmit={handleAddCp}
        style={{ display: 'grid', gap: '14px' }}
      >
        <h2 style={{ margin: 0, fontSize: '1.05rem' }}>
          Tambah Water Station / Pos Pendakian
        </h2>
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 170px), 1fr))',
            gap: '12px',
          }}
        >
          <div className="field-group">
            <label htmlFor="cp-name" className="field-label">
              Nama Pos / WS
            </label>
            <input
              id="cp-name"
              className="input-control"
              required
              value={cpName}
              onChange={(e) => setCpName(e.target.value)}
              placeholder="Contoh: Pos 3 Sabana"
            />
          </div>

          <div className="field-group">
            <label htmlFor="cp-km" className="field-label">
              Jarak Kumulatif (km)
            </label>
            <input
              id="cp-km"
              type="number"
              min={0.5}
              step={0.1}
              required
              className="input-control mono"
              value={cpKm}
              onChange={(e) => setCpKm(Number(e.target.value))}
            />
          </div>

          <div className="field-group">
            <label htmlFor="cp-gain" className="field-label">
              Elev Gain Segmen (+m)
            </label>
            <input
              id="cp-gain"
              type="number"
              min={0}
              step={10}
              className="input-control mono"
              value={cpGain}
              onChange={(e) => setCpGain(Number(e.target.value))}
            />
          </div>

          <div className="field-group">
            <label htmlFor="cp-cot" className="field-label">
              Batas COT (menit, opsional)
            </label>
            <input
              id="cp-cot"
              type="number"
              min={10}
              className="input-control mono"
              value={cpCot}
              onChange={(e) => setCpCot(e.target.value)}
              placeholder="Kosongkan jika tanpa COT"
            />
          </div>

          <div className="field-group">
            <label htmlFor="cp-nutri" className="field-label">
              Target Nutrisi & Hidrasi
            </label>
            <input
              id="cp-nutri"
              className="input-control"
              value={cpNutri}
              onChange={(e) => setCpNutri(e.target.value)}
              placeholder="Contoh: 1 Gel + 400ml air"
            />
          </div>
        </div>

        <div>
          <button type="submit" className="btn btn-primary">
            + Tambahkan Checkpoint
          </button>
        </div>
      </form>
    </section>
  );
};
