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
  computeOverviewZoom,
  computeZoomForMetersSpan,
  drawGroundMapTiles,
  getMapStyleSpec,
  latLonToWorldPx,
  MAP_STYLE_OPTIONS,
  MapStyleId,
  prefetchTilesForVideoExport,
  subscribeTileLoads,
} from '../utils/mapTiles';
import {
  AUDIO_TRACK_OPTIONS,
  AudioTrackId,
  buildSoundtrackAudioBuffer,
  decodeUserAudioFile,
  PreviewSoundController,
} from '../utils/audioTracks';
import {
  exportRouteAnimationVideo,
  getVideoResolutionSpec,
  VideoAspect,
  VideoFormatId,
  VideoQualityId,
} from '../utils/videoExporter';

type CameraMode = 'chase-iso' | 'chase-up' | 'follow-north' | 'overview';
type RouteColorId = 'navy-classic' | 'sky-gps' | 'lime-yuklari' | 'orange-strava';
type HudModeId = 'compact' | 'clean-map' | 'full-telemetry';

const ROUTE_COLOR_THEMES: Record<
  RouteColorId,
  { label: string; core: string; casing: string; ahead: string }
> = {
  'navy-classic': {
    label: 'Biru Tua Klasik (Seperti Gambar)',
    core: '#17567E',
    casing: '#09273C',
    ahead: 'rgba(71, 85, 105, 0.45)',
  },
  'sky-gps': {
    label: 'Biru Cerah Navigasi GPS',
    core: '#0284C7',
    casing: '#082F49',
    ahead: 'rgba(51, 65, 85, 0.45)',
  },
  'lime-yuklari': {
    label: 'Hijau Elektrik Yuklari',
    core: '#B8FF00',
    casing: '#0F172A',
    ahead: 'rgba(71, 85, 105, 0.48)',
  },
  'orange-strava': {
    label: 'Oranye Sport Klasik',
    core: '#FC4C02',
    casing: '#431407',
    ahead: 'rgba(71, 85, 105, 0.45)',
  },
};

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

  // Map Style, Camera 2.5D Follow, Route Color & HUD Mode
  const [mapStyle, setMapStyle] = useState<MapStyleId>(() =>
    defaultRoute?.discipline === 'TREK' || defaultRoute?.discipline === 'TRAIL'
      ? 'esri-topo'
      : 'osm-standard'
  );
  const [cameraMode, setCameraMode] = useState<CameraMode>('chase-iso');
  const [followZoomMeters, setFollowZoomMeters] = useState<number>(() =>
    defaultRoute?.discipline === 'TREK'
      ? 950
      : defaultRoute?.discipline === 'TRAIL'
      ? 680
      : 340
  );
  const [routeColor, setRouteColor] = useState<RouteColorId>('navy-classic');
  const [hudMode, setHudMode] = useState<HudModeId>('compact');

  // Moving 3D Chibi Actor Controls
  const [actorKind, setActorKind] = useState<ActorKind>(() =>
    defaultActorForDiscipline(defaultRoute?.discipline ?? 'ROAD')
  );
  const [actorSizeScale, setActorSizeScale] = useState<number>(1.35);

  // Soundtrack & Selectable Audio Controls
  const [audioTrackId, setAudioTrackId] = useState<AudioTrackId>('upbeat-run');
  const [audioVolumePct, setAudioVolumePct] = useState<number>(80);
  const [isPreviewMuted, setIsPreviewMuted] = useState<boolean>(false);
  const [customAudioBuffer, setCustomAudioBuffer] =
    useState<AudioBuffer | null>(null);
  const [customAudioName, setCustomAudioName] = useState<string>('');
  const [customAudioStartSec, setCustomAudioStartSec] = useState<number>(0);
  const [isTestingAudio, setIsTestingAudio] = useState<boolean>(false);

  // Video Format, Aspect Ratio & Download Resolution Controls
  const [videoFormat, setVideoFormat] = useState<VideoFormatId>('mp4');
  const [aspect, setAspect] = useState<VideoAspect>('9:16');
  const [videoQuality, setVideoQuality] = useState<VideoQualityId>('1080p');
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

  // Playback, Tile refresh & Export progress
  const [progress, setProgress] = useState<number>(0);
  const [isPlaying, setIsPlaying] = useState<boolean>(true);
  const [tileRenderTick, setTileRenderTick] = useState<number>(0);
  const [isExportingVideo, setIsExportingVideo] = useState<boolean>(false);
  const [exportProgressPct, setExportProgressPct] = useState<number>(0);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const logoImgRef = useRef<HTMLImageElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const audioFileInputRef = useRef<HTMLInputElement>(null);
  const animStartRef = useRef<number | null>(null);
  const startOffsetProgressRef = useRef<number>(0);
  const soundCtrlRef = useRef<PreviewSoundController | null>(null);
  const preparedAudioRef = useRef<AudioBuffer | null>(null);
  const userHasInteractedRef = useRef<boolean>(false);

  // Subscribe to async map tile completions so canvas repaints seamlessly when paused or scrubbing
  useEffect(() => {
    return subscribeTileLoads(() => {
      setTileRenderTick((t) => (t + 1) % 100000);
    });
  }, []);

  useEffect(() => {
    soundCtrlRef.current = new PreviewSoundController();
    return () => {
      soundCtrlRef.current?.dispose();
      soundCtrlRef.current = null;
    };
  }, []);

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
    if (initialRoute.discipline === 'TREK') {
      setMapStyle('esri-topo');
      setFollowZoomMeters(950);
    } else if (initialRoute.discipline === 'TRAIL') {
      setMapStyle('esri-topo');
      setFollowZoomMeters(680);
    } else {
      setMapStyle('osm-standard');
      setFollowZoomMeters(340);
    }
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

  // Synthesize or adapt the active soundtrack to match exact video duration (+1s outro climax)
  useEffect(() => {
    let cancelled = false;
    const prepare = async () => {
      try {
        const buf = await buildSoundtrackAudioBuffer({
          trackId: audioTrackId,
          totalDurationSec: durationVideoSec + 1,
          activeDurationSec: durationVideoSec,
          volume: audioVolumePct / 100,
          customSourceBuffer: customAudioBuffer,
          customStartOffsetSec: customAudioStartSec,
        });
        if (!cancelled) {
          preparedAudioRef.current = buf;
          if (
            userHasInteractedRef.current &&
            isPlaying &&
            !isPreviewMuted &&
            !isExportingVideo &&
            buf
          ) {
            soundCtrlRef.current?.playFromOffset(
              buf,
              startOffsetProgressRef.current * durationVideoSec,
              1
            );
          }
        }
      } catch {
        if (!cancelled) {
          preparedAudioRef.current = null;
        }
      }
    };
    prepare();
    return () => {
      cancelled = true;
    };
  }, [
    audioTrackId,
    durationVideoSec,
    audioVolumePct,
    customAudioBuffer,
    customAudioStartSec,
    isPlaying,
    isPreviewMuted,
    isExportingVideo,
  ]);

  useEffect(() => {
    soundCtrlRef.current?.setVolume(isPreviewMuted ? 0 : 1);
  }, [isPreviewMuted]);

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
    () => buildSmoothAnimationFrames(activePoints, 640),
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

  const previewSpec = useMemo(
    () => getVideoResolutionSpec(aspect, '720p', durationVideoSec),
    [aspect, durationVideoSec]
  );

  const exportSpec = useMemo(
    () => getVideoResolutionSpec(aspect, videoQuality, durationVideoSec),
    [aspect, videoQuality, durationVideoSec]
  );

  // Reference camera zoom (computed relative to 540px reference short-edge so 480p/720p/1080p/1440p share identical tileZoom!)
  const mapCameraPlan = useMemo(() => {
    const styleSpec = getMapStyleSpec(mapStyle);
    if (smoothFrames.length < 2) {
      return {
        tileZoom: 16,
        baseZoomScale: 1,
        overviewCenterLat: -5.3802,
        overviewCenterLon: 105.2768,
      };
    }

    const refW = aspect === '16:9' ? 960 : 540;
    const refH =
      aspect === '9:16'
        ? 960
        : aspect === '4:5'
        ? 675
        : aspect === '1:1'
        ? 540
        : 540;

    if (cameraMode === 'overview') {
      const ov = computeOverviewZoom(
        smoothFrames,
        refW * 0.84,
        refH * 0.68,
        styleSpec.maxZoom
      );
      return {
        tileZoom: ov.tileZoom,
        baseZoomScale: ov.zoomScale,
        overviewCenterLat: ov.centerLat,
        overviewCenterLon: ov.centerLon,
      };
    }

    const midFrame = smoothFrames[Math.floor(smoothFrames.length / 2)];
    const follow = computeZoomForMetersSpan(
      midFrame.lat,
      followZoomMeters,
      540,
      styleSpec.maxZoom
    );
    return {
      tileZoom: follow.tileZoom,
      baseZoomScale: follow.zoomScale,
      overviewCenterLat: midFrame.lat,
      overviewCenterLon: midFrame.lon,
    };
  }, [mapStyle, smoothFrames, aspect, cameraMode, followZoomMeters]);

  const worldFrames = useMemo(() => {
    const z = mapCameraPlan.tileZoom;
    return smoothFrames.map((f) => ({
      ...f,
      ...latLonToWorldPx(f.lat, f.lon, z),
    }));
  }, [smoothFrames, mapCameraPlan.tileZoom]);

  const worldKmMarkers = useMemo(() => {
    const z = mapCameraPlan.tileZoom;
    return kmMarkers.map((k) => ({
      ...k,
      ...latLonToWorldPx(k.lat, k.lon, z),
    }));
  }, [kmMarkers, mapCameraPlan.tileZoom]);

  // Resolution-independent 2.5D Map + 3D Chibi Avatar Scene Renderer
  const renderScene = useCallback(
    (
      ctx: CanvasRenderingContext2D,
      w: number,
      h: number,
      p: number
    ) => {
      const u = Math.min(w, h) / 540;
      const isLandscape = w > h;
      const styleSpec = getMapStyleSpec(mapStyle);
      const routePalette = ROUTE_COLOR_THEMES[routeColor];
      const isDarkBase =
        mapStyle === 'osm-night' ||
        mapStyle === 'radar-dark' ||
        mapStyle === 'esri-satellite';
      const isMountainMap =
        mapStyle === 'opentopomap' ||
        mapStyle === 'esri-topo' ||
        mapStyle === 'esri-satellite';

      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = styleSpec.bgFallback;
      ctx.fillRect(0, 0, w, h);

      if (worldFrames.length < 2) {
        ctx.fillStyle = isDarkBase ? '#A8B5CF' : '#334155';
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
      const maxFrameIdx = worldFrames.length - 1;
      const exactIdx = clampedP * maxFrameIdx;
      const idx0 = Math.min(maxFrameIdx, Math.max(0, Math.floor(exactIdx)));
      const idx1 = Math.min(maxFrameIdx, idx0 + 1);
      const frac = exactIdx - idx0;
      const f0 = worldFrames[idx0];
      const f1 = worldFrames[idx1];

      const currentPt = {
        lat: f0.lat + (f1.lat - f0.lat) * frac,
        lon: f0.lon + (f1.lon - f0.lon) * frac,
        wx: f0.wx + (f1.wx - f0.wx) * frac,
        wy: f0.wy + (f1.wy - f0.wy) * frac,
        ele: f0.ele + (f1.ele - f0.ele) * frac,
        cumKm: f0.cumKm + (f1.cumKm - f0.cumKm) * frac,
        cumGainM: f0.cumGainM + (f1.cumGainM - f0.cumGainM) * frac,
        hr: f0.hr ?? f1.hr,
      };
      const activeIdx = idx0;

      // Compute smoothed camera bearing (wide vector window for silky cinematic turns)
      let camSumDx = 0;
      let camSumDy = 0;
      const winStart = Math.max(0, activeIdx - 26);
      const winEnd = Math.min(maxFrameIdx - 1, activeIdx + 34);
      for (let k = winStart; k <= winEnd; k++) {
        const weight = 1 - Math.abs(k - activeIdx) / 42;
        const wFactor = Math.max(0.15, weight);
        camSumDx += (worldFrames[k + 1].wx - worldFrames[k].wx) * wFactor;
        camSumDy += (worldFrames[k + 1].wy - worldFrames[k].wy) * wFactor;
      }
      const smoothCameraWorldBearing =
        Math.hypot(camSumDx, camSumDy) > 1e-5
          ? Math.atan2(camSumDy, camSumDx)
          : 0;

      // Compute responsive local character heading & upcoming corner turn rate
      const backIdx = Math.max(0, activeIdx - 5);
      const fwdIdx = Math.min(maxFrameIdx, activeIdx + 6);
      const farFwdIdx = Math.min(maxFrameIdx, activeIdx + 16);

      const localWorldHeading = Math.atan2(
        worldFrames[fwdIdx].wy - worldFrames[backIdx].wy,
        worldFrames[fwdIdx].wx - worldFrames[backIdx].wx
      );
      const aheadWorldHeading = Math.atan2(
        worldFrames[farFwdIdx].wy - worldFrames[activeIdx].wy,
        worldFrames[farFwdIdx].wx - worldFrames[activeIdx].wx
      );
      let turnRateRad = aheadWorldHeading - localWorldHeading;
      while (turnRateRad > Math.PI) turnRateRad -= Math.PI * 2;
      while (turnRateRad < -Math.PI) turnRateRad += Math.PI * 2;

      const segDistM =
        Math.max(
          0.005,
          worldFrames[fwdIdx].cumKm - worldFrames[backIdx].cumKm
        ) * 1000;
      const slopeGradePct =
        ((worldFrames[fwdIdx].ele - worldFrames[backIdx].ele) / segDistM) * 100;

      // Camera parameters per mode
      const zoomScale = mapCameraPlan.baseZoomScale * u;
      let pitchSquash = 0.78;
      let mapRotRad = 0;
      let camWx = currentPt.wx;
      let camWy = currentPt.wy;
      let camScreenX = w * 0.5;
      let camScreenY = h * 0.55;

      if (cameraMode === 'chase-iso') {
        // Isometric 3/4 diagonal chase angle matching Image 2 (cyclist riding diagonally up-right across street map)
        pitchSquash = 0.78;
        const targetScreenTravel = -Math.PI * 0.34;
        mapRotRad = targetScreenTravel - smoothCameraWorldBearing;
        camScreenX = w * 0.46;
        camScreenY = h * (hudMode === 'full-telemetry' ? 0.5 : 0.56);
      } else if (cameraMode === 'chase-up') {
        // Heading-up chase camera matching Image 1 (road extends straight upward ahead of runner/scooter)
        pitchSquash = 0.78;
        const targetScreenTravel = -Math.PI * 0.5;
        mapRotRad = targetScreenTravel - smoothCameraWorldBearing;
        camScreenX = w * 0.5;
        camScreenY = h * (hudMode === 'full-telemetry' ? 0.52 : 0.58);
      } else if (cameraMode === 'follow-north') {
        pitchSquash = 0.82;
        mapRotRad = 0;
        camScreenX = w * 0.5;
        camScreenY = h * (hudMode === 'full-telemetry' ? 0.48 : 0.52);
      } else {
        pitchSquash = 1.0;
        mapRotRad = 0;
        const ovCenter = latLonToWorldPx(
          mapCameraPlan.overviewCenterLat,
          mapCameraPlan.overviewCenterLon,
          mapCameraPlan.tileZoom
        );
        camWx = ovCenter.wx;
        camWy = ovCenter.wy;
        camScreenX = w * 0.5;
        camScreenY = h * (hudMode === 'full-telemetry' ? 0.44 : 0.5);
      }

      const cosR = Math.cos(mapRotRad);
      const sinR = Math.sin(mapRotRad);
      const worldToScreen = (wx: number, wy: number) => {
        const dx = wx - camWx;
        const dy = wy - camWy;
        const rx = dx * cosR - dy * sinR;
        const ry = dx * sinR + dy * cosR;
        return {
          x: camScreenX + rx * zoomScale,
          y: camScreenY + ry * zoomScale * pitchSquash,
        };
      };

      // ==================== 1. GROUND PLANE: STREET MAP TILES & ROUTE CORRIDOR ====================
      ctx.save();
      ctx.translate(camScreenX, camScreenY);
      ctx.scale(zoomScale, zoomScale * pitchSquash);
      ctx.rotate(mapRotRad);

      drawGroundMapTiles(
        ctx,
        mapStyle,
        mapCameraPlan.tileZoom,
        camWx,
        camWy,
        w,
        h,
        zoomScale,
        pitchSquash
      );

      const invZ = 1 / Math.max(0.25, zoomScale);

      // A) Wide soft route corridor highlight along the street (matching soft corridor in Image 1!)
      ctx.beginPath();
      worldFrames.forEach((f, idx) => {
        const gx = f.wx - camWx;
        const gy = f.wy - camWy;
        if (idx === 0) ctx.moveTo(gx, gy);
        else ctx.lineTo(gx, gy);
      });
      ctx.strokeStyle = isDarkBase
        ? 'rgba(184, 255, 0, 0.09)'
        : 'rgba(15, 23, 42, 0.08)';
      ctx.lineWidth = 26 * u * invZ;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.stroke();

      // B) Subtle upcoming guide path ahead of character
      ctx.beginPath();
      ctx.moveTo(currentPt.wx - camWx, currentPt.wy - camWy);
      for (let i = activeIdx + 1; i <= maxFrameIdx; i++) {
        ctx.lineTo(worldFrames[i].wx - camWx, worldFrames[i].wy - camWy);
      }
      ctx.strokeStyle = isDarkBase
        ? 'rgba(203, 213, 225, 0.34)'
        : routePalette.ahead;
      ctx.lineWidth = 3.2 * u * invZ;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.stroke();

      // C) Bold dual-cased active route trail behind character (matching deep navy/blue route line in Image 2!)
      if (exactIdx > 0.005) {
        ctx.beginPath();
        for (let i = 0; i <= activeIdx; i++) {
          const gx = worldFrames[i].wx - camWx;
          const gy = worldFrames[i].wy - camWy;
          if (i === 0) ctx.moveTo(gx, gy);
          else ctx.lineTo(gx, gy);
        }
        ctx.lineTo(currentPt.wx - camWx, currentPt.wy - camWy);
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';

        // Bright contrast rim on contour/forest mountain maps so the route never blends into contour lines or trees
        if (isMountainMap) {
          ctx.strokeStyle = 'rgba(255, 255, 255, 0.84)';
          ctx.lineWidth = 12.2 * u * invZ;
          ctx.stroke();
        }

        // Outer border casing
        ctx.strokeStyle = routePalette.casing;
        ctx.lineWidth = 9.2 * u * invZ;
        ctx.stroke();

        // Rich main trail core
        ctx.strokeStyle = routePalette.core;
        ctx.lineWidth = 5.8 * u * invZ;
        ctx.stroke();

        // Subtle glossy center highlight
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.38)';
        ctx.lineWidth = 1.5 * u * invZ;
        ctx.stroke();
      }

      // Start & Finish ground rings
      const startGx = worldFrames[0].wx - camWx;
      const startGy = worldFrames[0].wy - camWy;
      ctx.fillStyle = '#10B981';
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 2.4 * u * invZ;
      ctx.beginPath();
      ctx.arc(startGx, startGy, 6.8 * u * invZ, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      if (activeIdx >= maxFrameIdx - 1) {
        const endGx = worldFrames[maxFrameIdx].wx - camWx;
        const endGy = worldFrames[maxFrameIdx].wy - camWy;
        ctx.fillStyle = '#F43F5E';
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 2.4 * u * invZ;
        ctx.beginPath();
        ctx.arc(endGx, endGy, 7.2 * u * invZ, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }

      ctx.restore();

      // ==================== 2. UPRIGHT KM SPLIT PINS & 3D CHIBI CHARACTER ====================
      ctx.font = `700 ${Math.round(11 * u)}px "IBM Plex Mono", monospace`;
      for (const kmPin of worldKmMarkers) {
        if (kmPin.frameIdx <= activeIdx) {
          const pos = worldToScreen(kmPin.wx, kmPin.wy);
          if (pos.x >= -40 && pos.x <= w + 40 && pos.y >= -40 && pos.y <= h + 40) {
            ctx.fillStyle = 'rgba(13, 17, 29, 0.92)';
            ctx.strokeStyle = '#FFFFFF';
            ctx.lineWidth = 1.5 * u;
            ctx.beginPath();
            ctx.roundRect(
              pos.x + 8 * u,
              pos.y - 22 * u,
              36 * u,
              19 * u,
              5 * u
            );
            ctx.fill();
            ctx.stroke();

            ctx.fillStyle = '#B8FF00';
            ctx.textAlign = 'center';
            ctx.fillText(`${kmPin.km}K`, pos.x + 26 * u, pos.y - 8.5 * u);
          }
        }
      }

      const actorScreenPos = worldToScreen(currentPt.wx, currentPt.wy);
      const actorGroundHeadingRad = localWorldHeading + mapRotRad;
      const phaseRad = clampedP * durationVideoSec * 2.7 * Math.PI * 2;

      drawMovingActor(
        ctx,
        actorScreenPos.x,
        actorScreenPos.y,
        actorGroundHeadingRad,
        phaseRad,
        actorKind,
        u * actorSizeScale,
        {
          turnRateRad,
          slopeGradePct,
          pitchSquash,
        }
      );

      // ==================== 3. STORY SAFE-ZONE OFFSETS & ATTRIBUTION PILL ====================
      const isVerticalStory = h / w >= 1.55; // 9:16 Story / Reels / WA Status
      const isPortraitFeed = !isVerticalStory && h > w; // 4:5 Portrait
      const topSafeY = isVerticalStory
        ? 106 * u
        : isPortraitFeed
        ? 40 * u
        : 22 * u;
      const bottomSafeMargin = isVerticalStory ? 72 * u : 16 * u;

      const botH =
        hudMode === 'full-telemetry'
          ? (isLandscape ? 142 : 204) * u
          : (isLandscape ? 58 : 68) * u;
      const hudY = h - botH - bottomSafeMargin;

      ctx.font = `500 ${Math.round(9.5 * u)}px "Plus Jakarta Sans", sans-serif`;
      const attrText = styleSpec.attribution;
      const attrW = ctx.measureText(attrText).width + 14 * u;
      const attrY =
        hudMode === 'clean-map'
          ? h - (isVerticalStory ? 68 : 24) * u
          : hudY - 22 * u;

      ctx.fillStyle = 'rgba(13, 17, 29, 0.72)';
      ctx.beginPath();
      ctx.roundRect(w - attrW - 16 * u, attrY, attrW, 17 * u, 5 * u);
      ctx.fill();
      ctx.fillStyle = '#CBD5E1';
      ctx.textAlign = 'right';
      ctx.fillText(attrText, w - 23 * u, attrY + 12 * u);

      if (hudMode === 'clean-map') {
        return;
      }

      // ==================== 4. FLOATING TRANSLUCENT TOP & BOTTOM HUD (STORY SAFE) ====================
      const liveElapsed = Math.round(clampedP * effectiveDurationSec);
      const isVehicleOrBike =
        actorKind === 'bicycle' ||
        actorKind === 'scooter' ||
        actorKind === 'motorcycle' ||
        actorKind === 'car';

      // Top Floating Pill Card positioned safely below IG Story / WA Status / TikTok header bars
      const topCardX = 16 * u;
      const topCardY = topSafeY;
      const topCardW = w - 32 * u;
      const topCardH = 70 * u;

      ctx.fillStyle = 'rgba(11, 15, 25, 0.86)';
      ctx.strokeStyle = 'rgba(148, 163, 196, 0.3)';
      ctx.lineWidth = 1.2 * u;
      ctx.beginPath();
      ctx.roundRect(topCardX, topCardY, topCardW, topCardH, 14 * u);
      ctx.fill();
      ctx.stroke();

      if (logoImgRef.current) {
        const logoH = 18 * u;
        const logoW =
          (logoImgRef.current.width / logoImgRef.current.height) * logoH;
        ctx.drawImage(
          logoImgRef.current,
          topCardX + 16 * u,
          topCardY + 11 * u,
          logoW,
          logoH
        );
      } else {
        ctx.fillStyle = '#B8FF00';
        ctx.font = `700 ${Math.round(14 * u)}px "Plus Jakarta Sans", sans-serif`;
        ctx.textAlign = 'left';
        ctx.fillText('YUKLARI', topCardX + 16 * u, topCardY + 25 * u);
      }

      const modeBadgeText =
        actorKind === 'bicycle'
          ? 'CYCLING'
          : actorKind === 'scooter'
          ? 'SCOOTER'
          : actorKind === 'motorcycle'
          ? 'TOURING'
          : actorKind === 'car'
          ? 'DRIVE'
          : discipline;

      ctx.fillStyle = 'rgba(184, 255, 0, 0.14)';
      ctx.strokeStyle = '#B8FF00';
      ctx.lineWidth = 1 * u;
      ctx.beginPath();
      ctx.roundRect(w - 104 * u, topCardY + 10 * u, 74 * u, 21 * u, 6 * u);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#B8FF00';
      ctx.font = `600 ${Math.round(10.5 * u)}px "IBM Plex Mono", monospace`;
      ctx.textAlign = 'center';
      ctx.fillText(modeBadgeText, w - 67 * u, topCardY + 24 * u);

      // Pixel-width aware title fitting so titles utilize the full card width cleanly
      ctx.textAlign = 'left';
      ctx.fillStyle = '#F8FAFC';
      ctx.font = `700 ${Math.round(15 * u)}px "Plus Jakarta Sans", sans-serif`;
      const maxTitleWidth = topCardW - 32 * u;
      let fittedTitle = activityTitle;
      if (ctx.measureText(fittedTitle).width > maxTitleWidth) {
        while (
          fittedTitle.length > 8 &&
          ctx.measureText(`${fittedTitle}...`).width > maxTitleWidth
        ) {
          fittedTitle = fittedTitle.slice(0, -1);
        }
        fittedTitle = `${fittedTitle.trimEnd()}...`;
      }
      ctx.fillText(fittedTitle, topCardX + 16 * u, topCardY + 48 * u);

      ctx.fillStyle = '#94A3B8';
      ctx.font = `500 ${Math.round(11 * u)}px "Plus Jakarta Sans", sans-serif`;
      ctx.fillText(
        `${locationLabel}  |  ${runnerName}`,
        topCardX + 16 * u,
        topCardY + 63 * u
      );

      // Bottom Floating Telemetry Card (positioned safely above Story reply bar)
      const metrics = [
        { label: 'JARAK', value: `${currentPt.cumKm.toFixed(2)} km` },
        { label: 'WAKTU', value: fmtClockDuration(liveElapsed) },
        isVehicleOrBike
          ? { label: 'SPEED', value: `${effectiveSpeedKmh.toFixed(1)} km/j` }
          : { label: 'PACE', value: `${fmtPaceMinKm(effectivePaceSec)} /km` },
        {
          label: currentPt.hr ? 'ELEV / HR' : 'ELEV GAIN',
          value: currentPt.hr
            ? `+${Math.round(currentPt.cumGainM)}m | ${currentPt.hr}`
            : `+${Math.round(currentPt.cumGainM)} m`,
        },
      ];

      ctx.fillStyle = 'rgba(11, 15, 25, 0.86)';
      ctx.strokeStyle = 'rgba(148, 163, 196, 0.28)';
      ctx.lineWidth = 1.2 * u;
      ctx.beginPath();
      ctx.roundRect(16 * u, hudY, w - 32 * u, botH, 14 * u);
      ctx.fill();
      ctx.stroke();

      const colW = (w - 56 * u) / metrics.length;
      metrics.forEach((m, i) => {
        const mx = 28 * u + i * colW;
        ctx.fillStyle = '#94A3B8';
        ctx.font = `600 ${Math.round(10 * u)}px "Plus Jakarta Sans", sans-serif`;
        ctx.textAlign = 'left';
        ctx.fillText(m.label, mx, hudY + 23 * u);

        ctx.fillStyle = i === 0 ? '#B8FF00' : '#F8FAFC';
        ctx.font = `600 ${Math.round((isLandscape ? 16.5 : 14) * u)}px "IBM Plex Mono", monospace`;
        ctx.fillText(m.value, mx, hudY + 44 * u);
      });

      if (hudMode === 'full-telemetry') {
        const profX = 28 * u;
        const profW = w - 56 * u;
        const profTop = hudY + 62 * u;
        const profH = botH - 78 * u;

        if (profH >= 28 * u) {
          let minE = Infinity;
          let maxE = -Infinity;
          for (const f of worldFrames) {
            if (f.ele < minE) minE = f.ele;
            if (f.ele > maxE) maxE = f.ele;
          }
          const eSpan = Math.max(12, maxE - minE);

          ctx.beginPath();
          worldFrames.forEach((f, idx) => {
            const px = profX + (idx / maxFrameIdx) * profW;
            const py =
              profTop + profH - ((f.ele - minE) / eSpan) * (profH - 12 * u);
            if (idx === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          });
          ctx.strokeStyle = 'rgba(148, 163, 196, 0.28)';
          ctx.lineWidth = 2 * u;
          ctx.stroke();

          if (activeIdx >= 1) {
            ctx.beginPath();
            for (let i = 0; i <= activeIdx; i++) {
              const px = profX + (i / maxFrameIdx) * profW;
              const py =
                profTop +
                profH -
                ((worldFrames[i].ele - minE) / eSpan) * (profH - 12 * u);
              if (i === 0) ctx.moveTo(px, py);
              else ctx.lineTo(px, py);
            }
            ctx.strokeStyle = '#22E5B6';
            ctx.lineWidth = 2.6 * u;
            ctx.stroke();
          }

          ctx.fillStyle = '#94A3B8';
          ctx.font = `500 ${Math.round(10.5 * u)}px "IBM Plex Mono", monospace`;
          ctx.textAlign = 'right';
          ctx.fillText(
            `Elevasi: ${Math.round(currentPt.ele)} mdpl`,
            profX + profW,
            profTop + 9 * u
          );
        }
      }
    },
    [
      mapStyle,
      routeColor,
      worldFrames,
      mapCameraPlan,
      cameraMode,
      hudMode,
      worldKmMarkers,
      durationVideoSec,
      actorKind,
      actorSizeScale,
      effectiveDurationSec,
      discipline,
      activityTitle,
      locationLabel,
      runnerName,
      effectiveSpeedKmh,
      effectivePaceSec,
    ]
  );

  // Pre-warm preview map tiles along the route so scrolling/playing preview stays uniform with zero checkerboards
  useEffect(() => {
    if (mapStyle === 'radar-dark' || worldFrames.length < 2) return;
    let cancelled = false;
    const uPrev = Math.min(previewSpec.width, previewSpec.height) / 540;
    const zoomScalePrev = mapCameraPlan.baseZoomScale * uPrev;
    const pitchPrev =
      cameraMode === 'overview'
        ? 1.0
        : cameraMode === 'follow-north'
        ? 0.82
        : 0.78;

    const centers: Array<{ wx: number; wy: number }> = [];
    if (cameraMode === 'overview') {
      centers.push(
        latLonToWorldPx(
          mapCameraPlan.overviewCenterLat,
          mapCameraPlan.overviewCenterLon,
          mapCameraPlan.tileZoom
        )
      );
    } else {
      const samples = 18;
      for (let i = 0; i <= samples; i++) {
        const idx = Math.min(
          worldFrames.length - 1,
          Math.round((i / samples) * (worldFrames.length - 1))
        );
        centers.push({ wx: worldFrames[idx].wx, wy: worldFrames[idx].wy });
      }
    }

    prefetchTilesForVideoExport({
      styleId: mapStyle,
      sampleWorldCenters: centers,
      tileZoom: mapCameraPlan.tileZoom,
      canvasW: previewSpec.width,
      canvasH: previewSpec.height,
      zoomScale: zoomScalePrev,
      pitchSquash: pitchPrev,
      maxTiles: 96,
    }).then(() => {
      if (!cancelled) {
        setTileRenderTick((t) => (t + 1) % 100000);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [mapStyle, cameraMode, mapCameraPlan, worldFrames, previewSpec]);

  // Paint interactive preview canvas (repaints on progress change OR newly arrived map tiles)
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    renderScene(ctx, previewSpec.width, previewSpec.height, progress);
  }, [renderScene, previewSpec, progress, tileRenderTick]);

  // Live preview requestAnimationFrame loop (includes synced 1.0s finish outro to match audio + exported video!)
  useEffect(() => {
    if (!isPlaying) {
      animStartRef.current = null;
      return;
    }

    let rafId = 0;
    const activeDur = Math.max(3, durationVideoSec);
    const totalPreviewDur = activeDur + 1.0;

    const step = (timestamp: number) => {
      if (animStartRef.current === null) {
        animStartRef.current = timestamp;
      }
      const elapsedSec =
        startOffsetProgressRef.current * activeDur +
        (timestamp - animStartRef.current) / 1000;

      if (elapsedSec >= totalPreviewDur) {
        setProgress(1);
        setIsPlaying(false);
        soundCtrlRef.current?.stopSource();
        setIsTestingAudio(false);
        return;
      }

      const nextP = Math.min(1, elapsedSec / activeDur);
      setProgress(nextP);
      rafId = window.requestAnimationFrame(step);
    };

    rafId = window.requestAnimationFrame(step);
    return () => window.cancelAnimationFrame(rafId);
  }, [isPlaying, durationVideoSec]);

  const handleTogglePlay = async () => {
    if (worldFrames.length < 2 || isExportingVideo) return;
    userHasInteractedRef.current = true;
    setIsTestingAudio(false);

    if (isPlaying) {
      setIsPlaying(false);
      startOffsetProgressRef.current = progress;
      soundCtrlRef.current?.stopSource();
    } else {
      const startFrom = progress >= 0.99 ? 0 : progress;
      startOffsetProgressRef.current = startFrom;
      setProgress(startFrom);
      animStartRef.current = null;
      setIsPlaying(true);

      if (audioTrackId !== 'none' && !isPreviewMuted) {
        let buf = preparedAudioRef.current;
        if (!buf) {
          buf = await buildSoundtrackAudioBuffer({
            trackId: audioTrackId,
            totalDurationSec: durationVideoSec + 1,
            activeDurationSec: durationVideoSec,
            volume: audioVolumePct / 100,
            customSourceBuffer: customAudioBuffer,
            customStartOffsetSec: customAudioStartSec,
          });
          preparedAudioRef.current = buf;
        }
        await soundCtrlRef.current?.playFromOffset(
          buf,
          startFrom * durationVideoSec,
          1
        );
      }
    }
  };

  const handleTestAudioSample = async () => {
    userHasInteractedRef.current = true;
    if (isTestingAudio) {
      soundCtrlRef.current?.stopSource();
      setIsTestingAudio(false);
      return;
    }
    if (audioTrackId === 'none') return;

    const buf = await buildSoundtrackAudioBuffer({
      trackId: audioTrackId,
      totalDurationSec: durationVideoSec + 1,
      activeDurationSec: durationVideoSec,
      volume: audioVolumePct / 100,
      customSourceBuffer: customAudioBuffer,
      customStartOffsetSec: customAudioStartSec,
    });
    preparedAudioRef.current = buf;
    if (!buf) {
      if (audioTrackId === 'custom') {
        setStatusBanner({
          kind: 'error',
          msg: 'Pilih file musik (.MP3 / .WAV / .M4A) terlebih dahulu untuk didengarkan.',
        });
      }
      return;
    }

    setIsPreviewMuted(false);
    setIsTestingAudio(true);
    await soundCtrlRef.current?.playFromOffset(buf, 0, 1);
  };

  const handleUploadCustomAudio = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    userHasInteractedRef.current = true;
    setStatusBanner({
      kind: 'loading',
      msg: `Memuat file audio "${file.name}"...`,
    });

    try {
      const decoded = await decodeUserAudioFile(file);
      setCustomAudioBuffer(decoded);
      setCustomAudioName(file.name);
      setCustomAudioStartSec(0);
      setAudioTrackId('custom');
      setStatusBanner({
        kind: 'ok',
        msg: `Audio "${file.name}" (${decoded.duration.toFixed(1)} detik) dimuat dan siap disinkronkan ke durasi video (${durationVideoSec}d + 1d Outro).`,
      });
    } catch {
      setStatusBanner({
        kind: 'error',
        msg: 'Gagal membaca file audio. Gunakan format .MP3, .WAV, .M4A, atau .OGG.',
      });
    } finally {
      e.target.value = '';
    }
  };

  // Multi-resolution MP4 / WebM Video + Audio + Street Map Export
  const handleDownloadVideo = async () => {
    if (worldFrames.length < 2 || isExportingVideo) return;
    userHasInteractedRef.current = true;
    setIsPlaying(false);
    setIsTestingAudio(false);
    soundCtrlRef.current?.stopSource();

    setIsExportingVideo(true);
    setExportProgressPct(0);

    try {
      // 1. Prefetch all street map tiles along the route so every exported frame is crisp & complete
      if (mapStyle !== 'radar-dark') {
        setStatusBanner({
          kind: 'loading',
          msg: 'Memuat peta jalan sepanjang rute agar seluruh frame video tajam...',
        });

        const uExport = Math.min(exportSpec.width, exportSpec.height) / 540;
        const zoomScaleExport = mapCameraPlan.baseZoomScale * uExport;
        const pitchExport =
          cameraMode === 'overview'
            ? 1.0
            : cameraMode === 'follow-north'
            ? 0.82
            : 0.78;

        const sampleCenters: Array<{ wx: number; wy: number }> = [];
        if (cameraMode === 'overview') {
          sampleCenters.push(
            latLonToWorldPx(
              mapCameraPlan.overviewCenterLat,
              mapCameraPlan.overviewCenterLon,
              mapCameraPlan.tileZoom
            )
          );
        } else {
          const steps = 32;
          for (let sIdx = 0; sIdx <= steps; sIdx++) {
            const fIdx = Math.min(
              worldFrames.length - 1,
              Math.round((sIdx / steps) * (worldFrames.length - 1))
            );
            sampleCenters.push({
              wx: worldFrames[fIdx].wx,
              wy: worldFrames[fIdx].wy,
            });
          }
        }

        await prefetchTilesForVideoExport({
          styleId: mapStyle,
          sampleWorldCenters: sampleCenters,
          tileZoom: mapCameraPlan.tileZoom,
          canvasW: exportSpec.width,
          canvasH: exportSpec.height,
          zoomScale: zoomScaleExport,
          pitchSquash: pitchExport,
          onTileProgress: (loaded, total) => {
            setStatusBanner({
              kind: 'loading',
              msg: `Memuat peta jalan (${loaded}/${total} bagian)...`,
            });
          },
        });
      }

      // 2. Render exact stereo soundtrack AudioBuffer fitted to video duration (+1s outro climax)
      let exportAudioBuf: AudioBuffer | null = null;
      if (audioTrackId !== 'none' && audioVolumePct > 0) {
        setStatusBanner({
          kind: 'loading',
          msg: 'Menyiapkan jalur musik stereo tersinkron untuk digabungkan ke video...',
        });
        exportAudioBuf = await buildSoundtrackAudioBuffer({
          trackId: audioTrackId,
          totalDurationSec: durationVideoSec + 1,
          activeDurationSec: durationVideoSec,
          volume: audioVolumePct / 100,
          customSourceBuffer: customAudioBuffer,
          customStartOffsetSec: customAudioStartSec,
        });
      }

      // 3. Encode Video + Audio into MP4 / WebM
      setStatusBanner({
        kind: 'loading',
        msg: `Menyusun video ${videoFormat.toUpperCase()} ukuran ${exportSpec.width}x${exportSpec.height} px (${videoQuality})...`,
      });

      const result = await exportRouteAnimationVideo({
        width: exportSpec.width,
        height: exportSpec.height,
        fps: exportSpec.fps,
        bitrate: exportSpec.bitrate,
        durationSec: durationVideoSec,
        format: videoFormat,
        audioBuffer: exportAudioBuf,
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
      const audioTag = result.hasAudio ? ' + Audio Stereo' : ' (Tanpa Audio)';
      setStatusBanner({
        kind: 'ok',
        msg:
          result.usedFallbackNotice ??
          `Video .${result.extension.toUpperCase()}${audioTag} (${exportSpec.width}x${exportSpec.height} px, ${actualMb} MB) berhasil dibuat dan diunduh.`,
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

  const handleExportPosterPng = () => {
    if (worldFrames.length < 2) return;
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
    userHasInteractedRef.current = true;
    setSelectedRouteId(id);
    const found = routes.find((r) => r.id === id);
    if (!found) return;
    setActivePoints(found.points);
    setActivityTitle(found.title);
    setLocationLabel(found.city);
    setDiscipline(found.discipline);
    setActorKind(defaultActorForDiscipline(found.discipline));
    if (found.discipline === 'TREK') {
      setMapStyle('esri-topo');
      setFollowZoomMeters(950);
    } else if (found.discipline === 'TRAIL') {
      setMapStyle('esri-topo');
      setFollowZoomMeters(680);
    } else {
      setMapStyle('osm-standard');
      setFollowZoomMeters(340);
    }
    startOffsetProgressRef.current = 0;
    setProgress(0);
    animStartRef.current = null;
    setIsPlaying(true);
  };

  const handleUploadActivityFile = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    userHasInteractedRef.current = true;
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

      const parsedStats = computeTrackStats(parsed.points);
      const maxElevation = parsed.points.reduce(
        (acc, pt) => Math.max(acc, pt.ele),
        0
      );
      if (parsedStats.elevGainM >= 260 || maxElevation >= 850) {
        setDiscipline('TREK');
        setActorKind('trail-hiker');
        setMapStyle('esri-topo');
        setFollowZoomMeters(950);
      }

      setActivePoints(parsed.points);
      const cleanName = file.name.replace(/\.[^/.]+$/, '');
      setActivityTitle(parsed.name || cleanName);
      startOffsetProgressRef.current = 0;
      setProgress(0);
      animStartRef.current = null;
      setIsPlaying(true);
      setStatusBanner({
        kind: 'ok',
        msg: `Data "${parsed.name || cleanName}" (${parsed.points.length} titik GPS) siap dijadikan video animasi peta 3D.`,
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
    userHasInteractedRef.current = true;
    try {
      const parsed = parseStravaTextData(stravaPasteText);
      const parsedStats = computeTrackStats(parsed.points);
      const maxElevation = parsed.points.reduce(
        (acc, pt) => Math.max(acc, pt.ele),
        0
      );
      if (parsedStats.elevGainM >= 260 || maxElevation >= 850) {
        setDiscipline('TREK');
        setActorKind('trail-hiker');
        setMapStyle('esri-topo');
        setFollowZoomMeters(950);
      }

      setActivePoints(parsed.points);
      if (parsed.name) setActivityTitle(parsed.name);
      startOffsetProgressRef.current = 0;
      setProgress(0);
      animStartRef.current = null;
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
    userHasInteractedRef.current = true;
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
    animStartRef.current = null;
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
      msg: `Rekaman Live GPS (${recStats.distanceKm} km, ${liveGpsPoints.length} titik) berhasil dimuat ke studio animasi peta 3D.`,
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
            Animasi Peta 3D Lari, Sepeda &amp; Audio (MP4 / Strava / GPS)
          </h1>
          <p className="page-desc">
            Buat video perjalanan di atas peta jalan asli dengan karakter{' '}
            <strong>3D Chibi</strong> (pelari, pesepeda helm toska, skuter,
            pendaki trail, motor, mobil) lengkap dengan{' '}
            <strong>pilihan musik stereo</strong> dalam format{' '}
            <strong className="mono">.MP4</strong> atau{' '}
            <strong className="mono">.WebM</strong> hingga resolusi{' '}
            <code className="mono">1440p 2K</code>.
          </p>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px' }}>
          <button
            type="button"
            className="btn"
            onClick={handleExportPosterPng}
            disabled={worldFrames.length < 2 || isExportingVideo}
          >
            Unduh Poster ({exportSpec.width}x{exportSpec.height} .PNG)
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={handleDownloadVideo}
            disabled={worldFrames.length < 2 || isExportingVideo}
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
        {/* LEFT CONTROLS */}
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
                  <strong>Export GPX</strong>, lalu pilih filenya di bawah.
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

          {/* Panel 2: Peta Jalan 2.5D, Karakter 3D Chibi & Gaya Kamera */}
          <div className="panel" style={{ display: 'grid', gap: '12px' }}>
            <h2 style={{ margin: 0, fontSize: '1.04rem' }}>
              2. Peta Jalan, Karakter 3D &amp; Kamera
            </h2>

            <div className="two-col-grid">
              <div className="field-group">
                <label htmlFor="an-map-style" className="field-label">
                  Tampilan Peta Latar
                </label>
                <select
                  id="an-map-style"
                  className="select-control"
                  value={mapStyle}
                  onChange={(e) => setMapStyle(e.target.value as MapStyleId)}
                >
                  {MAP_STYLE_OPTIONS.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="field-group">
                <label htmlFor="an-cam" className="field-label">
                  Sudut Kamera Peta 3D
                </label>
                <select
                  id="an-cam"
                  className="select-control"
                  value={cameraMode}
                  onChange={(e) => setCameraMode(e.target.value as CameraMode)}
                >
                  <option value="chase-iso">
                    3D Miring Diagonal (Seperti Gambar Sepeda)
                  </option>
                  <option value="chase-up">
                    3D Lurus Ikuti Jalan (Seperti Gambar Lari)
                  </option>
                  <option value="follow-north">
                    3D Zoom Utara Tetap (Tanpa Putar)
                  </option>
                  <option value="overview">
                    Peta Utuh Seluruh Rute + Pin KM
                  </option>
                </select>
              </div>
            </div>

            <div className="two-col-grid">
              <div className="field-group">
                <label htmlFor="an-actor" className="field-label">
                  Karakter Animasi 3D di Peta
                </label>
                <select
                  id="an-actor"
                  className="select-control"
                  value={actorKind}
                  onChange={(e) => {
                    userHasInteractedRef.current = true;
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
                  Ukuran Karakter &amp; Zoom Jalan
                </label>
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)',
                    gap: '8px',
                  }}
                >
                  <select
                    id="an-actor-size"
                    className="select-control"
                    aria-label="Ukuran karakter 3D"
                    value={actorSizeScale}
                    onChange={(e) => setActorSizeScale(Number(e.target.value))}
                  >
                    <option value={1.05}>Sedang (1.0x)</option>
                    <option value={1.35}>Pas (1.35x)</option>
                    <option value={1.65}>Besar (1.65x)</option>
                    <option value={2.0}>Ekstra (2.0x)</option>
                  </select>

                  <select
                    id="an-zoom-span"
                    className="select-control"
                    aria-label="Jarak zoom kamera jalan"
                    disabled={cameraMode === 'overview'}
                    value={followZoomMeters}
                    onChange={(e) =>
                      setFollowZoomMeters(Number(e.target.value))
                    }
                  >
                    <option value={210}>Zoom Dekat</option>
                    <option value={340}>Zoom Jalan</option>
                    <option value={680}>Zoom Trail</option>
                    <option value={950}>Zoom Gunung</option>
                    <option value={1450}>Zoom Punggungan</option>
                  </select>
                </div>
              </div>
            </div>

            <div className="two-col-grid">
              <div className="field-group">
                <label htmlFor="an-route-col" className="field-label">
                  Warna Garis Jejak Rute
                </label>
                <select
                  id="an-route-col"
                  className="select-control"
                  value={routeColor}
                  onChange={(e) =>
                    setRouteColor(e.target.value as RouteColorId)
                  }
                >
                  {(Object.keys(ROUTE_COLOR_THEMES) as RouteColorId[]).map(
                    (k) => (
                      <option key={k} value={k}>
                        {ROUTE_COLOR_THEMES[k].label}
                      </option>
                    )
                  )}
                </select>
              </div>

              <div className="field-group">
                <label htmlFor="an-hud" className="field-label">
                  Tampilan Info Overlay Video
                </label>
                <select
                  id="an-hud"
                  className="select-control"
                  value={hudMode}
                  onChange={(e) => setHudMode(e.target.value as HudModeId)}
                >
                  <option value="compact">HUD Ringkas Transparan</option>
                  <option value="clean-map">Peta Murni Tanpa Teks HUD</option>
                  <option value="full-telemetry">
                    HUD Lengkap + Grafik Elevasi
                  </option>
                </select>
              </div>
            </div>

            {hudMode !== 'clean-map' && (
              <>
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
              </>
            )}
          </div>

          {/* Panel 3: Audio & Pilihan Musik Video */}
          <div className="panel" style={{ display: 'grid', gap: '12px' }}>
            <h2 style={{ margin: 0, fontSize: '1.04rem' }}>
              3. Audio &amp; Pilihan Musik Video
            </h2>

            <div className="field-group">
              <label htmlFor="an-audio-track" className="field-label">
                Pilihan Musik Latar / Suara
              </label>
              <select
                id="an-audio-track"
                className="select-control"
                value={audioTrackId}
                onChange={(e) => {
                  userHasInteractedRef.current = true;
                  const nextId = e.target.value as AudioTrackId;
                  setAudioTrackId(nextId);
                  setIsTestingAudio(false);
                  if (nextId === 'none') {
                    soundCtrlRef.current?.stopSource();
                  } else if (nextId === 'custom' && !customAudioBuffer) {
                    audioFileInputRef.current?.click();
                  }
                }}
              >
                {AUDIO_TRACK_OPTIONS.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label}
                  </option>
                ))}
              </select>
              <span
                style={{
                  fontSize: '0.79rem',
                  color: 'var(--text-secondary)',
                  marginTop: '2px',
                }}
              >
                {
                  AUDIO_TRACK_OPTIONS.find((a) => a.id === audioTrackId)
                    ?.subtitle
                }
              </span>
            </div>

            <input
              ref={audioFileInputRef}
              type="file"
              accept="audio/*,.mp3,.wav,.m4a,.aac,.ogg"
              style={{ display: 'none' }}
              onChange={handleUploadCustomAudio}
              aria-label="Unggah file musik latar sendiri"
            />

            {audioTrackId === 'custom' && (
              <div
                className="inset-box"
                style={{
                  display: 'grid',
                  gap: '10px',
                  fontSize: '0.83rem',
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '8px',
                  }}
                >
                  <span>
                    {customAudioName
                      ? `Lagu aktif: ${customAudioName} (${(customAudioBuffer?.duration ?? 0).toFixed(1)}d)`
                      : 'Belum ada file musik yang dipilih.'}
                  </span>
                  <button
                    type="button"
                    className="btn btn-compact"
                    onClick={() => audioFileInputRef.current?.click()}
                  >
                    {customAudioName ? 'Ganti File Lagu' : 'Pilih File Lagu'}
                  </button>
                </div>

                {customAudioBuffer && (
                  <div className="two-col-grid" style={{ alignItems: 'end' }}>
                    <div className="field-group">
                      <label htmlFor="an-audio-offset" className="field-label">
                        Mulai Lagu dari Detik ke-{customAudioStartSec}s
                      </label>
                      <input
                        id="an-audio-offset"
                        type="range"
                        min={0}
                        max={Math.max(
                          0,
                          Math.floor(customAudioBuffer.duration - 2)
                        )}
                        step={1}
                        value={customAudioStartSec}
                        onChange={(e) =>
                          setCustomAudioStartSec(Number(e.target.value))
                        }
                        style={{ width: '100%', minHeight: '44px' }}
                      />
                    </div>

                    <button
                      type="button"
                      className="btn btn-compact"
                      onClick={() => {
                        const clipFit = Math.max(
                          4,
                          Math.min(
                            45,
                            Math.round(
                              Math.max(
                                4,
                                customAudioBuffer.duration -
                                  customAudioStartSec -
                                  1
                              )
                            )
                          )
                        );
                        setDurationVideoSec(clipFit);
                      }}
                    >
                      Samakan Durasi Video ke Lagu
                    </button>
                  </div>
                )}
              </div>
            )}

            {audioTrackId !== 'none' && (
              <>
                <div className="two-col-grid" style={{ alignItems: 'end' }}>
                  <div className="field-group">
                    <label htmlFor="an-vol" className="field-label">
                      Volume Audio ({audioVolumePct}%)
                    </label>
                    <input
                      id="an-vol"
                      type="range"
                      min={10}
                      max={100}
                      step={5}
                      value={audioVolumePct}
                      onChange={(e) => setAudioVolumePct(Number(e.target.value))}
                      style={{ width: '100%', minHeight: '44px' }}
                    />
                  </div>

                  <div style={{ display: 'flex', gap: '8px' }}>
                    <button
                      type="button"
                      className="btn btn-compact"
                      style={{ flex: 1 }}
                      onClick={handleTestAudioSample}
                    >
                      {isTestingAudio ? 'Hentikan Tes' : 'Tes Dengar Musik'}
                    </button>
                  </div>
                </div>

                <div
                  className="inset-box mono"
                  style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}
                >
                  Sinkronisasi Audio: Tersambung penuh ke durasi{' '}
                  <strong>{durationVideoSec}d + 1d Outro ({durationVideoSec + 1}.0s)</strong>{' '}
                  dengan klimaks garis finish &amp; fade-out otomatis.
                </div>
              </>
            )}
          </div>

          {/* Panel 4: Format File (MP4 / WebM) & Ukuran Video Unduhan */}
          <div className="panel" style={{ display: 'grid', gap: '12px' }}>
            <h2 style={{ margin: 0, fontSize: '1.04rem' }}>
              4. Format &amp; Ukuran Video untuk Unduhan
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
                    MP4 (H.264 + AAC - WA, IG Reels, TikTok)
                  </option>
                  <option value="webm">
                    WebM (VP9 + Opus - Browser &amp; Web)
                  </option>
                </select>
              </div>

              <div className="field-group">
                <label htmlFor="an-dur" className="field-label">
                  Durasi Video &amp; Musik ({durationVideoSec}d + 1d Outro)
                </label>
                <select
                  id="an-dur"
                  className="select-control"
                  value={durationVideoSec}
                  onChange={(e) => setDurationVideoSec(Number(e.target.value))}
                >
                  <option value={6}>6 Detik (+1d Outro = 7d)</option>
                  <option value={10}>10 Detik (+1d Outro = 11d)</option>
                  <option value={15}>15 Detik (+1d Outro = 16d)</option>
                  <option value={22}>22 Detik (+1d Outro = 23d)</option>
                  <option value={30}>30 Detik (+1d Outro = 31d)</option>
                  {![6, 10, 15, 22, 30].includes(durationVideoSec) && (
                    <option value={durationVideoSec}>
                      {durationVideoSec} Detik (+1d Outro = {durationVideoSec + 1}d)
                    </option>
                  )}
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

            <div className="field-group">
              <label htmlFor="an-pace" className="field-label">
                {stats.durationSec
                  ? 'Pace Asli File (detik/km)'
                  : 'Simulasi Pace untuk Statistik HUD (detik/km)'}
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

            <div className="inset-box mono" style={{ fontSize: '0.81rem' }}>
              <div>
                <strong>Spesifikasi Unduhan:</strong> .{videoFormat.toUpperCase()}{' '}
                | {exportSpec.width} x {exportSpec.height} px | {exportSpec.fps}{' '}
                FPS |{' '}
                {audioTrackId === 'none'
                  ? 'Tanpa Audio'
                  : `Audio Stereo (${audioVolumePct}%)`}
              </div>
              <div style={{ color: 'var(--text-secondary)', marginTop: '3px' }}>
                Perkiraan ukuran file maks: ~{exportSpec.estimatedMbFor10s} MB
              </div>
            </div>

            <button
              type="button"
              className="btn btn-primary"
              onClick={handleDownloadVideo}
              disabled={worldFrames.length < 2 || isExportingVideo}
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
                disabled={worldFrames.length < 2 || isExportingVideo}
              >
                {isPlaying
                  ? 'Jeda Pratinjau'
                  : progress >= 0.99
                  ? 'Putar Ulang + Musik'
                  : 'Putar Pratinjau + Musik'}
              </button>
              <button
                type="button"
                className="btn"
                disabled={worldFrames.length < 2 || isExportingVideo}
                onClick={() => {
                  userHasInteractedRef.current = true;
                  setIsPlaying(false);
                  setIsTestingAudio(false);
                  soundCtrlRef.current?.stopSource();
                  startOffsetProgressRef.current = 0;
                  setProgress(0);
                }}
              >
                Reset 0%
              </button>
              {audioTrackId !== 'none' && (
                <button
                  type="button"
                  className="btn"
                  onClick={() => {
                    userHasInteractedRef.current = true;
                    setIsPreviewMuted((m) => !m);
                  }}
                >
                  {isPreviewMuted ? 'Suara Pratinjau: Mati' : 'Suara Pratinjau: Aktif'}
                </button>
              )}
            </div>

            <div
              className="mono"
              style={{ fontSize: '0.84rem', color: 'var(--text-secondary)' }}
            >
              Progres: {Math.round(progress * 100)}% | Output:{' '}
              {exportSpec.width}x{exportSpec.height}
            </div>
          </div>

          <div className="field-group">
            <label htmlFor="an-scrub" className="field-label">
              Geser Garis Waktu untuk Cek Posisi di Peta Jalan (0% - 100%)
            </label>
            <input
              id="an-scrub"
              type="range"
              min={0}
              max={1000}
              value={Math.round(progress * 1000)}
              disabled={isExportingVideo}
              onChange={(e) => {
                userHasInteractedRef.current = true;
                setIsPlaying(false);
                setIsTestingAudio(false);
                soundCtrlRef.current?.stopSource();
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
              aria-label={`Pratinjau animasi peta 3D ${activityTitle} dengan karakter ${actorKind}`}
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
