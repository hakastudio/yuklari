import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Discipline, GpxPoint, GpxRouteItem } from '../types';
import {
  buildSmoothAnimationFrames,
  computeTrackStats,
  haversineKm,
  parseGpxXml,
  parseStravaTextData,
  triggerGpxDownload,
} from '../utils/gpx';
import {
  ACTOR_OPTIONS,
  ActorKind,
  drawMovingActor,
} from '../utils/canvasActors';
import {
  exportRouteAnimationVideo,
  getVideoResolutionSpec,
  VideoAspect,
  VideoFormatId,
  VideoQualityId,
} from '../utils/videoExporter';

type CameraMode = 'overview' | 'follow';

interface AnimasiLariToolProps {
  routes: GpxRouteItem[];
  initialRoute: GpxRouteItem | null;
  onSaveRecordedRoute: (route: GpxRouteItem) => void;
}

function fmtPaceMinKm(secPerKm: number): string {
  if (!Number.isFinite(secPerKm) || secPerKm <= 0) return '05:30';
  const total = Math.round(secPerKm);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function fmtClockDuration(totalSec: number): string {
  const s = Math.max(0, Math.round(totalSec));
  const hh = Math.floor(s / 3600);
  const mm = Math.floor((s % 3600) / 60);
  const ss = s % 60;
  if (hh > 0) {
    return `${hh}:${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}`;
  }
  return `${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}`;
}

function defaultActorForDiscipline(d: Discipline): ActorKind {
  return d === 'ROAD' ? 'runner' : 'trail-hiker';
}

const SAMPLE_STRAVA_POLYLINE =
  '~wac@}g_dSeGmIqAcP~KsU~U~CpHzP`F~QiKfN';

export const AnimasiLariTool: React.FC<AnimasiLariToolProps> = ({
  routes,
  initialRoute,
  onSaveRecordedRoute,
}) => {
  const defaultRoute = initialRoute ?? routes[0] ?? null;

  const [activePoints, setActivePoints] = useState<GpxPoint[]>(
    () => defaultRoute?.points ?? []
  );
  const [activityTitle, setActivityTitle] = useState<string>(
    () => defaultRoute?.title ?? 'Loop Stadion Sumpah Pemuda PKOR 5K'
  );
  const [runnerName, setRunnerName] = useState<string>('Pelari Yuklari');
  const [locationLabel, setLocationLabel] = useState<string>(
    () => defaultRoute?.city ?? 'Bandar Lampung'
  );
  const [discipline, setDiscipline] = useState<Discipline>(
    () => defaultRoute?.discipline ?? 'ROAD'
  );
  const [selectedRouteId, setSelectedRouteId] = useState<string>(
    () => defaultRoute?.id ?? ''
  );

  // Moving Actor / Vehicle Icon Controls (default enlarged to 1.35x per user preference)
  const [actorKind, setActorKind] = useState<ActorKind>(() =>
    defaultActorForDiscipline(defaultRoute?.discipline ?? 'ROAD')
  );
  const [actorSizeScale, setActorSizeScale] = useState<number>(1.35);

  // Video Format, Aspect Ratio & Download Resolution Controls
  const [videoFormat, setVideoFormat] = useState<VideoFormatId>('mp4');
  const [aspect, setAspect] = useState<VideoAspect>('9:16');
  const [videoQuality, setVideoQuality] = useState<VideoQualityId>('1080p');
  const [cameraMode, setCameraMode] = useState<CameraMode>('overview');
  const [durationVideoSec, setDurationVideoSec] = useState<number>(10);
  const [manualPaceSec, setManualPaceSec] = useState<number>(330);

  // Data source tabs
  const [sourceTab, setSourceTab] = useState<
    'database' | 'strava-file' | 'strava-paste' | 'live-gps'
  >('database');
  const [stravaPasteText, setStravaPasteText] = useState<string>('');
  const [statusBanner, setStatusBanner] = useState<{
    kind: 'idle' | 'loading' | 'error' | 'ok';
    msg: string;
  }>({ kind: 'idle', msg: '' });

  // Live GPS Tracking state
  const [isGpsRecording, setIsGpsRecording] = useState<boolean>(false);
  const [liveGpsPoints, setLiveGpsPoints] = useState<GpxPoint[]>([]);
  const [liveElapsedSec, setLiveElapsedSec] = useState<number>(0);
  const gpsWatchIdRef = useRef<number | null>(null);

  // Playback & Export progress (auto-plays initial preview once so user sees live animation immediately)
  const [progress, setProgress] = useState<number>(0);
  const [isPlaying, setIsPlaying] = useState<boolean>(true);
  const [isExportingVideo, setIsExportingVideo] = useState<boolean>(false);
  const [exportProgressPct, setExportProgressPct] = useState<number>(0);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const logoImgRef = useRef<HTMLImageElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const animStartRef = useRef<number | null>(null);
  const startOffsetProgressRef = useRef<number>(0);

  useEffect(() => {
    const img = new Image();
    img.src = '/yuklari-logo-dark.png';
    img.onload = () => {
      logoImgRef.current = img;
    };
  }, []);

  useEffect(() => {
    if (!initialRoute) return;
    setSelectedRouteId(initialRoute.id);
    setActivePoints(initialRoute.points);
    setActivityTitle(initialRoute.title);
    setLocationLabel(initialRoute.city);
    setDiscipline(initialRoute.discipline);
    setActorKind(defaultActorForDiscipline(initialRoute.discipline));
    setProgress(0);
    startOffsetProgressRef.current = 0;
    animStartRef.current = null;
    setIsPlaying(true);
  }, [initialRoute]);

  useEffect(() => {
    if (!isGpsRecording) return;
    const id = window.setInterval(() => {
      setLiveElapsedSec((s) => s + 1);
    }, 1000);
    return () => window.clearInterval(id);
  }, [isGpsRecording]);

  useEffect(() => {
    return () => {
      if (gpsWatchIdRef.current !== null && 'geolocation' in navigator) {
        navigator.geolocation.clearWatch(gpsWatchIdRef.current);
      }
    };
  }, []);

  const stats = useMemo(() => computeTrackStats(activePoints), [activePoints]);
  const effectiveDurationSec =
    stats.durationSec && stats.durationSec > 0
      ? stats.durationSec
      : Math.round(stats.distanceKm * manualPaceSec);
  const effectivePaceSec =
    stats.distanceKm > 0
      ? effectiveDurationSec / stats.distanceKm
      : manualPaceSec;
  const effectiveSpeedKmh =
    effectiveDurationSec > 0
      ? (stats.distanceKm / effectiveDurationSec) * 3600
      : 0;

  const smoothFrames = useMemo(
    () => buildSmoothAnimationFrames(activePoints, 600),
    [activePoints]
  );

  const kmMarkers = useMemo(() => {
    const out: Array<{ km: number; lat: number; lon: number; frameIdx: number }> =
      [];
    if (smoothFrames.length < 2) return out;
    const total = smoothFrames[smoothFrames.length - 1].cumKm;
    const step = total > 30 ? 5 : total > 12 ? 2 : 1;
    let nextKm = step;
    for (let i = 1; i < smoothFrames.length; i++) {
      if (smoothFrames[i].cumKm >= nextKm) {
        out.push({
          km: nextKm,
          lat: smoothFrames[i].lat,
          lon: smoothFrames[i].lon,
          frameIdx: i,
        });
        nextKm += step;
      }
    }
    return out;
  }, [smoothFrames]);

  // Preview stage size (720p base for crisp interactive preview) & Export spec (480p / 720p / 1080p / 1440p)
  const previewSpec = useMemo(
    () => getVideoResolutionSpec(aspect, '720p', durationVideoSec),
    [aspect, durationVideoSec]
  );

  const exportSpec = useMemo(
    () => getVideoResolutionSpec(aspect, videoQuality, durationVideoSec),
    [aspect, videoQuality, durationVideoSec]
  );

  // Resolution-independent Scene Renderer (used by both Live Preview and Offline H.264 MP4 / PNG Exporter)
  const renderScene = useCallback(
    (
      ctx: CanvasRenderingContext2D,
      w: number,
      h: number,
      p: number
    ) => {
      // Universal scale unit relative to 540px reference short-edge
      const u = Math.min(w, h) / 540;
      const isLandscape = w > h;

      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = '#070A12';
      ctx.fillRect(0, 0, w, h);

      // Subtle telemetry grid
      ctx.strokeStyle = 'rgba(144, 160, 192, 0.08)';
      ctx.lineWidth = Math.max(1, 1 * u);
      const gridGap = Math.round(58 * u);
      for (let gx = gridGap; gx < w; gx += gridGap) {
        ctx.beginPath();
        ctx.moveTo(gx, 0);
        ctx.lineTo(gx, h);
        ctx.stroke();
      }
      for (let gy = gridGap; gy < h; gy += gridGap) {
        ctx.beginPath();
        ctx.moveTo(0, gy);
        ctx.lineTo(w, gy);
        ctx.stroke();
      }

      if (smoothFrames.length < 2) {
        ctx.fillStyle = '#A8B5CF';
        ctx.font = `600 ${Math.round(17 * u)}px "Plus Jakarta Sans", sans-serif`;
        ctx.textAlign = 'center';
        ctx.fillText(
          'Pilih rute, unggah file Strava, atau rekam Live GPS',
          w / 2,
          h / 2
        );
        return;
      }

      const clampedP = Math.max(0, Math.min(1, p));
      const maxFrameIdx = smoothFrames.length - 1;
      const exactIdx = clampedP * maxFrameIdx;
      const idx0 = Math.min(maxFrameIdx, Math.max(0, Math.floor(exactIdx)));
      const idx1 = Math.min(maxFrameIdx, idx0 + 1);
      const frac = exactIdx - idx0;
      const f0 = smoothFrames[idx0];
      const f1 = smoothFrames[idx1];

      // Sub-frame continuous floating-point coordinate & telemetry interpolation
      const currentPt = {
        lat: f0.lat + (f1.lat - f0.lat) * frac,
        lon: f0.lon + (f1.lon - f0.lon) * frac,
        ele: f0.ele + (f1.ele - f0.ele) * frac,
        cumKm: f0.cumKm + (f1.cumKm - f0.cumKm) * frac,
        cumGainM: f0.cumGainM + (f1.cumGainM - f0.cumGainM) * frac,
        hr: f0.hr ?? f1.hr,
      };
      const activeIdx = idx0;

      const headerH = (isLandscape ? 88 : 126) * u;
      const footerH = (isLandscape ? 148 : 232) * u;
      const mapPadX = 62 * u;
      const mapTop = headerH + 26 * u;
      const mapH = Math.max(140 * u, h - headerH - footerH - 52 * u);
      const mapW = w - mapPadX * 2;

      let minLat = Infinity;
      let maxLat = -Infinity;
      let minLon = Infinity;
      let maxLon = -Infinity;
      for (const f of smoothFrames) {
        if (f.lat < minLat) minLat = f.lat;
        if (f.lat > maxLat) maxLat = f.lat;
        if (f.lon < minLon) minLon = f.lon;
        if (f.lon > maxLon) maxLon = f.lon;
      }

      const fullLatSpan = Math.max(maxLat - minLat, 0.0008);
      const fullLonSpan = Math.max(maxLon - minLon, 0.0008);

      let viewMinLat = minLat;
      let viewMinLon = minLon;
      let viewLatSpan = fullLatSpan;
      let viewLonSpan = fullLonSpan;

      if (cameraMode === 'follow') {
        viewLatSpan = fullLatSpan * 0.52;
        viewLonSpan = fullLonSpan * 0.52;
        viewMinLat = currentPt.lat - viewLatSpan / 2;
        viewMinLon = currentPt.lon - viewLonSpan / 2;
      }

      const cosFactor = Math.max(
        0.25,
        Math.cos(((minLat + maxLat) / 2) * (Math.PI / 180))
      );
      const adjLonSpan = viewLonSpan * cosFactor;
      const scale = Math.min(mapW / adjLonSpan, mapH / viewLatSpan);
      const offsetX = mapPadX + (mapW - adjLonSpan * scale) / 2;
      const offsetY = mapTop + (mapH - viewLatSpan * scale) / 2;

      const project = (lat: number, lon: number) => ({
        x: offsetX + (lon - viewMinLon) * cosFactor * scale,
        y: mapTop + mapH - (offsetY - mapTop + (lat - viewMinLat) * scale),
      });

      // Clip map stage with generous margin so tall articulated runner/cyclist silhouettes never clip
      ctx.save();
      ctx.beginPath();
      ctx.rect(6 * u, mapTop - 54 * u, w - 12 * u, mapH + 92 * u);
      ctx.clip();

      // Radar scope ring
      ctx.strokeStyle = 'rgba(144, 160, 192, 0.14)';
      ctx.setLineDash([5 * u, 6 * u]);
      ctx.lineWidth = 1.2 * u;
      ctx.beginPath();
      ctx.arc(
        w / 2,
        mapTop + mapH / 2,
        Math.min(mapW, mapH) * 0.43,
        0,
        Math.PI * 2
      );
      ctx.stroke();
      ctx.setLineDash([]);

      // Ghost track
      ctx.beginPath();
      smoothFrames.forEach((f, idx) => {
        const pt = project(f.lat, f.lon);
        if (idx === 0) ctx.moveTo(pt.x, pt.y);
        else ctx.lineTo(pt.x, pt.y);
      });
      ctx.strokeStyle = 'rgba(148, 163, 196, 0.24)';
      ctx.lineWidth = 3.6 * u;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.stroke();

      const actorPos = project(currentPt.lat, currentPt.lon);

      // Active Electric Lime trail drawn continuously right up to exact sub-pixel actorPos
      if (exactIdx > 0.01) {
        ctx.beginPath();
        for (let i = 0; i <= activeIdx; i++) {
          const pt = project(smoothFrames[i].lat, smoothFrames[i].lon);
          if (i === 0) ctx.moveTo(pt.x, pt.y);
          else ctx.lineTo(pt.x, pt.y);
        }
        ctx.lineTo(actorPos.x, actorPos.y);
        ctx.strokeStyle = '#B8FF00';
        ctx.lineWidth = 5.2 * u;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.stroke();

        // Bright motion-wake comet highlight right behind the moving athlete/vehicle
        const wakeStart = Math.max(0, activeIdx - 22);
        ctx.beginPath();
        for (let i = wakeStart; i <= activeIdx; i++) {
          const pt = project(smoothFrames[i].lat, smoothFrames[i].lon);
          if (i === wakeStart) ctx.moveTo(pt.x, pt.y);
          else ctx.lineTo(pt.x, pt.y);
        }
        ctx.lineTo(actorPos.x, actorPos.y);
        ctx.strokeStyle = 'rgba(241, 245, 255, 0.72)';
        ctx.lineWidth = 2.4 * u;
        ctx.stroke();
      }

      // Dynamic footstrike / ground-contact ripples fading behind runner or hiker
      if (
        (actorKind === 'runner' || actorKind === 'trail-hiker') &&
        clampedP > 0.01 &&
        clampedP < 0.998
      ) {
        const totalSteps = durationVideoSec * 5.4; // ~162 steps/min real running rhythm
        const currentStepFloat = clampedP * totalSteps;
        const latestStepInt = Math.floor(currentStepFloat);
        for (let st = Math.max(1, latestStepInt - 3); st <= latestStepInt; st++) {
          const age = currentStepFloat - st; // 0 .. 4
          if (age >= 0 && age <= 2.6) {
            const stepP = st / totalSteps;
            const stIdx = Math.min(
              maxFrameIdx,
              Math.max(0, Math.round(stepP * maxFrameIdx))
            );
            const stPos = project(
              smoothFrames[stIdx].lat,
              smoothFrames[stIdx].lon
            );
            const alpha = (1 - age / 2.6) * 0.48;
            const rad = (4 + age * 6.5) * u;
            ctx.strokeStyle = `rgba(184, 255, 0, ${alpha.toFixed(3)})`;
            ctx.lineWidth = 1.4 * u;
            ctx.beginPath();
            ctx.ellipse(stPos.x, stPos.y + 3 * u, rad, rad * 0.48, 0, 0, Math.PI * 2);
            ctx.stroke();
          }
        }
      }

      // Km Split Pins
      ctx.font = `600 ${Math.round(11 * u)}px "IBM Plex Mono", monospace`;
      for (const kmPin of kmMarkers) {
        if (kmPin.frameIdx <= activeIdx) {
          const pos = project(kmPin.lat, kmPin.lon);
          ctx.fillStyle = '#0D111D';
          ctx.strokeStyle = '#B8FF00';
          ctx.lineWidth = 1.4 * u;
          ctx.beginPath();
          ctx.roundRect(
            pos.x + 7 * u,
            pos.y - 19 * u,
            36 * u,
            19 * u,
            4 * u
          );
          ctx.fill();
          ctx.stroke();

          ctx.fillStyle = '#F1F5FF';
          ctx.textAlign = 'center';
          ctx.fillText(`${kmPin.km}K`, pos.x + 25 * u, pos.y - 5.5 * u);
        }
      }

      // Start Beacon ('S') & Finish Pin ('F')
      const startPos = project(smoothFrames[0].lat, smoothFrames[0].lon);
      ctx.fillStyle = '#22E5B6';
      ctx.beginPath();
      ctx.arc(startPos.x, startPos.y, 6.2 * u, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#070A12';
      ctx.lineWidth = 1.6 * u;
      ctx.stroke();

      if (activeIdx === maxFrameIdx) {
        const endPos = project(
          smoothFrames[maxFrameIdx].lat,
          smoothFrames[maxFrameIdx].lon
        );
        ctx.fillStyle = '#FF4D6D';
        ctx.beginPath();
        ctx.arc(endPos.x, endPos.y, 6.5 * u, 0, Math.PI * 2);
        ctx.fill();
      }

      // Compute smoothed heading, upcoming corner turn-rate, and local terrain slope grade
      const backIdx = Math.max(0, activeIdx - 8);
      const midIdx = activeIdx;
      const fwdIdx = Math.min(maxFrameIdx, activeIdx + 8);
      const farFwdIdx = Math.min(maxFrameIdx, activeIdx + 18);

      const pBack = project(smoothFrames[backIdx].lat, smoothFrames[backIdx].lon);
      const pMid = project(smoothFrames[midIdx].lat, smoothFrames[midIdx].lon);
      const pFwd = project(smoothFrames[fwdIdx].lat, smoothFrames[fwdIdx].lon);
      const pFar = project(
        smoothFrames[farFwdIdx].lat,
        smoothFrames[farFwdIdx].lon
      );

      const headingRad = Math.atan2(pFwd.y - pBack.y, pFwd.x - pBack.x);
      const aheadHeadingRad = Math.atan2(pFar.y - pMid.y, pFar.x - pMid.x);
      let turnRateRad = aheadHeadingRad - headingRad;
      while (turnRateRad > Math.PI) turnRateRad -= Math.PI * 2;
      while (turnRateRad < -Math.PI) turnRateRad += Math.PI * 2;

      const segDistM =
        Math.max(
          0.005,
          smoothFrames[fwdIdx].cumKm - smoothFrames[backIdx].cumKm
        ) * 1000;
      const slopeGradePct =
        ((smoothFrames[fwdIdx].ele - smoothFrames[backIdx].ele) / segDistM) *
        100;

      // Natural cadence: ~2.7 full gait/pedal cycles per second of animation video
      const phaseRad = clampedP * durationVideoSec * 2.7 * Math.PI * 2;

      drawMovingActor(
        ctx,
        actorPos.x,
        actorPos.y,
        headingRad,
        phaseRad,
        actorKind,
        u * actorSizeScale,
        { turnRateRad, slopeGradePct }
      );

      ctx.restore();

      // Top Header Brand & Activity Title
      ctx.textAlign = 'left';
      if (logoImgRef.current) {
        const logoH = 26 * u;
        const logoW =
          (logoImgRef.current.width / logoImgRef.current.height) * logoH;
        ctx.drawImage(logoImgRef.current, 28 * u, 23 * u, logoW, logoH);
      } else {
        ctx.fillStyle = '#B8FF00';
        ctx.font = `700 ${Math.round(20 * u)}px "Plus Jakarta Sans", sans-serif`;
        ctx.fillText('YUKLARI', 28 * u, 44 * u);
      }

      // Activity Mode Tag Top-Right
      const modeBadgeText =
        actorKind === 'bicycle'
          ? 'CYCLING'
          : actorKind === 'motorcycle'
          ? 'TOURING'
          : actorKind === 'car'
          ? 'DRIVE'
          : discipline;

      ctx.fillStyle = '#111625';
      ctx.strokeStyle = '#647494';
      ctx.lineWidth = 1.2 * u;
      ctx.beginPath();
      ctx.roundRect(w - 118 * u, 21 * u, 90 * u, 28 * u, 6 * u);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#B8FF00';
      ctx.font = `600 ${Math.round(12 * u)}px "IBM Plex Mono", monospace`;
      ctx.textAlign = 'center';
      ctx.fillText(modeBadgeText, w - 73 * u, 39.5 * u);

      ctx.textAlign = 'left';
      ctx.fillStyle = '#F1F5FF';
      ctx.font = `700 ${Math.round(19.5 * u)}px "Plus Jakarta Sans", sans-serif`;
      const maxChars = isLandscape ? 54 : 35;
      const clippedTitle =
        activityTitle.length > maxChars
          ? `${activityTitle.slice(0, maxChars - 1)}...`
          : activityTitle;
      ctx.fillText(clippedTitle, 28 * u, 76 * u);

      ctx.fillStyle = '#A8B5CF';
      ctx.font = `500 ${Math.round(13 * u)}px "Plus Jakarta Sans", sans-serif`;
      ctx.fillText(`${locationLabel}  |  ${runnerName}`, 28 * u, 98 * u);

      // Bottom Telemetry HUD
      const hudY = h - footerH + 10 * u;
      ctx.fillStyle = 'rgba(13, 17, 29, 0.94)';
      ctx.strokeStyle = '#1F283D';
      ctx.lineWidth = 1.3 * u;
      ctx.beginPath();
      ctx.roundRect(22 * u, hudY, w - 44 * u, footerH - 28 * u, 12 * u);
      ctx.fill();
      ctx.stroke();

      const liveElapsed = Math.round(clampedP * effectiveDurationSec);
      const isVehicleOrBike =
        actorKind === 'bicycle' ||
        actorKind === 'motorcycle' ||
        actorKind === 'car';

      const metrics = [
        { label: 'JARAK', value: `${currentPt.cumKm.toFixed(2)} km` },
        { label: 'WAKTU', value: fmtClockDuration(liveElapsed) },
        isVehicleOrBike
          ? { label: 'KECEPATAN', value: `${effectiveSpeedKmh.toFixed(1)} km/j` }
          : { label: 'PACE', value: `${fmtPaceMinKm(effectivePaceSec)} /km` },
        {
          label: currentPt.hr ? 'ELEV / HR' : 'ELEV GAIN',
          value: currentPt.hr
            ? `+${Math.round(currentPt.cumGainM)}m | ${currentPt.hr}`
            : `+${Math.round(currentPt.cumGainM)} m`,
        },
      ];

      const colW = (w - 76 * u) / metrics.length;
      metrics.forEach((m, i) => {
        const mx = 38 * u + i * colW;
        ctx.fillStyle = '#90A0C0';
        ctx.font = `600 ${Math.round(11 * u)}px "Plus Jakarta Sans", sans-serif`;
        ctx.textAlign = 'left';
        ctx.fillText(m.label, mx, hudY + 27 * u);

        ctx.fillStyle = i === 0 ? '#B8FF00' : '#F1F5FF';
        ctx.font = `600 ${Math.round((isLandscape ? 18 : 15.5) * u)}px "IBM Plex Mono", monospace`;
        ctx.fillText(m.value, mx, hudY + 51 * u);
      });

      // Bottom Elevation Profile inside HUD
      const profX = 38 * u;
      const profW = w - 76 * u;
      const profTop = hudY + 70 * u;
      const profH = footerH - 114 * u;

      if (profH >= 32 * u) {
        let minE = Infinity;
        let maxE = -Infinity;
        for (const f of smoothFrames) {
          if (f.ele < minE) minE = f.ele;
          if (f.ele > maxE) maxE = f.ele;
        }
        const eSpan = Math.max(12, maxE - minE);

        ctx.beginPath();
        smoothFrames.forEach((f, idx) => {
          const px = profX + (idx / maxFrameIdx) * profW;
          const py =
            profTop + profH - ((f.ele - minE) / eSpan) * (profH - 12 * u);
          if (idx === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        });
        ctx.strokeStyle = 'rgba(144, 160, 192, 0.25)';
        ctx.lineWidth = 2 * u;
        ctx.stroke();

        if (activeIdx >= 1) {
          ctx.beginPath();
          for (let i = 0; i <= activeIdx; i++) {
            const px = profX + (i / maxFrameIdx) * profW;
            const py =
              profTop +
              profH -
              ((smoothFrames[i].ele - minE) / eSpan) * (profH - 12 * u);
            if (i === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
          ctx.strokeStyle = '#22E5B6';
          ctx.lineWidth = 2.6 * u;
          ctx.stroke();
        }

        ctx.fillStyle = '#90A0C0';
        ctx.font = `500 ${Math.round(11 * u)}px "IBM Plex Mono", monospace`;
        ctx.textAlign = 'right';
        ctx.fillText(
          `Elevasi: ${Math.round(currentPt.ele)} mdpl`,
          profX + profW,
          profTop + 9 * u
        );
      }
    },
    [
      smoothFrames,
      cameraMode,
      kmMarkers,
      actorKind,
      actorSizeScale,
      discipline,
      activityTitle,
      locationLabel,
      runnerName,
      effectiveDurationSec,
      effectivePaceSec,
      effectiveSpeedKmh,
      durationVideoSec,
    ]
  );

  // Paint interactive preview canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    renderScene(ctx, previewSpec.width, previewSpec.height, progress);
  }, [renderScene, previewSpec, progress]);

  // Live preview requestAnimationFrame loop
  useEffect(() => {
    if (!isPlaying) {
      animStartRef.current = null;
      return;
    }

    let rafId = 0;
    const step = (timestamp: number) => {
      if (animStartRef.current === null) {
        animStartRef.current = timestamp;
      }
      const elapsedSec = (timestamp - animStartRef.current) / 1000;
      const nextP =
        startOffsetProgressRef.current +
        elapsedSec / Math.max(3, durationVideoSec);

      if (nextP >= 1) {
        setProgress(1);
        setIsPlaying(false);
        return;
      }

      setProgress(nextP);
      rafId = window.requestAnimationFrame(step);
    };

    rafId = window.requestAnimationFrame(step);
    return () => window.cancelAnimationFrame(rafId);
  }, [isPlaying, durationVideoSec]);

  const handleTogglePlay = () => {
    if (smoothFrames.length < 2 || isExportingVideo) return;
    if (isPlaying) {
      setIsPlaying(false);
      startOffsetProgressRef.current = progress;
    } else {
      const startFrom = progress >= 0.99 ? 0 : progress;
      startOffsetProgressRef.current = startFrom;
      setProgress(startFrom);
      animStartRef.current = null;
      setIsPlaying(true);
    }
  };

  // Multi-resolution MP4 / WebM Video Export
  const handleDownloadVideo = async () => {
    if (smoothFrames.length < 2 || isExportingVideo) return;
    setIsPlaying(false);
    setIsExportingVideo(true);
    setExportProgressPct(0);
    setStatusBanner({
      kind: 'loading',
      msg: `Menyusun video ${videoFormat.toUpperCase()} ukuran ${exportSpec.width}x${exportSpec.height} px (${videoQuality})...`,
    });

    try {
      const result = await exportRouteAnimationVideo({
        width: exportSpec.width,
        height: exportSpec.height,
        fps: exportSpec.fps,
        bitrate: exportSpec.bitrate,
        durationSec: durationVideoSec,
        format: videoFormat,
        renderFrameAtProgress: renderScene,
        onProgress: (ratio) => {
          setExportProgressPct(Math.round(ratio * 100));
          setProgress(ratio);
        },
      });

      const url = URL.createObjectURL(result.blob);
      const a = document.createElement('a');
      const slug = activityTitle
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/(^-|-$)/g, '');
      a.href = url;
      a.download = `${slug || 'yuklari-video'}-${videoQuality}.${result.extension}`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);

      const actualMb = (result.blob.size / (1024 * 1024)).toFixed(2);
      setStatusBanner({
        kind: 'ok',
        msg:
          result.usedFallbackNotice ??
          `Video .${result.extension.toUpperCase()} (${exportSpec.width}x${exportSpec.height} px, ${actualMb} MB) berhasil dibuat dan diunduh.`,
      });
    } catch (err) {
      setStatusBanner({
        kind: 'error',
        msg:
          err instanceof Error
            ? err.message
            : 'Gagal mengekspor file video animasi.',
      });
    } finally {
      setIsExportingVideo(false);
    }
  };

  // High-res PNG Poster export at the exact selected download resolution
  const handleExportPosterPng = () => {
    if (smoothFrames.length < 2) return;
    const offscreen = document.createElement('canvas');
    offscreen.width = exportSpec.width;
    offscreen.height = exportSpec.height;
    const ctx = offscreen.getContext('2d');
    if (!ctx) return;
    renderScene(ctx, exportSpec.width, exportSpec.height, progress);

    const url = offscreen.toDataURL('image/png');
    const a = document.createElement('a');
    const slug = activityTitle
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '');
    a.href = url;
    a.download = `${slug || 'yuklari-poster'}-${exportSpec.width}x${exportSpec.height}.png`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  // Source handlers
  const handleSelectDbRoute = (id: string) => {
    setSelectedRouteId(id);
    const found = routes.find((r) => r.id === id);
    if (!found) return;
    setActivePoints(found.points);
    setActivityTitle(found.title);
    setLocationLabel(found.city);
    setDiscipline(found.discipline);
    setActorKind(defaultActorForDiscipline(found.discipline));
    startOffsetProgressRef.current = 0;
    setProgress(0);
    setIsPlaying(true);
  };

  const handleUploadActivityFile = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setStatusBanner({
      kind: 'loading',
      msg: `Membaca data telemetri dari ${file.name}...`,
    });
    try {
      const text = await file.text();
      const lower = file.name.toLowerCase();
      const parsed =
        lower.endsWith('.json') || lower.endsWith('.geojson')
          ? parseStravaTextData(text)
          : parseGpxXml(text);

      setActivePoints(parsed.points);
      const cleanName = file.name.replace(/\.[^/.]+$/, '');
      setActivityTitle(parsed.name || cleanName);
      startOffsetProgressRef.current = 0;
      setProgress(0);
      setIsPlaying(true);
      setStatusBanner({
        kind: 'ok',
        msg: `Data "${parsed.name || cleanName}" (${parsed.points.length} titik GPS) siap dijadikan video animasi.`,
      });
    } catch (err) {
      setStatusBanner({
        kind: 'error',
        msg:
          err instanceof Error
            ? err.message
            : 'Gagal membaca file aktivitas olahraga.',
      });
    } finally {
      e.target.value = '';
    }
  };

  const handleDecodeStravaPaste = (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const parsed = parseStravaTextData(stravaPasteText);
      setActivePoints(parsed.points);
      if (parsed.name) setActivityTitle(parsed.name);
      startOffsetProgressRef.current = 0;
      setProgress(0);
      setIsPlaying(true);
      setStatusBanner({
        kind: 'ok',
        msg: `Berhasil mengurai ${parsed.points.length} titik koordinat dari data Strava.`,
      });
    } catch (err) {
      setStatusBanner({
        kind: 'error',
        msg:
          err instanceof Error
            ? err.message
            : 'Gagal mengurai teks Polyline/JSON Strava.',
      });
    }
  };

  const startLiveGpsTracking = () => {
    if (!('geolocation' in navigator)) {
      setStatusBanner({
        kind: 'error',
        msg: 'Perangkat atau browser Anda tidak mendukung sensor GPS Geolocation.',
      });
      return;
    }
    setLiveGpsPoints([]);
    setLiveElapsedSec(0);
    setIsGpsRecording(true);
    setStatusBanner({
      kind: 'loading',
      msg: 'Mencari sinyal satelit GPS... Bergeraklah berlari, bersepeda, atau berkendara agar jejak terekam.',
    });

    const watchId = navigator.geolocation.watchPosition(
      (pos) => {
        const pt: GpxPoint = {
          lat: Number(pos.coords.latitude.toFixed(6)),
          lon: Number(pos.coords.longitude.toFixed(6)),
          ele: Math.round(pos.coords.altitude ?? 50),
          timeIso: new Date(pos.timestamp).toISOString(),
        };
        setLiveGpsPoints((prev) => {
          if (prev.length === 0) return [pt];
          const last = prev[prev.length - 1];
          const distM = haversineKm(last, pt) * 1000;
          if (distM < 3) return prev;
          return [...prev, pt];
        });
      },
      (err) => {
        setIsGpsRecording(false);
        setStatusBanner({
          kind: 'error',
          msg: `Perekaman Live GPS terhenti (${err.message}). Pastikan izin lokasi aktif.`,
        });
      },
      {
        enableHighAccuracy: true,
        maximumAge: 1500,
        timeout: 12000,
      }
    );
    gpsWatchIdRef.current = watchId;
  };

  const stopLiveGpsAndAnimate = () => {
    if (gpsWatchIdRef.current !== null && 'geolocation' in navigator) {
      navigator.geolocation.clearWatch(gpsWatchIdRef.current);
      gpsWatchIdRef.current = null;
    }
    setIsGpsRecording(false);

    if (liveGpsPoints.length < 2) {
      setStatusBanner({
        kind: 'error',
        msg: 'Rekaman GPS dihentikan, tetapi baru memiliki kurang dari 2 titik perpindahan (>3 meter). Bergeraklah beberapa puluh meter atau gunakan file Strava / Database GPX.',
      });
      return;
    }

    const recStats = computeTrackStats(liveGpsPoints);
    const titleStr = `Live GPS Activity (${recStats.distanceKm} km)`;
    setActivePoints(liveGpsPoints);
    setActivityTitle(titleStr);
    setLocationLabel('Rekaman GPS Langsung');
    startOffsetProgressRef.current = 0;
    setProgress(0);
    setIsPlaying(true);

    const savedObj: GpxRouteItem = {
      id: `live-gps-${Date.now()}`,
      title: titleStr,
      city: locationLabel || 'Indonesia',
      discipline,
      distanceKm: recStats.distanceKm,
      elevGainM: recStats.elevGainM,
      elevLossM: recStats.elevLossM,
      uploader: runnerName || 'Live GPS Yuklari',
      note: `Direkam langsung via sensor GPS (${liveGpsPoints.length} titik, durasi ${fmtClockDuration(liveElapsedSec)}).`,
      suggestedNames: [],
      createdAt: new Date().toISOString(),
      isSample: false,
      featured: true,
      points: liveGpsPoints,
    };
    onSaveRecordedRoute(savedObj);

    setStatusBanner({
      kind: 'ok',
      msg: `Rekaman Live GPS (${recStats.distanceKm} km, ${liveGpsPoints.length} titik) berhasil dimuat ke studio animasi dan disimpan ke Database GPX.`,
    });
  };

  const liveDistKm = useMemo(
    () => computeTrackStats(liveGpsPoints).distanceKm,
    [liveGpsPoints]
  );

  return (
    <section aria-labelledby="anim-heading">
      <div className="page-header">
        <div>
          <h1 id="anim-heading" className="page-title">
            Animasi Lari, Sepeda &amp; Kendaraan (MP4 / Strava / GPS)
          </h1>
          <p className="page-desc">
            Buat video animasi perjalanan berformat <strong className="mono">.MP4</strong>{' '}
            atau <strong className="mono">.WebM</strong> dari data Strava, jam
            GPS, maupun pelacak Live GPS dengan ikon bergerak (orang lari,
            pendaki trail, sepeda, motor, atau mobil) dalam pilihan resolusi{' '}
            <code className="mono">480p</code> hingga{' '}
            <code className="mono">1440p 2K</code>.
          </p>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px' }}>
          <button
            type="button"
            className="btn"
            onClick={handleExportPosterPng}
            disabled={smoothFrames.length < 2 || isExportingVideo}
          >
            Unduh Poster ({exportSpec.width}x{exportSpec.height} .PNG)
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={handleDownloadVideo}
            disabled={smoothFrames.length < 2 || isExportingVideo}
          >
            {isExportingVideo
              ? `Merender ${videoFormat.toUpperCase()} (${exportProgressPct}%)...`
              : `Unduh Video .${videoFormat.toUpperCase()} (${videoQuality})`}
          </button>
        </div>
      </div>

      {statusBanner.kind !== 'idle' && (
        <div
          className={`status-banner ${
            statusBanner.kind === 'error'
              ? 'error'
              : statusBanner.kind === 'ok'
              ? 'ok'
              : ''
          }`}
          role={statusBanner.kind === 'error' ? 'alert' : 'status'}
        >
          <span>{statusBanner.msg}</span>
          {!isExportingVideo && (
            <button
              type="button"
              className="btn btn-compact"
              onClick={() => setStatusBanner({ kind: 'idle', msg: '' })}
            >
              Tutup
            </button>
          )}
        </div>
      )}

      <div className="split-workbench">
        {/* LEFT CONTROLS: 1. DATA SOURCE, 2. ACTOR ICON & OVERLAY, 3. VIDEO FORMAT & RESOLUTION */}
        <div style={{ display: 'grid', gap: '16px' }}>
          {/* Panel 1: Sumber Data */}
          <div className="panel" style={{ display: 'grid', gap: '14px' }}>
            <h2 style={{ margin: 0, fontSize: '1.04rem' }}>
              1. Sumber Data GPS / Strava
            </h2>

            <div
              className="segmented-row"
              role="tablist"
              aria-label="Sumber data animasi"
            >
              {(
                [
                  { id: 'database', label: 'Database Yuklari' },
                  { id: 'strava-file', label: 'File Strava / Jam' },
                  { id: 'strava-paste', label: 'Polyline Strava' },
                  { id: 'live-gps', label: 'Live GPS' },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  role="tab"
                  className="seg-btn"
                  aria-selected={sourceTab === t.id}
                  onClick={() => setSourceTab(t.id)}
                >
                  {t.label}
                </button>
              ))}
            </div>

            {sourceTab === 'database' && (
              <div className="field-group">
                <label htmlFor="an-db-select" className="field-label">
                  Pilih Rute Tersimpan (Lampung, Jawa, Sumatera &amp; Nusantara)
                </label>
                {routes.length === 0 ? (
                  <div className="inset-box" style={{ fontSize: '0.86rem' }}>
                    Database GPX kosong. Unggah file Strava atau rekam via Live
                    GPS.
                  </div>
                ) : (
                  <select
                    id="an-db-select"
                    className="select-control"
                    value={selectedRouteId}
                    onChange={(e) => handleSelectDbRoute(e.target.value)}
                  >
                    {routes.map((r) => (
                      <option key={r.id} value={r.id}>
                        [{r.discipline}] {r.city}: {r.title} ({r.distanceKm} km)
                      </option>
                    ))}
                  </select>
                )}
              </div>
            )}

            {sourceTab === 'strava-file' && (
              <div style={{ display: 'grid', gap: '10px' }}>
                <div
                  className="inset-box"
                  style={{ fontSize: '0.83rem', color: 'var(--text-secondary)' }}
                >
                  Buka aktivitas lari/sepeda di Strava Web &gt; menu titik tiga{' '}
                  <code className="mono">(...)</code> &gt;{' '}
                  <strong>Export GPX</strong> atau <strong>Export Original</strong>,
                  lalu pilih filenya di bawah.
                </div>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".gpx,.tcx,.xml,.json,.geojson"
                  style={{ display: 'none' }}
                  onChange={handleUploadActivityFile}
                  aria-label="Unggah file GPX atau TCX dari Strava"
                />
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => fileInputRef.current?.click()}
                >
                  Unggah File (.GPX / .TCX / .GeoJSON)
                </button>
              </div>
            )}

            {sourceTab === 'strava-paste' && (
              <form
                onSubmit={handleDecodeStravaPaste}
                style={{ display: 'grid', gap: '10px' }}
              >
                <div className="field-group">
                  <label htmlFor="an-poly" className="field-label">
                    Tempel Strava Encoded Polyline / JSON
                  </label>
                  <textarea
                    id="an-poly"
                    className="textarea-control mono"
                    placeholder='Tempel string summary_polyline Strava atau JSON {"map":{"summary_polyline":"..."}}'
                    value={stravaPasteText}
                    onChange={(e) => setStravaPasteText(e.target.value)}
                  />
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                  <button type="submit" className="btn btn-primary btn-compact">
                    Muat Data Strava
                  </button>
                  <button
                    type="button"
                    className="btn btn-compact"
                    onClick={() => setStravaPasteText(SAMPLE_STRAVA_POLYLINE)}
                  >
                    Contoh Polyline PKOR Lampung
                  </button>
                </div>
              </form>
            )}

            {sourceTab === 'live-gps' && (
              <div style={{ display: 'grid', gap: '12px' }}>
                <div className="gpx-stats-trio">
                  <div className="gpx-stat-cell">
                    <span className="gpx-stat-label">Durasi</span>
                    <span className="gpx-stat-val mono">
                      {fmtClockDuration(liveElapsedSec)}
                    </span>
                  </div>
                  <div className="gpx-stat-cell">
                    <span className="gpx-stat-label">Jarak GPS</span>
                    <span className="gpx-stat-val mono">
                      {liveDistKm.toFixed(2)} km
                    </span>
                  </div>
                  <div className="gpx-stat-cell">
                    <span className="gpx-stat-label">Titik</span>
                    <span className="gpx-stat-val mono">
                      {liveGpsPoints.length}
                    </span>
                  </div>
                </div>

                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                  {!isGpsRecording ? (
                    <button
                      type="button"
                      className="btn btn-primary"
                      style={{ flex: 1 }}
                      onClick={startLiveGpsTracking}
                    >
                      Mulai Rekam GPS Live
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="btn btn-primary"
                      style={{ flex: 1 }}
                      onClick={stopLiveGpsAndAnimate}
                    >
                      Hentikan &amp; Buat Animasi
                    </button>
                  )}

                  {liveGpsPoints.length >= 2 && !isGpsRecording && (
                    <button
                      type="button"
                      className="btn"
                      onClick={() =>
                        triggerGpxDownload({
                          id: 'live-export',
                          title: activityTitle || 'Live GPS Yuklari',
                          city: locationLabel || 'Indonesia',
                          discipline,
                          distanceKm: liveDistKm,
                          elevGainM: computeTrackStats(liveGpsPoints).elevGainM,
                          elevLossM: computeTrackStats(liveGpsPoints).elevLossM,
                          uploader: runnerName,
                          suggestedNames: [],
                          createdAt: new Date().toISOString(),
                          isSample: false,
                          points: liveGpsPoints,
                        })
                      }
                    >
                      Unduh .GPX
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Panel 2: Ikon Pergerakan (Orang Lari / Sepeda / Kendaraan) & Overlay */}
          <div className="panel" style={{ display: 'grid', gap: '12px' }}>
            <h2 style={{ margin: 0, fontSize: '1.04rem' }}>
              2. Ikon Pergerakan &amp; Teks Aktivitas
            </h2>

            <div className="two-col-grid">
              <div className="field-group">
                <label htmlFor="an-actor" className="field-label">
                  Ikon Animasi Bergerak
                </label>
                <select
                  id="an-actor"
                  className="select-control"
                  value={actorKind}
                  onChange={(e) => {
                    setActorKind(e.target.value as ActorKind);
                    if (!isPlaying && !isExportingVideo) {
                      const startFrom = progress >= 0.98 ? 0 : progress;
                      startOffsetProgressRef.current = startFrom;
                      setProgress(startFrom);
                      animStartRef.current = null;
                      setIsPlaying(true);
                    }
                  }}
                >
                  {ACTOR_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="field-group">
                <label htmlFor="an-actor-size" className="field-label">
                  Ukuran Ikon di Peta
                </label>
                <select
                  id="an-actor-size"
                  className="select-control"
                  value={actorSizeScale}
                  onChange={(e) => setActorSizeScale(Number(e.target.value))}
                >
                  <option value={1.0}>Sedang (1.0x)</option>
                  <option value={1.35}>Agak Besar - Default (1.35x)</option>
                  <option value={1.65}>Besar (1.65x)</option>
                  <option value={2.0}>Ekstra Besar (2.0x)</option>
                </select>
              </div>
            </div>

            <div className="field-group">
              <label htmlFor="an-title" className="field-label">
                Judul Aktivitas di Video
              </label>
              <input
                id="an-title"
                className="input-control"
                value={activityTitle}
                onChange={(e) => setActivityTitle(e.target.value)}
              />
            </div>

            <div className="two-col-grid">
              <div className="field-group">
                <label htmlFor="an-runner" className="field-label">
                  Nama Atlet / Komunitas
                </label>
                <input
                  id="an-runner"
                  className="input-control"
                  value={runnerName}
                  onChange={(e) => setRunnerName(e.target.value)}
                />
              </div>

              <div className="field-group">
                <label htmlFor="an-city" className="field-label">
                  Lokasi / Kota
                </label>
                <input
                  id="an-city"
                  className="input-control"
                  value={locationLabel}
                  onChange={(e) => setLocationLabel(e.target.value)}
                />
              </div>
            </div>

            <div className="two-col-grid">
              <div className="field-group">
                <label htmlFor="an-cam" className="field-label">
                  Gaya Kamera Peta
                </label>
                <select
                  id="an-cam"
                  className="select-control"
                  value={cameraMode}
                  onChange={(e) => setCameraMode(e.target.value as CameraMode)}
                >
                  <option value="overview">Peta Utuh + Pin Kilometer</option>
                  <option value="follow">Kamera Mengikuti Ikon (Zoom)</option>
                </select>
              </div>

              <div className="field-group">
                <label htmlFor="an-pace" className="field-label">
                  {stats.durationSec
                    ? 'Pace Asli File (detik/km)'
                    : 'Simulasi Pace (detik/km)'}
                </label>
                <input
                  id="an-pace"
                  type="number"
                  min={40}
                  max={1500}
                  step={5}
                  disabled={Boolean(stats.durationSec)}
                  className="input-control mono"
                  value={
                    stats.durationSec
                      ? Math.round(effectivePaceSec)
                      : manualPaceSec
                  }
                  onChange={(e) =>
                    setManualPaceSec(Math.max(40, Number(e.target.value)))
                  }
                />
              </div>
            </div>
          </div>

          {/* Panel 3: Format File (MP4 / WebM) & Ukuran Video Unduhan */}
          <div className="panel" style={{ display: 'grid', gap: '12px' }}>
            <h2 style={{ margin: 0, fontSize: '1.04rem' }}>
              3. Format &amp; Ukuran Video untuk Unduhan
            </h2>

            <div className="two-col-grid">
              <div className="field-group">
                <label htmlFor="an-fmt" className="field-label">
                  Format File Video
                </label>
                <select
                  id="an-fmt"
                  className="select-control"
                  value={videoFormat}
                  onChange={(e) =>
                    setVideoFormat(e.target.value as VideoFormatId)
                  }
                >
                  <option value="mp4">
                    MP4 (H.264 - WA, IG Reels, TikTok, iOS/Android)
                  </option>
                  <option value="webm">WebM (VP9 - Browser &amp; Web)</option>
                </select>
              </div>

              <div className="field-group">
                <label htmlFor="an-dur" className="field-label">
                  Durasi Video
                </label>
                <select
                  id="an-dur"
                  className="select-control"
                  value={durationVideoSec}
                  onChange={(e) => setDurationVideoSec(Number(e.target.value))}
                >
                  <option value={6}>6 Detik (+1d Outro)</option>
                  <option value={10}>10 Detik (+1d Outro)</option>
                  <option value={15}>15 Detik (+1d Outro)</option>
                  <option value={22}>22 Detik (+1d Outro)</option>
                </select>
              </div>
            </div>

            <div className="two-col-grid">
              <div className="field-group">
                <label htmlFor="an-aspect" className="field-label">
                  Rasio Dimensi Video
                </label>
                <select
                  id="an-aspect"
                  className="select-control"
                  value={aspect}
                  onChange={(e) => setAspect(e.target.value as VideoAspect)}
                >
                  <option value="9:16">9:16 Vertikal (Reels / TikTok / Story)</option>
                  <option value="4:5">4:5 Portrait (Feed Instagram)</option>
                  <option value="1:1">1:1 Persegi (Postingan Kotak)</option>
                  <option value="16:9">16:9 Lanskap (YouTube / Layar Lebar)</option>
                </select>
              </div>

              <div className="field-group">
                <label htmlFor="an-qual" className="field-label">
                  Ukuran Resolusi Unduhan
                </label>
                <select
                  id="an-qual"
                  className="select-control"
                  value={videoQuality}
                  onChange={(e) =>
                    setVideoQuality(e.target.value as VideoQualityId)
                  }
                >
                  <option value="480p">480p SD (Hemat Kuota / Grup WA)</option>
                  <option value="720p">720p HD (Standar Jernih)</option>
                  <option value="1080p">1080p Full HD (Rekomendasi Utama)</option>
                  <option value="1440p">1440p 2K QHD (Ultra Tajam)</option>
                </select>
              </div>
            </div>

            <div className="inset-box mono" style={{ fontSize: '0.81rem' }}>
              <div>
                <strong>Spesifikasi Unduhan:</strong> .{videoFormat.toUpperCase()}{' '}
                | {exportSpec.width} x {exportSpec.height} px | {exportSpec.fps}{' '}
                FPS
              </div>
              <div style={{ color: 'var(--text-secondary)', marginTop: '3px' }}>
                Perkiraan ukuran file maks: ~{exportSpec.estimatedMbFor10s} MB
                (kompresi adaptif H.264/VP9 biasanya lebih ringan 40-60%)
              </div>
            </div>

            <button
              type="button"
              className="btn btn-primary"
              onClick={handleDownloadVideo}
              disabled={smoothFrames.length < 2 || isExportingVideo}
            >
              {isExportingVideo
                ? `Merender Video .${videoFormat.toUpperCase()} (${exportProgressPct}%)...`
                : `Buat & Unduh Video .${videoFormat.toUpperCase()} (${exportSpec.width}x${exportSpec.height})`}
            </button>
          </div>
        </div>

        {/* RIGHT STAGE: INTERACTIVE PREVIEW CANVAS */}
        <div className="panel" style={{ display: 'grid', gap: '14px' }}>
          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: '10px',
            }}
          >
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
              <button
                type="button"
                className="btn btn-primary"
                onClick={handleTogglePlay}
                disabled={smoothFrames.length < 2 || isExportingVideo}
              >
                {isPlaying
                  ? 'Jeda Pratinjau'
                  : progress >= 0.99
                  ? 'Putar Ulang dari Awal'
                  : 'Putar Pratinjau'}
              </button>
              <button
                type="button"
                className="btn"
                disabled={smoothFrames.length < 2 || isExportingVideo}
                onClick={() => {
                  setIsPlaying(false);
                  startOffsetProgressRef.current = 0;
                  setProgress(0);
                }}
              >
                Reset 0%
              </button>
            </div>

            <div
              className="mono"
              style={{ fontSize: '0.84rem', color: 'var(--text-secondary)' }}
            >
              Progres: {Math.round(progress * 100)}% | Target Output:{' '}
              {exportSpec.width}x{exportSpec.height}
            </div>
          </div>

          <div className="field-group">
            <label htmlFor="an-scrub" className="field-label">
              Geser Garis Waktu untuk Cek Posisi Ikon (0% - 100%)
            </label>
            <input
              id="an-scrub"
              type="range"
              min={0}
              max={1000}
              value={Math.round(progress * 1000)}
              disabled={isExportingVideo}
              onChange={(e) => {
                setIsPlaying(false);
                const next = Number(e.target.value) / 1000;
                startOffsetProgressRef.current = next;
                setProgress(next);
              }}
              style={{ width: '100%', minHeight: '44px' }}
            />
          </div>

          <div
            style={{
              background: 'var(--bg-inset)',
              border: '1px solid var(--border-subtle)',
              borderRadius: '12px',
              padding: '14px',
              display: 'flex',
              justifyContent: 'center',
              alignItems: 'center',
            }}
          >
            <canvas
              ref={canvasRef}
              width={previewSpec.width}
              height={previewSpec.height}
              aria-label={`Pratinjau animasi ${activityTitle} dengan ikon ${actorKind}`}
              style={{
                width: '100%',
                maxWidth:
                  aspect === '9:16'
                    ? '355px'
                    : aspect === '4:5'
                    ? '415px'
                    : aspect === '1:1'
                    ? '460px'
                    : '680px',
                height: 'auto',
                borderRadius: '10px',
                border: '1px solid #1E273B',
                display: 'block',
              }}
            />
          </div>
        </div>
      </div>
    </section>
  );
};
