import React, { useMemo, useState } from 'react';
import { CalendarSession, Discipline } from '../types';

interface ProgramTarget {
  id: string;
  label: string;
  discipline: Discipline;
  peakKm: number;
  peakElevM: number;
}

const PROGRAM_TARGETS: ProgramTarget[] = [
  {
    id: 'road-5k',
    label: 'Road 5K (Kecepatan & VO2Max)',
    discipline: 'ROAD',
    peakKm: 28,
    peakElevM: 120,
  },
  {
    id: 'road-10k',
    label: 'Road 10K (Threshold & Daya Tahan)',
    discipline: 'ROAD',
    peakKm: 40,
    peakElevM: 180,
  },
  {
    id: 'road-hm',
    label: 'Road Half Marathon 21.1K',
    discipline: 'ROAD',
    peakKm: 54,
    peakElevM: 250,
  },
  {
    id: 'road-fm',
    label: 'Road Full Marathon 42.2K',
    discipline: 'ROAD',
    peakKm: 72,
    peakElevM: 320,
  },
  {
    id: 'trail-25k',
    label: 'Trail Mountain 25K (Tanjakan Teknis)',
    discipline: 'TRAIL',
    peakKm: 48,
    peakElevM: 1450,
  },
  {
    id: 'trail-50k',
    label: 'Trail Ultra 50K (Back-to-Back Long Run)',
    discipline: 'TRAIL',
    peakKm: 68,
    peakElevM: 2300,
  },
  {
    id: 'trek-3000m',
    label: 'Trekking Pendakian Gunung >2.800 mdpl (Carrier)',
    discipline: 'TREK',
    peakKm: 32,
    peakElevM: 1900,
  },
];

interface BuatProgramLariToolProps {
  onImportToCalendar: (sessions: CalendarSession[]) => void;
}

export const BuatProgramLariTool: React.FC<BuatProgramLariToolProps> = ({
  onImportToCalendar,
}) => {
  const [targetId, setTargetId] = useState<string>('road-10k');
  const [weeksCount, setWeeksCount] = useState<number>(8);
  const [daysPerWeek, setDaysPerWeek] = useState<number>(4);
  const [level, setLevel] = useState<'pemula' | 'menengah' | 'kompetitif'>(
    'menengah'
  );
  const [startDate, setStartDate] = useState<string>('2026-12-14');
  const [importFeedback, setImportFeedback] = useState<string>('');

  const target =
    PROGRAM_TARGETS.find((t) => t.id === targetId) ?? PROGRAM_TARGETS[1];

  const levelFactor =
    level === 'pemula' ? 0.78 : level === 'kompetitif' ? 1.18 : 1.0;

  const planWeeks = useMemo(() => {
    const result: Array<{
      weekNum: number;
      phase: string;
      totalKm: number;
      totalElevM: number;
      sessions: Array<{
        dayOffset: number;
        dayName: string;
        title: string;
        km: number;
        elevM: number;
        notes: string;
      }>;
    }> = [];

    for (let w = 1; w <= weeksCount; w++) {
      const isTaper = w === weeksCount;
      const isPreTaper = w === weeksCount - 1 && weeksCount >= 8;
      const isCutback = !isTaper && w % 4 === 0;

      let progressRatio = 0.58 + (w / Math.max(weeksCount - 1, 1)) * 0.42;
      let phase = 'Fase Fondasi Aerobik';

      if (isTaper) {
        progressRatio = 0.48;
        phase = 'Fase Taper & Hari H';
      } else if (isPreTaper) {
        progressRatio = 0.78;
        phase = 'Fase Penajaman (Sharpening)';
      } else if (isCutback) {
        progressRatio *= 0.76;
        phase = 'Minggu Pemulihan (Deload)';
      } else if (w > weeksCount / 2) {
        phase = 'Fase Spesifik Lomba / Medan';
      }

      const weeklyKm = Math.round(target.peakKm * levelFactor * progressRatio);
      const weeklyElev = Math.round(
        target.peakElevM * levelFactor * progressRatio
      );

      const easyKm = Math.max(3, Math.round(weeklyKm * 0.2));
      const qualityKm = Math.max(4, Math.round(weeklyKm * 0.25));
      const longKm = Math.max(6, Math.round(weeklyKm * 0.38));
      const extraKm = Math.max(3, weeklyKm - easyKm - qualityKm - longKm);

      const sessions: Array<{
        dayOffset: number;
        dayName: string;
        title: string;
        km: number;
        elevM: number;
        notes: string;
      }> = [];

      // Day 2 (Tuesday): Quality / Vertical / Stairs
      sessions.push({
        dayOffset: 1,
        dayName: 'Selasa',
        title:
          target.discipline === 'ROAD'
            ? 'Interval / Tempo Run'
            : target.discipline === 'TRAIL'
            ? 'Hill Repeats Tanjakan'
            : 'Naik-Turun Tangga + Beban Ransel',
        km: qualityKm,
        elevM: Math.round(weeklyElev * 0.32),
        notes:
          target.discipline === 'TREK'
            ? 'Gunakan daypack 6-8 kg, jaga langkah pendek stabil di tangga/bukit.'
            : target.discipline === 'TRAIL'
            ? 'Repetisi tanjakan 6x3 menit Z4, jogging turun terkontrol.'
            : 'Pemanasan 1.5 km + inti Z3/Z4 + pendinginan.',
      });

      // Day 4 (Thursday): Easy Aerobic
      sessions.push({
        dayOffset: 3,
        dayName: 'Kamis',
        title:
          target.discipline === 'TREK'
            ? 'Jalan Cepat Aerobik Z2'
            : 'Easy Run Aerobik Z2',
        km: easyKm,
        elevM: Math.round(weeklyElev * 0.14),
        notes: 'Percakapan santai tanpa terengah-engah, fokus ritme napas.',
      });

      // Optional Day 5 (Friday) if 5 days/week
      if (daysPerWeek >= 5) {
        sessions.push({
          dayOffset: 4,
          dayName: 'Jumat',
          title: 'Recovery Shakeout & Penguatan Core',
          km: Math.max(3, Math.round(extraKm * 0.5)),
          elevM: Math.round(weeklyElev * 0.08),
          notes: 'Lari ringan Z1 ditambah 15 menit single-leg squat & plank.',
        });
      }

      // Optional Day 6 (Saturday) if >= 4 days/week
      if (daysPerWeek >= 4) {
        sessions.push({
          dayOffset: 5,
          dayName: 'Sabtu',
          title:
            target.discipline === 'TRAIL'
              ? 'Trail Cadence & Penguatan Kaki'
              : 'Aerobic Strides / Mobility',
          km: daysPerWeek >= 5 ? Math.max(3, Math.round(extraKm * 0.5)) : extraKm,
          elevM: Math.round(weeklyElev * 0.12),
          notes: 'Akhiri dengan 4x80m strides ringan di permukaan rata.',
        });
      }

      // Day 7 (Sunday): Long Run / Mountain Hike Simulation
      sessions.push({
        dayOffset: 6,
        dayName: 'Minggu',
        title: isTaper
          ? `Hari Pelaksanaan: ${target.label}`
          : target.discipline === 'TREK'
          ? 'Simulasi Trekking Beban Carrier'
          : target.discipline === 'TRAIL'
          ? 'Long Trail Run & Latihan Nutrisi'
          : 'Long Run Z2',
        km: longKm,
        elevM: Math.round(weeklyElev * 0.42),
        notes: isTaper
          ? 'Jalankan strategi pacing & hidrasi yang sudah dilatih.'
          : 'Uji konsumsi air & karbohidrat setiap 35-40 menit.',
      });

      result.push({
        weekNum: w,
        phase,
        totalKm: sessions.reduce((acc, s) => acc + s.km, 0),
        totalElevM: sessions.reduce((acc, s) => acc + s.elevM, 0),
        sessions,
      });
    }
    return result;
  }, [target, weeksCount, daysPerWeek, levelFactor]);

  const handleSendToCalendar = () => {
    const base = new Date(`${startDate}T00:00:00`);
    if (Number.isNaN(base.getTime())) return;

    const generated: CalendarSession[] = [];
    for (const week of planWeeks) {
      for (const s of week.sessions) {
        const d = new Date(base);
        d.setDate(base.getDate() + (week.weekNum - 1) * 7 + s.dayOffset);
        const isoDate = d.toISOString().slice(0, 10);
        generated.push({
          id: `prog-${week.weekNum}-${s.dayOffset}-${Date.now()}-${Math.random()
            .toString(36)
            .slice(2, 6)}`,
          date: isoDate,
          title: `M${week.weekNum}: ${s.title}`,
          discipline: target.discipline,
          distanceKm: s.km,
          elevGainM: s.elevM,
          notes: s.notes,
          completed: false,
        });
      }
    }
    onImportToCalendar(generated);
    setImportFeedback(
      `${generated.length} sesi latihan (${weeksCount} minggu) berhasil dikirim ke Running Calendar Pro mulai tanggal ${startDate}.`
    );
  };

  return (
    <section aria-labelledby="prog-heading">
      <div className="page-header">
        <div>
          <h1 id="prog-heading" className="page-title">
            Buat Program Lari & Pendakian
          </h1>
          <p className="page-desc">
            Susun jadwal latihan periodisasi untuk Road (5K s/d Full Marathon),
            Trail Running, maupun persiapan fisik Trekking Gunung lengkap dengan
            progresi elevasi dan minggu deload.
          </p>
        </div>

        <button
          type="button"
          className="btn btn-primary"
          onClick={handleSendToCalendar}
        >
          Kirim Semua Sesi ke Running Calendar Pro
        </button>
      </div>

      {importFeedback && (
        <div className="status-banner ok" role="status">
          <span>{importFeedback}</span>
        </div>
      )}

      <div
        className="panel"
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 185px), 1fr))',
          gap: '14px',
          marginBottom: '22px',
        }}
      >
        <div className="field-group">
          <label htmlFor="pg-target" className="field-label">
            Target Lomba / Ekspedisi
          </label>
          <select
            id="pg-target"
            className="select-control"
            value={targetId}
            onChange={(e) => {
              setTargetId(e.target.value);
              setImportFeedback('');
            }}
          >
            {PROGRAM_TARGETS.map((t) => (
              <option key={t.id} value={t.id}>
                {t.label}
              </option>
            ))}
          </select>
        </div>

        <div className="field-group">
          <label htmlFor="pg-weeks" className="field-label">
            Durasi Program
          </label>
          <select
            id="pg-weeks"
            className="select-control"
            value={weeksCount}
            onChange={(e) => setWeeksCount(Number(e.target.value))}
          >
            <option value={6}>6 Minggu (Persiapan Singkat)</option>
            <option value={8}>8 Minggu (Standar Siklus)</option>
            <option value={12}>12 Minggu (Periodisasi Penuh)</option>
          </select>
        </div>

        <div className="field-group">
          <label htmlFor="pg-days" className="field-label">
            Hari Latihan / Minggu
          </label>
          <select
            id="pg-days"
            className="select-control"
            value={daysPerWeek}
            onChange={(e) => setDaysPerWeek(Number(e.target.value))}
          >
            <option value={3}>3 Hari / Minggu</option>
            <option value={4}>4 Hari / Minggu</option>
            <option value={5}>5 Hari / Minggu</option>
          </select>
        </div>

        <div className="field-group">
          <label htmlFor="pg-level" className="field-label">
            Tingkat Kebugaran Saat Ini
          </label>
          <select
            id="pg-level"
            className="select-control"
            value={level}
            onChange={(e) =>
              setLevel(e.target.value as 'pemula' | 'menengah' | 'kompetitif')
            }
          >
            <option value="pemula">Pemula (Baru rutin latihan)</option>
            <option value="menengah">Menengah (Rutin 20-35 km/minggu)</option>
            <option value="kompetitif">Kompetitif (Target PB / Podium)</option>
          </select>
        </div>

        <div className="field-group">
          <label htmlFor="pg-start" className="field-label">
            Tanggal Senin Minggu ke-1
          </label>
          <input
            id="pg-start"
            type="date"
            className="input-control mono"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
          />
        </div>
      </div>

      <div style={{ display: 'grid', gap: '16px' }}>
        {planWeeks.map((week) => (
          <article key={week.weekNum} className="panel">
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
              <div>
                <h2 style={{ margin: 0, fontSize: '1.08rem' }}>
                  Minggu {week.weekNum}: {week.phase}
                </h2>
              </div>
              <div className="mono" style={{ fontSize: '0.88rem', fontWeight: 600 }}>
                Total Volume: {week.totalKm} km | Elevasi:{' '}
                <span style={{ color: 'var(--gain-ink)' }}>
                  +{week.totalElevM} m
                </span>
              </div>
            </div>

            <div className="table-scroll">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Hari</th>
                    <th>Sesi Latihan</th>
                    <th>Target Jarak</th>
                    <th>Target Elevasi</th>
                    <th>Panduan Eksekusi</th>
                  </tr>
                </thead>
                <tbody>
                  {week.sessions.map((s) => (
                    <tr key={s.dayName}>
                      <td data-label="Hari" style={{ fontWeight: 600 }}>
                        {s.dayName}
                      </td>
                      <td data-label="Sesi Latihan">{s.title}</td>
                      <td data-label="Target Jarak" className="mono">
                        {s.km} km
                      </td>
                      <td
                        data-label="Target Elevasi"
                        className="mono"
                        style={{ color: 'var(--gain-ink)' }}
                      >
                        +{s.elevM} m
                      </td>
                      <td data-label="Panduan Eksekusi" className="td-stack">
                        <span>{s.notes}</span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
};
