export type AudioTrackId =
  | 'upbeat-run'
  | 'chill-cruise'
  | 'epic-trail'
  | 'sprint-bass'
  | 'nature-cadence'
  | 'custom'
  | 'none';

export interface AudioTrackOption {
  id: AudioTrackId;
  label: string;
  subtitle: string;
}

export const AUDIO_TRACK_OPTIONS: AudioTrackOption[] = [
  {
    id: 'upbeat-run',
    label: 'Energetic Sport Beat (126 BPM)',
    subtitle: 'Musik elektronik olahraga cerah & bertenaga',
  },
  {
    id: 'chill-cruise',
    label: 'Chill Morning Cruise (100 BPM)',
    subtitle: 'Kord hangat santai untuk gowes & jalan pagi',
  },
  {
    id: 'epic-trail',
    label: 'Mountain Adventure Cinematic (114 BPM)',
    subtitle: 'Atmosfer sinematik megah untuk trail & pendakian',
  },
  {
    id: 'sprint-bass',
    label: 'Adrenaline Sprint Drive (136 BPM)',
    subtitle: 'Beat cepat berenergi tinggi untuk race & interval',
  },
  {
    id: 'nature-cadence',
    label: 'Alam Pagi & Ritme Langkah (Ambience)',
    subtitle: 'Suasana angin pagi, kicau burung & ritme langkah',
  },
  {
    id: 'custom',
    label: 'Unggah File Musik Sendiri (.MP3 / .WAV / .M4A)',
    subtitle: 'Gunakan lagu pilihan dari perangkat Anda',
  },
  {
    id: 'none',
    label: 'Tanpa Suara (Video Bisu)',
    subtitle: 'Ekspor video tanpa jalur audio',
  },
];

const SAMPLE_RATE = 44100;

function midiToHz(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

function createNoiseBuffer(ctx: BaseAudioContext, seconds = 2): AudioBuffer {
  const len = Math.floor(ctx.sampleRate * seconds);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  // Deterministic PRNG so rendered soundtrack is consistent between preview and export
  let seed = 133742;
  for (let i = 0; i < len; i++) {
    seed = (seed * 16807) % 2147483647;
    data[i] = (seed / 1073741823.5) - 1;
  }
  return buf;
}

function scheduleKick(
  ctx: OfflineAudioContext,
  dest: AudioNode,
  time: number,
  gainPeak = 0.65
): void {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(148, time);
  osc.frequency.exponentialRampToValueAtTime(44, time + 0.09);

  gain.gain.setValueAtTime(0.001, time);
  gain.gain.linearRampToValueAtTime(gainPeak, time + 0.005);
  gain.gain.exponentialRampToValueAtTime(0.001, time + 0.24);

  osc.connect(gain);
  gain.connect(dest);
  osc.start(time);
  osc.stop(time + 0.26);
}

function scheduleSnareOrRim(
  ctx: OfflineAudioContext,
  dest: AudioNode,
  noiseBuf: AudioBuffer,
  time: number,
  isSoftRim: boolean,
  gainPeak = 0.28
): void {
  const noise = ctx.createBufferSource();
  noise.buffer = noiseBuf;

  const filter = ctx.createBiquadFilter();
  filter.type = isSoftRim ? 'bandpass' : 'highpass';
  filter.frequency.setValueAtTime(isSoftRim ? 1650 : 1200, time);
  filter.Q.setValueAtTime(isSoftRim ? 3.2 : 0.9, time);

  const gain = ctx.createGain();
  const dur = isSoftRim ? 0.075 : 0.16;
  gain.gain.setValueAtTime(gainPeak, time);
  gain.gain.exponentialRampToValueAtTime(0.001, time + dur);

  noise.connect(filter);
  filter.connect(gain);
  gain.connect(dest);
  noise.start(time);
  noise.stop(time + dur + 0.02);

  // Subtle tonal body
  const body = ctx.createOscillator();
  const bodyGain = ctx.createGain();
  body.type = 'triangle';
  body.frequency.setValueAtTime(isSoftRim ? 390 : 195, time);
  body.frequency.exponentialRampToValueAtTime(120, time + 0.055);
  bodyGain.gain.setValueAtTime(gainPeak * 0.55, time);
  bodyGain.gain.exponentialRampToValueAtTime(0.001, time + 0.065);
  body.connect(bodyGain);
  bodyGain.connect(dest);
  body.start(time);
  body.stop(time + 0.08);
}

function scheduleHat(
  ctx: OfflineAudioContext,
  dest: AudioNode,
  noiseBuf: AudioBuffer,
  time: number,
  open = false,
  gainPeak = 0.11,
  panVal = 0.18
): void {
  const noise = ctx.createBufferSource();
  noise.buffer = noiseBuf;

  const hp = ctx.createBiquadFilter();
  hp.type = 'highpass';
  hp.frequency.setValueAtTime(7200, time);

  const pan = ctx.createStereoPanner();
  pan.pan.setValueAtTime(panVal, time);

  const gain = ctx.createGain();
  const dur = open ? 0.16 : 0.048;
  gain.gain.setValueAtTime(gainPeak, time);
  gain.gain.exponentialRampToValueAtTime(0.001, time + dur);

  noise.connect(hp);
  hp.connect(pan);
  pan.connect(gain);
  gain.connect(dest);
  noise.start(time);
  noise.stop(time + dur + 0.015);
}

function scheduleBassNote(
  ctx: OfflineAudioContext,
  dest: AudioNode,
  midi: number,
  time: number,
  dur: number,
  gainPeak = 0.3
): void {
  const osc = ctx.createOscillator();
  const sub = ctx.createOscillator();
  const filter = ctx.createBiquadFilter();
  const gain = ctx.createGain();

  const hz = midiToHz(midi);
  osc.type = 'sawtooth';
  osc.frequency.setValueAtTime(hz, time);

  sub.type = 'sine';
  sub.frequency.setValueAtTime(hz, time);

  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(520, time);
  filter.frequency.exponentialRampToValueAtTime(175, time + dur * 0.88);
  filter.Q.setValueAtTime(1.8, time);

  gain.gain.setValueAtTime(0.001, time);
  gain.gain.linearRampToValueAtTime(gainPeak, time + 0.014);
  gain.gain.exponentialRampToValueAtTime(0.001, time + dur);

  osc.connect(filter);
  sub.connect(filter);
  filter.connect(gain);
  gain.connect(dest);

  osc.start(time);
  sub.start(time);
  osc.stop(time + dur + 0.02);
  sub.stop(time + dur + 0.02);
}

function schedulePluckOrPadNote(
  ctx: OfflineAudioContext,
  dest: AudioNode,
  midi: number,
  time: number,
  dur: number,
  style: 'pluck' | 'epiano' | 'pad' | 'lead',
  gainPeak = 0.13,
  panVal = 0
): void {
  const osc1 = ctx.createOscillator();
  const osc2 = ctx.createOscillator();
  const filter = ctx.createBiquadFilter();
  const pan = ctx.createStereoPanner();
  const gain = ctx.createGain();

  const hz = midiToHz(midi);
  if (style === 'pluck') {
    osc1.type = 'triangle';
    osc2.type = 'sawtooth';
    osc2.detune.setValueAtTime(7, time);
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(2800, time);
    filter.frequency.exponentialRampToValueAtTime(480, time + dur);
  } else if (style === 'epiano') {
    osc1.type = 'sine';
    osc2.type = 'triangle';
    osc2.frequency.setValueAtTime(hz * 2, time);
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1900, time);
  } else if (style === 'lead') {
    osc1.type = 'sawtooth';
    osc2.type = 'square';
    osc2.detune.setValueAtTime(-9, time);
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(2400, time);
    filter.Q.setValueAtTime(2.4, time);
  } else {
    osc1.type = 'sawtooth';
    osc2.type = 'sawtooth';
    osc1.detune.setValueAtTime(-10, time);
    osc2.detune.setValueAtTime(10, time);
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1400, time);
  }

  osc1.frequency.setValueAtTime(hz, time);
  if (style !== 'epiano') {
    osc2.frequency.setValueAtTime(hz, time);
  }

  pan.pan.setValueAtTime(panVal, time);

  const attack = style === 'pad' ? Math.min(0.28, dur * 0.25) : 0.012;
  gain.gain.setValueAtTime(0.001, time);
  gain.gain.linearRampToValueAtTime(gainPeak, time + attack);
  if (style === 'pad') {
    gain.gain.setValueAtTime(gainPeak * 0.85, time + Math.max(attack, dur - 0.22));
    gain.gain.exponentialRampToValueAtTime(0.001, time + dur);
  } else {
    gain.gain.exponentialRampToValueAtTime(0.001, time + dur);
  }

  osc1.connect(filter);
  osc2.connect(filter);
  filter.connect(pan);
  pan.connect(gain);
  gain.connect(dest);

  osc1.start(time);
  osc2.start(time);
  osc1.stop(time + dur + 0.03);
  osc2.stop(time + dur + 0.03);
}

/**
 * Renders or adapts the selected soundtrack to match `totalDurationSec` (active duration + outro)
 * with smooth master compression, volume control, fade-in, and fade-out.
 */
export async function buildSoundtrackAudioBuffer(params: {
  trackId: AudioTrackId;
  totalDurationSec: number;
  activeDurationSec?: number;
  volume: number;
  customSourceBuffer?: AudioBuffer | null;
  customStartOffsetSec?: number;
}): Promise<AudioBuffer | null> {
  const {
    trackId,
    totalDurationSec,
    activeDurationSec = Math.max(2, totalDurationSec - 1),
    volume,
    customSourceBuffer,
    customStartOffsetSec = 0,
  } = params;
  const clampedVol = Math.max(0, Math.min(1.2, volume));
  if (trackId === 'none' || clampedVol <= 0.001) return null;

  const dur = Math.max(2, totalDurationSec);
  const activeDur = Math.max(1.5, Math.min(dur, activeDurationSec));
  const outroLen = Math.max(0.45, dur - activeDur);
  const totalFrames = Math.ceil(dur * SAMPLE_RATE);

  if (trackId === 'custom') {
    if (!customSourceBuffer) return null;
    const offline = new OfflineAudioContext(2, totalFrames, SAMPLE_RATE);
    const master = offline.createGain();
    master.gain.setValueAtTime(0.001, 0);
    master.gain.linearRampToValueAtTime(clampedVol, Math.min(0.2, activeDur * 0.2));
    master.gain.setValueAtTime(clampedVol, Math.max(0.25, dur - Math.min(1.15, outroLen + 0.35)));
    master.gain.linearRampToValueAtTime(0.0001, dur);
    master.connect(offline.destination);

    // Trim from user-chosen start offset & loop seamlessly to fill exact video duration
    const clipTotal = Math.max(0.3, customSourceBuffer.duration);
    const safeOffset = Math.max(0, Math.min(Math.max(0, clipTotal - 0.5), customStartOffsetSec));
    const firstSegLen = Math.max(0.25, clipTotal - safeOffset);

    const firstSrc = offline.createBufferSource();
    firstSrc.buffer = customSourceBuffer;
    firstSrc.connect(master);
    firstSrc.start(0, safeOffset, Math.min(dur, firstSegLen));

    let cursor = firstSegLen;
    while (cursor < dur - 0.05) {
      const src = offline.createBufferSource();
      src.buffer = customSourceBuffer;
      src.connect(master);
      src.start(cursor, 0, Math.min(clipTotal, dur - cursor));
      cursor += clipTotal;
    }
    return await offline.startRendering();
  }

  const offline = new OfflineAudioContext(2, totalFrames, SAMPLE_RATE);
  const compressor = offline.createDynamicsCompressor();
  compressor.threshold.setValueAtTime(-14, 0);
  compressor.knee.setValueAtTime(18, 0);
  compressor.ratio.setValueAtTime(3.5, 0);
  compressor.attack.setValueAtTime(0.005, 0);
  compressor.release.setValueAtTime(0.18, 0);

  const master = offline.createGain();
  master.gain.setValueAtTime(0.001, 0);
  master.gain.linearRampToValueAtTime(clampedVol * 0.88, 0.16);
  master.gain.setValueAtTime(clampedVol * 0.88, Math.max(0.25, dur - 0.9));
  master.gain.linearRampToValueAtTime(0.0001, dur);

  compressor.connect(master);
  master.connect(offline.destination);

  const noiseBuf = createNoiseBuffer(offline, 2.2);

  if (trackId === 'nature-cadence') {
    // Gentle outdoor morning breeze + birds + rhythmic running cadence footsteps
    let t = 0;
    while (t < dur) {
      const wind = offline.createBufferSource();
      wind.buffer = noiseBuf;
      const bp = offline.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(440 + Math.sin(t) * 120, t);
      bp.Q.setValueAtTime(1.4, t);
      const wg = offline.createGain();
      wg.gain.setValueAtTime(0.055, t);
      wind.connect(bp);
      bp.connect(wg);
      wg.connect(compressor);
      wind.start(t);
      wind.stop(Math.min(dur, t + 2.0));
      t += 1.95;
    }

    // Morning bird chirps every ~1.8s
    let bt = 0.45;
    let birdIdx = 0;
    while (bt < dur - 0.4) {
      for (let c = 0; c < 2; c++) {
        const ct = bt + c * 0.13;
        const osc = offline.createOscillator();
        const pan = offline.createStereoPanner();
        const g = offline.createGain();
        osc.type = 'sine';
        const baseF = birdIdx % 2 === 0 ? 2350 : 2780;
        osc.frequency.setValueAtTime(baseF, ct);
        osc.frequency.exponentialRampToValueAtTime(baseF * 1.32, ct + 0.06);
        osc.frequency.exponentialRampToValueAtTime(baseF * 0.92, ct + 0.11);
        pan.pan.setValueAtTime(birdIdx % 2 === 0 ? -0.45 : 0.45, ct);
        g.gain.setValueAtTime(0.001, ct);
        g.gain.linearRampToValueAtTime(0.075, ct + 0.015);
        g.gain.exponentialRampToValueAtTime(0.001, ct + 0.115);
        osc.connect(pan);
        pan.connect(g);
        g.connect(compressor);
        osc.start(ct);
        osc.stop(ct + 0.125);
      }
      birdIdx++;
      bt += 1.75 + (birdIdx % 3) * 0.35;
    }

    // Soft rhythmic trail/road footsteps stop right at activeDur finish line
    const stepInterval = 0.36;
    let st = 0.1;
    let stepCount = 0;
    while (st < activeDur - 0.12) {
      const n = offline.createBufferSource();
      n.buffer = noiseBuf;
      const lp = offline.createBiquadFilter();
      lp.type = 'bandpass';
      lp.frequency.setValueAtTime(stepCount % 2 === 0 ? 310 : 345, st);
      lp.Q.setValueAtTime(1.8, st);
      const sg = offline.createGain();
      sg.gain.setValueAtTime(0.16, st);
      sg.gain.exponentialRampToValueAtTime(0.001, st + 0.075);
      n.connect(lp);
      lp.connect(sg);
      sg.connect(compressor);
      n.start(st);
      n.stop(st + 0.085);
      st += stepInterval;
      stepCount++;
    }

    // Gentle warm sunrise acoustic fifths drone + bright finish resolution chime
    const padChords = [
      [60, 67, 72],
      [65, 69, 76],
    ];
    let pt = 0;
    let ci = 0;
    while (pt < activeDur - 0.25) {
      const ch = padChords[ci % padChords.length];
      ch.forEach((m, idx) =>
        schedulePluckOrPadNote(
          offline,
          compressor,
          m,
          pt,
          Math.min(3.8, activeDur - pt + 0.2),
          'epiano',
          0.06,
          (idx - 1) * 0.3
        )
      );
      pt += 3.6;
      ci++;
    }

    // Finish chime across outro
    [60, 67, 72, 79].forEach((m, idx) =>
      schedulePluckOrPadNote(
        offline,
        compressor,
        m,
        activeDur,
        Math.max(0.5, outroLen - 0.05),
        'epiano',
        0.075,
        (idx - 1.5) * 0.25
      )
    );

    return await offline.startRendering();
  }

  // Musical beat presets
  const presetMap = {
    'upbeat-run': {
      bpm: 126,
      chords: [
        [57, 60, 64, 67], // Am7
        [53, 57, 60, 64], // Fmaj7
        [60, 64, 67, 71], // Cmaj7
        [55, 59, 62, 67], // G
      ],
      bassRoots: [45, 41, 36, 43],
      arpPattern: [0, 1, 2, 3, 2, 1, 3, 2],
    },
    'chill-cruise': {
      bpm: 100,
      chords: [
        [53, 57, 60, 64], // Fmaj7
        [52, 55, 59, 62], // Em7
        [50, 53, 57, 60], // Dm7
        [48, 52, 55, 59], // Cmaj7
      ],
      bassRoots: [41, 40, 38, 36],
      arpPattern: [0, 2, 1, 3, 2, 3, 1, 2],
    },
    'epic-trail': {
      bpm: 114,
      chords: [
        [50, 57, 62, 65], // Dm
        [46, 53, 58, 62], // Bb
        [53, 60, 65, 69], // F
        [48, 55, 60, 64], // C
      ],
      bassRoots: [38, 34, 41, 36],
      arpPattern: [0, 1, 2, 3, 3, 2, 1, 2],
    },
    'sprint-bass': {
      bpm: 136,
      chords: [
        [52, 55, 59, 64], // Em
        [48, 52, 55, 60], // C
        [50, 54, 57, 62], // D
        [47, 52, 55, 59], // Em/B
      ],
      bassRoots: [40, 36, 38, 35],
      arpPattern: [0, 2, 3, 2, 0, 3, 2, 1],
    },
  } as const;

  const cfg = presetMap[trackId];
  const nominalBarSec = (60 / cfg.bpm) * 4;
  // Fit an exact integer number of musical bars cleanly across activeDur so the climax lands AT the finish line!
  const numBars = Math.max(2, Math.round(activeDur / nominalBarSec));
  const barSec = activeDur / numBars;
  const step16 = barSec / 16;

  for (let barIndex = 0; barIndex < numBars; barIndex++) {
    const barStart = barIndex * barSec;
    const chord = cfg.chords[barIndex % cfg.chords.length];
    const bassRoot = cfg.bassRoots[barIndex % cfg.bassRoots.length];

    // Warm background harmonic pad / e-piano bed per bar
    chord.forEach((midi, idx) => {
      schedulePluckOrPadNote(
        offline,
        compressor,
        midi,
        barStart,
        barSec * 0.96,
        trackId === 'chill-cruise' ? 'epiano' : 'pad',
        trackId === 'epic-trail' ? 0.085 : 0.06,
        (idx - 1.5) * 0.25
      );
    });

    // 16th-note grid per bar
    for (let s = 0; s < 16; s++) {
      const t = barStart + s * step16;
      if (t >= activeDur - 0.02) break;

      // Kick pattern
      if (trackId === 'chill-cruise') {
        if (s === 0 || s === 6 || s === 10) {
          scheduleKick(offline, compressor, t, 0.52);
        }
      } else if (trackId === 'epic-trail') {
        if (s === 0 || s === 3 || s === 8 || s === 11) {
          scheduleKick(offline, compressor, t, s % 8 === 0 ? 0.66 : 0.44);
        }
      } else {
        if (s % 4 === 0) {
          scheduleKick(offline, compressor, t, 0.65);
        }
      }

      // Snare / Rimshot on beats 2 & 4
      if (s === 4 || s === 12) {
        scheduleSnareOrRim(
          offline,
          compressor,
          noiseBuf,
          t,
          trackId === 'chill-cruise',
          trackId === 'sprint-bass' ? 0.32 : 0.24
        );
      }

      // Hi-hats
      if (trackId === 'sprint-bass') {
        scheduleHat(
          offline,
          compressor,
          noiseBuf,
          t,
          s % 4 === 2,
          s % 2 === 0 ? 0.11 : 0.065,
          s % 2 === 0 ? 0.2 : -0.2
        );
      } else if (s % 2 === 0) {
        scheduleHat(
          offline,
          compressor,
          noiseBuf,
          t,
          s % 4 === 2 && trackId === 'upbeat-run',
          0.095,
          (s % 4 === 0 ? -1 : 1) * 0.22
        );
      }

      // Driving Bassline
      if (trackId === 'upbeat-run' || trackId === 'sprint-bass') {
        if (s % 4 === 2 || s === 14 || s === 0) {
          const octaveJump = s === 14 ? 12 : 0;
          scheduleBassNote(
            offline,
            compressor,
            bassRoot + octaveJump,
            t,
            step16 * 1.9,
            0.3
          );
        }
      } else if (s === 0 || s === 6 || s === 8 || s === 14) {
        scheduleBassNote(
          offline,
          compressor,
          bassRoot,
          t,
          step16 * 2.6,
          0.26
        );
      }

      // Melodic Sport Arpeggio / Hook
      if (s % 2 === 0) {
        const arpIdx = cfg.arpPattern[(s / 2) % cfg.arpPattern.length];
        const noteMidi = chord[arpIdx] + 12;
        schedulePluckOrPadNote(
          offline,
          compressor,
          noteMidi,
          t,
          step16 * (trackId === 'epic-trail' ? 2.4 : 1.75),
          trackId === 'sprint-bass'
            ? 'lead'
            : trackId === 'chill-cruise'
            ? 'epiano'
            : 'pluck',
          trackId === 'sprint-bass' ? 0.095 : 0.115,
          ((s / 2) % 2 === 0 ? 1 : -1) * 0.34
        );
      }
    }
  }

  // Musical Finish Climax right on the Finish Line (`activeDur`), sustaining cleanly through the Outro!
  const tonicChord = cfg.chords[0];
  const tonicBass = cfg.bassRoots[0];
  scheduleKick(offline, compressor, activeDur, 0.72);
  scheduleHat(offline, compressor, noiseBuf, activeDur, true, 0.16, 0);
  scheduleBassNote(
    offline,
    compressor,
    tonicBass,
    activeDur,
    Math.max(0.45, outroLen - 0.05),
    0.34
  );
  tonicChord.forEach((midi, idx) => {
    schedulePluckOrPadNote(
      offline,
      compressor,
      midi + 12,
      activeDur,
      Math.max(0.5, outroLen - 0.04),
      trackId === 'chill-cruise' ? 'epiano' : 'pad',
      0.095,
      (idx - 1.5) * 0.25
    );
  });

  return await offline.startRendering();
}

/**
 * Decodes an uploaded user audio file (.mp3, .wav, .m4a, .ogg) into a WebAudio AudioBuffer.
 */
export async function decodeUserAudioFile(file: File): Promise<AudioBuffer> {
  const arrayBuf = await file.arrayBuffer();
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext })
      .webkitAudioContext;
  const ctx = new AudioCtx();
  try {
    return await ctx.decodeAudioData(arrayBuf.slice(0));
  } finally {
    await ctx.close().catch(() => {});
  }
}

/**
 * Lightweight controller for playing/pausing the rendered soundtrack in sync with the live preview canvas.
 */
export class PreviewSoundController {
  private ctx: AudioContext | null = null;
  private source: AudioBufferSourceNode | null = null;
  private gainNode: GainNode | null = null;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
      this.gainNode = this.ctx.createGain();
      this.gainNode.connect(this.ctx.destination);
    }
    return this.ctx;
  }

  async playFromOffset(
    buffer: AudioBuffer | null,
    offsetSec: number,
    volume = 1
  ): Promise<boolean> {
    this.stopSource();
    if (!buffer) return false;
    const ctx = this.ensureContext();
    if (!ctx || !this.gainNode) return false;

    if (ctx.state === 'suspended') {
      try {
        await ctx.resume();
      } catch {
        return false;
      }
    }
    if (ctx.state !== 'running') return false;

    this.gainNode.gain.setValueAtTime(Math.max(0, Math.min(1.2, volume)), ctx.currentTime);
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.connect(this.gainNode);

    const clampedOffset = Math.max(
      0,
      Math.min(Math.max(0, buffer.duration - 0.05), offsetSec)
    );
    src.start(0, clampedOffset);
    this.source = src;
    return true;
  }

  setVolume(volume: number): void {
    if (this.ctx && this.gainNode) {
      this.gainNode.gain.setValueAtTime(
        Math.max(0, Math.min(1.2, volume)),
        this.ctx.currentTime
      );
    }
  }

  stopSource(): void {
    if (this.source) {
      try {
        this.source.stop();
        this.source.disconnect();
      } catch {
        // Ignore already-stopped source
      }
      this.source = null;
    }
  }

  dispose(): void {
    this.stopSource();
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
      this.gainNode = null;
    }
  }
}
