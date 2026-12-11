import { ArrayBufferTarget, Muxer } from 'mp4-muxer';

export type VideoAspect = '9:16' | '4:5' | '1:1' | '16:9';
export type VideoQualityId = '480p' | '720p' | '1080p' | '1440p';
export type VideoFormatId = 'mp4' | 'webm';

export interface VideoResolutionSpec {
  width: number;
  height: number;
  bitrate: number;
  fps: number;
  label: string;
  estimatedMbFor10s: number;
}

const QUALITY_SHORT_EDGE: Record<
  VideoQualityId,
  { shortPx: number; bitrate: number; name: string }
> = {
  '480p': {
    shortPx: 480,
    bitrate: 2_400_000,
    name: '480p SD (Ringan WhatsApp)',
  },
  '720p': {
    shortPx: 720,
    bitrate: 5_000_000,
    name: '720p HD (Standar Tajam)',
  },
  '1080p': {
    shortPx: 1080,
    bitrate: 8_800_000,
    name: '1080p Full HD (Reels / TikTok / Strava)',
  },
  '1440p': {
    shortPx: 1440,
    bitrate: 14_500_000,
    name: '1440p 2K QHD (Ultra Tajam)',
  },
};

function makeEven(n: number): number {
  return Math.round(n / 2) * 2;
}

export function getVideoResolutionSpec(
  aspect: VideoAspect,
  quality: VideoQualityId,
  durationSec = 10
): VideoResolutionSpec {
  const q = QUALITY_SHORT_EDGE[quality];
  let width = q.shortPx;
  let height = q.shortPx;

  if (aspect === '9:16') {
    width = makeEven(q.shortPx);
    height = makeEven((q.shortPx * 16) / 9);
  } else if (aspect === '4:5') {
    width = makeEven(q.shortPx);
    height = makeEven((q.shortPx * 5) / 4);
  } else if (aspect === '1:1') {
    width = makeEven(q.shortPx);
    height = makeEven(q.shortPx);
  } else {
    width = makeEven((q.shortPx * 16) / 9);
    height = makeEven(q.shortPx);
  }

  const totalSecWithOutro = durationSec + 1;
  const estMb = Number(
    (((q.bitrate + 128_000) * totalSecWithOutro) / 8 / (1024 * 1024)).toFixed(1)
  );

  return {
    width,
    height,
    bitrate: q.bitrate,
    fps: 30,
    label: `${q.name} - ${width}x${height} px`,
    estimatedMbFor10s: estMb,
  };
}

export interface ExportVideoParams {
  width: number;
  height: number;
  fps: number;
  bitrate: number;
  durationSec: number;
  format: VideoFormatId;
  audioBuffer?: AudioBuffer | null;
  renderFrameAtProgress: (
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    progress: number
  ) => void;
  onProgress: (ratio: number) => void;
}

export interface ExportVideoResult {
  blob: Blob;
  extension: 'mp4' | 'webm';
  hasAudio: boolean;
  usedFallbackNotice?: string;
}

async function resampleAudioBuffer(
  src: AudioBuffer,
  targetSampleRate: number
): Promise<AudioBuffer> {
  if (src.sampleRate === targetSampleRate) return src;
  const numCh = Math.min(2, src.numberOfChannels);
  const frames = Math.ceil(src.duration * targetSampleRate);
  const offline = new OfflineAudioContext(numCh, frames, targetSampleRate);
  const node = offline.createBufferSource();
  node.buffer = src;
  node.connect(offline.destination);
  node.start(0);
  return await offline.startRendering();
}

/**
 * Encodes an animation directly into an H.264 + AAC/Opus .mp4 file using WebCodecs + mp4-muxer
 * (faster than real-time, exact frame & audio sync), with automatic fallback to MediaRecorder
 * MP4 or WebM (with live audio stream muxing) when WebCodecs encoders are unavailable.
 */
export async function exportRouteAnimationVideo(
  params: ExportVideoParams
): Promise<ExportVideoResult> {
  const {
    width,
    height,
    fps,
    bitrate,
    durationSec,
    format,
    audioBuffer,
    renderFrameAtProgress,
    onProgress,
  } = params;

  const offscreen = document.createElement('canvas');
  offscreen.width = width;
  offscreen.height = height;
  const ctx = offscreen.getContext('2d');
  if (!ctx) {
    throw new Error('Gagal menyiapkan konteks kanvas 2D untuk ekspor video.');
  }

  const wantsAudio = Boolean(audioBuffer && audioBuffer.length > 0);

  // Path A: Deterministic H.264 (+ AAC/Opus) MP4 via WebCodecs + mp4-muxer
  if (
    format === 'mp4' &&
    typeof VideoEncoder !== 'undefined' &&
    typeof VideoFrame !== 'undefined'
  ) {
    const candidateVideoCodecs = [
      'avc1.640034',
      'avc1.4d0034',
      'avc1.420034',
      'avc1.64002a',
      'avc1.4d002a',
      'avc1.42002a',
      'avc1.42001f',
    ];

    let chosenVideoCodec: string | null = null;
    for (const c of candidateVideoCodecs) {
      try {
        const check = await VideoEncoder.isConfigSupported({
          codec: c,
          width,
          height,
          bitrate,
          framerate: fps,
        });
        if (check.supported) {
          chosenVideoCodec = c;
          break;
        }
      } catch {
        // Continue probing next H.264 profile/level
      }
    }

    // Probe WebCodecs AudioEncoder if soundtrack was selected
    let chosenAudioPlan: {
      webCodecsCodec: string;
      muxerCodec: 'aac' | 'opus';
      preparedBuffer: AudioBuffer;
      numberOfChannels: number;
      sampleRate: number;
    } | null = null;

    if (
      wantsAudio &&
      audioBuffer &&
      typeof AudioEncoder !== 'undefined' &&
      typeof AudioData !== 'undefined'
    ) {
      const numChannels = Math.min(2, audioBuffer.numberOfChannels);
      // 1. Probe AAC-LC (universal support across WhatsApp, IG Reels, TikTok, QuickTime, Android/iOS)
      try {
        const aacCheck = await AudioEncoder.isConfigSupported({
          codec: 'mp4a.40.2',
          sampleRate: audioBuffer.sampleRate,
          numberOfChannels: numChannels,
          bitrate: 128_000,
        });
        if (aacCheck.supported) {
          chosenAudioPlan = {
            webCodecsCodec: 'mp4a.40.2',
            muxerCodec: 'aac',
            preparedBuffer: audioBuffer,
            numberOfChannels: numChannels,
            sampleRate: audioBuffer.sampleRate,
          };
        }
      } catch {
        // Fallback to Opus probe
      }

      // 2. Probe Opus (48 kHz) if AAC-LC is not available on this OS/browser
      if (!chosenAudioPlan) {
        try {
          const opusCheck = await AudioEncoder.isConfigSupported({
            codec: 'opus',
            sampleRate: 48000,
            numberOfChannels: numChannels,
            bitrate: 128_000,
          });
          if (opusCheck.supported) {
            const resampled = await resampleAudioBuffer(audioBuffer, 48000);
            chosenAudioPlan = {
              webCodecsCodec: 'opus',
              muxerCodec: 'opus',
              preparedBuffer: resampled,
              numberOfChannels: numChannels,
              sampleRate: 48000,
            };
          }
        } catch {
          // Will fall through to MediaRecorder if audio is required
        }
      }
    }

    // Proceed with WebCodecs MP4 when video codec is supported AND (either no audio requested OR audio encoder is ready)
    if (chosenVideoCodec && (!wantsAudio || chosenAudioPlan !== null)) {
      const target = new ArrayBufferTarget();
      const muxer = new Muxer({
        target,
        video: {
          codec: 'avc',
          width,
          height,
        },
        ...(chosenAudioPlan
          ? {
              audio: {
                codec: chosenAudioPlan.muxerCodec,
                numberOfChannels: chosenAudioPlan.numberOfChannels,
                sampleRate: chosenAudioPlan.sampleRate,
              },
            }
          : {}),
        fastStart: 'in-memory',
      });

      let encoderError: Error | null = null;
      const videoEncoder = new VideoEncoder({
        output: (chunk, meta) => {
          muxer.addVideoChunk(chunk, meta);
        },
        error: (err) => {
          encoderError =
            err instanceof Error
              ? err
              : new Error('Gagal mengenkode stream video H.264 MP4');
        },
      });

      videoEncoder.configure({
        codec: chosenVideoCodec,
        width,
        height,
        bitrate,
        framerate: fps,
      });

      const activeFrames = Math.max(30, Math.round(durationSec * fps));
      const outroHoldFrames = Math.round(fps * 1.0);
      const totalFrames = activeFrames + outroHoldFrames;

      for (let i = 0; i < totalFrames; i++) {
        if (encoderError) throw encoderError;

        const p =
          i < activeFrames ? i / Math.max(1, activeFrames - 1) : 1;
        renderFrameAtProgress(ctx, width, height, p);

        const timestampUs = Math.round((i * 1_000_000) / fps);
        const durationUs = Math.round(1_000_000 / fps);
        const frame = new VideoFrame(offscreen, {
          timestamp: timestampUs,
          duration: durationUs,
        });

        const keyFrame = i % (fps * 2) === 0;
        videoEncoder.encode(frame, { keyFrame });
        frame.close();

        if (i % 6 === 0 || videoEncoder.encodeQueueSize > 10) {
          const videoWeight = chosenAudioPlan ? 0.9 : 1.0;
          onProgress(((i + 1) / totalFrames) * videoWeight);
          await new Promise((r) => window.setTimeout(r, 0));
        }
      }

      await videoEncoder.flush();
      videoEncoder.close();
      if (encoderError) throw encoderError;

      // Encode & mux full stereo soundtrack if selected
      if (chosenAudioPlan) {
        let audioErr: Error | null = null;
        const audioEncoder = new AudioEncoder({
          output: (chunk, meta) => {
            muxer.addAudioChunk(chunk, meta);
          },
          error: (err) => {
            audioErr =
              err instanceof Error
                ? err
                : new Error('Gagal mengenkode jalur audio MP4');
          },
        });

        audioEncoder.configure({
          codec: chosenAudioPlan.webCodecsCodec,
          sampleRate: chosenAudioPlan.sampleRate,
          numberOfChannels: chosenAudioPlan.numberOfChannels,
          bitrate: 128_000,
        });

        const buf = chosenAudioPlan.preparedBuffer;
        const sr = chosenAudioPlan.sampleRate;
        const numCh = chosenAudioPlan.numberOfChannels;
        const totalVideoSec = totalFrames / fps;
        const maxSamples = Math.min(
          buf.length,
          Math.round(totalVideoSec * sr)
        );
        const ch0 = buf.getChannelData(0);
        const ch1 = numCh > 1 ? buf.getChannelData(1) : ch0;
        const blockSize = 1024;

        for (let offset = 0; offset < maxSamples; offset += blockSize) {
          if (audioErr) throw audioErr;
          const count = Math.min(blockSize, maxSamples - offset);
          const planar = new Float32Array(count * numCh);
          planar.set(ch0.subarray(offset, offset + count), 0);
          if (numCh > 1) {
            planar.set(ch1.subarray(offset, offset + count), count);
          }

          const tsUs = Math.round((offset * 1_000_000) / sr);
          const audioData = new AudioData({
            format: 'f32-planar',
            sampleRate: sr,
            numberOfFrames: count,
            numberOfChannels: numCh,
            timestamp: tsUs,
            data: planar,
          });
          audioEncoder.encode(audioData);
          audioData.close();

          if (audioEncoder.encodeQueueSize > 24) {
            await new Promise((r) => window.setTimeout(r, 0));
          }
        }

        await audioEncoder.flush();
        audioEncoder.close();
        if (audioErr) throw audioErr;
      }

      muxer.finalize();
      onProgress(1);

      return {
        blob: new Blob([target.buffer], { type: 'video/mp4' }),
        extension: 'mp4',
        hasAudio: Boolean(chosenAudioPlan),
      };
    }
  }

  // Path B: Real-time MediaRecorder (for WebM OR fallback MP4 with live AudioContext stream)
  if (
    typeof MediaRecorder === 'undefined' ||
    typeof offscreen.captureStream !== 'function'
  ) {
    throw new Error(
      'Browser Anda tidak mendukung WebCodecs MP4 maupun MediaRecorder. Gunakan Chrome, Edge, atau Safari versi terbaru.'
    );
  }

  const mp4Mimes = wantsAudio
    ? [
        'video/mp4;codecs=avc1.42E01E,mp4a.40.2',
        'video/mp4;codecs=avc1,mp4a.40.2',
        'video/mp4',
      ]
    : ['video/mp4;codecs=avc1.42E01E', 'video/mp4;codecs=avc1', 'video/mp4'];

  const webmMimes = wantsAudio
    ? [
        'video/webm;codecs=vp9,opus',
        'video/webm;codecs=vp8,opus',
        'video/webm',
      ]
    : ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'];

  let selectedMime = '';
  let outExt: 'mp4' | 'webm' = format;
  let fallbackNotice: string | undefined;

  if (format === 'mp4') {
    const foundMp4 = mp4Mimes.find((m) => MediaRecorder.isTypeSupported(m));
    if (foundMp4) {
      selectedMime = foundMp4;
      outExt = 'mp4';
    } else {
      const foundWebm = webmMimes.find((m) => MediaRecorder.isTypeSupported(m));
      if (!foundWebm) {
        throw new Error(
          'Tidak ada codec rekaman video yang didukung browser ini.'
        );
      }
      selectedMime = foundWebm;
      outExt = 'webm';
      fallbackNotice =
        'Browser ini belum mendukung enkoder H.264+AAC MP4 langsung, sehingga video+audio disimpan dalam format .webm.';
    }
  } else {
    selectedMime =
      webmMimes.find((m) => MediaRecorder.isTypeSupported(m)) || '';
    if (!selectedMime) {
      const foundMp4 = mp4Mimes.find((m) => MediaRecorder.isTypeSupported(m));
      if (!foundMp4) {
        throw new Error(
          'Tidak ada codec rekaman video yang didukung browser ini.'
        );
      }
      selectedMime = foundMp4;
      outExt = 'mp4';
    }
  }

  return new Promise<ExportVideoResult>((resolve, reject) => {
    const canvasStream = offscreen.captureStream(fps);
    let recAudioCtx: AudioContext | null = null;
    let recAudioSrc: AudioBufferSourceNode | null = null;

    const tracks: MediaStreamTrack[] = [...canvasStream.getVideoTracks()];

    if (wantsAudio && audioBuffer) {
      try {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext })
            .webkitAudioContext;
        if (AudioCtx) {
          recAudioCtx = new AudioCtx();
          const dest = recAudioCtx.createMediaStreamDestination();
          recAudioSrc = recAudioCtx.createBufferSource();
          recAudioSrc.buffer = audioBuffer;
          recAudioSrc.connect(dest);
          tracks.push(...dest.stream.getAudioTracks());
        }
      } catch {
        // Proceed without audio track if browser blocks AudioContext
      }
    }

    const combinedStream = new MediaStream(tracks);
    const recorder = new MediaRecorder(combinedStream, {
      mimeType: selectedMime,
      videoBitsPerSecond: bitrate,
      ...(tracks.length > 1 ? { audioBitsPerSecond: 128_000 } : {}),
    });
    const chunks: BlobPart[] = [];

    const cleanupAudio = () => {
      if (recAudioSrc) {
        try {
          recAudioSrc.stop();
        } catch {
          // Ignore
        }
      }
      if (recAudioCtx) {
        recAudioCtx.close().catch(() => {});
      }
    };

    recorder.ondataavailable = (e) => {
      if (e.data && e.data.size > 0) chunks.push(e.data);
    };
    recorder.onerror = () => {
      cleanupAudio();
      reject(
        new Error('Terjadi gangguan saat merekam stream video dan audio.')
      );
    };
    recorder.onstop = () => {
      cleanupAudio();
      onProgress(1);
      resolve({
        blob: new Blob(chunks, {
          type: outExt === 'mp4' ? 'video/mp4' : 'video/webm',
        }),
        extension: outExt,
        hasAudio: tracks.length > 1,
        usedFallbackNotice: fallbackNotice,
      });
    };

    renderFrameAtProgress(ctx, width, height, 0);
    recorder.start(150);
    if (recAudioCtx && recAudioSrc) {
      recAudioCtx.resume().catch(() => {});
      recAudioSrc.start(0);
    }

    const totalMs = (durationSec + 0.95) * 1000;
    const activeMs = durationSec * 1000;
    const t0 = performance.now();

    const tick = (now: number) => {
      const elapsed = now - t0;
      const p = Math.min(1, elapsed / Math.max(1000, activeMs));
      renderFrameAtProgress(ctx, width, height, p);
      onProgress(Math.min(0.99, elapsed / totalMs));

      if (elapsed >= totalMs) {
        if (recorder.state === 'recording') recorder.stop();
        return;
      }
      window.requestAnimationFrame(tick);
    };
    window.requestAnimationFrame(tick);
  });
}
