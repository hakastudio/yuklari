import React, { useState } from 'react';

type TerrainFocus = 'road-flat' | 'trail-uphill' | 'trail-downhill' | 'trek-pack';
type FootStrike = 'heel-front' | 'midfoot' | 'forefoot';
type PainPoint = 'none' | 'shin' | 'knee' | 'achilles' | 'lower-back';

export const FormAnalisisTool: React.FC = () => {
  const [heightCm, setHeightCm] = useState<number>(168);
  const [paceMinPerKm, setPaceMinPerKm] = useState<number>(5.8);
  const [cadenceSpm, setCadenceSpm] = useState<number>(164);
  const [terrain, setTerrain] = useState<TerrainFocus>('road-flat');
  const [footStrike, setFootStrike] = useState<FootStrike>('midfoot');
  const [pain, setPain] = useState<PainPoint>('none');

  // Kinematics calculation: Speed (m/min) = 1000 / paceMinPerKm
  const speedMetersPerMin = paceMinPerKm > 0 ? 1000 / paceMinPerKm : 0;
  const strideLengthM =
    cadenceSpm > 0 ? speedMetersPerMin / cadenceSpm : 0;
  const heightM = heightCm / 100;
  const strideToHeightRatio = heightM > 0 ? strideLengthM / heightM : 0;

  // Ideal cadence adjusts for speed and terrain
  const recommendedMinCadence =
    terrain === 'trek-pack'
      ? 105
      : terrain === 'trail-uphill'
      ? 172
      : terrain === 'trail-downhill'
      ? 176
      : paceMinPerKm <= 5.0
      ? 174
      : 168;

  const isOverstriding =
    terrain !== 'trek-pack' &&
    (footStrike === 'heel-front' ||
      (cadenceSpm < recommendedMinCadence - 4 && strideToHeightRatio > 0.62));

  const targetCadencePlus5 = Math.round(cadenceSpm * 1.05);

  const findings: Array<{ title: string; detail: string }> = [];

  if (isOverstriding) {
    findings.push({
      title: 'Indikasi Overstriding (Jangkauan Kaki Terlalu Jauh di Depan Pinggul)',
      detail: `Pada pace ${paceMinPerKm.toFixed(1)} mnt/km dengan cadence ${cadenceSpm} spm, panjang langkah Anda ${strideLengthM.toFixed(
        2
      )} m (${(strideToHeightRatio * 100).toFixed(
        0
      )}% tinggi badan). Naikkan cadence bertahap +5% menuju ${targetCadencePlus5} spm agar telapak kaki mendarat tepat di bawah pusat massa tubuh.`,
    });
  } else {
    findings.push({
      title: 'Proporsi Panjang Langkah & Ritme Langkah Efisien',
      detail: `Panjang langkah ${strideLengthM.toFixed(
        2
      )} m pada cadence ${cadenceSpm} spm berada dalam zona kontak tanah yang ekonomis untuk kategori medan yang dipilih.`,
    });
  }

  if (terrain === 'trail-uphill') {
    findings.push({
      title: 'Adaptasi Biomekanika Tanjakan Trail',
      detail:
        'Condongkan tubuh dari pergelangan kaki (bukan membungkuk di pinggang) agar kapasitas ekspansi diafragma tetap penuh. Ayunkan siku ke belakang lebih tegas untuk membantu dorongan vertikal.',
    });
  } else if (terrain === 'trail-downhill') {
    findings.push({
      title: 'Kontrol Eksentrik Turunan Teknis',
      detail:
        'Hindari mengerem dengan tumit lurus. Pertahankan lutut sedikit menekuk lembut, tingkatkan frekuensi langkah cepat (>176 spm), dan fokuskan mata 3-4 langkah ke depan untuk membaca pijakan.',
    });
  } else if (terrain === 'trek-pack') {
    findings.push({
      title: 'Distribusi Beban Carrier Pendakian',
      detail:
        'Kencangkan hip-belt tepat di puncak tulang panggul (iliac crest) sehingga 70% beban ditopang panggul, bukan bahu. Gunakan dua trekking pole saat turunan panjang untuk mengurangi kompresi sendi lutut hingga 20-25%.',
    });
  } else {
    findings.push({
      title: 'Postur Jalan Raya (Tall Posture)',
      detail:
        'Jaga pandangan lurus ke cakrawala, bahu rileks jauh dari telinga, dan siku membentuk sudut sekitar 85-90 derajat tanpa menyilang garis tengah dada.',
    });
  }

  if (pain === 'shin') {
    findings.push({
      title: 'Koreksi Ketegangan Tulang Kering (Shin)',
      detail:
        'Kurangi pengereman tumit (braking force) dengan menaikkan cadence 5-7 spm dan tambahkan latihan tibialis raises serta eccentric calf drops 3x12 repetisi setelah sesi ringan.',
    });
  } else if (pain === 'knee') {
    findings.push({
      title: 'Koreksi Beban Lutut Depan (Patellofemoral)',
      detail:
        'Beban puncak pada tempurung lutut berkurang signifikan saat pendaratan kaki mendekat ke garis vertikal pinggul dan otot gluteus medius diperkuat lewat gerakan step-down terkontrol.',
    });
  } else if (pain === 'achilles') {
    findings.push({
      title: 'Manajemen Beban Betis & Tendon Achilles',
      detail:
        'Hindari transisi mendadak ke forefoot strike ekstrem atau sepatu zero-drop. Gunakan bent-knee & straight-knee isometric calf holds selama 3x45 detik.',
    });
  } else if (pain === 'lower-back') {
    findings.push({
      title: 'Stabilisasi Core & Panggul Bawah',
      detail:
        'Ketegangan punggung bawah sering muncul akibat kemiringan panggul anterior (anterior pelvic tilt) saat lelah atau strap beban carrier terlalu longgar di punggung bawah.',
    });
  }

  return (
    <section aria-labelledby="fa-heading">
      <div className="page-header">
        <div>
          <h1 id="fa-heading" className="page-title">
            Form Analisis & Biomekanika
          </h1>
          <p className="page-desc">
            Evaluasi kinematika panjang langkah (stride length), rasio terhadap
            tinggi badan, efisiensi cadence, serta penyesuaian postur di jalan
            aspal, jalur trail, maupun pendakian dengan beban carrier.
          </p>
        </div>
      </div>

      <div className="split-workbench">
        <div className="panel" style={{ display: 'grid', gap: '14px' }}>
          <div className="two-col-grid">
            <div className="field-group">
              <label htmlFor="fa-height" className="field-label">
                Tinggi Badan (cm)
              </label>
              <input
                id="fa-height"
                type="number"
                min={120}
                max={220}
                className="input-control mono"
                value={heightCm}
                onChange={(e) =>
                  setHeightCm(Math.max(120, Number(e.target.value)))
                }
              />
            </div>

            <div className="field-group">
              <label htmlFor="fa-pace" className="field-label">
                Pace Rata-Rata (mnt/km)
              </label>
              <input
                id="fa-pace"
                type="number"
                min={3}
                max={22}
                step={0.1}
                className="input-control mono"
                value={paceMinPerKm}
                onChange={(e) =>
                  setPaceMinPerKm(Math.max(2.5, Number(e.target.value)))
                }
              />
            </div>
          </div>

          <div className="field-group">
            <label htmlFor="fa-cad" className="field-label">
              Cadence Saat Ini (langkah/menit - spm)
            </label>
            <input
              id="fa-cad"
              type="number"
              min={80}
              max={220}
              className="input-control mono"
              value={cadenceSpm}
              onChange={(e) =>
                setCadenceSpm(Math.max(60, Number(e.target.value)))
              }
            />
          </div>

          <div className="field-group">
            <label htmlFor="fa-terrain" className="field-label">
              Fokus Medan Olahraga
            </label>
            <select
              id="fa-terrain"
              className="select-control"
              value={terrain}
              onChange={(e) => setTerrain(e.target.value as TerrainFocus)}
            >
              <option value="road-flat">Road Run (Aspal / Lintasan Rata)</option>
              <option value="trail-uphill">Trail Run Tanjakan (&gt; 8%)</option>
              <option value="trail-downhill">Trail Run Turunan Teknis</option>
              <option value="trek-pack">Trekking Gunung dengan Carrier</option>
            </select>
          </div>

          <div className="field-group">
            <label htmlFor="fa-strike" className="field-label">
              Posisi Kontak Awal Kaki
            </label>
            <select
              id="fa-strike"
              className="select-control"
              value={footStrike}
              onChange={(e) => setFootStrike(e.target.value as FootStrike)}
            >
              <option value="midfoot">
                Midfoot / Tumit Tipis Tepat di Bawah Lutut
              </option>
              <option value="heel-front">
                Heel Strike Jauh di Depan Garis Lutut
              </option>
              <option value="forefoot">Forefoot (Bola Kaki Depan)</option>
            </select>
          </div>

          <div className="field-group">
            <label htmlFor="fa-pain" className="field-label">
              Titik Ketegangan Berulang (Opsional)
            </label>
            <select
              id="fa-pain"
              className="select-control"
              value={pain}
              onChange={(e) => setPain(e.target.value as PainPoint)}
            >
              <option value="none">Tidak ada keluhan</option>
              <option value="shin">Tulang Kering Depan (Shin)</option>
              <option value="knee">Lutut Bagian Depan / Samping</option>
              <option value="achilles">Betis Bawah & Tendon Achilles</option>
              <option value="lower-back">Pinggang Bawah & Bahu</option>
            </select>
          </div>
        </div>

        <div className="panel" style={{ display: 'grid', gap: '16px' }}>
          <div className="three-col-grid">
            <div className="inset-box">
              <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
                Panjang Langkah
              </div>
              <div
                className="mono"
                style={{
                  fontSize: '1.35rem',
                  fontWeight: 700,
                  color: 'var(--text-accent)',
                }}
              >
                {strideLengthM.toFixed(2)} m
              </div>
            </div>

            <div className="inset-box">
              <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
                Rasio Langkah / Tinggi
              </div>
              <div
                className="mono"
                style={{ fontSize: '1.35rem', fontWeight: 700 }}
              >
                {(strideToHeightRatio * 100).toFixed(0)}%
              </div>
            </div>

            <div className="inset-box">
              <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
                Acuan Cadence Medan
              </div>
              <div
                className="mono"
                style={{ fontSize: '1.35rem', fontWeight: 700 }}
              >
                &ge; {recommendedMinCadence} spm
              </div>
            </div>
          </div>

          <div style={{ display: 'grid', gap: '12px' }}>
            {findings.map((f) => (
              <article key={f.title} className="inset-box">
                <h2 style={{ margin: '0 0 6px', fontSize: '0.98rem' }}>
                  {f.title}
                </h2>
                <p
                  style={{
                    margin: 0,
                    fontSize: '0.88rem',
                    color: 'var(--text-secondary)',
                  }}
                >
                  {f.detail}
                </p>
              </article>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
};
