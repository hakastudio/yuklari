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
    bitrate: 2_200_000,
    name: '480p SD (Ringan WhatsApp)',
  },
  '720p': {
    shortPx: 720,
    bitrate: 4_800_000,
    name: '720p HD (Standar Tajam)',
  },
  '1080p': {
    shortPx: 1080,
    bitrate: 8_500_000,
    name: '1080p Full HD (Reels / TikTok / Strava)',
  },
  '1440p': {
    shortPx: 1440,
    bitrate: 14_000_000,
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
    ((q.bitrate * totalSecWithOutro) / 8 / (1024 * 1024)).toFixed(1)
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
  usedFallbackNotice?: string;
}

/**
 * Encodes an animation directly into an H.264 .mp4 file using WebCodecs + mp4-muxer
 * (faster than real-time, exact frame accuracy), with automatic fallback to MediaRecorder
 * MP4 or WebM when running on browsers without WebCodecs VideoEncoder.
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

  // Try deterministic H.264 MP4 via WebCodecs + mp4-muxer when format === 'mp4'
  if (
    format === 'mp4' &&
    typeof VideoEncoder !== 'undefined' &&
    typeof VideoFrame !== 'undefined'
  ) {
    const candidateCodecs = [
      'avc1.640034', // High Profile Level 5.2 (supports up to 4K)
      'avc1.4d0034', // Main Profile Level 5.2
      'avc1.420034', // Baseline Level 5.2
      'avc1.64002a', // High Profile Level 4.2 (1080p)
      'avc1.4d002a', // Main Profile Level 4.2
      'avc1.42002a', // Baseline Level 4.2
      'avc1.42001f', // Baseline Level 3.1 (720p)
    ];

    let chosenCodec: string | null = null;
    for (const c of candidateCodecs) {
      try {
        const check = await VideoEncoder.isConfigSupported({
          codec: c,
          width,
          height,
          bitrate,
          framerate: fps,
        });
        if (check.supported) {
          chosenCodec = c;
          break;
        }
      } catch {
        // Continue probing next H.264 profile/level
      }
    }

    if (chosenCodec) {
      const target = new ArrayBufferTarget();
      const muxer = new Muxer({
        target,
        video: {
          codec: 'avc',
          width,
          height,
        },
        fastStart: 'in-memory',
      });

      let encoderError: Error | null = null;
      const encoder = new VideoEncoder({
        output: (chunk, meta) => {
          muxer.addVideoChunk(chunk, meta);
        },
        error: (err) => {
          encoderError =
            err instanceof Error ? err : new Error('Gagal mengenkode H.264 MP4');
        },
      });

      encoder.configure({
        codec: chosenCodec,
        width,
        height,
        bitrate,
        framerate: fps,
      });

      const activeFrames = Math.max(30, Math.round(durationSec * fps));
      const outroHoldFrames = Math.round(fps * 1.0); // Hold 100% finish screen for 1 second
      const totalFrames = activeFrames + outroHoldFrames;

      for (let i = 0; i < totalFrames; i++) {
        if (encoderError) throw encoderError;

        const p =
          i < activeFrames
            ? i / Math.max(1, activeFrames - 1)
            : 1;
        renderFrameAtProgress(ctx, width, height, p);

        const timestampUs = Math.round((i * 1_000_000) / fps);
        const durationUs = Math.round(1_000_000 / fps);
        const frame = new VideoFrame(offscreen, {
          timestamp: timestampUs,
          duration: durationUs,
        });

        const keyFrame = i % (fps * 2) === 0;
        encoder.encode(frame, { keyFrame });
        frame.close();

        // Yield periodically to keep UI responsive & avoid encoder queue backpressure
        if (i % 6 === 0 || encoder.encodeQueueSize > 10) {
          onProgress((i + 1) / totalFrames);
          await new Promise((r) => window.setTimeout(r, 0));
        }
      }

      await encoder.flush();
      encoder.close();
      if (encoderError) throw encoderError;

      muxer.finalize();
      onProgress(1);

      return {
        blob: new Blob([target.buffer], { type: 'video/mp4' }),
        extension: 'mp4',
      };
    }
  }

  // Real-time MediaRecorder path (for WebM OR fallback MP4 if MediaRecorder supports video/mp4)
  if (
    typeof MediaRecorder === 'undefined' ||
    typeof offscreen.captureStream !== 'function'
  ) {
    throw new Error(
      'Browser Anda tidak mendukung WebCodecs MP4 maupun MediaRecorder. Gunakan Chrome, Edge, atau Safari versi terbaru.'
    );
  }

  const mp4Mimes = [
    'video/mp4;codecs=avc1.42E01E',
    'video/mp4;codecs=avc1',
    'video/mp4',
  ];
  const webmMimes = [
    'video/webm;codecs=vp9',
    'video/webm;codecs=vp8',
    'video/webm',
  ];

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
        throw new Error('Tidak ada codec rekaman video yang didukung browser ini.');
      }
      selectedMime = foundWebm;
      outExt = 'webm';
      fallbackNotice =
        'Browser ini belum mendukung enkoder H.264 MP4 langsung, sehingga video disimpan dalam format .webm.';
    }
  } else {
    selectedMime =
      webmMimes.find((m) => MediaRecorder.isTypeSupported(m)) || '';
    if (!selectedMime) {
      const foundMp4 = mp4Mimes.find((m) => MediaRecorder.isTypeSupported(m));
      if (!foundMp4) {
        throw new Error('Tidak ada codec rekaman video yang didukung browser ini.');
      }
      selectedMime = foundMp4;
      outExt = 'mp4';
    }
  }

  return new Promise<ExportVideoResult>((resolve, reject) => {
    const stream = offscreen.captureStream(fps);
    const recorder = new MediaRecorder(stream, {
      mimeType: selectedMime,
      videoBitsPerSecond: bitrate,
    });
    const chunks: BlobPart[] = [];

    recorder.ondataavailable = (e) => {
      if (e.data && e.data.size > 0) chunks.push(e.data);
    };
    recorder.onerror = () => {
      reject(new Error('Terjadi gangguan saat merekam stream video kanvas.'));
    };
    recorder.onstop = () => {
      onProgress(1);
      resolve({
        blob: new Blob(chunks, {
          type: outExt === 'mp4' ? 'video/mp4' : 'video/webm',
        }),
        extension: outExt,
        usedFallbackNotice: fallbackNotice,
      });
    };

    renderFrameAtProgress(ctx, width, height, 0);
    recorder.start(150);

    const totalMs = (durationSec + 0.8) * 1000;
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
