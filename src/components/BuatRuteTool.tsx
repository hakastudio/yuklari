import React, { useMemo, useRef, useState } from 'react';
import {
  Discipline,
  GpxPoint,
  GpxRouteItem,
  WaypointPoiKind,
} from '../types';
import {
  INDONESIA_REFERENCE_ZONES,
  IslandGroup,
  ReferenceZone,
  ZoneTerrainKind,
} from '../data/indonesiaRegions';
import {
  computeTrackStats,
  haversineKm,
  parseGpxXml,
  triggerGpxDownload,
} from '../utils/gpx';

type ZoneSourceMode = 'database' | 'custom';
type ContourMode =
  | 'urban-flat'
  | 'urban-rolling'
  | 'climb-summit'
  | 'climb-roundtrip'
  | 'manual-delta';

interface CanvasWaypoint {
  id: string;
  xPct: number;
  yPct: number;
  ele: number;
  poiKind: WaypointPoiKind;
  poiLabel: string;
}

const ISLAND_FILTERS: Array<'ALL' | IslandGroup> = [
  'ALL',
  'Sumatera',
  'Jawa',
  'Bali & Nusa Tenggara',
  'Kalimantan',
  'Sulawesi',
  'Maluku & Papua',
];

const POI_OPTIONS: Array<{ value: WaypointPoiKind; label: string; short: string }> = [
  { value: 'TRACK', label: 'Titik Jalur Biasa', short: '' },
  { value: 'SIMPANG', label: 'Simpang / Belokan Kota', short: 'SMP' },
  { value: 'WATER_STATION', label: 'Water Station / Minimarket', short: 'WS' },
  { value: 'POS_SHELTER', label: 'Pos Pendakian / Shelter', short: 'POS' },
  { value: 'MATA_AIR', label: 'Sumber Mata Air', short: 'AIR' },
  { value: 'PUNCAK', label: 'Puncak / Summit', short: 'TOP' },
];

function kmSpanToLatDeg(km: number): number {
  return km / 111.32;
}

function kmSpanToLonDeg(km: number, centerLat: number): number {
  const cosLat = Math.max(0.2, Math.cos((centerLat * Math.PI) / 180));
  return km / (111.32 * cosLat);
}

interface BuatRuteToolProps {
  onSaveToDatabase: (route: GpxRouteItem) => void;
}

export const BuatRuteTool: React.FC<BuatRuteToolProps> = ({
  onSaveToDatabase,
}) => {
  const initialZone =
    INDONESIA_REFERENCE_ZONES.find(
      (z) => z.id === 'jawa-jabar-tahura-bukittunggul'
    ) ?? INDONESIA_REFERENCE_ZONES[0];

  // Zone selector states
  const [sourceMode, setSourceMode] = useState<ZoneSourceMode>('database');
  const [islandFilter, setIslandFilter] = useState<'ALL' | IslandGroup>('ALL');
  const [terrainFilter, setTerrainFilter] = useState<'ALL' | ZoneTerrainKind>(
    'ALL'
  );
  const [zoneQuery, setZoneQuery] = useState<string>('');
  const [selectedZoneId, setSelectedZoneId] = useState<string>(initialZone.id);

  // Active reference coordinate & canvas scale
  const [centerLat, setCenterLat] = useState<number>(initialZone.lat);
  const [centerLon, setCenterLon] = useState<number>(initialZone.lon);
  const [cityName, setCityName] = useState<string>(initialZone.city);
  const [provinceName, setProvinceName] = useState<string>(
    initialZone.province
  );
  const [baseEleM, setBaseEleM] = useState<number>(initialZone.baseEle);
  const [targetPeakEleM, setTargetPeakEleM] = useState<number>(
    initialZone.peakEle ?? initialZone.baseEle + 450
  );
  const [spanKm, setSpanKm] = useState<number>(initialZone.defaultRadiusKm);

  // Route metadata & contour strategy
  const [title, setTitle] = useState<string>('');
  const [discipline, setDiscipline] = useState<Discipline>(
    initialZone.defaultDiscipline
  );
  const [note, setNote] = useState<string>(initialZone.surfaceNote);
  const [contourMode, setContourMode] = useState<ContourMode>('climb-summit');
  const [manualDeltaM, setManualDeltaM] = useState<number>(25);
  const [nextPoiKind, setNextPoiKind] = useState<WaypointPoiKind>('TRACK');

  // Async feedback states (R-27)
  const [gpsStatus, setGpsStatus] = useState<{
    type: 'idle' | 'loading' | 'error' | 'ok';
    msg: string;
  }>({ type: 'idle', msg: '' });
  const [savedNotice, setSavedNotice] = useState<string>('');

  const importInputRef = useRef<HTMLInputElement>(null);

  const [waypoints, setWaypoints] = useState<CanvasWaypoint[]>([
    {
      id: 'wp-1',
      xPct: 22,
      yPct: 78,
      ele: 950,
      poiKind: 'POS_SHELTER',
      poiLabel: 'Start / Gerbang',
    },
    {
      id: 'wp-2',
      xPct: 37,
      yPct: 62,
      ele: 1030,
      poiKind: 'TRACK',
      poiLabel: '',
    },
    {
      id: 'wp-3',
      xPct: 54,
      yPct: 49,
      ele: 1125,
      poiKind: 'MATA_AIR',
      poiLabel: 'Pos Air Tengah',
    },
    {
      id: 'wp-4',
      xPct: 71,
      yPct: 34,
      ele: 1240,
      poiKind: 'TRACK',
      poiLabel: '',
    },
    {
      id: 'wp-5',
      xPct: 83,
      yPct: 21,
      ele: 1365,
      poiKind: 'PUNCAK',
      poiLabel: 'Titik Puncak',
    },
  ]);

  const filteredZones = useMemo(() => {
    const q = zoneQuery.trim().toLowerCase();
    return INDONESIA_REFERENCE_ZONES.filter((z) => {
      if (islandFilter !== 'ALL' && z.island !== islandFilter) return false;
      if (terrainFilter !== 'ALL' && z.terrainKind !== terrainFilter) {
        return false;
      }
      if (q) {
        const hay =
          `${z.name} ${z.city} ${z.province} ${z.island} ${z.surfaceNote}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [islandFilter, terrainFilter, zoneQuery]);

  const activeZoneObj: ReferenceZone | undefined = useMemo(
    () => INDONESIA_REFERENCE_ZONES.find((z) => z.id === selectedZoneId),
    [selectedZoneId]
  );

  const applyContourToWaypoints = (
    rawPts: Array<{
      xPct: number;
      yPct: number;
      poiKind?: WaypointPoiKind;
      poiLabel?: string;
    }>,
    mode: ContourMode,
    base: number,
    peak: number
  ): CanvasWaypoint[] => {
    const count = rawPts.length;
    return rawPts.map((pt, idx) => {
      const t = count > 1 ? idx / (count - 1) : 0;
      let ele = base;
      if (mode === 'urban-flat') {
        ele = Math.round(base + Math.sin(idx * 1.4) * 2.5);
      } else if (mode === 'urban-rolling') {
        ele = Math.round(base + Math.sin(t * Math.PI * 2.5) * 22 + t * 8);
      } else if (mode === 'climb-summit') {
        ele = Math.round(base + (peak - base) * Math.pow(t, 1.08));
      } else if (mode === 'climb-roundtrip') {
        const tri = t <= 0.5 ? t * 2 : (1 - t) * 2;
        ele = Math.round(base + (peak - base) * tri);
      } else {
        ele = Math.round(base + idx * manualDeltaM);
      }
      return {
        id: `wp-${Date.now()}-${idx}`,
        xPct: Number(pt.xPct.toFixed(1)),
        yPct: Number(pt.yPct.toFixed(1)),
        ele: Math.max(0, ele),
        poiKind: pt.poiKind ?? 'TRACK',
        poiLabel: pt.poiLabel ?? '',
      };
    });
  };

  const handleSelectZone = (zone: ReferenceZone) => {
    setSelectedZoneId(zone.id);
    setCenterLat(zone.lat);
    setCenterLon(zone.lon);
    setCityName(zone.city);
    setProvinceName(zone.province);
    setBaseEleM(zone.baseEle);
    const nextPeak =
      zone.peakEle ??
      (zone.terrainKind === 'PERKOTAAN'
        ? zone.baseEle + 20
        : zone.baseEle + 420);
    setTargetPeakEleM(nextPeak);
    setSpanKm(zone.defaultRadiusKm);
    setDiscipline(zone.defaultDiscipline);
    setNote(zone.surfaceNote);

    const autoMode: ContourMode =
      zone.terrainKind === 'PERKOTAAN'
        ? 'urban-flat'
        : zone.terrainKind === 'TRAIL'
        ? 'urban-rolling'
        : 'climb-summit';
    setContourMode(autoMode);

    setWaypoints((prev) =>
      applyContourToWaypoints(prev, autoMode, zone.baseEle, nextPeak)
    );
    setSavedNotice('');
  };

  const handleUseDeviceGps = () => {
    if (!('geolocation' in navigator)) {
      setGpsStatus({
        type: 'error',
        msg: 'Browser perangkat ini tidak mendukung pembacaan GPS.',
      });
      return;
    }
    setGpsStatus({
      type: 'loading',
      msg: 'Mengambil titik koordinat GPS Anda saat ini...',
    });
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(6));
        const lon = Number(pos.coords.longitude.toFixed(6));
        const alt = Math.max(0, Math.round(pos.coords.altitude ?? 25));
        setSourceMode('custom');
        setCenterLat(lat);
        setCenterLon(lon);
        setBaseEleM(alt);
        setTargetPeakEleM(alt + 120);
        setCityName('Lokasi GPS Saya');
        setProvinceName('Koordinat Langsung');
        setGpsStatus({
          type: 'ok',
          msg: `Pusat kanvas dikunci ke GPS Anda (${lat}, ${lon} pada ${alt} mdpl).`,
        });
      },
      (err) => {
        setGpsStatus({
          type: 'error',
          msg: `Gagal mengakses GPS (${err.message}). Anda tetap bisa mengisi angka Latitude & Longitude secara manual.`,
        });
      },
      { timeout: 8000 }
    );
  };

  const handleImportGpxToEditor = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const xml = await file.text();
      const parsed = parseGpxXml(xml);
      const pts = parsed.points;
      let minLat = Infinity;
      let maxLat = -Infinity;
      let minLon = Infinity;
      let maxLon = -Infinity;
      let minEle = Infinity;
      let maxEle = -Infinity;

      for (const p of pts) {
        if (p.lat < minLat) minLat = p.lat;
        if (p.lat > maxLat) maxLat = p.lat;
        if (p.lon < minLon) minLon = p.lon;
        if (p.lon > maxLon) maxLon = p.lon;
        if (p.ele < minEle) minEle = p.ele;
        if (p.ele > maxEle) maxEle = p.ele;
      }

      const midLat = Number(((minLat + maxLat) / 2).toFixed(6));
      const midLon = Number(((minLon + maxLon) / 2).toFixed(6));
      const latKm = (maxLat - minLat) * 111.32;
      const lonKm =
        (maxLon - minLon) * 111.32 * Math.cos((midLat * Math.PI) / 180);
      const computedSpanKm = Math.max(
        1.5,
        Number((Math.max(latKm, lonKm) * 1.25).toFixed(1))
      );

      const latDegSpan = kmSpanToLatDeg(computedSpanKm);
      const lonDegSpan = kmSpanToLonDeg(computedSpanKm, midLat);

      // Downsample if file has > 80 points so table editing stays snappy
      const step = pts.length > 80 ? Math.ceil(pts.length / 80) : 1;
      const sampled = pts.filter(
        (_, idx) => idx % step === 0 || idx === pts.length - 1
      );

      const mappedWps: CanvasWaypoint[] = sampled.map((p, idx) => {
        const xPct = ((p.lon - midLon) / lonDegSpan + 0.5) * 100;
        const yPct = (0.5 - (p.lat - midLat) / latDegSpan) * 100;
        return {
          id: `imp-wp-${idx}`,
          xPct: Number(Math.max(3, Math.min(97, xPct)).toFixed(1)),
          yPct: Number(Math.max(3, Math.min(97, yPct)).toFixed(1)),
          ele: Math.round(p.ele),
          poiKind: idx === 0 ? 'POS_SHELTER' : 'TRACK',
          poiLabel: idx === 0 ? 'Start GPX' : '',
        };
      });

      setSourceMode('custom');
      setCenterLat(midLat);
      setCenterLon(midLon);
      setSpanKm(computedSpanKm);
      setBaseEleM(Math.round(minEle));
      setTargetPeakEleM(Math.round(maxEle));
      if (parsed.name) setTitle(parsed.name);
      setWaypoints(mappedWps);
      setGpsStatus({
        type: 'ok',
        msg: `File "${file.name}" berhasil dimuat ke kanvas editor (${mappedWps.length} titik aktif, cakupan ${computedSpanKm} km).`,
      });
    } catch (err) {
      setGpsStatus({
        type: 'error',
        msg:
          err instanceof Error
            ? err.message
            : 'Gagal memuat file GPX ke editor.',
      });
    } finally {
      e.target.value = '';
    }
  };

  // Convert canvas waypoints -> real WGS84 coordinates
  const latDegSpan = kmSpanToLatDeg(spanKm);
  const lonDegSpan = kmSpanToLonDeg(spanKm, centerLat);

  const gpxPoints: GpxPoint[] = useMemo(
    () =>
      waypoints.map((wp) => ({
        lat: Number(
          (centerLat + (0.5 - wp.yPct / 100) * latDegSpan).toFixed(6)
        ),
        lon: Number(
          (centerLon + (wp.xPct / 100 - 0.5) * lonDegSpan).toFixed(6)
        ),
        ele: wp.ele,
        poiKind: wp.poiKind,
        poiLabel: wp.poiLabel,
      })),
    [waypoints, centerLat, centerLon, latDegSpan, lonDegSpan]
  );

  const stats = useMemo(() => computeTrackStats(gpxPoints), [gpxPoints]);

  // Compute cumulative distance & max grade % for elevation chart
  const profileMetrics = useMemo(() => {
    if (gpxPoints.length < 2) {
      return {
        minEle: baseEleM,
        maxEle: baseEleM,
        maxGradePct: 0,
        cumKm: gpxPoints.map(() => 0),
      };
    }
    let minEle = gpxPoints[0].ele;
    let maxEle = gpxPoints[0].ele;
    let maxGrade = 0;
    let accKm = 0;
    const cumKm = [0];

    for (let i = 1; i < gpxPoints.length; i++) {
      const segKm = haversineKm(gpxPoints[i - 1], gpxPoints[i]);
      accKm += segKm;
      cumKm.push(accKm);
      const ele = gpxPoints[i].ele;
      if (ele < minEle) minEle = ele;
      if (ele > maxEle) maxEle = ele;
      if (segKm > 0.02) {
        const grade = Math.abs(
          ((ele - gpxPoints[i - 1].ele) / (segKm * 1000)) * 100
        );
        if (grade > maxGrade) maxGrade = grade;
      }
    }
    return {
      minEle: Math.round(minEle),
      maxEle: Math.round(maxEle),
      maxGradePct: Number(Math.min(85, maxGrade).toFixed(1)),
      cumKm,
    };
  }, [gpxPoints, baseEleM]);

  const computeNextElevation = (nextIndex: number, totalAfterAdd: number) => {
    const lastEle =
      waypoints.length > 0 ? waypoints[waypoints.length - 1].ele : baseEleM;
    if (contourMode === 'urban-flat') {
      return Math.max(0, Math.round(baseEleM + Math.sin(nextIndex * 1.5) * 2));
    }
    if (contourMode === 'urban-rolling') {
      return Math.max(
        0,
        Math.round(baseEleM + Math.sin(nextIndex * 0.9) * 18 + 10)
      );
    }
    if (contourMode === 'climb-summit') {
      const stepGain = Math.max(
        10,
        Math.round((targetPeakEleM - baseEleM) / Math.max(6, totalAfterAdd))
      );
      return Math.max(0, Math.min(targetPeakEleM + 200, lastEle + stepGain));
    }
    if (contourMode === 'climb-roundtrip') {
      const mid = Math.max(2, Math.floor(totalAfterAdd / 2));
      const ratio =
        nextIndex <= mid
          ? nextIndex / mid
          : Math.max(0, (totalAfterAdd - nextIndex) / mid);
      return Math.max(
        0,
        Math.round(baseEleM + (targetPeakEleM - baseEleM) * ratio)
      );
    }
    return Math.max(0, Math.round(lastEle + manualDeltaM));
  };

  const appendWaypointAt = (xPct: number, yPct: number) => {
    const nextIdx = waypoints.length;
    const ele = computeNextElevation(nextIdx, nextIdx + 1);
    const poiMeta = POI_OPTIONS.find((p) => p.value === nextPoiKind);
    setWaypoints([
      ...waypoints,
      {
        id: `wp-${Date.now()}-${nextIdx}`,
        xPct: Number(xPct.toFixed(1)),
        yPct: Number(yPct.toFixed(1)),
        ele,
        poiKind: nextPoiKind,
        poiLabel:
          nextPoiKind === 'TRACK'
            ? ''
            : `${poiMeta?.label.split('/')[0].trim()} #${nextIdx + 1}`,
      },
    ]);
    setSavedNotice('');
  };

  const handleSvgClick = (e: React.MouseEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const xPct = Math.max(
      4,
      Math.min(96, ((e.clientX - rect.left) / rect.width) * 100)
    );
    const yPct = Math.max(
      4,
      Math.min(96, ((e.clientY - rect.top) / rect.height) * 100)
    );
    appendWaypointAt(xPct, yPct);
  };

  // Keyboard accessible plotter (R-32)
  const addKeyboardWaypoint = () => {
    const last = waypoints[waypoints.length - 1] ?? {
      xPct: 20,
      yPct: 76,
    };
    const nextX = ((last.xPct + 13) % 82) + 9;
    const nextY = Math.max(12, Math.min(88, last.yPct - 9));
    appendWaypointAt(nextX, nextY);
  };

  // Route Shape Pattern Generators for Urban Streets vs Mountain Trails
  const generatePattern = (
    pattern: 'urban-loop' | 'out-back' | 'switchback-climb' | 'ridge-traverse'
  ) => {
    if (pattern === 'urban-loop') {
      const pts = [
        {
          xPct: 30,
          yPct: 74,
          poiKind: 'WATER_STATION' as WaypointPoiKind,
          poiLabel: 'Start / Finish Kota',
        },
        {
          xPct: 68,
          yPct: 74,
          poiKind: 'SIMPANG' as WaypointPoiKind,
          poiLabel: 'Simpang Timur',
        },
        { xPct: 75, yPct: 48, poiKind: 'TRACK' as WaypointPoiKind },
        {
          xPct: 66,
          yPct: 26,
          poiKind: 'WATER_STATION' as WaypointPoiKind,
          poiLabel: 'Titik Hidrasi Tengah',
        },
        {
          xPct: 32,
          yPct: 26,
          poiKind: 'SIMPANG' as WaypointPoiKind,
          poiLabel: 'Simpang Barat',
        },
        { xPct: 24, yPct: 50, poiKind: 'TRACK' as WaypointPoiKind },
        { xPct: 30, yPct: 74, poiKind: 'TRACK' as WaypointPoiKind },
      ];
      setContourMode('urban-flat');
      setWaypoints(
        applyContourToWaypoints(pts, 'urban-flat', baseEleM, baseEleM + 12)
      );
    } else if (pattern === 'out-back') {
      const pts = [
        {
          xPct: 16,
          yPct: 72,
          poiKind: 'WATER_STATION' as WaypointPoiKind,
          poiLabel: 'Start Koridor',
        },
        { xPct: 38, yPct: 58, poiKind: 'TRACK' as WaypointPoiKind },
        { xPct: 61, yPct: 43, poiKind: 'TRACK' as WaypointPoiKind },
        {
          xPct: 84,
          yPct: 28,
          poiKind: 'SIMPANG' as WaypointPoiKind,
          poiLabel: 'U-Turn Putar Balik',
        },
        { xPct: 62, yPct: 45, poiKind: 'TRACK' as WaypointPoiKind },
        { xPct: 39, yPct: 60, poiKind: 'TRACK' as WaypointPoiKind },
        { xPct: 16, yPct: 72, poiKind: 'TRACK' as WaypointPoiKind },
      ];
      setContourMode('urban-flat');
      setWaypoints(
        applyContourToWaypoints(pts, 'urban-flat', baseEleM, baseEleM + 18)
      );
    } else if (pattern === 'switchback-climb') {
      const pts = [
        {
          xPct: 22,
          yPct: 86,
          poiKind: 'POS_SHELTER' as WaypointPoiKind,
          poiLabel: 'Basecamp / Pintu Rimba',
        },
        { xPct: 46, yPct: 76, poiKind: 'TRACK' as WaypointPoiKind },
        {
          xPct: 28,
          yPct: 65,
          poiKind: 'POS_SHELTER' as WaypointPoiKind,
          poiLabel: 'Pos 1 Hutan',
        },
        { xPct: 58, yPct: 55, poiKind: 'TRACK' as WaypointPoiKind },
        {
          xPct: 36,
          yPct: 44,
          poiKind: 'MATA_AIR' as WaypointPoiKind,
          poiLabel: 'Pos 2 Sumber Air',
        },
        {
          xPct: 67,
          yPct: 33,
          poiKind: 'POS_SHELTER' as WaypointPoiKind,
          poiLabel: 'Pos 3 Plawangan',
        },
        { xPct: 52, yPct: 23, poiKind: 'TRACK' as WaypointPoiKind },
        {
          xPct: 76,
          yPct: 14,
          poiKind: 'PUNCAK' as WaypointPoiKind,
          poiLabel: 'Puncak Gunung',
        },
      ];
      setContourMode('climb-summit');
      setWaypoints(
        applyContourToWaypoints(pts, 'climb-summit', baseEleM, targetPeakEleM)
      );
    } else {
      const pts = [
        {
          xPct: 14,
          yPct: 78,
          poiKind: 'POS_SHELTER' as WaypointPoiKind,
          poiLabel: 'Trailhead Start',
        },
        { xPct: 29, yPct: 54, poiKind: 'TRACK' as WaypointPoiKind },
        {
          xPct: 47,
          yPct: 32,
          poiKind: 'PUNCAK' as WaypointPoiKind,
          poiLabel: 'Punggungan Utama',
        },
        {
          xPct: 66,
          yPct: 39,
          poiKind: 'MATA_AIR' as WaypointPoiKind,
          poiLabel: 'Lembah Mata Air',
        },
        { xPct: 81, yPct: 24, poiKind: 'PUNCAK' as WaypointPoiKind, poiLabel: 'Bukit Kedua' },
        { xPct: 88, yPct: 56, poiKind: 'TRACK' as WaypointPoiKind },
      ];
      setContourMode('climb-roundtrip');
      setWaypoints(
        applyContourToWaypoints(
          pts,
          'climb-roundtrip',
          baseEleM,
          targetPeakEleM
        )
      );
    }
    setSavedNotice('');
  };

  const recalculateElevationsByContour = () => {
    setWaypoints((prev) =>
      applyContourToWaypoints(prev, contourMode, baseEleM, targetPeakEleM)
    );
  };

  const closeLoop = () => {
    if (waypoints.length < 2) return;
    const first = waypoints[0];
    setWaypoints([
      ...waypoints,
      {
        ...first,
        id: `wp-close-${Date.now()}`,
        poiKind: 'TRACK',
        poiLabel: 'Kembali ke Start',
      },
    ]);
  };

  const [isSnappingOsm, setIsSnappingOsm] = useState<boolean>(false);

  const reverseRoute = () => {
    setWaypoints([...waypoints].reverse());
  };

  const handleSnapToRealOsmRoad = async () => {
    if (gpxPoints.length < 2 || isSnappingOsm) return;
    setIsSnappingOsm(true);
    setGpsStatus({
      type: 'loading',
      msg: 'Menyelaraskan titik rute agar mengikuti belokan jalan & jalur asli OpenStreetMap...',
    });

    try {
      // Sample up to 18 anchor waypoints if route already has many points
      const anchors =
        gpxPoints.length <= 18
          ? gpxPoints
          : gpxPoints.filter(
              (_, i) =>
                i === 0 ||
                i === gpxPoints.length - 1 ||
                i % Math.ceil(gpxPoints.length / 16) === 0
            );

      const coordStr = anchors
        .map((pt) => `${pt.lon.toFixed(5)},${pt.lat.toFixed(5)}`)
        .join(';');
      const url = `https://routing.openstreetmap.de/routed-foot/route/v1/driving/${coordStr}?overview=full&geometries=geojson`;
      const resp = await fetch(url);
      const data = await resp.json();
      if (data.code !== 'Ok' || !data.routes?.[0]?.geometry?.coordinates?.length) {
        throw new Error(
          'Tidak ditemukan jaringan jalan/jalur OSM di antara titik tersebut.'
        );
      }

      const rawCoords = data.routes[0].geometry.coordinates as Array<
        [number, number]
      >;
      // Downsample cleanly to <= 75 road-following points so editor stays fast & crisp
      const step = rawCoords.length > 75 ? Math.ceil(rawCoords.length / 75) : 1;
      const picked = rawCoords.filter(
        (_, i) => i % step === 0 || i === rawCoords.length - 1
      );

      let minLat = Infinity;
      let maxLat = -Infinity;
      let minLon = Infinity;
      let maxLon = -Infinity;
      for (const [lon, lat] of picked) {
        if (lat < minLat) minLat = lat;
        if (lat > maxLat) maxLat = lat;
        if (lon < minLon) minLon = lon;
        if (lon > maxLon) maxLon = lon;
      }

      const midLat = Number(((minLat + maxLat) / 2).toFixed(6));
      const midLon = Number(((minLon + maxLon) / 2).toFixed(6));
      const latKm = (maxLat - minLat) * 111.32;
      const lonKm =
        (maxLon - minLon) * 111.32 * Math.cos((midLat * Math.PI) / 180);
      const nextSpanKm = Math.max(
        1.5,
        Number((Math.max(latKm, lonKm) * 1.28).toFixed(1))
      );
      const nextLatDeg = kmSpanToLatDeg(nextSpanKm);
      const nextLonDeg = kmSpanToLonDeg(nextSpanKm, midLat);

      const rawPctPts = picked.map(([lon, lat], idx) => ({
        xPct: Math.max(3, Math.min(97, ((lon - midLon) / nextLonDeg + 0.5) * 100)),
        yPct: Math.max(3, Math.min(97, (0.5 - (lat - midLat) / nextLatDeg) * 100)),
        poiKind: (idx === 0
          ? 'POS_SHELTER'
          : idx === picked.length - 1
          ? waypoints[waypoints.length - 1]?.poiKind ?? 'TRACK'
          : 'TRACK') as WaypointPoiKind,
        poiLabel:
          idx === 0
            ? 'Start Jalan Peta'
            : idx === picked.length - 1
            ? 'Finish Jalan Peta'
            : '',
      }));

      setCenterLat(midLat);
      setCenterLon(midLon);
      setSpanKm(nextSpanKm);
      setWaypoints(
        applyContourToWaypoints(rawPctPts, contourMode, baseEleM, targetPeakEleM)
      );

      const realKm = (data.routes[0].distance / 1000).toFixed(2);
      setGpsStatus({
        type: 'ok',
        msg: `Rute berhasil ditempelkan ke jalan asli OpenStreetMap (${picked.length} titik belokan jalan, jarak ${realKm} km).`,
      });
    } catch (err) {
      setGpsStatus({
        type: 'error',
        msg:
          err instanceof Error
            ? err.message
            : 'Gagal menyelaraskan rute ke jalan OpenStreetMap.',
      });
    } finally {
      setIsSnappingOsm(false);
    }
  };

  const buildCurrentRouteObject = (): GpxRouteItem => {
    const poiCount = waypoints.filter((w) => w.poiKind !== 'TRACK').length;
    const locationLabel = provinceName
      ? `${cityName}, ${provinceName}`
      : cityName;
    return {
      id: `custom-route-${Date.now()}`,
      title:
        title.trim() ||
        `Rute ${discipline} ${cityName} (${stats.distanceKm} km)`,
      city: cityName.trim() || 'Indonesia',
      discipline,
      distanceKm: stats.distanceKm,
      elevGainM: stats.elevGainM,
      elevLossM: stats.elevLossM,
      uploader: 'Pembuat Rute Yuklari',
      note:
        note.trim() ||
        `${locationLabel} | ${poiCount} titik pos/POI terdaftar`,
      suggestedNames: [],
      createdAt: new Date().toISOString(),
      isSample: false,
      featured: true,
      points: gpxPoints,
    };
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (waypoints.length < 2) return;
    const obj = buildCurrentRouteObject();
    onSaveToDatabase(obj);
    setSavedNotice(
      `Rute "${obj.title}" (${obj.city}, ${obj.distanceKm} km, +${obj.elevGainM} m) berhasil disimpan ke Database GPX.`
    );
  };

  // Elevation profile SVG polyline
  const eleSpan = Math.max(profileMetrics.maxEle - profileMetrics.minEle, 10);
  const totalKmSafe = Math.max(stats.distanceKm, 0.05);
  const profilePolyline = waypoints
    .map((wp, idx) => {
      const distRatio =
        waypoints.length > 1
          ? (profileMetrics.cumKm[idx] ?? 0) / totalKmSafe
          : 0;
      const x = 24 + distRatio * 552;
      const y =
        118 - ((wp.ele - profileMetrics.minEle) / eleSpan) * 92;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');

  const gridStepKm =
    spanKm <= 2 ? 0.5 : spanKm <= 6 ? 1 : spanKm <= 14 ? 2 : 5;

  return (
    <section aria-labelledby="builder-heading">
      <div className="page-header">
        <div>
          <h1 id="builder-heading" className="page-title">
            Buat Rute Lari &amp; Trekking Nusantara
          </h1>
          <p className="page-desc">
            Arsitek rute GPX untuk jalan raya perkotaan, jalur trail perbukitan,
            hingga ekspedisi gunung di seluruh Indonesia (Sumatera, Jawa, Bali,
            Nusa Tenggara, Kalimantan, Sulawesi, Maluku, dan Papua) atau
            koordinat bebas &amp; GPS langsung.
          </p>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px' }}>
          <input
            ref={importInputRef}
            type="file"
            accept=".gpx,.xml"
            style={{ display: 'none' }}
            onChange={handleImportGpxToEditor}
            aria-label="Impor file GPX untuk diedit"
          />
          <button
            type="button"
            className="btn"
            onClick={() => importInputRef.current?.click()}
          >
            Impor &amp; Edit File .GPX
          </button>
          <button
            type="button"
            className="btn"
            onClick={handleUseDeviceGps}
          >
            Pusatkan ke GPS Saya
          </button>
        </div>
      </div>

      {gpsStatus.type !== 'idle' && (
        <div
          className={`status-banner ${
            gpsStatus.type === 'error'
              ? 'error'
              : gpsStatus.type === 'ok'
              ? 'ok'
              : ''
          }`}
          role={gpsStatus.type === 'error' ? 'alert' : 'status'}
        >
          <span>{gpsStatus.msg}</span>
          <button
            type="button"
            className="btn btn-compact"
            onClick={() => setGpsStatus({ type: 'idle', msg: '' })}
          >
            Tutup
          </button>
        </div>
      )}

      {savedNotice && (
        <div className="status-banner ok" role="status">
          <span>{savedNotice}</span>
        </div>
      )}

      {/* STEP 1: ZONA KOORDINAT REFERENSI KOMPLEKS */}
      <div className="panel" style={{ marginBottom: '22px', display: 'grid', gap: '16px' }}>
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '12px',
          }}
        >
          <div>
            <h2 style={{ margin: 0, fontSize: '1.08rem' }}>
              1. Zona Koordinat Referensi &amp; Skala Area
            </h2>
            <p
              style={{
                margin: '3px 0 0',
                fontSize: '0.85rem',
                color: 'var(--text-secondary)',
              }}
            >
              Pilih dari {INDONESIA_REFERENCE_ZONES.length} titik kota, kawasan
              trail, dan gunung Indonesia, atau masukkan koordinat Latitude /
              Longitude lokasi mana pun secara bebas.
            </p>
          </div>

          <div className="segmented-row" role="tablist" aria-label="Sumber koordinat referensi">
            <button
              type="button"
              role="tab"
              className="seg-btn"
              aria-selected={sourceMode === 'database'}
              onClick={() => setSourceMode('database')}
            >
              Database Zona Indonesia ({INDONESIA_REFERENCE_ZONES.length})
            </button>
            <button
              type="button"
              role="tab"
              className="seg-btn"
              aria-selected={sourceMode === 'custom'}
              onClick={() => setSourceMode('custom')}
            >
              Koordinat Bebas / Kustom
            </button>
          </div>
        </div>

        {sourceMode === 'database' ? (
          <>
            <div style={{ display: 'grid', gap: '10px' }}>
              <div
                className="segmented-row"
                role="group"
                aria-label="Filter kepulauan Indonesia"
              >
                {ISLAND_FILTERS.map((isl) => (
                  <button
                    key={isl}
                    type="button"
                    className="seg-btn"
                    aria-pressed={islandFilter === isl}
                    onClick={() => setIslandFilter(isl)}
                  >
                    {isl === 'ALL' ? 'Semua Kepulauan' : isl}
                  </button>
                ))}
              </div>

              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 185px), 1fr))',
                  gap: '12px',
                  alignItems: 'end',
                }}
              >
                <div className="field-group">
                  <label htmlFor="zb-terrain" className="field-label">
                    Filter Karakter Medan
                  </label>
                  <select
                    id="zb-terrain"
                    className="select-control"
                    value={terrainFilter}
                    onChange={(e) =>
                      setTerrainFilter(
                        e.target.value as 'ALL' | ZoneTerrainKind
                      )
                    }
                  >
                    <option value="ALL">Semua Medan (Kota, Trail &amp; Gunung)</option>
                    <option value="PERKOTAAN">
                      Perkotaan, CFD, Stadion &amp; Jalan Raya
                    </option>
                    <option value="TRAIL">
                      Trail Perbukitan, Hutan &amp; Lembah
                    </option>
                    <option value="GUNUNG">
                      Gunung &amp; Jalur Pendakian Trekking
                    </option>
                  </select>
                </div>

                <div className="field-group">
                  <label htmlFor="zb-search" className="field-label">
                    Cari Kota / Provinsi / Gunung
                  </label>
                  <input
                    id="zb-search"
                    type="search"
                    className="input-control"
                    placeholder="Contoh: Medan, Kerinci, Palembang, GBK, Semeru..."
                    value={zoneQuery}
                    onChange={(e) => setZoneQuery(e.target.value)}
                  />
                </div>

                <div className="field-group">
                  <label htmlFor="zb-select" className="field-label">
                    Pilih Titik Referensi ({filteredZones.length} lokasi cocok)
                  </label>
                  <select
                    id="zb-select"
                    className="select-control"
                    value={
                      filteredZones.some((z) => z.id === selectedZoneId)
                        ? selectedZoneId
                        : filteredZones[0]?.id ?? ''
                    }
                    disabled={filteredZones.length === 0}
                    onChange={(e) => {
                      const found = INDONESIA_REFERENCE_ZONES.find(
                        (z) => z.id === e.target.value
                      );
                      if (found) handleSelectZone(found);
                    }}
                  >
                    {filteredZones.map((z) => (
                      <option key={z.id} value={z.id}>
                        [{z.island} - {z.terrainKind}] {z.city}: {z.name} (
                        {z.baseEle}
                        {z.peakEle ? `-${z.peakEle}` : ''} mdpl)
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            {filteredZones.length === 0 ? (
              <div className="inset-box" role="status">
                Tidak ada zona referensi yang cocok dengan pencarian &quot;
                {zoneQuery}&quot;.{' '}
                <button
                  type="button"
                  className="btn btn-compact"
                  style={{ marginLeft: '8px' }}
                  onClick={() => {
                    setIslandFilter('ALL');
                    setTerrainFilter('ALL');
                    setZoneQuery('');
                  }}
                >
                  Reset Filter Lokasi
                </button>{' '}
                atau beralih ke tab <strong>Koordinat Bebas / Kustom</strong>.
              </div>
            ) : (
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 180px), 1fr))',
                  gap: '10px',
                }}
              >
                <div className="inset-box">
                  <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                    Lokasi &amp; Provinsi Aktif
                  </div>
                  <div style={{ fontWeight: 700, marginTop: '2px' }}>
                    {cityName}, {provinceName}
                  </div>
                </div>
                <div className="inset-box">
                  <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                    Pusat Koordinat WGS84
                  </div>
                  <div className="mono" style={{ fontWeight: 700, marginTop: '2px' }}>
                    {centerLat.toFixed(4)}, {centerLon.toFixed(4)}
                  </div>
                </div>
                <div className="inset-box">
                  <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                    Elevasi Dasar s/d Target Puncak
                  </div>
                  <div className="mono" style={{ fontWeight: 700, marginTop: '2px' }}>
                    {baseEleM} mdpl - {targetPeakEleM} mdpl
                  </div>
                </div>
                <div className="inset-box">
                  <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                    Karakter Permukaan
                  </div>
                  <div style={{ fontSize: '0.83rem', marginTop: '2px' }}>
                    {activeZoneObj?.surfaceNote ?? note}
                  </div>
                </div>
              </div>
            )}
          </>
        ) : (
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 170px), 1fr))',
              gap: '12px',
            }}
          >
            <div className="field-group">
              <label htmlFor="cz-city" className="field-label">
                Nama Kota / Desa / Gunung
              </label>
              <input
                id="cz-city"
                className="input-control"
                value={cityName}
                onChange={(e) => setCityName(e.target.value)}
                placeholder="Contoh: Lubuklinggau / Gunung Seminung"
              />
            </div>

            <div className="field-group">
              <label htmlFor="cz-prov" className="field-label">
                Provinsi / Kepulauan
              </label>
              <input
                id="cz-prov"
                className="input-control"
                value={provinceName}
                onChange={(e) => setProvinceName(e.target.value)}
                placeholder="Contoh: Sumatera Selatan"
              />
            </div>

            <div className="field-group">
              <label htmlFor="cz-lat" className="field-label">
                Pusat Latitude (-11 s/d +6)
              </label>
              <input
                id="cz-lat"
                type="number"
                step="0.0001"
                min={-90}
                max={90}
                className="input-control mono"
                value={centerLat}
                onChange={(e) => setCenterLat(Number(e.target.value))}
              />
            </div>

            <div className="field-group">
              <label htmlFor="cz-lon" className="field-label">
                Pusat Longitude (95 s/d 141)
              </label>
              <input
                id="cz-lon"
                type="number"
                step="0.0001"
                min={-180}
                max={180}
                className="input-control mono"
                value={centerLon}
                onChange={(e) => setCenterLon(Number(e.target.value))}
              />
            </div>

            <div className="field-group">
              <label htmlFor="cz-base" className="field-label">
                Elevasi Awal (mdpl)
              </label>
              <input
                id="cz-base"
                type="number"
                min={0}
                max={6000}
                className="input-control mono"
                value={baseEleM}
                onChange={(e) => setBaseEleM(Math.max(0, Number(e.target.value)))}
              />
            </div>

            <div className="field-group">
              <label htmlFor="cz-peak" className="field-label">
                Elevasi Tertinggi / Puncak (mdpl)
              </label>
              <input
                id="cz-peak"
                type="number"
                min={0}
                max={6000}
                className="input-control mono"
                value={targetPeakEleM}
                onChange={(e) =>
                  setTargetPeakEleM(Math.max(0, Number(e.target.value)))
                }
              />
            </div>
          </div>
        )}

        {/* Scale & Pattern Toolbar */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 185px), 1fr))',
            gap: '12px',
            paddingTop: '12px',
            borderTop: '1px solid var(--border-subtle)',
            alignItems: 'end',
          }}
        >
          <div className="field-group">
            <label htmlFor="rb-span" className="field-label">
              Skala Lebar Kanvas Peta ({spanKm} km x {spanKm} km)
            </label>
            <select
              id="rb-span"
              className="select-control"
              value={spanKm}
              onChange={(e) => setSpanKm(Number(e.target.value))}
            >
              <option value={1.5}>1.5 km x 1.5 km (Stadion / Taman Kota)</option>
              <option value={3}>3 km x 3 km (Loop Perkotaan 5K)</option>
              <option value={4}>4 km x 4 km (Jalan Raya 5K - 10K)</option>
              <option value={6}>6 km x 6 km (Road 10K / Trail Pendek)</option>
              <option value={8}>8 km x 8 km (Half Marathon / Gunung Sedang)</option>
              <option value={10}>10 km x 10 km (Pendakian Gunung Standar)</option>
              <option value={14}>14 km x 14 km (Full Marathon / Gunung Besar)</option>
              <option value={20}>20 km x 20 km (Lintas Gunung / Ultra 50K)</option>
              <option value={30}>30 km x 30 km (Ekspedisi Lintas Pegunungan)</option>
            </select>
          </div>

          <div className="field-group">
            <label htmlFor="rb-contour" className="field-label">
              Model Profil Kontur Elevasi
            </label>
            <select
              id="rb-contour"
              className="select-control"
              value={contourMode}
              onChange={(e) => setContourMode(e.target.value as ContourMode)}
            >
              <option value="urban-flat">
                Perkotaan Datar (&plusmn;2 m variasi aspal)
              </option>
              <option value="urban-rolling">
                Perkotaan Berbukit / Flyover (bergelombang)
              </option>
              <option value="climb-summit">
                Pendakian Satu Arah (Basecamp ke Puncak)
              </option>
              <option value="climb-roundtrip">
                Pendakian Pulang-Pergi (Naik Puncak lalu Turun)
              </option>
              <option value="manual-delta">
                Delta Manual per Titik ({manualDeltaM >= 0 ? `+${manualDeltaM}` : manualDeltaM} m)
              </option>
            </select>
          </div>

          {contourMode === 'manual-delta' ? (
            <div className="field-group">
              <label htmlFor="rb-delta" className="field-label">
                Delta Elevasi Manual / Titik (m)
              </label>
              <input
                id="rb-delta"
                type="number"
                min={-400}
                max={500}
                className="input-control mono"
                value={manualDeltaM}
                onChange={(e) => setManualDeltaM(Number(e.target.value))}
              />
            </div>
          ) : (
            <div>
              <button
                type="button"
                className="btn"
                style={{ width: '100%' }}
                onClick={recalculateElevationsByContour}
              >
                Terapkan Kontur ke Titik Saat Ini
              </button>
            </div>
          )}
        </div>
      </div>

      {/* STEP 2: MAIN WORKBENCH (METADATA LEFT, INTERACTIVE TOPOGRAPHIC SCOPE RIGHT) */}
      <div className="split-workbench">
        <form
          className="panel"
          onSubmit={handleSave}
          style={{ display: 'grid', gap: '14px' }}
        >
          <h2 style={{ margin: 0, fontSize: '1.05rem' }}>
            2. Identitas &amp; Ringkasan Telemetri Rute
          </h2>

          <div className="field-group">
            <label htmlFor="rb-title" className="field-label">
              Judul Rute
            </label>
            <input
              id="rb-title"
              className="input-control"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={`Contoh: Rute ${discipline} ${cityName}`}
            />
          </div>

          <div className="two-col-grid">
            <div className="field-group">
              <label htmlFor="rb-disc" className="field-label">
                Disiplin Olahraga
              </label>
              <select
                id="rb-disc"
                className="select-control"
                value={discipline}
                onChange={(e) => setDiscipline(e.target.value as Discipline)}
              >
                <option value="ROAD">ROAD (Perkotaan / Aspal)</option>
                <option value="TRAIL">TRAIL (Lintas Alam)</option>
                <option value="TREK">TREK (Pendakian Gunung)</option>
              </select>
            </div>

            <div className="field-group">
              <label htmlFor="rb-poi-next" className="field-label">
                Jenis Titik Klik Berikutnya
              </label>
              <select
                id="rb-poi-next"
                className="select-control"
                value={nextPoiKind}
                onChange={(e) =>
                  setNextPoiKind(e.target.value as WaypointPoiKind)
                }
              >
                {POI_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="field-group">
            <label htmlFor="rb-note" className="field-label">
              Catatan Medan, Simpang Jalan, atau Sumber Air
            </label>
            <textarea
              id="rb-note"
              className="textarea-control"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Tulis kondisi trotoar, lampu merah, sumber mata air, atau shelter..."
            />
          </div>

          <div className="gpx-stats-trio">
            <div className="gpx-stat-cell">
              <span className="gpx-stat-label">Jarak Total</span>
              <span className="gpx-stat-val mono">{stats.distanceKm} km</span>
            </div>
            <div className="gpx-stat-cell">
              <span className="gpx-stat-label">Elev Gain</span>
              <span
                className="gpx-stat-val mono"
                style={{ color: 'var(--gain-ink)' }}
              >
                +{stats.elevGainM} m
              </span>
            </div>
            <div className="gpx-stat-cell">
              <span className="gpx-stat-label">Elev Loss</span>
              <span
                className="gpx-stat-val mono"
                style={{ color: 'var(--loss-ink)' }}
              >
                -{stats.elevLossM} m
              </span>
            </div>
          </div>

          <div className="two-col-grid">
            <div className="inset-box">
              <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>
                Rentang Mdpl
              </div>
              <div className="mono" style={{ fontWeight: 700, fontSize: '0.9rem' }}>
                {profileMetrics.minEle} - {profileMetrics.maxEle} mdpl
              </div>
            </div>
            <div className="inset-box">
              <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>
                Gradien Maksimum
              </div>
              <div className="mono" style={{ fontWeight: 700, fontSize: '0.9rem' }}>
                {profileMetrics.maxGradePct}% ({waypoints.length} titik)
              </div>
            </div>
          </div>

          <div className="inset-box">
            <div
              style={{
                fontSize: '0.78rem',
                fontWeight: 600,
                color: 'var(--text-secondary)',
                marginBottom: '8px',
              }}
            >
              Generator Pola Rute Cepat (Sesuai Skala {spanKm} km)
            </div>
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)',
                gap: '8px',
              }}
            >
              <button
                type="button"
                className="btn btn-compact"
                onClick={() => generatePattern('urban-loop')}
              >
                Loop Perkotaan
              </button>
              <button
                type="button"
                className="btn btn-compact"
                onClick={() => generatePattern('out-back')}
              >
                Out &amp; Back Jalan
              </button>
              <button
                type="button"
                className="btn btn-compact"
                onClick={() => generatePattern('switchback-climb')}
              >
                Zig-Zag Pendakian
              </button>
              <button
                type="button"
                className="btn btn-compact"
                onClick={() => generatePattern('ridge-traverse')}
              >
                Lintas Punggungan
              </button>
            </div>
          </div>

          <div style={{ display: 'grid', gap: '8px' }}>
            <button
              type="submit"
              className="btn btn-primary"
              disabled={waypoints.length < 2}
            >
              Simpan Rute ke Database GPX
            </button>
            <button
              type="button"
              className="btn"
              disabled={waypoints.length < 2}
              onClick={() => triggerGpxDownload(buildCurrentRouteObject())}
            >
              Unduh File .GPX + Waypoint POI
            </button>
          </div>
        </form>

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
            <div style={{ fontSize: '0.86rem', color: 'var(--text-secondary)' }}>
              Klik di kanvas GPX Scope ({cityName}, skala {spanKm}x{spanKm} km)
              untuk meletakkan titik koordinat.
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
              <button
                type="button"
                className="btn btn-primary btn-compact"
                onClick={handleSnapToRealOsmRoad}
                disabled={waypoints.length < 2 || isSnappingOsm}
              >
                {isSnappingOsm
                  ? 'Menyelaraskan Jalan...'
                  : 'Ikuti Jalan Peta Asli (OSM)'}
              </button>
              <button
                type="button"
                className="btn btn-compact"
                onClick={addKeyboardWaypoint}
              >
                + Titik Baru
              </button>
              <button
                type="button"
                className="btn btn-compact"
                onClick={closeLoop}
                disabled={waypoints.length < 3}
              >
                Tutup Loop
              </button>
              <button
                type="button"
                className="btn btn-compact"
                onClick={reverseRoute}
                disabled={waypoints.length < 2}
              >
                Balik Arah
              </button>
              <button
                type="button"
                className="btn btn-compact"
                onClick={() => setWaypoints((prev) => prev.slice(0, -1))}
                disabled={waypoints.length === 0}
              >
                Undo Titik
              </button>
              <button
                type="button"
                className="btn btn-compact"
                onClick={() => setWaypoints([])}
                disabled={waypoints.length === 0}
              >
                Kosongkan
              </button>
            </div>
          </div>

          {/* Interactive Topographic & Urban Grid Scope */}
          <svg
            viewBox="0 0 600 375"
            className="route-canvas-stage"
            onClick={handleSvgClick}
            role="img"
            aria-label={`Kanvas peta vektor ${cityName} skala ${spanKm} km dengan ${waypoints.length} titik`}
          >
            {/* Metric Grid Lines */}
            {[1, 2, 3, 4, 5].map((n) => (
              <React.Fragment key={n}>
                <line
                  x1={n * 100}
                  y1={0}
                  x2={n * 100}
                  y2={375}
                  stroke="var(--scope-grid)"
                  strokeWidth="1"
                />
                <line
                  x1={0}
                  y1={n * 62.5}
                  x2={600}
                  y2={n * 62.5}
                  stroke="var(--scope-grid)"
                  strokeWidth="1"
                />
              </React.Fragment>
            ))}

            {/* Topographic radar circles */}
            <circle
              cx="300"
              cy="187.5"
              r="148"
              fill="none"
              stroke="var(--scope-grid)"
              strokeDasharray="4 5"
            />
            <circle
              cx="300"
              cy="187.5"
              r="84"
              fill="none"
              stroke="var(--scope-grid)"
              strokeDasharray="3 4"
            />

            {/* Cardinal Compass & Scale Bar */}
            <text
              x="295"
              y="18"
              fill="#90A0C0"
              fontSize="11"
              fontFamily="IBM Plex Mono, monospace"
            >
              U
            </text>
            <text
              x="295"
              y="366"
              fill="#90A0C0"
              fontSize="11"
              fontFamily="IBM Plex Mono, monospace"
            >
              S
            </text>
            <text
              x="10"
              y="192"
              fill="#90A0C0"
              fontSize="11"
              fontFamily="IBM Plex Mono, monospace"
            >
              B
            </text>
            <text
              x="582"
              y="192"
              fill="#90A0C0"
              fontSize="11"
              fontFamily="IBM Plex Mono, monospace"
            >
              T
            </text>

            {/* Scale bar bottom left */}
            <g>
              <line
                x1="20"
                y1="350"
                x2={20 + (gridStepKm / spanKm) * 600}
                y2="350"
                stroke="#B8FF00"
                strokeWidth="2"
              />
              <line
                x1="20"
                y1="345"
                x2="20"
                y2="355"
                stroke="#B8FF00"
                strokeWidth="2"
              />
              <line
                x1={20 + (gridStepKm / spanKm) * 600}
                y1="345"
                x2={20 + (gridStepKm / spanKm) * 600}
                y2="355"
                stroke="#B8FF00"
                strokeWidth="2"
              />
              <text
                x="24"
                y="341"
                fill="#C8D4EC"
                fontSize="10.5"
                fontFamily="IBM Plex Mono, monospace"
              >
                {gridStepKm} km ({cityName})
              </text>
            </g>

            {/* Route Polyline */}
            {waypoints.length > 1 && (
              <polyline
                points={waypoints
                  .map(
                    (w) => `${(w.xPct / 100) * 600},${(w.yPct / 100) * 375}`
                  )
                  .join(' ')}
                fill="none"
                stroke="var(--scope-track)"
                strokeWidth="3.2"
                strokeLinejoin="round"
                strokeLinecap="round"
              />
            )}

            {/* Waypoints & POI Nodes */}
            {waypoints.map((w, idx) => {
              const cx = (w.xPct / 100) * 600;
              const cy = (w.yPct / 100) * 375;
              const isStart = idx === 0;
              const isEnd =
                idx === waypoints.length - 1 && waypoints.length > 1;
              const poiShort =
                POI_OPTIONS.find((p) => p.value === w.poiKind)?.short || '';
              const fill = isStart
                ? 'var(--scope-start)'
                : isEnd
                ? 'var(--scope-end)'
                : w.poiKind !== 'TRACK'
                ? '#FFD166'
                : '#F1F5FF';

              const tagText = isStart
                ? `S ${w.ele}m`
                : isEnd
                ? `F ${w.ele}m`
                : poiShort
                ? `${poiShort}:${w.ele}m`
                : `${idx + 1}`;

              return (
                <g key={w.id}>
                  <circle
                    cx={cx}
                    cy={cy}
                    r={isStart || isEnd || w.poiKind !== 'TRACK' ? 6.5 : 4.2}
                    fill={fill}
                    stroke="#070910"
                    strokeWidth="1.6"
                  />
                  <text
                    x={Math.min(535, cx + 8)}
                    y={Math.max(16, cy - 7)}
                    fill="#F1F5FF"
                    fontSize="10.5"
                    fontFamily="IBM Plex Mono, monospace"
                  >
                    {tagText}
                  </text>
                </g>
              );
            })}
          </svg>

          {/* Live Elevation Profile Strip */}
          {waypoints.length >= 2 && (
            <div
              style={{
                background: 'var(--scope-bg)',
                border: '1px solid #1E273B',
                borderRadius: '10px',
                padding: '10px 12px',
              }}
            >
              <div
                className="mono"
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  fontSize: '0.76rem',
                  color: '#C8D4EC',
                  marginBottom: '4px',
                }}
              >
                <span>
                  PROFIL ELEVASI ({profileMetrics.minEle} -{' '}
                  {profileMetrics.maxEle} mdpl)
                </span>
                <span>0 km s/d {stats.distanceKm} km</span>
              </div>
              <svg
                viewBox="0 0 600 132"
                width="100%"
                height="110"
                role="img"
                aria-label="Grafik profil ketinggian rute saat ini"
              >
                <line
                  x1="24"
                  y1="118"
                  x2="576"
                  y2="118"
                  stroke="var(--scope-grid)"
                  strokeWidth="1"
                />
                <polyline
                  points={profilePolyline}
                  fill="none"
                  stroke="var(--scope-track)"
                  strokeWidth="2.5"
                  strokeLinejoin="round"
                />
              </svg>
            </div>
          )}

          {/* Waypoint & POI Table */}
          {waypoints.length < 2 ? (
            <div className="inset-box" role="status">
              Kanvas belum memiliki minimal 2 titik untuk membentuk jalur. Klik
              dua lokasi pada area kanvas di atas, tekan{' '}
              <strong>+ Titik Baru</strong>, atau pilih salah satu{' '}
              <strong>Generator Pola Rute Cepat</strong> di panel kiri.
            </div>
          ) : (
            <div className="table-scroll">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>#</th>
                    <th>Koordinat WGS84</th>
                    <th>Peran Titik / POI</th>
                    <th>Nama Pos / Belokan</th>
                    <th>Elevasi (mdpl)</th>
                    <th>Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  {waypoints.map((wp, idx) => (
                    <tr key={wp.id}>
                      <td data-label="Titik #" className="mono">
                        {idx + 1}
                        {idx === 0
                          ? ' (S)'
                          : idx === waypoints.length - 1
                          ? ' (F)'
                          : ''}
                      </td>
                      <td data-label="Koordinat WGS84" className="mono">
                        {gpxPoints[idx]?.lat}, {gpxPoints[idx]?.lon}
                      </td>
                      <td data-label="Peran Titik / POI" className="td-stack">
                        <select
                          aria-label={`Jenis POI titik ${idx + 1}`}
                          className="select-control"
                          value={wp.poiKind}
                          onChange={(e) => {
                            const kind = e.target.value as WaypointPoiKind;
                            setWaypoints((prev) =>
                              prev.map((item, i) =>
                                i === idx ? { ...item, poiKind: kind } : item
                              )
                            );
                          }}
                        >
                          {POI_OPTIONS.map((opt) => (
                            <option key={opt.value} value={opt.value}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td data-label="Nama Pos / Belokan" className="td-stack">
                        <input
                          type="text"
                          aria-label={`Nama keterangan titik ${idx + 1}`}
                          className="input-control"
                          value={wp.poiLabel}
                          placeholder="Nama simpang / pos..."
                          onChange={(e) => {
                            const val = e.target.value;
                            setWaypoints((prev) =>
                              prev.map((item, i) =>
                                i === idx ? { ...item, poiLabel: val } : item
                              )
                            );
                          }}
                        />
                      </td>
                      <td data-label="Elevasi (mdpl)">
                        <input
                          type="number"
                          aria-label={`Elevasi titik ${idx + 1} dalam mdpl`}
                          className="input-control mono"
                          style={{ maxWidth: '130px' }}
                          value={wp.ele}
                          onChange={(e) => {
                            const nextEle = Number(e.target.value);
                            setWaypoints((prev) =>
                              prev.map((item, i) =>
                                i === idx ? { ...item, ele: nextEle } : item
                              )
                            );
                          }}
                        />
                      </td>
                      <td data-label="Aksi">
                        <button
                          type="button"
                          className="btn btn-compact"
                          onClick={() =>
                            setWaypoints((prev) =>
                              prev.filter((_, i) => i !== idx)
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
          )}
        </div>
      </div>
    </section>
  );
};
