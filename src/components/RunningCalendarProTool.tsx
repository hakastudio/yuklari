import React, { useMemo, useState } from 'react';
import { CalendarSession, Discipline } from '../types';

interface RunningCalendarProToolProps {
  sessions: CalendarSession[];
  onAddSession: (session: CalendarSession) => void;
  onToggleComplete: (id: string) => void;
  onDeleteSession: (id: string) => void;
  onGoToProgramGenerator: () => void;
}

export const RunningCalendarProTool: React.FC<RunningCalendarProToolProps> = ({
  sessions,
  onAddSession,
  onToggleComplete,
  onDeleteSession,
  onGoToProgramGenerator,
}) => {
  const [selectedMonth, setSelectedMonth] = useState<string>('2026-12');
  const [filterDisc, setFilterDisc] = useState<
    'ALL' | Discipline | 'RECOVERY'
  >('ALL');

  // New session form
  const [date, setDate] = useState<string>('2026-12-12');
  const [title, setTitle] = useState<string>('');
  const [discipline, setDiscipline] = useState<Discipline | 'RECOVERY'>('ROAD');
  const [distanceKm, setDistanceKm] = useState<number>(8);
  const [elevGainM, setElevGainM] = useState<number>(65);
  const [notes, setNotes] = useState<string>('');

  const filteredSessions = useMemo(() => {
    return sessions
      .filter((s) => {
        if (!s.date.startsWith(selectedMonth)) return false;
        if (filterDisc !== 'ALL' && s.discipline !== filterDisc) return false;
        return true;
      })
      .sort((a, b) => a.date.localeCompare(b.date));
  }, [sessions, selectedMonth, filterDisc]);

  const summary = useMemo(() => {
    let plannedKm = 0;
    let completedKm = 0;
    let totalElev = 0;
    for (const s of filteredSessions) {
      plannedKm += s.distanceKm;
      totalElev += s.elevGainM;
      if (s.completed) completedKm += s.distanceKm;
    }
    return {
      plannedKm: Number(plannedKm.toFixed(1)),
      completedKm: Number(completedKm.toFixed(1)),
      totalElev: Math.round(totalElev),
    };
  }, [filteredSessions]);

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !date) return;
    onAddSession({
      id: `cal-${Date.now()}`,
      date,
      title: title.trim(),
      discipline,
      distanceKm,
      elevGainM,
      notes: notes.trim(),
      completed: false,
    });
    setTitle('');
    setNotes('');
    if (!date.startsWith(selectedMonth)) {
      setSelectedMonth(date.slice(0, 7));
    }
  };

  const exportIcsFile = () => {
    const lines = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//Yuklari//Running Calendar Pro//ID',
    ];
    for (const s of filteredSessions) {
      const cleanDate = s.date.replace(/-/g, '');
      lines.push('BEGIN:VEVENT');
      lines.push(`UID:${s.id}@yuklari.local`);
      lines.push(`DTSTART;VALUE=DATE:${cleanDate}`);
      lines.push(
        `SUMMARY:[${s.discipline}] ${s.title} (${s.distanceKm} km, +${s.elevGainM}m)`
      );
      if (s.notes) {
        lines.push(`DESCRIPTION:${s.notes.replace(/\n/g, ' ')}`);
      }
      lines.push('END:VEVENT');
    }
    lines.push('END:VCALENDAR');

    const blob = new Blob([lines.join('\r\n')], {
      type: 'text/calendar;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `yuklari-kalender-${selectedMonth}.ics`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <section aria-labelledby="cal-heading">
      <div className="page-header">
        <div>
          <h1 id="cal-heading" className="page-title">
            Running Calendar Pro
          </h1>
          <p className="page-desc">
            Jadwal latihan bulanan terpadu untuk Road, Trail, dan Trekking.
            Tandai sesi yang sudah tuntas atau ekspor file{' '}
            <code className="mono">.ics</code> ke Google/Apple Calendar.
          </p>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px' }}>
          <button
            type="button"
            className="btn"
            onClick={onGoToProgramGenerator}
          >
            Impor dari Buat Program Lari
          </button>
          <button
            type="button"
            className="btn btn-primary"
            disabled={filteredSessions.length === 0}
            onClick={exportIcsFile}
          >
            Unduh Kalender (.ICS)
          </button>
        </div>
      </div>

      {/* Summary & Month Filter */}
      <div
        className="panel"
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 180px), 1fr))',
          gap: '14px',
          marginBottom: '20px',
          alignItems: 'end',
        }}
      >
        <div className="field-group">
          <label htmlFor="cal-month" className="field-label">
            Pilih Bulan Jadwal
          </label>
          <input
            id="cal-month"
            type="month"
            className="input-control mono"
            value={selectedMonth}
            onChange={(e) => setSelectedMonth(e.target.value)}
          />
        </div>

        <div className="field-group">
          <label htmlFor="cal-filter" className="field-label">
            Filter Disiplin
          </label>
          <select
            id="cal-filter"
            className="select-control"
            value={filterDisc}
            onChange={(e) =>
              setFilterDisc(
                e.target.value as 'ALL' | Discipline | 'RECOVERY'
              )
            }
          >
            <option value="ALL">Semua Sesi</option>
            <option value="ROAD">ROAD</option>
            <option value="TRAIL">TRAIL</option>
            <option value="TREK">TREK</option>
            <option value="RECOVERY">RECOVERY / STRENGTH</option>
          </select>
        </div>

        <div className="inset-box">
          <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
            Volume Terjadwal Bulan Ini
          </div>
          <div className="mono" style={{ fontWeight: 700, fontSize: '1.1rem' }}>
            {summary.completedKm} / {summary.plannedKm} km
          </div>
        </div>

        <div className="inset-box">
          <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
            Akumulasi Elevasi Bulan Ini
          </div>
          <div
            className="mono"
            style={{
              fontWeight: 700,
              fontSize: '1.1rem',
              color: 'var(--gain-ink)',
            }}
          >
            +{summary.totalElev} m
          </div>
        </div>
      </div>

      <div className="split-workbench">
        <form
          className="panel"
          onSubmit={handleAdd}
          style={{ display: 'grid', gap: '14px' }}
        >
          <h2 style={{ margin: 0, fontSize: '1.05rem' }}>
            Catat Sesi Latihan / Lomba Baru
          </h2>

          <div className="field-group">
            <label htmlFor="cs-date" className="field-label">
              Tanggal
            </label>
            <input
              id="cs-date"
              type="date"
              required
              className="input-control mono"
              value={date}
              onChange={(e) => setDate(e.target.value)}
            />
          </div>

          <div className="field-group">
            <label htmlFor="cs-title" className="field-label">
              Nama Sesi / Target Lomba
            </label>
            <input
              id="cs-title"
              required
              className="input-control"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Contoh: Long Trail Tahura 15K"
            />
          </div>

          <div className="field-group">
            <label htmlFor="cs-disc" className="field-label">
              Kategori
            </label>
            <select
              id="cs-disc"
              className="select-control"
              value={discipline}
              onChange={(e) =>
                setDiscipline(e.target.value as Discipline | 'RECOVERY')
              }
            >
              <option value="ROAD">ROAD</option>
              <option value="TRAIL">TRAIL</option>
              <option value="TREK">TREK</option>
              <option value="RECOVERY">RECOVERY / STRENGTH</option>
            </select>
          </div>

          <div className="two-col-grid">
            <div className="field-group">
              <label htmlFor="cs-km" className="field-label">
                Jarak (km)
              </label>
              <input
                id="cs-km"
                type="number"
                min={0}
                step={0.5}
                className="input-control mono"
                value={distanceKm}
                onChange={(e) =>
                  setDistanceKm(Math.max(0, Number(e.target.value)))
                }
              />
            </div>

            <div className="field-group">
              <label htmlFor="cs-elev" className="field-label">
                Elev Gain (+m)
              </label>
              <input
                id="cs-elev"
                type="number"
                min={0}
                step={10}
                className="input-control mono"
                value={elevGainM}
                onChange={(e) =>
                  setElevGainM(Math.max(0, Number(e.target.value)))
                }
              />
            </div>
          </div>

          <div className="field-group">
            <label htmlFor="cs-notes" className="field-label">
              Catatan Latihan (Opsional)
            </label>
            <textarea
              id="cs-notes"
              className="textarea-control"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Target zona HR, sepatu yang dipakai, atau beban ransel..."
            />
          </div>

          <button type="submit" className="btn btn-primary">
            + Simpan ke Kalender
          </button>
        </form>

        <div className="panel" style={{ display: 'grid', gap: '12px' }}>
          <h2 style={{ margin: 0, fontSize: '1.05rem' }}>
            Agenda Bulan {selectedMonth} ({filteredSessions.length} sesi)
          </h2>

          {filteredSessions.length === 0 ? (
            <div className="inset-box" style={{ padding: '24px 16px' }}>
              <div style={{ fontWeight: 700, marginBottom: '6px' }}>
                Belum Ada Sesi Terjadwal pada {selectedMonth}
              </div>
              <p
                style={{
                  margin: '0 0 14px',
                  fontSize: '0.88rem',
                  color: 'var(--text-secondary)',
                }}
              >
                Tambahkan jadwal latihan secara manual di formulir kiri, atau
                buat program periodisasi multi-minggu secara otomatis.
              </p>
              <button
                type="button"
                className="btn btn-compact"
                onClick={onGoToProgramGenerator}
              >
                Buka Buat Program Lari
              </button>
            </div>
          ) : (
            <div style={{ display: 'grid', gap: '10px' }}>
              {filteredSessions.map((s) => (
                <article
                  key={s.id}
                  className="inset-box"
                  style={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: '12px',
                  }}
                >
                  <div style={{ minWidth: 0, flex: '1 1 200px' }}>
                    <div
                      className="mono"
                      style={{
                        fontSize: '0.78rem',
                        color: 'var(--text-muted)',
                      }}
                    >
                      {s.date} | {s.discipline} |{' '}
                      {s.completed ? 'STATUS: SELESAI' : 'STATUS: TERJADWAL'}
                    </div>
                    <div
                      style={{
                        fontWeight: 700,
                        fontSize: '0.98rem',
                        marginTop: '2px',
                        textDecoration: s.completed ? 'line-through' : 'none',
                      }}
                    >
                      {s.title}
                    </div>
                    <div
                      className="mono"
                      style={{
                        fontSize: '0.84rem',
                        marginTop: '3px',
                        color: 'var(--text-secondary)',
                      }}
                    >
                      {s.distanceKm} km |{' '}
                      <span style={{ color: 'var(--gain-ink)' }}>
                        +{s.elevGainM} m
                      </span>
                    </div>
                    {s.notes && (
                      <div
                        style={{
                          fontSize: '0.83rem',
                          color: 'var(--text-secondary)',
                          marginTop: '4px',
                        }}
                      >
                        {s.notes}
                      </div>
                    )}
                  </div>

                  <div style={{ display: 'flex', gap: '8px' }}>
                    <button
                      type="button"
                      className="btn btn-compact"
                      onClick={() => onToggleComplete(s.id)}
                    >
                      {s.completed ? 'Batalkan Selesai' : 'Tandai Selesai'}
                    </button>
                    <button
                      type="button"
                      className="btn btn-compact"
                      onClick={() => onDeleteSession(s.id)}
                    >
                      Hapus
                    </button>
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  );
};
